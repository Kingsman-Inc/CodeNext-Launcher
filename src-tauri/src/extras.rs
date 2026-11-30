// Funções extra do Launcher: opções de arranque por app, programas antes/depois do jogo,
// plano de energia, cópias de segurança de saves, monitor do sistema e atalhos por app.
use super::{data_dir, documents_dir, env_dir, expand_env, is_uri, shell_open, store_launch_id, CREATE_NO_WINDOW};
use serde::{Deserialize, Serialize};
use std::fs;
use std::os::windows::process::CommandExt;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::Mutex;
use std::thread;
use std::time::Duration;
use tauri::Emitter;

// ---------------------------------------------------------------------------
// Arranque com opções: argumentos, administrador, prioridade e afinidade de CPU
// ---------------------------------------------------------------------------

#[derive(Deserialize)]
pub struct LaunchOpts {
    target: String,
    #[serde(default)]
    args: String,
    #[serde(default)]
    admin: bool,
    #[serde(default)]
    prio: String,
    #[serde(default)]
    affinity: String,
    #[serde(default)]
    dir: String,
}

fn prio_class(p: &str) -> Option<u32> {
    use windows_sys::Win32::System::Threading::{ABOVE_NORMAL_PRIORITY_CLASS, BELOW_NORMAL_PRIORITY_CLASS, HIGH_PRIORITY_CLASS, NORMAL_PRIORITY_CLASS};
    match p {
        "high" => Some(HIGH_PRIORITY_CLASS),
        "above" => Some(ABOVE_NORMAL_PRIORITY_CLASS),
        "normal" => Some(NORMAL_PRIORITY_CLASS),
        "below" => Some(BELOW_NORMAL_PRIORITY_CLASS),
        _ => None,
    }
}

/// "0-7,10" → máscara de bits (máx. 64 núcleos).
fn parse_affinity(s: &str) -> Option<u64> {
    let mut mask = 0u64;
    for part in s.split(',').map(str::trim).filter(|p| !p.is_empty()) {
        let (a, b) = match part.split_once('-') {
            Some((a, b)) => (a.trim().parse::<u32>().ok()?, b.trim().parse::<u32>().ok()?),
            None => {
                let n = part.parse::<u32>().ok()?;
                (n, n)
            }
        };
        if a > b || b > 63 {
            return None;
        }
        for i in a..=b {
            mask |= 1u64 << i;
        }
    }
    (mask != 0).then_some(mask)
}

fn procs() -> Vec<(u32, String)> {
    use windows_sys::Win32::Foundation::{CloseHandle, INVALID_HANDLE_VALUE};
    use windows_sys::Win32::System::Diagnostics::ToolHelp::{CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W, TH32CS_SNAPPROCESS};
    use windows_sys::Win32::System::Threading::{OpenProcess, QueryFullProcessImageNameW, PROCESS_QUERY_LIMITED_INFORMATION};
    let mut out = Vec::new();
    unsafe {
        let snap = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
        if snap == INVALID_HANDLE_VALUE {
            return out;
        }
        let mut e: PROCESSENTRY32W = std::mem::zeroed();
        e.dwSize = std::mem::size_of::<PROCESSENTRY32W>() as u32;
        let mut ok = Process32FirstW(snap, &mut e);
        while ok != 0 {
            let h = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, 0, e.th32ProcessID);
            if !h.is_null() {
                let mut buf = [0u16; 1024];
                let mut n = buf.len() as u32;
                if QueryFullProcessImageNameW(h, 0, buf.as_mut_ptr(), &mut n) != 0 {
                    out.push((e.th32ProcessID, String::from_utf16_lossy(&buf[..n as usize]).to_lowercase()));
                }
                CloseHandle(h);
            }
            ok = Process32NextW(snap, &mut e);
        }
        CloseHandle(snap);
    }
    out
}

