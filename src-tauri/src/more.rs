// Discord (atividade no perfil), arranque com o Windows e cópias de segurança da biblioteca.
use super::data_dir;
use serde::Serialize;
use std::fs;
use std::path::PathBuf;
use std::sync::Mutex;
use std::thread;
use std::time::Duration;

fn now_secs() -> u64 {
    std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0)
}

// ---------------------------------------------------------------------------
// Discord Rich Presence pelo canal local do Discord (\\.\pipe\discord-ipc-N)
// ---------------------------------------------------------------------------

enum Rpc {
    Set { client: String, details: String, state: String, start: u64 },
    Clear,
    Test { client: String, reply: std::sync::mpsc::Sender<Result<String, String>> },
}

static RPC_TX: std::sync::OnceLock<Mutex<std::sync::mpsc::Sender<Rpc>>> = std::sync::OnceLock::new();

fn rpc_frame(f: &mut fs::File, op: u32, json: &str) -> std::io::Result<()> {
    use std::io::Write;
    let b = json.as_bytes();
    let mut buf = Vec::with_capacity(8 + b.len());
    buf.extend_from_slice(&op.to_le_bytes());
    buf.extend_from_slice(&(b.len() as u32).to_le_bytes());
    buf.extend_from_slice(b);
    f.write_all(&buf)?;
    f.flush()
}

fn rpc_read(f: &mut fs::File) -> std::io::Result<(u32, serde_json::Value)> {
    use std::io::Read;
    let mut h = [0u8; 8];
    f.read_exact(&mut h)?;
    let op = u32::from_le_bytes([h[0], h[1], h[2], h[3]]);
    let len = u32::from_le_bytes([h[4], h[5], h[6], h[7]]) as usize;
    if len > 65536 {
        return Err(std::io::Error::new(std::io::ErrorKind::InvalidData, "resposta demasiado grande"));
    }
    let mut body = vec![0u8; len];
    f.read_exact(&mut body)?;
    Ok((op, serde_json::from_slice(&body).unwrap_or(serde_json::Value::Null)))
}

/// Liga ao Discord (tenta os 10 canais) e faz o handshake. Devolve a ligação e o nome do utilizador.
fn rpc_connect(client: &str) -> Result<(fs::File, String), String> {
    let mut last = "O Discord não está aberto".to_string();
    for i in 0..10 {
        let path = format!(r"\\.\pipe\discord-ipc-{i}");
        let Ok(mut f) = fs::OpenOptions::new().read(true).write(true).open(&path) else { continue };
        let hello = serde_json::json!({ "v": 1, "client_id": client }).to_string();
        if let Err(e) = rpc_frame(&mut f, 0, &hello) {
            last = e.to_string();
            continue;
        }
        match rpc_read(&mut f) {
            Ok((_, v)) if v["evt"] == "READY" => {
                let name = v["data"]["user"]["username"].as_str().unwrap_or("").to_string();
                return Ok((f, name));
            }
            Ok((_, v)) => {
                last = v["message"].as_str().unwrap_or("O Discord recusou o ID da aplicação").to_string();
            }
            Err(e) => last = e.to_string(),
        }
    }
    Err(last)
}

