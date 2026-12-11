// CodeNext Launcher — núcleo Rust. A interface (ui/) faz tudo o que é visual;
// aqui só há o que o browser não pode: guardar a biblioteca em disco, verificar
// se os caminhos existem e abrir programas/ficheiros/endereços.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use base64::{engine::general_purpose::STANDARD, Engine};
use serde::{Deserialize, Serialize};
use std::collections::{HashMap, HashSet};
use std::fs;
use std::os::windows::process::CommandExt;
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::Mutex;
use std::thread;
use std::time::{Duration, Instant};
use tauri::Emitter;

mod extras;
mod more;
mod overlay;

#[cfg(test)]
pub static TEST_LOCK: Mutex<()> = Mutex::new(());

const CREATE_NO_WINDOW: u32 = 0x0800_0000;
const LIBRARY_FILE: &str = "library.json";
/// Teto para o ficheiro da biblioteca (evita escrever lixo enorme por engano).
const MAX_LIBRARY_BYTES: usize = 4 * 1024 * 1024;

/// Modo portátil: com um ficheiro `portable.flag` ao lado do .exe, os dados ficam em `data\` junto dele.
fn portable_dir() -> Option<PathBuf> {
    let d = std::env::current_exe().ok()?.parent()?.to_path_buf();
    d.join("portable.flag").exists().then(|| d.join("data"))
}

fn data_dir() -> Result<PathBuf, String> {
    if let Some(p) = portable_dir() {
        return Ok(p);
    }
    std::env::var_os("APPDATA")
        .map(|p| PathBuf::from(p).join("CodeNext Launcher"))
        .ok_or_else(|| "Variável APPDATA em falta".into())
}

/// Expande %VARIAVEIS% do Windows; as desconhecidas ficam como estão.
fn expand_env(s: &str) -> String {
    let mut out = String::with_capacity(s.len());
    let mut rest = s;
    while let Some(i) = rest.find('%') {
        out.push_str(&rest[..i]);
        let after = &rest[i + 1..];
        match after.find('%') {
            Some(j) => {
                let name = &after[..j];
                match std::env::var(name) {
                    Ok(v) if !name.is_empty() => out.push_str(&v),
                    _ => {
                        out.push('%');
                        out.push_str(name);
                        out.push('%');
                    }
                }
                rest = &after[j + 1..];
            }
            None => {
                out.push('%');
                rest = after;
            }
        }
    }
    out.push_str(rest);
    out
}

/// "https://…", "ms-settings:", "steam://…" — mas não "C:\…" (esquema de 1 letra).
fn is_uri(s: &str) -> bool {
    match s.find(':') {
        Some(i) if i > 1 => s[..i]
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '+' | '-' | '.')),
        _ => false,
    }
}

fn target_ready(t: &str) -> bool {
    let t = t.trim();
    !t.is_empty() && (is_uri(t) || Path::new(&expand_env(t)).exists())
}

// Abre via Win32 ShellExecuteW numa thread STA pré-aquecida (sem criar processos intermédios
// como rundll32.exe, explorer.exe ou powershell.exe).
#[link(name = "shell32")]
extern "system" {
    fn ShellExecuteW(
        hwnd: isize,
        lp_operation: *const u16,
        lp_file: *const u16,
        lp_parameters: *const u16,
        lp_directory: *const u16,
        n_show_cmd: i32,
    ) -> isize;
}

#[link(name = "ole32")]
extern "system" {
    fn CoInitializeEx(pv_reserved: *mut std::ffi::c_void, dw_coinit: u32) -> i32;
}

struct ShellReq {
    verb: Option<Vec<u16>>,
    file: Vec<u16>,
    params: Option<Vec<u16>>,
    dir: Option<Vec<u16>>,
    tx: std::sync::mpsc::SyncSender<Result<(), isize>>,
}

static SHELL_TX: std::sync::OnceLock<std::sync::mpsc::Sender<ShellReq>> = std::sync::OnceLock::new();

fn shell_worker() -> &'static std::sync::mpsc::Sender<ShellReq> {
    SHELL_TX.get_or_init(|| {
        let (tx, rx) = std::sync::mpsc::channel::<ShellReq>();
        thread::spawn(move || {
            // COINIT_APARTMENTTHREADED (0x2) | COINIT_DISABLE_OLE1DDE (0x4)
            unsafe { let _ = CoInitializeEx(std::ptr::null_mut(), 0x6); }
            while let Ok(req) = rx.recv() {
                let verb_ptr = req.verb.as_ref().map_or(std::ptr::null(), |v| v.as_ptr());
                let params_ptr = req.params.as_ref().map_or(std::ptr::null(), |v| v.as_ptr());
                let dir_ptr = req.dir.as_ref().map_or(std::ptr::null(), |v| v.as_ptr());
                let r = unsafe { ShellExecuteW(0, verb_ptr, req.file.as_ptr(), params_ptr, dir_ptr, 1) };
                let _ = req.tx.send(if r > 32 { Ok(()) } else { Err(r) });
            }
        });
        tx
    })
}

fn warm_shell_worker() {
    let _ = shell_worker();
}

fn wide_z(s: &str) -> Vec<u16> {
    s.encode_utf16().chain(std::iter::once(0)).collect()
}

pub(crate) fn shell_exec(verb: Option<&str>, file: &str, params: Option<&str>, dir: Option<&str>) -> Result<(), String> {
    let (tx, rx) = std::sync::mpsc::sync_channel(1);
    let req = ShellReq {
        verb: verb.map(wide_z),
        file: wide_z(file),
        params: params.filter(|p| !p.is_empty()).map(wide_z),
        dir: dir.filter(|d| !d.is_empty()).map(wide_z),
        tx,
    };
    shell_worker()
        .send(req)
        .map_err(|_| "Não foi possível abrir (worker indisponível)".to_string())?;
    rx.recv()
        .map_err(|_| "Não foi possível abrir".to_string())?
        .map_err(|code| match code {
            2 | 3 => "O caminho já não existe".into(),
            5 => "Sem permissão para abrir".into(),
            31 => "Nenhuma app associada a este ficheiro".into(),
            1223 => "Cancelado pelo utilizador".into(),
            _ => format!("Não foi possível abrir (código {code})"),
        })
}

/// Abre com o programa associado (ficheiros, atalhos .lnk, .msc, URLs) diretamente via ShellExecuteW.
fn shell_open(target: &str) -> Result<(), String> {
    let dir = (!is_uri(target))
        .then(|| Path::new(target).parent().map(|p| p.to_string_lossy().to_string()))
        .flatten();
    if shell_exec(None, target, None, dir.as_deref()).is_ok() {
        return Ok(());
    }
    Command::new("rundll32.exe")
        .args(["url.dll,FileProtocolHandler", target])
        .creation_flags(CREATE_NO_WINDOW)
        .spawn()
        .map(|_| ())
        .map_err(|e| format!("Não foi possível abrir: {e}"))
}

#[tauri::command]
fn load_library() -> Result<Option<String>, String> {
    let file = data_dir()?.join(LIBRARY_FILE);
    match fs::read_to_string(&file) {
        Ok(s) => Ok(Some(s)),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(e) => Err(format!("Erro a ler a biblioteca: {e}")),
    }
}

#[tauri::command]
async fn save_library(json: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        if json.len() > MAX_LIBRARY_BYTES {
            return Err("Biblioteca demasiado grande".into());
        }
        serde_json::from_str::<serde_json::Value>(&json).map_err(|e| format!("JSON inválido: {e}"))?;
        let dir = data_dir()?;
        fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
        // Escrita atómica: um corte de energia nunca deixa a biblioteca a meio.
        let tmp = dir.join("library.json.tmp");
        fs::write(&tmp, json).map_err(|e| e.to_string())?;
        fs::rename(&tmp, dir.join(LIBRARY_FILE)).map_err(|e| e.to_string())
    })
    .await
    .map_err(|e| e.to_string())?
}

#[tauri::command]
fn check_targets(targets: Vec<String>) -> Vec<bool> {
    targets.iter().map(|t| target_ready(t)).collect()
}

pub(crate) fn launch_sync(target: String) -> Result<(), String> {
    let t = expand_env(target.trim());
    if t.is_empty() {
        return Err("Esta app ainda não tem caminho definido".into());
    }
    if let Some(id) = store_launch_id(&t) {
        let app_uri = format!(r"shell:AppsFolder\{id}");
        if shell_exec(None, &app_uri, None, None).is_ok() {
            return Ok(());
        }
        return Command::new("explorer.exe")
            .arg(&app_uri)
            .spawn()
            .map(|_| ())
            .map_err(|e| format!("Não foi possível abrir: {e}"));
    }
    if is_uri(&t) {
        return shell_open(&t);
    }
    let path = Path::new(&t);
    let is_exe = path
        .extension()
        .is_some_and(|e| e.eq_ignore_ascii_case("exe"));
    if is_exe {
        let mut cmd = Command::new(path);
        let dir = path.parent();
        if let Some(d) = dir {
            cmd.current_dir(d);
        }
        match cmd.spawn() {
            Ok(_) => Ok(()),
            Err(e) if e.raw_os_error() == Some(740) => {
                // ERROR_ELEVATION_REQUIRED: pede elevação diretamente via ShellExecuteW.
                let wd = dir.map(|d| d.to_string_lossy().to_string());
                shell_exec(Some("open"), &t, None, wd.as_deref())
            }
            Err(e) if e.kind() == std::io::ErrorKind::NotFound => Err("O caminho já não existe".into()),
            Err(e) => Err(format!("Não foi possível abrir: {e}")),
        }
    } else {
        if !path.exists() {
            return Err("O caminho já não existe".into());
        }
        shell_open(&t)
    }
}

#[tauri::command]
async fn launch(target: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || launch_sync(target))
        .await
        .map_err(|e| e.to_string())?
}

#[tauri::command]
fn reveal(target: String) -> Result<(), String> {
    let t = expand_env(target.trim());
    if t.is_empty() || is_uri(&t) || !Path::new(&t).exists() {
        return Err("Não há ficheiro para mostrar".into());
    }
    // Caminhos do Windows não podem ter aspas, por isso esta montagem é segura.
    Command::new("explorer.exe")
        .raw_arg(format!("/select,\"{t}\""))
        .spawn()
        .map(|_| ())
        .map_err(|e| e.to_string())
}

// ---------------------------------------------------------------------------
// Importação de apps instaladas (Steam, Epic, Menu Iniciar)
// ---------------------------------------------------------------------------

#[derive(Serialize, Default)]
struct Found {
    name: String,
    target: String,
    source: &'static str,
    art: Option<String>,
    hero: Option<String>,
    /// Pasta de instalação (jogos) — usada para saber se o jogo está a correr.
    dir: Option<String>,
    /// Id na loja (Steam appid / Epic AppName).
    appid: Option<String>,
    /// A loja diz que há uma atualização por instalar.
    update: bool,
    /// Steam: ids dos DLC instalados.
    dlc: Vec<String>,
    /// Epic: nomes dos DLC instalados.
    dlc_names: Vec<String>,
    /// Caminho de onde tirar o ícone (ex.: o .exe de um jogo da Epic).
    icon: Option<String>,
    is_game: bool,
    /// Logótipo do jogo (cache da Steam), mostrado nos destaques.
    logo: Option<String>,
}

fn env_dir(var: &str) -> Option<PathBuf> {
    std::env::var_os(var).map(PathBuf::from)
}

/// Percorre `dir` até `depth` níveis e acrescenta os ficheiros que passam em `keep`.
fn walk(dir: &Path, depth: u32, keep: &dyn Fn(&Path) -> bool, out: &mut Vec<PathBuf>) {
    let Ok(rd) = fs::read_dir(dir) else { return };
    for e in rd.flatten() {
        let p = e.path();
        if p.is_dir() {
            if depth > 0 {
                walk(&p, depth - 1, keep, out);
            }
        } else if keep(&p) {
            out.push(p);
        }
    }
}

/// Nomes de atalhos que não são programas (documentação, desinstaladores, sites…).
const START_SKIP: &[&str] = &[
    "uninstall", "desinstal", "readme", "read me", "leia-me", "leiame", "license", "licen", "help", "ajuda",
    "documenta", "website", "web site", "release notes", "notas de vers", "manual", "visit", "user guide", "guide",
    "guia", "tutorial", "changelog", "faq", "eula", "terms of", "support", "suporte", "feedback", "what's new",
    "whats new", "sample", "example", "redistributable", "repair",
    // Ferramentas de diagnóstico/administração e entradas auxiliares que não são apps do dia a dia.
    "module docs", "install additional", "more...", "global flags", "windbg", "application verifier", "app cert kit",
    "gpuview", "performance analyzer", "performance recorder", "software development kit", "odbc", "iscsi",
    "component services", "print management", "security configuration", "administrative tools", "language preferences",
    "(arm", "(x86)", "(wow)",
];
/// Nomes exatos que já existem como apps de série ou são atalhos soltos do Windows.
const START_EXACT: &[&str] = &[
    "run", "services", "dfrgui", "task manager", "file explorer", "command prompt", "control panel", "resource monitor",
    "gestor de tarefas", "explorador de ficheiros", "linha de comandos", "painel de controlo", "monitor de recursos",
];
/// Executáveis que existem só para instalar, atualizar ou ajudar outro programa.
const EXE_SKIP: &[&str] = &["uninstall", "unins0", "setup", "install", "updater", "crashreport", "crashhandler", "vc_redist", "vcredist", "repair", "helper"];
/// Apps CodeNext nunca são filtradas (o "Setup" delas é uma app).
const KEEP_NAMES: &[&str] = &["codenext", "codenest", "kelvio", "vibri", "zyntra", "serralharia", "volttrix", "kings hub", "kingshub", "fan control", "game hub", "games hub", "boostora"];

/// Um atalho do Menu Iniciar é uma app a sério? Documentos, pastas, desinstaladores e atalhos
/// para ficheiros soltos não são. Sem destino legível (atalhos MSI), fica pelo nome.
fn start_entry_ok(name: &str, lnk: &str) -> bool {
    let low = name.to_lowercase();
    if KEEP_NAMES.iter().any(|k| low.contains(k)) {
        return true;
    }
    if START_SKIP.iter().any(|s| low.contains(s)) || START_EXACT.contains(&low.trim()) {
        return false;
    }
    if let Some(t) = lnk_target(lnk) {
        let tp = Path::new(&t);
        if !tp.extension().is_some_and(|e| e.eq_ignore_ascii_case("exe")) {
            return false;
        }
        let stem = tp.file_stem().map(|x| x.to_string_lossy().to_lowercase()).unwrap_or_default();
        if EXE_SKIP.iter().any(|s| stem.contains(s)) {
            return false;
        }
    }
    true
}

fn scan_start_menu(out: &mut Vec<Found>) {
    let rel = r"Microsoft\Windows\Start Menu\Programs";
    let mut files = vec![];
    for base in [env_dir("ProgramData"), env_dir("APPDATA")].into_iter().flatten() {
        walk(
            &base.join(rel),
            3,
            &|p| p.extension().is_some_and(|x| x.eq_ignore_ascii_case("lnk")),
            &mut files,
        );
    }
    let mut seen = HashSet::new();
    for f in files {
        let Some(stem) = f.file_stem() else { continue };
        let name = stem.to_string_lossy().to_string();
        let low = name.to_lowercase();
        let path = f.to_string_lossy().into_owned();
        if !start_entry_ok(&name, &path) || !seen.insert(low) {
            continue;
        }
        out.push(Found {
            name,
            target: path,
            source: "windows",
            ..Default::default()
        });
    }
}

#[derive(Deserialize)]
struct JunkReq {
    id: String,
    name: String,
    target: String,
}

/// Quais das apps já importadas do Menu Iniciar não são programas (para limpar a biblioteca).
#[tauri::command]
fn junk_check(items: Vec<JunkReq>) -> Vec<String> {
    items
        .into_iter()
        .filter(|i| i.target.to_lowercase().ends_with(".lnk") && Path::new(&i.target).exists() && !start_entry_ok(&i.name, &i.target))
        .map(|i| i.id)
        .collect()
}

/// Os textos entre aspas de uma linha de ficheiro VDF/ACF da Steam.
fn quoted(line: &str) -> Vec<&str> {
    let mut v = vec![];
    let mut it = line.split('"');
    it.next();
    while let Some(a) = it.next() {
        v.push(a);
        it.next();
    }
    v
}

fn vdf_get(text: &str, key: &str) -> Option<String> {
    text.lines().find_map(|l| {
        let q = quoted(l);
        (q.len() >= 2 && q[0].eq_ignore_ascii_case(key)).then(|| q[1].replace("\\\\", "\\"))
    })
}

fn steam_root() -> Option<PathBuf> {
    let from_reg = Command::new("reg")
        .args(["query", r"HKCU\Software\Valve\Steam", "/v", "SteamPath"])
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .ok()
        .and_then(|o| {
            let s = String::from_utf8_lossy(&o.stdout).into_owned();
            let line = s.lines().find(|l| l.contains("SteamPath"))?.to_string();
            let p = line.split("REG_SZ").nth(1)?.trim().replace('/', "\\");
            Some(PathBuf::from(p))
        })
        .filter(|p| p.exists());
    from_reg.or_else(|| Some(PathBuf::from(r"C:\Program Files (x86)\Steam")).filter(|p| p.exists()))
}

/// Imagens que a Steam já tem em cache: (cabeçalho, banner grande).
fn steam_art(root: &Path, id: &str) -> (Option<String>, Option<String>) {
    let dir = root.join("appcache").join("librarycache").join(id);
    let mut files = vec![];
    walk(&dir, 2, &|_| true, &mut files);
    let find = |pred: &dyn Fn(&str) -> bool| {
        files
            .iter()
            .find(|p| p.file_name().is_some_and(|n| pred(&n.to_string_lossy().to_lowercase())))
            .map(|p| p.to_string_lossy().into_owned())
    };
    (
        find(&|n| n == "library_header.jpg" || n == "header.jpg" || n.ends_with("_header.jpg")),
        find(&|n| n == "library_hero.jpg" || n.ends_with("_library_hero.jpg")),
    )
}

fn scan_steam(out: &mut Vec<Found>) {
    let Some(root) = steam_root() else { return };
    let mut libs = vec![root.clone()];
    if let Ok(t) = fs::read_to_string(root.join(r"steamapps\libraryfolders.vdf")) {
        for l in t.lines() {
            let q = quoted(l);
            if q.len() >= 2 && q[0] == "path" {
                let p = PathBuf::from(q[1].replace("\\\\", "\\"));
                if !libs.contains(&p) {
                    libs.push(p);
                }
            }
        }
    }
    for lib in libs {
        let Ok(rd) = fs::read_dir(lib.join("steamapps")) else { continue };
        for e in rd.flatten() {
            let n = e.file_name().to_string_lossy().to_lowercase();
            if !(n.starts_with("appmanifest_") && n.ends_with(".acf")) {
                continue;
            }
            let Ok(t) = fs::read_to_string(e.path()) else { continue };
            let (Some(id), Some(name)) = (vdf_get(&t, "appid"), vdf_get(&t, "name")) else { continue };
            let l = name.to_lowercase();
            if id == "228980"
                || l.contains("steamworks")
                || l.contains("proton")
                || l.contains("linux runtime")
                || l.contains("redistributable")
            {
                continue;
            }
            let (art, hero) = steam_art(&root, &id);
            let logo = steam_logo(&root, &id);
            let flags: u64 = vdf_get(&t, "StateFlags").and_then(|v| v.parse().ok()).unwrap_or(0);
            let build = vdf_get(&t, "buildid").unwrap_or_default();
            let target_build = vdf_get(&t, "TargetBuildID").unwrap_or_default();
            // Bit 2 = "UpdateRequired"; ou a Steam já escolheu uma build diferente da instalada.
            let update = flags & 2 != 0 || (!target_build.is_empty() && target_build != "0" && target_build != build);
            let mut dlc: Vec<String> = vec![];
            for l in t.lines() {
                let q = quoted(l);
                if q.len() >= 2 && q[0] == "dlcappid" && !dlc.iter().any(|d| d == q[1]) {
                    dlc.push(q[1].to_string());
                }
            }
            let dir = vdf_get(&t, "installdir")
                .map(|d| lib.join("steamapps").join("common").join(d).to_string_lossy().into_owned());
            out.push(Found {
                name,
                target: format!("steam://rungameid/{id}"),
                source: "steam",
                art,
                hero,
                logo,
                dir,
                appid: Some(id),
                update,
                dlc,
                ..Default::default()
            });
        }
    }
}

/// Id de uma app da Microsoft Store (PackageFamilyName!AppId): só letras, números e . _ ! -
fn store_id_ok(id: &str) -> bool {
    !id.is_empty() && id.len() < 200 && id.contains('!') && id.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '_' | '!' | '-'))
}

/// "shell:AppsFolder\<id>" → o id, se for válido.
fn store_launch_id(t: &str) -> Option<&str> {
    let p = r"shell:appsfolder\";
    (t.len() > p.len() && t.is_char_boundary(p.len()) && t[..p.len()].eq_ignore_ascii_case(p))
        .then(|| &t[p.len()..])
        .filter(|id| store_id_ok(id))
}

enum Epic {
    Game(Found),
    Dlc(String, String),
    Skip,
}

fn url_safe(s: &str) -> bool {
    !s.is_empty() && s.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, '-' | '_' | '.'))
}

/// Um manifesto .item da Epic: jogo, DLC (pertence a outro jogo) ou nada.
fn epic_parse(v: &serde_json::Value) -> Epic {
    let app_name = v["AppName"].as_str().unwrap_or_default().to_string();
    let main = v["MainGameAppName"].as_str().unwrap_or_default();
    let display = v["DisplayName"].as_str().unwrap_or_default();
    if !main.is_empty() && main != app_name {
        return Epic::Dlc(main.to_string(), display.to_string());
    }
    let (Some(dir), Some(exe)) = (v["InstallLocation"].as_str(), v["LaunchExecutable"].as_str()) else { return Epic::Skip };
    if exe.is_empty() || display.is_empty() || app_name.is_empty() {
        return Epic::Skip;
    }
    let ns = v["CatalogNamespace"].as_str().unwrap_or_default();
    let item = v["CatalogItemId"].as_str().unwrap_or_default();
    let exe_path = Path::new(dir).join(exe).to_string_lossy().into_owned();
    // Pelo Launcher da Epic: é ele que faz o login/anti-batota (ex.: Rocket League não arranca direto).
    let target = if url_safe(ns) && url_safe(item) && url_safe(&app_name) {
        format!("com.epicgames.launcher://apps/{ns}%3A{item}%3A{app_name}?action=launch&silent=true")
    } else {
        exe_path.clone()
    };
    Epic::Game(Found {
        name: display.into(),
        target,
        source: "epic",
        icon: Some(exe_path),
        dir: Some(dir.to_string()),
        appid: Some(app_name),
        is_game: true,
        ..Default::default()
    })
}

fn scan_epic(out: &mut Vec<Found>) {
    let mut dirs: Vec<PathBuf> = vec![];
    if let Some(p) = reg_get(r"HKLM\SOFTWARE\WOW6432Node\Epic Games\EpicGamesLauncher", "AppDataPath") {
        if !p.is_empty() {
            dirs.push(PathBuf::from(p).join("Manifests"));
        }
    }
    if let Some(pd) = env_dir("ProgramData") {
        dirs.push(pd.join(r"Epic\EpicGamesLauncher\Data\Manifests"));
    }
    let mut games: Vec<Found> = vec![];
    let mut dlcs: Vec<(String, String)> = vec![];
    let mut seen = HashSet::new();
    for d in dirs {
        let Ok(rd) = fs::read_dir(&d) else { continue };
        for e in rd.flatten() {
            if e.path().extension().is_none_or(|x| !x.eq_ignore_ascii_case("item")) || !seen.insert(e.file_name()) {
                continue;
            }
            let Ok(t) = fs::read_to_string(e.path()) else { continue };
            let Ok(v) = serde_json::from_str::<serde_json::Value>(&t) else { continue };
            match epic_parse(&v) {
                Epic::Game(g) => games.push(g),
                Epic::Dlc(m, n) => dlcs.push((m, n)),
                Epic::Skip => {}
            }
        }
    }
    for g in &mut games {
        g.dlc_names = dlcs.iter().filter(|(m, _)| Some(m) == g.appid.as_ref()).map(|(_, n)| n.clone()).collect();
    }
    out.extend(games);
}

