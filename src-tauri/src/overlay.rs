// CodeNext Launcher — Quadro de FPS real em jogo (overlay Win32 nativo, always-on-top,
// click-through, sem injeção de DLL e sem privilégios de administrador).
// Mede FPS reais via DXGI 1.2 Desktop Duplication (com fallback DWM) e desenha um HUD
// translúcido anti-aliased (GDI+ + UpdateLayeredWindow) em qualquer posição do ecrã.

use serde::{Deserialize, Serialize};
use std::collections::VecDeque;
use std::ffi::c_void;
use std::os::windows::process::CommandExt;
use std::process::Command;
use std::sync::atomic::{AtomicBool, AtomicU32, Ordering};
use std::sync::{Condvar, Mutex, OnceLock};
use std::thread;
use std::time::{Duration, Instant};
use tauri::Emitter;

const CREATE_NO_WINDOW: u32 = 0x0800_0000;

#[derive(Deserialize, Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct OverlayCfg {
    pub visible: bool,
    #[serde(default = "def_pos")]
    pub position: String, // top-left | top-center | top-right | bottom-left | bottom-center | bottom-right | custom
    pub x: Option<i32>,
    pub y: Option<i32>,
    #[serde(default = "def_opacity")]
    pub opacity: u8, // 40..=100
    #[serde(default)]
    pub compact: bool,
    #[serde(default = "def_true")]
    pub show_ms: bool,
    #[serde(default = "def_true")]
    pub show_cpu: bool,
    #[serde(default = "def_true")]
    pub show_gpu: bool,
    #[serde(default)]
    pub show_ram: bool,
    #[serde(default)]
    pub draggable: bool,
}

fn def_pos() -> String { "top-left".into() }
fn def_opacity() -> u8 { 88 }
fn def_true() -> bool { true }

impl Default for OverlayCfg {
    fn default() -> Self {
        Self {
            visible: false,
            position: def_pos(),
            x: None,
            y: None,
            opacity: def_opacity(),
            compact: false,
            show_ms: true,
            show_cpu: true,
            show_gpu: true,
            show_ram: false,
            draggable: false,
        }
    }
}

#[derive(Serialize, Clone)]
struct OverlayMoved {
    x: i32,
    y: i32,
}

// ---------------------------------------------------------------------------
// Estado partilhado entre sensor FPS, amostrador de hardware e janela Win32
// ---------------------------------------------------------------------------

#[derive(Default, Clone, Copy)]
struct LiveStats {
    fps: u32,
    ms_x10: u32,
    cpu: u8,
    cpu_temp: i16, // -1 se indisponível
    ram: u8,
    gpu: i16,      // -1 se indisponível
    gpu_temp: i16, // -1 se indisponível
}

static OVERLAY_ACTIVE: AtomicBool = AtomicBool::new(false);
// Exceção: com o Game Hub aberto o quadro de FPS nunca aparece, seja qual for a configuração (ver `set_suppressed`).
static SUPPRESSED: AtomicBool = AtomicBool::new(false);
// O que a UI pediu (visible || draggable), independentemente da exceção.
static WANTED: AtomicBool = AtomicBool::new(false);
static FPS_VAL: AtomicU32 = AtomicU32::new(0);
static MS_X10: AtomicU32 = AtomicU32::new(0);
static CFG_STATE: OnceLock<Mutex<OverlayCfg>> = OnceLock::new();
static HW_STATE: OnceLock<Mutex<(u8, i16, u8, i16, i16)>> = OnceLock::new();
static ACTIVE_CV: OnceLock<(Mutex<bool>, Condvar)> = OnceLock::new();
static OVERLAY_HWND: OnceLock<Mutex<isize>> = OnceLock::new();
static APP_HANDLE: OnceLock<Mutex<Option<tauri::AppHandle>>> = OnceLock::new();
static WORKERS_STARTED: AtomicBool = AtomicBool::new(false);

const WM_USER_SYNC: u32 = 0x0400 + 41;
const WM_TIMER_HUD: usize = 1;

fn cfg_lock() -> &'static Mutex<OverlayCfg> {
    CFG_STATE.get_or_init(|| Mutex::new(OverlayCfg::default()))
}
fn hw_lock() -> &'static Mutex<(u8, i16, u8, i16, i16)> {
    HW_STATE.get_or_init(|| Mutex::new((0, -1, 0, -1, -1)))
}
fn active_cv() -> &'static (Mutex<bool>, Condvar) {
    ACTIVE_CV.get_or_init(|| (Mutex::new(false), Condvar::new()))
}
fn hwnd_lock() -> &'static Mutex<isize> {
    OVERLAY_HWND.get_or_init(|| Mutex::new(0))
}
fn app_lock() -> &'static Mutex<Option<tauri::AppHandle>> {
    APP_HANDLE.get_or_init(|| Mutex::new(None))
}

fn wait_until_active() {
    let (m, cv) = active_cv();
    let mut on = m.lock().unwrap_or_else(|e| e.into_inner());
    while !*on {
        on = cv.wait(on).unwrap_or_else(|e| e.into_inner());
    }
}

fn set_active(on: bool) {
    OVERLAY_ACTIVE.store(on, Ordering::SeqCst);
    let (m, cv) = active_cv();
    if let Ok(mut g) = m.lock() {
        *g = on;
        cv.notify_all();
    }
}

fn current_stats() -> LiveStats {
    let (cpu, cpu_temp, ram, gpu, gpu_temp) = *hw_lock().lock().unwrap_or_else(|e| e.into_inner());
    LiveStats {
        fps: FPS_VAL.load(Ordering::Relaxed),
        ms_x10: MS_X10.load(Ordering::Relaxed),
        cpu,
        cpu_temp,
        ram,
        gpu,
        gpu_temp,
    }
}

// ---------------------------------------------------------------------------
// API Tauri
// ---------------------------------------------------------------------------

fn ensure_started(app: &tauri::AppHandle) {
    if let Ok(mut g) = app_lock().lock() {
        *g = Some(app.clone());
    }
    if WORKERS_STARTED.swap(true, Ordering::SeqCst) {
        return;
    }
    thread::spawn(fps_sensor_loop);
    thread::spawn(hw_sampler_loop);
    thread::spawn(overlay_window_thread);
    // Pequena espera para garantir que o HWND foi criado na 1ª chamada.
    for _ in 0..40 {
        if *hwnd_lock().lock().unwrap_or_else(|e| e.into_inner()) != 0 {
            break;
        }
        thread::sleep(Duration::from_millis(10));
    }
}

#[tauri::command]
pub fn overlay_set(app: tauri::AppHandle, cfg: OverlayCfg) -> Result<(), String> {
    ensure_started(&app);
    let wanted = cfg.visible || cfg.draggable;
    WANTED.store(wanted, Ordering::SeqCst);
    let active = wanted && !SUPPRESSED.load(Ordering::SeqCst);
    {
        let mut g = cfg_lock().lock().unwrap_or_else(|e| e.into_inner());
        *g = cfg;
    }
    set_active(active);
    let hwnd = *hwnd_lock().lock().unwrap_or_else(|e| e.into_inner());
    if hwnd != 0 {
        unsafe {
            PostMessageW(hwnd, WM_USER_SYNC, 0, 0);
        }
    }
    Ok(())
}

/// Liga/desliga a exceção do Game Hub: enquanto estiver `true` o quadro fica escondido; ao voltar a `false`
/// regressa ao que a UI tinha pedido. Chamado pelo vigia de processos do Launcher.
pub fn set_suppressed(on: bool) {
    if SUPPRESSED.swap(on, Ordering::SeqCst) == on {
        return;
    }
    set_active(WANTED.load(Ordering::SeqCst) && !on);
    let hwnd = *hwnd_lock().lock().unwrap_or_else(|e| e.into_inner());
    if hwnd != 0 {
        unsafe {
            PostMessageW(hwnd, WM_USER_SYNC, 0, 0);
        }
    }
}

