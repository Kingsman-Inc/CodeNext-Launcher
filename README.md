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