/// Jogos da Epic detetados pela marca `.egstore` na pasta de instalação — funciona mesmo sem o
/// Launcher da Epic instalado (sem manifestos para ler). Procura na raiz dos discos e em pastas
/// de jogos habituais, até 2 níveis.
fn epic_folders_in(roots: &[PathBuf], known: &HashSet<String>) -> Vec<Found> {
    const SKIP_DIRS: &[&str] = &[
        "windows", "$recycle.bin", "system volume information", "users", "programdata", "recovery", "perflogs",
        "intel", "amd", "nvidia", "msocache", "documents and settings",
    ];
    let norm = |s: &str| s.chars().filter(|c| c.is_alphanumeric()).collect::<String>().to_lowercase();
    let mut out: Vec<Found> = vec![];
    let mut seen: HashSet<String> = known.clone();
    for root in roots {
        let Ok(rd) = fs::read_dir(root) else { continue };
        for e in rd.flatten() {
            let outer = e.path();
            let Some(oname) = outer.file_name().map(|n| n.to_string_lossy().into_owned()) else { continue };
            if !outer.is_dir() || SKIP_DIRS.contains(&oname.to_lowercase().as_str()) {
                continue;
            }
            // Candidatos: a própria pasta e as filhas diretas (ex.: "Rocket League\rocketleague").
            let mut cands: Vec<(PathBuf, String)> = vec![(outer.clone(), oname.clone())];
            if let Ok(children) = fs::read_dir(&outer) {
                for c in children.flatten() {
                    let p = c.path();
                    if p.is_dir() {
                        let n = c.file_name().to_string_lossy().into_owned();
                        cands.push((p, n));
                    }
                }
            }
            for (dir, name) in cands {
                if !dir.join(".egstore").is_dir() {
                    continue;
                }
                let key = dir.to_string_lossy().to_lowercase();
                if !seen.insert(key) {
                    continue;
                }
                let Some(exe) = resolve_game_exe(String::new(), Some(dir.to_string_lossy().into_owned())) else { continue };
                // "Rocket League\rocketleague": o nome bonito é o da pasta de fora.
                let display = if dir != outer && norm(&name) == norm(&oname) { oname.clone() } else { name };
                let display = {
                    let mut ch = display.chars();
                    match ch.next() {
                        Some(f) if display.chars().all(|c| c.is_lowercase() || !c.is_alphabetic()) => f.to_uppercase().collect::<String>() + ch.as_str(),
                        _ => display.clone(),
                    }
                };
                out.push(Found {
                    name: display,
                    target: exe.clone(),
                    source: "epic",
                    icon: Some(exe),
                    dir: Some(dir.to_string_lossy().into_owned()),
                    is_game: true,
                    ..Default::default()
                });
            }
        }
    }
    out
}

fn fixed_drive_roots() -> Vec<PathBuf> {
    use windows_sys::Win32::Storage::FileSystem::{GetDriveTypeW, GetLogicalDrives};
    let mask = unsafe { GetLogicalDrives() };
    let mut roots = vec![];
    for i in 0..26u32 {
        if mask & (1 << i) == 0 {
            continue;
        }
        let letter = (b'A' + i as u8) as char;
        let wide: Vec<u16> = format!("{letter}:\\").encode_utf16().chain(std::iter::once(0)).collect();
        // 3 = DRIVE_FIXED (discos internos; ignora USB e rede)
        if unsafe { GetDriveTypeW(wide.as_ptr()) } == 3 {
            roots.push(PathBuf::from(format!("{letter}:\\")));
        }
    }
    roots
}

fn scan_epic_folders(out: &mut Vec<Found>) {
    let known: HashSet<String> = out.iter().filter(|f| f.source == "epic").filter_map(|f| f.dir.as_ref().map(|d| d.to_lowercase())).collect();
    let mut roots = vec![];
    for d in fixed_drive_roots() {
        for extra in ["", "Games", "Jogos", "Epic Games", r"Program Files\Epic Games", r"Program Files (x86)\Epic Games"] {
            let p = d.join(extra);
            if p.is_dir() {
                roots.push(p);
            }
        }
    }
    out.extend(epic_folders_in(&roots, &known));
}

/// Pares (nome da chave, InstallFolder) numa saída de `reg query ... /s /v InstallFolder`.
fn parse_reg_installfolders(text: &str) -> Vec<(String, String)> {
    let mut out = vec![];
    let mut key = String::new();
    for l in text.lines() {
        let t = l.trim();
        if t.starts_with("HKEY_") {
            key = t.rsplit('\\').next().unwrap_or("").to_string();
        } else if t.split_whitespace().next() == Some("InstallFolder") {
            if let Some(v) = t.split("REG_SZ").nth(1) {
                let v = v.trim();
                if !v.is_empty() {
                    out.push((key.clone(), v.to_string()));
                }
            }
        }
    }
    out
}

/// Jogos do Rockstar (GTA V, Red Dead 2…): o Rockstar Launcher regista cada instalação no registo.
fn rockstar_from(entries: Vec<(String, String)>) -> Vec<Found> {
    let mut out = vec![];
    for (key, folder) in entries {
        let k = key.to_lowercase();
        if k.contains("launcher") || k.contains("social club") || k.contains("rockstar games") {
            continue;
        }
        let dir = Path::new(&folder);
        if !dir.is_dir() {
            continue;
        }
        let Some(name) = dir.file_name().map(|n| n.to_string_lossy().into_owned()) else { continue };
        // O ponto de entrada oficial é o PlayXXX.exe (abre pelo Rockstar Launcher).
        let play = fs::read_dir(dir).ok().and_then(|rd| {
            rd.flatten().map(|e| e.path()).find(|p| {
                p.extension().is_some_and(|x| x.eq_ignore_ascii_case("exe"))
                    && p.file_name().is_some_and(|n| n.to_string_lossy().to_lowercase().starts_with("play"))
            })
        });
        let main = resolve_game_exe(String::new(), Some(folder.clone()));
        let Some(target) = play.map(|p| p.to_string_lossy().into_owned()).or_else(|| main.clone()) else { continue };
        out.push(Found {
            name,
            target,
            source: "rockstar",
            icon: main,
            dir: Some(folder),
            is_game: true,
            ..Default::default()
        });
    }
    out
}

fn scan_rockstar(out: &mut Vec<Found>) {
    let Ok(o) = Command::new("reg")
        .args(["query", r"HKLM\SOFTWARE\WOW6432Node\Rockstar Games", "/s", "/v", "InstallFolder"])
        .creation_flags(CREATE_NO_WINDOW)
        .output()
    else {
        return;
    };
    out.extend(rockstar_from(parse_reg_installfolders(&String::from_utf8_lossy(&o.stdout))));
}

/// Apps instaladas da Microsoft Store (Spotify, Xbox, jogos Game Pass…), com a pasta para medir o tempo de uso.
const STORE_PS: &str = r#"[Console]::OutputEncoding = [Text.Encoding]::UTF8
$ErrorActionPreference = 'SilentlyContinue'
$pk = @{}
Get-AppxPackage | ForEach-Object { $pk[$_.PackageFamilyName] = $_ }
$out = @(Get-StartApps | Where-Object { $_.AppID -match '!' } | ForEach-Object {
  $fam = ($_.AppID -split '!')[0]; $p = $pk[$fam]; $game = $false; $loc = ''
  if ($p) {
    $loc = $p.InstallLocation
    if ($loc -match 'XboxGames') { $game = $true }
    else { $m = Join-Path $loc 'AppxManifest.xml'; if (Test-Path $m) { if ((Get-Content $m -Raw) -match 'GamingServices|xboxlive') { $game = $true } } }
  }
  [pscustomobject]@{ name = $_.Name; id = $_.AppID; game = $game; dir = $loc }
})
ConvertTo-Json -InputObject $out -Compress
"#;

fn scan_store(out: &mut Vec<Found>) {
    let Ok(dir) = data_dir() else { return };
    if fs::create_dir_all(&dir).is_err() {
        return;
    }
    let script = dir.join("_store.ps1");
    if fs::write(&script, STORE_PS).is_err() {
        return;
    }
    let Ok(o) = Command::new("powershell.exe")
        .args(["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File"])
        .arg(&script)
        .creation_flags(CREATE_NO_WINDOW)
        .output()
    else {
        return;
    };
    let txt = String::from_utf8_lossy(&o.stdout);
    let Ok(v) = serde_json::from_str::<serde_json::Value>(txt.trim().trim_start_matches('\u{feff}')) else { return };
    for it in v.as_array().into_iter().flatten() {
        let (Some(name), Some(id)) = (it["name"].as_str(), it["id"].as_str()) else { continue };
        // Peças internas do Windows que não são apps para o utilizador.
        if !store_id_ok(id) || id.contains("MicrosoftWindows.Client.") || id.contains("ContentDeliveryManager") || name.trim().is_empty() {
            continue;
        }
        out.push(Found {
            name: name.to_string(),
            target: format!(r"shell:AppsFolder\{id}"),
            source: "store",
            dir: it["dir"].as_str().filter(|d| !d.is_empty()).map(String::from),
            is_game: it["game"].as_bool().unwrap_or(false),
            ..Default::default()
        });
    }
}

#[tauri::command]
async fn scan_apps() -> Vec<Found> {
    let mut v = vec![];
    scan_steam(&mut v);
    scan_epic(&mut v);
    scan_epic_folders(&mut v);
    scan_rockstar(&mut v);
    scan_store(&mut v);
    scan_start_menu(&mut v);
    v
}

// ---------------------------------------------------------------------------
// Imagens: capas da Steam e ícones reais dos programas (em cache no disco)
// ---------------------------------------------------------------------------

#[derive(Deserialize)]
struct ImgReq {
    id: String,
    kind: String,
    path: String,
}

fn fnv(s: &str) -> u64 {
    let mut h = 0xcbf2_9ce4_8422_2325u64;
    for b in s.bytes() {
        h ^= b as u64;
        h = h.wrapping_mul(0x0100_0000_01b3);
    }
    h
}

/// Tira o ícone de alta resolução de cada ficheiro com a API do Explorador (via PowerShell, uma só vez para todos).
const ICON_PS: &str = r#"param($list)
Add-Type -AssemblyName System.Drawing
Add-Type -ReferencedAssemblies System.Drawing -TypeDefinition @"
using System; using System.Drawing; using System.Drawing.Imaging; using System.Runtime.InteropServices;
public static class IconGrab {
  [StructLayout(LayoutKind.Sequential)] struct SIZE { public int cx, cy; }
  [StructLayout(LayoutKind.Sequential)] struct BITMAP { public int bmType, bmWidth, bmHeight, bmWidthBytes; public short bmPlanes, bmBitsPixel; public IntPtr bmBits; }
  [ComImport, Guid("bcc18b79-ba16-442f-80c4-8a59c30c463b"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
  interface IShellItemImageFactory { [PreserveSig] int GetImage(SIZE size, int flags, out IntPtr hbm); }
  [DllImport("shell32.dll", CharSet=CharSet.Unicode, PreserveSig=false)]
  static extern void SHCreateItemFromParsingName(string path, IntPtr pbc, [In] ref Guid riid, [MarshalAs(UnmanagedType.Interface)] out IShellItemImageFactory ppv);
  [StructLayout(LayoutKind.Sequential)] struct BMIH { public uint biSize; public int biWidth, biHeight; public short biPlanes, biBitCount; public uint biCompression, biSizeImage; public int biXPels, biYPels; public uint biClrUsed, biClrImportant; }
  [StructLayout(LayoutKind.Sequential)] struct DIBSECTION { public BITMAP dsBm; public BMIH dsBmih; public uint b1, b2, b3; public IntPtr dshSection; public uint dsOffset; }
  [DllImport("gdi32.dll")] static extern int GetObject(IntPtr h, int cb, ref BITMAP bm);
  [DllImport("gdi32.dll", EntryPoint="GetObject")] static extern int GetObjectDib(IntPtr h, int cb, ref DIBSECTION ds);
  [DllImport("gdi32.dll")] static extern bool DeleteObject(IntPtr h);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern uint PrivateExtractIcons(string path, int index, int cx, int cy, IntPtr[] phicon, uint[] pid, uint count, uint flags);
  [DllImport("user32.dll")] static extern bool DestroyIcon(IntPtr hIcon);
  public static bool SaveDirect(string path, string outPng, int px) {
    IntPtr[] hi = new IntPtr[1]; uint[] id = new uint[1];
    try {
      if (PrivateExtractIcons(path, 0, px, px, hi, id, 1, 0) < 1 || hi[0] == IntPtr.Zero) return false;
      using (Icon ic = Icon.FromHandle(hi[0]))
      using (Bitmap bmp = ic.ToBitmap()) { bmp.Save(outPng, ImageFormat.Png); }
      return true;
    } catch { return false; } finally { if (hi[0] != IntPtr.Zero) DestroyIcon(hi[0]); }
  }
  public static bool Save(string path, string outPng, int px) {
    IntPtr hb = IntPtr.Zero;
    try {
      Guid g = new Guid("bcc18b79-ba16-442f-80c4-8a59c30c463b");
      IShellItemImageFactory f; SHCreateItemFromParsingName(path, IntPtr.Zero, ref g, out f);
      SIZE s; s.cx = px; s.cy = px;
      if (f.GetImage(s, 0x5, out hb) != 0 || hb == IntPtr.Zero) return false;
      BITMAP bm = new BITMAP(); GetObject(hb, Marshal.SizeOf(typeof(BITMAP)), ref bm);
      if (bm.bmBitsPixel != 32 || bm.bmBits == IntPtr.Zero) return false;
      // biHeight > 0 = linhas de baixo para cima (precisa de inversão); < 0 = de cima para baixo.
      bool bottomUp = false;
      DIBSECTION ds = new DIBSECTION();
      if (GetObjectDib(hb, Marshal.SizeOf(typeof(DIBSECTION)), ref ds) >= Marshal.SizeOf(typeof(DIBSECTION))) bottomUp = ds.dsBmih.biHeight > 0;
      using (Bitmap src = new Bitmap(bm.bmWidth, bm.bmHeight, bm.bmWidthBytes, PixelFormat.Format32bppPArgb, bm.bmBits))
      using (Bitmap dst = new Bitmap(bm.bmWidth, bm.bmHeight, PixelFormat.Format32bppArgb)) {
        using (Graphics gr = Graphics.FromImage(dst)) { gr.Clear(Color.Transparent); gr.DrawImage(src, 0, 0, bm.bmWidth, bm.bmHeight); }
        if (bottomUp) dst.RotateFlip(RotateFlipType.RotateNoneFlipY);
        dst.Save(outPng, ImageFormat.Png);
      }
      return true;
    } catch { return false; } finally { if (hb != IntPtr.Zero) DeleteObject(hb); }
  }
}
"@
$wsh = New-Object -ComObject WScript.Shell
foreach ($line in Get-Content -LiteralPath $list -Encoding UTF8) {
  $p = $line -split "`t"
  if ($p.Count -lt 2) { continue }
  try {
    $src = $p[1]
    # Atalhos .lnk: o Explorador desenha a setinha por cima — usa o ícone do programa de destino.
    if ($src -like '*.lnk') {
      try {
        $sc = $wsh.CreateShortcut($src)
        $il = [Environment]::ExpandEnvironmentVariables((($sc.IconLocation -split ',')[0]).Trim('"').Trim())
        $tg = [Environment]::ExpandEnvironmentVariables($sc.TargetPath)
        if ($il -and $il -like '*.ico' -and (Test-Path -LiteralPath $il)) { $src = $il }
        elseif ($tg -and $tg -like '*.exe' -and (Test-Path -LiteralPath $tg)) { $src = $tg }
      } catch {}
    }
    $ok = $false
    if ($src -like '*.exe' -or $src -like '*.ico') { $ok = [IconGrab]::SaveDirect($src, $p[0], 128) }
    if (-not $ok) { $ok = [IconGrab]::Save($src, $p[0], 128) }
    if (-not $ok) {
      $ic = [System.Drawing.Icon]::ExtractAssociatedIcon($src)
      if ($ic) { $ic.ToBitmap().Save($p[0], [System.Drawing.Imaging.ImageFormat]::Png) }
    }
  } catch {}
}
"#;

fn extract_icons(dir: &Path, todo: &[(String, PathBuf)]) {
    let list: String = todo.iter().map(|(src, png)| format!("{}\t{}\n", png.display(), src)).collect();
    let (list_file, script) = (dir.join("_todo.txt"), dir.join("_grab.ps1"));
    if fs::write(&list_file, list).is_err() || fs::write(&script, ICON_PS).is_err() {
        return;
    }
    let _ = Command::new("powershell.exe")
        .args(["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File"])
        .arg(&script)
        .arg(&list_file)
        .creation_flags(CREATE_NO_WINDOW)
        .output();
}

/// Chave da cache de ícones: o caminho, o tamanho e a data do ficheiro (e do .exe de destino se for um atalho .lnk).
/// Assim, quando uma app é atualizada e muda de ícone, o Launcher extrai o novo em vez de mostrar para sempre o antigo.
fn icon_cache_key(src: &str) -> u64 {
    let mut key = src.to_lowercase();
    let stamp = |p: &str, out: &mut String| {
        if let Ok(m) = fs::metadata(p) {
            let secs = m.modified().ok().and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok()).map_or(0, |d| d.as_secs());
            out.push_str(&format!("|{}|{secs}", m.len()));
        }
    };
    stamp(src, &mut key);
    if src.to_ascii_lowercase().ends_with(".lnk") {
        if let Some(target) = lnk_target(src) {
            key.push('|');
            key.push_str(&target.to_lowercase());
            stamp(&target, &mut key);
        }
    }
    fnv(&key)
}

#[tauri::command]
async fn load_images(items: Vec<ImgReq>) -> Result<HashMap<String, String>, String> {
    let dir = data_dir()?.join("icons3");
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let mut out = HashMap::new();
    let mut todo: Vec<(String, PathBuf)> = vec![];
    let mut queued = HashSet::new();
    let mut pending: Vec<(String, PathBuf)> = vec![];
    for it in items {
        if it.kind == "file" {
            // Só lê capas da cache da Steam — nunca ficheiros arbitrários.
            let low = it.path.to_lowercase();
            if !low.contains("librarycache") || !(low.ends_with(".jpg") || low.ends_with(".png")) {
                continue;
            }
            if let Ok(b) = fs::read(&it.path) {
                let mime = if low.ends_with(".png") { "png" } else { "jpeg" };
                out.insert(it.id, format!("data:image/{mime};base64,{}", STANDARD.encode(b)));
            }
        } else {
            let src = expand_env(&it.path);
            let store = store_launch_id(&src).is_some();
            if !store && (is_uri(&src) || !Path::new(&src).exists()) {
                continue;
            }
            let png = dir.join(format!("{:016x}.png", icon_cache_key(&src)));
            if !png.exists() && queued.insert(png.clone()) {
                todo.push((src, png.clone()));
            }
            pending.push((it.id, png));
        }
    }
    if !todo.is_empty() {
        extract_icons(&dir, &todo);
    }
    for (id, png) in pending {
        if let Ok(b) = fs::read(&png) {
            out.insert(id, format!("data:image/png;base64,{}", STANDARD.encode(b)));
        }
    }
    Ok(out)
}

// ---------------------------------------------------------------------------
// Atualizações (Steam + winget) e DLC
// ---------------------------------------------------------------------------

#[derive(Serialize)]
struct Upd {
    kind: &'static str,
    id: String,
    name: String,
    from: String,
    to: String,
}

/// Lê a tabela de `winget upgrade` (as colunas variam com o idioma; usamos as posições do cabeçalho).
fn parse_winget(out: &str) -> Vec<Upd> {
    let lines: Vec<String> = out
        .split('\n')
        .map(|l| l.trim_end_matches('\r').rsplit('\r').next().unwrap_or("").to_string())
        .collect();
    let Some(sep) = lines.iter().position(|l| {
        let t = l.trim();
        t.len() > 20 && t.chars().all(|c| c == '-')
    }) else {
        return vec![];
    };
    if sep == 0 {
        return vec![];
    }
    let header: Vec<char> = lines[sep - 1].chars().collect();
    let mut cols: Vec<usize> = vec![];
    for (i, c) in header.iter().enumerate() {
        if *c != ' ' && (i == 0 || header[i - 1] == ' ') {
            cols.push(i);
        }
    }
    if cols.len() < 4 {
        return vec![];
    }
    let slice = |row: &[char], a: usize, b: Option<usize>| -> String {
        let end = b.unwrap_or(row.len()).min(row.len());
        if a >= end { String::new() } else { row[a..end].iter().collect::<String>().trim().to_string() }
    };
    let mut res = vec![];
    for l in &lines[sep + 1..] {
        if l.trim().is_empty() {
            break;
        }
        let row: Vec<char> = l.chars().collect();
        let (name, id) = (slice(&row, cols[0], Some(cols[1])), slice(&row, cols[1], Some(cols[2])));
        let from = slice(&row, cols[2], Some(cols[3]));
        let to = slice(&row, cols[3], cols.get(4).copied());
        if id.is_empty() || to.is_empty() || id.contains(' ') {
            continue;
        }
        res.push(Upd { kind: "winget", id, name, from: from.trim_start_matches("< ").to_string(), to });
    }
    res
}

#[tauri::command]
async fn check_updates(winget: bool, beta: Option<bool>) -> Vec<Upd> {
    let mut out = vec![];
    let mut found = vec![];
    scan_steam(&mut found);
    for g in found.into_iter().filter(|g| g.update) {
        out.push(Upd {
            kind: "steam",
            id: g.appid.unwrap_or_default(),
            name: g.name,
            from: String::new(),
            to: String::new(),
        });
    }
    out.extend(codenext_updates(beta.unwrap_or(false)));
    if winget {
        if let Ok(o) = Command::new("winget")
            .args(["upgrade", "--accept-source-agreements"])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
        {
            out.extend(parse_winget(&String::from_utf8_lossy(&o.stdout)));
        }
    }
    out
}

// ---------------------------------------------------------------------------
// Atualizações das apps CodeNext (Zyntra, Kelvio, Vibri): versão instalada vs. servidor da CodeNext
// ---------------------------------------------------------------------------

const CN_APPS: &[(&str, &str)] = &[("zyntra", "Zyntra"), ("kelvio", "Kelvio"), ("vibri", "Vibri"), ("app-orcamentos", "SerralhariaCivil")];

/// (slug do servidor, nome, .exe) das apps CodeNext instaladas. O Vibri tem duas edições (C# e Electron).
fn cn_installed() -> Vec<(String, String, PathBuf)> {
    let Some(base) = env_dir("LOCALAPPDATA") else { return vec![] };
    CN_APPS
        .iter()
        .filter_map(|(slug, name)| {
            let dir = base.join("Programs").join(name);
            let exe = dir.join(format!("{name}.exe"));
            if !exe.is_file() {
                return None;
            }
            let slug = if *slug == "vibri" && !dir.join("Vibri.dll").exists() { "vibri-electron" } else { slug };
            Some((slug.to_string(), name.to_string(), exe))
        })
        .collect()
}

/// Versão do produto gravada no .exe ("1.0.8+abc" e "1.0.7.0" ficam "1.0.8" e "1.0.7").
fn exe_version(p: &Path) -> Option<String> {
    let cmd = format!("(Get-Item -LiteralPath '{}').VersionInfo.ProductVersion", p.display().to_string().replace('\'', "''"));
    let o = Command::new("powershell")
        .args(["-NoProfile", "-NonInteractive", "-Command", &cmd])
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .ok()?;
    let raw = String::from_utf8_lossy(&o.stdout).trim().to_string();
    let v = raw.split(['+', '-']).next().unwrap_or("").trim().to_string();
    let v = if v.matches('.').count() == 3 && v.ends_with(".0") { v[..v.len() - 2].to_string() } else { v };
    if v.is_empty() || !v.chars().next().is_some_and(|c| c.is_ascii_digit()) { None } else { Some(v) }
}

/// Última versão publicada de uma app num servidor (None se não a tem ou não responde).
fn feed_latest(origin: &str, slug: &str) -> Option<serde_json::Value> {
    let o = Command::new("curl.exe")
        .args(["-sS", "--max-time", "12", "-w", "\n%{http_code}", &format!("{origin}/updates/{slug}/desktop/latest")])
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .ok()?;
    let text = String::from_utf8_lossy(&o.stdout).into_owned();
    let (body, code) = text.rsplit_once('\n')?;
    if code.trim() != "200" {
        return None;
    }
    serde_json::from_str(body).ok()
}

/// Versão a oferecer: a estável; com `beta_on`, a mais alta entre a beta e a estável.
/// Devolve também o servidor de onde veio (o endereço de descarga tem de ser desse servidor).
fn pick_latest(stable: Option<serde_json::Value>, beta: Option<serde_json::Value>, beta_on: bool) -> Option<(serde_json::Value, String)> {
    let ver = |v: &serde_json::Value| v["version"].as_str().unwrap_or_default().to_string();
    match (stable, beta) {
        (Some(s), Some(b)) if beta_on && version_newer(&ver(&b), &ver(&s)) => Some((b, beta_origin())),
        (Some(s), _) => Some((s, update_origin())),
        (None, Some(b)) if beta_on => Some((b, beta_origin())),
        _ => None,
    }
}

/// De onde vem uma atualização do próprio Launcher.
#[derive(Clone, Copy, PartialEq, Debug)]
enum Channel {
    Stable,
    Beta,
    Community,
}

impl Channel {
    fn name(self) -> &'static str {
        match self {
            Channel::Stable => "stable",
            Channel::Beta => "beta",
            Channel::Community => "community",
        }
    }
    /// Canal do feed ("desktop" para a estável e a beta; as builds da comunidade têm o seu).
    fn feed(self) -> &'static str {
        if self == Channel::Community { "community" } else { "desktop" }
    }
    /// Em caso de empate de versão ganha a mais oficial.
    fn rank(self) -> u8 {
        match self {
            Channel::Stable => 2,
            Channel::Beta => 1,
            Channel::Community => 0,
        }
    }
}