/// `true` se algum dos processos em execução é o Game Hub (`game-hub.exe`). Recebe caminhos em minúsculas.
pub fn game_hub_running<'a>(paths: impl IntoIterator<Item = &'a String>) -> bool {
    paths.into_iter().any(|p| p.rsplit(['\\', '/']).next() == Some("game-hub.exe"))
}

pub fn shutdown() {
    set_active(false);
    let hwnd = *hwnd_lock().lock().unwrap_or_else(|e| e.into_inner());
    if hwnd != 0 {
        unsafe {
            PostMessageW(hwnd, WM_CLOSE, 0, 0);
        }
    }
}

// ---------------------------------------------------------------------------
// Sensor de FPS real: DXGI 1.2 Desktop Duplication (sem admin, anti-cheat safe)
// com fallback DwmGetCompositionTimingInfo
// ---------------------------------------------------------------------------

#[repr(C)]
#[derive(Clone, Copy)]
struct Guid {
    d1: u32,
    d2: u16,
    d3: u16,
    d4: [u8; 8],
}

const IID_IDXGIFACTORY1: Guid = Guid {
    d1: 0x770a_ae78,
    d2: 0xf26f,
    d3: 0x4dba,
    d4: [0xa8, 0x29, 0x25, 0x3c, 0x83, 0xd1, 0xb3, 0x87],
};
const IID_IDXGIOUTPUT1: Guid = Guid {
    d1: 0x00cd_dea8,
    d2: 0x939b,
    d3: 0x4b83,
    d4: [0xa3, 0x40, 0xa6, 0x85, 0x22, 0x66, 0x66, 0xcc],
};

#[repr(C)]
struct DxgiPointerPos {
    x: i32,
    y: i32,
    visible: i32,
}

#[repr(C)]
struct DxgiFrameInfo {
    last_present_time: i64,
    last_mouse_update_time: i64,
    accumulated_frames: u32,
    rects_coalesced: i32,
    protected_content_masked_out: i32,
    pointer_position: DxgiPointerPos,
    total_metadata_buffer_size: u32,
    pointer_shape_buffer_size: u32,
}

#[inline]
unsafe fn com_vtbl(obj: *mut c_void) -> *const *const c_void {
    *(obj as *const *const *const c_void)
}

unsafe fn com_release(obj: *mut c_void) {
    if !obj.is_null() {
        let f: extern "system" fn(*mut c_void) -> u32 = std::mem::transmute(*com_vtbl(obj).add(2));
        f(obj);
    }
}

#[repr(C)]
struct DxgiOutputDesc {
    device_name: [u16; 32],
    desktop_rect: [i32; 4],
    attached_to_desktop: i32,
    rotation: u32,
    monitor: isize,
}

struct DxgiDupl {
    device: *mut c_void,
    context: *mut c_void,
    dupl: *mut c_void,
    monitor: isize,
}

impl Drop for DxgiDupl {
    fn drop(&mut self) {
        unsafe {
            com_release(self.dupl);
            com_release(self.context);
            com_release(self.device);
        }
    }
}

fn foreground_monitor() -> isize {
    #[link(name = "user32")]
    extern "system" {
        fn GetForegroundWindow() -> isize;
        fn MonitorFromWindow(hwnd: isize, flags: u32) -> isize;
    }
    unsafe {
        let fg = GetForegroundWindow();
        if fg != 0 {
            MonitorFromWindow(fg, 2) // MONITOR_DEFAULTTONEAREST = 2
        } else {
            0
        }
    }
}

fn load_proc(dll: &str, name: &[u8]) -> Option<*const c_void> {
    use windows_sys::Win32::System::LibraryLoader::{GetProcAddress, LoadLibraryW};
    let w: Vec<u16> = dll.encode_utf16().chain(std::iter::once(0)).collect();
    unsafe {
        let h = LoadLibraryW(w.as_ptr());
        if h.is_null() {
            return None;
        }
        GetProcAddress(h, name.as_ptr()).map(|f| f as *const c_void)
    }
}

fn init_dxgi_duplication(prefer_monitor: isize) -> Option<DxgiDupl> {
    type CreateFactoryFn = extern "system" fn(*const Guid, *mut *mut c_void) -> i32;
    type CreateDeviceFn = extern "system" fn(
        *mut c_void,
        u32,
        isize,
        u32,
        *const u32,
        u32,
        u32,
        *mut *mut c_void,
        *mut u32,
        *mut *mut c_void,
    ) -> i32;

    let create_factory: CreateFactoryFn = unsafe { std::mem::transmute(load_proc("dxgi.dll", b"CreateDXGIFactory1\0")?) };
    let create_device: CreateDeviceFn = unsafe { std::mem::transmute(load_proc("d3d11.dll", b"D3D11CreateDevice\0")?) };

    unsafe {
        let mut factory: *mut c_void = std::ptr::null_mut();
        if create_factory(&IID_IDXGIFACTORY1, &mut factory) < 0 || factory.is_null() {
            return None;
        }
        let enum_adapters1: extern "system" fn(*mut c_void, u32, *mut *mut c_void) -> i32 =
            std::mem::transmute(*com_vtbl(factory).add(12));

        // 1ª passagem: tenta o monitor onde está o jogo em foco; 2ª passagem: qualquer monitor ligado.
        let mut result: Option<DxgiDupl> = None;
        let passes = if prefer_monitor != 0 { 2 } else { 1 };
        for pass in 0..passes {
            let match_only = pass == 0 && prefer_monitor != 0;
            for ai in 0..8u32 {
                let mut adapter: *mut c_void = std::ptr::null_mut();
                if enum_adapters1(factory, ai, &mut adapter) < 0 || adapter.is_null() {
                    break;
                }
                let enum_outputs: extern "system" fn(*mut c_void, u32, *mut *mut c_void) -> i32 =
                    std::mem::transmute(*com_vtbl(adapter).add(7));
                for oi in 0..8u32 {
                    let mut output: *mut c_void = std::ptr::null_mut();
                    if enum_outputs(adapter, oi, &mut output) < 0 || output.is_null() {
                        break;
                    }
                    let get_desc: extern "system" fn(*mut c_void, *mut DxgiOutputDesc) -> i32 =
                        std::mem::transmute(*com_vtbl(output).add(7));
                    let mut desc: DxgiOutputDesc = std::mem::zeroed();
                    let mon = if get_desc(output, &mut desc) >= 0 { desc.monitor } else { 0 };
                    if match_only && mon != prefer_monitor {
                        com_release(output);
                        continue;
                    }
                    let qi: extern "system" fn(*mut c_void, *const Guid, *mut *mut c_void) -> i32 =
                        std::mem::transmute(*com_vtbl(output).add(0));
                    let mut output1: *mut c_void = std::ptr::null_mut();
                    if qi(output, &IID_IDXGIOUTPUT1, &mut output1) >= 0 && !output1.is_null() {
                        let mut device: *mut c_void = std::ptr::null_mut();
                        let mut context: *mut c_void = std::ptr::null_mut();
                        // D3D_DRIVER_TYPE_UNKNOWN = 0 quando adapter != null, D3D11_SDK_VERSION = 7.
                        if create_device(adapter, 0, 0, 0, std::ptr::null(), 0, 7, &mut device, std::ptr::null_mut(), &mut context) >= 0
                            && !device.is_null()
                        {
                            let dup_fn: extern "system" fn(*mut c_void, *mut c_void, *mut *mut c_void) -> i32 =
                                std::mem::transmute(*com_vtbl(output1).add(22));
                            let mut dupl: *mut c_void = std::ptr::null_mut();
                            if dup_fn(output1, device, &mut dupl) >= 0 && !dupl.is_null() {
                                result = Some(DxgiDupl { device, context, dupl, monitor: mon });
                            } else {
                                com_release(context);
                                com_release(device);
                            }
                        }
                        com_release(output1);
                    }
                    com_release(output);
                    if result.is_some() {
                        break;
                    }
                }
                com_release(adapter);
                if result.is_some() {
                    break;
                }
            }
            if result.is_some() {
                break;
            }
        }
        com_release(factory);
        result
    }
}