/// Espera (até ~1 min) que o processo do jogo apareça e aplica-lhe prioridade/afinidade.
fn apply_proc_opts(exe: Option<String>, dir: Option<String>, prio: Option<u32>, aff: Option<u64>) {
    use windows_sys::Win32::Foundation::CloseHandle;
    use windows_sys::Win32::System::Threading::{GetProcessAffinityMask, OpenProcess, SetPriorityClass, SetProcessAffinityMask, PROCESS_QUERY_LIMITED_INFORMATION, PROCESS_SET_INFORMATION};
    if prio.is_none() && aff.is_none() || (exe.is_none() && dir.is_none()) {
        return;
    }
    let mut done: Vec<u32> = Vec::new();
    let mut quiet = 0;
    for _ in 0..30 {
        thread::sleep(Duration::from_secs(2));
        let mut hit = false;
        for (pid, path) in procs() {
            let m = exe.as_ref().is_some_and(|e| &path == e) || dir.as_ref().is_some_and(|d| path.starts_with(d.as_str()));
            if !m || done.contains(&pid) {
                continue;
            }
            hit = true;
            unsafe {
                let h = OpenProcess(PROCESS_SET_INFORMATION | PROCESS_QUERY_LIMITED_INFORMATION, 0, pid);
                if h.is_null() {
                    continue;
                }
                if let Some(c) = prio {
                    SetPriorityClass(h, c);
                }
                if let Some(mask) = aff {
                    let (mut pm, mut sm) = (0usize, 0usize);
                    if GetProcessAffinityMask(h, &mut pm, &mut sm) != 0 {
                        let m = (mask as usize) & sm;
                        if m != 0 {
                            SetProcessAffinityMask(h, m);
                        }
                    }
                }
                CloseHandle(h);
            }
            done.push(pid);
        }
        if !done.is_empty() && !hit {
            quiet += 1;
            if quiet >= 4 {
                break;
            }
        }
    }
}

fn ps_run(script: &str, envs: &[(&str, &str)]) -> Result<String, String> {
    let mut c = Command::new("powershell.exe");
    c.args(["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-Command", script]).creation_flags(CREATE_NO_WINDOW);
    for (k, v) in envs {
        c.env(k, v);
    }
    let o = c.output().map_err(|e| e.to_string())?;
    if o.status.success() {
        Ok(String::from_utf8_lossy(&o.stdout).trim().to_string())
    } else {
        let e = String::from_utf8_lossy(&o.stderr).trim().to_string();
        Err(if e.is_empty() { "PowerShell falhou".into() } else { e.lines().next().unwrap_or("").to_string() })
    }
}

#[tauri::command]
pub async fn launch_ex(o: LaunchOpts) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        let t = expand_env(o.target.trim());
        if t.is_empty() {
            return Err("Esta app ainda não tem caminho definido".into());
        }
        let args = o.args.trim().to_string();
        let prio = prio_class(&o.prio);
        let aff = parse_affinity(&o.affinity);
        let low = t.to_lowercase();
        let path = Path::new(&t);
        let plain_target = store_launch_id(&t).is_some() || is_uri(&t);
        let wd = path.parent().map(|p| p.to_string_lossy().to_string());

        if plain_target || (args.is_empty() && !o.admin) {
            super::launch_sync(o.target.clone())?;
        } else if o.admin {
            if !path.exists() {
                return Err("O caminho já não existe".into());
            }
            // Elevação nativa via ShellExecuteW ("runas") — evita arrancar powershell.exe (~1s).
            super::shell_exec(Some("runas"), &t, (!args.is_empty()).then_some(args.as_str()), wd.as_deref())
                .map_err(|e| format!("Não foi possível abrir como administrador: {e}"))?;
        } else if low.ends_with(".exe") {
            let mut cmd = Command::new(path);
            if let Some(d) = path.parent() {
                cmd.current_dir(d);
            }
            cmd.raw_arg(&args);
            match cmd.spawn() {
                Ok(_) => {}
                Err(e) if e.raw_os_error() == Some(740) => {
                    super::shell_exec(Some("open"), &t, Some(&args), wd.as_deref())?;
                }
                Err(e) if e.kind() == std::io::ErrorKind::NotFound => return Err("O caminho já não existe".into()),
                Err(e) => return Err(format!("Não foi possível abrir: {e}")),
            }
        } else {
            if !path.exists() {
                return Err("O caminho já não existe".into());
            }
            super::shell_exec(None, &t, (!args.is_empty()).then_some(args.as_str()), wd.as_deref())?;
        }

        // Só resolve o .lnk em segundo plano quando há prioridade/afinidade para aplicar (0ms no arranque).
        if prio.is_some() || aff.is_some() {
            let dir = (!o.dir.trim().is_empty()).then(|| format!("{}\\", o.dir.trim().trim_end_matches('\\').to_lowercase()));
            thread::spawn(move || {
                let exe = if low.ends_with(".exe") {
                    Some(low)
                } else if low.ends_with(".lnk") {
                    super::lnk_target(&t).map(|p| p.to_lowercase()).filter(|p| p.ends_with(".exe"))
                } else {
                    None
                };
                apply_proc_opts(exe, dir, prio, aff);
            });
        }
        Ok(())
    })
    .await
    .map_err(|e| e.to_string())?
}