/// Qual a atualização a oferecer ao Launcher `current`? Estável sempre; beta e comunidade só se a pessoa as ligou.
/// Estável e beta têm de ser mais novas que a instalada. Uma build da comunidade é um fork, não "a seguir" à oficial:
/// oferece-se se a versão não for inferior à instalada e for diferente (para se poder passar da oficial 1.2.0 a uma 1.2.0-community.1).
/// Entre as candidatas ganha a de números mais altos; em empate, a mais oficial.
fn choose_self_update(
    current: &str,
    stable: Option<serde_json::Value>,
    beta: Option<serde_json::Value>,
    community: Option<serde_json::Value>,
    beta_on: bool,
    community_on: bool,
) -> Option<(serde_json::Value, Channel)> {
    let ver = |v: &serde_json::Value| v["version"].as_str().unwrap_or_default().trim_start_matches(['v', 'V']).to_string();
    let mut best: Option<(serde_json::Value, Channel)> = None;
    for (feed, ch, on) in [(stable, Channel::Stable, true), (beta, Channel::Beta, beta_on), (community, Channel::Community, community_on)] {
        let Some(v) = feed.filter(|_| on) else { continue };
        let version = ver(&v);
        if version.is_empty() {
            continue;
        }
        let offered = if ch == Channel::Community {
            core_cmp(&version, current) != std::cmp::Ordering::Less && version != current.trim_start_matches(['v', 'V'])
        } else if current.contains("-community") {
            // Quem escolheu uma build da comunidade não é empurrado de volta para a oficial por ter os mesmos números:
            // só uma oficial com números mais altos lhe é oferecida.
            core_cmp(&version, current) == std::cmp::Ordering::Greater
        } else {
            version_newer(&version, current)
        };
        if !offered {
            continue;
        }
        let better = match &best {
            None => true,
            Some((b, bch)) => match core_cmp(&version, &ver(b)) {
                std::cmp::Ordering::Greater => true,
                std::cmp::Ordering::Less => false,
                std::cmp::Ordering::Equal => ch.rank() > bch.rank(),
            },
        };
        if better {
            best = Some((v, ch));
        }
    }
    best
}

fn cn_latest(slug: &str, beta: bool) -> Option<(serde_json::Value, String)> {
    pick_latest(feed_latest(&update_origin(), slug), if beta { feed_latest(&beta_origin(), slug) } else { None }, beta)
}

fn codenext_updates(beta: bool) -> Vec<Upd> {
    let mut out = vec![];
    for (slug, name, exe) in cn_installed() {
        let Some(cur) = exe_version(&exe) else { continue };
        let Some((v, _)) = cn_latest(&slug, beta) else { continue };
        let latest = v["version"].as_str().unwrap_or_default().to_string();
        if !latest.is_empty() && version_newer(&latest, &cur) {
            out.push(Upd { kind: "codenext", id: slug, name, from: cur, to: latest });
        }
    }
    out
}

fn process_running(image: &str) -> bool {
    Command::new("tasklist")
        .args(["/FI", &format!("IMAGENAME eq {image}"), "/NH"])
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .map(|o| String::from_utf8_lossy(&o.stdout).to_lowercase().contains(&image.to_lowercase()))
        .unwrap_or(false)
}

/// Descarrega o instalador da versão nova (do servidor da CodeNext), confere-o e instala-o em silêncio.
#[tauri::command]
async fn codenext_update(slug: String, beta: Option<bool>) -> Result<(), String> {
    let (_, name, exe) = cn_installed().into_iter().find(|(s, _, _)| *s == slug).ok_or("App não instalada")?;
    if process_running(&format!("{name}.exe")) {
        return Err(format!("Fecha o {name} primeiro para o poder atualizar"));
    }
    let (v, origin) = cn_latest(&slug, beta.unwrap_or(false)).ok_or("O servidor de atualizações não respondeu")?;
    let url = v["downloadUrl"].as_str().unwrap_or_default().to_string();
    if !url.starts_with(&format!("{origin}/")) {
        return Err("Endereço de descarga não confiável".into());
    }
    let sha = v["sha256"].as_str().unwrap_or_default().to_lowercase();
    let dir = data_dir()?.join("updates");
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let file = dir.join(format!("{slug}-update.exe"));
    let _ = fs::remove_file(&file);
    let ok = Command::new("curl.exe")
        .args(["-fsSL", "--max-time", "1800", "--max-filesize", "700000000", "-o"])
        .arg(&file)
        .arg(&url)
        .creation_flags(CREATE_NO_WINDOW)
        .status()
        .is_ok_and(|s| s.success());
    if !ok {
        let _ = fs::remove_file(&file);
        return Err("Não foi possível descarregar a atualização".into());
    }
    let mut head = [0u8; 2];
    let is_exe = fs::File::open(&file).and_then(|mut f| std::io::Read::read_exact(&mut f, &mut head)).is_ok() && &head == b"MZ";
    if !is_exe || fs::metadata(&file).map(|m| m.len()).unwrap_or(0) < 1_000_000 {
        let _ = fs::remove_file(&file);
        return Err("O ficheiro descarregado não é um instalador válido".into());
    }
    if !sha.is_empty() && file_sha256(&file).as_deref() != Some(sha.as_str()) {
        let _ = fs::remove_file(&file);
        return Err("A verificação de integridade falhou: a atualização não foi aplicada".into());
    }
    // Os instaladores CodeNext compilados com a toolchain GNU precisam da WebView2Loader.dll ao lado deles
    // (sem ela o Windows aborta com 0xC0000135). O Launcher já a tem; emprestamos-lha durante a instalação.
    let loader = std::env::current_exe().ok().and_then(|e| e.parent().map(|d| d.join("WebView2Loader.dll"))).filter(|p| p.is_file());
    let loader_copy = loader.and_then(|src| {
        let dst = dir.join("WebView2Loader.dll");
        if dst.exists() { None } else { fs::copy(&src, &dst).ok().map(|_| dst) }
    });
    let status = Command::new(&file).arg("/S").creation_flags(CREATE_NO_WINDOW).status();
    let _ = fs::remove_file(&file);
    if let Some(d) = loader_copy {
        let _ = fs::remove_file(d);
    }
    match status {
        Ok(s) if s.success() && exe.is_file() => Ok(()),
        Ok(s) => Err(format!("O instalador terminou com o código {} (0x{:X})", s.code().unwrap_or(-1), s.code().unwrap_or(-1) as u32)),
        Err(e) => Err(format!("Não foi possível iniciar o instalador: {e}")),
    }
}

/// Atualiza um pacote com o winget, em silêncio (o Windows pede administrador se for preciso).
#[tauri::command]
async fn winget_upgrade(id: String) -> Result<(), String> {
    if id.is_empty() || !id.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '+' | '-' | '_')) {
        return Err("Identificador inválido".into());
    }
    let o = Command::new("winget")
        .args(["upgrade", "--id", &id, "--exact", "--silent", "--accept-package-agreements", "--accept-source-agreements"])
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .map_err(|e| format!("winget indisponível: {e}"))?;
    if o.status.success() {
        Ok(())
    } else {
        let txt = String::from_utf8_lossy(&o.stdout);
        let last = txt.lines().rev().map(|l| l.trim()).find(|l| l.len() > 3 && !l.chars().all(|c| "-\\|/ ".contains(c)));
        Err(last.unwrap_or("A atualização falhou").to_string())
    }
}

#[derive(Serialize)]
struct DlcItem {
    id: String,
    name: String,
}
#[derive(Serialize)]
struct DlcInfo {
    /// Quantos DLC existem para o jogo na loja (0 se não foi possível saber).
    total: usize,
    installed: Vec<DlcItem>,
}

/// Idioma da interface: a loja da Steam devolve os nomes dos DLC nesse idioma.
static LANG_PT: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);
fn steam_lang() -> &'static str {
    if LANG_PT.load(std::sync::atomic::Ordering::Relaxed) { "portuguese" } else { "english" }
}

#[tauri::command]
fn set_language(lang: String) {
    LANG_PT.store(lang == "pt", std::sync::atomic::Ordering::Relaxed);
}

fn steam_store(appid: &str) -> Option<serde_json::Value> {
    steam_store_with(appid, "basic")
}

fn steam_store_with(appid: &str, filters: &str) -> Option<serde_json::Value> {
    let url = format!("https://store.steampowered.com/api/appdetails?appids={appid}&l={}&filters={filters}", steam_lang());
    let o = Command::new("curl.exe")
        .args(["-sS", "--max-time", "8", &url])
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .ok()?;
    let v: serde_json::Value = serde_json::from_slice(&o.stdout).ok()?;
    let e = &v[appid];
    e["success"].as_bool().unwrap_or(false).then(|| e["data"].clone())
}

/// Nomes dos DLC instalados + total existente, pela loja pública da Steam (só se enviam ids de jogos).
#[tauri::command]
async fn steam_dlc(appid: String, installed: Vec<String>) -> Result<DlcInfo, String> {
    let numeric = |s: &str| !s.is_empty() && s.len() < 12 && s.chars().all(|c| c.is_ascii_digit());
    if !numeric(&appid) {
        return Err("Id inválido".into());
    }
    let total = steam_store(&appid).map(|d| d["dlc"].as_array().map_or(0, |a| a.len())).unwrap_or(0);
    let ids: Vec<String> = installed.into_iter().filter(|i| numeric(i)).take(60).collect();
    let handles: Vec<_> = ids
        .chunks(8)
        .map(|chunk| {
            let chunk = chunk.to_vec();
            thread::spawn(move || {
                chunk
                    .into_iter()
                    .map(|id| {
                        let name = steam_store(&id)
                            .and_then(|d| d["name"].as_str().map(String::from))
                            .unwrap_or_else(|| format!("DLC {id}"));
                        DlcItem { id, name }
                    })
                    .collect::<Vec<_>>()
            })
        })
        .collect();
    let mut items: Vec<DlcItem> = handles.into_iter().flat_map(|h| h.join().unwrap_or_default()).collect();
    items.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    Ok(DlcInfo { total, installed: items })
}

// ---------------------------------------------------------------------------
// Tempo de uso: vigia os processos a cada 5 s e avisa a interface
// ---------------------------------------------------------------------------

#[derive(Deserialize)]
struct WatchReq {
    id: String,
    target: String,
    dir: Option<String>,
}
#[derive(Clone)]
struct Watch {
    id: String,
    exe: Option<String>,
    dir: Option<String>,
    /// O alvo é o próprio .exe (e não um atalho com argumentos).
    direct: bool,
}
#[derive(Serialize, Clone)]
struct Usage {
    running: Vec<String>,
    started: Vec<String>,
    delta: u64,
}

static WATCH: Mutex<Vec<Watch>> = Mutex::new(Vec::new());

/// Caminho do programa a que um atalho .lnk aponta (formato binário MS-SHLLINK, parte LinkInfo).
fn lnk_target(path: &str) -> Option<String> {
    let b = fs::read(path).ok()?;
    if b.len() < 0x4c || b[..4] != [0x4c, 0, 0, 0] {
        return None;
    }
    let u32at = |d: &[u8], o: usize| -> Option<u32> { Some(u32::from_le_bytes(d.get(o..o + 4)?.try_into().ok()?)) };
    let flags = u32at(&b, 0x14)?;
    let mut p = 0x4c;
    if flags & 1 != 0 {
        p += 2 + u16::from_le_bytes([*b.get(p)?, *b.get(p + 1)?]) as usize;
    }
    if flags & 2 == 0 {
        return None;
    }
    let li = b.get(p..)?;
    if u32at(li, 8)? & 1 == 0 {
        return None;
    }
    let header = u32at(li, 4)?;
    if header >= 0x24 {
        let off = u32at(li, 0x1c)? as usize;
        if off != 0 {
            let wide: Vec<u16> = li
                .get(off..)?
                .chunks_exact(2)
                .map(|c| u16::from_le_bytes([c[0], c[1]]))
                .take_while(|&c| c != 0)
                .collect();
            return Some(String::from_utf16_lossy(&wide));
        }
    }
    let off = u32at(li, 16)? as usize;
    let rest = li.get(off..)?;
    let end = rest.iter().position(|&c| c == 0)?;
    Some(String::from_utf8_lossy(&rest[..end]).into_owned())
}

#[tauri::command]
fn set_watch(items: Vec<WatchReq>) {
    let prepared: Vec<Watch> = items
        .into_iter()
        .filter_map(|w| {
            let t = expand_env(w.target.trim());
            let low = t.to_lowercase();
            let low_is_exe = low.ends_with(".exe");
            let exe = if low.ends_with(".exe") {
                Some(low)
            } else if low.ends_with(".lnk") {
                lnk_target(&t).map(|p| p.to_lowercase()).filter(|p| p.ends_with(".exe"))
            } else {
                None
            }
            // O Explorador está sempre aberto: contá-lo não faria sentido.
            .filter(|p| !p.ends_with("\\explorer.exe"));
            let dir = w.dir.filter(|d| !d.is_empty()).map(|d| format!("{}\\", d.trim_end_matches('\\').to_lowercase()));
            let direct = low_is_exe;
            (exe.is_some() || dir.is_some()).then_some(Watch { id: w.id, exe, dir, direct })
        })
        .collect();
    // Vários atalhos para o mesmo programa (ex.: cmd.exe com argumentos diferentes) não se distinguem
    // pelo processo: só conta para a app que abre esse programa diretamente.
    let mut count: HashMap<String, usize> = HashMap::new();
    for w in &prepared {
        if let Some(e) = &w.exe {
            *count.entry(e.clone()).or_default() += 1;
        }
    }
    let prepared: Vec<Watch> = prepared
        .into_iter()
        .filter_map(|mut w| {
            if w.exe.as_ref().is_some_and(|e| count[e] > 1 && !w.direct) {
                w.exe = None;
            }
            (w.exe.is_some() || w.dir.is_some()).then_some(w)
        })
        .collect();
    if let Ok(mut g) = WATCH.lock() {
        *g = prepared;
    }
}

fn running_paths() -> HashSet<String> {
    use windows_sys::Win32::Foundation::{CloseHandle, INVALID_HANDLE_VALUE};
    use windows_sys::Win32::System::Diagnostics::ToolHelp::{
        CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W, TH32CS_SNAPPROCESS,
    };
    use windows_sys::Win32::System::Threading::{OpenProcess, QueryFullProcessImageNameW, PROCESS_QUERY_LIMITED_INFORMATION};
    let mut set = HashSet::new();
    unsafe {
        let snap = CreateToolhelp32Snapshot(TH32CS_SNAPPROCESS, 0);
        if snap == INVALID_HANDLE_VALUE {
            return set;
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
                    set.insert(String::from_utf16_lossy(&buf[..n as usize]).to_lowercase());
                }
                CloseHandle(h);
            }
            ok = Process32NextW(snap, &mut e);
        }
        CloseHandle(snap);
    }
    set
}

fn tracker(app: tauri::AppHandle) {
    let mut prev: Option<HashSet<String>> = None;
    let mut last = Instant::now();
    loop {
        // Quando há apps/jogos a correr, verifica de 2 em 2s para esconder o overlay de FPS logo ao fechar o jogo.
        let wait = if prev.as_ref().is_some_and(|p| !p.is_empty()) { 2 } else { 4 };
        thread::sleep(Duration::from_secs(wait));
        // Se o PC esteve a dormir, não conta o tempo em que esteve suspenso.
        let dt = last.elapsed().as_secs().clamp(1, 15);
        last = Instant::now();
        // Exceção: com o Game Hub aberto o quadro de FPS fica sempre escondido (vale para qualquer forma de o abrir).
        let procs = running_paths();
        overlay::set_suppressed(overlay::game_hub_running(procs.iter()));
        let watches = match WATCH.lock() {
            Ok(g) => g.clone(),
            Err(_) => continue,
        };
        if watches.is_empty() {
            continue;
        }
        let running: Vec<String> = watches
            .iter()
            .filter(|w| {
                w.exe.as_ref().is_some_and(|e| procs.contains(e))
                    || w.dir.as_ref().is_some_and(|d| procs.iter().any(|p| p.starts_with(d.as_str())))
            })
            .map(|w| w.id.clone())
            .collect();
        let now: HashSet<String> = running.iter().cloned().collect();
        // Na primeira leitura não há "início de sessão": só se vê o que já estava aberto.
        let started = match &prev {
            Some(p) => running.iter().filter(|id| !p.contains(*id)).cloned().collect(),
            None => vec![],
        };
        prev = Some(now);
        let _ = app.emit("usage", Usage { running, started, delta: dt });
    }
}

// ---------------------------------------------------------------------------
// Desempenho: hardware, executável do jogo e definições do Windows por jogo
// ---------------------------------------------------------------------------

const HW_PS: &str = r#"[Console]::OutputEncoding = [Text.Encoding]::UTF8
$ErrorActionPreference = 'SilentlyContinue'
$cpu = Get-CimInstance Win32_Processor | Select-Object -First 1
$cs = Get-CimInstance Win32_ComputerSystem
$vram = @{}
Get-ChildItem 'HKLM:\SYSTEM\CurrentControlSet\Control\Class\{4d36e968-e325-11ce-bfc1-08002be10318}' | ForEach-Object {
  $p = Get-ItemProperty $_.PSPath
  if ($p.DriverDesc -and $p.'HardwareInformation.qwMemorySize') { $vram[$p.DriverDesc] = [math]::Round($p.'HardwareInformation.qwMemorySize' / 1MB) }
}
$nv = $null
if (Get-Command nvidia-smi) { $nv = [int]((nvidia-smi --query-gpu=memory.total --format=csv,noheader,nounits | Select-Object -First 1).Trim()) }
$gpus = @(Get-CimInstance Win32_VideoController | Where-Object { $_.Name -notmatch 'Remote|Virtual|Basic|Parsec|Meta|Citrix|Mirage|DisplayLink' } | ForEach-Object {
  $mb = if ($_.Name -match 'NVIDIA' -and $nv) { $nv } elseif ($vram.ContainsKey($_.Name)) { $vram[$_.Name] } else { [math]::Round($_.AdapterRAM / 1MB) }
  [pscustomobject]@{ name = $_.Name; vramMb = $mb; driver = $_.DriverVersion; w = $_.CurrentHorizontalResolution; h = $_.CurrentVerticalResolution; hz = $_.CurrentRefreshRate }
})
$plan = ((powercfg /getactivescheme) -replace '.*\((.*)\).*', '$1')
[pscustomobject]@{ cpu = $cpu.Name.Trim(); cores = $cpu.NumberOfCores; threads = $cpu.NumberOfLogicalProcessors; mhz = $cpu.MaxClockSpeed; ramGb = [math]::Round($cs.TotalPhysicalMemory / 1GB, 1); gpus = $gpus; laptop = [bool](Get-CimInstance Win32_Battery); plan = $plan } | ConvertTo-Json -Compress -Depth 4
"#;

#[tauri::command]
async fn hardware_info() -> Result<serde_json::Value, String> {
    let dir = data_dir()?;
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let script = dir.join("_hw.ps1");
    fs::write(&script, HW_PS).map_err(|e| e.to_string())?;
    let o = Command::new("powershell.exe")
        .args(["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File"])
        .arg(&script)
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .map_err(|e| e.to_string())?;
    let txt = String::from_utf8_lossy(&o.stdout);
    serde_json::from_str(txt.trim().trim_start_matches('\u{feff}')).map_err(|e| format!("Hardware ilegível: {e}"))
}

/// O .exe de um jogo: o próprio alvo, o destino de um atalho, ou o maior .exe da pasta de instalação.
#[tauri::command]
fn resolve_game_exe(target: String, dir: Option<String>) -> Option<String> {
    let t = expand_env(target.trim());
    let low = t.to_lowercase();
    if low.ends_with(".exe") && Path::new(&t).exists() {
        return Some(t);
    }
    if low.ends_with(".lnk") {
        if let Some(p) = lnk_target(&t).filter(|p| p.to_lowercase().ends_with(".exe") && Path::new(p).exists()) {
            return Some(p);
        }
    }
    let d = dir.filter(|d| !d.is_empty())?;
    const SKIP: &[&str] = &[
        "unins", "crash", "redist", "setup", "easyanticheat", "eac", "battleye", "cef", "dxsetup", "installer",
        "benchmark", "sdk", "helper", "report",
    ];
    let mut files = vec![];
    walk(
        Path::new(&d),
        3,
        &|p| {
            p.extension().is_some_and(|x| x.eq_ignore_ascii_case("exe"))
                && !p.file_name().is_some_and(|n| SKIP.iter().any(|s| n.to_string_lossy().to_lowercase().contains(s)))
        },
        &mut files,
    );
    files
        .into_iter()
        .max_by_key(|p| fs::metadata(p).map(|m| m.len()).unwrap_or(0))
        .map(|p| p.to_string_lossy().into_owned())
}

const GPU_KEY: &str = r"HKCU\Software\Microsoft\DirectX\UserGpuPreferences";
const LAYERS_KEY: &str = r"HKCU\Software\Microsoft\Windows NT\CurrentVersion\AppCompatFlags\Layers";
const GAMEBAR_KEY: &str = r"HKCU\Software\Microsoft\GameBar";
const FSO_FLAG: &str = "DISABLEDXMAXIMIZEDWINDOWEDMODE";

/// Lê um valor do registo (o texto a seguir ao tipo REG_*).
fn reg_get(key: &str, name: &str) -> Option<String> {
    let o = Command::new("reg").args(["query", key, "/v", name]).creation_flags(CREATE_NO_WINDOW).output().ok()?;
    if !o.status.success() {
        return None;
    }
    let s = String::from_utf8_lossy(&o.stdout).into_owned();
    s.lines().find_map(|l| {
        let l = l.trim();
        if !l.starts_with(name) {
            return None;
        }
        let after = l.split("REG_").nth(1)?;
        Some(after.split_once(char::is_whitespace).map(|x| x.1).unwrap_or("").trim().to_string())
    })
}
fn reg_run(args: &[&str]) -> Result<(), String> {
    let o = Command::new("reg").args(args).creation_flags(CREATE_NO_WINDOW).output().map_err(|e| e.to_string())?;
    if o.status.success() {
        Ok(())
    } else {
        Err(String::from_utf8_lossy(&o.stderr).trim().to_string())
    }
}

/// Junta/tira uma flag de compatibilidade ("~ FLAG1 FLAG2"), mantendo as outras.
fn toggle_flag(existing: &str, flag: &str, on: bool) -> String {
    let mut tokens: Vec<&str> = existing.split_whitespace().filter(|t| *t != "~" && *t != flag).collect();
    if on {
        tokens.push(flag);
    }
    if tokens.is_empty() {
        String::new()
    } else {
        format!("~ {}", tokens.join(" "))
    }
}