fn qpc_freq() -> f64 {
    extern "system" {
        fn QueryPerformanceFrequency(lp_frequency: *mut i64) -> i32;
    }
    let mut f: i64 = 1;
    unsafe {
        QueryPerformanceFrequency(&mut f);
    }
    f.max(1) as f64
}

fn dwm_frames_presented() -> Option<u64> {
    #[repr(C)]
    struct DwmTiming {
        cb_size: u32,
        rest: [u8; 288],
    }
    type DwmTimingFn = extern "system" fn(isize, *mut DwmTiming) -> i32;
    static FN: OnceLock<Option<DwmTimingFn>> = OnceLock::new();
    let f = (*FN.get_or_init(|| load_proc("dwmapi.dll", b"DwmGetCompositionTimingInfo\0").map(|p| unsafe { std::mem::transmute(p) })))?;
    // Em x86_64 Windows, DWM_TIMING_INFO tem 292 bytes (packed) e cFrame (u64) está no offset 56.
    let mut ti = DwmTiming { cb_size: 292, rest: [0; 288] };
    if f(0, &mut ti) == 0 {
        let bytes = unsafe { std::slice::from_raw_parts((&ti as *const DwmTiming) as *const u8, 292) };
        let val = u64::from_le_bytes(bytes[56..64].try_into().ok()?);
        Some(val)
    } else {
        None
    }
}

fn fps_sensor_loop() {
    let freq = qpc_freq();
    const DXGI_ERROR_WAIT_TIMEOUT: i32 = 0x887A_0027_u32 as i32;

    loop {
        wait_until_active();
        let target_mon = foreground_monitor();

        if let Some(dupl) = init_dxgi_duplication(target_mon) {
            let acquire: extern "system" fn(*mut c_void, u32, *mut DxgiFrameInfo, *mut *mut c_void) -> i32 =
                unsafe { std::mem::transmute(*com_vtbl(dupl.dupl).add(8)) };
            let release_frame: extern "system" fn(*mut c_void) -> i32 =
                unsafe { std::mem::transmute(*com_vtbl(dupl.dupl).add(14)) };

            let mut samples: VecDeque<(Instant, u32, f64)> = VecDeque::with_capacity(256);
            let mut last_qpc: i64 = 0;
            let mut last_frame_at = Instant::now();
            let mut last_mon_check = Instant::now();

            while OVERLAY_ACTIVE.load(Ordering::Relaxed) {
                let mut info: DxgiFrameInfo = unsafe { std::mem::zeroed() };
                let mut res: *mut c_void = std::ptr::null_mut();
                let hr = acquire(dupl.dupl, 40, &mut info, &mut res);
                let now = Instant::now();

                if hr >= 0 {
                    unsafe {
                        com_release(res);
                        release_frame(dupl.dupl);
                    }
                    if info.last_present_time != 0 {
                        let count = info.accumulated_frames.max(1);
                        let dt_ms = if last_qpc > 0 && info.last_present_time > last_qpc {
                            ((info.last_present_time - last_qpc) as f64 / freq) * 1000.0 / (count as f64)
                        } else {
                            0.0
                        };
                        last_qpc = info.last_present_time;
                        last_frame_at = now;
                        samples.push_back((now, count, dt_ms));
                    }
                } else if hr != DXGI_ERROR_WAIT_TIMEOUT {
                    // DXGI_ERROR_ACCESS_LOST (mudança de resolução / Alt+Tab / UAC / MPO): recria ligação.
                    break;
                }

                // Se mudou de monitor ou o DXGI parou de receber frames durante 2.5s (ex.: MPO/DirectFlip),
                // recria a duplicação automaticamente em vez de ficar preso em "--".
                if now.duration_since(last_mon_check) >= Duration::from_millis(1500) {
                    last_mon_check = now;
                    let fg_mon = foreground_monitor();
                    if fg_mon != 0 && dupl.monitor != 0 && fg_mon != dupl.monitor {
                        break;
                    }
                }
                if now.duration_since(last_frame_at) >= Duration::from_millis(2500) {
                    // Só reinicia DXGI (e preserva o último valor durante a reconexão breve).
                    break;
                }

                // Mantém janela deslizante de 1 segundo para FPS e frametime suaves e precisos.
                while let Some(&(t, _, _)) = samples.front() {
                    if now.duration_since(t) > Duration::from_secs(1) {
                        samples.pop_front();
                    } else {
                        break;
                    }
                }
                let total_frames: u32 = samples.iter().map(|s| s.1).sum();
                if total_frames > 0 {
                    let (ms_sum, ms_n) = samples
                        .iter()
                        .filter(|s| s.2 > 0.1 && s.2 < 500.0)
                        .fold((0.0, 0u32), |(a, n), s| (a + s.2, n + 1));
                    let avg_ms = if ms_n > 0 {
                        ms_sum / (ms_n as f64)
                    } else {
                        1000.0 / (total_frames as f64)
                    };
                    FPS_VAL.store(total_frames, Ordering::Relaxed);
                    MS_X10.store((avg_ms * 10.0).round() as u32, Ordering::Relaxed);
                } else if now.duration_since(last_frame_at) >= Duration::from_millis(1800) {
                    // Só limpa para "--" se o ecrã estiver mesmo estático há quase 2s.
                    FPS_VAL.store(0, Ordering::Relaxed);
                    MS_X10.store(0, Ordering::Relaxed);
                }
            }
            drop(dupl);
            if OVERLAY_ACTIVE.load(Ordering::Relaxed) {
                thread::sleep(Duration::from_millis(200));
            } else {
                FPS_VAL.store(0, Ordering::Relaxed);
                MS_X10.store(0, Ordering::Relaxed);
            }
        } else {
            // Fallback DWM temporário (máx. 2s) — volta sempre a tentar DXGI para nunca ficar preso.
            let mut prev = dwm_frames_presented();
            let mut prev_t = Instant::now();
            for _ in 0..4 {
                if !OVERLAY_ACTIVE.load(Ordering::Relaxed) {
                    break;
                }
                thread::sleep(Duration::from_millis(500));
                let cur = dwm_frames_presented();
                let now = Instant::now();
                if let (Some(a), Some(b)) = (prev, cur) {
                    let dt = now.duration_since(prev_t).as_secs_f64();
                    if dt > 0.1 && b > a {
                        let fps = ((b - a) as f64 / dt).round() as u32;
                        let ms = if fps > 0 { (10000.0 / fps as f64).round() as u32 } else { 0 };
                        FPS_VAL.store(fps, Ordering::Relaxed);
                        MS_X10.store(ms, Ordering::Relaxed);
                    }
                }
                prev = cur;
                prev_t = now;
            }
        }
    }
}

// ---------------------------------------------------------------------------
// Temperatura do CPU via PDH (Thermal Zone Information — sem admin, <0.2ms)
// ---------------------------------------------------------------------------

#[repr(C)]
struct PdhFmtItem {
    name: *const u16,
    status: u32,
    value: f64,
}

struct PdhCpuTemp {
    query: isize,
    counter: isize,
    high_prec: bool,
    collect: extern "system" fn(isize) -> u32,
    get_arr: extern "system" fn(isize, u32, *mut u32, *mut u32, *mut c_void) -> u32,
    close: extern "system" fn(isize) -> u32,
}

impl Drop for PdhCpuTemp {
    fn drop(&mut self) {
        if self.query != 0 {
            (self.close)(self.query);
        }
    }
}

