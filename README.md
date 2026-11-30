# CodeNext Launcher

One home for every app and game on your PC. Organize, launch and update them, see how long you use each one, get recommended graphics settings per game, and ask the built-in assistant to open apps for you.

Open source (MIT) and private: your library stays on your computer.

Built with Rust and [Tauri 2](https://tauri.app). Windows 10 (1809+) and Windows 11, 64-bit.

## Features

- **Library**: organize apps, games and files by category, and launch them from one place.
- **Playtime**: see how long you use each app.
- **Graphics settings**: recommended settings per game for your hardware.
- **Assistant**: ask it to open apps for you ("Open Zyntra and Vibri").
- **Updates**: the Launcher updates itself and detects updates for the CodeNext apps you have installed (Zyntra, Kelvio, Vibri), then installs them.
- **Beta versions** (opt-in): turn on Settings › Launcher updates › "Get beta versions" to also get betas of the Launcher and of the CodeNext apps you have installed. Off by default.
- **Community builds** (opt-in, separate switch): versions of the Launcher made by community members from this open source code. They are not made by CodeNext. Each one is scanned and approved by CodeNext before it is released with a `codenext-launcher-desktop-community-v…` tag, but that is not a guarantee. The Launcher asks before turning it on and again before installing one, and still checks the SHA-256. Off by default.
- **Portable mode**: put a `portable.flag` file next to the `.exe` and the data stays in a `data\` folder beside it.

## Download

Get the portable `.zip` from the [CodeNext website](https://www.thecodenext.com/apps/codenext-launcher), or from the `codenext-launcher-desktop-v*` releases of [Kingsman-Inc/CodeNest](https://github.com/Kingsman-Inc/CodeNest/releases).

## Privacy

- Your library is stored locally in `%APPDATA%\CodeNext Launcher\library.json` (or in `data\` in portable mode). It is never uploaded.
- The only network traffic is the update check against the CodeNext server and, optionally, an anonymous device ping. The ping is a random UUID kept in `%LOCALAPPDATA%\CodeNext\install-id`, not derived from anything on your PC. The server stores only an HMAC of it, with no IP address, to count active devices. You can turn it off in Settings.
- Self-updates are only applied when the downloaded `.exe` matches its published SHA-256.

## Project layout

- `src-tauri/`: Rust core. Stores the library, checks paths, opens apps, files and URLs, talks to the CodeNext server, and runs updates.
- `ui/`: the interface, plain HTML, CSS and JS with no dependencies. `data.js` holds the categories and starter apps; `i18n.js` holds the translations (English by default).

## Build

```
cd src-tauri
cargo build --release          # needs the MSVC Build Tools (C++)
# or, without Visual Studio C++:
cargo +stable-x86_64-pc-windows-gnu build --release
```

Output: `src-tauri/target/release/codenext-launcher.exe`.

A GNU build needs `WebView2Loader.dll` next to the `.exe`. An MSVC build links it statically.

## CodeNext server

The Launcher talks to the central CodeNext server (`codenest-server-production.up.railway.app`), the same one the other CodeNext apps use.

- **Updates**: channel `codenext-launcher/desktop`. Releases live in `Kingsman-Inc/CodeNest` with the tag `codenext-launcher-desktop-vX.Y.Z` and three files: `CodeNext-Launcher-X.Y.Z.exe` (used for self-update), `CodeNext-Launcher-X.Y.Z.exe.sha256` and `CodeNext-Launcher-X.Y.Z-portable.zip` (the website download).
- **Beta channel**: the same API on the beta server (`codenest-server-beta-production.up.railway.app`), with tags `codenext-launcher-desktop-beta-vX.Y.Z-beta.N` (pre-releases with the same three files). The Launcher only asks it when beta versions are turned on, and only trusts download links from the two CodeNext servers.
- **Community channel**: `codenext-launcher/community` on the same server, fed by the community-builds service (submit a link to a GitHub release of your fork; see the CodeNext repository, `apps/community-builds`). Only asked when community builds are turned on.
- **Visible connection**: Settings › About › "CodeNext server connection" shows the status, latency, published version and this device's registration.

## Publishing a release

1. Bump the version in `src-tauri/Cargo.toml` and `src-tauri/tauri.conf.json`, then build (`cargo build --release`).
2. Create the portable zip (a `CodeNext Launcher` folder with the renamed `.exe`, `WebView2Loader.dll`, `Install.ps1`, `Instalar.cmd` and `README.txt`) and the `.exe` checksum (`certutil -hashfile <exe> SHA256`).
3. `gh release create codenext-launcher-desktop-vX.Y.Z <exe> <exe.sha256> <zip> --repo Kingsman-Inc/CodeNest`.

## Contributing

Issues and pull requests are welcome. Keep changes focused, and test the Launcher on Windows before opening a PR. For security problems, see [SECURITY.md](SECURITY.md) instead of opening a public issue.

## Security

See [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE)