fn check_exe(exe: &str) -> Result<(), String> {
    if exe.contains('"') || !exe.to_lowercase().ends_with(".exe") || !Path::new(exe).exists() {
        return Err("Executável inválido".into());
    }
    Ok(())
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct PerfState {
    /// 0 = automático, 1 = poupança de energia, 2 = alto desempenho
    gpu_pref: u8,
    fso_off: bool,
    game_mode: bool,
}

#[tauri::command]
fn perf_get(exe: String) -> Result<PerfState, String> {
    check_exe(&exe)?;
    let gpu_pref = reg_get(GPU_KEY, &exe)
        .and_then(|v| v.split("GpuPreference=").nth(1).and_then(|r| r.chars().next()).and_then(|c| c.to_digit(10)))
        .unwrap_or(0) as u8;
    let fso_off = reg_get(LAYERS_KEY, &exe).is_some_and(|v| v.contains(FSO_FLAG));
    // Sem valor, o Windows tem o Modo Jogo ligado.
    let game_mode = reg_get(GAMEBAR_KEY, "AutoGameModeEnabled").map(|v| v.trim() != "0x0").unwrap_or(true);
    Ok(PerfState { gpu_pref, fso_off, game_mode })
}

#[tauri::command]
fn perf_set(exe: String, gpu_pref: Option<u8>, fso_off: Option<bool>, game_mode: Option<bool>) -> Result<(), String> {
    check_exe(&exe)?;
    if let Some(g) = gpu_pref {
        match g {
            0 => {
                let _ = reg_run(&["delete", GPU_KEY, "/v", &exe, "/f"]);
            }
            1 | 2 => reg_run(&["add", GPU_KEY, "/v", &exe, "/t", "REG_SZ", "/d", &format!("GpuPreference={g};"), "/f"])?,
            _ => return Err("Preferência inválida".into()),
        }
    }
    if let Some(on) = fso_off {
        let cur = reg_get(LAYERS_KEY, &exe).unwrap_or_default();
        let next = toggle_flag(&cur, FSO_FLAG, on);
        if next.is_empty() {
            let _ = reg_run(&["delete", LAYERS_KEY, "/v", &exe, "/f"]);
        } else {
            reg_run(&["add", LAYERS_KEY, "/v", &exe, "/t", "REG_SZ", "/d", &next, "/f"])?;
        }
    }
    if let Some(on) = game_mode {
        reg_run(&["add", GAMEBAR_KEY, "/v", "AutoGameModeEnabled", "/t", "REG_DWORD", "/d", if on { "1" } else { "0" }, "/f"])?;
    }
    Ok(())
}

// ---------------------------------------------------------------------------
// Exportar / importar a biblioteca (ficheiros .json escolhidos pelo utilizador)
// ---------------------------------------------------------------------------

const MAX_FILE_BYTES: u64 = 8 * 1024 * 1024;

fn check_json_path(path: &str) -> Result<(), String> {
    if !path.to_lowercase().ends_with(".json") {
        return Err("O ficheiro tem de terminar em .json".into());
    }
    Ok(())
}

#[tauri::command]
fn write_text_file(path: String, content: String) -> Result<(), String> {
    check_json_path(&path)?;
    if content.len() as u64 > MAX_FILE_BYTES {
        return Err("Ficheiro demasiado grande".into());
    }
    serde_json::from_str::<serde_json::Value>(&content).map_err(|e| format!("JSON inválido: {e}"))?;
    fs::write(&path, content).map_err(|e| format!("Não foi possível guardar: {e}"))
}

#[tauri::command]
fn read_text_file(path: String) -> Result<String, String> {
    check_json_path(&path)?;
    let meta = fs::metadata(&path).map_err(|e| format!("Não foi possível abrir: {e}"))?;
    if meta.len() > MAX_FILE_BYTES {
        return Err("Ficheiro demasiado grande".into());
    }
    fs::read_to_string(&path).map_err(|e| format!("Não foi possível ler: {e}"))
}

// ---------------------------------------------------------------------------
// IA local (Ollama, só em 127.0.0.1): estado, conversa em streaming, modelos
// ---------------------------------------------------------------------------

use std::io::{BufRead, BufReader, Write as _};
use std::process::Stdio;

const OLLAMA: &str = "http://127.0.0.1:11434";
static AI_CHILD: Mutex<Option<std::process::Child>> = Mutex::new(None);

fn valid_model(m: &str) -> bool {
    !m.is_empty() && m.len() < 80 && m.chars().all(|c| c.is_ascii_alphanumeric() || matches!(c, ':' | '.' | '_' | '/' | '-'))
}

/// Pasta `ai` ao lado do .exe: runtime do Ollama e modelos já incluídos na app.
fn bundled_ai_dir() -> Option<PathBuf> {
    let d = std::env::current_exe().ok()?.parent()?.join("ai");
    if !d.join("ollama").join("ollama.exe").exists() {
        return None;
    }
    // Caminho real (sem atalhos nem o prefixo \\?\): o Ollama não segue junctions.
    let real = fs::canonicalize(&d).unwrap_or(d);
    let txt = real.to_string_lossy().into_owned();
    Some(PathBuf::from(txt.strip_prefix(r"\\?\").unwrap_or(&txt)))
}

fn ollama_exe() -> Option<PathBuf> {
    if let Some(d) = bundled_ai_dir() {
        return Some(d.join("ollama").join("ollama.exe"));
    }
    let p = env_dir("LOCALAPPDATA")?.join(r"Programs\Ollama\ollama.exe");
    if p.exists() {
        return Some(p);
    }
    Command::new("where")
        .arg("ollama")
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .ok()
        .filter(|o| o.status.success())
        .and_then(|o| String::from_utf8_lossy(&o.stdout).lines().next().map(|l| PathBuf::from(l.trim())))
        .filter(|p| p.exists())
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct AiStatus {
    running: bool,
    installed: bool,
    bundled: bool,
    models: Vec<String>,
}

#[tauri::command]
async fn ai_status() -> AiStatus {
    let out = Command::new("curl.exe")
        .args(["-s", "--max-time", "2", &format!("{OLLAMA}/api/tags")])
        .creation_flags(CREATE_NO_WINDOW)
        .output();
    let mut running = false;
    let mut models = vec![];
    if let Ok(o) = out {
        if let Ok(v) = serde_json::from_slice::<serde_json::Value>(&o.stdout) {
            running = true;
            models = v["models"]
                .as_array()
                .map(|a| a.iter().filter_map(|m| m["name"].as_str().map(String::from)).collect())
                .unwrap_or_default();
        }
    }
    AiStatus { running, installed: running || ollama_exe().is_some(), bundled: bundled_ai_dir().is_some(), models }
}

/// POST com resposta em linhas JSON (NDJSON), entregues uma a uma a `on`.
fn stream_post(path: &str, body: &str, mut on: impl FnMut(&serde_json::Value)) -> Result<(), String> {
    let mut child = Command::new("curl.exe")
        .args(["-sS", "-N", "--max-time", "1800", "-X", "POST", &format!("{OLLAMA}{path}"), "-H", "Content-Type: application/json", "--data-binary", "@-"])
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .creation_flags(CREATE_NO_WINDOW)
        .spawn()
        .map_err(|e| format!("curl indisponível: {e}"))?;
    {
        let mut si = child.stdin.take().ok_or("sem stdin")?;
        si.write_all(body.as_bytes()).map_err(|e| e.to_string())?;
    }
    let out = child.stdout.take().ok_or("sem stdout")?;
    let err = child.stderr.take();
    if let Ok(mut g) = AI_CHILD.lock() {
        if let Some(mut old) = g.take() {
            let _ = old.kill();
        }
        *g = Some(child);
    }
    for line in BufReader::new(out).lines().map_while(Result::ok) {
        if let Ok(v) = serde_json::from_str::<serde_json::Value>(&line) {
            on(&v);
        }
    }
    let mut msg = String::new();
    if let Some(mut e) = err {
        use std::io::Read;
        let _ = e.read_to_string(&mut msg);
    }
    let finished = AI_CHILD.lock().ok().and_then(|mut g| g.take());
    if let Some(mut c) = finished {
        if let Ok(st) = c.wait() {
            if !st.success() && !msg.trim().is_empty() {
                return Err(if msg.contains("Failed to connect") || msg.contains("Couldn't connect") {
                    "A IA local não está a correr.".into()
                } else {
                    msg.trim().to_string()
                });
            }
        }
    }
    Ok(())
}

#[tauri::command]
fn ai_chat(app: tauri::AppHandle, id: String, model: String, messages: serde_json::Value) -> Result<(), String> {
    if !valid_model(&model) {
        return Err("Modelo inválido".into());
    }
    if !messages.is_array() {
        return Err("Mensagens inválidas".into());
    }
    thread::spawn(move || {
        let body = serde_json::json!({
            "model": model, "messages": messages, "stream": true,
            "options": { "temperature": 0.3, "num_ctx": 4096 }
        })
        .to_string();
        let r = stream_post("/api/chat", &body, |v| {
            if let Some(e) = v["error"].as_str() {
                let _ = app.emit("ai", serde_json::json!({ "id": id, "kind": "error", "text": e }));
            } else if let Some(t) = v["message"]["content"].as_str() {
                if !t.is_empty() {
                    let _ = app.emit("ai", serde_json::json!({ "id": id, "kind": "chunk", "text": t }));
                }
            }
        });
        if let Err(e) = r {
            let _ = app.emit("ai", serde_json::json!({ "id": id, "kind": "error", "text": e }));
        }
        let _ = app.emit("ai", serde_json::json!({ "id": id, "kind": "done" }));
    });
    Ok(())
}

#[tauri::command]
fn ai_pull(app: tauri::AppHandle, id: String, model: String) -> Result<(), String> {
    if !valid_model(&model) {
        return Err("Modelo inválido".into());
    }
    thread::spawn(move || {
        let body = serde_json::json!({ "name": model, "stream": true }).to_string();
        let r = stream_post("/api/pull", &body, |v| {
            if let Some(e) = v["error"].as_str() {
                let _ = app.emit("ai", serde_json::json!({ "id": id, "kind": "error", "text": e }));
            } else {
                let _ = app.emit(
                    "ai",
                    serde_json::json!({ "id": id, "kind": "pull", "status": v["status"], "total": v["total"], "completed": v["completed"] }),
                );
            }
        });
        if let Err(e) = r {
            let _ = app.emit("ai", serde_json::json!({ "id": id, "kind": "error", "text": e }));
        }
        let _ = app.emit("ai", serde_json::json!({ "id": id, "kind": "done" }));
    });
    Ok(())
}

#[tauri::command]
fn ai_stop() {
    if let Ok(mut g) = AI_CHILD.lock() {
        if let Some(mut c) = g.take() {
            let _ = c.kill();
        }
    }
}

fn start_ollama() -> Result<(), String> {
    let exe = ollama_exe().ok_or("Ollama não está instalado")?;
    let mut cmd = Command::new(&exe);
    cmd.arg("serve");
    // Versão incluída na app: modelos guardados ao lado do .exe, sem tocar no resto do sistema.
    if let Some(d) = bundled_ai_dir() {
        // Pastas copiadas de outros sítios (zip, OneDrive) podem vir "só de leitura": o Ollama aborta ao
        // tentar limpar manifestos vazios. Tira-se essa marca antes de arrancar.
        let models = d.join("models");
        let _ = fs::create_dir_all(&models);
        let _ = Command::new("attrib").arg("-R").arg(models.join("*")).args(["/S", "/D"]).creation_flags(CREATE_NO_WINDOW).status();
        let _ = Command::new("attrib").arg("-R").arg(&models).arg("/D").creation_flags(CREATE_NO_WINDOW).status();
        cmd.env("OLLAMA_MODELS", d.join("models")).env("OLLAMA_HOST", "127.0.0.1:11434").env("OLLAMA_ORIGINS", "http://127.0.0.1");
    }
    cmd.creation_flags(CREATE_NO_WINDOW | 0x0000_0008)
        .spawn()
        .map(|_| ())
        .map_err(|e| format!("Não foi possível iniciar o Ollama: {e}"))
}

/// Se a IA vem incluída na app e ainda não está a correr, arranca-a sozinha (em segundo plano).
fn autostart_bundled_ai() {
    if bundled_ai_dir().is_none() {
        return;
    }
    thread::spawn(|| {
        let up = Command::new("curl.exe")
            .args(["-s", "--max-time", "1", &format!("{OLLAMA}/api/tags")])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
            .is_ok_and(|o| o.status.success());
        if !up {
            let r = start_ollama();
            if let (Err(e), Ok(d)) = (&r, data_dir()) {
                let _ = fs::create_dir_all(&d);
                let _ = fs::write(d.join("ai-start.log"), format!("{e}\n"));
            }
        }
    });
}

#[tauri::command]
async fn ai_start() -> Result<(), String> {
    start_ollama()?;
    thread::sleep(Duration::from_secs(3));
    Ok(())
}

/// Instala o Ollama pelo winget (só quando o utilizador pede) e arranca-o.
#[tauri::command]
async fn ai_install() -> Result<(), String> {
    if ollama_exe().is_none() {
        let o = Command::new("winget")
            .args(["install", "--id", "Ollama.Ollama", "--exact", "--silent", "--accept-package-agreements", "--accept-source-agreements"])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
            .map_err(|e| format!("winget indisponível: {e}"))?;
        if !o.status.success() && ollama_exe().is_none() {
            let txt = String::from_utf8_lossy(&o.stdout);
            let last = txt.lines().rev().map(|l| l.trim()).find(|l| l.len() > 3 && !l.chars().all(|c| "-\\|/ ".contains(c)));
            return Err(last.unwrap_or("A instalação falhou").to_string());
        }
    }
    start_ollama()?;
    thread::sleep(Duration::from_secs(4));
    Ok(())
}


// ---------------------------------------------------------------------------
// Pré-visualizações dos destaques: capturas de ecrã da Steam (em cache) e ficheiros do utilizador
// ---------------------------------------------------------------------------

fn steam_logo(root: &Path, id: &str) -> Option<String> {
    let dir = root.join("appcache").join("librarycache").join(id);
    let mut files = vec![];
    walk(&dir, 2, &|_| true, &mut files);
    files
        .iter()
        .find(|p| {
            p.file_name().is_some_and(|n| {
                let n = n.to_string_lossy().to_lowercase();
                n == "logo.png" || n == "library_logo.png" || n.ends_with("_logo.png")
            })
        })
        .map(|p| p.to_string_lossy().into_owned())
}

fn steamstatic_url(u: &str) -> bool {
    u.starts_with("https://") && u.split('/').nth(2).is_some_and(|h| h.ends_with(".steamstatic.com"))
}

fn jpeg_data_url(b: &[u8]) -> String {
    format!("data:image/jpeg;base64,{}", STANDARD.encode(b))
}

/// Até 5 miniaturas de capturas de ecrã oficiais da Steam (600×338). Só se envia o número do jogo;
/// ficam guardadas em `shots\` e nas aberturas seguintes não se usa a rede.
#[tauri::command]
async fn steam_shots(appid: String) -> Result<Vec<String>, String> {
    if appid.is_empty() || appid.len() > 11 || !appid.chars().all(|c| c.is_ascii_digit()) {
        return Err("Id inválido".into());
    }
    let dir = data_dir()?.join("shots");
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let cached: Vec<String> = (0..5)
        .filter_map(|i| fs::read(dir.join(format!("{appid}_{i}.jpg"))).ok().map(|b| jpeg_data_url(&b)))
        .collect();
    if !cached.is_empty() {
        return Ok(cached);
    }
    let none = dir.join(format!("{appid}.none"));
    if none.exists() {
        return Ok(vec![]);
    }
    let data = steam_store_with(&appid, "screenshots").ok_or("Sem ligação à loja")?;
    let urls: Vec<String> = data["screenshots"]
        .as_array()
        .map(|a| a.iter().filter_map(|s| s["path_thumbnail"].as_str().map(String::from)).filter(|u| steamstatic_url(u)).take(5).collect())
        .unwrap_or_default();
    if urls.is_empty() {
        let _ = fs::write(&none, b"");
        return Ok(vec![]);
    }
    let handles: Vec<_> = urls
        .into_iter()
        .enumerate()
        .map(|(i, url)| {
            let file = dir.join(format!("{appid}_{i}.jpg"));
            thread::spawn(move || {
                let ok = Command::new("curl.exe")
                    .args(["-sS", "--max-time", "10", "-o"])
                    .arg(&file)
                    .arg(&url)
                    .creation_flags(CREATE_NO_WINDOW)
                    .status()
                    .is_ok_and(|s| s.success());
                let bytes = if ok { fs::read(&file).ok() } else { None };
                // Só JPEG, de tamanho razoável (leve).
                match bytes {
                    Some(b) if b.len() > 2_000 && b.len() < 800_000 && b.starts_with(&[0xFF, 0xD8]) => Some(b),
                    _ => {
                        let _ = fs::remove_file(&file);
                        None
                    }
                }
            })
        })
        .collect();
    Ok(handles.into_iter().filter_map(|h| h.join().ok().flatten()).map(|b| jpeg_data_url(&b)).collect())
}

/// Lê o ficheiro de pré-visualização escolhido pelo utilizador (GIF, WebP, PNG, JPG, MP4, WebM; até 8 MB).
#[tauri::command]
fn load_preview(path: String) -> Result<String, String> {
    let low = path.to_lowercase();
    let mime = match low.rsplit('.').next().unwrap_or("") {
        "gif" => "image/gif",
        "webp" => "image/webp",
        "png" => "image/png",
        "jpg" | "jpeg" => "image/jpeg",
        "mp4" => "video/mp4",
        "webm" => "video/webm",
        _ => return Err("Formato não suportado (usa GIF, WebP, PNG, JPG, MP4 ou WebM)".into()),
    };
    let meta = fs::metadata(&path).map_err(|e| format!("Não foi possível abrir: {e}"))?;
    if meta.len() > 8 * 1024 * 1024 {
        return Err("O ficheiro tem mais de 8 MB — escolhe um mais leve".into());
    }
    let b = fs::read(&path).map_err(|e| e.to_string())?;
    Ok(format!("data:{mime};base64,{}", STANDARD.encode(b)))
}


/// Pré-visualização oficial de uma app CodeNext (MP4 curto), do site thecodenext.com ou do catálogo
/// público. Guarda em `previews\` e nas aberturas seguintes não usa rede. Só se envia o nome da app.
fn official_host_ok(u: &str) -> bool {
    u.starts_with("https://")
        && u.split('/').nth(2).is_some_and(|h| h == "www.thecodenext.com" || h == "thecodenext.com" || h == "codenest-server-production.up.railway.app")
}

fn is_mp4(b: &[u8]) -> bool {
    b.len() > 2_000 && &b[4..8] == b"ftyp"
}

#[tauri::command]
async fn official_preview(slug: String) -> Result<Option<String>, String> {
    if slug.is_empty() || slug.len() > 40 || !slug.chars().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-') {
        return Err("Nome inválido".into());
    }
    let dir = data_dir()?.join("previews");
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let file = dir.join(format!("{slug}.mp4"));
    if let Ok(b) = fs::read(&file) {
        if is_mp4(&b) {
            return Ok(Some(format!("data:video/mp4;base64,{}", STANDARD.encode(b))));
        }
    }
    let mut urls: Vec<String> = vec![];
    // 1) o catálogo público diz qual é o ficheiro certo
    if let Ok(o) = Command::new("curl.exe")
        .args(["-sS", "--max-time", "10", "https://codenest-server-production.up.railway.app/catalog/apps"])
        .creation_flags(CREATE_NO_WINDOW)
        .output()
    {
        if let Ok(v) = serde_json::from_slice::<serde_json::Value>(&o.stdout) {
            if let Some(u) = v.as_array().and_then(|a| a.iter().find(|x| x["slug"].as_str() == Some(slug.as_str()))).and_then(|x| x["preview_url"].as_str()) {
                if official_host_ok(u) && u.to_lowercase().ends_with(".mp4") {
                    urls.push(u.to_string());
                }
            }
        }
    }
    // 2) os caminhos que o próprio site usa
    for n in ["preview.mp4", "preview-v2.mp4"] {
        urls.push(format!("https://www.thecodenext.com/apps/{slug}/{n}"));
    }
    for u in urls {
        let ok = Command::new("curl.exe")
            .args(["-fsS", "--max-time", "15", "--max-filesize", "3000000", "-o"])
            .arg(&file)
            .arg(&u)
            .creation_flags(CREATE_NO_WINDOW)
            .status()
            .is_ok_and(|s| s.success());
        if ok {
            if let Ok(b) = fs::read(&file) {
                if is_mp4(&b) {
                    return Ok(Some(format!("data:video/mp4;base64,{}", STANDARD.encode(b))));
                }
            }
        }
        let _ = fs::remove_file(&file);
    }
    Ok(None)
}


// ---------------------------------------------------------------------------
// Driver NVIDIA por jogo (NVAPI, a biblioteca que o próprio driver traz)
// ---------------------------------------------------------------------------

mod nv {
    use std::ffi::c_void;
    use std::sync::OnceLock;

    pub type W = [u16; 2048];
    #[repr(C)]
    #[derive(Clone, Copy)]
    pub struct Bin {
        len: u32,
        data: [u8; 4096],
    }
    #[repr(C)]
    #[derive(Clone, Copy)]
    pub union Val {
        pub u32: u32,
        bin: Bin,
        wsz: W,
    }
    #[repr(C)]
    pub struct Setting {
        pub version: u32,
        name: W,
        pub id: u32,
        pub ty: u32,
        /// 0 = perfil atual, 1 = global, 2 = base, 3 = predefinição do driver
        pub location: u32,
        pub is_cur_pre: u32,
        pub is_pre_valid: u32,
        pre: Val,
        pub cur: Val,
    }
    #[repr(C)]
    pub struct Profile {
        pub version: u32,
        pub name: W,
        pub gpu_support: u32,
        pub is_predefined: u32,
        pub num_apps: u32,
        pub num_settings: u32,
    }
    #[repr(C)]
    pub struct App {
        pub version: u32,
        pub is_predefined: u32,
        pub app_name: W,
        friendly: W,
        launcher: W,
        file_in_folder: W,
        flags: u32,
        cmd: W,
    }

    pub const fn ver(size: usize, v: u32) -> u32 {
        size as u32 | (v << 16)
    }
    pub fn zeroed<T>() -> Box<T> {
        // Estruturas só com inteiros: tudo a zeros é válido.
        unsafe { Box::new(std::mem::zeroed()) }
    }
    pub fn wide(s: &str) -> Box<W> {
        let mut w: Box<W> = zeroed();
        for (i, c) in s.encode_utf16().take(2047).enumerate() {
            w[i] = c;
        }
        w
    }
    pub fn from_wide(w: &W) -> String {
        String::from_utf16_lossy(&w.iter().copied().take_while(|&c| c != 0).collect::<Vec<_>>())
    }

    type H = *mut c_void;
    pub struct Api {
        pub create_session: unsafe extern "C" fn(*mut H) -> i32,
        pub destroy_session: unsafe extern "C" fn(H) -> i32,
        pub load: unsafe extern "C" fn(H) -> i32,
        pub save: unsafe extern "C" fn(H) -> i32,
        pub find_app: unsafe extern "C" fn(H, *const u16, *mut H, *mut App) -> i32,
        pub find_profile: unsafe extern "C" fn(H, *const u16, *mut H) -> i32,
        pub get_info: unsafe extern "C" fn(H, H, *mut Profile) -> i32,
        pub get_setting: unsafe extern "C" fn(H, H, u32, *mut Setting) -> i32,
        pub set_setting: unsafe extern "C" fn(H, H, *mut Setting) -> i32,
        pub del_setting: unsafe extern "C" fn(H, H, u32) -> i32,
        pub create_profile: unsafe extern "C" fn(H, *mut Profile, *mut H) -> i32,
        pub create_app: unsafe extern "C" fn(H, H, *mut App) -> i32,
        pub del_profile: unsafe extern "C" fn(H, H) -> i32,
    }

    static API: OnceLock<Result<Api, String>> = OnceLock::new();

    pub fn api() -> Result<&'static Api, String> {
        API.get_or_init(load).as_ref().map_err(|e| e.clone())
    }

    fn load() -> Result<Api, String> {
        use windows_sys::Win32::System::LibraryLoader::{GetProcAddress, LoadLibraryW};
        unsafe {
            let name: Vec<u16> = "nvapi64.dll".encode_utf16().chain(std::iter::once(0)).collect();
            let lib = LoadLibraryW(name.as_ptr());
            if lib.is_null() {
                return Err("Sem driver NVIDIA".into());
            }
            let qi = GetProcAddress(lib, b"nvapi_QueryInterface\0".as_ptr()).ok_or("NVAPI indisponível")?;
            let qi: unsafe extern "C" fn(u32) -> *mut c_void = std::mem::transmute(qi);
            let f = |id: u32| -> Result<*mut c_void, String> {
                let p = qi(id);
                if p.is_null() { Err("NVAPI incompleto".to_string()) } else { Ok(p) }
            };
            let init: unsafe extern "C" fn() -> i32 = std::mem::transmute(f(0x0150_E828)?);
            if init() != 0 {
                return Err("O driver NVIDIA não respondeu".into());
            }
            Ok(Api {
                create_session: std::mem::transmute(f(0x0694_D52E)?),
                destroy_session: std::mem::transmute(f(0xDAD9_CFF8)?),
                load: std::mem::transmute(f(0x375D_BD6B)?),
                save: std::mem::transmute(f(0xFCBC_7E14)?),
                find_app: std::mem::transmute(f(0xEEE5_66B2)?),
                find_profile: std::mem::transmute(f(0x7E4A_9A0B)?),
                get_info: std::mem::transmute(f(0x61CD_6FD6)?),
                get_setting: std::mem::transmute(f(0x73BF_8338)?),
                set_setting: std::mem::transmute(f(0x577D_D202)?),
                del_setting: std::mem::transmute(f(0xE4A2_6362)?),
                create_profile: std::mem::transmute(f(0xCC17_6068)?),
                create_app: std::mem::transmute(f(0x4347_A9DE)?),
                del_profile: std::mem::transmute(f(0x1709_3206)?),
            })
        }
    }

    /// Sessão do driver (criada, carregada e destruída no fim).
    pub struct Session {
        pub api: &'static Api,
        pub h: H,
    }
    impl Session {
        pub fn open() -> Result<Session, String> {
            let api = api()?;
            let mut h: H = std::ptr::null_mut();
            unsafe {
                if (api.create_session)(&mut h) != 0 {
                    return Err("Não foi possível abrir o driver".into());
                }
                if (api.load)(h) != 0 {
                    (api.destroy_session)(h);
                    return Err("Não foi possível ler as definições do driver".into());
                }
            }
            Ok(Session { api, h })
        }
        /// Perfil que cobre um executável (o do NVIDIA App ou um nosso).
        pub fn find_exe(&self, exe: &str) -> Option<(H, Box<Profile>)> {
            let name = wide(exe);
            let mut hp: H = std::ptr::null_mut();
            let mut app: Box<App> = zeroed();
            app.version = ver(std::mem::size_of::<App>(), 4);
            let mut info: Box<Profile> = zeroed();
            info.version = ver(std::mem::size_of::<Profile>(), 1);
            unsafe {
                if (self.api.find_app)(self.h, name.as_ptr(), &mut hp, &mut *app) != 0 {
                    return None;
                }
                if (self.api.get_info)(self.h, hp, &mut *info) != 0 {
                    return None;
                }
            }
            Some((hp, info))
        }
        pub fn get(&self, hp: H, id: u32) -> Option<(u32, u32)> {
            let mut s: Box<Setting> = zeroed();
            s.version = ver(std::mem::size_of::<Setting>(), 1);
            unsafe {
                if (self.api.get_setting)(self.h, hp, id, &mut *s) != 0 {
                    return None;
                }
                Some((s.cur.u32, s.location))
            }
        }
        pub fn set(&self, hp: H, id: u32, v: u32) -> Result<(), String> {
            let mut s: Box<Setting> = zeroed();
            s.version = ver(std::mem::size_of::<Setting>(), 1);
            s.id = id;
            s.cur.u32 = v;
            let r = unsafe { (self.api.set_setting)(self.h, hp, &mut *s) };
            if r == 0 { Ok(()) } else { Err(format!("O driver recusou a definição (código {r})")) }
        }
        pub fn del(&self, hp: H, id: u32) {
            unsafe { (self.api.del_setting)(self.h, hp, id) };
        }
        pub fn save(&self) -> Result<(), String> {
            let r = unsafe { (self.api.save)(self.h) };
            if r == 0 { Ok(()) } else { Err(format!("Não foi possível guardar no driver (código {r}) — tenta como administrador")) }
        }
        pub fn create_for(&self, profile_name: &str, exe: &str) -> Result<H, String> {
            let mut p: Box<Profile> = zeroed();
            p.version = ver(std::mem::size_of::<Profile>(), 1);
            p.name = *wide(profile_name);
            p.gpu_support = 1;
            let mut hp: H = std::ptr::null_mut();
            unsafe {
                let r = (self.api.create_profile)(self.h, &mut *p, &mut hp);
                if r != 0 {
                    return Err(format!("Não foi possível criar o perfil (código {r})"));
                }
                let mut a: Box<App> = zeroed();
                a.version = ver(std::mem::size_of::<App>(), 4);
                a.app_name = *wide(exe);
                let r = (self.api.create_app)(self.h, hp, &mut *a);
                if r != 0 {
                    (self.api.del_profile)(self.h, hp);
                    return Err(format!("Não foi possível associar o jogo (código {r})"));
                }
            }
            Ok(hp)
        }
        pub fn delete_profile(&self, hp: H) {
            unsafe { (self.api.del_profile)(self.h, hp) };
        }
    }
    impl Drop for Session {
        fn drop(&mut self) {
            unsafe { (self.api.destroy_session)(self.h) };
        }
    }
}

const NV_PREFIX: &str = "CodeNext Launcher - ";
/// Definições que o Launcher sabe mudar (as mesmas que o NVIDIA App mostra por jogo).
const NV_IDS: &[u32] = &[
    0x1057_EB71, // Modo de gestão de energia
    0x1083_5002, // Limite de FPS
    0x00A8_79CF, // V-Sync
    0x007B_A09E, // Fotogramas pré-renderizados (baixa latência)
    0x00AC_8497, // Tamanho da cache de shaders
    0x00CE_2691, // Qualidade da filtragem de texturas
];

fn nv_exe_name(exe: &str) -> Result<String, String> {
    let name = Path::new(exe).file_name().map(|n| n.to_string_lossy().into_owned()).unwrap_or_default();
    if name.is_empty() || name.len() > 100 || !name.to_lowercase().ends_with(".exe") || name.chars().any(|c| c.is_control() || "\"<>|*?/\\".contains(c)) {
        return Err("Executável inválido".into());
    }
    Ok(name)
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct NvValue {
    id: u32,
    /// Valor definido neste perfil (None = a seguir o driver/aplicação).
    value: Option<u32>,
}
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct NvState {
    available: bool,
    profile: String,
    predefined: bool,
    ours: bool,
    has_backup: bool,
    values: Vec<NvValue>,
}
#[derive(Deserialize)]
struct NvChange {
    id: u32,
    value: Option<u32>,
}

fn nv_backup_file() -> Result<PathBuf, String> {
    Ok(data_dir()?.join("nvbackup.json"))
}
fn nv_backup_load() -> HashMap<String, HashMap<String, Option<u32>>> {
    nv_backup_file().ok().and_then(|f| fs::read_to_string(f).ok()).and_then(|t| serde_json::from_str(&t).ok()).unwrap_or_default()
}
fn nv_backup_save(b: &HashMap<String, HashMap<String, Option<u32>>>) -> Result<(), String> {
    let f = nv_backup_file()?;
    if let Some(d) = f.parent() {
        fs::create_dir_all(d).map_err(|e| e.to_string())?;
    }
    fs::write(f, serde_json::to_string(b).map_err(|e| e.to_string())?).map_err(|e| e.to_string())
}

#[tauri::command]
async fn nv_get(exe: String) -> Result<NvState, String> {
    let name = nv_exe_name(&exe)?;
    let s = match nv::Session::open() {
        Ok(s) => s,
        Err(_) => return Ok(NvState { available: false, profile: String::new(), predefined: false, ours: false, has_backup: false, values: vec![] }),
    };
    let has_backup = nv_backup_load().contains_key(&name.to_lowercase());
    let Some((hp, info)) = s.find_exe(&name) else {
        return Ok(NvState { available: true, profile: String::new(), predefined: false, ours: false, has_backup, values: vec![] });
    };
    let pname = nv::from_wide(&info.name);
    let values = NV_IDS.iter().map(|&id| NvValue { id, value: s.get(hp, id).filter(|&(_, loc)| loc == 0).map(|(v, _)| v) }).collect();
    Ok(NvState { available: true, ours: pname.starts_with(NV_PREFIX), profile: pname, predefined: info.is_predefined != 0, has_backup, values })
}

#[tauri::command]
async fn nv_set(exe: String, changes: Vec<NvChange>) -> Result<(), String> {
    let name = nv_exe_name(&exe)?;
    if changes.iter().any(|c| !NV_IDS.contains(&c.id)) {
        return Err("Definição não permitida".into());
    }
    let s = nv::Session::open()?;
    let hp = match s.find_exe(&name) {
        Some((hp, _)) => hp,
        None => s.create_for(&format!("{NV_PREFIX}{name}"), &name)?,
    };
    let mut backup = nv_backup_load();
    let entry = backup.entry(name.to_lowercase()).or_default();
    for c in &changes {
        // Guarda o valor original uma única vez, para poder repô-lo.
        entry.entry(c.id.to_string()).or_insert_with(|| s.get(hp, c.id).filter(|&(_, loc)| loc == 0).map(|(v, _)| v));
    }
    nv_backup_save(&backup)?;
    for c in &changes {
        match c.value {
            Some(v) => s.set(hp, c.id, v)?,
            None => s.del(hp, c.id),
        }
    }
    s.save()
}

/// Repõe os valores originais do jogo e apaga o perfil, se foi o Launcher a criá-lo.
#[tauri::command]
async fn nv_restore(exe: String) -> Result<(), String> {
    let name = nv_exe_name(&exe)?;
    let s = nv::Session::open()?;
    let mut backup = nv_backup_load();
    let key = name.to_lowercase();
    if let Some((hp, info)) = s.find_exe(&name) {
        if nv::from_wide(&info.name).starts_with(NV_PREFIX) {
            s.delete_profile(hp);
        } else if let Some(orig) = backup.get(&key) {
            for (id, v) in orig {
                let Ok(id) = id.parse::<u32>() else { continue };
                if !NV_IDS.contains(&id) {
                    continue;
                }
                match v {
                    Some(v) => s.set(hp, id, *v)?,
                    None => s.del(hp, id),
                }
            }
        }
        s.save()?;
    }
    backup.remove(&key);
    nv_backup_save(&backup)
}


// ---------------------------------------------------------------------------
// Definições dentro dos jogos (ficheiros de configuração, com cópia de segurança)
// ---------------------------------------------------------------------------

/// Pasta Documentos (pode estar no OneDrive).
fn documents_dir() -> Option<PathBuf> {
    reg_get(r"HKCU\Software\Microsoft\Windows\CurrentVersion\Explorer\User Shell Folders", "Personal")
        .map(|p| PathBuf::from(expand_env(&p)))
        .filter(|p| p.is_dir())
        .or_else(|| env_dir("USERPROFILE").map(|p| p.join("Documents")).filter(|p| p.is_dir()))
}

struct CfgGame {
    id: &'static str,
    rel: &'static str,
    /// Secção do INI (ignorado nos XML).
    section: &'static str,
    exe: &'static str,
    xml: bool,
    valid: fn(&str, &str) -> Option<String>,
}
const CFG_GAMES: &[CfgGame] = &[
    CfgGame {
        id: "rocketleague",
        rel: r"My Games\Rocket League\TAGame\Config\TASystemSettings.ini",
        section: "SystemSettings",
        exe: "rocketleague.exe",
        xml: false,
        valid: rl_value,
    },
    CfgGame {
        id: "gtav",
        rel: r"Rockstar Games\GTA V\settings.xml",
        section: "",
        exe: "gta5.exe",
        xml: true,
        valid: gta_value,
    },
];

/// Valida um valor do settings.xml do GTA V (só chaves conhecidas, com os intervalos do próprio jogo).
fn gta_value(key: &str, v: &str) -> Option<String> {
    if matches!(key, "FXAA_Enabled" | "TXAA_Enabled" | "DoF" | "Shadow_ParticleShadows" | "Reflection_MipBlur" | "UltraShadows_Enabled") {
        return match v.to_lowercase().as_str() {
            "true" => Some("true".into()),
            "false" => Some("false".into()),
            _ => None,
        };
    }
    let n: u32 = v.parse().ok()?;
    let ok = match key {
        "Tessellation" | "ReflectionQuality" | "PostFX" => n <= 3,
        "ShadowQuality" | "SSAO" | "TextureQuality" | "ParticleQuality" | "WaterQuality" | "ShaderQuality" => n <= 2,
        "Shadow_SoftShadows" => n <= 4,
        "AnisotropicFiltering" => [0, 2, 4, 8, 16].contains(&n),
        "MSAA" => [0, 2, 4, 8].contains(&n),
        "VSync" | "Windowed" => n <= 2,
        "ScreenWidth" | "ScreenHeight" => (640..=8192).contains(&n),
        "RefreshRate" => (24..=500).contains(&n),
        _ => false,
    };
    ok.then(|| n.to_string())
}

/// `<Nome value="x" />` → (nome, x). Só linhas desse formato.
fn xml_item(line: &str) -> Option<(&str, &str)> {
    let t = line.trim();
    let r = t.strip_prefix('<')?;
    let name = r.split(|c: char| c.is_whitespace() || c == '/' || c == '>').next()?;
    if name.is_empty() || name.starts_with(['/', '?', '!']) {
        return None;
    }
    let a = r.find("value=\"")? + 7;
    let b = r[a..].find('"')?;
    Some((name, &r[a..a + b]))
}
fn xml_in_scope(line: &str, inside: &mut bool) -> bool {
    let t = line.trim();
    match t {
        "<graphics>" | "<video>" => { *inside = true; false }
        "</graphics>" | "</video>" => { *inside = false; false }
        _ => *inside,
    }
}
fn xml_read(text: &str) -> HashMap<String, String> {
    let (mut out, mut inside) = (HashMap::new(), false);
    for l in text.split_inclusive('\n') {
        if xml_in_scope(l, &mut inside) {
            if let Some((k, v)) = xml_item(l) {
                out.entry(k.to_string()).or_insert_with(|| v.to_string());
            }
        }
    }
    out
}
/// Troca só o valor das linhas pedidas (secções graphics e video); o resto fica byte a byte igual.
fn xml_apply(text: &str, changes: &[(String, String)]) -> String {
    let (mut out, mut inside) = (String::with_capacity(text.len()), false);
    for l in text.split_inclusive('\n') {
        if xml_in_scope(l, &mut inside) {
            if let Some((k, _)) = xml_item(l) {
                if let Some((_, nv)) = changes.iter().find(|(ck, _)| ck == k) {
                    let a = l.find("value=\"").unwrap() + 7;
                    let b = l[a..].find('"').unwrap();
                    out.push_str(&l[..a]);
                    out.push_str(nv);
                    out.push_str(&l[a + b..]);
                    continue;
                }
            }
        }
        out.push_str(l);
    }
    out
}

/// Valida e normaliza um valor para uma chave permitida do Rocket League.
fn rl_value(key: &str, v: &str) -> Option<String> {
    const BOOLS: &[&str] = &[
        "MotionBlur", "DepthOfField", "AmbientOcclusion", "Bloom", "DynamicShadows", "LensFlares", "FogVolumes",
        "bAllowHighQualityMaterials", "UseVsync", "bAllowTemporalAA", "Fullscreen",
    ];
    if BOOLS.contains(&key) {
        return match v.to_lowercase().as_str() {
            "true" => Some("True".into()),
            "false" => Some("False".into()),
            _ => None,
        };
    }
    let n: u32 = v.parse().ok()?;
    let ok = match key {
        "DetailMode" => n <= 2,
        "MaxAnisotropy" => [1, 2, 4, 8, 16].contains(&n),
        "MaxMultiSamples" => [1, 2, 4, 8].contains(&n),
        "CustomFPS" => n <= 1000,
        "ResX" | "ResY" => (640..=8192).contains(&n),
        _ => false,
    };
    ok.then(|| n.to_string())
}

fn ini_key(line: &str) -> Option<(&str, &str)> {
    let t = line.trim_end_matches(['\r', '\n']);
    if t.starts_with(['[', ';', '#']) {
        return None;
    }
    t.split_once('=').map(|(k, v)| (k.trim(), v))
}
fn ini_header(line: &str) -> Option<&str> {
    let t = line.trim();
    t.strip_prefix('[').and_then(|r| r.strip_suffix(']'))
}

/// Valores de uma secção (primeira ocorrência de cada chave).
fn ini_read(text: &str, section: &str) -> HashMap<String, String> {
    let mut out = HashMap::new();
    let mut inside = false;
    for l in text.split_inclusive('\n') {
        if let Some(h) = ini_header(l) {
            inside = h.eq_ignore_ascii_case(section);
        } else if inside {
            if let Some((k, v)) = ini_key(l) {
                out.entry(k.to_string()).or_insert_with(|| v.trim().to_string());
            }
        }
    }
    out
}

/// Altera só as chaves pedidas dentro de UMA secção; o resto do ficheiro fica byte a byte igual.
fn ini_apply(text: &str, section: &str, changes: &[(String, String)]) -> String {
    let nl = if text.contains("\r\n") { "\r\n" } else { "\n" };
    let mut pending: Vec<(String, String)> = changes.to_vec();
    let mut out = String::with_capacity(text.len() + 64);
    let mut inside = false;
    let flush = |out: &mut String, pending: &mut Vec<(String, String)>| {
        // Chaves que não existiam: entram no fim da secção, antes de linhas em branco finais.
        if pending.is_empty() {
            return;
        }
        let trimmed = out.trim_end_matches(['\r', '\n']).len();
        let tail = out.split_off(trimmed);
        for (k, v) in pending.drain(..) {
            out.push_str(&format!("{nl}{k}={v}"));
        }
        out.push_str(&tail);
    };
    for l in text.split_inclusive('\n') {
        if let Some(h) = ini_header(l) {
            if inside {
                flush(&mut out, &mut pending);
            }
            inside = h.eq_ignore_ascii_case(section);
            out.push_str(l);
            continue;
        }
        if inside {
            if let Some((k, _)) = ini_key(l) {
                if let Some(i) = pending.iter().position(|(pk, _)| pk.eq_ignore_ascii_case(k)) {
                    let (_, v) = pending.remove(i);
                    let eol = &l[l.trim_end_matches(['\r', '\n']).len()..];
                    out.push_str(&format!("{k}={v}{eol}"));
                    continue;
                }
            }
        }
        out.push_str(l);
    }
    if inside {
        flush(&mut out, &mut pending);
    }
    out
}

fn cfg_game(id: &str) -> Result<&'static CfgGame, String> {
    CFG_GAMES.iter().find(|g| g.id == id).ok_or_else(|| "Jogo sem suporte".to_string())
}
fn cfg_path(g: &CfgGame) -> Option<PathBuf> {
    documents_dir().map(|d| d.join(g.rel)).filter(|p| p.is_file())
}
fn cfg_backup_path(g: &CfgGame) -> Result<PathBuf, String> {
    let name = Path::new(g.rel).file_name().unwrap().to_string_lossy().into_owned();
    Ok(data_dir()?.join("gamecfg").join(g.id).join(format!("{name}.bak")))
}
fn game_running(g: &CfgGame) -> bool {
    let suffix = format!("\\{}", g.exe);
    running_paths().iter().any(|p| p.ends_with(&suffix))
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct CfgState {
    found: bool,
    running: bool,
    has_backup: bool,
    path: String,
    values: HashMap<String, String>,
}

#[tauri::command]
fn cfg_get(game: String) -> Result<CfgState, String> {
    let g = cfg_game(&game)?;
    let has_backup = cfg_backup_path(g).map(|p| p.exists()).unwrap_or(false);
    let running = game_running(g);
    let Some(p) = cfg_path(g) else {
        return Ok(CfgState { found: false, running, has_backup, path: String::new(), values: HashMap::new() });
    };
    let text = fs::read_to_string(&p).map_err(|e| format!("Não foi possível ler: {e}"))?;
    let values = if g.xml { xml_read(&text) } else { ini_read(&text, g.section) };
    Ok(CfgState { found: true, running, has_backup, path: p.to_string_lossy().into_owned(), values })
}

#[tauri::command]
fn cfg_set(game: String, changes: HashMap<String, String>) -> Result<(), String> {
    let g = cfg_game(&game)?;
    if game_running(g) {
        return Err("Fecha o jogo primeiro: ele reescreve este ficheiro ao sair e perderias as alterações.".into());
    }
    let p = cfg_path(g).ok_or("Ficheiro do jogo não encontrado")?;
    let mut list = vec![];
    for (k, v) in &changes {
        list.push((k.clone(), (g.valid)(k, v).ok_or_else(|| format!("Valor inválido para {k}"))?));
    }
    let text = fs::read_to_string(&p).map_err(|e| format!("Não foi possível ler: {e}"))?;
    let bak = cfg_backup_path(g)?;
    if !bak.exists() {
        // Só guarda o original uma vez: é o ponto para onde "Repor" volta.
        fs::create_dir_all(bak.parent().unwrap()).map_err(|e| e.to_string())?;
        fs::write(&bak, &text).map_err(|e| format!("Não foi possível guardar a cópia de segurança: {e}"))?;
    }
    let new = if g.xml { xml_apply(&text, &list) } else { ini_apply(&text, g.section, &list) };
    if new != text {
        fs::write(&p, new).map_err(|e| format!("Não foi possível guardar: {e}"))?;
    }
    Ok(())
}

#[tauri::command]
fn cfg_restore(game: String) -> Result<(), String> {
    let g = cfg_game(&game)?;
    if game_running(g) {
        return Err("Fecha o jogo primeiro.".into());
    }
    let bak = cfg_backup_path(g)?;
    let p = cfg_path(g).ok_or("Ficheiro do jogo não encontrado")?;
    let text = fs::read_to_string(&bak).map_err(|_| "Não há cópia de segurança para repor".to_string())?;
    fs::write(&p, text).map_err(|e| format!("Não foi possível repor: {e}"))?;
    let _ = fs::remove_file(&bak);
    Ok(())
}


#[derive(Serialize)]
struct CdnArt {
    hero: Option<String>,
    logo: Option<String>,
    header: Option<String>,
}

/// Banner e logótipo oficiais de um jogo, da loja da Steam (para jogos de outras lojas: Epic, Rockstar…).
/// O endereço é montado só com o número do jogo; fica em cache e depois não usa rede.
#[tauri::command]
async fn steam_cdn_art(appid: String) -> Result<CdnArt, String> {
    if appid.is_empty() || appid.len() > 11 || !appid.chars().all(|c| c.is_ascii_digit()) {
        return Err("Id inválido".into());
    }
    let dir = data_dir()?.join("shots");
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let fetch = |name: &str, ext: &str, max: usize, magic: &'static [u8]| -> Option<String> {
        let file = dir.join(format!("{appid}_{name}.{ext}"));
        let ok_bytes = |b: &Vec<u8>| b.len() > 1_000 && b.len() < max && b.starts_with(magic);
        if let Some(b) = fs::read(&file).ok().filter(ok_bytes) {
            return Some(format!("data:image/{};base64,{}", if ext == "png" { "png" } else { "jpeg" }, STANDARD.encode(b)));
        }
        let url = format!("https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/{appid}/{}", match name { "hero" => "library_hero.jpg", "header" => "header.jpg", _ => "logo.png" });
        let done = Command::new("curl.exe")
            .args(["-fsS", "--max-time", "15", "-o"])
            .arg(&file)
            .arg(&url)
            .creation_flags(CREATE_NO_WINDOW)
            .status()
            .is_ok_and(|s| s.success());
        let b = if done { fs::read(&file).ok() } else { None };
        match b.filter(ok_bytes) {
            Some(b) => Some(format!("data:image/{};base64,{}", if ext == "png" { "png" } else { "jpeg" }, STANDARD.encode(b))),
            None => {
                let _ = fs::remove_file(&file);
                None
            }
        }
    };
    Ok(CdnArt { hero: fetch("hero", "jpg", 1_200_000, &[0xFF, 0xD8]), logo: fetch("logo", "png", 400_000, &[0x89, b'P']), header: fetch("header", "jpg", 400_000, &[0xFF, 0xD8]) })
}


// ---------------------------------------------------------------------------
// Trailers e jogos da Steam para QUALQUER jogo (sem ffmpeg): junta os pedaços do streaming DASH
// ---------------------------------------------------------------------------

fn attr<'a>(tag: &'a str, key: &str) -> Option<&'a str> {
    let pat = format!(" {key}=\"");
    let a = tag.find(&pat)? + pat.len();
    let b = tag[a..].find('"')?;
    Some(&tag[a..a + b])
}

struct DashPlan {
    init: String,
    media: String,
    start: u32,
}

/// Do manifesto DASH, escolhe a versão de vídeo mais próxima de 480p e devolve os caminhos relativos.
fn dash_plan(mpd: &str) -> Option<DashPlan> {
    let v0 = mpd.find("contentType=\"video\"")?;
    let v1 = mpd[v0..].find("</AdaptationSet>").map(|i| v0 + i).unwrap_or(mpd.len());
    let video = &mpd[v0..v1];
    let mut best: Option<(i64, usize)> = None;
    let mut pos = 0;
    while let Some(i) = video[pos..].find("<Representation ") {
        let at = pos + i;
        let end = video[at..].find('>').map(|e| at + e)?;
        let h: i64 = attr(&video[at..end], "height").and_then(|x| x.parse().ok()).unwrap_or(0);
        let score = (h - 480).abs();
        if h > 0 && best.is_none_or(|(s, _)| score < s) {
            best = Some((score, at));
        }
        pos = end;
    }
    let at = best?.1;
    let rep_end = video[at..].find("</Representation>").map(|e| at + e).unwrap_or(video.len());
    let rep = &video[at..rep_end];
    let id = attr(&rep[..rep.find('>')?], "id")?;
    let st0 = rep.find("<SegmentTemplate ")?;
    let st = &rep[st0..st0 + rep[st0..].find('>')?];
    let init = attr(st, "initialization")?.replace("$RepresentationID$", id);
    let media = attr(st, "media")?.replace("$RepresentationID$", id);
    let start: u32 = attr(st, "startNumber").and_then(|x| x.parse().ok()).unwrap_or(1);
    Some(DashPlan { init, media, start })
}

fn dash_media_url(base: &str, plan: &DashPlan, n: u32) -> String {
    let name = plan.media.replace("$Number%05d$", &format!("{n:05}")).replace("$Number$", &n.to_string());
    format!("{base}/{name}")
}

fn http_bytes(url: &str, max: usize) -> Option<Vec<u8>> {
    let o = Command::new("curl.exe")
        .args(["-fsS", "--max-time", "20", "--max-filesize", &max.to_string(), url])
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .ok()?;
    (o.status.success() && !o.stdout.is_empty()).then_some(o.stdout)
}

/// Início + 5 pedaços (≈ 15 s, sem som) de um trailer: um MP4 fragmentado que o WebView reproduz.
fn build_trailer(dash_url: &str) -> Option<Vec<u8>> {
    if !(dash_url.starts_with("https://") && dash_url.split('/').nth(2).is_some_and(|h| h.ends_with(".steamstatic.com"))) {
        return None;
    }
    let base = dash_url.rsplit_once('/')?.0.to_string();
    let mpd = String::from_utf8(http_bytes(dash_url, 400_000)?).ok()?;
    let plan = dash_plan(&mpd)?;
    let mut out = http_bytes(&format!("{base}/{}", plan.init), 400_000)?;
    // Começa no 2.º pedaço para saltar o logótipo de abertura.
    for n in (plan.start + 1)..(plan.start + 6) {
        match http_bytes(&dash_media_url(&base, &plan, n), 2_500_000) {
            Some(b) => out.extend(b),
            None => break,
        }
        if out.len() > 7_000_000 {
            break;
        }
    }
    (is_mp4(&out) && out.len() > 100_000).then_some(out)
}

#[tauri::command]
async fn steam_trailer(appid: String) -> Result<Option<String>, String> {
    if appid.is_empty() || appid.len() > 11 || !appid.chars().all(|c| c.is_ascii_digit()) {
        return Err("Id inválido".into());
    }
    let dir = data_dir()?.join("trailers");
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let (file, none) = (dir.join(format!("{appid}.mp4")), dir.join(format!("{appid}.none")));
    if let Some(b) = fs::read(&file).ok().filter(|b| is_mp4(b)) {
        return Ok(Some(format!("data:video/mp4;base64,{}", STANDARD.encode(b))));
    }
    // Sem trailer: não voltar a perguntar durante uma semana.
    if fs::metadata(&none).and_then(|m| m.modified()).ok().and_then(|t| t.elapsed().ok()).is_some_and(|e| e < Duration::from_secs(7 * 86_400)) {
        return Ok(None);
    }
    let data = steam_store_with(&appid, "movies").ok_or("Sem ligação à loja")?;
    let mut movies: Vec<serde_json::Value> = data["movies"].as_array().cloned().unwrap_or_default();
    movies.sort_by_key(|m| !m["highlight"].as_bool().unwrap_or(false));
    for m in movies.iter().take(3) {
        if let Some(bytes) = m["dash_h264"].as_str().and_then(build_trailer) {
            let _ = fs::write(&file, &bytes);
            return Ok(Some(format!("data:video/mp4;base64,{}", STANDARD.encode(bytes))));
        }
    }
    let _ = fs::write(&none, b"");
    Ok(None)
}

fn name_key(s: &str) -> String {
    s.chars().filter(|c| c.is_alphanumeric()).flat_map(|c| c.to_lowercase()).collect()
}

/// Número do jogo na Steam a partir do nome (só se o nome coincidir por inteiro), com cache.
#[tauri::command]
async fn steam_find(name: String) -> Result<Option<String>, String> {
    let key = name_key(&name);
    if key.len() < 3 || name.len() > 100 {
        return Ok(None);
    }
    let file = data_dir()?.join("steammap.json");
    let mut map: HashMap<String, String> = fs::read_to_string(&file).ok().and_then(|t| serde_json::from_str(&t).ok()).unwrap_or_default();
    if let Some(v) = map.get(&key) {
        return Ok((!v.is_empty()).then(|| v.clone()));
    }
    let q: String = name.chars().filter(|c| c.is_alphanumeric() || *c == ' ').collect();
    let url = format!("https://store.steampowered.com/api/storesearch/?term={}&cc=pt&l={}", q.trim().replace(' ', "%20"), steam_lang());
    let o = Command::new("curl.exe")
        .args(["-sS", "--max-time", "10", &url])
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .map_err(|e| e.to_string())?;
    let v: serde_json::Value = serde_json::from_slice(&o.stdout).map_err(|_| "Sem ligação à loja".to_string())?;
    let found = v["items"].as_array().and_then(|a| {
        a.iter().find(|it| it["type"].as_str() == Some("app") && it["name"].as_str().is_some_and(|n| name_key(n) == key)).and_then(|it| it["id"].as_u64())
    });
    map.insert(key, found.map(|i| i.to_string()).unwrap_or_default());
    let _ = fs::write(&file, serde_json::to_string(&map).unwrap_or_default());
    Ok(found.map(|i| i.to_string()))
}


// ---------------------------------------------------------------------------
// Atualização da própria app (mesmo protocolo do servidor CodeNext: /updates/<app>/<canal>/latest)
// ---------------------------------------------------------------------------

const APP_VERSION: &str = env!("CARGO_PKG_VERSION");
const UPDATE_ORIGIN: &str = "https://codenest-server-production.up.railway.app";
const UPDATE_PATH: &str = "/updates/codenext-launcher/desktop";

/// Servidor de atualizações. Só os testes podem apontar para 127.0.0.1 (variável CODENEXT_UPDATE_BASE).
fn update_origin() -> String {
    match std::env::var("CODENEXT_UPDATE_BASE") {
        Ok(v) if v.starts_with("http://127.0.0.1:") => v.trim_end_matches('/').to_string(),
        _ => UPDATE_ORIGIN.to_string(),
    }
}

const BETA_ORIGIN: &str = "https://codenest-server-beta-production.up.railway.app";

/// Servidor beta (mesma API do de produção, só com as pré-versões). Só os testes podem apontar para 127.0.0.1.
fn beta_origin() -> String {
    match std::env::var("CODENEXT_BETA_BASE") {
        Ok(v) if v.starts_with("http://127.0.0.1:") => v.trim_end_matches('/').to_string(),
        _ => BETA_ORIGIN.to_string(),
    }
}

/// O endereço de descarga tem de ser do servidor de produção ou do beta (nunca de outro sítio).
fn trusted_origin(url: &str) -> bool {
    url.starts_with(&format!("{}/", update_origin())) || url.starts_with(&format!("{}/", beta_origin()))
}

/// Os números de uma versão ("1.2.1-community.3" -> [1, 2, 1]).
fn version_core(v: &str) -> Vec<u64> {
    let s = v.trim_start_matches(['v', 'V']).split(['+', '-']).next().unwrap_or("");
    s.split('.').map_while(|p| p.parse::<u64>().ok()).collect()
}

fn core_cmp(a: &str, b: &str) -> std::cmp::Ordering {
    let (x, y) = (version_core(a), version_core(b));
    for i in 0..x.len().max(y.len()) {
        let (p, q) = (x.get(i).copied().unwrap_or(0), y.get(i).copied().unwrap_or(0));
        if p != q {
            return p.cmp(&q);
        }
    }
    std::cmp::Ordering::Equal
}

/// 1.10.0 > 1.9.3 ; 1.0.2 > 1.0.2-beta.3 > 1.0.2-beta.2 (uma versão estável ganha à beta da mesma versão).
fn version_newer(a: &str, b: &str) -> bool {
    fn split(s: &str) -> (Vec<u64>, Option<Vec<String>>) {
        let s = s.trim_start_matches(['v', 'V']).split('+').next().unwrap_or("");
        let (core, pre) = match s.split_once('-') {
            Some((c, p)) => (c, Some(p.split('.').map(str::to_string).collect())),
            None => (s, None),
        };
        (core.split('.').map_while(|p| p.parse::<u64>().ok()).collect(), pre)
    }
    let ((x, xp), (y, yp)) = (split(a), split(b));
    for i in 0..x.len().max(y.len()) {
        let (p, q) = (x.get(i).copied().unwrap_or(0), y.get(i).copied().unwrap_or(0));
        if p != q {
            return p > q;
        }
    }
    match (xp, yp) {
        (None, Some(_)) => true,
        (Some(_), None) | (None, None) => false,
        (Some(xp), Some(yp)) => {
            for i in 0..xp.len().max(yp.len()) {
                let (Some(p), Some(q)) = (xp.get(i), yp.get(i)) else { return xp.len() > yp.len() };
                if p == q {
                    continue;
                }
                return match (p.parse::<u64>(), q.parse::<u64>()) {
                    (Ok(p), Ok(q)) => p > q,
                    (Ok(_), Err(_)) => false,
                    (Err(_), Ok(_)) => true,
                    _ => p > q,
                };
            }
            false
        }
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct SelfUpdate {
    current: String,
    version: String,
    /// "stable", "beta" ou "community": a interface avisa quando não é a estável.
    channel: String,
    notes: String,
    download_url: String,
    sha256: String,
    size: u64,
}

#[tauri::command]
fn app_version() -> String {
    APP_VERSION.to_string()
}

// ---------------------------------------------------------------------------
// Ligação ao servidor CodeNext: estado visível nas Definições + registo anónimo do dispositivo
// ---------------------------------------------------------------------------

const SERVER_APP: &str = "codenext-launcher";

fn is_uuid_v4(s: &str) -> bool {
    let b = s.as_bytes();
    b.len() == 36
        && [8, 13, 18, 23].iter().all(|&i| b[i] == b'-')
        && b[14] == b'4'
        && matches!(b[19], b'8' | b'9' | b'a' | b'b')
        && b.iter().enumerate().all(|(i, c)| [8, 13, 18, 23].contains(&i) || c.is_ascii_hexdigit() && !c.is_ascii_uppercase())
}

/// Identificador ANÓNIMO deste dispositivo (UUID aleatório em %LOCALAPPDATA%\CodeNext\install-id, partilhado com
/// o instalador CodeNext). Não deriva de nada do PC. O servidor guarda só um HMAC dele.
fn install_id() -> Option<String> {
    let dir = env_dir("LOCALAPPDATA")?.join("CodeNext");
    let file = dir.join("install-id");
    if let Ok(t) = fs::read_to_string(&file) {
        let t = t.trim().to_lowercase();
        if is_uuid_v4(&t) {
            return Some(t);
        }
    }
    let o = Command::new("powershell")
        .args(["-NoProfile", "-NonInteractive", "-Command", "[guid]::NewGuid().ToString()"])
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .ok()?;
    let id = String::from_utf8_lossy(&o.stdout).trim().to_lowercase();
    if !is_uuid_v4(&id) {
        return None;
    }
    let _ = fs::create_dir_all(&dir);
    let _ = fs::write(&file, &id);
    Some(id)
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct ServerLink {
    online: bool,
    origin: String,
    channel: String,
    /// Versão do Launcher mais recente publicada no servidor (vazio se ainda não há).
    published: String,
    rtt_ms: u64,
    /// O servidor aceitou o registo anónimo deste dispositivo (204).
    registered: bool,
    /// Começo do identificador anónimo (o resto não se mostra).
    id_short: String,
    error: String,
}

/// Testa a ligação ao servidor CodeNext (e, se `ping`, regista este dispositivo de forma anónima).
#[tauri::command]
async fn server_link(ping: bool) -> ServerLink {
    let origin = update_origin();
    let mut out = ServerLink {
        online: false,
        origin: origin.clone(),
        channel: format!("{SERVER_APP}/desktop"),
        published: String::new(),
        rtt_ms: 0,
        registered: false,
        id_short: String::new(),
        error: String::new(),
    };
    let t0 = Instant::now();
    let r = Command::new("curl.exe")
        .args(["-sS", "--max-time", "12", "-w", "\n%{http_code}", &format!("{origin}{UPDATE_PATH}/latest")])
        .creation_flags(CREATE_NO_WINDOW)
        .output();
    out.rtt_ms = t0.elapsed().as_millis() as u64;
    let Ok(o) = r else {
        out.error = "Sem ligação à internet".into();
        return out;
    };
    let text = String::from_utf8_lossy(&o.stdout).into_owned();
    let (body, code) = text.rsplit_once('\n').unwrap_or((&text, "0"));
    match code.trim() {
        "200" => {
            out.online = true;
            out.published = serde_json::from_str::<serde_json::Value>(body)
                .ok()
                .and_then(|v| v["version"].as_str().map(str::to_string))
                .unwrap_or_default();
        }
        "404" => {
            // O servidor responde, mas o Launcher ainda não tem release publicada.
            out.online = true;
            out.error = "O servidor responde, mas ainda não há versão do Launcher publicada".into();
        }
        "0" => out.error = "Sem ligação ao servidor da CodeNext".into(),
        c => out.error = format!("O servidor respondeu {c}"),
    }
    if let Some(id) = install_id() {
        out.id_short = id.chars().take(8).collect();
        if ping && out.online {
            let payload = serde_json::json!({ "app": SERVER_APP, "channel": "desktop", "id": id, "version": APP_VERSION }).to_string();
            let code = Command::new("curl.exe")
                .args(["-sS", "--max-time", "8", "-o", "NUL", "-w", "%{http_code}", "-X", "POST", "-H", "Content-Type: application/json", "-d", &payload, &format!("{origin}/installs/ping")])
                .creation_flags(CREATE_NO_WINDOW)
                .output()
                .map(|o| String::from_utf8_lossy(&o.stdout).trim().to_string())
                .unwrap_or_default();
            out.registered = code == "204";
        }
    }
    out
}

/// O Launcher no feed de um servidor: Ok(None) se ainda não há release (404), Err se o servidor falhou.
fn feed_origin_latest(origin: &str, feed: &str) -> Result<Option<serde_json::Value>, String> {
    let o = Command::new("curl.exe")
        .args(["-sS", "--max-time", "12", "-w", "\n%{http_code}", &format!("{origin}/updates/{SERVER_APP}/{feed}/latest")])
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .map_err(|e| format!("Sem ligação: {e}"))?;
    let text = String::from_utf8_lossy(&o.stdout).into_owned();
    let (body, code) = text.rsplit_once('\n').unwrap_or((&text, "0"));
    match code.trim() {
        "404" => Ok(None),
        "200" => serde_json::from_str(body).map(Some).map_err(|_| "Resposta inválida do servidor".to_string()),
        c => Err(format!("O servidor de atualizações respondeu {c}")),
    }
}

/// Há uma versão mais nova? (None = está atualizada, ou o servidor ainda não tem o Launcher)
#[tauri::command]
async fn update_check(beta: Option<bool>, community: Option<bool>) -> Result<Option<SelfUpdate>, String> {
    let (beta_on, community_on) = (beta.unwrap_or(false), community.unwrap_or(false));
    let stable = feed_origin_latest(&update_origin(), "desktop")?;
    // Os feeds beta e comunidade não terem nada (ou estarem em baixo) nunca estragam a procura normal.
    let beta_feed = if beta_on { feed_origin_latest(&beta_origin(), "desktop").ok().flatten() } else { None };
    let community_feed = if community_on { feed_origin_latest(&update_origin(), "community").ok().flatten() } else { None };
    let Some((v, channel)) = choose_self_update(APP_VERSION, stable, beta_feed, community_feed, beta_on, community_on) else { return Ok(None) };
    let origin = if channel == Channel::Beta { beta_origin() } else { update_origin() };
    let version = v["version"].as_str().unwrap_or_default().trim_start_matches(['v', 'V']).to_string();
    // O download público do canal é o instalador CodeNext; a app instalada atualiza-se pelo Setup em silêncio ou, se for portátil,
    // com o .exe da mesma release (/files/<nome>), conferido pelo SHA-256 do ficheiro .sha256 publicado ao lado dele.
    if version.len() > 40 || !version.chars().all(|c| c.is_ascii_alphanumeric() || c == '.' || c == '-') {
        return Err("Versão inválida no servidor".into());
    }
    let file = format!("CodeNext-Launcher-{version}.exe");
    let url = format!("{origin}/updates/{SERVER_APP}/{}/files/{file}", channel.feed());
    let sha256 = http_bytes(&format!("{url}.sha256"), 4096)
        .and_then(|b| String::from_utf8(b).ok())
        .and_then(|t| t.split_whitespace().next().map(|h| h.to_lowercase()))
        .filter(|h| h.len() == 64 && h.chars().all(|c| c.is_ascii_hexdigit()))
        .ok_or("A release não tem o SHA-256 do ficheiro: a atualização não foi aplicada")?;
    Ok(Some(SelfUpdate {
        current: APP_VERSION.to_string(),
        version,
        channel: channel.name().to_string(),
        notes: v["notes"].as_str().unwrap_or_default().chars().take(2000).collect(),
        download_url: url,
        sha256,
        size: 0,
    }))
}

fn file_sha256(p: &Path) -> Option<String> {
    let o = Command::new("certutil").args(["-hashfile"]).arg(p).arg("SHA256").creation_flags(CREATE_NO_WINDOW).output().ok()?;
    String::from_utf8_lossy(&o.stdout)
        .lines()
        .map(|l| l.replace(' ', "").to_lowercase())
        .find(|l| l.len() == 64 && l.chars().all(|c| c.is_ascii_hexdigit()))
}

/// Instalada com o instalador CodeNext/NSIS? (o desinstalador fica ao lado do .exe; o zip portátil não o tem)
fn installed_with_nsis(exe: &Path) -> bool {
    exe.parent().is_some_and(|d| d.join("uninstall.exe").is_file())
}

/// Endereço do instalador NSIS da mesma versão ("…/desktop/files/CodeNext-Launcher-1.2.4.exe" ->
/// "…/desktop/files/CodeNext-Launcher-Setup-1.2.4.exe"). Só estável e beta o têm: as builds da comunidade são só o .exe.
fn setup_url_for(exe_url: &str) -> Option<String> {
    let (base, file) = exe_url.rsplit_once("/CodeNext-Launcher-")?;
    if !base.ends_with("/desktop/files") || !file.ends_with(".exe") || file.starts_with("Setup-") {
        return None;
    }
    Some(format!("{base}/CodeNext-Launcher-Setup-{file}"))
}

/// Atualização pelo instalador CodeNext, em silêncio (como as outras apps CodeNext): descarrega o Setup da mesma
/// versão, confere o SHA-256 publicado ao lado dele e corre-o com `/S /UPDATE`; o instalador troca os ficheiros,
/// atualiza a entrada em "Aplicações" e volta a abrir a app. `None` = não se aplica (portátil, comunidade, ou a
/// release não tem o Setup): quem chama usa a troca do .exe.
fn update_via_setup(app: &tauri::AppHandle, exe_url: &str) -> Option<Result<(), String>> {
    let exe = std::env::current_exe().ok()?;
    if !installed_with_nsis(&exe) {
        return None;
    }
    let setup_url = setup_url_for(exe_url)?;
    if !trusted_origin(&setup_url) {
        return None;
    }
    let want = http_bytes(&format!("{setup_url}.sha256"), 4096)
        .and_then(|b| String::from_utf8(b).ok())
        .and_then(|t| t.split_whitespace().next().map(|h| h.to_lowercase()))
        .filter(|h| h.len() == 64 && h.chars().all(|c| c.is_ascii_hexdigit()))?;
    Some((|| {
        let dir = data_dir()?.join("updates");
        fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
        let setup = dir.join("launcher-setup.exe");
        let _ = fs::remove_file(&setup);
        let ok = Command::new("curl.exe")
            .args(["-fsSL", "--max-time", "600", "--max-filesize", "120000000", "-o"])
            .arg(&setup)
            .arg(&setup_url)
            .creation_flags(CREATE_NO_WINDOW)
            .status()
            .is_ok_and(|s| s.success());
        let valid = ok && fs::read(&setup).is_ok_and(|b| b.len() > 1_000_000 && b.starts_with(b"MZ"));
        if !valid || file_sha256(&setup).as_deref() != Some(want.as_str()) {
            let _ = fs::remove_file(&setup);
            return Err("Não foi possível descarregar e verificar a atualização: não foi aplicada".into());
        }
        Command::new(&setup)
            .args(["/S", "/UPDATE"])
            .creation_flags(CREATE_NO_WINDOW)
            .spawn()
            .map_err(|e| format!("Não foi possível iniciar o instalador: {e}"))?;
        // Primeiro arranca o instalador, depois sai-se: o instalador espera que a app feche e volta a abri-la.
        std::thread::sleep(std::time::Duration::from_millis(800));
        app.exit(0);
        Ok(())
    })())
}

/// Descarrega a versão nova, confere-a e reinicia: pelo instalador CodeNext em silêncio quando a app foi instalada com
/// ele; senão (zip portátil, build da comunidade) troca o .exe. Os dados (biblioteca, IA, modelos) não são tocados.
#[tauri::command]
async fn update_apply(app: tauri::AppHandle, url: String, sha256: String) -> Result<(), String> {
    if !trusted_origin(&url) {
        return Err("Endereço de descarga não confiável".into());
    }
    if let Some(r) = update_via_setup(&app, &url) {
        return r;
    }
    let dir = data_dir()?.join("updates");
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let new = dir.join("launcher-new.exe");
    let _ = fs::remove_file(&new);
    let ok = Command::new("curl.exe")
        .args(["-fsSL", "--max-time", "600", "--max-filesize", "120000000", "-o"])
        .arg(&new)
        .arg(&url)
        .creation_flags(CREATE_NO_WINDOW)
        .status()
        .is_ok_and(|s| s.success());
    if !ok {
        let _ = fs::remove_file(&new);
        return Err("Não foi possível descarregar a atualização".into());
    }
    let bytes = fs::read(&new).map_err(|e| e.to_string())?;
    if bytes.len() < 1_000_000 || !bytes.starts_with(b"MZ") {
        let _ = fs::remove_file(&new);
        return Err("O ficheiro descarregado não é uma app válida".into());
    }
    drop(bytes);
    if !sha256.is_empty() && file_sha256(&new).as_deref() != Some(sha256.as_str()) {
        let _ = fs::remove_file(&new);
        return Err("A verificação de integridade falhou: a atualização não foi aplicada".into());
    }
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    let old = PathBuf::from(format!("{}.old", exe.display()));
    let _ = fs::remove_file(&old);
    // Um .exe em execução pode ser renomeado, mas não substituído.
    fs::rename(&exe, &old).map_err(|e| format!("Sem permissão para atualizar nesta pasta ({e}). Move a app para uma pasta tua."))?;
    if let Err(e) = fs::copy(&new, &exe) {
        let _ = fs::rename(&old, &exe);
        return Err(format!("Não foi possível instalar a atualização: {e}"));
    }
    let _ = fs::remove_file(&new);
    let _ = Command::new("cmd")
        .arg("/C")
        .raw_arg(format!("ping -n 3 127.0.0.1 >nul & start \"\" \"{}\"", exe.display()))
        .creation_flags(CREATE_NO_WINDOW)
        .spawn();
    app.exit(0);
    Ok(())
}

/// Apaga o .exe antigo que ficou da última atualização.
fn cleanup_old_exe() {
    if let Ok(exe) = std::env::current_exe() {
        let _ = fs::remove_file(PathBuf::from(format!("{}.old", exe.display())));
    }
}


/// Capturas de ecrã oficiais de uma app CodeNext (do site thecodenext.com), em cache em `appshots\`.
/// Só se envia o nome da app; os ficheiros só podem vir do site da CodeNext.
#[tauri::command]
async fn official_shots(slug: String) -> Result<Vec<String>, String> {
    if slug.is_empty() || slug.len() > 40 || !slug.chars().all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == '-') {
        return Err("Nome inválido".into());
    }
    let dir = data_dir()?.join("appshots");
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let to_url = |b: &[u8]| -> Option<String> {
        let mime = if b.starts_with(&[0x89, b'P']) { "png" } else if b.starts_with(&[0xFF, 0xD8]) { "jpeg" } else if b.len() > 12 && &b[8..12] == b"WEBP" { "webp" } else { return None };
        Some(format!("data:image/{mime};base64,{}", STANDARD.encode(b)))
    };
    let cached: Vec<String> = (0..6).filter_map(|i| fs::read(dir.join(format!("{slug}_{i}.img"))).ok().and_then(|b| to_url(&b))).collect();
    if !cached.is_empty() {
        return Ok(cached);
    }
    let none = dir.join(format!("{slug}.none"));
    if fs::metadata(&none).and_then(|m| m.modified()).ok().and_then(|t| t.elapsed().ok()).is_some_and(|e| e < Duration::from_secs(86_400)) {
        return Ok(vec![]);
    }
    // O catálogo diz quais são; senão, os nomes que o site usa.
    let mut urls: Vec<String> = vec![];
    if let Some(b) = http_bytes("https://codenest-server-production.up.railway.app/catalog/apps", 3_000_000) {
        if let Ok(v) = serde_json::from_slice::<serde_json::Value>(&b) {
            if let Some(app) = v.as_array().and_then(|a| a.iter().find(|x| x["slug"].as_str() == Some(slug.as_str()))) {
                for u in app["screenshot_urls"].as_array().into_iter().flatten().filter_map(|u| u.as_str()) {
                    let full = if u.starts_with('/') { format!("https://www.thecodenext.com{u}") } else { u.to_string() };
                    if official_host_ok(&full) {
                        urls.push(full);
                    }
                }
            }
        }
    }
    {
        // Alternativa: os nomes que o próprio site usa (o servidor do catálogo pode não ter os ficheiros).
        for n in 1..=5 {
            for ext in ["webp", "png"] {
                urls.push(format!("https://www.thecodenext.com/apps/{slug}/screenshot-{n}.{ext}"));
                urls.push(format!("https://www.thecodenext.com/apps/{slug}/screenshot-{n}-v4.{ext}"));
            }
        }
    }
    let mut got: Vec<Vec<u8>> = vec![];
    let mut seen = HashSet::new();
    for u in urls {
        if got.len() >= 5 {
            break;
        }
        if !seen.insert(u.clone()) {
            continue;
        }
        if let Some(b) = http_bytes(&u, 1_500_000).filter(|b| to_url(b).is_some()) {
            got.push(b);
        }
    }
    if got.is_empty() {
        let _ = fs::write(&none, b"");
        return Ok(vec![]);
    }
    let mut out = vec![];
    for (i, b) in got.iter().enumerate() {
        let _ = fs::write(dir.join(format!("{slug}_{i}.img")), b);
        out.extend(to_url(b));
    }
    Ok(out)
}


// ---------------------------------------------------------------------------
// Bandeja do sistema: ícone com atalhos, e fechar a janela = esconder (o tempo de uso continua a contar)
// ---------------------------------------------------------------------------

static CLOSE_TO_TRAY: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(true);

#[derive(Deserialize)]
struct TrayItem {
    id: String,
    name: String,
}
#[derive(Deserialize)]
struct TrayLabels {
    open: String,
    quit: String,
    favorites: String,
    recent: String,
    empty: String,
}

fn show_main(app: &tauri::AppHandle) {
    use tauri::Manager;
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.show();
        let _ = w.unminimize();
        let _ = w.set_focus();
    }
}

fn build_tray_menu(app: &tauri::AppHandle, items: &[TrayItem], recent: bool, l: &TrayLabels) -> tauri::Result<tauri::menu::Menu<tauri::Wry>> {
    use tauri::menu::{MenuBuilder, MenuItemBuilder, PredefinedMenuItem};
    let mut b = MenuBuilder::new(app).item(&MenuItemBuilder::with_id("open", &l.open).build(app)?).separator();
    let head = if recent { &l.recent } else { &l.favorites };
    b = b.item(&MenuItemBuilder::with_id("head", head).enabled(false).build(app)?);
    if items.is_empty() {
        b = b.item(&MenuItemBuilder::with_id("none", &l.empty).enabled(false).build(app)?);
    }
    for it in items.iter().take(10) {
        let name: String = it.name.chars().take(40).collect();
        b = b.item(&MenuItemBuilder::with_id(format!("fav:{}", it.id), name).build(app)?);
    }
    let sep = PredefinedMenuItem::separator(app)?;
    b.item(&sep).item(&MenuItemBuilder::with_id("quit", &l.quit).build(app)?).build()
}

/// A interface diz que apps mostrar no menu da bandeja e se fechar a janela a esconde.
#[tauri::command]
fn set_tray(app: tauri::AppHandle, items: Vec<TrayItem>, recent: bool, labels: TrayLabels, close_to_tray: bool) -> Result<(), String> {
    use tauri::Manager;
    CLOSE_TO_TRAY.store(close_to_tray, std::sync::atomic::Ordering::Relaxed);
    if let Some(tray) = app.tray_by_id("main") {
        let menu = build_tray_menu(&app, &items, recent, &labels).map_err(|e| e.to_string())?;
        tray.set_menu(Some(menu)).map_err(|e| e.to_string())?;
    }
    Ok(())
}

fn setup_tray(app: &tauri::App) -> tauri::Result<()> {
    use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
    use tauri::Emitter;
    let handle = app.handle().clone();
    let labels = TrayLabels { open: "Open CodeNext Launcher".into(), quit: "Quit".into(), favorites: "Favorites".into(), recent: "Recent".into(), empty: "No apps yet".into() };
    let menu = build_tray_menu(&handle, &[], false, &labels)?;
    let mut b = TrayIconBuilder::with_id("main").tooltip("CodeNext Launcher").menu(&menu).show_menu_on_left_click(false);
    if let Some(icon) = app.default_window_icon() {
        b = b.icon(icon.clone());
    }
    b.on_menu_event(|app, ev| match ev.id().as_ref() {
        "open" => show_main(app),
        "quit" => app.exit(0),
        id if id.starts_with("fav:") => {
            let _ = app.emit("tray-launch", id[4..].to_string());
        }
        _ => {}
    })
    .on_tray_icon_event(|tray, ev| {
        if let TrayIconEvent::Click { button: MouseButton::Left, button_state: MouseButtonState::Up, .. } = ev {
            show_main(tray.app_handle());
        }
    })
    .build(app)?;
    Ok(())
}


// ---------------------------------------------------------------------------
// Pronta a jogar: fecha (com cuidado) as apps pesadas que o utilizador escolheu antes de abrir um jogo
// ---------------------------------------------------------------------------

/// Processos que nunca se mostram nem se fecham: o Windows, as lojas/launchers de jogos, o driver e este programa.
const READY_PROTECTED: &[&str] = &[
    "explorer", "dwm", "csrss", "winlogon", "services", "svchost", "lsass", "system", "idle", "smss", "wininit", "fontdrvhost",
    "sihost", "taskhostw", "ctfmon", "searchhost", "searchapp", "startmenuexperiencehost", "shellexperiencehost", "textinputhost",
    "runtimebroker", "applicationframehost", "audiodg", "conhost", "powershell", "pwsh", "cmd", "windowsterminal",
    "codenext-launcher", "msedgewebview2", "nvcontainer", "nvidia app", "nvcplui", "gamebar", "gamebarpresencewriter",
    "securityhealthsystray", "msmpeng", "steam", "steamwebhelper", "steamservice", "epicgameslauncher", "epicwebhelper",
    "rockstargameslauncher", "launcher", "socialclubhelper", "playgtav", "rocketleague", "xboxpcapp", "gamingservices",
];

const READY_PS: &str = r#"param([string]$mode, [string]$names, [string]$force, [string]$prot)
[Console]::OutputEncoding = [Text.Encoding]::UTF8
$ErrorActionPreference = 'SilentlyContinue'
$p = @($prot -split ',')
$sid = (Get-Process -Id $PID).SessionId
if ($mode -eq 'list') {
  $g = Get-Process | Where-Object { $_.SessionId -eq $sid -and $_.Path -and ($p -notcontains $_.ProcessName.ToLower()) } | Group-Object ProcessName
  $out = @(foreach ($x in $g) {
    $mb = [math]::Round((($x.Group | Measure-Object WorkingSet64 -Sum).Sum) / 1MB)
    $w = $x.Group | Where-Object { $_.MainWindowTitle } | Select-Object -First 1
    [pscustomobject]@{ name = $x.Name; title = [string]$w.MainWindowTitle; mb = $mb; path = [string]($x.Group | Select-Object -First 1).Path; windowed = [bool]$w }
  })
  @($out | Where-Object { $_.mb -ge 120 -or $_.windowed } | Sort-Object mb -Descending | Select-Object -First 40) | ConvertTo-Json -Compress
} else {
  $res = @(foreach ($n in ($names -split ',')) {
    if (-not $n -or $p -contains $n.ToLower()) { continue }
    $procs = @(Get-Process -Name $n | Where-Object { $_.SessionId -eq $sid })
    if (-not $procs.Count) { continue }
    $path = [string]($procs | Select-Object -First 1).Path
    foreach ($x in $procs) { if ($x.MainWindowHandle -ne 0) { [void]$x.CloseMainWindow() } }
    for ($i = 0; $i -lt 40; $i++) { if (-not @(Get-Process -Name $n | Where-Object { $_.SessionId -eq $sid }).Count) { break }; Start-Sleep -Milliseconds 100 }
    $alive = @(Get-Process -Name $n | Where-Object { $_.SessionId -eq $sid })
    if ($alive.Count -and $force -eq '1') { $alive | Stop-Process -Force; Start-Sleep -Milliseconds 300; $alive = @(Get-Process -Name $n | Where-Object { $_.SessionId -eq $sid }) }
    [pscustomobject]@{ name = $n; path = $path; closed = ($alive.Count -eq 0) }
  })
  $res | ConvertTo-Json -Compress
}
"#;

fn ready_run(mode: &str, names: &str, force: bool) -> Result<serde_json::Value, String> {
    let dir = data_dir()?;
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let script = dir.join("_ready.ps1");
    fs::write(&script, READY_PS).map_err(|e| e.to_string())?;
    let o = Command::new("powershell.exe")
        .args(["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-File"])
        .arg(&script)
        .args(["-mode", mode, "-names", names, "-force", if force { "1" } else { "0" }, "-prot", &READY_PROTECTED.join(",")])
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .map_err(|e| format!("powershell unavailable: {e}"))?;
    let txt = String::from_utf8_lossy(&o.stdout);
    let t = txt.trim().trim_start_matches('\u{feff}');
    if t.is_empty() {
        return Ok(serde_json::json!([]));
    }
    let v: serde_json::Value = serde_json::from_str(t).map_err(|e| format!("Invalid response: {e}"))?;
    Ok(if v.is_array() { v } else { serde_json::json!([v]) })
}

/// Verificação nativa ultra-rápida (<1ms via Toolhelp32) de quais das apps pedidas estão a correr.
/// Evita arrancar PowerShell antes de abrir jogos quando nenhuma das apps configuradas está aberta.
#[tauri::command]
fn ready_matching(names: Vec<String>) -> Vec<String> {
    use windows_sys::Win32::Foundation::{CloseHandle, INVALID_HANDLE_VALUE};
    use windows_sys::Win32::System::Diagnostics::ToolHelp::{
        CreateToolhelp32Snapshot, Process32FirstW, Process32NextW, PROCESSENTRY32W, TH32CS_SNAPPROCESS,
    };
    let wanted: HashMap<String, String> = names
        .into_iter()
        .filter(|n| !n.trim().is_empty())
        .filter_map(|n| {
            let trimmed = n.trim().to_string();
            let low = trimmed.to_lowercase();
            (!READY_PROTECTED.contains(&low.as_str())).then_some((low, trimmed))
        })
        .collect();
    if wanted.is_empty() {
        return vec![];
    }
    let mut found: HashSet<String> = HashSet::new();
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
            let len = e.szExeFile.iter().position(|&c| c == 0).unwrap_or(e.szExeFile.len());
            let exe = String::from_utf16_lossy(&e.szExeFile[..len]);
            let stem = exe.strip_suffix(".exe").or_else(|| exe.strip_suffix(".EXE")).unwrap_or(&exe);
            let low = stem.to_lowercase();
            if let Some(orig) = wanted.get(&low) {
                if found.insert(low) {
                    out.push(orig.clone());
                }
            }
            ok = Process32NextW(snap, &mut e);
        }
        CloseHandle(snap);
    }
    out
}