impl PdhCpuTemp {
    fn open() -> Option<Self> {
        type OpenFn = extern "system" fn(*const u16, usize, *mut isize) -> u32;
        type AddFn = extern "system" fn(isize, *const u16, usize, *mut isize) -> u32;
        type CollectFn = extern "system" fn(isize) -> u32;
        type ArrFn = extern "system" fn(isize, u32, *mut u32, *mut u32, *mut c_void) -> u32;
        type CloseFn = extern "system" fn(isize) -> u32;

        let open_q: OpenFn = unsafe { std::mem::transmute(load_proc("pdh.dll", b"PdhOpenQueryW\0")?) };
        let add_en: AddFn = unsafe { std::mem::transmute(load_proc("pdh.dll", b"PdhAddEnglishCounterW\0")?) };
        let collect: CollectFn = unsafe { std::mem::transmute(load_proc("pdh.dll", b"PdhCollectQueryData\0")?) };
        let get_arr: ArrFn = unsafe { std::mem::transmute(load_proc("pdh.dll", b"PdhGetFormattedCounterArrayW\0")?) };
        let close: CloseFn = unsafe { std::mem::transmute(load_proc("pdh.dll", b"PdhCloseQuery\0")?) };

        let mut query: isize = 0;
        if open_q(std::ptr::null(), 0, &mut query) != 0 || query == 0 {
            return None;
        }
        let mut counter: isize = 0;
        let hp: Vec<u16> = "\\Thermal Zone Information(*)\\High Precision Temperature\0".encode_utf16().collect();
        if add_en(query, hp.as_ptr(), 0, &mut counter) == 0 && counter != 0 {
            return Some(Self { query, counter, high_prec: true, collect, get_arr, close });
        }
        let std_t: Vec<u16> = "\\Thermal Zone Information(*)\\Temperature\0".encode_utf16().collect();
        if add_en(query, std_t.as_ptr(), 0, &mut counter) == 0 && counter != 0 {
            return Some(Self { query, counter, high_prec: false, collect, get_arr, close });
        }
        close(query);
        None
    }

    fn read_celsius(&self) -> i16 {
        const PDH_FMT_DOUBLE: u32 = 0x0000_0200;
        const PDH_MORE_DATA: u32 = 0x8000_07D2;
        if (self.collect)(self.query) != 0 {
            return -1;
        }
        let mut buf_sz: u32 = 0;
        let mut count: u32 = 0;
        let r = (self.get_arr)(self.counter, PDH_FMT_DOUBLE, &mut buf_sz, &mut count, std::ptr::null_mut());
        if (r != 0 && r != PDH_MORE_DATA) || buf_sz == 0 {
            return -1;
        }
        let mut buf = vec![0u8; buf_sz as usize];
        if (self.get_arr)(self.counter, PDH_FMT_DOUBLE, &mut buf_sz, &mut count, buf.as_mut_ptr() as *mut c_void) != 0 {
            return -1;
        }
        let item_sz = std::mem::size_of::<PdhFmtItem>();
        let mut best: f64 = -1.0;
        for i in 0..(count as usize) {
            if (i + 1) * item_sz > buf.len() {
                break;
            }
            let item = unsafe { &*(buf.as_ptr().add(i * item_sz) as *const PdhFmtItem) };
            if item.status != 0 || !item.value.is_finite() {
                continue;
            }
            let c = if self.high_prec {
                item.value / 10.0 - 273.15
            } else {
                item.value - 273.15
            };
            if (15.0..=125.0).contains(&c) && c > best {
                best = c;
            }
        }
        if best > 0.0 { best.round() as i16 } else { -1 }
    }
}

// ---------------------------------------------------------------------------
// Amostrador ligeiro de CPU / RAM / GPU (só corre quando o overlay está visível)
// ---------------------------------------------------------------------------

fn hw_sampler_loop() {
    use windows_sys::Win32::Foundation::FILETIME;
    use windows_sys::Win32::System::SystemInformation::{GlobalMemoryStatusEx, MEMORYSTATUSEX};
    use windows_sys::Win32::System::Threading::GetSystemTimes;

    let mut last_cpu: Option<(u64, u64, u64)> = None;
    let mut nv_present = true;
    let mut pdh_temp = PdhCpuTemp::open();

    loop {
        wait_until_active();
        let cfg = cfg_lock().lock().unwrap_or_else(|e| e.into_inner()).clone();
        if cfg.compact || (!cfg.show_cpu && !cfg.show_gpu && !cfg.show_ram) {
            thread::sleep(Duration::from_millis(800));
            continue;
        }

        // CPU % + Temperatura
        let mut cpu_pct = 0u8;
        let mut cpu_temp = -1i16;
        if cfg.show_cpu {
            let ft = |f: FILETIME| ((f.dwHighDateTime as u64) << 32) | f.dwLowDateTime as u64;
            let (mut i, mut k, mut u) = unsafe { (std::mem::zeroed(), std::mem::zeroed(), std::mem::zeroed()) };
            if unsafe { GetSystemTimes(&mut i, &mut k, &mut u) } != 0 {
                let cur = (ft(i), ft(k), ft(u));
                if let Some((pi, pk, pu)) = last_cpu {
                    let idle = cur.0.saturating_sub(pi);
                    let total = cur.1.saturating_sub(pk) + cur.2.saturating_sub(pu);
                    if total > 0 {
                        cpu_pct = ((1.0 - idle as f32 / total as f32).clamp(0.0, 1.0) * 100.0).round() as u8;
                    }
                }
                last_cpu = Some(cur);
            }
            if pdh_temp.is_none() {
                pdh_temp = PdhCpuTemp::open();
            }
            if let Some(p) = &pdh_temp {
                cpu_temp = p.read_celsius();
            }
        }

        // RAM %
        let mut ram_pct = 0u8;
        if cfg.show_ram {
            unsafe {
                let mut m: MEMORYSTATUSEX = std::mem::zeroed();
                m.dwLength = std::mem::size_of::<MEMORYSTATUSEX>() as u32;
                if GlobalMemoryStatusEx(&mut m) != 0 {
                    ram_pct = (m.dwMemoryLoad as u8).min(100);
                }
            }
        }

        // GPU NVIDIA % + Temp (nvidia-smi em drivers recentes devolve temperatura em float, ex.: "33, 77.57")
        let (mut gpu_pct, mut gpu_temp) = (-1i16, -1i16);
        if cfg.show_gpu && nv_present {
            let smi = [
                r"C:\Windows\System32\nvidia-smi.exe",
                r"C:\Program Files\NVIDIA Corporation\NVSMI\nvidia-smi.exe",
                "nvidia-smi",
            ]
            .into_iter()
            .find(|p| *p == "nvidia-smi" || std::path::Path::new(p).is_file())
            .unwrap_or("nvidia-smi");
            match Command::new(smi)
                .args(["--query-gpu=utilization.gpu,temperature.gpu", "--format=csv,noheader,nounits"])
                .creation_flags(CREATE_NO_WINDOW)
                .output()
            {
                Ok(o) if o.status.success() => {
                    let s = String::from_utf8_lossy(&o.stdout);
                    let vals: Vec<f32> = s
                        .lines()
                        .next()
                        .unwrap_or("")
                        .split(',')
                        .filter_map(|x| x.trim().parse::<f32>().ok())
                        .collect();
                    if !vals.is_empty() {
                        gpu_pct = vals[0].round().clamp(0.0, 100.0) as i16;
                        if vals.len() >= 2 {
                            gpu_temp = vals[1].round().clamp(-1.0, 150.0) as i16;
                        }
                    }
                }
                Err(_) => nv_present = false,
                _ => {}
            }
        }

        if let Ok(mut g) = hw_lock().lock() {
            *g = (cpu_pct, cpu_temp, ram_pct, gpu_pct, gpu_temp);
        }
        thread::sleep(Duration::from_millis(1200));
    }
}

// ---------------------------------------------------------------------------
// Janela Win32 Layered + Renderização GDI+ (transparente, anti-aliased, arrastável)
// ---------------------------------------------------------------------------