fn rpc_worker(rx: std::sync::mpsc::Receiver<Rpc>) {
    let mut conn: Option<(String, fs::File)> = None;
    let mut nonce = 0u64;
    while let Ok(msg) = rx.recv() {
        match msg {
            Rpc::Test { client, reply } => {
                let r = rpc_connect(&client).map(|(f, name)| {
                    conn = Some((client.clone(), f));
                    name
                });
                let _ = reply.send(r);
            }
            Rpc::Clear | Rpc::Set { .. } => {
                let (client, activity) = match &msg {
                    Rpc::Set { client, details, state, start } => {
                        let mut act = serde_json::json!({
                            "timestamps": { "start": start },
                            // Chave do asset carregado em Rich Presence > Art Assets no Developer Portal.
                            "assets": { "large_image": "logo", "large_text": "CodeNext Launcher" },
                            // Botão visível para quem vê o perfil (o próprio utilizador não o vê).
                            "buttons": [{ "label": "CodeNext Website", "url": "https://www.thecodenext.com/" }],
                            "instance": false
                        });
                        // O Discord recusa textos vazios: só envia as linhas que têm conteúdo.
                        if !details.trim().is_empty() {
                            act["details"] = serde_json::json!(details);
                        }
                        if !state.trim().is_empty() {
                            act["state"] = serde_json::json!(state);
                        }
                        (client.clone(), act)
                    }
                    _ => (conn.as_ref().map(|c| c.0.clone()).unwrap_or_default(), serde_json::Value::Null),
                };
                if client.is_empty() {
                    continue;
                }
                for attempt in 0..2 {
                    if conn.as_ref().map(|c| c.0 != client).unwrap_or(true) {
                        match rpc_connect(&client) {
                            Ok((f, _)) => conn = Some((client.clone(), f)),
                            Err(_) => {
                                conn = None;
                                break;
                            }
                        }
                    }
                    nonce += 1;
                    let payload = serde_json::json!({
                        "cmd": "SET_ACTIVITY",
                        "args": { "pid": std::process::id(), "activity": activity },
                        "nonce": nonce.to_string()
                    })
                    .to_string();
                    let f = &mut conn.as_mut().unwrap().1;
                    let ok = rpc_frame(f, 1, &payload).is_ok() && rpc_read(f).is_ok();
                    if ok {
                        break;
                    }
                    conn = None; // o Discord foi reiniciado: volta a ligar uma vez
                    if attempt == 1 {
                        break;
                    }
                }
            }
        }
    }
}

fn rpc_send(m: Rpc) -> Result<(), String> {
    let tx = RPC_TX.get_or_init(|| {
        let (tx, rx) = std::sync::mpsc::channel();
        thread::spawn(move || rpc_worker(rx));
        Mutex::new(tx)
    });
    tx.lock().map_err(|_| "Erro interno".to_string())?.send(m).map_err(|_| "Erro interno".to_string())
}

fn client_ok(c: &str) -> bool {
    (15..=25).contains(&c.len()) && c.chars().all(|ch| ch.is_ascii_digit())
}

#[tauri::command]
pub fn discord_set(client_id: String, details: String, state: String, start: u64) -> Result<(), String> {
    if !client_ok(client_id.trim()) {
        return Err("ID de aplicação inválido".into());
    }
    let cut = |s: String| s.chars().take(120).collect::<String>();
    rpc_send(Rpc::Set { client: client_id.trim().to_string(), details: cut(details), state: cut(state), start })
}

#[tauri::command]
pub fn discord_clear() -> Result<(), String> {
    if RPC_TX.get().is_none() {
        return Ok(());
    }
    rpc_send(Rpc::Clear)
}

#[tauri::command]
pub async fn discord_test(client_id: String) -> Result<String, String> {
    if !client_ok(client_id.trim()) {
        return Err("O ID da aplicação tem de ter só números (15 a 25 dígitos)".into());
    }
    let (tx, rx) = std::sync::mpsc::channel();
    rpc_send(Rpc::Test { client: client_id.trim().to_string(), reply: tx })?;
    rx.recv_timeout(Duration::from_secs(6)).map_err(|_| "O Discord não respondeu".to_string())?
}

// ---------------------------------------------------------------------------
// Arranque com o Windows
// ---------------------------------------------------------------------------

const RUN_KEY: &str = r"HKCU\Software\Microsoft\Windows\CurrentVersion\Run";
const RUN_NAME: &str = "CodeNext Launcher";

#[tauri::command]
pub fn autostart_get() -> bool {
    super::reg_get(RUN_KEY, RUN_NAME).is_some()
}

#[tauri::command]
pub fn autostart_set(on: bool) -> Result<(), String> {
    if on {
        let exe = std::env::current_exe().map_err(|e| e.to_string())?;
        let val = format!("\"{}\" --minimized", exe.to_string_lossy());
        super::reg_run(&["add", RUN_KEY, "/v", RUN_NAME, "/t", "REG_SZ", "/d", &val, "/f"])
    } else if autostart_get() {
        super::reg_run(&["delete", RUN_KEY, "/v", RUN_NAME, "/f"])
    } else {
        Ok(())
    }
}

#[tauri::command]
pub fn started_hidden() -> bool {
    std::env::args().any(|a| a == "--minimized")
}

// ---------------------------------------------------------------------------
// Cópias de segurança da biblioteca
// ---------------------------------------------------------------------------

fn snap_dir() -> Result<PathBuf, String> {
    Ok(data_dir()?.join("backups"))
}

#[derive(Serialize)]
pub struct SnapInfo {
    file: String,
    size: u64,
    at: u64,
}