/// Apps abertas que se podem fechar para libertar o PC (as protegidas nunca aparecem).
#[tauri::command]
async fn ready_list() -> Result<serde_json::Value, String> {
    tauri::async_runtime::spawn_blocking(|| ready_run("list", "", false))
        .await
        .map_err(|e| e.to_string())?
}

/// Fecha as apps indicadas: primeiro pede-lhes que fechem; só as força se o utilizador o permitiu.
#[tauri::command]
async fn ready_close(names: Vec<String>, force: bool) -> Result<serde_json::Value, String> {
    let ok = |n: &str| !n.is_empty() && n.len() <= 64 && n.chars().all(|c| c.is_ascii_alphanumeric() || " ._-".contains(c)) && !READY_PROTECTED.contains(&n.to_lowercase().as_str());
    let clean: Vec<String> = names.into_iter().filter(|n| ok(n)).take(30).collect();
    if clean.is_empty() {
        return Ok(serde_json::json!([]));
    }
    let joined = clean.join(",");
    tauri::async_runtime::spawn_blocking(move || ready_run("close", &joined, force))
        .await
        .map_err(|e| e.to_string())?
}


// ---------------------------------------------------------------------------
// Atalho global: mostra/esconde o Launcher de qualquer sítio
// ---------------------------------------------------------------------------