const WS_POPUP: u32 = 0x8000_0000;
const WS_EX_TOPMOST: u32 = 0x0000_0008;
const WS_EX_TRANSPARENT: u32 = 0x0000_0020;
const WS_EX_TOOLWINDOW: u32 = 0x0000_0080;
const WS_EX_LAYERED: u32 = 0x0008_0000;
const WS_EX_NOACTIVATE: u32 = 0x0800_0000;

const GWL_EXSTYLE: i32 = -20;
const HWND_TOPMOST: isize = -1;
const SWP_NOSIZE: u32 = 0x0001;
const SWP_NOMOVE: u32 = 0x0002;
const SWP_NOACTIVATE: u32 = 0x0010;
const SWP_FRAMECHANGED: u32 = 0x0020;
const SW_HIDE: i32 = 0;
const SW_SHOWNOACTIVATE: i32 = 4;
const ULW_ALPHA: u32 = 0x0000_0002;
const AC_SRC_OVER: u8 = 0;
const AC_SRC_ALPHA: u8 = 1;
const WDA_EXCLUDEFROMCAPTURE: u32 = 0x11;

const WM_CLOSE: u32 = 0x0010;
const WM_DESTROY: u32 = 0x0002;
const WM_TIMER: u32 = 0x0113;
const WM_LBUTTONDOWN: u32 = 0x0201;
const WM_RBUTTONUP: u32 = 0x0205;
const WM_NCLBUTTONDOWN: u32 = 0x00A1;
const WM_KEYDOWN: u32 = 0x0100;
const WM_SETCURSOR: u32 = 0x0020;
const HTCAPTION: usize = 2;
const VK_ESCAPE: usize = 0x1B;

const SM_CXSCREEN: i32 = 0;
const SM_CYSCREEN: i32 = 1;
const SM_XVIRTUALSCREEN: i32 = 76;
const SM_YVIRTUALSCREEN: i32 = 77;
const SM_CXVIRTUALSCREEN: i32 = 78;
const SM_CYVIRTUALSCREEN: i32 = 79;

#[repr(C)]
struct Point {
    x: i32,
    y: i32,
}
#[repr(C)]
struct Size {
    cx: i32,
    cy: i32,
}
#[repr(C)]
struct Rect {
    left: i32,
    top: i32,
    right: i32,
    bottom: i32,
}
#[repr(C)]
struct BlendFunction {
    blend_op: u8,
    blend_flags: u8,
    source_constant_alpha: u8,
    alpha_format: u8,
}
#[repr(C)]
struct WndClassExW {
    cb_size: u32,
    style: u32,
    lpfn_wnd_proc: unsafe extern "system" fn(isize, u32, usize, isize) -> isize,
    cb_cls_extra: i32,
    cb_wnd_extra: i32,
    h_instance: isize,
    h_icon: isize,
    h_cursor: isize,
    hbr_background: isize,
    lpsz_menu_name: *const u16,
    lpsz_class_name: *const u16,
    h_icon_sm: isize,
}
#[repr(C)]
struct Msg {
    hwnd: isize,
    message: u32,
    w_param: usize,
    l_param: isize,
    time: u32,
    pt: Point,
}
#[repr(C)]
struct BitmapInfoHeader {
    bi_size: u32,
    bi_width: i32,
    bi_height: i32,
    bi_planes: u16,
    bi_bit_count: u16,
    bi_compression: u32,
    bi_size_image: u32,
    bi_x_pels: i32,
    bi_y_pels: i32,
    bi_clr_used: u32,
    bi_clr_important: u32,
}
#[repr(C)]
struct BitmapInfo {
    header: BitmapInfoHeader,
    colors: [u32; 1],
}

#[link(name = "user32")]
extern "system" {
    fn RegisterClassExW(wc: *const WndClassExW) -> u16;
    fn CreateWindowExW(
        ex_style: u32,
        class_name: *const u16,
        window_name: *const u16,
        style: u32,
        x: i32,
        y: i32,
        w: i32,
        h: i32,
        parent: isize,
        menu: isize,
        inst: isize,
        param: *mut c_void,
    ) -> isize;
    fn DefWindowProcW(hwnd: isize, msg: u32, w: usize, l: isize) -> isize;
    fn GetMessageW(msg: *mut Msg, hwnd: isize, min: u32, max: u32) -> i32;
    fn TranslateMessage(msg: *const Msg) -> i32;
    fn DispatchMessageW(msg: *const Msg) -> isize;
    fn PostMessageW(hwnd: isize, msg: u32, w: usize, l: isize) -> i32;
    fn SendMessageW(hwnd: isize, msg: u32, w: usize, l: isize) -> isize;
    fn PostQuitMessage(code: i32);
    fn DestroyWindow(hwnd: isize) -> i32;
    fn ShowWindow(hwnd: isize, cmd: i32) -> i32;
    fn SetWindowPos(hwnd: isize, after: isize, x: i32, y: i32, cx: i32, cy: i32, flags: u32) -> i32;
    fn GetWindowLongPtrW(hwnd: isize, idx: i32) -> isize;
    fn SetWindowLongPtrW(hwnd: isize, idx: i32, val: isize) -> isize;
    fn GetWindowRect(hwnd: isize, rect: *mut Rect) -> i32;
    fn SetTimer(hwnd: isize, id: usize, elapse: u32, f: isize) -> usize;
    fn KillTimer(hwnd: isize, id: usize) -> i32;
    fn ReleaseCapture() -> i32;
    fn GetSystemMetrics(idx: i32) -> i32;
    fn LoadCursorW(inst: isize, name: usize) -> isize;
    fn SetCursor(hcursor: isize) -> isize;
    fn GetDC(hwnd: isize) -> isize;
    fn ReleaseDC(hwnd: isize, hdc: isize) -> i32;
    fn UpdateLayeredWindow(
        hwnd: isize,
        hdc_dst: isize,
        ppt_dst: *const Point,
        psize: *const Size,
        hdc_src: isize,
        ppt_src: *const Point,
        cr_key: u32,
        pblend: *const BlendFunction,
        flags: u32,
    ) -> i32;
    fn SetWindowDisplayAffinity(hwnd: isize, affinity: u32) -> i32;
}

#[link(name = "gdi32")]
extern "system" {
    fn CreateCompatibleDC(hdc: isize) -> isize;
    fn DeleteDC(hdc: isize) -> i32;
    fn CreateDIBSection(hdc: isize, pbmi: *const BitmapInfo, usage: u32, bits: *mut *mut c_void, sec: isize, off: u32) -> isize;
    fn SelectObject(hdc: isize, obj: isize) -> isize;
    fn DeleteObject(obj: isize) -> i32;
}

// GDI+ Flat API carregada dinamicamente de gdiplus.dll (sem dependências extra de linker)
#[repr(C)]
struct GdiplusStartupInput {
    version: u32,
    debug_cb: usize,
    suppress_bg: i32,
    suppress_codecs: i32,
}
#[repr(C)]
struct RectF {
    x: f32,
    y: f32,
    w: f32,
    h: f32,
}

