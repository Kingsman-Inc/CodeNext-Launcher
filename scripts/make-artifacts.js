// Depois do `tauri build`: copia o instalador NSIS para dist/CodeNext-Launcher-Setup-<versão>.exe (é o que o CodeNext Setup embrulha)
// e junta o .exe solto + .sha256, que o auto-atualizador do Launcher usa. Versão: package.json, Cargo.toml e tauri.conf.json têm de coincidir.
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const versions = {
  package: JSON.parse(read('package.json')).version,
  cargo: /^version\s*=\s*"([^"]+)"/m.exec(read('src-tauri/Cargo.toml'))[1],
  tauri: JSON.parse(read('src-tauri/tauri.conf.json')).version,
};
if (new Set(Object.values(versions)).size !== 1) throw new Error(`versões diferentes: ${JSON.stringify(versions)}`);
const version = versions.package;

const nsisDir = path.join(root, 'src-tauri', 'target', 'release', 'bundle', 'nsis');
const setup = fs.readdirSync(nsisDir).find((f) => f.endsWith('-setup.exe') && f.includes(`_${version}_`));
if (!setup) throw new Error(`sem instalador NSIS ${version} em ${nsisDir}`);
const out = path.join(root, 'dist');
fs.mkdirSync(out, { recursive: true });
const setupName = `CodeNext-Launcher-Setup-${version}.exe`;
fs.copyFileSync(path.join(nsisDir, setup), path.join(out, setupName));
// O auto-atualizador do Launcher confere o Setup por este .sha256 antes de o correr.
fs.writeFileSync(path.join(out, `${setupName}.sha256`), `${crypto.createHash('sha256').update(fs.readFileSync(path.join(out, setupName))).digest('hex')}  ${setupName}
`);

const exe = fs.readFileSync(path.join(root, 'src-tauri', 'target', 'release', 'CodeNext Launcher.exe'));
const name = `CodeNext-Launcher-${version}.exe`;
fs.writeFileSync(path.join(out, name), exe);
fs.writeFileSync(path.join(out, `${name}.sha256`), `${crypto.createHash('sha256').update(exe).digest('hex')}  ${name}\n`);
console.log(`artefactos em ${out}`);