static HOTKEY: Mutex<Option<tauri_plugin_global_shortcut::Shortcut>> = Mutex::new(None);

fn toggle_main(app: &tauri::AppHandle) {
    use tauri::Manager;
    if let Some(w) = app.get_webview_window("main") {
        let visible = w.is_visible().unwrap_or(false);
        let focused = w.is_focused().unwrap_or(false);
        let minimized = w.is_minimized().unwrap_or(false);
        if visible && focused && !minimized {
            let _ = w.hide();
        } else {
            show_main(app);
        }
    }
}

/// Regista (ou, com texto vazio, remove) o atalho global. Ex.: "Ctrl+Alt+Space".
#[tauri::command]
fn set_hotkey(app: tauri::AppHandle, accel: String) -> Result<(), String> {
    use tauri_plugin_global_shortcut::{GlobalShortcutExt, Shortcut, ShortcutState};
    let accel = accel.trim().to_string();
    let new = if accel.is_empty() { None } else { Some(accel.parse::<Shortcut>().map_err(|e| format!("Invalid shortcut: {e}"))?) };
    let gs = app.global_shortcut();
    let mut cur = HOTKEY.lock().map_err(|_| "Internal error".to_string())?;
    if let Some(old) = cur.take() {
        let _ = gs.unregister(old);
    }
    if let Some(sc) = new {
        gs.on_shortcut(sc, |app, _sc, ev| {
            if ev.state() == ShortcutState::Pressed {
                toggle_main(app);
            }
        })
        .map_err(|e| format!("Shortcut unavailable (another app may be using it): {e}"))?;
        *cur = Some(sc);
    }
    Ok(())
}