struct GdipApi {
    create_bitmap_scan0: extern "system" fn(i32, i32, i32, i32, *mut u8, *mut *mut c_void) -> i32,
    get_image_graphics: extern "system" fn(*mut c_void, *mut *mut c_void) -> i32,
    dispose_image: extern "system" fn(*mut c_void) -> i32,
    delete_graphics: extern "system" fn(*mut c_void) -> i32,
    set_smoothing: extern "system" fn(*mut c_void, i32) -> i32,
    set_text_hint: extern "system" fn(*mut c_void, i32) -> i32,
    graphics_clear: extern "system" fn(*mut c_void, u32) -> i32,
    create_solid_fill: extern "system" fn(u32, *mut *mut c_void) -> i32,
    delete_brush: extern "system" fn(*mut c_void) -> i32,
    create_pen: extern "system" fn(u32, f32, i32, *mut *mut c_void) -> i32,
    delete_pen: extern "system" fn(*mut c_void) -> i32,
    create_path: extern "system" fn(i32, *mut *mut c_void) -> i32,
    delete_path: extern "system" fn(*mut c_void) -> i32,
    add_arc: extern "system" fn(*mut c_void, f32, f32, f32, f32, f32, f32) -> i32,
    close_figure: extern "system" fn(*mut c_void) -> i32,
    fill_path: extern "system" fn(*mut c_void, *mut c_void, *mut c_void) -> i32,
    draw_path: extern "system" fn(*mut c_void, *mut c_void, *mut c_void) -> i32,
    draw_line: extern "system" fn(*mut c_void, *mut c_void, f32, f32, f32, f32) -> i32,
    create_family: extern "system" fn(*const u16, *mut c_void, *mut *mut c_void) -> i32,
    delete_family: extern "system" fn(*mut c_void) -> i32,
    create_font: extern "system" fn(*mut c_void, f32, i32, i32, *mut *mut c_void) -> i32,
    delete_font: extern "system" fn(*mut c_void) -> i32,
    draw_string: extern "system" fn(*mut c_void, *const u16, i32, *mut c_void, *const RectF, *mut c_void, *mut c_void) -> i32,
}

static GDIP: OnceLock<Option<GdipApi>> = OnceLock::new();

fn gdip() -> Option<&'static GdipApi> {
    GDIP.get_or_init(|| {
        type StartupFn = extern "system" fn(*mut usize, *const GdiplusStartupInput, *mut c_void) -> i32;
        let startup: StartupFn = unsafe { std::mem::transmute(load_proc("gdiplus.dll", b"GdiplusStartup\0")?) };
        let input = GdiplusStartupInput { version: 1, debug_cb: 0, suppress_bg: 0, suppress_codecs: 0 };
        let mut token: usize = 0;
        if startup(&mut token, &input, std::ptr::null_mut()) != 0 {
            return None;
        }
        unsafe {
            Some(GdipApi {
                create_bitmap_scan0: std::mem::transmute(load_proc("gdiplus.dll", b"GdipCreateBitmapFromScan0\0")?),
                get_image_graphics: std::mem::transmute(load_proc("gdiplus.dll", b"GdipGetImageGraphicsContext\0")?),
                dispose_image: std::mem::transmute(load_proc("gdiplus.dll", b"GdipDisposeImage\0")?),
                delete_graphics: std::mem::transmute(load_proc("gdiplus.dll", b"GdipDeleteGraphics\0")?),
                set_smoothing: std::mem::transmute(load_proc("gdiplus.dll", b"GdipSetSmoothingMode\0")?),
                set_text_hint: std::mem::transmute(load_proc("gdiplus.dll", b"GdipSetTextRenderingHint\0")?),
                graphics_clear: std::mem::transmute(load_proc("gdiplus.dll", b"GdipGraphicsClear\0")?),
                create_solid_fill: std::mem::transmute(load_proc("gdiplus.dll", b"GdipCreateSolidFill\0")?),
                delete_brush: std::mem::transmute(load_proc("gdiplus.dll", b"GdipDeleteBrush\0")?),
                create_pen: std::mem::transmute(load_proc("gdiplus.dll", b"GdipCreatePen1\0")?),
                delete_pen: std::mem::transmute(load_proc("gdiplus.dll", b"GdipDeletePen\0")?),
                create_path: std::mem::transmute(load_proc("gdiplus.dll", b"GdipCreatePath\0")?),
                delete_path: std::mem::transmute(load_proc("gdiplus.dll", b"GdipDeletePath\0")?),
                add_arc: std::mem::transmute(load_proc("gdiplus.dll", b"GdipAddPathArc\0")?),
                close_figure: std::mem::transmute(load_proc("gdiplus.dll", b"GdipClosePathFigure\0")?),
                fill_path: std::mem::transmute(load_proc("gdiplus.dll", b"GdipFillPath\0")?),
                draw_path: std::mem::transmute(load_proc("gdiplus.dll", b"GdipDrawPath\0")?),
                draw_line: std::mem::transmute(load_proc("gdiplus.dll", b"GdipDrawLine\0")?),
                create_family: std::mem::transmute(load_proc("gdiplus.dll", b"GdipCreateFontFamilyFromName\0")?),
                delete_family: std::mem::transmute(load_proc("gdiplus.dll", b"GdipDeleteFontFamily\0")?),
                create_font: std::mem::transmute(load_proc("gdiplus.dll", b"GdipCreateFont\0")?),
                delete_font: std::mem::transmute(load_proc("gdiplus.dll", b"GdipDeleteFont\0")?),
                draw_string: std::mem::transmute(load_proc("gdiplus.dll", b"GdipDrawString\0")?),
            })
        }
    })
    .as_ref()
}

fn hud_dimensions(cfg: &OverlayCfg, st: LiveStats) -> (i32, i32) {
    let mut extra_w = 0i32;
    if !cfg.compact {
        if cfg.show_cpu { extra_w += if st.cpu_temp > 0 { 112 } else { 78 }; }
        if cfg.show_gpu && st.gpu >= 0 { extra_w += if st.gpu_temp > 0 { 112 } else { 78 }; }
        if cfg.show_ram { extra_w += 78; }
    }
    let mut w = 96; // FPS
    if cfg.show_ms { w += 64; }
    if extra_w > 0 { w += 14 + extra_w; }
    if cfg.draggable { w = w.max(240); }
    let h = if cfg.draggable { 58 } else { 38 };
    (w, h)
}

fn compute_origin(cfg: &OverlayCfg, w: i32, h: i32) -> (i32, i32) {
    let margin = 16;
    let sw = unsafe { GetSystemMetrics(SM_CXSCREEN) }.max(640);
    let sh = unsafe { GetSystemMetrics(SM_CYSCREEN) }.max(480);
    let vx = unsafe { GetSystemMetrics(SM_XVIRTUALSCREEN) };
    let vy = unsafe { GetSystemMetrics(SM_YVIRTUALSCREEN) };
    let vw = unsafe { GetSystemMetrics(SM_CXVIRTUALSCREEN) }.max(sw);
    let vh = unsafe { GetSystemMetrics(SM_CYVIRTUALSCREEN) }.max(sh);

    if cfg.position == "custom" {
        if let (Some(cx), Some(cy)) = (cfg.x, cfg.y) {
            let x = cx.clamp(vx, vx + vw - w);
            let y = cy.clamp(vy, vy + vh - h);
            return (x, y);
        }
    }
    match cfg.position.as_str() {
        "top-center" => ((sw - w) / 2, margin),
        "top-right" => (sw - w - margin, margin),
        "bottom-left" => (margin, sh - h - margin - 48),
        "bottom-center" => ((sw - w) / 2, sh - h - margin - 48),
        "bottom-right" => (sw - w - margin, sh - h - margin - 48),
        _ => (margin, margin),
    }
}

fn draw_text(g: &GdipApi, gfx: *mut c_void, font: *mut c_void, color: u32, text: &str, x: f32, y: f32, w: f32, h: f32) {
    let wide: Vec<u16> = text.encode_utf16().collect();
    let mut brush: *mut c_void = std::ptr::null_mut();
    (g.create_solid_fill)(color, &mut brush);
    if !brush.is_null() {
        let rect = RectF { x, y, w, h };
        (g.draw_string)(gfx, wide.as_ptr(), wide.len() as i32, font, &rect, std::ptr::null_mut(), brush);
        (g.delete_brush)(brush);
    }
}