/// Programa auxiliar antes/depois do jogo (não bloqueia a thread principal).
#[tauri::command]
pub async fn run_hook(path: String, args: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        let t = expand_env(path.trim());
        if t.is_empty() {
            return Err("Caminho vazio".into());
        }
        if is_uri(&t) || store_launch_id(&t).is_some() {
            return super::launch_sync(t);
        }
        let p = Path::new(&t);
        let low = t.to_lowercase();
        if low.ends_with(".exe") {
            let mut cmd = Command::new(p);
            if let Some(d) = p.parent() {
                cmd.current_dir(d);
            }
            if !args.trim().is_empty() {
                cmd.raw_arg(args.trim());
            }
            cmd.spawn().map(|_| ()).map_err(|e| e.to_string())
        } else if low.ends_with(".bat") || low.ends_with(".cmd") {
            if !p.exists() {
                return Err(format!("Não encontrado: {t}"));
            }
            let mut cmd = Command::new("cmd.exe");
            cmd.args(["/C", &t]).creation_flags(CREATE_NO_WINDOW);
            if let Some(d) = p.parent() {
                cmd.current_dir(d);
            }
            if !args.trim().is_empty() {
                cmd.raw_arg(args.trim());
            }
            cmd.spawn().map(|_| ()).map_err(|e| e.to_string())
        } else {
            if !p.exists() {
                return Err(format!("Não encontrado: {t}"));
            }
            shell_open(&t)
        }
    })
    .await
    .map_err(|e| e.to_string())?
}

// ---------------------------------------------------------------------------
// Plano de energia
// ---------------------------------------------------------------------------

#[derive(Serialize)]
pub struct PowerPlan {
    guid: String,
    name: String,
    active: bool,
}

fn find_guid(s: &str) -> Option<String> {
    let b = s.as_bytes();
    if b.len() < 36 {
        return None;
    }
    for i in 0..=b.len() - 36 {
        let Some(w) = s.get(i..i + 36) else { continue };
        let ok = w.chars().enumerate().all(|(k, c)| if [8, 13, 18, 23].contains(&k) { c == '-' } else { c.is_ascii_hexdigit() });
        if ok {
            return Some(w.to_lowercase());
        }
    }
    None
}

fn powercfg(args: &[&str]) -> Result<String, String> {
    let o = Command::new("powercfg").args(args).creation_flags(CREATE_NO_WINDOW).output().map_err(|e| e.to_string())?;
    if o.status.success() {
        Ok(String::from_utf8_lossy(&o.stdout).to_string())
    } else {
        Err(String::from_utf8_lossy(&o.stderr).trim().to_string())
    }
}

#[tauri::command]
pub async fn power_list() -> Result<Vec<PowerPlan>, String> {
    let txt = powercfg(&["/list"])?;
    let mut out = Vec::new();
    for line in txt.lines() {
        let Some(guid) = find_guid(line) else { continue };
        let name = line.split_once('(').and_then(|(_, r)| r.rsplit_once(')')).map(|(n, _)| n.trim().to_string()).unwrap_or_else(|| guid.clone());
        out.push(PowerPlan { guid, name, active: line.trim_end().ends_with('*') });
    }
    Ok(out)
}

#[tauri::command]
pub async fn power_set(guid: String) -> Result<(), String> {
    let g = find_guid(&guid).filter(|g| g.len() == guid.trim().len()).ok_or("Plano inválido")?;
    powercfg(&["/setactive", &g]).map(|_| ())
}

// ---------------------------------------------------------------------------
// Cópias de segurança de saves
// ---------------------------------------------------------------------------

#[derive(Serialize)]
pub struct SaveInfo {
    file: String,
    size: u64,
    at: u64,
    pre: bool,
}