fn snap_files() -> Vec<SnapInfo> {
    let mut v = Vec::new();
    if let Ok(d) = snap_dir() {
        if let Ok(rd) = fs::read_dir(d) {
            for e in rd.flatten() {
                let name = e.file_name().to_string_lossy().to_string();
                if let Some(at) = name.strip_prefix("library-").and_then(|r| r.strip_suffix(".json")).and_then(|n| n.parse::<u64>().ok()) {
                    v.push(SnapInfo { size: e.metadata().map(|m| m.len()).unwrap_or(0), file: name, at });
                }
            }
        }
    }
    v.sort_by(|a, b| b.at.cmp(&a.at));
    v
}

/// Guarda uma cópia da biblioteca (as 12 mais recentes).
#[tauri::command]
pub fn snap_save(json: String) -> Result<SnapInfo, String> {
    if json.len() > 4 * 1024 * 1024 {
        return Err("Biblioteca demasiado grande".into());
    }
    serde_json::from_str::<serde_json::Value>(&json).map_err(|e| format!("JSON inválido: {e}"))?;
    let dir = snap_dir()?;
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    let mut at = now_secs();
    while dir.join(format!("library-{at}.json")).exists() {
        at += 1;
    }
    let file = format!("library-{at}.json");
    fs::write(dir.join(&file), &json).map_err(|e| e.to_string())?;
    for old in snap_files().into_iter().skip(12) {
        let _ = fs::remove_file(dir.join(old.file));
    }
    Ok(SnapInfo { size: json.len() as u64, file, at })
}

#[tauri::command]
pub fn snap_list() -> Vec<SnapInfo> {
    snap_files()
}

#[tauri::command]
pub fn snap_load(file: String) -> Result<String, String> {
    if file.contains(['/', '\\']) || !file.starts_with("library-") || !file.ends_with(".json") {
        return Err("Ficheiro inválido".into());
    }
    fs::read_to_string(snap_dir()?.join(file)).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn client_id_check() {
        assert!(client_ok("123456789012345678"));
        assert!(!client_ok("abc"));
        assert!(!client_ok("12345"));
    }

    #[test]
    fn snapshots_roundtrip() {
        let _g = crate::TEST_LOCK.lock().unwrap_or_else(|e| e.into_inner());
        let tmp = std::env::temp_dir().join("cn_snap_test");
        let _ = fs::remove_dir_all(&tmp);
        std::env::set_var("APPDATA", &tmp);
        let a = snap_save("{\"a\":1}".into()).unwrap();
        let b = snap_save("{\"a\":2}".into()).unwrap();
        assert_ne!(a.file, b.file);
        assert_eq!(snap_load(a.file).unwrap(), "{\"a\":1}");
        assert!(snap_list().len() >= 2);
        assert!(snap_load("../x.json".into()).is_err());
        let _ = fs::remove_dir_all(&tmp);
    }

    #[test]
    fn frame_roundtrip_via_file() {
        // Escreve e lê um frame num ficheiro normal (mesmo formato do canal do Discord).
        let p = std::env::temp_dir().join("cn_rpc_frame.bin");
        {
            let mut f = fs::File::create(&p).unwrap();
            rpc_frame(&mut f, 1, "{\"evt\":\"READY\"}").unwrap();
        }
        let mut f = fs::File::open(&p).unwrap();
        let (op, v) = rpc_read(&mut f).unwrap();
        assert_eq!(op, 1);
        assert_eq!(v["evt"], "READY");
        let _ = fs::remove_file(&p);
    }

    #[test]
    fn discord_live_check() {
        // Diagnóstico: com CN_TEST_CLIENT liga ao Discord, mostra a atividade 6 s e limpa-a.
        let id = std::env::var("CN_TEST_CLIENT").unwrap_or_else(|_| "123456789012345678".into());
        let r = rpc_connect(&id);
        println!("RPC connect: {:?}", r.as_ref().map(|(_, n)| n.clone()));
        if r.is_ok() {
            rpc_send(Rpc::Set { client: id.clone(), details: "Teste do Launcher".into(), state: "A jogar com o CodeNext Launcher".into(), start: now_secs() }).unwrap();
            thread::sleep(Duration::from_secs(6));
            rpc_send(Rpc::Clear).unwrap();
            thread::sleep(Duration::from_secs(1));
            println!("RPC set+clear done");
        }
    }
}