fn rounded_rect_path(g: &GdipApi, x: f32, y: f32, w: f32, h: f32, r: f32) -> *mut c_void {
    let mut path: *mut c_void = std::ptr::null_mut();
    (g.create_path)(0, &mut path);
    if !path.is_null() {
        let d = r * 2.0;
        (g.add_arc)(path, x, y, d, d, 180.0, 90.0);
        (g.add_arc)(path, x + w - d, y, d, d, 270.0, 90.0);
        (g.add_arc)(path, x + w - d, y + h - d, d, d, 0.0, 90.0);
        (g.add_arc)(path, x, y + h - d, d, d, 90.0, 90.0);
        (g.close_figure)(path);
    }
    path
}

fn render_hud(hwnd: isize, cfg: &OverlayCfg, st: LiveStats, keep_pos: bool) {
    let Some(g) = gdip() else { return };
    let (w, h) = hud_dimensions(cfg, st);
    let (x, y) = if keep_pos {
        let mut rc = Rect { left: 0, top: 0, right: 0, bottom: 0 };
        unsafe { GetWindowRect(hwnd, &mut rc); }
        (rc.left, rc.top)
    } else {
        compute_origin(cfg, w, h)
    };

    unsafe {
        let screen_dc = GetDC(0);
        let mem_dc = CreateCompatibleDC(screen_dc);
        let bmi = BitmapInfo {
            header: BitmapInfoHeader {
                bi_size: std::mem::size_of::<BitmapInfoHeader>() as u32,
                bi_width: w,
                bi_height: -h, // top-down 32-bit BGRA
                bi_planes: 1,
                bi_bit_count: 32,
                bi_compression: 0,
                bi_size_image: 0,
                bi_x_pels: 0,
                bi_y_pels: 0,
                bi_clr_used: 0,
                bi_clr_important: 0,
            },
            colors: [0],
        };
        let mut bits: *mut c_void = std::ptr::null_mut();
        let dib = CreateDIBSection(mem_dc, &bmi, 0, &mut bits, 0, 0);
        let old = SelectObject(mem_dc, dib);
        if !bits.is_null() {
            std::ptr::write_bytes(bits as *mut u8, 0, (w * h * 4) as usize);
        }

        // Usa Bitmap PixelFormat32bppPARGB (0x000E200B) diretamente sobre os pixels da DIB:
        // garante alpha pré-multiplicado nítido no texto e fundo para UpdateLayeredWindow.
        let mut gp_bmp: *mut c_void = std::ptr::null_mut();
        let mut gfx: *mut c_void = std::ptr::null_mut();
        if !bits.is_null() {
            (g.create_bitmap_scan0)(w, h, w * 4, 0x000E_200B, bits as *mut u8, &mut gp_bmp);
            if !gp_bmp.is_null() {
                (g.get_image_graphics)(gp_bmp, &mut gfx);
            }
        }
        if !gfx.is_null() {
            (g.set_smoothing)(gfx, 4); // SmoothingModeAntiAlias
            (g.set_text_hint)(gfx, 4); // TextRenderingHintAntiAlias (melhor alpha em janelas transparentes)
            (g.graphics_clear)(gfx, 0x0000_0000);

            let alpha_bg = (((cfg.opacity.clamp(40, 100) as u32) * 242) / 100).min(248);
            let bg_col = (alpha_bg << 24) | 0x0011_1115;
            let border_col = if cfg.draggable { 0xFF63_66F1 } else { 0x38A5_B4FC };
            let border_w = if cfg.draggable { 2.0 } else { 1.2 };

            let path = rounded_rect_path(g, 1.0, 1.0, (w - 2) as f32, (h - 2) as f32, 10.0);
            if !path.is_null() {
                let mut bg_brush: *mut c_void = std::ptr::null_mut();
                (g.create_solid_fill)(bg_col, &mut bg_brush);
                if !bg_brush.is_null() {
                    (g.fill_path)(gfx, bg_brush, path);
                    (g.delete_brush)(bg_brush);
                }
                let mut pen: *mut c_void = std::ptr::null_mut();
                (g.create_pen)(border_col, border_w, 2, &mut pen); // UnitPixel = 2
                if !pen.is_null() {
                    (g.draw_path)(gfx, pen, path);
                    (g.delete_pen)(pen);
                }
                (g.delete_path)(path);
            }

            // Fontes Segoe UI (Bold para valor, Regular para etiquetas)
            let fam_name: Vec<u16> = "Segoe UI\0".encode_utf16().collect();
            let mut fam: *mut c_void = std::ptr::null_mut();
            (g.create_family)(fam_name.as_ptr(), std::ptr::null_mut(), &mut fam);
            if !fam.is_null() {
                let mut f_big: *mut c_void = std::ptr::null_mut();
                let mut f_val: *mut c_void = std::ptr::null_mut();
                let mut f_lbl: *mut c_void = std::ptr::null_mut();
                (g.create_font)(fam, 17.5, 1, 2, &mut f_big); // Bold, 17.5px
                (g.create_font)(fam, 12.0, 1, 2, &mut f_val); // Bold, 12px
                (g.create_font)(fam, 10.5, 0, 2, &mut f_lbl); // Regular, 10.5px

                let fps_col = if st.fps >= 60 {
                    0xFF34_D399 // verde esmeralda
                } else if st.fps >= 35 {
                    0xFFFB_BF24 // âmbar
                } else if st.fps > 0 {
                    0xFFF8_7171 // vermelho coral
                } else {
                    0xFFA5_B4FC // indigo claro (parado / a iniciar)
                };

                let fps_txt = if st.fps > 0 { format!("{}", st.fps) } else { "--".into() };
                draw_text(g, gfx, f_big, fps_col, &fps_txt, 12.0, 7.0, 56.0, 24.0);
                draw_text(g, gfx, f_lbl, 0xB894_94A6, "FPS", 58.0, 13.0, 34.0, 18.0);

                let mut cx = 92.0f32;
                if cfg.show_ms {
                    let ms_txt = if st.ms_x10 > 0 {
                        format!("{}.{} ms", st.ms_x10 / 10, st.ms_x10 % 10)
                    } else {
                        "-- ms".into()
                    };
                    draw_text(g, gfx, f_val, 0xFFE0_E7FF, &ms_txt, cx, 11.5, 62.0, 18.0);
                    cx += 64.0;
                }

                if !cfg.compact {
                    let mut items: Vec<(&str, String, u32, f32)> = Vec::new();
                    if cfg.show_cpu {
                        let col = if st.cpu_temp >= 90 {
                            0xFFF8_7171
                        } else if st.cpu_temp >= 80 {
                            0xFFFB_BF24
                        } else {
                            0xFFF4_F4F6
                        };
                        let (val, slot) = if st.cpu_temp > 0 {
                            (format!("{}% {}°", st.cpu, st.cpu_temp), 112.0)
                        } else {
                            (format!("{}%", st.cpu), 78.0)
                        };
                        items.push(("CPU", val, col, slot));
                    }
                    if cfg.show_gpu && st.gpu >= 0 {
                        let col = if st.gpu_temp >= 85 { 0xFFF8_7171 } else { 0xFFF4_F4F6 };
                        let (val, slot) = if st.gpu_temp > 0 {
                            (format!("{}% {}°", st.gpu, st.gpu_temp), 112.0)
                        } else {
                            (format!("{}%", st.gpu), 78.0)
                        };
                        items.push(("GPU", val, col, slot));
                    }
                    if cfg.show_ram {
                        items.push(("RAM", format!("{}%", st.ram), 0xFFF4_F4F6, 78.0));
                    }
                    if !items.is_empty() {
                        let mut sep: *mut c_void = std::ptr::null_mut();
                        (g.create_pen)(0x30FF_FFFF, 1.0, 2, &mut sep);
                        if !sep.is_null() {
                            (g.draw_line)(gfx, sep, cx + 2.0, 9.0, cx + 2.0, 29.0);
                            (g.delete_pen)(sep);
                        }
                        cx += 10.0;
                        for (lbl, val, col, slot) in items {
                            draw_text(g, gfx, f_lbl, 0xB094_94A6, lbl, cx, 12.5, 30.0, 16.0);
                            draw_text(g, gfx, f_val, col, &val, cx + 29.0, 11.5, slot - 28.0, 18.0);
                            cx += slot;
                        }
                    }
                }

                if cfg.draggable {
                    draw_text(g, gfx, f_lbl, 0xFFA5_B4FC, "Arrasta para posicionar · solta para fixar", 12.0, 38.0, (w - 20) as f32, 16.0);
                }

                if !f_big.is_null() { (g.delete_font)(f_big); }
                if !f_val.is_null() { (g.delete_font)(f_val); }
                if !f_lbl.is_null() { (g.delete_font)(f_lbl); }
                (g.delete_family)(fam);
            }
            (g.delete_graphics)(gfx);
        }
        if !gp_bmp.is_null() {
            (g.dispose_image)(gp_bmp);
        }

        let pt_dst = Point { x, y };
        let pt_src = Point { x: 0, y: 0 };
        let sz = Size { cx: w, cy: h };
        let blend = BlendFunction {
            blend_op: AC_SRC_OVER,
            blend_flags: 0,
            source_constant_alpha: 255,
            alpha_format: AC_SRC_ALPHA,
        };
        UpdateLayeredWindow(hwnd, screen_dc, &pt_dst, &sz, mem_dc, &pt_src, 0, &blend, ULW_ALPHA);

        SelectObject(mem_dc, old);
        DeleteObject(dib);
        DeleteDC(mem_dc);
        ReleaseDC(0, screen_dc);
    }
}