fn safe_id(id: &str) -> Result<String, String> {
    (!id.is_empty() && id.len() <= 64 && id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_'))
        .then(|| id.to_string())
        .ok_or_else(|| "Identificador inválido".to_string())
}

fn saves_dir(id: &str) -> Result<PathBuf, String> {
    Ok(data_dir()?.join("saves").join(safe_id(id)?))
}

fn save_src_ok(p: &str) -> Result<PathBuf, String> {
    let p = PathBuf::from(expand_env(p.trim()));
    if !p.is_dir() {
        return Err("A pasta dos saves não existe".into());
    }
    // Nunca a raiz de um disco nem pastas demasiado genéricas.
    if p.components().count() < 3 {
        return Err("Escolhe a pasta específica do jogo, não uma pasta geral".into());
    }
    Ok(p)
}

fn now_secs() -> u64 {
    std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0)
}

#[tauri::command]
pub fn save_detect(name: String) -> Option<String> {
    let docs = documents_dir();
    let home = env_dir("USERPROFILE");
    let appdata = env_dir("APPDATA");
    let n = name.trim().to_lowercase();
    let known: &[(&str, &str, u8)] = &[
        ("grand theft auto v", r"Rockstar Games\GTA V", 0),
        ("red dead redemption 2", r"Rockstar Games\Red Dead Redemption 2", 0),
        ("minecraft", r".minecraft\saves", 2),
        ("cyberpunk 2077", r"Saved Games\CD Projekt Red\Cyberpunk 2077", 1),
        ("witcher 3", r"The Witcher 3\gamesaves", 0),
        ("euro truck simulator 2", "Euro Truck Simulator 2", 0),
        ("american truck simulator", "American Truck Simulator", 0),
    ];
    let mut cands: Vec<PathBuf> = Vec::new();
    for (k, rel, base) in known {
        if n.contains(k) {
            match base {
                0 => cands.extend(docs.as_ref().map(|d| d.join(rel))),
                1 => cands.extend(home.as_ref().map(|d| d.join(rel))),
                _ => cands.extend(appdata.as_ref().map(|d| d.join(rel))),
            }
        }
    }
    let clean: String = name.chars().filter(|c| !"<>:\"/\\|?*".contains(*c)).collect();
    let clean = clean.trim();
    if !clean.is_empty() {
        if let Some(d) = &docs {
            cands.push(d.join("My Games").join(clean));
            cands.push(d.join(clean));
        }
        if let Some(h) = &home {
            cands.push(h.join("Saved Games").join(clean));
        }
    }
    cands.into_iter().find(|p| p.is_dir()).map(|p| p.to_string_lossy().to_string())
}

#[tauri::command]
pub async fn save_backup(id: String, path: String, pre: bool) -> Result<SaveInfo, String> {
    let src = save_src_ok(&path)?;
    let dir = saves_dir(&id)?;
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let at = now_secs();
    let file = format!("{}{}.zip", if pre { "pre-" } else { "" }, at);
    let dest = dir.join(&file);
    let pattern = format!("{}\\*", src.to_string_lossy().trim_end_matches('\\'));
    ps_run("Compress-Archive -Path $env:CN_S -DestinationPath $env:CN_D -Force", &[("CN_S", &pattern), ("CN_D", &dest.to_string_lossy())])?;
    // Guarda só as 15 mais recentes.
    let mut all = list_saves(&dir);
    all.sort_by(|a, b| b.at.cmp(&a.at));
    for old in all.into_iter().skip(15) {
        let _ = fs::remove_file(dir.join(old.file));
    }
    let size = fs::metadata(&dest).map(|m| m.len()).unwrap_or(0);
    Ok(SaveInfo { file, size, at, pre })
}

fn list_saves(dir: &Path) -> Vec<SaveInfo> {
    let mut v = Vec::new();
    if let Ok(rd) = fs::read_dir(dir) {
        for e in rd.flatten() {
            let name = e.file_name().to_string_lossy().to_string();
            let Some(stem) = name.strip_suffix(".zip") else { continue };
            let (pre, digits) = match stem.strip_prefix("pre-") {
                Some(d) => (true, d),
                None => (false, stem),
            };
            if let Ok(at) = digits.parse::<u64>() {
                v.push(SaveInfo { size: e.metadata().map(|m| m.len()).unwrap_or(0), file: name, at, pre });
            }
        }
    }
    v.sort_by(|a, b| b.at.cmp(&a.at));
    v
}

#[tauri::command]
pub fn save_list(id: String) -> Result<Vec<SaveInfo>, String> {
    Ok(list_saves(&saves_dir(&id)?))
}

