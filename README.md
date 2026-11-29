# CodeNext Launcher

Launcher de apps em Rust (Tauri 2) com a identidade visual CodeNext.

- `src-tauri/` — núcleo Rust: guarda a biblioteca em `%APPDATA%\CodeNext Launcher\library.json`, verifica caminhos e abre apps/ficheiros/URLs.
- `ui/` — interface (HTML/CSS/JS sem dependências). `data.js` tem as categorias e as apps iniciais.

## Compilar

```
cd src-tauri
cargo build --release          # precisa das MSVC Build Tools (C++)
# ou, sem Visual Studio C++:
cargo +stable-x86_64-pc-windows-gnu build --release
```

Executável: `src-tauri/target/release/codenext-launcher.exe`.

## Servidor CodeNext (atualizações e ligação)

O Launcher fala com o servidor central da CodeNext (`codenest-server-production.up.railway.app`), o mesmo das outras apps:

- **Atualizações**: canal `codenext-launcher/desktop`. As releases ficam no repositório `Kingsman-Inc/CodeNest` com a tag `codenext-launcher-desktop-vX.Y.Z` e três ficheiros: `CodeNext-Launcher-X.Y.Z.exe` (usado na auto-atualização), `CodeNext-Launcher-X.Y.Z.exe.sha256` (o Launcher só aplica o `.exe` se o SHA-256 bater) e `CodeNext-Launcher-X.Y.Z-portable.zip` (o download do site).
- **Ligação visível**: Definições › Sobre › "Ligação ao servidor CodeNext" mostra o estado, a latência, a versão publicada e o registo deste dispositivo.
- **Registo anónimo** (pode desligar-se nas mesmas Definições): um UUID aleatório em `%LOCALAPPDATA%\CodeNext\install-id`, que não deriva de nada do PC. O servidor guarda só um HMAC dele, sem IP, para contar dispositivos ativos.

## Publicar uma versão

1. Subir a versão em `src-tauri/Cargo.toml` e `src-tauri/tauri.conf.json`; compilar (`cargo build --release`).
2. Criar o zip portátil (a pasta `CodeNext Launcher` com o `.exe` renomeado, `WebView2Loader.dll`, `Install.ps1`, `Instalar.cmd` e `README.txt`) e o `.sha256` do `.exe` (`certutil -hashfile <exe> SHA256`).
3. `gh release create codenext-launcher-desktop-vX.Y.Z <exe> <exe.sha256> <zip> --repo Kingsman-Inc/CodeNest`.