fn apply_overlay_state(hwnd: isize, keep_pos: bool) {
    let cfg = cfg_lock().lock().unwrap_or_else(|e| e.into_inner()).clone();
    let show = cfg.visible || cfg.draggable;
    unsafe {
        let mut ex = GetWindowLongPtrW(hwnd, GWL_EXSTYLE) as u32;
        if cfg.draggable {
            ex &= !WS_EX_TRANSPARENT;
            ex &= !WS_EX_NOACTIVATE;
        } else {
            ex |= WS_EX_TRANSPARENT | WS_EX_NOACTIVATE;
        }
        SetWindowLongPtrW(hwnd, GWL_EXSTYLE, ex as isize);

        if show {
            render_hud(hwnd, &cfg, current_stats(), keep_pos);
            SetWindowPos(hwnd, HWND_TOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_FRAMECHANGED);
            ShowWindow(hwnd, SW_SHOWNOACTIVATE);
            SetTimer(hwnd, WM_TIMER_HUD, 400, 0);
        } else {
            KillTimer(hwnd, WM_TIMER_HUD);
            ShowWindow(hwnd, SW_HIDE);
        }
    }
}

fn finish_drag(hwnd: isize, save: bool) {
    let mut rc = Rect { left: 0, top: 0, right: 0, bottom: 0 };
    unsafe { GetWindowRect(hwnd, &mut rc); }
    {
        let mut g = cfg_lock().lock().unwrap_or_else(|e| e.into_inner());
        g.draggable = false;
        if save {
            g.position = "custom".into();
            g.x = Some(rc.left);
            g.y = Some(rc.top);
        }
        set_active(g.visible);
    }
    apply_overlay_state(hwnd, false);
    if save {
        if let Ok(g) = app_lock().lock() {
            if let Some(app) = g.as_ref() {
                let _ = app.emit("overlay-moved", OverlayMoved { x: rc.left, y: rc.top });
            }
        }
    }
}

unsafe extern "system" fn wnd_proc(hwnd: isize, msg: u32, w: usize, l: isize) -> isize {
    match msg {
        WM_USER_SYNC => {
            apply_overlay_state(hwnd, false);
            0
        }
        WM_TIMER if w == WM_TIMER_HUD => {
            let cfg = cfg_lock().lock().unwrap_or_else(|e| e.into_inner()).clone();
            if cfg.visible || cfg.draggable {
                render_hud(hwnd, &cfg, current_stats(), cfg.draggable);
                SetWindowPos(hwnd, HWND_TOPMOST, 0, 0, 0, 0, SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE);
            }
            0
        }
        WM_SETCURSOR => {
            let drag = cfg_lock().lock().unwrap_or_else(|e| e.into_inner()).draggable;
            if drag {
                // IDC_SIZEALL = 32646 (cursor de mover em 4 direções)
                SetCursor(LoadCursorW(0, 32646));
                return 1;
            }
            DefWindowProcW(hwnd, msg, w, l)
        }
        WM_LBUTTONDOWN => {
            let drag = cfg_lock().lock().unwrap_or_else(|e| e.into_inner()).draggable;
            if drag {
                ReleaseCapture();
                SendMessageW(hwnd, WM_NCLBUTTONDOWN, HTCAPTION, 0);
                // Quando o utilizador larga o rato, guarda automaticamente a nova posição e volta a click-through.
                finish_drag(hwnd, true);
                return 0;
            }
            0
        }
        WM_RBUTTONUP => {
            let drag = cfg_lock().lock().unwrap_or_else(|e| e.into_inner()).draggable;
            if drag {
                finish_drag(hwnd, true);
                return 0;
            }
            0
        }
        WM_KEYDOWN if w == VK_ESCAPE => {
            let drag = cfg_lock().lock().unwrap_or_else(|e| e.into_inner()).draggable;
            if drag {
                finish_drag(hwnd, false);
                return 0;
            }
            0
        }
        WM_CLOSE => {
            KillTimer(hwnd, WM_TIMER_HUD);
            DestroyWindow(hwnd);
            0
        }
        WM_DESTROY => {
            PostQuitMessage(0);
            0
        }
        _ => DefWindowProcW(hwnd, msg, w, l),
    }
}

fn overlay_window_thread() {
    let cls: Vec<u16> = "CodeNextFpsOverlay\0".encode_utf16().collect();
    let title: Vec<u16> = "CodeNext FPS\0".encode_utf16().collect();
    unsafe {
        let wc = WndClassExW {
            cb_size: std::mem::size_of::<WndClassExW>() as u32,
            style: 0,
            lpfn_wnd_proc: wnd_proc,
            cb_cls_extra: 0,
            cb_wnd_extra: 0,
            h_instance: 0,
            h_icon: 0,
            h_cursor: LoadCursorW(0, 32512),
            hbr_background: 0,
            lpsz_menu_name: std::ptr::null(),
            lpsz_class_name: cls.as_ptr(),
            h_icon_sm: 0,
        };
        RegisterClassExW(&wc);
        let ex = WS_EX_TOPMOST | WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE | WS_EX_LAYERED | WS_EX_TRANSPARENT;
        let hwnd = CreateWindowExW(ex, cls.as_ptr(), title.as_ptr(), WS_POPUP, 16, 16, 180, 38, 0, 0, 0, std::ptr::null_mut());
        if hwnd == 0 {
            return;
        }
        // Exclui o próprio quadro de FPS do Desktop Duplication para nunca distorcer a leitura de FPS.
        let _ = SetWindowDisplayAffinity(hwnd, WDA_EXCLUDEFROMCAPTURE);
        if let Ok(mut g) = hwnd_lock().lock() {
            *g = hwnd;
        }
        let mut msg: Msg = std::mem::zeroed();
        while GetMessageW(&mut msg, 0, 0, 0) > 0 {
            TranslateMessage(&msg);
            DispatchMessageW(&msg);
        }
        if let Ok(mut g) = hwnd_lock().lock() {
            *g = 0;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn detects_game_hub_only_by_exact_exe_name() {
        let yes = vec![r"c:\users\x\appdata\local\game hub\game-hub.exe".to_string()];
        assert!(game_hub_running(&yes));
        let no = vec![r"c:\games\not-game-hub.exe".to_string(), r"c:\games\game-hub.exe.bak".to_string(), r"c:\a\game-hub\other.exe".to_string()];
        assert!(!game_hub_running(&no));
    }
}