fn main() {
    // Portátil: o WebView2 também guarda a sua cache junto ao .exe, em vez de %LOCALAPPDATA%.
    if let Some(p) = portable_dir() {
        let wv = p.join("webview");
        let _ = fs::create_dir_all(&wv);
        std::env::set_var("WEBVIEW2_USER_DATA_FOLDER", wv);
    }
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| show_main(app)))
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .plugin(tauri_plugin_dialog::init())
        .on_window_event(|w, ev| {
            if let tauri::WindowEvent::CloseRequested { api, .. } = ev {
                if w.label() == "main" && CLOSE_TO_TRAY.load(std::sync::atomic::Ordering::Relaxed) {
                    api.prevent_close();
                    let _ = w.hide();
                }
            }
        })
        .setup(|app| {
            warm_shell_worker();
            let _ = setup_tray(app);
            let handle = app.handle().clone();
            thread::spawn(move || tracker(handle));
            autostart_bundled_ai();
            thread::spawn(cleanup_old_exe);
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            load_library,
            save_library,
            check_targets,
            launch,
            reveal,
            scan_apps,
            load_images,
            check_updates,
            winget_upgrade,
            codenext_update,
            steam_dlc,
            set_watch,
            hardware_info,
            resolve_game_exe,
            perf_get,
            perf_set,
            write_text_file,
            read_text_file,
            ai_status,
            ai_chat,
            ai_pull,
            ai_stop,
            ai_start,
            ai_install,
            steam_shots,
            load_preview,
            official_preview,
            steam_cdn_art,
            steam_trailer,
            steam_find,
            ready_matching,
            ready_list,
            ready_close,
            set_hotkey,
            set_tray,
            junk_check,
            set_language,
            official_shots,
            app_version,
            update_check,
            server_link,
            update_apply,
            nv_get,
            nv_set,
            nv_restore,
            cfg_get,
            cfg_set,
            cfg_restore,
            extras::launch_ex,
            extras::run_hook,
            extras::power_list,
            extras::power_set,
            extras::save_detect,
            extras::save_backup,
            extras::save_list,
            extras::save_restore,
            extras::save_delete,
            extras::sys_sample,
            extras::set_app_hotkeys,
            more::discord_set,
            more::discord_clear,
            more::discord_test,
            more::autostart_get,
            more::autostart_set,
            more::started_hidden,
            more::snap_save,
            more::snap_list,
            more::snap_load,
            overlay::overlay_set
        ])
        .build(tauri::generate_context!())
        .expect("erro ao arrancar o CodeNext Launcher")
        .run(|_app, ev| {
            if let tauri::RunEvent::Exit = ev {
                overlay::shutdown();
            }
        });
}

#[cfg(test)]
mod tests {
    #[test]
    fn icon_cache_key_changes_when_the_file_changes() {
        let f = std::env::temp_dir().join(format!("cn-icon-key-{}.exe", std::process::id()));
        std::fs::write(&f, b"one").unwrap();
        let a = super::icon_cache_key(&f.display().to_string());
        std::fs::write(&f, b"a different, longer file").unwrap();
        let b = super::icon_cache_key(&f.display().to_string());
        let _ = std::fs::remove_file(&f);
        assert_ne!(a, b);
        assert_eq!(super::icon_cache_key(r"C:\nope\x.exe"), super::icon_cache_key(r"c:\NOPE\x.exe"));
    }
    use super::*;

    #[test]
    fn uri_detection() {
        assert!(is_uri("https://thecodenext.com"));
        assert!(is_uri("ms-settings:"));
        assert!(is_uri("steam://run/1"));
        assert!(!is_uri("C:\\Windows\\notepad.exe"));
        assert!(!is_uri("notepad.exe"));
    }

    #[test]
    fn codenext_detecta_versoes_instaladas() {
        // Na máquina de desenvolvimento lê as apps reais; sem apps instaladas a lista fica vazia e passa na mesma.
        for (slug, name, exe) in cn_installed() {
            let v = exe_version(&exe).unwrap_or_else(|| panic!("{name}: sem versão"));
            println!("{slug} {name} instalada {v}");
            assert!(v.chars().next().unwrap().is_ascii_digit() && !v.contains('+'));
        }
        for u in codenext_updates(false) {
            println!("atualização {} {} -> {}", u.name, u.from, u.to);
            assert!(version_newer(&u.to, &u.from));
        }
    }

    #[test]
    fn winget_table() {
        let out = "   - \r   \\ \r\nName                 Id                   Version   Available Source\r\n------------------------------------------------------------------------\r\nApp Installer        Microsoft.AppInstaller 1.29.379.0 1.29.380 winget\r\nPython Launcher      Python.Launcher      < 3.15.2  3.15.2    winget\r\n2 upgrades available.\r\n";
        let r = parse_winget(out);
        assert_eq!(r.len(), 2);
        assert_eq!(r[1].id, "Python.Launcher");
        assert_eq!(r[1].from, "3.15.2");
        assert_eq!(r[1].to, "3.15.2");
    }

    /// Escreve e lê o registo a sério (só para o notepad.exe) e repõe o estado original.
    #[test]
    fn perf_registry_roundtrip() {
        let exe = format!(r"{}\System32\notepad.exe", std::env::var("SystemRoot").unwrap());
        let before = perf_get(exe.clone()).unwrap();
        perf_set(exe.clone(), Some(2), Some(true), None).unwrap();
        let on = perf_get(exe.clone()).unwrap();
        assert_eq!(on.gpu_pref, 2, "gpu pref gravada");
        assert!(on.fso_off, "fso desativado gravado");
        perf_set(exe.clone(), Some(1), Some(false), None).unwrap();
        let mid = perf_get(exe.clone()).unwrap();
        assert_eq!(mid.gpu_pref, 1);
        assert!(!mid.fso_off);
        perf_set(exe.clone(), Some(before.gpu_pref), Some(before.fso_off), None).unwrap();
        let after = perf_get(exe).unwrap();
        assert_eq!((after.gpu_pref, after.fso_off), (before.gpu_pref, before.fso_off), "estado reposto");
    }

    #[test]
    fn epic_manifest_game_and_dlc() {
        let rl = serde_json::json!({
            "AppName": "Sugar", "DisplayName": "Rocket League", "InstallLocation": r"D:\Epic\rocketleague",
            "LaunchExecutable": r"Binaries\Win64\RocketLeague.exe", "CatalogNamespace": "9773aa1aa54f4f7b80e44bef04986cea",
            "CatalogItemId": "6e2c7a6c5c814d1ab4fd2ce1b4a2c4d0", "MainGameAppName": "Sugar"
        });
        match epic_parse(&rl) {
            Epic::Game(g) => {
                assert_eq!(g.name, "Rocket League");
                assert_eq!(g.target, "com.epicgames.launcher://apps/9773aa1aa54f4f7b80e44bef04986cea%3A6e2c7a6c5c814d1ab4fd2ce1b4a2c4d0%3ASugar?action=launch&silent=true");
                assert_eq!(g.icon.as_deref(), Some(r"D:\Epic\rocketleague\Binaries\Win64\RocketLeague.exe"));
                assert_eq!(g.dir.as_deref(), Some(r"D:\Epic\rocketleague"));
                assert!(g.is_game);
            }
            _ => panic!("devia ser um jogo"),
        }
        let dlc = serde_json::json!({ "AppName": "Pack1", "MainGameAppName": "Sugar", "DisplayName": "Car Pack" });
        assert!(matches!(epic_parse(&dlc), Epic::Dlc(m, n) if m == "Sugar" && n == "Car Pack"));
        // ids com caracteres estranhos nunca entram no endereço
        let bad = serde_json::json!({ "AppName": "x&y", "DisplayName": "G", "InstallLocation": "C:\\g", "LaunchExecutable": "g.exe", "CatalogNamespace": "a", "CatalogItemId": "b" });
        assert!(matches!(epic_parse(&bad), Epic::Game(g) if g.target.ends_with("g.exe")));
    }