#[tauri::command]
pub async fn save_restore(id: String, file: String, path: String) -> Result<(), String> {
    let dir = saves_dir(&id)?;
    if file.contains(['/', '\\']) || !file.ends_with(".zip") {
        return Err("Ficheiro inválido".into());
    }
    let zip = dir.join(&file);
    if !zip.is_file() {
        return Err("A cópia já não existe".into());
    }
    let dst = save_src_ok(&path)?;
    // Antes de substituir, guarda o estado atual (dá para desfazer).
    save_backup(id, path, true).await?;
    ps_run("Expand-Archive -Path $env:CN_Z -DestinationPath $env:CN_D -Force", &[("CN_Z", &zip.to_string_lossy()), ("CN_D", &dst.to_string_lossy())]).map(|_| ())
}

#[tauri::command]
pub fn save_delete(id: String, file: String) -> Result<(), String> {
    if file.contains(['/', '\\']) || !file.ends_with(".zip") {
        return Err("Ficheiro inválido".into());
    }
    fs::remove_file(saves_dir(&id)?.join(file)).map_err(|e| e.to_string())
}

// ---------------------------------------------------------------------------
// Monitor do sistema (CPU, RAM, GPU NVIDIA)
// ---------------------------------------------------------------------------

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Sample {
    cpu: f32,
    ram: f32,
    ram_used_mb: u64,
    gpu: Option<f32>,
    vram: Option<f32>,
    gpu_temp: Option<f32>,
}

static CPU_LAST: Mutex<Option<(u64, u64, u64)>> = Mutex::new(None);

fn cpu_percent() -> f32 {
    use windows_sys::Win32::Foundation::FILETIME;
    use windows_sys::Win32::System::Threading::GetSystemTimes;
    let ft = |f: FILETIME| ((f.dwHighDateTime as u64) << 32) | f.dwLowDateTime as u64;
    let (mut i, mut k, mut u) = (unsafe { std::mem::zeroed::<FILETIME>() }, unsafe { std::mem::zeroed::<FILETIME>() }, unsafe { std::mem::zeroed::<FILETIME>() });
    if unsafe { GetSystemTimes(&mut i, &mut k, &mut u) } == 0 {
        return 0.0;
    }
    let cur = (ft(i), ft(k), ft(u));
    let mut last = CPU_LAST.lock().unwrap_or_else(|e| e.into_inner());
    let pct = match *last {
        Some((pi, pk, pu)) => {
            let idle = cur.0.saturating_sub(pi);
            let total = cur.1.saturating_sub(pk) + cur.2.saturating_sub(pu);
            if total == 0 { 0.0 } else { (1.0 - idle as f32 / total as f32).clamp(0.0, 1.0) * 100.0 }
        }
        None => 0.0,
    };
    *last = Some(cur);
    pct
}

#[tauri::command]
pub async fn sys_sample() -> Sample {
    use windows_sys::Win32::System::SystemInformation::{GlobalMemoryStatusEx, MEMORYSTATUSEX};
    let cpu = cpu_percent();
    let (mut ram, mut used) = (0.0, 0);
    unsafe {
        let mut m: MEMORYSTATUSEX = std::mem::zeroed();
        m.dwLength = std::mem::size_of::<MEMORYSTATUSEX>() as u32;
        if GlobalMemoryStatusEx(&mut m) != 0 {
            ram = m.dwMemoryLoad as f32;
            used = (m.ullTotalPhys - m.ullAvailPhys) / (1024 * 1024);
        }
    }
    let (mut gpu, mut vram, mut temp) = (None, None, None);
    if let Ok(o) = Command::new("nvidia-smi")
        .args(["--query-gpu=utilization.gpu,memory.used,memory.total,temperature.gpu", "--format=csv,noheader,nounits"])
        .creation_flags(CREATE_NO_WINDOW)
        .output()
    {
        if o.status.success() {
            let s = String::from_utf8_lossy(&o.stdout);
            let f: Vec<f32> = s.lines().next().unwrap_or("").split(',').filter_map(|x| x.trim().parse().ok()).collect();
            if f.len() == 4 {
                gpu = Some(f[0]);
                vram = Some(if f[2] > 0.0 { f[1] / f[2] * 100.0 } else { 0.0 });
                temp = Some(f[3]);
            }
        }
    }
    Sample { cpu, ram, ram_used_mb: used, gpu, vram, gpu_temp: temp }
}

// ---------------------------------------------------------------------------
// Atalhos globais por app
// ---------------------------------------------------------------------------

#[derive(Deserialize)]
pub struct AppKey {
    id: String,
    accel: String,
}

static APP_KEYS: Mutex<Vec<tauri_plugin_global_shortcut::Shortcut>> = Mutex::new(Vec::new());

/// Regista os atalhos por app. Devolve os ids cujo atalho não foi possível registar.
#[tauri::command]
pub fn set_app_hotkeys(app: tauri::AppHandle, items: Vec<AppKey>, reserved: String) -> Vec<String> {
    use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};
    let gs = app.global_shortcut();
    let mut cur = APP_KEYS.lock().unwrap_or_else(|e| e.into_inner());
    for s in cur.drain(..) {
        let _ = gs.unregister(s);
    }
    let reserved = reserved.parse::<Shortcut>().ok();
    let mut failed = Vec::new();
    for it in items.into_iter().take(60) {
        let Ok(sc) = it.accel.trim().parse::<Shortcut>() else {
            failed.push(it.id);
            continue;
        };
        if Some(sc) == reserved || cur.contains(&sc) {
            failed.push(it.id);
            continue;
        }
        let id = it.id.clone();
        let ok = gs
            .on_shortcut(sc, move |app, _s, ev| {
                if ev.state() == ShortcutState::Pressed {
                    let _ = app.emit("tray-launch", id.clone());
                }
            })
            .is_ok();
        if ok {
            cur.push(sc);
        } else {
            failed.push(it.id);
        }
    }
    failed
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn affinity_parses() {
        assert_eq!(parse_affinity("0-3"), Some(0b1111));
        assert_eq!(parse_affinity("0,2,4-5"), Some(0b110101));
        assert_eq!(parse_affinity(""), None);
        assert_eq!(parse_affinity("5-2"), None);
        assert_eq!(parse_affinity("70"), None);
    }

    #[test]
    fn guid_found_in_powercfg_line() {
        let l = "Power Scheme GUID: 381b4222-f694-41f0-9685-ff5bb260df2e  (Balanced) *";
        assert_eq!(find_guid(l).as_deref(), Some("381b4222-f694-41f0-9685-ff5bb260df2e"));
        assert_eq!(find_guid("ação sem guid ç"), None);
    }

    #[test]
    fn power_list_real() {
        let l = tauri::async_runtime::block_on(power_list()).unwrap();
        assert!(!l.is_empty());
        assert_eq!(l.iter().filter(|p| p.active).count(), 1);
    }

    #[test]
    fn save_roundtrip() {
        let _g = crate::TEST_LOCK.lock().unwrap_or_else(|e| e.into_inner());
        let tmp = std::env::temp_dir().join("cn_save_test");
        let _ = fs::remove_dir_all(&tmp);
        let src = tmp.join("Games").join("Saves");
        fs::create_dir_all(&src).unwrap();
        fs::write(src.join("a.sav"), "one").unwrap();
        std::env::set_var("APPDATA", tmp.join("appdata"));
        let r = tauri::async_runtime::block_on(save_backup("t1".into(), src.to_string_lossy().into(), false)).unwrap();
        fs::write(src.join("a.sav"), "two").unwrap();
        tauri::async_runtime::block_on(save_restore("t1".into(), r.file.clone(), src.to_string_lossy().into())).unwrap();
        assert_eq!(fs::read_to_string(src.join("a.sav")).unwrap(), "one");
        assert!(save_list("t1".into()).unwrap().len() >= 2);
        let _ = fs::remove_dir_all(&tmp);
    }

    #[test]
    fn sample_works() {
        let s = tauri::async_runtime::block_on(sys_sample());
        assert!(s.ram > 0.0);
    }

    #[test]
    fn launch_with_options() {
        tauri::async_runtime::block_on(launch_ex(LaunchOpts { target: r"C:\Windows\System32\ping.exe".into(), args: "-n 12 127.0.0.1".into(), admin: false, prio: "high".into(), affinity: "0-1".into(), dir: String::new() })).unwrap();
        thread::sleep(Duration::from_secs(5));
        let o = Command::new("powershell").args(["-NoProfile", "-Command", "$p = Get-Process ping -ErrorAction SilentlyContinue | Sort-Object StartTime -Descending | Select -First 1; \"$($p.PriorityClass)|$($p.ProcessorAffinity)|$($p.StartInfo.Arguments)\""]).output().unwrap();
        let t = String::from_utf8_lossy(&o.stdout).to_string();
        println!("RESULT {t}");
        assert!(t.starts_with("High|3"), "{t}");
    }
}