    #[test]
    fn epic_install_without_launcher() {
        let root = std::env::temp_dir().join(format!("cnx_epic_test_{}", std::process::id()));
        let _ = fs::remove_dir_all(&root);
        let game = root.join("Rocket League").join("rocketleague");
        fs::create_dir_all(game.join(".egstore")).unwrap();
        fs::create_dir_all(game.join(r"Binaries\Win64")).unwrap();
        fs::write(game.join(r"Binaries\Win64\RocketLeague.exe"), vec![0u8; 4000]).unwrap();
        fs::write(game.join(r"Binaries\Win64\RocketLeague_EAC.exe"), vec![0u8; 9000]).unwrap();
        fs::write(game.join(r"Binaries\Win64\Launcher.exe"), vec![0u8; 100]).unwrap();
        // uma pasta qualquer sem a marca não conta
        fs::create_dir_all(root.join("Outra Coisa").join("bin")).unwrap();
        fs::write(root.join("Outra Coisa").join("bin").join("x.exe"), vec![0u8; 5000]).unwrap();
        let found = epic_folders_in(&[root.clone()], &HashSet::new());
        assert_eq!(found.len(), 1);
        assert_eq!(found[0].name, "Rocket League");
        assert!(found[0].target.ends_with("RocketLeague.exe"), "{}", found[0].target);
        assert_eq!(found[0].source, "epic");
        // se já veio dos manifestos, não duplica
        let known: HashSet<String> = [game.to_string_lossy().to_lowercase()].into_iter().collect();
        assert!(epic_folders_in(&[root.clone()], &known).is_empty());
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn rockstar_registry() {
        let sample = "\r\nHKEY_LOCAL_MACHINE\\SOFTWARE\\WOW6432Node\\Rockstar Games\\Grand Theft Auto V\r\n    InstallFolder    REG_SZ    D:\\Grand Theft Auto V Legacy\r\n\r\nHKEY_LOCAL_MACHINE\\SOFTWARE\\WOW6432Node\\Rockstar Games\\Launcher\r\n    InstallFolder    REG_SZ    D:\\Launcher\r\n\r\nHKEY_LOCAL_MACHINE\\SOFTWARE\\WOW6432Node\\Rockstar Games\\Rockstar Games Social Club\r\n    InstallFolder    REG_SZ    C:\\Program Files\\Rockstar Games\\Social Club\r\n";
        let e = parse_reg_installfolders(sample);
        assert_eq!(e.len(), 3);
        assert_eq!(e[0], ("Grand Theft Auto V".to_string(), r"D:\Grand Theft Auto V Legacy".to_string()));
        // numa pasta real: PlayXXX.exe é o alvo, o maior .exe dá o ícone; o Launcher e o Social Club não contam
        let root = std::env::temp_dir().join(format!("cnx_rs_test_{}", std::process::id()));
        let _ = fs::remove_dir_all(&root);
        let g = root.join("Grand Theft Auto V Enhanced");
        fs::create_dir_all(&g).unwrap();
        fs::write(g.join("PlayGTAV.exe"), vec![0u8; 500]).unwrap();
        fs::write(g.join("GTA5_Enhanced.exe"), vec![0u8; 9000]).unwrap();
        fs::write(g.join("uninstall.exe"), vec![0u8; 20000]).unwrap();
        let found = rockstar_from(vec![
            ("GTAV Enhanced".into(), g.to_string_lossy().into_owned()),
            ("Launcher".into(), g.to_string_lossy().into_owned()),
            ("Rockstar Games Social Club".into(), g.to_string_lossy().into_owned()),
        ]);
        assert_eq!(found.len(), 1);
        assert_eq!(found[0].name, "Grand Theft Auto V Enhanced");
        assert!(found[0].target.ends_with("PlayGTAV.exe"));
        assert!(found[0].icon.as_deref().unwrap().ends_with("GTA5_Enhanced.exe"));
        assert_eq!(found[0].source, "rockstar");
        let _ = fs::remove_dir_all(&root);
    }

    #[test]
    fn steam_media_helpers() {
        assert!(steamstatic_url("https://shared.akamai.steamstatic.com/store_item_assets/steam/apps/1/ss_1.600x338.jpg"));
        assert!(steamstatic_url("https://shared.fastly.steamstatic.com/x.jpg"));
        assert!(!steamstatic_url("https://evil.test/steamstatic.com/x.jpg"));
        assert!(!steamstatic_url("http://shared.akamai.steamstatic.com/x.jpg"));
        assert!(!steamstatic_url("https://steamstatic.com.evil.test/x.jpg"));
        assert!(load_preview("x.exe".into()).is_err());
        assert!(load_preview("nao_existe.gif".into()).is_err());
        let f = std::env::temp_dir().join(format!("cnx_prev_{}.gif", std::process::id()));
        fs::write(&f, b"GIF89a....").unwrap();
        let d = load_preview(f.to_string_lossy().into_owned()).unwrap();
        assert!(d.starts_with("data:image/gif;base64,"));
        let _ = fs::remove_file(&f);
    }

    #[test]
    fn official_media_checks() {
        assert!(official_host_ok("https://www.thecodenext.com/apps/kelvio/preview.mp4"));
        assert!(official_host_ok("https://codenest-server-production.up.railway.app/fan-control-app/media/preview.mp4"));
        assert!(!official_host_ok("https://thecodenext.com.evil.test/x.mp4"));
        assert!(!official_host_ok("http://www.thecodenext.com/x.mp4"));
        assert!(!official_host_ok("https://evil.test/www.thecodenext.com/x.mp4"));
        let mut mp4 = vec![0u8; 3000];
        mp4[4..8].copy_from_slice(b"ftyp");
        assert!(is_mp4(&mp4));
        assert!(!is_mp4(&vec![0u8; 3000]));
        assert!(!is_mp4(b"short"));
    }

    #[test]
    fn nvapi_layouts_and_roundtrip() {
        assert_eq!(std::mem::size_of::<nv::Setting>(), 12320);
        assert_eq!(std::mem::size_of::<nv::Profile>(), 4116);
        assert_eq!(std::mem::size_of::<nv::App>(), 20492);
        assert!(nv_exe_name(r"D:\x\Game.exe").is_ok());
        assert!(nv_exe_name("a.txt").is_err());
        assert!(nv_exe_name(r"C:\x\bad|name.exe").is_err());
        // Escrita real no driver: perfil descartável, nunca toca em jogos.
        let Ok(s) = nv::Session::open() else { return };
        let exe = "cnx_unit_test_dummy.exe";
        assert!(s.find_exe(exe).is_none(), "perfil de teste antigo por apagar");
        let hp = s.create_for("CodeNext Launcher - unit test", exe).unwrap();
        s.set(hp, 0x1057_EB71, 1).unwrap();
        s.set(hp, 0x1083_5002, 90).unwrap();
        s.save().unwrap();
        drop(s);
        let s = nv::Session::open().unwrap();
        let (hp, info) = s.find_exe(exe).expect("perfil criado");
        assert!(nv::from_wide(&info.name).starts_with(NV_PREFIX));
        assert_eq!(s.get(hp, 0x1057_EB71), Some((1, 0)));
        assert_eq!(s.get(hp, 0x1083_5002), Some((90, 0)));
        s.del(hp, 0x1083_5002);
        assert!(s.get(hp, 0x1083_5002).map_or(true, |(_, loc)| loc != 0));
        s.delete_profile(hp);
        s.save().unwrap();
        drop(s);
        assert!(nv::Session::open().unwrap().find_exe(exe).is_none(), "perfil de teste apagado");
    }

    #[test]
    fn ini_edit_is_surgical() {
        let src = "[SystemSettings]\r\nMotionBlur=True\r\nUseVsync=False\r\nCustomFPS=0\r\n\r\n[SystemSettingsMobile]\r\nMotionBlur=True\r\nCustomFPS=5\r\n";
        let ch = vec![("MotionBlur".to_string(), "False".to_string()), ("CustomFPS".to_string(), "165".to_string()), ("Bloom".to_string(), "False".to_string())];
        let out = ini_apply(src, "SystemSettings", &ch);
        assert_eq!(out, "[SystemSettings]\r\nMotionBlur=False\r\nUseVsync=False\r\nCustomFPS=165\r\nBloom=False\r\n\r\n[SystemSettingsMobile]\r\nMotionBlur=True\r\nCustomFPS=5\r\n");
        let r = ini_read(&out, "SystemSettings");
        assert_eq!(r["MotionBlur"], "False");
        assert_eq!(r["CustomFPS"], "165");
        assert_eq!(ini_read(&out, "SystemSettingsMobile")["MotionBlur"], "True");
        // reverter as mesmas chaves dá o original
        assert_eq!(ini_apply(&out, "SystemSettings", &[("MotionBlur".into(), "True".into()), ("CustomFPS".into(), "0".into())]).replace("Bloom=False\r\n", ""), src);
        assert_eq!(rl_value("MotionBlur", "false"), Some("False".into()));
        assert_eq!(rl_value("MaxAnisotropy", "16"), Some("16".into()));
        assert_eq!(rl_value("MaxAnisotropy", "3"), None);
        assert_eq!(rl_value("CustomFPS", "99999"), None);
        assert_eq!(rl_value("ResX", "abc"), None);
        assert_eq!(rl_value("Evil", "1"), None);
    }

    /// Usa o conteúdo do ficheiro real do Rocket League (só leitura): só a secção certa muda e reverter dá o original.
    #[test]
    fn ini_edit_on_real_rocket_league_file() {
        let Some(p) = CFG_GAMES.iter().find(|g| g.id == "rocketleague").and_then(cfg_path) else { return };
        let Ok(orig) = fs::read_to_string(&p) else { return };
        let mut ch: Vec<(String, String)> = vec![];
        for (k, v) in [("MotionBlur", "False"), ("Bloom", "False"), ("DetailMode", "0"), ("MaxAnisotropy", "1"), ("CustomFPS", "165"), ("UseVsync", "True")] {
            ch.push((k.into(), rl_value(k, v).unwrap()));
        }
        let new = ini_apply(&orig, "SystemSettings", &ch);
        assert_ne!(new, orig);
        let (ol, nl): (Vec<_>, Vec<_>) = (orig.split_inclusive('\n').collect(), new.split_inclusive('\n').collect());
        assert_eq!(ol.len(), nl.len(), "não pode acrescentar nem remover linhas");
        let changed = ol.iter().zip(&nl).filter(|(a, b)| a != b).count();
        assert!(changed <= 6, "mudou {changed} linhas");
        let rest = |t: &str| t[t.find("[SystemSettingsBucket1]").unwrap()..].to_string();
        assert_eq!(rest(&orig), rest(&new), "o resto do ficheiro tem de ficar igual");
        let o = ini_read(&orig, "SystemSettings");
        let back: Vec<(String, String)> = ch.iter().map(|(k, _)| (k.clone(), o[k].clone())).collect();
        assert_eq!(ini_apply(&new, "SystemSettings", &back), orig, "reverter dá o ficheiro original");
    }

    #[test]
    fn gta_xml_edit_is_surgical() {
        let src = "<?xml version=\"1.0\"?>\r\n<Settings>\r\n  <graphics>\r\n    <ShadowQuality value=\"2\" />\r\n    <DoF value=\"true\" />\r\n  </graphics>\r\n  <video>\r\n    <VSync value=\"1\" />\r\n  </video>\r\n  <audio>\r\n    <ShadowQuality value=\"9\" />\r\n  </audio>\r\n</Settings>\r\n";
        let ch = vec![("ShadowQuality".to_string(), "0".to_string()), ("DoF".to_string(), "false".to_string()), ("VSync".to_string(), "0".to_string())];
        let out = xml_apply(src, &ch);
        assert_eq!(out, src.replace("ShadowQuality value=\"2\"", "ShadowQuality value=\"0\"").replace("DoF value=\"true\"", "DoF value=\"false\"").replace("VSync value=\"1\"", "VSync value=\"0\""));
        let r = xml_read(&out);
        assert_eq!((r["ShadowQuality"].as_str(), r["DoF"].as_str(), r["VSync"].as_str()), ("0", "false", "0"));
        assert_eq!(gta_value("MSAA", "4"), Some("4".into()));
        assert_eq!(gta_value("MSAA", "3"), None);
        assert_eq!(gta_value("DoF", "TRUE"), Some("true".into()));
        assert_eq!(gta_value("DX_Version", "1"), None);
        assert_eq!(gta_value("ScreenWidth", "99999"), None);
    }

    /// Conteúdo real do settings.xml do GTA V (só leitura, se existir).
    #[test]
    fn gta_xml_edit_on_real_file() {
        let Some(p) = CFG_GAMES.iter().find(|g| g.id == "gtav").and_then(cfg_path) else { return };
        let Ok(orig) = fs::read_to_string(&p) else { return };
        let o = xml_read(&orig);
        let keys = ["ShadowQuality", "SSAO", "TextureQuality", "PostFX", "VSync", "Windowed"];
        let ch: Vec<(String, String)> = keys.iter().map(|k| (k.to_string(), "0".to_string())).collect();
        let new = xml_apply(&orig, &ch);
        let (ol, nl): (Vec<_>, Vec<_>) = (orig.split_inclusive('\n').collect(), new.split_inclusive('\n').collect());
        assert_eq!(ol.len(), nl.len());
        assert!(ol.iter().zip(&nl).filter(|(a, b)| a != b).count() <= keys.len());
        let back: Vec<(String, String)> = keys.iter().map(|k| (k.to_string(), o[*k].clone())).collect();
        assert_eq!(xml_apply(&new, &back), orig, "reverter dá o ficheiro original");
        assert_eq!(xml_read(&orig)["ScreenWidth"], xml_read(&new)["ScreenWidth"]);
    }

    #[test]
    fn dash_manifest_plan() {
        let mpd = r#"<MPD><Period><AdaptationSet id="0" contentType="video"><Representation id="0" mimeType="video/mp4" bandwidth="5800000" width="1920" height="1080"><SegmentTemplate timescale="1000000" duration="3000000" initialization="dash_h264/init-stream$RepresentationID$.m4s" media="dash_h264/chunk-stream$RepresentationID$-$Number%05d$.m4s" startNumber="1"></SegmentTemplate></Representation><Representation id="2" mimeType="video/mp4" bandwidth="1400000" width="854" height="480"><SegmentTemplate timescale="1000000" duration="3000000" initialization="dash_h264/init-stream$RepresentationID$.m4s" media="dash_h264/chunk-stream$RepresentationID$-$Number%05d$.m4s" startNumber="1"></SegmentTemplate></Representation><Representation id="3" width="640" height="360"><SegmentTemplate initialization="x" media="y" startNumber="1"></SegmentTemplate></Representation></AdaptationSet><AdaptationSet id="1" contentType="audio"><Representation id="4"><SegmentTemplate initialization="dash_h264/init-stream$RepresentationID$.m4s" media="a" startNumber="1"></SegmentTemplate></Representation></AdaptationSet></Period></MPD>"#;
        let p = dash_plan(mpd).expect("plano");
        assert_eq!(p.init, "dash_h264/init-stream2.m4s", "escolhe a versão de 480p");
        assert_eq!(p.start, 1);
        assert_eq!(dash_media_url("https://v.steamstatic.com/x", &p, 3), "https://v.steamstatic.com/x/dash_h264/chunk-stream2-00003.m4s");
        assert!(dash_plan("<MPD></MPD>").is_none());
        assert!(build_trailer("http://evil.test/a.mpd").is_none());
        assert!(build_trailer("https://steamstatic.com.evil.test/a.mpd").is_none());
        assert_eq!(name_key("Rocket League®"), "rocketleague");
        assert_eq!(name_key("Grand Theft Auto V Legacy"), name_key("grand theft auto v: legacy"));
    }

    /// Rede a sério (cs2 = 730): `cargo test -- --ignored`
    #[test]
    #[ignore]
    fn real_trailer_download() {
        let data = steam_store_with("730", "movies").expect("loja");
        let url = data["movies"][0]["dash_h264"].as_str().expect("dash").to_string();
        let b = build_trailer(&url).expect("trailer");
        std::fs::write(std::env::temp_dir().join("cnx_real_trailer.mp4"), &b).unwrap();
        assert!(b.len() > 300_000 && b.len() < 7_000_000, "{}", b.len());
    }

    #[test]
    fn version_compare() {
        assert!(version_newer("1.1.0", "1.0.0"));
        assert!(version_newer("1.10.0", "1.9.3"));
        assert!(version_newer("v2.0", "1.99.99"));
        assert!(!version_newer("1.0.0", "1.0.0"));
        assert!(!version_newer("1.0.0", "1.0.1"));
        assert!(version_newer("1.0.1", "1.0"));
        assert!(!version_newer("abc", "1.0.0"));
    }

    #[test]
    fn version_compare_beta() {
        assert!(version_newer("1.0.2", "1.0.2-beta.3"), "a estável ganha à beta da mesma versão");
        assert!(!version_newer("1.0.2-beta.3", "1.0.2"));
        assert!(version_newer("1.0.2-beta.3", "1.0.2-beta.2"));
        assert!(version_newer("1.0.2-beta.10", "1.0.2-beta.9"), "compara os números, não o texto");
        assert!(!version_newer("1.0.2-beta.2", "1.0.2-beta.2"));
        assert!(version_newer("1.0.3-beta.1", "1.0.2"), "uma beta da versão seguinte é mais nova que a estável");
        assert!(version_newer("1.0.1+abc", "1.0.0"));
    }

    #[test]
    fn escolhe_estavel_ou_beta() {
        let _g = ENV_LOCK.lock().unwrap_or_else(|e| e.into_inner());
        let v = |s: &str| Some(serde_json::json!({ "version": s }));
        let ver = |r: Option<(serde_json::Value, String)>| r.map(|(j, o)| (j["version"].as_str().unwrap().to_string(), o == beta_origin()));
        // beta desligada: só a estável
        assert_eq!(ver(pick_latest(v("1.0.2"), v("1.0.3-beta.1"), false)), Some(("1.0.2".into(), false)));
        assert_eq!(ver(pick_latest(None, v("1.0.3-beta.1"), false)), None);
        // beta ligada: a mais alta, com o servidor de onde veio
        assert_eq!(ver(pick_latest(v("1.0.2"), v("1.0.3-beta.1"), true)), Some(("1.0.3-beta.1".into(), true)));
        assert_eq!(ver(pick_latest(v("1.0.3"), v("1.0.3-beta.4"), true)), Some(("1.0.3".into(), false)));
        assert_eq!(ver(pick_latest(None, v("1.0.3-beta.1"), true)), Some(("1.0.3-beta.1".into(), true)));
        assert_eq!(ver(pick_latest(v("1.0.2"), None, true)), Some(("1.0.2".into(), false)));
    }

    /// Os testes que mexem nas variáveis CODENEXT_*_BASE (ou dependem delas) não podem correr ao mesmo tempo.
    static ENV_LOCK: std::sync::Mutex<()> = std::sync::Mutex::new(());

    /// Servidor HTTP mínimo: responde ao que `routes` disser (caminho -> (código, corpo)) e conta os pedidos.
    fn mock_server(routes: Vec<(String, u16, String)>) -> (String, std::sync::Arc<std::sync::Mutex<Vec<String>>>) {
        use std::io::{Read, Write};
        let l = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let base = format!("http://127.0.0.1:{}", l.local_addr().unwrap().port());
        let seen = std::sync::Arc::new(std::sync::Mutex::new(vec![]));
        let seen2 = seen.clone();
        std::thread::spawn(move || {
            for mut c in l.incoming().flatten() {
                let mut buf = [0u8; 2048];
                let n = c.read(&mut buf).unwrap_or(0);
                let path = String::from_utf8_lossy(&buf[..n]).split_whitespace().nth(1).unwrap_or("").to_string();
                seen2.lock().unwrap().push(path.clone());
                let (code, body) = routes.iter().find(|r| r.0 == path).map(|r| (r.1, r.2.clone())).unwrap_or((404, "{}".into()));
                let _ = write!(c, "HTTP/1.1 {code} X\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}", body.len());
            }
        });
        (base, seen)
    }

    #[test]
    fn auto_atualizacao_com_e_sem_beta() {
        let _g = ENV_LOCK.lock().unwrap_or_else(|e| e.into_inner());
        let (cur, nxt) = cur_next();
        let sha = "a".repeat(64);
        let feed = "/updates/codenext-launcher/desktop/latest".to_string();
        let (stable, _) = mock_server(vec![(feed.clone(), 200, format!(r#"{{"version":"{cur}"}}"#))]);
        let beta_feed = format!(r#"{{"version":"{nxt}-beta.1","notes":"n"}}"#);
        let (beta, beta_seen) = mock_server(vec![
            (feed.clone(), 200, beta_feed),
            (format!("/updates/codenext-launcher/desktop/files/CodeNext-Launcher-{nxt}-beta.1.exe.sha256"), 200, format!("{sha}  x.exe")),
        ]);
        std::env::set_var("CODENEXT_UPDATE_BASE", &stable);
        std::env::set_var("CODENEXT_BETA_BASE", &beta);
        let run = |b: Option<bool>| tauri::async_runtime::block_on(update_check(b, None));
        // sem beta: o servidor beta nem é consultado e 1.2.0 (= instalada) não é atualização
        assert!(run(None).unwrap().is_none());
        assert!(run(Some(false)).unwrap().is_none());
        assert!(beta_seen.lock().unwrap().is_empty(), "com a beta desligada não se pergunta nada ao servidor beta");
        // com beta: oferece a beta seguinte, descarregada do servidor beta, com o SHA-256 dela
        let u = run(Some(true)).unwrap().expect("devia haver a beta");
        assert_eq!(u.version, format!("{nxt}-beta.1"));
        assert!(u.download_url.starts_with(&format!("{beta}/")) && u.download_url.ends_with(&format!("CodeNext-Launcher-{nxt}-beta.1.exe")));
        assert_eq!(u.sha256, sha);
        assert!(trusted_origin(&u.download_url));
        // servidor beta sem releases (404) ou em baixo: não estraga a procura normal
        std::env::set_var("CODENEXT_BETA_BASE", "http://127.0.0.1:1");
        assert!(run(Some(true)).unwrap().is_none());
    }

    /// A versão instalada e a seguinte (os testes de atualização não dependem do número em Cargo.toml).
    fn cur_next() -> (String, String) {
        let mut p: Vec<u64> = APP_VERSION.split('.').map(|x| x.parse().unwrap()).collect();
        p[2] += 1;
        (APP_VERSION.to_string(), p.iter().map(|x| x.to_string()).collect::<Vec<_>>().join("."))
    }

    #[test]
    fn atualizacao_pelo_instalador_so_para_estavel_e_beta() {
        let o = "https://x.example/updates/codenext-launcher";
        assert_eq!(
            setup_url_for(&format!("{o}/desktop/files/CodeNext-Launcher-1.2.4.exe")).as_deref(),
            Some(&*format!("{o}/desktop/files/CodeNext-Launcher-Setup-1.2.4.exe"))
        );
        assert_eq!(
            setup_url_for(&format!("{o}/desktop/files/CodeNext-Launcher-1.3.0-beta.2.exe")).as_deref(),
            Some(&*format!("{o}/desktop/files/CodeNext-Launcher-Setup-1.3.0-beta.2.exe"))
        );
        // comunidade: sem Setup, troca-se o .exe
        assert_eq!(setup_url_for(&format!("{o}/community/files/CodeNext-Launcher-1.2.0-community.1.exe")), None);
        // já é o Setup, ou não é o .exe do Launcher
        assert_eq!(setup_url_for(&format!("{o}/desktop/files/CodeNext-Launcher-Setup-1.2.4.exe")), None);
        assert_eq!(setup_url_for(&format!("{o}/desktop/files/CodeNext-Launcher-1.2.4.exe.sha256")), None);
        // só a pasta com o desinstalador ao lado conta como instalada
        let d = std::env::temp_dir().join(format!("cnl-nsis-{}", std::process::id()));
        fs::create_dir_all(&d).unwrap();
        let exe = d.join("CodeNext Launcher.exe");
        assert!(!installed_with_nsis(&exe));
        fs::write(d.join("uninstall.exe"), b"x").unwrap();
        assert!(installed_with_nsis(&exe));
        let _ = fs::remove_dir_all(&d);
    }

    #[test]
    fn escolha_da_atualizacao_estavel_beta_comunidade() {
        let v = |s: &str| Some(serde_json::json!({ "version": s }));
        let pick = |cur: &str, st: Option<serde_json::Value>, be: Option<serde_json::Value>, co: Option<serde_json::Value>, beta_on: bool, comm_on: bool| {
            choose_self_update(cur, st, be, co, beta_on, comm_on).map(|(j, c)| (j["version"].as_str().unwrap().to_string(), c.name()))
        };
        // por omissão só a estável: beta e comunidade são ignoradas mesmo que existam
        assert_eq!(pick("1.2.0", v("1.2.0"), v("1.2.1-beta.1"), v("1.2.0-community.1"), false, false), None);
        assert_eq!(pick("1.2.0", v("1.2.1"), v("1.3.0-beta.1"), v("1.5.0-community.1"), false, false), Some(("1.2.1".into(), "stable")));
        // beta ligada: oferece a beta mais nova; a estável da mesma versão ganha à beta
        assert_eq!(pick("1.2.0", v("1.2.0"), v("1.2.1-beta.1"), None, true, false), Some(("1.2.1-beta.1".into(), "beta")));
        assert_eq!(pick("1.2.0", v("1.2.1"), v("1.2.1-beta.2"), None, true, false), Some(("1.2.1".into(), "stable")));
        // comunidade ligada: passa-se da oficial 1.2.0 a um fork 1.2.0-community.1 (mesmos números, outra build)
        assert_eq!(pick("1.2.0", v("1.2.0"), None, v("1.2.0-community.1"), false, true), Some(("1.2.0-community.1".into(), "community")));
        // já instalada: não volta a oferecer a mesma build
        assert_eq!(pick("1.2.0-community.1", v("1.2.0"), None, v("1.2.0-community.1"), false, true), None);
        // uma build da comunidade com números mais baixos que a instalada não é oferecida (nunca recuar)
        assert_eq!(pick("1.3.0", v("1.3.0"), None, v("1.2.0-community.4"), false, true), None);
        // a estável com números mais altos ganha ao fork; em empate de números ganha a mais oficial
        assert_eq!(pick("1.2.0", v("1.3.0"), None, v("1.2.5-community.1"), false, true), Some(("1.3.0".into(), "stable")));
        assert_eq!(pick("1.1.0", v("1.2.0"), None, v("1.2.0-community.1"), false, true), Some(("1.2.0".into(), "stable")));
        assert_eq!(pick("1.2.0", v("1.2.0"), v("1.2.1-beta.1"), v("1.2.1-community.2"), true, true), Some(("1.2.1-beta.1".into(), "beta")));
        // feed sem release (404) ou vazio
        assert_eq!(pick("1.2.0", None, None, None, true, true), None);
        assert_eq!(pick("1.2.0", v("1.2.0"), None, Some(serde_json::json!({})), false, true), None);
    }

    #[test]
    fn auto_atualizacao_com_builds_da_comunidade() {
        let _g = ENV_LOCK.lock().unwrap_or_else(|e| e.into_inner());
        let (cur, _) = cur_next();
        let sha = "b".repeat(64);
        let (stable, stable_seen) = mock_server(vec![
            ("/updates/codenext-launcher/desktop/latest".into(), 200, format!(r#"{{"version":"{cur}"}}"#)),
            ("/updates/codenext-launcher/community/latest".into(), 200, format!(r#"{{"version":"{cur}-community.7","notes":"fork do Joao"}}"#)),
            (format!("/updates/codenext-launcher/community/files/CodeNext-Launcher-{cur}-community.7.exe.sha256"), 200, format!("{sha}  x.exe")),
        ]);
        std::env::set_var("CODENEXT_UPDATE_BASE", &stable);
        std::env::set_var("CODENEXT_BETA_BASE", "http://127.0.0.1:1");
        let run = |c: Option<bool>| tauri::async_runtime::block_on(update_check(None, c));
        assert!(run(None).unwrap().is_none());
        assert!(!stable_seen.lock().unwrap().iter().any(|p| p.contains("community")), "desligada: nem se pergunta pelas builds da comunidade");
        let u = run(Some(true)).unwrap().expect("devia haver a build da comunidade");
        assert_eq!(u.channel, "community");
        assert_eq!(u.version, format!("{cur}-community.7"));
        assert!(u.download_url.starts_with(&format!("{stable}/updates/codenext-launcher/community/files/")), "{}", u.download_url);
        assert_eq!(u.sha256, sha);
        assert!(trusted_origin(&u.download_url));
        // sem o .sha256 publicado nunca se aplica
        let (stable2, _) = mock_server(vec![
            ("/updates/codenext-launcher/desktop/latest".into(), 200, format!(r#"{{"version":"{cur}"}}"#)),
            ("/updates/codenext-launcher/community/latest".into(), 200, format!(r#"{{"version":"{cur}-community.7"}}"#)),
        ]);
        std::env::set_var("CODENEXT_UPDATE_BASE", &stable2);
        assert!(run(Some(true)).is_err());
    }

    #[test]
    fn so_aceita_enderecos_dos_servidores_codenext() {
        let _g = ENV_LOCK.lock().unwrap_or_else(|e| e.into_inner());
        assert!(trusted_origin(&format!("{}/updates/zyntra/desktop/download", update_origin())));
        assert!(trusted_origin(&format!("{}/updates/zyntra/desktop/download", beta_origin())));
        assert!(!trusted_origin("https://evil.example.com/updates/zyntra/desktop/download"));
        assert!(!trusted_origin(&format!("{}.evil.com/x", update_origin())), "prefixo sem a barra não conta");
    }

    #[test]
    fn start_menu_filter() {
        assert!(!start_entry_ok("Articulator User Guide", "x.lnk"));
        assert!(!start_entry_ok("Uninstall Foo", "x.lnk"));
        assert!(start_entry_ok("Google Chrome", "does-not-exist.lnk"));
        assert!(start_entry_ok("CodeNext Setup", "does-not-exist.lnk"));
        assert!(!start_entry_ok("WinDbg (X64)", "x.lnk"));
        assert!(!start_entry_ok("Task Manager", "x.lnk"));
        assert!(start_entry_ok("Visual Studio Code", "x.lnk"));
    }

    #[test]
    fn store_ids() {
        assert_eq!(store_launch_id(r"shell:AppsFolder\SpotifyAB.SpotifyMusic_zpdnekdrzrea0!Spotify"), Some("SpotifyAB.SpotifyMusic_zpdnekdrzrea0!Spotify"));
        assert!(store_launch_id(r"shell:appsfolder\Foo_1!App").is_some());
        assert!(store_launch_id(r"shell:AppsFolder\C:\Windows\evil.exe").is_none());
        assert!(store_launch_id(r"shell:AppsFolder\a b!c").is_none());
        assert!(store_launch_id("https://x.test").is_none());
    }

    #[test]
    fn compat_flags() {
        assert_eq!(toggle_flag("", FSO_FLAG, true), "~ DISABLEDXMAXIMIZEDWINDOWEDMODE");
        assert_eq!(toggle_flag("~ RUNASADMIN", FSO_FLAG, true), "~ RUNASADMIN DISABLEDXMAXIMIZEDWINDOWEDMODE");
        assert_eq!(toggle_flag("~ RUNASADMIN DISABLEDXMAXIMIZEDWINDOWEDMODE", FSO_FLAG, false), "~ RUNASADMIN");
        assert_eq!(toggle_flag("~ DISABLEDXMAXIMIZEDWINDOWEDMODE", FSO_FLAG, false), "");
    }

    #[test]
    fn env_expansion() {
        std::env::set_var("CNX_TEST_VAR", "X");
        assert_eq!(expand_env("%CNX_TEST_VAR%\\a"), "X\\a");
        assert_eq!(expand_env("%NAO_EXISTE_123%"), "%NAO_EXISTE_123%");
        assert_eq!(expand_env("50% off"), "50% off");
    }
}
