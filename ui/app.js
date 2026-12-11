// CodeNext Launcher — interface. Fala com o núcleo Rust (src-tauri/src/main.rs) por invoke.
// Fora do Tauri (index.html num browser) usa localStorage, só para pré-visualizar.
'use strict';

const T = window.__TAURI__;
window.addEventListener('unhandledrejection', (e) => { if (e.reason && /AbortError|TimeoutError/.test(String(e.reason.name || e.reason))) e.preventDefault(); });
const { L } = window.I18N;
const { THEMES, GROUPS: THEME_GROUPS, SYSTEM: SYSTEM_THEME, resolve: resolveTheme } = window.ThemeKit;
const api = T
  ? {
      load: () => T.core.invoke('load_library'),
      save: (json) => T.core.invoke('save_library', { json }),
      check: (targets) => T.core.invoke('check_targets', { targets }),
      launch: (target) => T.core.invoke('launch', { target }),
      reveal: (target) => T.core.invoke('reveal', { target }),
      scan: () => T.core.invoke('scan_apps'),
      images: (items) => T.core.invoke('load_images', { items }),
      updates: (winget) => T.core.invoke('check_updates', { winget, beta: betaOn() }),
      upgrade: (id) => T.core.invoke('winget_upgrade', { id }),
      cnUpdate: (slug) => T.core.invoke('codenext_update', { slug, beta: betaOn() }),
      dlc: (appid, installed) => T.core.invoke('steam_dlc', { appid, installed }),
      watch: (items) => T.core.invoke('set_watch', { items }),
      hardware: () => T.core.invoke('hardware_info'),
      exe: (target, dir) => T.core.invoke('resolve_game_exe', { target, dir }),
      perfGet: (exe) => T.core.invoke('perf_get', { exe }),
      perfSet: (exe, gpuPref, fsoOff, gameMode) => T.core.invoke('perf_set', { exe, gpuPref, fsoOff, gameMode }),
      shots: (appid) => T.core.invoke('steam_shots', { appid }),
      official: (slug) => T.core.invoke('official_preview', { slug }),
      cdnArt: (appid) => T.core.invoke('steam_cdn_art', { appid }),
      trailer: (appid) => T.core.invoke('steam_trailer', { appid }),
      appShots: (slug) => T.core.invoke('official_shots', { slug }),
      version: () => T.core.invoke('app_version'),
      selfCheck: () => T.core.invoke('update_check', { beta: betaOn(), community: communityOn() }),
      serverLink: (ping) => T.core.invoke('server_link', { ping }),
      selfApply: (url, sha256) => T.core.invoke('update_apply', { url, sha256 }),
      steamFind: (name) => T.core.invoke('steam_find', { name }),
      setLang: (lang) => T.core.invoke('set_language', { lang }),
      junk: (items) => T.core.invoke('junk_check', { items }),
      setTray: (items, recent, labels, closeToTray) => T.core.invoke('set_tray', { items, recent, labels, closeToTray }),
      setHotkey: (accel) => T.core.invoke('set_hotkey', { accel }),
      discordSet: (clientId, details, state, start) => T.core.invoke('discord_set', { clientId, details, state, start }),
      discordClear: () => T.core.invoke('discord_clear'),
      discordTest: (clientId) => T.core.invoke('discord_test', { clientId }),
      autostartGet: () => T.core.invoke('autostart_get'),
      autostartSet: (on) => T.core.invoke('autostart_set', { on }),
      startedHidden: () => T.core.invoke('started_hidden'),
      snapSave: (json) => T.core.invoke('snap_save', { json }),
      snapList: () => T.core.invoke('snap_list'),
      snapLoad: (file) => T.core.invoke('snap_load', { file }),
      launchEx: (o) => T.core.invoke('launch_ex', { o }),
      runHook: (path, args) => T.core.invoke('run_hook', { path, args }),
      powerList: () => T.core.invoke('power_list'),
      powerSet: (guid) => T.core.invoke('power_set', { guid }),
      saveDetect: (name) => T.core.invoke('save_detect', { name }),
      saveBackup: (id, path, pre) => T.core.invoke('save_backup', { id, path, pre: !!pre }),
      saveList: (id) => T.core.invoke('save_list', { id }),
      saveRestore: (id, file, path) => T.core.invoke('save_restore', { id, file, path }),
      saveDelete: (id, file) => T.core.invoke('save_delete', { id, file }),
      sample: () => T.core.invoke('sys_sample'),
      overlaySet: (cfg) => T.core.invoke('overlay_set', { cfg }),
      setAppKeys: (items, reserved) => T.core.invoke('set_app_hotkeys', { items, reserved }),
      browseDir: () => T.dialog.open({ multiple: false, directory: true }),
      browseImg: () => T.dialog.open({ multiple: false, directory: false, filters: [{ name: 'Imagem', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp'] }] }),
      browseAny: () => T.dialog.open({ multiple: false, directory: false }),
      readyMatching: (names) => T.core.invoke('ready_matching', { names }),
      readyList: () => T.core.invoke('ready_list'),
      readyClose: (names, force) => T.core.invoke('ready_close', { names, force }),
      cfgGet: (game) => T.core.invoke('cfg_get', { game }),
      cfgSet: (game, changes) => T.core.invoke('cfg_set', { game, changes }),
      cfgRestore: (game) => T.core.invoke('cfg_restore', { game }),
      nvGet: (exe) => T.core.invoke('nv_get', { exe }),
      nvSet: (exe, changes) => T.core.invoke('nv_set', { exe, changes }),
      nvRestore: (exe) => T.core.invoke('nv_restore', { exe }),
      loadPreview: (path) => T.core.invoke('load_preview', { path }),
      browsePreview: () => T.dialog.open({ multiple: false, directory: false, filters: [{ name: 'Imagem animada ou vídeo curto', extensions: ['gif', 'webp', 'png', 'jpg', 'mp4', 'webm'] }] }),
      aiStatus: () => T.core.invoke('ai_status'),
      aiChat: (id, model, messages) => T.core.invoke('ai_chat', { id, model, messages }),
      aiPull: (id, model) => T.core.invoke('ai_pull', { id, model }),
      aiStop: () => T.core.invoke('ai_stop'),
      aiStart: () => T.core.invoke('ai_start'),
      aiInstall: () => T.core.invoke('ai_install'),
      writeFile: (path, content) => T.core.invoke('write_text_file', { path, content }),
      readFile: (path) => T.core.invoke('read_text_file', { path }),
      saveJson: (name) => T.dialog.save({ defaultPath: name, filters: [{ name: 'JSON', extensions: ['json'] }] }),
      openJson: () => T.dialog.open({ multiple: false, directory: false, filters: [{ name: 'Biblioteca CodeNext Launcher', extensions: ['json'] }] }),
      browse: () => T.dialog.open({
        multiple: false, directory: false,
        filters: [
          { name: 'Programas e atalhos', extensions: ['exe', 'lnk', 'url', 'bat', 'cmd', 'msc'] },
          { name: 'Todos os ficheiros', extensions: ['*'] },
        ],
      }),
    }
  : {
      load: async () => localStorage.getItem('cnx-launcher-v2'),
      save: async (json) => localStorage.setItem('cnx-launcher-v2', json),
      check: async (targets) => targets.map((t) => /^[a-z][\w+.-]+:/i.test(t)),
      launch: async (t) => { if (!t) throw 'Esta app ainda não tem caminho definido'; },
      reveal: async () => { throw 'Só disponível na app'; },
      scan: async () => [],
      images: async () => ({}),
      updates: async () => [],
      upgrade: async () => { throw 'Só disponível na app'; },
      cnUpdate: async () => { throw 'Só disponível na app'; },
      dlc: async () => ({ total: 0, installed: [] }),
      watch: async () => {},
      hardware: async () => ({ cpu: '13th Gen Intel(R) Core(TM) i7-13650HX', cores: 14, threads: 20, mhz: 2600, ramGb: 31.8, gpus: [{ name: 'NVIDIA GeForce RTX 4060 Laptop GPU', vramMb: 8188, driver: '31', w: 1920, h: 1200, hz: 165 }], laptop: true, plan: 'Alto desempenho' }),
      exe: async () => 'C:\\Games\\game.exe',
      perfGet: async () => ({ gpuPref: 0, fsoOff: false, gameMode: true }),
      perfSet: async () => {},
      shots: async () => [],
      official: async () => null,
      cdnArt: async () => ({ hero: null, logo: null, header: null }),
      trailer: async () => null,
      appShots: async () => [],
      version: async () => '1.2.0',
      selfCheck: async () => null,
      serverLink: async () => ({ online: false, origin: '', channel: '', published: '', rttMs: 0, registered: false, idShort: '', error: 'Só disponível na app' }),
      selfApply: async () => { throw 'Só disponível na app'; },
      steamFind: async () => null,
      setLang: async () => {},
      junk: async () => [],
      setTray: async () => {},
      setHotkey: async () => {},
      discordSet: async () => {}, discordClear: async () => {}, discordTest: async () => 'tester', autostartGet: async () => false, autostartSet: async () => {}, startedHidden: async () => false,
      snapSave: async (j) => ({ file: 'library-1.json', size: j.length, at: 1 }), snapList: async () => [], snapLoad: async () => '{}',
      launchEx: async () => {}, runHook: async () => {}, powerList: async () => [{ guid: 'a1841308-3541-4fab-bc81-f71556f20b4a', name: 'Power saver', active: false }, { guid: '381b4222-f694-41f0-9685-ff5bb260df2e', name: 'Balanced', active: true }, { guid: '8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c', name: 'High performance', active: false }],
      powerSet: async () => {}, saveDetect: async () => null, saveBackup: async () => ({ file: '1.zip', size: 1, at: 1, pre: false }), saveList: async () => [], saveRestore: async () => {}, saveDelete: async () => {},
      sample: async () => ({ cpu: 20, ram: 50, ramUsedMb: 8000, gpu: 40, vram: 30, gpuTemp: 60 }), overlaySet: async () => {}, setAppKeys: async () => [], browseDir: async () => null, browseImg: async () => null, browseAny: async () => null,
      readyMatching: async () => [],
      readyList: async () => [],
      readyClose: async () => [],
      cfgGet: async () => ({ found: false, running: false, hasBackup: false, path: '', values: {} }),
      cfgSet: async () => {},
      cfgRestore: async () => {},
      nvGet: async () => ({ available: true, profile: 'Jogo de Teste', predefined: true, ours: false, hasBackup: false, values: [] }),
      nvSet: async () => {},
      nvRestore: async () => {},
      loadPreview: async () => { throw 'Só disponível na app'; },
      browsePreview: async () => null,
      aiStatus: async () => ({ running: false, installed: false, models: [] }),
      aiChat: async () => { throw 'Só disponível na app'; },
      aiPull: async () => { throw 'Só disponível na app'; },
      aiStop: async () => {},
      aiStart: async () => { throw 'Só disponível na app'; },
      aiInstall: async () => { throw 'Só disponível na app'; },
      writeFile: async (path, content) => { window.__exported = content; },
      readFile: async () => window.__exported || '{}',
      saveJson: async (n) => n,
      openJson: async () => 'import.json',
      browse: async () => null,
    };
const win = T?.window.getCurrentWindow();

const $ = (s, el = document) => el.querySelector(s);
const root = document.documentElement;
const CAT = Object.fromEntries(CATEGORIES.map((c) => [c.id, c]));
const VERSION = 2;
const DEFAULT_SETTINGS = {
  theme: 'obsidian', accent: '', scale: '1', motion: 'auto', contrast: false, compact: false, desc: true,
  confirm: false, closeOnLaunch: false, onlinePreviews: true, autoUpdate: true, serverPing: true, betaUpdates: false, communityBuilds: false, readyOn: false, readyAsk: true, readyReopen: true, readyForce: false, readyNames: [], aiMode: 'auto', aiModel: '', sort: 'name', layout: 'grid', scope: 'home',
};

let store = { version: VERSION, apps: [], settings: { ...DEFAULT_SETTINGS }, updates: [], updatesAt: 0, ignored: [] };
let runningSet = new Set();
const ready = new Map(); // id → o caminho existe
const imgs = new Map(); // "id:art" | "id:hero" | "id:icon" → data URL
const view = { state: 'all', tag: '', q: '' };
let activeId = null;
let firstRun = false;

/* ---------------- Utilitários ---------------- */
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const normChar = (c) => c.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()[0] ?? '';
const norm = (s) => Array.from(String(s ?? ''), normChar).join('');
const svg = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[name]}</svg>`;
const initials = (name) => {
  const w = name.replace(/[^\p{L}\p{N} ]/gu, ' ').trim().split(/\s+/).filter(Boolean);
  return ((w.length > 1 ? w[0][0] + w[1][0] : (w[0] || '?').slice(0, 2)) || '?').toUpperCase();
};
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
const isReady = (a) => ready.get(a.id) === true;
const byId = (id) => store.apps.find((a) => a.id === id);
const isUri = (t) => /^[a-z][\w+.-]{1,}:/i.test(t.trim());

let saveTimer;
function persist() {
  clearTimeout(saveTimer);
  syncTraySoon();
  saveTimer = setTimeout(() => api.save(JSON.stringify(store)).catch((e) => toast(`Não foi possível guardar: ${e}`, { err: true })), 250);
}
let soonTimer = 0;
/* Agrupa vários pedidos de redesenho (ex.: imagens a chegar) num só, sem piscar. */
function scheduleSoon(ms = 160) {
  clearTimeout(soonTimer);
  soonTimer = setTimeout(schedule, ms);
}
let frame = 0;
function schedule() {
  if (frame) return;
  frame = requestAnimationFrame(() => { frame = 0; render(); });
}

/* ---------------- Dados ---------------- */
const X_STATUS = ['', 'backlog', 'playing', 'completed', 'wishlist', 'dropped'];
function cleanX(x) {
  x = x && typeof x === 'object' ? x : {};
  const s = (v, n) => String(v ?? '').slice(0, n);
  return {
    args: s(x.args, 400), admin: !!x.admin,
    prio: ['high', 'above', 'normal', 'below'].includes(x.prio) ? x.prio : '',
    aff: s(x.aff, 60).replace(/[^\d,\- ]/g, ''),
    before: s(x.before, 1500), after: s(x.after, 1500), closeAfter: !!x.closeAfter,
    power: /^[0-9a-f-]{36}$/i.test(x.power || '') ? x.power.toLowerCase() : '',
    status: X_STATUS.includes(x.status) ? x.status : '',
    rating: Math.max(0, Math.min(5, Math.round(Number(x.rating) || 0))),
    noRpc: !!x.noRpc, notes: s(x.notes, 2000), cover: s(x.cover, 1024), hotkey: s(x.hotkey, 40), savePath: s(x.savePath, 1024),
  };
}
function sanitizeApp(a) {
  return {
    x: cleanX(a.x),
    id: String(a.id || uid()),
    name: String(a.name || 'Sem nome').slice(0, 60),
    target: String(a.target || ''),
    category: CAT[a.category] ? a.category : 'tools',
    source: SOURCES[a.source] ? a.source : 'user',
    tags: Array.isArray(a.tags) ? a.tags.map(String).slice(0, 8) : [],
    desc: String(a.desc || '').slice(0, 140),
    fav: !!a.fav,
    launches: Number(a.launches) || 0,
    lastLaunch: Number(a.lastLaunch) || 0,
    added: Number(a.added) || Date.now(),
    art: String(a.art || ''),
    hero: String(a.hero || ''),
    icon: String(a.icon || ''),
    logo: String(a.logo || ''),
    preview: String(a.preview || ''),
    dir: String(a.dir || ''),
    appid: String(a.appid || ''),
    playtime: Math.max(0, Number(a.playtime) || 0),
    sessions: Math.max(0, Number(a.sessions) || 0),
    dlc: Array.isArray(a.dlc) ? a.dlc.map(String) : [],
    dlcNames: Array.isArray(a.dlcNames) ? a.dlcNames.map(String) : [],
  };
}
const seedApps = () => SEED_APPS.map((a, i) => sanitizeApp({ ...a, added: Date.now() - i }));

async function loadStore() {
  let raw = null;
  try { raw = await api.load(); } catch (e) { toast(`Erro a ler a biblioteca: ${e}`, { err: true }); }
  if (raw) {
    try {
      const data = JSON.parse(raw);
      const settings = { ...DEFAULT_SETTINGS, ...data.settings };
      if (data.version === VERSION) {
        store = { version: VERSION, apps: (data.apps || []).map(sanitizeApp), settings,
          updates: Array.isArray(data.updates) ? data.updates : [], updatesAt: Number(data.updatesAt) || 0,
          ignored: Array.isArray(data.ignored) ? data.ignored.map(String) : [], perf: data.perf, hw: data.hw || null, collections: sanitizeCols(data.collections), usage: sanitizeUsage(data.usage) };
        { const have = new Set(store.apps.map((a) => a.id)); for (const c of store.collections) c.ids = c.ids.filter((id) => have.has(id)); }
        // O Hardware Check é uma página do site, não uma app: sai das bibliotecas já guardadas.
        store.apps = store.apps.filter((a) => !/thecodenext\.com\/apps\/hardware-check/i.test(a.target) && !/^https?:\/\/(www\.)?thecodenext\.com\/?$/i.test(a.target.trim()));
        // Apps de exemplo guardadas antes de existirem ícones próprios.
        for (const a of store.apps) { if (a.name === 'Ferramenta de Recorte' && a.target === 'ms-screenclip:') { a.target = 'shell:AppsFolder\\Microsoft.ScreenSketch_8wekyb3d8bbwe!App'; a.icon = ''; } }
        // (também repara caminhos de ícone gravados sem as barras invertidas)
        for (const a of store.apps) { if (!a.icon || (/^%SystemRoot%[^\\]/.test(a.icon))) { const sd = SEED_APPS.find((x) => x.target === a.target); if (sd?.icon) a.icon = sd.icon; } }
        // Apps CodeNext guardadas antes de serem reconhecidas passam logo para a secção CodeNext.
        for (const a of store.apps) {
          if (a.source === 'windows' || a.source === 'user') {
            const own = CODENEXT_APPS.find(([re]) => re.test(a.name));
            if (own) { a.source = 'codenext'; a.category = own[1]; }
          }
        }
        return;
      }
      // Versão antiga: mantém as opções, refaz a biblioteca (com importação).
      store = { version: VERSION, apps: seedApps(), settings: { ...settings, scope: 'home' }, updates: [], updatesAt: 0, ignored: [] };
      firstRun = true;
      persist();
      return;
    } catch { toast('A biblioteca estava danificada — foi reposta.', { err: true }); }
  }
  store = { version: VERSION, apps: seedApps(), settings: { ...DEFAULT_SETTINGS }, updates: [], updatesAt: 0, ignored: [] };
  firstRun = true;
  persist();
}

async function refreshReady(apps = store.apps) {
  if (!apps.length) return;
  try {
    const res = await api.check(apps.map((a) => a.target));
    apps.forEach((a, i) => ready.set(a.id, !!res[i]));
  } catch { /* mantém o que havia */ }
  schedule();
}

/* Ícones e capas: pedidos ao Rust em lotes, guardados em memória. */
async function loadImages(apps = store.apps) {
  const reqs = [];
  for (const a of apps) {
    if (a.icon.startsWith('asset:')) { imgs.set(`${a.id}:icon`, a.icon.slice(6)); continue; }
    if (a.art) reqs.push({ id: `${a.id}:art`, kind: 'file', path: a.art });
    const src = a.icon || a.target;
    if (src && (!isUri(src) || /^[a-z]:[\\/]/i.test(src) || /^shell:appsfolder/i.test(src))) reqs.push({ id: `${a.id}:icon`, kind: 'icon', path: src });
    if (a.hero) reqs.push({ id: `${a.id}:hero`, kind: 'file', path: a.hero });
    if (a.logo) reqs.push({ id: `${a.id}:logo`, kind: 'file', path: a.logo });
  }
  const need = reqs.filter((r) => !imgs.has(r.id));
  for (let i = 0; i < need.length; i += 24) {
    try {
      const got = await api.images(need.slice(i, i + 24));
      for (const [k, v] of Object.entries(got)) imgs.set(k, v);
      scheduleSoon();
    } catch { /* sem imagens: ficam as iniciais */ }
  }
}

/* ---------------- Filtros e ordenação ---------------- */
function score(a, q) {
  const name = norm(a.name);
  if (name.startsWith(q)) return 100;
  if (name.split(/\s+/).some((w) => w.startsWith(q))) return 80;
  if (name.includes(q)) return 60;
  if (norm(a.name.split(/\s+/).map((w) => w[0]).join('')).startsWith(q)) return 50;
  if (a.tags.some((t) => norm(t).includes(q))) return 40;
  if (norm(CAT[a.category].name).includes(q) || norm(SOURCES[a.source].name).includes(q)) return 30;
  if (norm(a.desc).includes(q)) return 20;
  if (norm(a.target).includes(q)) return 10;
  return 0;
}
const SORTS = {
  name: (a, b) => a.name.localeCompare(b.name, I18N.locale),
  recent: (a, b) => b.lastLaunch - a.lastLaunch || a.name.localeCompare(b.name, I18N.locale),
  most: (a, b) => b.launches - a.launches || a.name.localeCompare(b.name, I18N.locale),
  added: (a, b) => b.added - a.added,
  time: (a, b) => b.playtime - a.playtime || a.name.localeCompare(b.name, I18N.locale),
};
const readyFirst = (a, b) => Number(isReady(b)) - Number(isReady(a)) || SORTS.name(a, b);

function inScope(a, scope) {
  if (scope === 'all' || scope === 'home' || scope === 'perf' || scope === 'ai' || scope === 'stats') return true;
  if (scope === 'fav') return a.fav;
  if (scope === 'recent') return a.lastLaunch > 0;
  if (scope.startsWith('src:')) return a.source === scope.slice(4);
  if (scope.startsWith('col:')) { const c = colById(scope.slice(4)); return !!c && (c.q ? window.Extras?.match(a, c.q) !== false : c.ids.includes(a.id)); }
  return a.category === scope;
}

function filtered() {
  const scope = store.settings.scope;
  const list = store.apps.filter((a) =>
    inScope(a, scope) &&
    (view.state === 'all' || (view.state === 'ready') === isReady(a)) &&
    (!view.tag || a.tags.includes(view.tag)) &&
    (!view.q || window.Extras?.match(a, view.q) !== false));
  const key = scope === 'recent' ? 'recent' : scope.startsWith('col:') ? (store.settings.colSort || 'manual') : (SORTS[store.settings.sort] ? store.settings.sort : 'name');
  if (key === 'manual') { const ids = colById(scope.slice(4))?.ids || []; list.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id)); } else list.sort(SORTS[key]);
  return scope === 'recent' ? list.slice(0, 30) : list;
}

/* ---------------- Navegação ---------------- */
const LIB_NAV = [
  { id: 'home', name: 'Início', icon: 'home' },
  { id: 'all', name: 'Todas as apps', icon: 'all' },
  { id: 'fav', name: 'Favoritas', icon: 'fav' },
  { id: 'recent', name: 'Recentes', icon: 'recent' },
];
// Vivem na barra de título, ao lado dos botões da janela.
const TOP_NAV = [
  { id: 'perf', name: 'Desempenho', icon: 'bolt' },
  { id: 'stats', name: 'Estatísticas', icon: 'chart' },
  { id: 'ai', name: 'Assistente', icon: 'spark' },
];
const SRC_NAV = Object.entries(SOURCES).map(([id, s]) => ({ id: `src:${id}`, name: s.name, icon: s.icon }));
const ALL_SCOPES = [...LIB_NAV, ...CATEGORIES, ...TOP_NAV, ...SRC_NAV];
const scopeInfo = (id) => allScopes().find((s) => s.id === id) || LIB_NAV[0];

function navItem(s, n, key) {
  const cur = store.settings.scope === s.id;
  return `<li><button data-scope="${s.id}" ${cur ? 'aria-current="page"' : ''} ${key ? `aria-keyshortcuts="Alt+${key}" title="${esc(s.name)} (Alt+${key})"` : `title="${esc(s.name)}"`}>
    ${svg(s.icon)}<span class="lbl">${esc(s.name)}</span>${n == null ? '' : `<span class="n" aria-label="${plural(n, 'app', 'apps')}">${n}</span>`}</button></li>`;
}
function renderNav() {
  const count = (id) => store.apps.reduce((n, a) => n + (inScope(a, id) ? 1 : 0), 0);
  let k = 0;
  $('#nav-lib').innerHTML = LIB_NAV.map((s) => navItem(s, s.id === 'home' ? null : count(s.id), ++k <= 9 ? k : 0)).join('');
  renderTop();
  $('#nav-cat').innerHTML = CATEGORIES.map((s) => navItem(s, count(s.id), ++k <= 9 ? k : 0)).join('');
  $('#nav-col').innerHTML = colScopes().map((s) => navItem(s, count(s.id), 0)).join('') + `<li><button class="nav-add" data-newcol>${svg('plus')}<span class="lbl">Nova coleção</span></button></li>`;
  $('#nav-src').innerHTML = SRC_NAV.map((s) => [s, count(s.id)]).filter(([, n]) => n > 0).map(([s, n]) => navItem(s, n, 0)).join('');
}

/* Botões de ferramentas na barra de título: ativo na secção atual e contador de atualizações. */
function renderTop() {
  const scope = store.settings.scope;
  for (const b of document.querySelectorAll('[data-top]')) {
    if (b.dataset.top === 'updates') continue;
    if (scope === b.dataset.top) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  }
  const n = store.updates.length;
  const badge = $('#tb-badge');
  badge.hidden = !n;
  badge.textContent = n > 99 ? '99+' : n;
  $('#tb-updates').setAttribute('aria-label', n ? `Atualizações: ${plural(n, 'pendente', 'pendentes')}` : 'Atualizações');
  $('#tb-updates').title = n ? `Atualizações (${n})` : 'Atualizações';
}
$('.tb-actions').addEventListener('click', (e) => {
  const b = e.target.closest('[data-top]');
  if (!b) return;
  if (b.dataset.top === 'updates') openUpdates(); else setScope(b.dataset.top);
});

function setRadio(groupSel, value) {
  for (const b of document.querySelectorAll(`${groupSel} [role="radio"]`)) {
    const on = b.dataset.v === String(value);
    b.setAttribute('aria-checked', on);
    b.tabIndex = on ? 0 : -1;
  }
}

/* ---------------- Cartões ---------------- */
function artHtml(a) {
  const cover = imgs.get(`${a.id}:art`);
  if (cover) return `<img class="cover" src="${cover}" alt="" decoding="async">`;
  const ico = imgs.get(`${a.id}:icon`);
  if (ico) return `<img class="ico" src="${ico}" alt="" decoding="async">`;
  // Sem imagem (ainda a carregar ou impossível de extrair): ícone da categoria, nunca um quadrado vazio.
  return `<span class="glyph" aria-hidden="true">${svg(CAT[a.category].icon)}</span>`;
}

function cardHtml(a) {
  const cat = CAT[a.category];
  const ok = isReady(a);
  const state = ok ? 'Pronta' : 'Por configurar';
  const upd = updateFor(a);
  const live = runningSet.has(a.id);
  const pills = (live ? '<span class="pill live">A correr</span>' : '') + (upd ? '<span class="pill upd">Atualização</span>' : '');
  return `<li class="card${ok ? '' : ' setup'}" data-id="${a.id}" draggable="true">
    <button class="open" tabindex="${a.id === activeId ? 0 : -1}" aria-keyshortcuts="Enter F E Delete Shift+F10"
      aria-label="${esc(a.name)}. ${esc(cat.name)}. ${SOURCES[a.source].name}. ${state}${a.fav ? '. Favorita' : ''}${upd ? '. Atualização disponível' : ''}${live ? '. A correr' : ''}${a.playtime >= 60 ? `. ${fmtTime(a.playtime)} de uso` : ''}" aria-describedby="d-${a.id}">
      <span class="art" style="--h:${cat.hue}">${artHtml(a)}${pills ? `<span class="pills">${pills}</span>` : ''}${ok ? '' : '<span class="badge">Configurar</span>'}</span>
      <span class="body">
        <span class="name">${esc(a.name)}</span>
        <span class="sub">${esc(cat.name)} · ${esc(SOURCES[a.source].name)}${a.playtime >= 60 ? ` · ${fmtTime(a.playtime)}` : ''}${a.x.rating ? ` · ★${a.x.rating}` : ''}${a.x.status ? ` · ${esc(window.Extras?.statusName(a.x.status) || '')}` : ''}</span>
        <span class="desc" id="d-${a.id}">${esc(a.desc)}</span>
      </span>
    </button>
    <span class="card-actions">
      <button class="icon-btn fav" tabindex="-1" data-act="fav" aria-pressed="${a.fav}" aria-label="Favorita: ${esc(a.name)}" title="Favorita (F)">${svg('fav')}</button>
      <button class="icon-btn more" tabindex="-1" data-act="menu" aria-haspopup="menu" aria-expanded="false" aria-label="Mais ações: ${esc(a.name)}" title="Mais ações">${svg('more')}</button>
    </span>
  </li>`;
}

/* ---------------- Início: carrossel de destaques + prateleiras ---------------- */
const fmtTime = (s) => {
  s = Math.round(s);
  if (s < 60) return s > 0 ? '< 1 min' : '';
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} min`;
  const h = Math.floor(m / 60);
  return h >= 100 ? `${h} h` : `${h} h ${String(m % 60).padStart(2, '0')} min`;
};
const fmtDate = (t) => (t ? new Date(t).toLocaleDateString(I18N.locale, { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
const updateFor = (a) => store.updates.find((u) => u.appId === a.id);
const motionReduced = () => store.settings.motion === 'reduce' || (store.settings.motion === 'auto' && matchMedia('(prefers-reduced-motion: reduce)').matches);

const sl = { i: 0, paused: false };

/* Destaques: o que está a correr, tem atualização, foi usado há pouco, tem mais horas ou é favorito. */
function featured() {
  const now = Date.now();
  const maxPlay = Math.max(0, ...store.apps.map((a) => a.playtime));
  const lastUsed = store.apps.reduce((m, a) => Math.max(m, a.lastLaunch), 0);
  const list = store.apps.filter(isReady).map((a) => {
    const upd = updateFor(a);
    const live = runningSet.has(a.id);
    const days = (now - a.lastLaunch) / 864e5;
    let score = Math.min(a.playtime / 3600, 100) * 8 + (a.fav ? 120 : 0) + (a.source === 'codenext' ? 40 : 0);
    score += imgs.has(`${a.id}:hero`) ? 90 : imgs.has(`${a.id}:art`) ? 50 : imgs.has(`${a.id}:icon`) ? 10 : 0;
    if (a.lastLaunch) score += Math.max(0, 200 - days * 20);
    if (upd) score += 300;
    if (live) score += 400;
    const why = live ? 'A correr agora' : upd ? 'Atualização disponível'
      : a.lastLaunch && a.lastLaunch === lastUsed && days < 7 ? 'Continuar'
      : maxPlay >= 600 && a.playtime === maxPlay ? 'Mais usada'
      : a.fav ? 'Favorita' : 'Em destaque';
    return { a, score, why };
  });
  return list.sort((x, y) => y.score - x.score).slice(0, 5);
}

/* Apps CodeNext → nome da pasta no site thecodenext.com/apps/<slug>/ */
const OFFICIAL_SLUGS = [[/^kelvio$/i, 'kelvio'], [/^vibri$/i, 'vibri'], [/^volttrix$/i, 'volttrix'], [/^(zyntra|flowdesk)$/i, 'zyntra'], [/^(serralharia ?civil|or[çc]amentos)$/i, 'app-orcamentos'], [/^games? ?hub$/i, 'game-hub'], [/^games? ?radar$/i, 'games-radar'], [/^boostora$/i, 'boostora'], [/^codenext ?launcher$/i, 'codenext-launcher'], [/^kings? ?hub$/i, 'kings-hub-app'], [/^fan ?control$/i, 'fan-control-app']];
const officialSlug = (a) => (a.source === 'codenext' ? OFFICIAL_SLUGS.find(([re]) => re.test(a.name.trim()))?.[1] : null) || null;
/* Jogos de outras lojas (Epic, Rockstar…) que também existem na Steam: ligam-se pelo nome e usam o mesmo material oficial. */
const STEAM_MEDIA = [[/^rocket league$/i, '252950'], [/^grand theft auto v enhanced$/i, '3240220'], [/^grand theft auto v( legacy)?$|^gta ?v$/i, '271590']];
const steamMap = new Map(); // app.id → número na Steam ('' = não existe)
const steamIdFor = (a) => (a.source === 'steam' ? a.appid : STEAM_MEDIA.find(([re]) => re.test(a.name.trim()))?.[1] || steamMap.get(a.id)) || '';
async function resolveSteamId(a) {
  const known = steamIdFor(a);
  if (known || steamMap.has(a.id) || a.source === 'steam' || !isGameApp(a) || NOT_A_GAME.test(a.name)) return known;
  steamMap.set(a.id, '');
  try { const id = await api.steamFind(a.name); if (id) steamMap.set(a.id, id); } catch { steamMap.delete(a.id); }
  return steamIdFor(a);
}
const cdnReq = new Set();
const trlReq = new Set();
/* Trailers curtos incluídos na app (ui/media): número do jogo ou slug CodeNext → ficheiro. */
let bundledTrailers = {};
fetch('media/index.json').then((r) => (r.ok ? r.json() : {})).then((j) => { bundledTrailers = j || {}; schedule(); }).catch(() => {});
const trailerFor = (a) => bundledTrailers[officialSlug(a)] || bundledTrailers[steamIdFor(a)] || imgs.get(`${a.id}:trl`) || '';
/* Banner, logótipo e capa oficiais (para jogos de outras lojas que existem na Steam). */
async function ensureCdnArt(a) {
  if (a.source === 'steam' || !store.settings.onlinePreviews || cdnReq.has(a.id)) return;
  const sid = await resolveSteamId(a);
  if (!sid || cdnReq.has(a.id)) return;
  cdnReq.add(a.id);
  api.cdnArt(sid).then((r) => {
    if (r.header) imgs.set(`${a.id}:art`, r.header);
    if (r.hero) imgs.set(`${a.id}:hero`, r.hero);
    if (r.logo) imgs.set(`${a.id}:logo`, r.logo);
    if (r.header || r.hero || r.logo) { refreshSlide(a.id); scheduleSoon(); }
  }).catch(() => cdnReq.delete(a.id));
}
const offReq = new Set();
const shots = new Map(); // id → capturas de ecrã (data URLs)
const shotsReq = new Set();
const prevReq = new Set();

/* Imagens do "filme" de um destaque: pré-visualização do utilizador, ou banner + capturas. */
function reelSources(a) {
  const prev = imgs.get(`${a.id}:prev`) || trailerFor(a) || (store.settings.onlinePreviews ? imgs.get(`${a.id}:off`) : '');
  if (prev && !motionReduced()) return { kind: 'prev', src: prev };
  const list = [];
  const hero = imgs.get(`${a.id}:hero`) || imgs.get(`${a.id}:art`);
  if (hero) list.push(hero);
  const art = imgs.get(`${a.id}:art`);
  if (art && art !== hero) list.push(art);
  if (store.settings.onlinePreviews) for (const x of shots.get(a.id) || []) list.push(x);
  return { kind: 'imgs', list: list.slice(0, 6) };
}

function reelHtml(a) {
  const r = reelSources(a);
  if (r.kind === 'prev') {
    const media = /^data:video|\.(mp4|webm)$/i.test(r.src)
      ? `<video class="r on" src="${r.src}" muted loop playsinline preload="metadata"></video>`
      : `<img class="r on" src="${r.src}" alt="" decoding="async">`;
    return `<div class="reel" data-reel="${a.id}">${media}</div>`;
  }
  if (!r.list.length) {
    const ico = imgs.get(`${a.id}:icon`);
    return `<div class="reel aura" data-reel="${a.id}" aria-hidden="true"><i></i><i></i><i></i>${ico ? `<img class="hero-ico" src="${ico}" alt="">` : ''}</div>`;
  }
  const seg = r.list.length > 1 ? `<span class="reel-seg" aria-hidden="true">${r.list.map((_, k) => `<i${k === 0 ? ' class="on"' : ''}></i>`).join('')}</span>` : '';
  return `<div class="reel" data-reel="${a.id}">${r.list.map((src, k) => `<img class="r${k === 0 ? ' on' : ''}" src="${src}" alt="" decoding="async" style="--kx:${k % 2 ? '1.6%' : '-1.6%'};--ky:${k % 3 ? '-1%' : '1%'}">`).join('')}${seg}</div>`;
}

/* Apps CodeNext: capturas oficiais do site viram o banner (cartões e destaque). */
const appShotsReq = new Set();
function ensureAppShots(a) {
  const slug = officialSlug(a);
  if (!slug || !store.settings.onlinePreviews || appShotsReq.has(a.id)) return;
  appShotsReq.add(a.id);
  api.appShots(slug).then((l) => {
    if (!l.length) return;
    shots.set(a.id, l);
    if (!a.art) imgs.set(`${a.id}:hero`, l[0]); // só no destaque: nos cartões fica o ícone
    refreshSlide(a.id);
    scheduleSoon();
  }).catch(() => appShotsReq.delete(a.id));
}

/* Pede (uma vez) o que falta a um destaque: ficheiro do utilizador, vídeo oficial, capturas e trailer. */
async function primeMedia(a) {
  if (a.preview && !imgs.has(`${a.id}:prev`) && !prevReq.has(a.id)) {
    prevReq.add(a.id);
    api.loadPreview(a.preview).then((d) => { imgs.set(`${a.id}:prev`, d); refreshReel(a.id); })
      .catch((e) => toast(`Pré-visualização de ${a.name}: ${e}`, { err: true }));
  }
  const slug = officialSlug(a);
  if (slug && !bundledTrailers[slug] && store.settings.onlinePreviews && !imgs.has(`${a.id}:off`) && !offReq.has(a.id)) {
    offReq.add(a.id);
    api.official(slug).then((d) => { if (d) { imgs.set(`${a.id}:off`, d); refreshReel(a.id); } }).catch(() => offReq.delete(a.id));
  }
  ensureAppShots(a);
  if (!store.settings.onlinePreviews) return;
  ensureCdnArt(a);
  const sid = await resolveSteamId(a);
  if (!sid) return;
  if (!shotsReq.has(a.id)) {
    shotsReq.add(a.id);
    api.shots(sid).then((l) => { if (l.length) { shots.set(a.id, l); refreshSlide(a.id); } }).catch(() => shotsReq.delete(a.id));
  }
  if (!bundledTrailers[sid] && !trlReq.has(a.id)) {
    trlReq.add(a.id);
    api.trailer(sid).then((d) => { if (d) { imgs.set(`${a.id}:trl`, d); refreshSlide(a.id); } }).catch(() => trlReq.delete(a.id));
  }
}

function refreshSlide(id) {
  const a = byId(id);
  const el = document.querySelector(`.slide[data-id="${CSS.escape(id)}"]`);
  if (!a || !el) { scheduleSoon(); return; }
  const i = [...document.querySelectorAll('#slides .slide')].indexOf(el);
  const n = document.querySelectorAll('#slides .slide').length;
  const tmp = document.createElement('div');
  tmp.innerHTML = slideHtml({ a, why: el.querySelector('.kicker')?.textContent || '' }, i, n);
  el.replaceWith(tmp.firstElementChild);
  resetReels();
  tintSlides();
}

function refreshReel(id) {
  const a = byId(id);
  const slide = document.querySelector(`.slide[data-id="${CSS.escape(id)}"]`);
  const old = slide?.querySelector('.reel');
  if (!a || !old) return;
  const tmp = document.createElement('div');
  tmp.innerHTML = reelHtml(a);
  old.replaceWith(tmp.firstElementChild);
  resetReels();
  tintSlides();
}

/* Volta cada "filme" ao primeiro plano; só o destaque visível reproduz vídeo. */
function resetReels() {
  document.querySelectorAll('#slides .slide').forEach((sd) => {
    const on = sd.classList.contains('on');
    sd.querySelectorAll('.reel .r').forEach((x, k) => x.classList.toggle('on', k === 0));
    sd.querySelectorAll('.reel-seg i').forEach((x, k) => x.classList.toggle('on', k === 0));
    sd.querySelectorAll('video').forEach((v) => { if (on && !sl.paused && !motionReduced()) v.play?.().catch(() => {}); else v.pause?.(); });
  });
}

setInterval(() => {
  const el = $('.slider');
  if (!el || sl.paused || motionReduced() || document.hidden || document.querySelector('dialog[open]')) return;
  const slide = el.querySelector('.slide.on');
  const rs = [...(slide?.querySelectorAll('.reel .r') || [])];
  if (rs.length < 2 || rs[0].tagName === 'VIDEO') return;
  const n = (rs.findIndex((x) => x.classList.contains('on')) + 1) % rs.length;
  rs.forEach((x, k) => x.classList.toggle('on', k === n));
  slide.querySelectorAll('.reel-seg i').forEach((x, k) => x.classList.toggle('on', k === n));
}, 2800);

function slideHtml({ a, why }, i, n) {
  const cat = CAT[a.category];
  const upd = updateFor(a);
  const on = i === sl.i;
  const logo = imgs.get(`${a.id}:logo`);
  return `<div class="slide${on ? ' on' : ''}" role="group" aria-roledescription="destaque" aria-label="${i + 1} de ${n}: ${esc(a.name)}" data-id="${a.id}" style="--h:${cat.hue}" ${on ? '' : 'inert aria-hidden="true"'}>
    ${reelHtml(a)}
    <div class="hero-body">
      <p class="kicker">${esc(why)}</p>
      ${logo ? `<img class="slide-logo" src="${logo}" alt=""><h2 class="sr-only">${esc(a.name)}</h2>` : `<h2>${esc(a.name)}</h2>`}
      <p class="d">${esc(a.desc || `${cat.name} · ${SOURCES[a.source].name}`)}</p>
      ${a.playtime >= 60 ? `<p class="stat-line">${svg('clock')}<span>${fmtTime(a.playtime)} de uso${a.sessions ? ` · ${plural(a.sessions, 'sessão', 'sessões')}` : ''}</span></p>` : ''}
      <div class="actions">
        <button class="btn primary" data-sl="open">${svg('play')}<span>${runningSet.has(a.id) ? 'A correr' : 'Abrir'}</span></button>
        ${upd ? `<button class="btn ghost" data-sl="upd">${svg('upd')}<span>Atualizar</span></button>` : ''}
        <button class="btn ghost" data-sl="fav" aria-pressed="${a.fav}">${svg('fav')}<span>${a.fav ? 'Favorita' : 'Favoritar'}</span></button>
        <button class="btn ghost icon" data-sl="det" aria-label="Detalhes de ${esc(a.name)}" title="Detalhes">${svg('info')}</button>
      </div>
    </div>
  </div>`;
}

function sliderHtml() {
  const f = featured();
  if (!f.length) return '';
  sl.i = Math.min(sl.i, f.length - 1);
  f.forEach((x) => primeMedia(x.a));
  return `<section class="hero slider${sl.paused ? ' paused' : ''}" aria-roledescription="carousel" aria-label="Apps em destaque">
    <div class="slides" id="slides" aria-live="off">${f.map((x, i) => slideHtml(x, i, f.length)).join('')}</div>
    ${f.length > 1 ? `<div class="sl-ctl">
      <button class="sl-btn" data-sl="prev" aria-label="Destaque anterior">${svg('chev_l')}</button>
      <div class="dots" role="group" aria-label="Escolher destaque">${f.map((x, i) => `<button class="dot" data-dot="${i}" aria-label="Destaque ${i + 1}: ${esc(x.a.name)}" ${i === sl.i ? 'aria-current="true"' : ''}></button>`).join('')}</div>
      <button class="sl-btn" data-sl="pause" aria-label="${sl.paused ? 'Retomar rotação automática' : 'Pausar rotação automática'}" aria-pressed="${sl.paused}">${svg(sl.paused ? 'play' : 'pause')}</button>
      <button class="sl-btn" data-sl="next" aria-label="Próximo destaque">${svg('chev_r')}</button>
    </div>` : ''}
  </section>`;
}

function slGo(i, manual = false) {
  const slides = [...document.querySelectorAll('#slides .slide')];
  if (!slides.length) return;
  sl.i = (i + slides.length) % slides.length;
  $('#slides').setAttribute('aria-live', manual ? 'polite' : 'off');
  slides.forEach((s, k) => {
    const on = k === sl.i;
    s.classList.toggle('on', on);
    s.toggleAttribute('inert', !on);
    if (on) s.removeAttribute('aria-hidden'); else s.setAttribute('aria-hidden', 'true');
  });
  document.querySelectorAll('.slider .dot').forEach((d, k) => (k === sl.i ? d.setAttribute('aria-current', 'true') : d.removeAttribute('aria-current')));
  resetReels();
}

function sliderClick(e) {
  const dot = e.target.closest('[data-dot]');
  if (dot) { slGo(Number(dot.dataset.dot), true); return true; }
  const b = e.target.closest('[data-sl]');
  if (!b) return false;
  const act = b.dataset.sl;
  if (act === 'prev') slGo(sl.i - 1, true);
  else if (act === 'next') slGo(sl.i + 1, true);
  else if (act === 'pause') {
    sl.paused = !sl.paused;
    $('.slider')?.classList.toggle('paused', sl.paused);
    document.querySelectorAll('#slides video').forEach((v) => { if (sl.paused) v.pause(); else if (v.closest('.slide')?.classList.contains('on')) v.play().catch(() => {}); });
    b.setAttribute('aria-pressed', sl.paused);
    b.setAttribute('aria-label', sl.paused ? 'Retomar rotação automática' : 'Pausar rotação automática');
    b.innerHTML = svg(sl.paused ? 'play' : 'pause');
  } else {
    const a = byId(b.closest('.slide')?.dataset.id);
    if (!a) return true;
    if (act === 'open') launchApp(a);
    else if (act === 'fav') toggleFav(a);
    else if (act === 'upd') updateApp(a);
    else if (act === 'det') openDetail(a);
  }
  return true;
}

setInterval(() => {
  const el = $('.slider');
  if (!el || sl.paused || motionReduced() || document.hidden || document.querySelector('dialog[open]') || el.matches(':hover') || el.contains(document.activeElement)) return;
  slGo(sl.i + 1);
}, 8000);

const domCache = new Map();
/* Cor dominante (viva) de uma imagem, para tingir o destaque. */
function domColor(src) {
  if (domCache.has(src)) return Promise.resolve(domCache.get(src));
  return new Promise((res) => {
    const im = new Image();
    im.onload = () => {
      let col = '';
      try {
        const c = document.createElement('canvas');
        c.width = c.height = 12;
        const x = c.getContext('2d', { willReadFrequently: true });
        x.drawImage(im, 0, 0, 12, 12);
        const d = x.getImageData(0, 0, 12, 12).data;
        let r = 0, g = 0, b = 0, w = 0;
        for (let i = 0; i < d.length; i += 4) {
          const mx = Math.max(d[i], d[i + 1], d[i + 2]), mn = Math.min(d[i], d[i + 1], d[i + 2]);
          const wt = (d[i + 3] / 255) * (0.15 + (mx - mn) / (mx || 1));
          r += d[i] * wt; g += d[i + 1] * wt; b += d[i + 2] * wt; w += wt;
        }
        if (w) col = `rgb(${Math.round(r / w)} ${Math.round(g / w)} ${Math.round(b / w)})`;
      } catch { /* imagem sem acesso aos pixels */ }
      domCache.set(src, col);
      res(col);
    };
    im.onerror = () => res('');
    im.src = src;
  });
}
function tintSlides() {
  for (const el of document.querySelectorAll('.slide')) {
    const src = el.querySelector('img')?.getAttribute('src');
    if (src) domColor(src).then((c) => { if (c) el.style.setProperty('--dom', c); });
  }
}

function shelfHtml(title, list, scope, id) {
  if (!list.length) return '';
  const total = scope ? store.apps.filter((a) => inScope(a, scope)).length : 0;
  return `<section class="shelf" aria-labelledby="sh-${id}">
    <div class="shelf-head"><h2 id="sh-${id}">${esc(title)}</h2>${scope ? `<button class="link" data-goto="${scope}">Ver tudo (${total})</button>` : ''}</div>
    <ul class="row" aria-label="${esc(title)}">${list.map(cardHtml).join('')}</ul>
  </section>`;
}

function renderHome() {
  const apps = store.apps;
  const recent = apps.filter((a) => a.lastLaunch).sort(SORTS.recent).slice(0, 14);
  const favs = apps.filter((a) => a.fav).sort(SORTS.name).slice(0, 14);
  const mostTime = apps.filter((a) => a.playtime >= 60).sort(SORTS.time).slice(0, 14);
  let html = '';
  if (!apps.length) {
    html = `<div class="welcome"><h2>Bem-vindo ao CodeNext Launcher</h2><p class="lead">Importa as apps e jogos já instalados (Steam, Epic Games, Microsoft Store, Menu Iniciar) ou adiciona as tuas.</p>
      <div class="actions"><button class="btn primary" data-goto-import>${svg('download')}<span>Importar apps</span></button></div></div>`;
  } else {
    html += sliderHtml();
    html += shelfHtml('Recentes', recent, 'recent', 'recent');
    html += shelfHtml('Mais tempo de uso', mostTime, null, 'time');
    html += shelfHtml('Favoritas', favs, 'fav', 'fav');
    for (const c of cols()) html += shelfHtml(c.name, c.ids.map(byId).filter(Boolean).slice(0, 14), `col:${c.id}`, `col-${c.id}`);
    for (const c of CATEGORIES) {
      const list = apps.filter((a) => a.category === c.id).sort(readyFirst).slice(0, 14);
      html += shelfHtml(c.name, list, c.id, c.id);
    }
  }
  $('#home-body').innerHTML = html;
  tintSlides();
  resetReels();
}

/* ---------------- Vista de lista/grelha ---------------- */
function renderChips() {
  const chips = [];
  if (view.state !== 'all') chips.push(['state', 'Estado', view.state === 'ready' ? 'Prontas' : 'Por configurar']);
  if (view.tag) chips.push(['tag', 'Etiqueta', view.tag]);
  if (view.q) chips.push(['q', L('Filtro', 'Filter'), view.q]);
  const el = $('#active-filters');
  el.hidden = !chips.length;
  el.innerHTML = chips.map(([k, l, v]) =>
    `<span class="chip">${l}: <b>${esc(v)}</b><button data-clear="${k}" aria-label="Remover filtro ${l}: ${esc(v)}">${svg('x')}</button></span>`).join('');
}

function renderTags() {
  const scope = store.settings.scope;
  const counts = new Map();
  for (const a of store.apps) if (inScope(a, scope)) for (const t of a.tags) counts.set(t, (counts.get(t) || 0) + 1);
  const sel = $('#f-tag');
  const tags = [...counts].sort((a, b) => a[0].localeCompare(b[0], I18N.locale));
  if (view.tag && !counts.has(view.tag)) view.tag = '';
  sel.innerHTML = `<option value="">Todas as etiquetas</option>` + tags.map(([t, n]) => `<option value="${esc(t)}">${esc(t)} (${n})</option>`).join('');
  sel.value = view.tag;
  sel.disabled = !tags.length;
}

let renderToken = 0;
function renderList() {
  const s = store.settings;
  setRadio('#f-state', view.state);
  setRadio('#f-view', s.layout);
  renderChips();
  renderTags();
  const inCol = inColScope();
  const manualOpt = $('#sort').querySelector('option[value="manual"]');
  manualOpt.hidden = !inCol;
  manualOpt.disabled = !inCol;
  $('#sort').value = inCol ? (s.colSort || 'manual') : (SORTS[s.sort] ? s.sort : 'name');
  $('#sort').disabled = s.scope === 'recent';
  $('#col-actions').hidden = !inCol;
  const info = scopeInfo(s.scope);
  $('#kicker').textContent = inCol ? 'Coleção' : CAT[s.scope] ? 'Categoria' : s.scope.startsWith('src:') ? 'Plataforma' : 'Biblioteca';
  $('#view-title').textContent = info.name;

  const list = filtered();
  const results = $('#results');
  results.className = `results ${s.layout}`;
  // Primeiro ecrã já; o resto em blocos, para a troca de secção ser instantânea.
  const token = ++renderToken;
  results.innerHTML = list.slice(0, 48).map(cardHtml).join('');
  const rest = list.slice(48);
  let pos = 0;
  const pump = () => {
    if (token !== renderToken) return;
    results.insertAdjacentHTML('beforeend', rest.slice(pos, pos + 60).map(cardHtml).join(''));
    pos += 60;
    if (pos < rest.length) requestAnimationFrame(pump);
  };
  if (rest.length) requestAnimationFrame(pump);
  results.hidden = !list.length;
  const pending = list.filter((a) => !isReady(a)).length;
  $('#count').textContent = plural(list.length, 'app', 'apps') + (pending ? ` · ${pending} por configurar` : '');

  const empty = $('#empty');
  empty.hidden = !!list.length;
  if (!list.length) {
    const filtersOn = view.state !== 'all' || view.tag || view.q;
    $('#empty-title').textContent = filtersOn ? 'Sem resultados' : 'Nada por aqui';
    $('#empty-text').textContent = filtersOn ? 'Nenhuma app corresponde aos filtros escolhidos.'
      : s.scope === 'fav' ? 'Marca apps com a estrela (ou a tecla F) para as teres sempre aqui.'
      : s.scope === 'recent' ? 'As apps que abrires aparecem aqui, da mais recente para a mais antiga.'
      : inCol ? L('Esta coleção está vazia. Usa o menu de uma app › "Adicionar a coleção…" ou arrasta uma app para aqui.', 'This collection is empty. Use an app\'s menu › "Add to collection…" or drag an app onto it.')
      : 'Ainda não há apps aqui. Usa "Importar apps" ou "Adicionar".';
    $('#btn-clear').hidden = !filtersOn;
  }
}

function render() {
  const scope = store.settings.scope;
  const main = $('#main');
  const hadFocus = main.contains(document.activeElement) && document.activeElement.classList.contains('open');
  const prevId = hadFocus ? document.activeElement.closest('.card')?.dataset.id : null;
  renderNav();
  const home = scope === 'home';
  const perf = scope === 'perf';
  const aiv = scope === 'ai';
  const stv = scope === 'stats';
  $('#statsview').hidden = !stv;
  $('#home').hidden = !home;
  $('#perfview').hidden = !perf;
  $('#aiview').hidden = !aiv;
  $('#listview').hidden = home || perf || aiv || stv;
  if (home) renderHome();
  else if (perf) { if (!$('#perfview').contains(document.activeElement)) renderPerf(); }
  else if (aiv) { if (!$('#aiview').contains(document.activeElement) && !ai.msgs.length) renderAi(); }
  else if (stv) { if (!$('#statsview').contains(document.activeElement)) renderStats(); }
  else renderList();
  // Garante exatamente uma app no percurso do Tab e devolve o foco se estava numa.
  const all = [...main.querySelectorAll('.card .open')];
  if (all.length) {
    if (!all.some((b) => b.tabIndex === 0)) all[0].tabIndex = 0;
    if (prevId) (all.find((b) => b.closest('.card').dataset.id === prevId) || all[0]).focus({ preventScroll: true });
  }
}

function applySettings() {
  const s = store.settings;
  applyTheme();
  root.style.setProperty('--scale', s.scale);
  root.classList.toggle('contrast', !!s.contrast);
  root.classList.toggle('compact', !!s.compact);
  root.classList.toggle('nodesc', !s.desc);
  root.classList.toggle('motion-reduce', s.motion === 'reduce');
  root.classList.toggle('motion-full', s.motion === 'full');
  setRadio('#s-scale', s.scale);
  setRadio('#s-motion', s.motion);
  setRadio('#s-lang', I18N.lang);
  for (const b of document.querySelectorAll('#s-theme [role="radio"]')) {
    b.setAttribute('aria-checked', b.dataset.v === s.theme);
    b.tabIndex = b.dataset.v === s.theme ? 0 : -1;
  }
  $('#s-contrast').checked = !!s.contrast;
  $('#s-compact').checked = !!s.compact;
  $('#s-desc').checked = !!s.desc;
  $('#s-confirm').checked = !!s.confirm;
  $('#s-close').checked = !!s.closeOnLaunch;
  $('#s-shots').checked = !!s.onlinePreviews;
  $('#s-autoupd').checked = s.autoUpdate !== false;
  $('#s-srvping').checked = s.serverPing !== false;
  $('#s-beta').checked = s.betaUpdates === true;
  $('#s-community').checked = s.communityBuilds === true;
  $('#s-tray').checked = s.closeToTray !== false;
  $('#s-ron').checked = s.readyOn === true;
  $('#s-rask').checked = s.readyAsk !== false;
  $('#s-rre').checked = s.readyReopen !== false;
  $('#s-rforce').checked = s.readyForce === true;
  paintReady();
  hkShow();
}

/* ---------------- Ações ---------------- */
/* Aplica o tema (ou o do sistema) e a cor de destaque como variáveis CSS. */
function applyTheme() {
  const s = store.settings;
  let id = s.theme;
  if (id === 'system') id = matchMedia('(prefers-color-scheme: light)').matches ? 'claro' : 'obsidian';
  const t = THEMES.find((x) => x.id === id) || THEMES[0];
  const vars = resolveTheme(t, s.accent || '');
  for (const [k, v] of Object.entries(vars)) { if (k.startsWith('--')) root.style.setProperty(k, v); }
  root.style.colorScheme = vars.colorScheme;
  root.dataset.theme = t.id;
  root.dataset.mode = vars.colorScheme;
  const pick = $('#s-accent');
  if (pick) pick.value = s.accent || vars['--accent'];
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = vars['--bg'];
}

/* Entrada escalonada dos cartões (só ao mudar de secção). */
function stagger(id) {
  const box = id === 'home' ? $('#home-body') : id === 'perf' || id === 'ai' || id === 'stats' ? null : $('#results');
  if (!box || motionReduced()) return;
  [...box.querySelectorAll('.card')].slice(0, 28).forEach((c, i) => c.style.setProperty('--i', i));
  box.classList.add('enter');
  clearTimeout(stagger.t);
  stagger.t = setTimeout(() => box.classList.remove('enter'), 900);
}

function setScope(id, focusTitle = false) {
  store.settings.scope = id;
  view.state = 'all';
  view.tag = '';
  view.q = '';
  activeId = null;
  persist();
  const go = () => {
    render();
    stagger(id);
    const tgt = id === 'home' ? $('#home') : id === 'perf' ? $('#perfview') : id === 'ai' ? $('#aiview') : id === 'stats' ? $('#statsview') : $('#view-title');
    tgt.scrollTo?.(0, 0);
    if (id === 'perf') enterPerf();
    if (id === 'ai') enterAi();
    if (focusTitle && id !== 'ai') (id === 'perf' ? $('#perf-title') || tgt : id === 'stats' ? $('#stats-title') || tgt : tgt).focus();
  };
  // Transição suave entre secções (API nativa do WebView2); sem ela, troca direta.
  if (document.startViewTransition && !motionReduced()) {
    // Uma transição interrompida por outra não é um erro: o ecrã novo já foi desenhado.
    const vt = document.startViewTransition(go);
    for (const k of ['ready', 'finished', 'updateCallbackDone']) vt[k]?.catch(() => {});
  } else go();
}

async function launchApp(a) {
  if (!isReady(a)) {
    toast(`"${a.name}" ainda não está configurada — indica onde está.`);
    openEdit(a);
    return;
  }
  if (!(await gameReadyPrep(a))) return;
  try {
    await (window.Extras ? Extras.launch(a) : api.launch(a.target));
    if (store.settings.closeOnLaunch) win?.minimize();
    toast(`A abrir ${a.name}…`);
    a.launches += 1;
    a.lastLaunch = Date.now();
    persist();
    schedule();
  } catch (e) {
    ready.set(a.id, false);
    schedule();
    toast(`${a.name}: ${e}`, { err: true, action: ['Editar', () => openEdit(a)] });
  }
}

function toggleFav(a) {
  a.fav = !a.fav;
  persist();
  render();
  focusCard(a.id);
  toast(a.fav ? `${a.name} adicionada às favoritas` : `${a.name} removida das favoritas`);
}

async function removeApp(a) {
  if (store.settings.confirm && !(await confirmDlg(`Remover ${a.name}?`, 'A app sai da biblioteca do Launcher. Nada é desinstalado do computador.'))) return;
  const idx = store.apps.indexOf(a);
  const key = a.target.toLowerCase();
  if (key && !store.ignored.includes(key)) store.ignored.push(key);
  const list = filtered();
  const next = list[list.indexOf(a) + 1] || list[list.indexOf(a) - 1];
  store.apps.splice(idx, 1);
  ready.delete(a.id);
  activeId = next?.id ?? null;
  queueWatch();
  persist();
  render();
  focusCard(activeId);
  toast(`${a.name} removida`, {
    action: ['Anular', () => { store.apps.splice(idx, 0, a); store.ignored = store.ignored.filter((k) => k !== key); activeId = a.id; persist(); refreshReady([a]); render(); focusCard(a.id); }],
  });
}

async function revealApp(a) {
  try { await api.reveal(a.target); } catch (e) { toast(String(e), { err: true }); }
}

/* ---------------- Importar (Steam, Epic, Menu Iniciar) ---------------- */
let importing = false;
async function doImport(silent = false) {
  if (importing) return;
  importing = true;
  const btn = $('#btn-import');
  btn.disabled = true;
  $('svg', btn).classList.add('spin');
  if (!silent) toast('A procurar apps e jogos instalados…');
  try {
    const found = await api.scan();
    const ignored = new Set(store.ignored);
    const byName = new Map(store.apps.map((a) => [norm(a.name), a]));
    const byTarget = new Set(store.apps.map((a) => a.target.toLowerCase()));
    const fresh = [];
    for (const f of found) {
      const key = norm(f.name);
      const old = byName.get(key);
      if (old) {
        // Apps CodeNext que tinham sido importadas como "Windows" ou "Minhas" (ex.: Kelvio, Game Hub) passam a CodeNext.
        const own = CODENEXT_APPS.find(([re]) => re.test(old.name));
        if (own && (old.source === 'windows' || old.source === 'user')) { old.source = 'codenext'; old.category = own[1]; }
        if (f.source === old.source || f.source === 'steam' || f.source === 'epic' || f.source === 'rockstar') {
          if (f.dir) old.dir = f.dir;
          if (f.appid) old.appid = f.appid;
          old.dlc = f.dlc || [];
          old.dlcNames = f.dlc_names || [];
        }
        if (f.art && !old.art) { old.art = f.art; old.hero = f.hero || ''; }
        if (f.logo && !old.logo) old.logo = f.logo;
        if (old.source === 'windows' && (f.source === 'steam' || f.source === 'epic' || f.source === 'rockstar')) { old.source = f.source; old.target = f.target; old.category = 'games'; old.icon = f.icon || old.icon; old.dir = f.dir || old.dir; }
        continue;
      }
      if (byTarget.has(f.target.toLowerCase()) || ignored.has(f.target.toLowerCase())) continue;
      let source = f.source;
      let category = f.is_game ? 'games' : guessCategory(f.name, source);
      const cn = CODENEXT_APPS.find(([re]) => re.test(f.name));
      if (cn) { source = 'codenext'; category = cn[1]; }
      const a = sanitizeApp({ id: uid(), name: f.name, target: f.target, category, source, art: f.art || '', hero: f.hero || '', logo: f.logo || '', icon: f.icon || '', dir: f.dir || '', appid: f.appid || '', dlc: f.dlc || [], dlcNames: f.dlc_names || [], added: Date.now() });
      byName.set(key, a);
      byTarget.add(f.target.toLowerCase());
      store.apps.push(a);
      fresh.push(a);
    }
    persist();
    await refreshReady();
    render();
    if (fresh.length) toast(silent ? `${plural(fresh.length, 'app nova encontrada', 'apps novas encontradas')}` : `${plural(fresh.length, 'app importada', 'apps importadas')}`);
    else if (!silent) toast('Já tens tudo importado');
    linkUpdates();
    queueWatch();
    await loadImages();
  } catch (e) {
    toast(`Não foi possível importar: ${e}`, { err: true });
  } finally {
    importing = false;
    btn.disabled = false;
    $('svg', btn).classList.remove('spin');
  }
}

/* ---------------- Teclado nas apps (grelha, lista e prateleiras) ---------------- */
function rowsOf() {
  if (store.settings.scope === 'home') return [...document.querySelectorAll('#home .row')].map((r) => [...r.children]);
  const rows = [];
  let top = null;
  for (const li of $('#results').children) {
    if (store.settings.layout === 'list' || li.offsetTop !== top) { rows.push([]); top = li.offsetTop; }
    rows.at(-1).push(li);
  }
  return rows;
}

function focusEl(li) {
  for (const b of document.querySelectorAll('#main .open[tabindex="0"]')) b.tabIndex = -1;
  const btn = li.querySelector('.open');
  btn.tabIndex = 0;
  activeId = li.dataset.id;
  btn.focus();
  li.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}
function focusCard(id) {
  const li = id && $(`#main .card[data-id="${CSS.escape(id)}"]`);
  if (li) focusEl(li); else (store.settings.scope === 'home' ? $('#home') : $('#results')).focus();
}

$('#main').addEventListener('keydown', (e) => {
  const li = e.target.closest('.card');
  if (!li || e.target.closest('.card-actions')) return;
  const a = byId(li.dataset.id);
  const rows = rowsOf();
  const r = rows.findIndex((row) => row.includes(li));
  const c = rows[r]?.indexOf(li) ?? 0;
  let to = null;
  switch (e.key) {
    case 'ArrowRight': to = rows[r]?.[c + 1]; break;
    case 'ArrowLeft': to = rows[r]?.[c - 1]; break;
    case 'ArrowDown': { const n = rows[r + 1]; to = n && n[Math.min(c, n.length - 1)]; break; }
    case 'ArrowUp': { const n = rows[r - 1]; to = n && n[Math.min(c, n.length - 1)]; break; }
    case 'Home': to = rows[r]?.[0]; break;
    case 'End': to = rows[r]?.at(-1); break;
    case 'f': case 'F': if (!e.ctrlKey && !e.altKey) { e.preventDefault(); toggleFav(a); } return;
    case 'e': case 'E': if (!e.ctrlKey && !e.altKey) { e.preventDefault(); openEdit(a); } return;
    case 'i': case 'I': if (!e.ctrlKey && !e.altKey) { e.preventDefault(); openDetail(a); } return;
    case 'Delete': e.preventDefault(); removeApp(a); return;
    case 'ContextMenu': e.preventDefault(); openMenu(a, li.querySelector('.more')); return;
    case 'F10': if (e.shiftKey) { e.preventDefault(); openMenu(a, li.querySelector('.more')); } return;
    default: return;
  }
  e.preventDefault();
  if (to) focusEl(to);
});

$('#main').addEventListener('click', (e) => {
  if (sliderClick(e)) return;
  const go = e.target.closest('[data-goto]');
  if (go) { setScope(go.dataset.goto, true); return; }
  if (e.target.closest('[data-goto-import]')) { doImport(); return; }
  const li = e.target.closest('.card');
  if (!li) return;
  const a = byId(li.dataset.id);
  const act = e.target.closest('[data-act]')?.dataset.act;
  if (act === 'fav') toggleFav(a);
  else if (act === 'menu') openMenu(a, e.target.closest('.more'));
  else if (e.target.closest('.open')) { activeId = a.id; launchApp(a); }
});

$('#main').addEventListener('contextmenu', (e) => {
  const li = e.target.closest('.card');
  if (!li) return;
  e.preventDefault();
  openMenu(byId(li.dataset.id), li.querySelector('.more'), { x: e.clientX, y: e.clientY });
});

$('#main').addEventListener('focusin', (e) => {
  const li = e.target.closest('.card');
  if (li && e.target.classList.contains('open')) {
    activeId = li.dataset.id;
    for (const b of document.querySelectorAll('#main .open[tabindex="0"]')) if (b !== e.target) b.tabIndex = -1;
    e.target.tabIndex = 0;
  }
});

/* ---------------- Menu de ações ---------------- */
const menu = $('#menu');
let menuApp = null;
let menuOpener = null;

function openMenu(a, opener, at) {
  menuApp = a;
  menuOpener = opener;
  menu.querySelector('[data-act="fav"] span').textContent = a.fav ? 'Tirar das favoritas' : 'Marcar como favorita';
  const col = curCol();
  const manual = manualCol();
  for (const [act, show] of [['uncol', !!col], ['mvup', manual], ['mvdn', manual]]) { const b = menu.querySelector(`[data-act="${act}"]`); b.hidden = !show; b.disabled = !show; }
  menu.querySelector('[data-act="reveal"]').disabled = isUri(a.target) && !/^[a-z]:[\\/]/i.test(a.target) || !isReady(a);
  menu.hidden = false;
  opener?.setAttribute('aria-expanded', 'true');
  const r = at ? { left: at.x, top: at.y, bottom: at.y, right: at.x } : opener.getBoundingClientRect();
  const w = menu.offsetWidth, h = menu.offsetHeight;
  const x = Math.min(window.innerWidth - w - 8, Math.max(8, at ? r.left : r.right - w));
  const y = r.bottom + 6 + h > window.innerHeight ? Math.max(8, r.top - h - 6) : r.bottom + 6;
  menu.style.left = `${x}px`;
  menu.style.top = `${y}px`;
  menu.querySelector('button:not([disabled])').focus();
}
function closeMenu(restore = true) {
  if (menu.hidden) return;
  menu.hidden = true;
  menuOpener?.setAttribute('aria-expanded', 'false');
  if (restore && menuApp) focusCard(menuApp.id);
}
menu.addEventListener('click', (e) => {
  const b = e.target.closest('[data-act]');
  if (!b || !menuApp) return;
  const a = menuApp;
  closeMenu(!['edit', 'info', 'col'].includes(b.dataset.act));
  ({ open: launchApp, fav: toggleFav, info: openDetail, edit: openEdit, reveal: revealApp, remove: removeApp, col: openColDlg, uncol: (x) => { const c = curCol(); if (c) { colToggle(c, x.id, false); toast(L(`${x.name} tirada de "${c.name}"`, `${x.name} removed from "${c.name}"`)); } }, mvup: (x) => colMove(x, -1), mvdn: (x) => colMove(x, 1) })[b.dataset.act](a);
});
menu.addEventListener('keydown', (e) => {
  const items = [...menu.querySelectorAll('button:not([disabled])')];
  const i = items.indexOf(document.activeElement);
  if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); items[(i - 1 + items.length) % items.length].focus(); }
  else if (e.key === 'Home') { e.preventDefault(); items[0].focus(); }
  else if (e.key === 'End') { e.preventDefault(); items.at(-1).focus(); }
  else if (e.key === 'Escape' || e.key === 'Tab') { e.preventDefault(); e.stopPropagation(); closeMenu(); }
});
document.addEventListener('pointerdown', (e) => { if (!menu.hidden && !menu.contains(e.target)) closeMenu(false); });
window.addEventListener('blur', () => closeMenu(false));

/* ---------------- Paleta de comandos (Ctrl+K) ---------------- */
const pal = $('#palette');
const palQ = $('#pal-q');
let palItems = [];
let palSel = 0;

function calc(src) {
  const s = src.replace(/\s+/g, '').replace(/,/g, '.').replace(/[×x]/gi, '*').replace(/÷/g, '/');
  let i = 0;
  const prim = () => {
    if (s[i] === '(') { i++; const v = add(); if (s[i] !== ')') throw 0; i++; return v; }
    if (s[i] === '-') { i++; return -prim(); }
    if (s[i] === '+') { i++; return prim(); }
    const m = /^(\d+\.?\d*|\.\d+)/.exec(s.slice(i));
    if (!m) throw 0;
    i += m[0].length;
    return parseFloat(m[0]);
  };
  const pow = () => { const b = prim(); if (s[i] === '^') { i++; return b ** pow(); } return b; };
  const mul = () => { let v = pow(); while (s[i] === '*' || s[i] === '/') { const o = s[i++]; const r = pow(); v = o === '*' ? v * r : v / r; } return v; };
  const add = () => { let v = mul(); while (s[i] === '+' || s[i] === '-') { const o = s[i++]; const r = mul(); v = o === '+' ? v + r : v - r; } return v; };
  const v = add();
  if (i !== s.length || !Number.isFinite(v)) throw 0;
  return v;
}

function commands() {
  const c = [
    { label: 'Importar apps instaladas', sub: 'Steam, Epic Games, Microsoft Store e Menu Iniciar', icon: 'download', run: () => doImport() },
    { label: 'Abrir o assistente', sub: 'Pergunta sobre as tuas apps e jogos', icon: 'spark', run: () => setScope('ai') },
    { label: 'Exportar biblioteca…', sub: 'Grava um ficheiro .json', icon: 'download', run: () => exportLibrary() },
    { label: 'Importar biblioteca…', sub: 'Lê um ficheiro exportado', icon: 'plus', run: () => importLibrary() },
    { label: 'Ver atualizações', sub: 'Apps (winget) e jogos Steam', icon: 'upd', run: () => openUpdates() },
    { label: 'Procurar atualizações agora', sub: 'Verifica apps e jogos', icon: 'refresh', run: () => { openUpdates(); checkUpdates(true, true); } },
    { label: 'Adicionar app…', sub: 'Ctrl N', icon: 'plus', run: () => openEdit() },
    { label: 'Opções e acessibilidade', sub: 'Tema, texto, contraste, atalhos', icon: 'gear', run: () => openSettings() },
  ];
  for (const s of allScopes()) c.push({ label: `Ir para ${s.name}`, sub: 'Navegar', icon: s.icon, run: () => setScope(s.id, true) });
  c.push({ label: 'Tema: seguir o sistema', sub: 'Claro ou escuro automático', icon: 'bolt', run: () => setSetting('theme', 'system') });
  for (const t of THEMES) c.push({ label: `Tema ${t.name}`, sub: 'Mudar o aspeto', icon: 'bolt', run: () => setSetting('theme', t.id) });
  return c;
}

function buildPalette() {
  const raw = palQ.value.trim();
  const q = norm(raw);
  const items = [];
  const add = (group, it) => items.push({ group, ...it });
  const appItem = (a) => ({ app: a, label: a.name, sub: `${CAT[a.category].name} · ${SOURCES[a.source].name}${isReady(a) ? '' : ' · Por configurar'}`, run: () => launchApp(a) });

  if (!q) {
    const rec = store.apps.filter((a) => a.lastLaunch).sort(SORTS.recent).slice(0, 5);
    const list = rec.length ? rec : store.apps.filter((a) => a.fav).slice(0, 5);
    list.forEach((a) => add(rec.length ? 'Recentes' : 'Favoritas', appItem(a)));
    commands().slice(0, 3).forEach((c) => add('Ações', c));
  } else {
    if (/[\d)]/.test(raw) && /[+\-*/^x×÷()]/i.test(raw) && /^[\d\s+\-*/^().,x×÷]+$/i.test(raw)) {
      try {
        const v = calc(raw);
        const txt = String(Math.round(v * 1e10) / 1e10);
        add('Calculadora', { label: txt, sub: `${raw} · Enter copia o resultado`, icon: 'calc', run: () => navigator.clipboard?.writeText(txt).then(() => toast(`${txt} copiado`)) });
      } catch { /* não é uma conta */ }
    }
    if (window.Extras?.palette(raw, add, appItem)) { palItems = items; palSel = 0; paintPalette(); return; }
    store.apps.map((a) => [score(a, q), a]).filter(([s]) => s > 0)
      .sort((x, y) => y[0] - x[0] || SORTS.name(x[1], y[1])).slice(0, 8)
      .forEach(([, a]) => add('Apps', appItem(a)));
    commands().filter((c) => norm(c.label).includes(q)).slice(0, 5).forEach((c) => add('Ações', c));
    const looksUrl = /^(https?:\/\/|www\.)\S+$/i.test(raw) || /^[\w-]+(\.[\w-]+)+(\/\S*)?$/.test(raw);
    const looksPath = /^[a-z]:[\\/]/i.test(raw) || /^\\\\/.test(raw);
    if (looksUrl) add('Abrir', { label: raw, sub: 'Abrir no browser', icon: 'globe', run: () => api.launch(/^https?:/i.test(raw) ? raw : `https://${raw}`).catch((e) => toast(String(e), { err: true })) });
    if (looksPath) add('Abrir', { label: raw, sub: 'Abrir caminho', icon: 'play', run: () => api.launch(raw).catch((e) => toast(String(e), { err: true })) });
    add('Web', { label: `Pesquisar na web: ${raw}`, sub: 'Enter abre no browser', icon: 'search', run: () => api.launch(`https://www.google.com/search?q=${encodeURIComponent(raw)}`) });
  }
  palItems = items;
  palSel = Math.min(palSel, Math.max(0, items.length - 1));
  paintPalette();
}

function palIcon(it) {
  if (!it.app) return `<span class="pal-ico cmd">${svg(it.icon)}</span>`;
  const a = it.app;
  const im = imgs.get(`${a.id}:icon`) || imgs.get(`${a.id}:art`);
  return `<span class="pal-ico" style="--h:${CAT[a.category].hue}">${im ? `<img src="${im}" alt="">` : esc(initials(a.name))}</span>`;
}

function paintPalette() {
  let last = '';
  let html = '';
  palItems.forEach((it, i) => {
    if (it.group !== last) { html += `<li class="pal-group" role="presentation">${esc(it.group)}</li>`; last = it.group; }
    html += `<li class="pal-item" role="option" id="pal-${i}" data-i="${i}" aria-selected="${i === palSel}">${palIcon(it)}<span class="pal-txt"><b>${esc(it.label)}</b><span>${esc(it.sub || '')}</span></span></li>`;
  });
  $('#pal-list').innerHTML = html || '<li class="pal-group" role="presentation">Sem resultados</li>';
  palQ.setAttribute('aria-activedescendant', palItems.length ? `pal-${palSel}` : '');
  $(`#pal-${palSel}`)?.scrollIntoView({ block: 'nearest' });
}

function runPalette(i) {
  const it = palItems[i];
  if (!it) return;
  pal.close();
  it.run();
}
function openPalette() {
  if (pal.open) return;
  palQ.value = '';
  palSel = 0;
  buildPalette();
  pal.showModal();
  palQ.focus();
}
palQ.addEventListener('input', () => { palSel = 0; buildPalette(); });
palQ.addEventListener('keydown', (e) => {
  if (e.key === 'ArrowDown') { e.preventDefault(); palSel = (palSel + 1) % Math.max(1, palItems.length); paintPalette(); }
  else if (e.key === 'ArrowUp') { e.preventDefault(); palSel = (palSel - 1 + palItems.length) % Math.max(1, palItems.length); paintPalette(); }
  else if (e.key === 'Enter') { e.preventDefault(); runPalette(palSel); }
});
$('#pal-list').addEventListener('click', (e) => { const li = e.target.closest('[data-i]'); if (li) runPalette(Number(li.dataset.i)); });
$('#pal-list').addEventListener('mousemove', (e) => {
  const li = e.target.closest('[data-i]');
  if (li && Number(li.dataset.i) !== palSel) { palSel = Number(li.dataset.i); paintPalette(); }
});
pal.addEventListener('click', (e) => { if (e.target === pal) pal.close(); });
$('#btn-palette').addEventListener('click', openPalette);

/* ---------------- Adicionar / editar ---------------- */
const dlgEdit = $('#dlg-edit');
const formEdit = $('#form-edit');
let editing = null;
$('[name="category"]', formEdit).innerHTML = CATEGORIES.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join('');

function openEdit(a = null) {
  editing = a;
  const f = formEdit.elements;
  const scope = store.settings.scope;
  $('#edit-kicker').textContent = a ? 'Editar' : 'Nova app';
  $('#edit-title').textContent = a ? a.name : 'Adicionar app';
  f.name.value = a?.name ?? '';
  f.target.value = a?.target ?? '';
  f.category.value = a?.category ?? (CAT[scope] ? scope : 'tools');
  f.tags.value = a?.tags.join(', ') ?? '';
  f.desc.value = a?.desc ?? '';
  f.preview.value = a?.preview ?? '';
  f.fav.checked = a?.fav ?? scope === 'fav';
  $('#edit-error').textContent = a && !isReady(a) ? 'O caminho atual não foi encontrado nesta máquina.' : '';
  f.name.removeAttribute('aria-invalid');
  dlgEdit.returnValue = '';
  dlgEdit.showModal();
  (a && !isReady(a) ? f.target : f.name).focus();
}
$('#btn-browse').addEventListener('click', async () => {
  try {
    const p = await api.browse();
    if (!p) return;
    const f = formEdit.elements;
    f.target.value = p;
    if (!f.name.value.trim()) f.name.value = p.split(/[\\/]/).pop().replace(/\.[^.]+$/, '');
    f.target.focus();
  } catch (e) { toast(String(e), { err: true }); }
});
$('#btn-browse-prev').addEventListener('click', async () => {
  try { const p = await api.browsePreview(); if (p) { formEdit.elements.preview.value = p; formEdit.elements.preview.focus(); } } catch (e) { toast(String(e), { err: true }); }
});
formEdit.addEventListener('submit', (e) => {
  if (e.submitter?.value !== 'save') return;
  const f = formEdit.elements;
  const name = f.name.value.trim();
  if (!name) {
    e.preventDefault();
    f.name.setAttribute('aria-invalid', 'true');
    $('#edit-error').textContent = 'Indica um nome para a app.';
    f.name.focus();
    return;
  }
  const data = {
    name,
    target: f.target.value.trim().replace(/^"(.*)"$/, '$1'),
    category: f.category.value,
    tags: f.tags.value.split(',').map((t) => t.trim()).filter(Boolean).slice(0, 8),
    desc: f.desc.value.trim(),
    preview: f.preview.value.trim().replace(/^"(.*)"$/, '$1'),
    fav: f.fav.checked,
  };
  let a = editing;
  if (a) { if (a.target !== data.target) { a.art = ''; a.hero = ''; imgs.delete(`${a.id}:icon`); imgs.delete(`${a.id}:art`); } Object.assign(a, data); }
  else { a = sanitizeApp({ ...data, id: uid(), source: 'user', added: Date.now() }); store.apps.push(a); }
  imgs.delete(`${a.id}:prev`);
  prevReq.delete(a.id);
  activeId = a.id;
  persist();
  queueWatch();
  refreshReady([a]).then(() => { focusCard(a.id); loadImages([a]); });
  toast(editing ? `${a.name} atualizada` : `${a.name} adicionada`);
});
dlgEdit.addEventListener('close', () => { if (dlgEdit.returnValue !== 'save' && editing) focusCard(editing.id); });

/* ---------------- Confirmação ---------------- */
function confirmDlg(title, text) {
  const d = $('#dlg-confirm');
  $('#confirm-title').textContent = title;
  $('#confirm-text').textContent = text;
  d.returnValue = '';
  d.showModal();
  return new Promise((res) => d.addEventListener('close', () => res(d.returnValue === 'ok'), { once: true }));
}

/* ---------------- Opções ---------------- */
const dlgSet = $('#dlg-settings');
const SM_TABS = ['look', 'access', 'general', 'ready', 'auto', 'keys', 'about'];
function setTab(id) {
  if (!SM_TABS.includes(id)) id = 'look';
  for (const t of SM_TABS) {
    const on = t === id;
    const tab = $(`#tab-${t}`);
    tab.setAttribute('aria-selected', on);
    tab.tabIndex = on ? 0 : -1;
    $(`#pane-${t}`).hidden = !on;
  }
  store.settings.tab = id;
  $('.sm-main').scrollTo?.(0, 0);
}
async function updateAbout() {
  let v = selfUpd.version || '1.2.0';
  try { v = await api.version(); selfUpd.version = v; } catch { /* sem versão */ }
  $('#sm-ver').textContent = `CodeNext Launcher v${v}`;
  const total = store.apps.reduce((n, a) => n + a.playtime, 0);
  const rows = [
    ['Versão', v],
    ['Apps na biblioteca', store.apps.length],
    ['Jogos', store.apps.filter((a) => a.source === 'steam' || a.source === 'epic' || a.category === 'games').length],
    ['Tempo de uso registado', fmtTime(total) || '—'],
    ['Atualizações pendentes', store.updates.length],
  ];
  $('#about-stats').innerHTML = rows.map(([k, x]) => `<div><dt>${k}</dt><dd>${x}</dd></div>`).join('');
  paintSelfUpd();
  paintServer();
}
function openSettings(tab) {
  setTab(tab || store.settings.tab || 'look');
  updateAbout();
  if (!dlgSet.open) dlgSet.showModal();
}
$('#sm-tabs').addEventListener('click', (e) => { const b = e.target.closest('[data-tab]'); if (b) setTab(b.dataset.tab); });
$('#sm-tabs').addEventListener('keydown', (e) => {
  const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key];
  if (d == null && e.key !== 'Home' && e.key !== 'End') return;
  e.preventDefault();
  const i = SM_TABS.indexOf(document.activeElement.dataset.tab);
  const n = e.key === 'Home' ? 0 : e.key === 'End' ? SM_TABS.length - 1 : (i + d + SM_TABS.length) % SM_TABS.length;
  setTab(SM_TABS[n]);
  $(`#tab-${SM_TABS[n]}`).focus();
});
dlgSet.addEventListener('click', (e) => { if (e.target === dlgSet) dlgSet.close(); });
$('#sm-import').addEventListener('click', () => { dlgSet.close(); doImport(); });
$('#sm-updates').addEventListener('click', () => { dlgSet.close(); openUpdates(); checkUpdates(true, true); });
$('#btn-settings').addEventListener('click', () => openSettings());
const themeBtn = (t) => {
  const r = t.id === 'system' ? null : resolveTheme(t);
  const sw = r ? `style="--tb:${r['--bg']};--ts:${r['--s2']};--ta:${r['--accent']}"` : 'style="--tb:linear-gradient(90deg,#111115 50%,#f2f4f8 50%);--ts:#6366f1;--ta:#3b45b8"';
  return `<button type="button" role="radio" class="theme" data-v="${t.id}" ${sw}><span class="sw" aria-hidden="true"><i class="sw-s"></i><i class="sw-a"></i></span>${t.name}</button>`;
};
$('#s-theme').innerHTML =
  `<div class="theme-grid">${themeBtn(SYSTEM_THEME)}</div>` +
  Object.entries(THEME_GROUPS).map(([g, label]) => `<p class="theme-group">${label}</p><div class="theme-grid">${THEMES.filter((t) => t.g === g).map(themeBtn).join('')}</div>`).join('');

function bindRadio(sel, fn) {
  const g = $(sel);
  g.addEventListener('click', (e) => { const b = e.target.closest('[role="radio"]'); if (b) fn(b.dataset.v); });
  g.addEventListener('keydown', (e) => {
    const items = [...g.querySelectorAll('[role="radio"]')];
    const i = items.indexOf(document.activeElement);
    const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (d == null || i < 0) return;
    e.preventDefault();
    const n = items[(i + d + items.length) % items.length];
    fn(n.dataset.v);
    n.focus();
  });
}
function setSetting(k, v) {
  if (k === 'theme' || k === 'accent') {
    // Mistura suave das cores ao trocar de tema.
    root.classList.add('theming');
    clearTimeout(setSetting.t);
    setSetting.t = setTimeout(() => root.classList.remove('theming'), 380);
  }
  store.settings[k] = v;
  persist();
  applySettings();
  render();
}
bindRadio('#s-theme', (v) => setSetting('theme', v));
$('#s-accent').addEventListener('input', (e) => {
  store.settings.accent = e.target.value;
  persist();
  applyTheme();
});
$('#s-accent-reset').addEventListener('click', () => setSetting('accent', ''));
matchMedia('(prefers-color-scheme: light)').addEventListener?.('change', () => { if (store.settings.theme === 'system') { applyTheme(); } });
bindRadio('#s-scale', (v) => setSetting('scale', v));
bindRadio('#s-motion', (v) => setSetting('motion', v));
bindRadio('#s-lang', (v) => I18N.setLang(v));
for (const [id, k] of [['#s-contrast', 'contrast'], ['#s-compact', 'compact'], ['#s-desc', 'desc'], ['#s-confirm', 'confirm'], ['#s-close', 'closeOnLaunch'], ['#s-shots', 'onlinePreviews'], ['#s-autoupd', 'autoUpdate'], ['#s-srvping', 'serverPing'], ['#s-beta', 'betaUpdates'], ['#s-community', 'communityBuilds'], ['#s-tray', 'closeToTray'], ['#s-ron', 'readyOn'], ['#s-rask', 'readyAsk'], ['#s-rre', 'readyReopen'], ['#s-rforce', 'readyForce']]) {
  $(id).addEventListener('change', async (e) => {
    const box = e.target;
    // Builds da comunidade são binários de terceiros: só se ligam depois de a pessoa perceber isso.
    if (k === 'communityBuilds' && box.checked && !(await confirmDlg('Receber builds da comunidade?', 'São versões do Launcher feitas por pessoas da comunidade a partir do código aberto, não pela CodeNext. Cada uma é analisada e aprovada antes de ser listada, mas isso não é uma garantia de que é segura. Só ligues se confias em quem as faz.'))) {
      box.checked = false;
      return;
    }
    setSetting(k, box.checked);
    if (k === 'betaUpdates' || k === 'communityBuilds') { checkSelfUpdate(false); checkUpdates(false, false); }
  });
}
$('#btn-reset').addEventListener('click', async () => {
  dlgSet.close();
  if (!(await confirmDlg('Repor a biblioteca?', 'As apps adicionadas por ti e as estatísticas de uso são apagadas e as apps instaladas são importadas de novo. As opções mantêm-se.'))) return;
  store.apps = seedApps();
  store.ignored = [];
  store.updates = [];
  ready.clear();
  imgs.clear();
  persist();
  await refreshReady();
  setScope('home');
  doImport(true);
});

/* ---------------- Filtros e navegação ---------------- */
bindRadio('#f-state', (v) => { view.state = v; render(); });
bindRadio('#f-view', (v) => { store.settings.layout = v; persist(); render(); });
$('#f-tag').addEventListener('change', (e) => { view.tag = e.target.value; render(); });
$('#sort').addEventListener('change', (e) => { if (inColScope()) store.settings.colSort = e.target.value; else store.settings.sort = e.target.value; persist(); render(); });
$('.sidebar').addEventListener('click', (e) => {
  const b = e.target.closest('[data-scope]');
  if (b) setScope(b.dataset.scope);
});
$('#btn-add').addEventListener('click', () => openEdit());
$('#btn-site').addEventListener('click', () => api.launch('https://www.thecodenext.com').catch((e) => toast(String(e), { err: true })));
$('#btn-import').addEventListener('click', () => doImport());
$('#active-filters').addEventListener('click', (e) => {
  const k = e.target.closest('[data-clear]')?.dataset.clear;
  if (!k) return;
  view[k] = k === 'state' ? 'all' : '';
  render();
});
$('#btn-clear').addEventListener('click', () => { view.state = 'all'; view.tag = ''; view.q = ''; render(); });

/* ---------------- Atalhos globais ---------------- */
document.addEventListener('keydown', (e) => {
  if (document.querySelector('dialog[open]')) return;
  const typing = e.target.matches('input, select, textarea');
  if ((e.ctrlKey && e.key.toLowerCase() === 'k') || (e.key === '/' && !typing)) { e.preventDefault(); openPalette(); return; }
  if (e.ctrlKey && e.key.toLowerCase() === 'n') { e.preventDefault(); openEdit(); return; }
  if (e.ctrlKey && e.key === ',') { e.preventDefault(); openSettings(); return; }
  if (e.altKey && /^[1-9]$/.test(e.key)) {
    const s = ALL_SCOPES[Number(e.key) - 1];
    if (s) { e.preventDefault(); setScope(s.id, true); }
    return;
  }
  if (e.key === 'Escape' && !menu.hidden) closeMenu();
});

/* ---------------- Janela ---------------- */
if (win) {
  $('#btn-min').addEventListener('click', () => win.minimize());
  $('#btn-max').addEventListener('click', () => win.toggleMaximize());
  $('#btn-close').addEventListener('click', () => {
    if (store.settings.closeToTray !== false && !store.settings.trayHint) {
      store.settings.trayHint = true;
      persist();
      toast(L('O Launcher continua na bandeja do sistema. Para sair, usa o ícone da bandeja › Sair.', 'The Launcher keeps running in the system tray. To quit, use the tray icon › Quit.'));
      setTimeout(() => win.close(), 2200);
    } else win.close();
  });
} else {
  for (const id of ['#btn-min', '#btn-max', '#btn-close']) $(id).hidden = true;
}
let lastCheck = 0;
window.addEventListener('focus', () => { if (Date.now() - lastCheck > 5000) { lastCheck = Date.now(); refreshReady(); } });

/* ---------------- Avisos ---------------- */
function toast(text, { err = false, action = null } = {}) {
  const box = $('#toasts');
  const t = document.createElement('div');
  t.className = `toast${err ? ' err' : ''}`;
  t.append(text);
  if (action) {
    const b = document.createElement('button');
    b.textContent = action[0];
    b.addEventListener('click', () => { t.remove(); action[1](); });
    t.append(b);
  }
  box.append(t);
  while (box.children.length > 3) box.firstChild.remove();
  setTimeout(() => t.remove(), action ? 7000 : 3200);
}

/* ---------------- Atualizações (Steam + winget) ---------------- */
let checking = false;
const updating = new Set();

function linkUpdates() {
  for (const u of store.updates) {
    if (u.kind === 'steam') { u.appId = store.apps.find((a) => a.source === 'steam' && a.appid === u.id)?.id; continue; }
    const nn = norm(u.name);
    u.appId = store.apps.find((a) => {
      if (a.source === 'steam') return false;
      const an = norm(a.name);
      return an === nn || (an.length >= 5 && nn.includes(an)) || (nn.length >= 5 && an.includes(nn));
    })?.id;
  }
}

async function checkUpdates(manual = false, withWinget = true) {
  if (checking) return;
  checking = true;
  const btn = $('#btn-upd-check');
  btn.disabled = true;
  $('svg', btn)?.classList.add('spin');
  try {
    const res = await api.updates(withWinget);
    const oldWinget = withWinget ? [] : store.updates.filter((u) => u.kind === 'winget');
    store.updates = [...res, ...oldWinget];
    if (withWinget) store.updatesAt = Date.now();
    linkUpdates();
    persist();
    render();
    paintUpdates();
    if (manual) toast(store.updates.length ? plural(store.updates.length, 'atualização disponível', 'atualizações disponíveis') : 'Tudo atualizado');
  } catch (e) {
    if (manual) toast(`Não foi possível procurar atualizações: ${e}`, { err: true });
  } finally {
    checking = false;
    btn.disabled = false;
    $('svg', btn)?.classList.remove('spin');
  }
}

async function applyUpdate(u) {
  if (!u || updating.has(u)) return;
  if (u.kind === 'steam') {
    try { await api.launch(`steam://install/${u.id}`); toast(`A Steam vai atualizar ${u.name}`); }
    catch (e) { toast(`${u.name}: ${e}`, { err: true }); }
    return;
  }
  updating.add(u);
  paintUpdates();
  toast(`A atualizar ${u.name}…`);
  try {
    if (u.kind === 'codenext') await api.cnUpdate(u.id); else await api.upgrade(u.id);
    store.updates = store.updates.filter((x) => x !== u);
    persist();
    toast(`${u.name} atualizada`);
    render();
  } catch (e) {
    toast(`${u.name}: ${e}`, { err: true });
  } finally {
    updating.delete(u);
    paintUpdates();
  }
}
function updateApp(a) {
  const u = updateFor(a);
  if (u) applyUpdate(u); else toast('Esta app já está atualizada');
}

const dlgUpd = $('#dlg-updates');
function paintUpdates() {
  const ups = store.updates;
  $('#upd-sub').textContent = ups.length ? plural(ups.length, 'atualização disponível', 'atualizações disponíveis') : 'Está tudo atualizado.';
  $('#upd-when').textContent = store.updatesAt
    ? `Apps verificadas (winget e CodeNext) em ${new Date(store.updatesAt).toLocaleString(I18N.locale, { dateStyle: 'short', timeStyle: 'short' })}. Jogos Steam verificados ao abrir.`
    : 'Ainda sem verificação.';
  $('#upd-list').innerHTML = ups.map((u, i) => {
    const a = u.appId ? byId(u.appId) : null;
    const busy = updating.has(u);
    const ico = a && (imgs.get(`${a.id}:icon`) || imgs.get(`${a.id}:art`));
    return `<li class="upd-row">
      <span class="pal-ico" style="--h:${a ? CAT[a.category].hue : 230}">${ico ? `<img src="${ico}" alt="">` : esc(initials(u.name))}</span>
      <span class="pal-txt"><b>${esc(u.name)}</b><span>${u.kind === 'steam' ? 'Steam · atualização pendente' : `${esc(u.from || '?')} → ${esc(u.to)} · ${u.kind === 'codenext' ? 'CodeNext' : 'winget'}`}</span></span>
      <button class="btn ghost small" data-upd="${i}" ${busy ? 'disabled' : ''}>${svg('upd')}<span>${busy ? 'A atualizar…' : 'Atualizar'}</span></button>
    </li>`;
  }).join('');
  $('#btn-upd-all').disabled = !ups.length || ups.every((u) => updating.has(u));
}
$('#upd-list').addEventListener('click', (e) => { const b = e.target.closest('[data-upd]'); if (b) applyUpdate(store.updates[Number(b.dataset.upd)]); });
$('#btn-upd-check').addEventListener('click', () => checkUpdates(true, true));
$('#btn-upd-all').addEventListener('click', async () => {
  for (const u of [...store.updates]) await applyUpdate(u);
});
function openUpdates() { paintUpdates(); dlgUpd.showModal(); }

/* ---------------- Detalhes: tempo de uso, atualização, DLC ---------------- */
const dlgDet = $('#dlg-detail');
const dlcCache = new Map();
let detailApp = null;

function dlcHtml(a, info) {
  const n = a.source === 'epic' ? a.dlcNames.length : a.dlc.length;
  if (!n) return `<p class="lead small">Sem DLC instalados${info?.total ? ` (existem ${info.total} para este jogo)` : ''}.</p>`;
  const names = a.source === 'epic' ? a.dlcNames : (info?.installed || []).map((d) => d.name);
  const more = n - names.length;
  return `<p class="lead small"><b>${plural(n, 'DLC instalado', 'DLC instalados')}</b>${info?.total ? L(` de ${info.total} disponíveis`, ` of ${info.total} available`) : ''}.</p>
    ${names.length ? `<ul class="dlc-list">${names.map((x) => `<li>${esc(x)}</li>`).join('')}${more > 0 ? `<li class="more">e mais ${more}…</li>` : ''}</ul>` : '<p class="lead small">A obter os nomes…</p>'}`;
}

async function openDetail(a) {
  detailApp = a;
  const cat = CAT[a.category];
  const upd = updateFor(a);
  const game = a.source === 'steam' || a.source === 'epic';
  const cover = imgs.get(`${a.id}:hero`) || imgs.get(`${a.id}:art`);
  const ico = imgs.get(`${a.id}:icon`);
  $('#detail-body').innerHTML = `
    <div class="det-head" style="--h:${cat.hue}">
      ${cover ? `<img class="det-bg" src="${cover}" alt="">` : ''}
      <span class="det-ico${ico ? '' : ' fill'}">${ico ? `<img src="${ico}" alt="">` : imgs.get(`${a.id}:art`) ? `<img src="${imgs.get(`${a.id}:art`)}" alt="">` : esc(initials(a.name))}</span>
      <div><p class="kicker">${esc(cat.name)} · ${esc(SOURCES[a.source].name)}</p><h2 id="det-title">${esc(a.name)}</h2>${runningSet.has(a.id) ? '<span class="pill live">A correr</span>' : ''}</div>
    </div>
    <dl class="stats">
      <div><dt>Tempo de uso</dt><dd>${fmtTime(a.playtime) || '—'}</dd></div>
      <div><dt>Sessões</dt><dd>${a.sessions || '—'}</dd></div>
      <div><dt>Aberta no Launcher</dt><dd>${a.launches ? `${a.launches}×` : '—'}</dd></div>
      <div><dt>Último uso</dt><dd>${fmtDate(a.lastLaunch)}</dd></div>
    </dl>
    ${upd ? `<div class="upd-banner"><span>${svg('upd')} <b>Atualização disponível</b>${upd.kind === 'winget' ? ` · ${esc(upd.from || '?')} → ${esc(upd.to)}` : ' · pendente na Steam'}</span><button class="btn primary small" data-d="upd">Atualizar</button></div>` : `<p class="lead small ok-line">Sem atualizações pendentes.</p>`}
    <p class="path" title="${esc(a.target)}">${esc(a.target || 'Sem caminho definido')}</p>
    ${game ? `<h3 class="sub-h">DLC</h3><div id="dlc-box">${a.source === 'epic' ? dlcHtml(a) : a.dlc.length ? '<p class="lead small">A obter os nomes…</p>' : dlcHtml(a, dlcCache.get(a.appid))}</div>` : ''}`;
  dlgDet.showModal();
  if (a.source === 'steam' && a.appid && a.dlc.length) {
    const cached = dlcCache.get(a.appid);
    if (cached) { $('#dlc-box').innerHTML = dlcHtml(a, cached); return; }
    try {
      const info = await api.dlc(a.appid, a.dlc);
      dlcCache.set(a.appid, info);
      if (detailApp === a && dlgDet.open) $('#dlc-box').innerHTML = dlcHtml(a, info);
    } catch {
      if (detailApp === a && dlgDet.open) $('#dlc-box').innerHTML = `<p class="lead small"><b>${plural(a.dlc.length, 'DLC instalado', 'DLC instalados')}</b> (sem ligação à loja para mostrar os nomes).</p>`;
    }
  }
}
$('#detail-foot').addEventListener('click', (e) => {
  const b = e.target.closest('[data-d]');
  if (!b || !detailApp) return;
  const a = detailApp;
  if (b.dataset.d === 'open') { dlgDet.close(); launchApp(a); }
  else if (b.dataset.d === 'edit') { dlgDet.close(); openEdit(a); }
  else if (b.dataset.d === 'reveal') revealApp(a);
});
$('#detail-body').addEventListener('click', (e) => { if (e.target.closest('[data-d="upd"]') && detailApp) updateApp(detailApp); });

/* ---------------- Tempo de uso (vigia de processos no Rust) ---------------- */
let watchTimer = 0;
function queueWatch() {
  clearTimeout(watchTimer);
  watchTimer = setTimeout(() => api.watch(store.apps.map((a) => ({ id: a.id, target: a.target, dir: a.dir || null }))).catch(() => {}), 500);
}
T?.event.listen('usage', (e) => {
  const { running, started, delta } = e.payload;
  const prev = runningSet;
  runningSet = new Set(running);
  let changed = running.length !== prev.size || running.some((id) => !prev.has(id));
  for (const id of running) { const a = byId(id); if (a) { a.playtime += delta; addDaily(id, delta); } }
  for (const id of prev) if (!runningSet.has(id)) readyReopen(id);
  window.Extras?.onUsage(prev, runningSet, started);
  if (running.length) statsSoon();
  for (const id of started) { const a = byId(id); if (a) { a.sessions += 1; a.lastLaunch = Date.now(); changed = true; } }
  if (running.length) persist();
  if (changed) schedule();
});

/* ---------------- Desempenho: hardware, FPS estimado, sugestões e definições do Windows ---------------- */
const PM = window.PerfModel;
const perfState = { os: null, osFor: '', exe: new Map(), loading: false };
const DEFAULT_PERF = { game: '', target: 60, res: 'native', preset: 'auto', upscale: 'off', cls: {} };

async function loadHardware(force = false) {
  if (perfState.loading || (store.hw && !force)) return;
  perfState.loading = true;
  if (store.settings.scope === 'perf') renderPerf();
  try {
    store.hw = { ...(await api.hardware()), at: Date.now() };
    persist();
  } catch (e) {
    toast(`Não foi possível ler o hardware: ${e}`, { err: true });
  } finally {
    perfState.loading = false;
    if (store.settings.scope === 'perf') renderPerf();
  }
}

/* Interpreta o hardware lido: GPU principal (a mais forte), CPU, ecrã. */
function hwModel() {
  const hw = store.hw;
  if (!hw) return null;
  const gpus = (hw.gpus || []).map((g) => ({ ...g, info: PM.gpuInfo(g.name) }));
  if (!gpus.length) return null;
  const main = [...gpus].sort((a, b) => b.info.score - a.info.score)[0];
  const cpu = PM.cpuInfo(hw.cpu, hw.cores, hw.threads, hw.mhz);
  const vramGb = main.info.integrated ? Math.min(8, Math.round(hw.ramGb / 4)) : Math.round((main.vramMb / 1024) * 10) / 10 || 4;
  const screen = gpus.find((g) => g.w && g.h) || {};
  return { hw, gpus, main, gpu: main.info, cpu, vramGb, ramGb: hw.ramGb, screen: { w: screen.w || 1920, h: screen.h || 1080, hz: screen.hz || 60 } };
}

const isGameApp = (a) => a.source === 'steam' || a.source === 'epic' || a.category === 'games';
const NOT_A_GAME = /game ?hub|launcher|^steam$|^xbox|media player|gog galaxy|^ea app|ubisoft connect|battle\.net|riot client|^origin$/i;
function perfGames() {
  return store.apps.filter((a) => isGameApp(a) && !NOT_A_GAME.test(a.name)).sort((a, b) => b.playtime - a.playtime || a.name.localeCompare(b.name, I18N.locale));
}

async function exeFor(a) {
  if (!a) return null;
  if (perfState.exe.has(a.id)) return perfState.exe.get(a.id);
  let exe = null;
  try { exe = (await api.exe(/\.exe$/i.test(a.icon || '') ? a.icon : a.target, a.dir || null)) || null; } catch { /* sem exe */ }
  perfState.exe.set(a.id, exe);
  return exe;
}

async function loadOsState() {
  const a = byId(store.perf.game);
  loadCfg(true);
  const exe = await exeFor(a);
  perfState.osFor = a?.id || '';
  if (!exe) { perfState.os = { none: true }; return; }
  try { perfState.os = { ...(await api.perfGet(exe)), exe }; } catch { perfState.os = { none: true }; }
  nvState.st = null;
  loadNv(true);
  loadCfg(true);
}

async function applyOs(patch) {
  const exe = perfState.os?.exe;
  if (!exe) return;
  try {
    await api.perfSet(exe, patch.gpuPref ?? null, patch.fsoOff ?? null, patch.gameMode ?? null);
    toast('Definição do Windows aplicada');
    await loadOsState();
    renderPerf();
  } catch (e) { toast(`Não foi possível aplicar: ${e}`, { err: true }); }
}

function perfInputs(m) {
  const p = store.perf;
  const a = byId(p.game);
  const name = a?.name || '';
  const game = PM.gameProfile(name, a ? p.cls[a.id] : p.cls[''] );
  const [w, h] = p.res === 'native' ? [m.screen.w, m.screen.h] : PM.RES[p.res];
  return { a, game, w, h, base: { gpu: m.gpu, cpu: m.cpu, game, width: w, height: h, ramGb: m.ramGb, vramGb: m.vramGb, upscale: p.upscale } };
}

function renderPerf() {
  const el = $('#perfview');
  if (!el) return;
  const m = hwModel();
  const p = store.perf;
  if (!m) {
    el.innerHTML = `<p class="kicker">Desempenho</p><h1 id="perf-title" tabindex="-1">Gráficos e FPS</h1>
      <div class="welcome"><h2>${perfState.loading ? 'A analisar o hardware…' : 'Ainda sem leitura do hardware'}</h2>
      <p class="lead">Lê o processador, a placa gráfica, a memória e o ecrã para estimar o desempenho de cada jogo.</p>
      ${perfState.loading ? '' : `<div class="actions"><button class="btn primary" data-pf="scan">${svg('refresh')}<span>Analisar este PC</span></button></div>`}</div>`;
    return;
  }
  const games = perfGames();
  if (p.game && (!byId(p.game) || (!p.chosen && !games.some((g) => g.id === p.game)))) p.game = '';
  if (!p.game && games.length && !p.chosen) p.game = games[0].id;
  const { a, game, w, h, base } = perfInputs(m);
  const target = p.target;
  const rec = PM.recommend(base, target);
  const preset = p.preset === 'auto' ? rec.preset : p.preset;
  const est = PM.estimate({ ...base, preset });
  const hz = m.screen.hz;
  const ratio = est.fps / target;
  const state = ratio >= 1 ? 'ok' : ratio >= 0.75 ? 'mid' : 'bad';
  const sel = (k, v) => String(p[k]) === String(v);
  const seg = (k, items, label) => `<div class="seg" role="radiogroup" aria-label="${label}">${items.map(([v, t]) => `<button role="radio" aria-checked="${sel(k, v)}" tabindex="${sel(k, v) ? 0 : -1}" data-pf-k="${k}" data-pf-v="${v}">${t}</button>`).join('')}</div>`;
  const targets = [...new Set([30, 60, 90, 120, 144, hz > 144 ? hz : 0].filter(Boolean))];
  const os = perfState.osFor === (a?.id || '') ? perfState.os : null;
  const suggestions = PM.suggest({ hw: m.hw, gpu: m.gpu, cpu: m.cpu, game, rec, est, target, base, ramGb: m.ramGb, vramGb: m.vramGb, hz, gpuCount: m.gpus.length, os: os && !os.none ? os : os?.none ? { gpuPref: 2, fsoOff: true, gameMode: true } : null });
  const rows = PM.ingame({ preset, gpu: m.gpu, vramGb: m.vramGb, game, est, width: w, height: h, hz, reached: rec.reached, upscale: p.upscale });
  const cols = [[1080, '1080p'], [1440, '1440p'], [2160, '4K']];
  const cell = (pr, r) => {
    const e = PM.estimate({ ...base, width: PM.RES[r][0], height: PM.RES[r][1], preset: pr });
    const cls = e.fps >= target ? 'ok' : e.fps >= target * 0.75 ? 'mid' : 'bad';
    const cur = pr === preset && w === PM.RES[r][0] && h === PM.RES[r][1];
    return `<td class="${cls}${cur ? ' cur' : ''}"><button data-pf-k="cell" data-pf-v="${pr}:${r}" aria-label="${PM.PRESET_LABEL[pr]} ${L('a', 'at')} ${r === 2160 ? '4K' : r + 'p'}: ${L('cerca de', 'about')} ${e.fps} FPS">${e.fps}</button></td>`;
  };
  const gpuLine = m.gpus.map((g) => `${esc(g.name)}${g.info.integrated ? '' : ` · ${Math.round((g.vramMb / 1024) * 10) / 10} GB`}`).join(' + ');
  const lim = { gpu: 'Limitado pela GPU', cpu: 'Limitado pelo CPU', vram: 'Limitado pela memória de vídeo' }[est.limit];
  const gameOpts = games.map((g) => `<option value="${g.id}" ${g.id === p.game ? 'selected' : ''}>${esc(g.name)}</option>`).join('') + `<option value="" ${p.game ? '' : 'selected'}>Outro jogo (escolher tipo)…</option>`;
  const clsKey = a ? p.cls[a.id] || game.cls : p.cls[''] || game.cls;
  const clsOpts = Object.entries(PM.CLASSES).map(([k, c]) => `<option value="${k}" ${k === clsKey ? 'selected' : ''}>${c.label}</option>`).join('');
  const gpuPref = os?.gpuPref ?? 0;

  el.innerHTML = `
    <p class="kicker">Desempenho</p>
    <h1 id="perf-title" tabindex="-1">Gráficos e FPS</h1>
    <section class="hw" aria-label="O teu hardware">
      <div class="hw-card"><span class="hw-k">Processador</span><b>${esc(m.hw.cpu.replace(/\(R\)|\(TM\)/g, '').replace(/\s+/g, ' '))}</b><span class="hw-s">${m.hw.cores} núcleos · ${m.hw.threads} threads · <i class="tier">${m.cpu.tier}</i></span></div>
      <div class="hw-card"><span class="hw-k">Placa gráfica</span><b>${gpuLine}</b><span class="hw-s">${m.gpu.vendor === 'nvidia' ? 'NVIDIA' : m.gpu.vendor === 'amd' ? 'AMD' : 'Intel'} · <i class="tier">${m.gpu.tier}</i>${m.gpu.rtx ? ' · DLSS' : m.gpu.fsr ? ' · FSR' : ''}</span></div>
      <div class="hw-card"><span class="hw-k">Memória</span><b>${m.ramGb} GB RAM</b><span class="hw-s">${m.vramGb} GB de vídeo</span></div>
      <div class="hw-card"><span class="hw-k">Ecrã</span><b>${m.screen.w}×${m.screen.h}</b><span class="hw-s">${m.screen.hz} Hz${m.hw.laptop ? ' · portátil' : ''}</span></div>
      <button class="btn ghost small hw-btn" data-pf="scan" ${perfState.loading ? 'disabled' : ''}>${svg('refresh')}<span>Reanalisar</span></button>
    </section>

    <section class="pf-panel" aria-label="Estimativa de FPS">
      <div class="pf-ctl">
        <label class="field">Jogo<select id="pf-game">${gameOpts}</select></label>
        ${a && game.known ? '' : `<label class="field">Tipo de jogo<select id="pf-cls">${clsOpts}</select></label>`}
      </div>
      <div class="pf-row"><span class="pf-lbl">FPS pretendidos</span>${seg('target', targets.map((t) => [t, t]), 'FPS pretendidos')}</div>
      <div class="pf-row"><span class="pf-lbl">Resolução</span>${seg('res', [['native', `Nativa ${m.screen.w}×${m.screen.h}`], ['1080', '1080p'], ['1440', '1440p'], ['2160', '4K']], 'Resolução')}</div>
      <div class="pf-row"><span class="pf-lbl">Qualidade</span>${seg('preset', [['auto', `Automática (${PM.PRESET_LABEL[rec.preset]})`], ...PM.PRESETS.map((k) => [k, PM.PRESET_LABEL[k]])], 'Predefinição gráfica')}</div>
      <div class="pf-row"><span class="pf-lbl">${m.gpu.rtx ? 'DLSS' : m.gpu.vendor === 'intel' ? 'XeSS' : 'FSR'}</span>${seg('upscale', Object.entries(PM.UPSCALE).map(([k, u]) => [k, u.label]), 'Upscaling')}</div>

      <div class="pf-result ${state}" role="status" aria-live="polite">
        <div class="pf-big"><span class="pf-num">≈ ${est.fps}</span><span class="pf-unit">FPS</span></div>
        <div class="pf-meta">
          <p><b>${est.lo}–${est.hi} FPS</b> esperados em ${PM.PRESET_LABEL[preset]} a ${w}×${h}${p.upscale !== 'off' ? ` com ${PM.UPSCALE[p.upscale].label.toLowerCase()}` : ''}.</p>
          <div class="gauge" aria-hidden="true"><i style="width:${Math.min(100, (est.fps / Math.max(target * 1.5, est.fps)) * 100)}%"></i><b style="left:${(target / Math.max(target * 1.5, est.fps)) * 100}%"></b></div>
          <p class="pf-chips"><span class="chip">${lim}</span><span class="chip">1% mínimos ≈ ${est.low1} FPS</span><span class="chip">${ratio >= 1 ? 'Atinge' : 'Não atinge'} ${target} FPS</span></p>
        </div>
      </div>
      <p class="hint">Estimativa aproximada (±20%) a partir do teu hardware e do peso típico do jogo — não é um teste real. Cada jogo e cada cena variam.</p>

      <div class="matrix-wrap"><table class="matrix" aria-label="FPS estimados por qualidade e resolução">
        <caption class="sr-only">FPS estimados. Verde atinge ${target} FPS.</caption>
        <thead><tr><th scope="col">Qualidade</th>${cols.map(([r, t]) => `<th scope="col">${t}</th>`).join('')}</tr></thead>
        <tbody>${[...PM.PRESETS].reverse().map((pr) => `<tr><th scope="row">${PM.PRESET_LABEL[pr]}</th>${cols.map(([r]) => cell(pr, r)).join('')}</tr>`).join('')}</tbody>
      </table></div>
    </section>

    <section class="pf-sec" aria-labelledby="sg-h">
      <h2 id="sg-h">Sugestões para ${a ? esc(a.name) : 'este jogo'}</h2>
      <ul class="sug">${suggestions.map((s, i) => `<li class="sug-row ${s.level}"><span class="sug-ico" aria-hidden="true">${s.level === 'warn' ? '!' : s.level === 'ok' ? '✓' : '→'}</span><span class="sug-txt"><b>${esc(s.title)}</b>${s.text ? `<span>${esc(s.text)}</span>` : ''}</span>${s.action && os && !os.none ? `<button class="btn ghost small" data-pf-act="${s.action.kind}">${esc(s.action.label)}</button>` : ''}</li>`).join('')}</ul>
    </section>

    <section class="pf-sec" aria-labelledby="ig-h">
      <h2 id="ig-h">Definições recomendadas dentro do jogo</h2>
      <p class="lead small">Para ${PM.PRESET_LABEL[preset]} a ${w}×${h}. Cada jogo tem os seus menus; usa estes níveis como guia.</p>
      <table class="ig"><tbody>${rows.map(([k, v, n]) => `<tr><th scope="row">${esc(k)}</th><td><b>${esc(v)}</b></td><td>${esc(n)}</td></tr>`).join('')}</tbody></table>
    </section>

    <section class="pf-sec" aria-labelledby="os-h">
      <h2 id="os-h">Definições do Windows para este jogo</h2>
      ${!a ? '<p class="lead small">Escolhe um jogo da biblioteca para ajustar o Windows para ele.</p>' : os === null ? '<p class="lead small">A ler as definições…</p>' : os.none ? '<p class="lead small">Não encontrei o executável deste jogo. Abre-o uma vez ou define o caminho em "Editar".</p>' : `
        <p class="path" title="${esc(os.exe)}">${esc(os.exe)}</p>
        <div class="os-grid">
          <div class="os-item"><span class="pf-lbl">Placa gráfica</span><div class="seg" role="radiogroup" aria-label="Preferência de placa gráfica">${[[0, 'Automático'], [1, 'Poupança'], [2, 'Alto desempenho']].map(([v, t]) => `<button role="radio" aria-checked="${gpuPref === v}" tabindex="${gpuPref === v ? 0 : -1}" data-pf-gpu="${v}">${t}</button>`).join('')}</div><span class="hint">Define qual GPU corre o jogo (Definições › Gráficos).</span></div>
          <label class="check"><input type="checkbox" data-pf-fso ${os.fsoOff ? 'checked' : ''}><span class="box" aria-hidden="true"></span>Desativar otimizações de ecrã inteiro</label>
          <label class="check"><input type="checkbox" data-pf-gm ${os.gameMode ? 'checked' : ''}><span class="box" aria-hidden="true"></span>Modo de Jogo do Windows (global)</label>
        </div>
        <p class="hint">As alterações aplicam-se logo, só a este jogo (exceto o Modo de Jogo) e podem ser desfeitas aqui.</p>`}
    </section>
    ${nvHtml(m, os, hz, est, target)}
    ${cfgHtml(a)}`;
}


/* ---------------- Driver NVIDIA por jogo (como o NVIDIA App) ---------------- */
const NV = {
  power: 0x1057EB71, fps: 0x10835002, vsync: 0x00A879CF, pre: 0x007BA09E, shader: 0x00AC8497, tex: 0x00CE2691,
};
const NV_ROWS = [
  ['power', 'Gestão de energia', 'Mantém a placa a trabalhar a toda a velocidade.', [[null, 'Padrão'], [1, 'Máximo desempenho']]],
  ['vsync', 'Sincronização vertical', 'Desligada dá menos latência; ligada evita cortes na imagem.', [[null, 'Da app'], [0x08416747, 'Desligada'], [0x47814940, 'Ligada']]],
  ['pre', 'Baixa latência', 'Menos fotogramas em fila entre o CPU e a GPU.', [[null, 'Padrão'], [1, 'Ligada']]],
  ['shader', 'Cache de shaders', 'Guarda shaders compilados: menos engasgos ao jogar.', [[null, 'Padrão'], [0xFFFFFFFF, 'Ilimitada']]],
  ['tex', 'Filtragem de texturas', 'Desempenho troca um pouco de nitidez por FPS.', [[null, 'Padrão'], [0xFFFFFFF6, 'Desempenho']]],
];
const nvState = { exe: '', st: null, loading: false, busy: false };

async function loadNv(force = false) {
  const exe = perfState.os?.exe;
  if (!exe || !T) { nvState.st = null; return; }
  if (!force && nvState.exe === exe && nvState.st) return;
  nvState.exe = exe;
  nvState.loading = true;
  try { nvState.st = await api.nvGet(exe); } catch { nvState.st = null; }
  nvState.loading = false;
  if (store.settings.scope === 'perf') renderPerf();
}
const nvVal = (key) => nvState.st?.values?.find((v) => v.id === NV[key])?.value ?? null;

async function nvApply(changes, okMsg) {
  if (nvState.busy) return;
  nvState.busy = true;
  try {
    await api.nvSet(perfState.os.exe, changes.map(([k, v]) => ({ id: NV[k], value: v })));
    toast(okMsg || 'Definição do driver aplicada');
  } catch (e) { toast(String(e), { err: true }); }
  nvState.busy = false;
  await loadNv(true);
}

function nvHtml(m, os, hz, est, target) {
  if (m.gpu.vendor !== 'nvidia' || !os || os.none) return '';
  const st = nvState.st;
  if (nvState.loading && !st) return `<section class="pf-sec"><h2>Driver NVIDIA do jogo</h2><p class="lead small">A ler o driver…</p></section>`;
  if (!st || !st.available) return `<section class="pf-sec"><h2>Driver NVIDIA do jogo</h2><p class="lead small">Não foi possível falar com o driver NVIDIA neste PC.</p></section>`;
  const seg = (key, opts) => `<div class="seg" role="radiogroup" aria-label="${key}">${opts.map(([v, t]) => { const on = nvVal(key) === v; return `<button role="radio" aria-checked="${on}" tabindex="${on ? 0 : -1}" data-nv="${key}" data-nv-v="${v ?? ''}">${t}</button>`; }).join('')}</div>`;
  const caps = [...new Set([60, 90, 120, 144, hz].filter((x) => x && x >= 30))].sort((a, b) => a - b);
  const fpsOpts = [[null, 'Desligado'], ...caps.map((c) => [c, String(c)])];
  const rec = [['power', 1], ['pre', 1], ['shader', 0xFFFFFFFF]];
  if (est.fps > hz * 1.05) rec.push(['fps', hz], ['vsync', 0x08416747]);
  return `<section class="pf-sec" aria-labelledby="nv-h">
    <h2 id="nv-h">Driver NVIDIA do jogo</h2>
    <p class="lead small">${st.profile ? `Perfil do driver: <b>${esc(st.profile)}</b>${st.predefined ? ' (oficial da NVIDIA)' : st.ours ? ' (criado pelo Launcher)' : ''}.` : 'Este jogo ainda não tem perfil no driver — o Launcher cria um só para ele.'} São as mesmas definições por jogo do NVIDIA App; aplicam-se na próxima vez que abrires o jogo.</p>
    <div class="sm-card">
      ${NV_ROWS.map(([k, t, d, o]) => `<div class="sm-row"><span class="sm-txt"><b>${t}</b><small>${d}</small></span>${seg(k, o)}</div>`).join('')}
      <div class="sm-row"><span class="sm-txt"><b>Limite de FPS</b><small>${hz ? `O teu ecrã mostra ${hz} Hz: limitar a esse valor poupa calor e consumo.` : 'Limita os fotogramas por segundo.'}</small></span>${seg('fps', fpsOpts)}</div>
    </div>
    <div class="actions" style="margin-top:12px">
      <button class="btn primary small" data-nv-act="rec" ${nvState.busy ? 'disabled' : ''}>${svg('bolt')}<span>Aplicar recomendado</span></button>
      <button class="btn ghost small" data-nv-act="restore" ${nvState.busy || (!st.hasBackup && !st.ours) ? 'disabled' : ''}>Repor original</button>
    </div>
    <p class="hint">O "recomendado" liga: máximo desempenho, baixa latência e cache ilimitada${est.fps > hz * 1.05 ? `, e limita a ${hz} FPS (o jogo passa dos ${hz})` : ''}. Guardo os valores originais para o "Repor original".</p>
  </section>`;
}
$('#perfview').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-nv]');
  const act = e.target.closest('[data-nv-act]')?.dataset.nvAct;
  if (!b && !act) return;
  if (b) {
    const v = b.dataset.nvV === '' ? null : Number(b.dataset.nvV);
    await nvApply([[b.dataset.nv, v]]);
    requestAnimationFrame(() => $(`[data-nv="${b.dataset.nv}"][aria-checked="true"]`, $('#perfview'))?.focus());
  } else if (act === 'rec') {
    const m = hwModel();
    const { base } = perfInputs(m);
    const est = PM.estimate({ ...base, preset: PM.recommend(base, store.perf.target).preset });
    const hz = m.screen.hz;
    const ch = [['power', 1], ['pre', 1], ['shader', 0xFFFFFFFF]];
    if (est.fps > hz * 1.05) ch.push(['fps', hz], ['vsync', 0x08416747]);
    await nvApply(ch, 'Definições recomendadas aplicadas ao driver');
  } else if (act === 'restore') {
    try { await api.nvRestore(perfState.os.exe); toast('Definições originais repostas'); } catch (err) { toast(String(err), { err: true }); }
    await loadNv(true);
  }
});


/* ---------------- Definições dentro do jogo (ficheiro do próprio jogo) ---------------- */
const RL_TOGGLES = [
  ['MotionBlur', 'Desfoque de movimento'], ['DepthOfField', 'Profundidade de campo'], ['Bloom', 'Bloom (brilho)'], ['AmbientOcclusion', 'Oclusão ambiente'],
  ['DynamicShadows', 'Sombras dinâmicas'], ['LensFlares', 'Reflexos de lente'], ['FogVolumes', 'Nevoeiro volumétrico'], ['bAllowHighQualityMaterials', 'Materiais de alta qualidade'], ['UseVsync', 'V-Sync'],
];
const QUAL3 = [[0, 'Baixo'], [1, 'Médio'], [2, 'Alto']];
const GAME_CFGS = [
  {
    id: 'rocketleague', re: /^rocket league$/i, name: 'Rocket League', on: 'True', off: 'False',
    presets: {
      perf: { label: 'Desempenho máximo', v: { MotionBlur: 'False', DepthOfField: 'False', Bloom: 'False', AmbientOcclusion: 'False', DynamicShadows: 'False', LensFlares: 'False', FogVolumes: 'False', bAllowHighQualityMaterials: 'False', DetailMode: '0', MaxAnisotropy: '1', MaxMultiSamples: '1' } },
      balanced: { label: 'Equilibrado', v: { MotionBlur: 'False', DepthOfField: 'False', Bloom: 'True', AmbientOcclusion: 'False', DynamicShadows: 'True', LensFlares: 'False', FogVolumes: 'True', bAllowHighQualityMaterials: 'True', DetailMode: '1', MaxAnisotropy: '4', MaxMultiSamples: '1' } },
      quality: { label: 'Qualidade', v: { MotionBlur: 'True', DepthOfField: 'True', Bloom: 'True', AmbientOcclusion: 'True', DynamicShadows: 'True', LensFlares: 'True', FogVolumes: 'True', bAllowHighQualityMaterials: 'True', DetailMode: '2', MaxAnisotropy: '16', MaxMultiSamples: '2' } },
    },
    toggles: RL_TOGGLES,
    segs: [['DetailMode', 'Nível de detalhe', 'Objetos e efeitos no cenário.', QUAL3], ['MaxAnisotropy', 'Filtragem anisotrópica', '', [[1, '1×'], [4, '4×'], [8, '8×'], [16, '16×']]],
      ['MaxMultiSamples', 'Anti-aliasing (MSAA)', '', [[1, 'Desligado'], [2, '2×'], [4, '4×']]], ['CustomFPS', 'Limite de FPS', '0 = sem limite.', [[0, 'Sem limite'], [60, '60'], [120, '120'], [144, '144'], [165, '165']]]],
  },
  {
    id: 'gtav', re: /^grand theft auto v( legacy)?$|^gta ?v$/i, name: 'GTA V', on: 'true', off: 'false',
    presets: {
      perf: { label: 'Desempenho máximo', v: { Tessellation: '0', ShadowQuality: '0', ReflectionQuality: '0', SSAO: '0', AnisotropicFiltering: '0', MSAA: '0', TextureQuality: '1', ParticleQuality: '0', WaterQuality: '0', ShaderQuality: '0', Shadow_SoftShadows: '0', PostFX: '0', FXAA_Enabled: 'false', DoF: 'false' } },
      balanced: { label: 'Equilibrado', v: { Tessellation: '1', ShadowQuality: '1', ReflectionQuality: '1', SSAO: '1', AnisotropicFiltering: '4', MSAA: '0', TextureQuality: '2', ParticleQuality: '1', WaterQuality: '1', ShaderQuality: '1', Shadow_SoftShadows: '2', PostFX: '1', FXAA_Enabled: 'true', DoF: 'false' } },
      quality: { label: 'Qualidade', v: { Tessellation: '3', ShadowQuality: '2', ReflectionQuality: '2', SSAO: '2', AnisotropicFiltering: '16', MSAA: '0', TextureQuality: '2', ParticleQuality: '2', WaterQuality: '2', ShaderQuality: '2', Shadow_SoftShadows: '3', PostFX: '2', FXAA_Enabled: 'true', DoF: 'true' } },
    },
    toggles: [['FXAA_Enabled', 'FXAA (suavização leve)'], ['DoF', 'Profundidade de campo'], ['Shadow_ParticleShadows', 'Sombras de partículas'], ['Reflection_MipBlur', 'Desfoque de reflexos']],
    segs: [['TextureQuality', 'Texturas', '', QUAL3], ['ShadowQuality', 'Sombras', 'Das opções que mais FPS custam.', QUAL3], ['ReflectionQuality', 'Reflexos', '', [[0, 'Normal'], [1, 'Alto'], [2, 'Muito alto'], [3, 'Ultra']]],
      ['SSAO', 'Oclusão ambiente', '', [[0, 'Desligada'], [1, 'Normal'], [2, 'Alta']]], ['Tessellation', 'Tesselação', '', [[0, 'Desl.'], [1, 'Normal'], [2, 'Alta'], [3, 'Muito alta']]],
      ['ParticleQuality', 'Partículas', '', QUAL3], ['WaterQuality', 'Água', '', QUAL3], ['ShaderQuality', 'Shaders', '', QUAL3], ['PostFX', 'Pós-processamento', '', [[0, 'Normal'], [1, 'Alto'], [2, 'Muito alto'], [3, 'Ultra']]],
      ['AnisotropicFiltering', 'Filtragem anisotrópica', '', [[0, 'Desl.'], [4, '4×'], [8, '8×'], [16, '16×']]], ['MSAA', 'Anti-aliasing (MSAA)', 'Muito pesado: 2× ou mais custa muitos FPS.', [[0, 'Desligado'], [2, '2×'], [4, '4×']]],
      ['VSync', 'V-Sync', '', [[0, 'Desligado'], [1, 'Ligado'], [2, 'Metade']]], ['Windowed', 'Modo de ecrã', '', [[0, 'Ecrã inteiro'], [1, 'Janela'], [2, 'Sem bordas']]]],
  },
];
const cfgState = { id: '', st: null, busy: false };
const cfgFor = (a) => (a ? GAME_CFGS.find((g) => g.re.test(a.name.trim())) : null);

async function loadCfg(force = false) {
  const g = cfgFor(byId(store.perf.game));
  if (!g || !T) { cfgState.id = ''; cfgState.st = null; return; }
  if (!force && cfgState.id === g.id && cfgState.st) return;
  cfgState.id = g.id;
  try { cfgState.st = await api.cfgGet(g.id); } catch { cfgState.st = null; }
  if (store.settings.scope === 'perf') renderPerf();
}
async function cfgApply(changes, msg) {
  if (cfgState.busy) return;
  cfgState.busy = true;
  try { await api.cfgSet(cfgState.id, changes); toast(msg || 'Definições do jogo guardadas'); } catch (e) { toast(String(e), { err: true }); }
  cfgState.busy = false;
  await loadCfg(true);
}
function cfgHtml(a) {
  const g = cfgFor(a);
  if (!g) return '';
  const st = cfgState.st;
  const head = `<h2 id="cf-h">Definições dentro do ${esc(g.name)}</h2>`;
  if (!st) return `<section class="pf-sec" aria-labelledby="cf-h">${head}<p class="lead small">A ler o ficheiro do jogo…</p></section>`;
  if (!st.found) return `<section class="pf-sec" aria-labelledby="cf-h">${head}<p class="lead small">Ainda não existe o ficheiro de definições do jogo. Abre o ${esc(g.name)} uma vez e fecha-o.</p></section>`;
  const v = st.values;
  const on = (k) => String(v[k]).toLowerCase() === 'true';
  const seg = (k, opts) => `<div class="seg" role="radiogroup" aria-label="${k}">${opts.map(([val, t]) => `<button role="radio" aria-checked="${String(v[k]) === String(val)}" tabindex="${String(v[k]) === String(val) ? 0 : -1}" data-cf="${k}" data-cf-v="${val}">${t}</button>`).join('')}</div>`;
  const dis = st.running ? 'disabled' : '';
  return `<section class="pf-sec" aria-labelledby="cf-h">${head}
    <p class="lead small">Edita o ficheiro de definições do jogo, como o menu de vídeo. ${st.running ? '<b class="warn-txt">O jogo está aberto: fecha-o para poder alterar (ele reescreve o ficheiro ao sair).</b>' : 'Guarda uma cópia do original antes da primeira alteração.'}</p>
    <div class="actions" style="margin:0 0 10px">${Object.entries(g.presets).map(([k, p]) => `<button class="btn ${k === 'perf' ? 'primary' : 'ghost'} small" data-cf-preset="${k}" ${dis}>${p.label}</button>`).join('')}</div>
    <div class="sm-card">
      ${g.toggles.map(([k, t]) => `<label class="sm-row"><span class="sm-txt"><b>${t}</b></span><input type="checkbox" class="sw-in" role="switch" data-cf-t="${k}" ${on(k) ? 'checked' : ''} ${dis}><span class="tog" aria-hidden="true"></span></label>`).join('')}
      ${g.segs.filter(([k]) => v[k] !== undefined).map(([k, t, d, o]) => `<div class="sm-row"><span class="sm-txt"><b>${t}</b>${d ? `<small>${d}</small>` : ''}</span>${seg(k, o)}</div>`).join('')}
    </div>
    <div class="actions" style="margin-top:12px"><button class="btn ghost small" data-cf-act="restore" ${st.hasBackup && !st.running ? '' : 'disabled'}>Repor original</button></div>
    <p class="path" title="${esc(st.path)}">${esc(st.path)}</p>
  </section>`;
}
$('#perfview').addEventListener('click', async (e) => {
  const b = e.target.closest('[data-cf]');
  const pre = e.target.closest('[data-cf-preset]')?.dataset.cfPreset;
  const act = e.target.closest('[data-cf-act]')?.dataset.cfAct;
  if (b) { await cfgApply({ [b.dataset.cf]: b.dataset.cfV }); requestAnimationFrame(() => $(`[data-cf="${b.dataset.cf}"][aria-checked="true"]`, $('#perfview'))?.focus()); }
  else if (pre) { const P = cfgFor(byId(store.perf.game)).presets[pre]; await cfgApply(P.v, `Predefinição "${P.label}" aplicada`); }
  else if (act === 'restore') {
    try { await api.cfgRestore(cfgState.id); toast('Definições originais repostas'); } catch (err) { toast(String(err), { err: true }); }
    await loadCfg(true);
  }
});
$('#perfview').addEventListener('change', async (e) => {
  const k = e.target.dataset?.cfT;
  if (!k) return;
  const g = cfgFor(byId(store.perf.game));
  await cfgApply({ [k]: e.target.checked ? g.on : g.off });
  requestAnimationFrame(() => $(`[data-cf-t="${k}"]`, $('#perfview'))?.focus());
});

/* Eventos da secção (delegados). */
function perfFocus(sel) { requestAnimationFrame(() => $(sel, $('#perfview'))?.focus()); }
$('#perfview').addEventListener('click', async (e) => {
  const p = store.perf;
  const scan = e.target.closest('[data-pf="scan"]');
  if (scan) { loadHardware(true); return; }
  const b = e.target.closest('[data-pf-k]');
  if (b) {
    const k = b.dataset.pfK, v = b.dataset.pfV;
    if (k === 'cell') { const [pr, r] = v.split(':'); p.preset = pr; p.res = r; }
    else p[k] = ['target'].includes(k) ? Number(v) : v;
    persist(); renderPerf(); perfFocus(`[data-pf-k="${k}"][data-pf-v="${v}"]`);
    return;
  }
  const g = e.target.closest('[data-pf-gpu]');
  if (g) { await applyOs({ gpuPref: Number(g.dataset.pfGpu) }); perfFocus(`[data-pf-gpu="${g.dataset.pfGpu}"]`); return; }
  const act = e.target.closest('[data-pf-act]')?.dataset.pfAct;
  if (act === 'gpu') await applyOs({ gpuPref: 2 });
  else if (act === 'fso') await applyOs({ fsoOff: true });
  else if (act === 'gm') await applyOs({ gameMode: true });
});
$('#perfview').addEventListener('change', async (e) => {
  const p = store.perf;
  if (e.target.id === 'pf-game') { p.game = e.target.value; p.chosen = true; persist(); perfState.os = null; renderPerf(); await loadOsState(); renderPerf(); perfFocus('#pf-game'); }
  else if (e.target.id === 'pf-cls') { p.cls[p.game] = e.target.value; persist(); renderPerf(); perfFocus('#pf-cls'); }
  else if (e.target.matches('[data-pf-fso]')) { await applyOs({ fsoOff: e.target.checked }); perfFocus('[data-pf-fso]'); }
  else if (e.target.matches('[data-pf-gm]')) { await applyOs({ gameMode: e.target.checked }); perfFocus('[data-pf-gm]'); }
});
$('#perfview').addEventListener('keydown', (e) => {
  const g = e.target.closest('.seg');
  if (!g || !['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp'].includes(e.key)) return;
  const items = [...g.querySelectorAll('[role="radio"]')];
  const i = items.indexOf(document.activeElement);
  if (i < 0) return;
  e.preventDefault();
  items[(i + (['ArrowRight', 'ArrowDown'].includes(e.key) ? 1 : -1) + items.length) % items.length].click();
});

// O jogo pode ser fechado/aberto a qualquer momento: reler o estado do ficheiro.
setInterval(() => { if (store.settings.scope === 'perf' && !document.hidden && cfgState.st?.running && !cfgState.busy) loadCfg(true); }, 4000);
window.addEventListener('focus', () => { if (store.settings.scope === 'perf') { loadCfg(true); loadNv(true); } });
async function enterPerf() {
  loadCfg(true);
  if (!store.hw) loadHardware(); else renderPerf();
  const need = perfState.osFor !== (store.perf.game || '');
  if (need || !perfState.os) { await loadOsState(); if (store.settings.scope === 'perf') renderPerf(); }
}

/* ---------------- Exportar / importar a biblioteca ---------------- */
function exportPayload() {
  return {
    app: 'codenext-launcher', format: 1, exportedAt: new Date().toISOString(),
    library: { apps: store.apps, settings: store.settings, ignored: store.ignored, perf: store.perf, collections: cols(), usage: usage() },
  };
}

async function exportLibrary() {
  try {
    const path = await api.saveJson(`codenext-launcher-${new Date().toISOString().slice(0, 10)}.json`);
    if (!path) return;
    await api.writeFile(path, JSON.stringify(exportPayload(), null, 2));
    toast(`Biblioteca exportada (${plural(store.apps.length, 'app', 'apps')})`);
  } catch (e) { toast(`Não foi possível exportar: ${e}`, { err: true }); }
}

let pendingImport = null;
const dlgImport = $('#dlg-import');

async function importLibrary() {
  try {
    const path = await api.openJson();
    if (!path) return;
    const data = JSON.parse(await api.readFile(path));
    if (data?.app !== 'codenext-launcher' || !Array.isArray(data.library?.apps)) throw 'Este ficheiro não é uma exportação do CodeNext Launcher.';
    const apps = data.library.apps.map(sanitizeApp);
    const have = new Set(store.apps.map((a) => norm(a.name)));
    const fresh = apps.filter((a) => !have.has(norm(a.name))).length;
    pendingImport = { data, apps };
    $('#imp-info').innerHTML = `<b>${plural(apps.length, 'app', 'apps')}</b> no ficheiro${data.exportedAt ? `, exportado em ${fmtDate(Date.parse(data.exportedAt))}` : ''}.<br><b>${fresh}</b> ${fresh === 1 ? 'é nova' : 'são novas'} nesta biblioteca.`;
    dlgImport.returnValue = '';
    dlgImport.showModal();
  } catch (e) { toast(`Não foi possível importar: ${e}`, { err: true }); }
}

function applyImport(mode) {
  if (!pendingImport) return;
  const { data, apps } = pendingImport;
  pendingImport = null;
  if (mode === 'replace') {
    store.apps = apps;
    store.collections = sanitizeCols(data.library.collections);
    store.usage = sanitizeUsage(data.library.usage);
    { const have = new Set(apps.map((a) => a.id)); for (const c of store.collections) c.ids = c.ids.filter((id) => have.has(id)); }
    store.ignored = Array.isArray(data.library.ignored) ? data.library.ignored.map(String) : [];
    store.settings = { ...DEFAULT_SETTINGS, ...(data.library.settings || {}) };
    store.perf = { ...DEFAULT_PERF, ...(data.library.perf || {}), cls: { ...(data.library.perf?.cls || {}) } };
    store.updates = [];
    ready.clear();
    imgs.clear();
  } else {
    const byName = new Map(store.apps.map((a) => [norm(a.name), a]));
    const used = new Set(store.apps.map((a) => a.id));
    const idMap = new Map();
    for (const a of apps) {
      const origId = a.id;
      const old = byName.get(norm(a.name));
      if (old) {
        old.fav = old.fav || a.fav;
        old.playtime = Math.max(old.playtime, a.playtime);
        old.sessions = Math.max(old.sessions, a.sessions);
        old.launches = Math.max(old.launches, a.launches);
        old.lastLaunch = Math.max(old.lastLaunch, a.lastLaunch);
        old.tags = [...new Set([...old.tags, ...a.tags])].slice(0, 8);
      } else {
        if (used.has(a.id)) a.id = uid();
        used.add(a.id);
        store.apps.push(a);
      }
      idMap.set(origId, old ? old.id : a.id);
    }
    for (const [day, by] of Object.entries(sanitizeUsage(data.library.usage))) {
      const mine = (usage()[day] ||= {});
      for (const [id, n] of Object.entries(by)) { const m = idMap.get(id); if (m) mine[m] = Math.max(mine[m] || 0, n); }
    }
    for (const ic of sanitizeCols(data.library.collections)) {
      const c = addCollection(ic.name);
      if (c) for (const id of ic.ids) { const m = idMap.get(id); if (m && !c.ids.includes(m)) c.ids.push(m); }
    }
    for (const k of data.library.ignored || []) if (!store.ignored.includes(String(k))) store.ignored.push(String(k));
  }
  persist();
  applySettings();
  queueWatch();
  linkUpdates();
  refreshReady().then(() => loadImages());
  setScope(store.settings.scope || 'home');
  toast(mode === 'replace' ? 'Biblioteca substituída' : 'Biblioteca importada e juntada');
}
dlgImport.addEventListener('close', () => {
  if (dlgImport.returnValue === 'merge' || dlgImport.returnValue === 'replace') applyImport(dlgImport.returnValue);
  else pendingImport = null;
});
$('#sm-export').addEventListener('click', () => { dlgSet.close(); exportLibrary(); });
$('#sm-importlib').addEventListener('click', () => { dlgSet.close(); importLibrary(); });

/* ---------------- Assistente (motor integrado + IA local opcional) ---------------- */
const AI_MODELS = [
  ['llama3.2:3b', 'Llama 3.2 · 3B', '≈ 2 GB · rápido, bom para começar'],
  ['qwen2.5:7b', 'Qwen 2.5 · 7B', '≈ 4,7 GB · melhor, precisa de ≥ 8 GB de vídeo ou 16 GB de RAM'],
];
const ai = { status: { running: false, installed: false, models: [] }, msgs: [], busy: false, cur: '', pull: null, working: '', setup: false, checked: false };

async function refreshAi() {
  try { ai.status = await api.aiStatus(); } catch { ai.status = { running: false, installed: false, models: [] }; }
  ai.checked = true;
  if (store.settings.scope === 'ai') renderAi();
}
const aiModel = () => (ai.status.models.includes(store.settings.aiModel) ? store.settings.aiModel : ai.status.models.find((m) => m.startsWith('llama3.2')) || ai.status.models[0] || '');
const aiUseLlm = () => ai.status.running && !!aiModel() && store.settings.aiMode !== 'offline';

function estimateForApp(app, target) {
  const m = hwModel();
  const real = byId(app.id) || app;
  const game = PM.gameProfile(real.name, store.perf.cls[real.id]);
  const base = { gpu: m.gpu, cpu: m.cpu, game, width: m.screen.w, height: m.screen.h, ramGb: m.ramGb, vramGb: m.vramGb, upscale: 'off' };
  const rec = PM.recommend(base, target);
  const tips = PM.suggest({ hw: m.hw, gpu: m.gpu, cpu: m.cpu, game, rec, est: rec.est, target, base, ramGb: m.ramGb, vramGb: m.vramGb, hz: m.screen.hz, gpuCount: m.gpus.length, os: null }).filter((s) => s.level !== 'ok');
  return {
    res: `${m.screen.w}×${m.screen.h}`, preset: rec.preset, presetLabel: PM.PRESET_LABEL[rec.preset], fps: rec.est.fps, lo: rec.est.lo, hi: rec.est.hi, reached: rec.reached,
    limitText: { gpu: L('Limitado pela GPU', 'GPU-limited'), cpu: L('Limitado pelo CPU', 'CPU-limited'), vram: L('Limitado pela memória de vídeo', 'VRAM-limited') }[rec.est.limit], tips,
  };
}


/* ---------------- Assistente: aplicar definições aos jogos ---------------- */
// "Otimiza o Rocket League" → o assistente monta um plano (Windows, driver NVIDIA, ficheiro do jogo),
// mostra-o e só aplica quando carregas em Aplicar. Tudo tem cópia do original e pode ser reposto.
const AI_APPLY_RE = /\b(aplica|aplicar|otimiza|otimizar|optimiza|ajusta|ajustar|configura|configurar|melhora|melhorar|optimi[sz]e|apply|tune|tweak|adjust|configure|boost|set up)\b/i;
const AI_RESTORE_RE = /\b(repor|repoe|reverte|reverter|desfaz|desfazer|restore|revert|undo|reset)\b/i;
const AI_TOPIC_RE = /jogo|game|defini[cç]|setting|fps|desempenho|performance|gr[aá]fic|graphic|nvidia|driver|qualidade|quality/i;

const aiNorm = (t) => norm(t);
function aiFindGame(text) {
  const q = aiNorm(text);
  const games = perfGames();
  let g = games.find((a) => q.includes(aiNorm(a.name)));
  if (g) return g;
  g = games.find((a) => {
    const words = aiNorm(a.name).split(/[^a-z0-9]+/).filter((w) => w.length > 3 && !/^(the|game|games|simulator|edition|grand|theft)$/.test(w));
    return words.length > 0 && words.some((w) => q.includes(w));
  });
  return g || null;
}
function aiPush(msg) {
  const m = { role: 'assistant', id: uid(), ...msg };
  ai.msgs.push(m);
  renderAi();
  return m;
}

async function aiBuildPlan(a) {
  if (!store.hw) await loadHardware();
  const m = hwModel();
  if (!m) return { err: L('Ainda não consegui ler o hardware deste PC.', "I couldn't read this PC's hardware yet.") };
  const game = PM.gameProfile(a.name, store.perf.cls[a.id]);
  const baseIn = { gpu: m.gpu, cpu: m.cpu, game, width: m.screen.w, height: m.screen.h, ramGb: m.ramGb, vramGb: m.vramGb, upscale: 'off' };
  const target = Math.max(60, Number(store.perf.target) || 60);
  const rec = PM.recommend(baseIn, target);
  const exe = await exeFor(a);
  const steps = [];
  const notes = [];
  if (exe) {
    let os = null;
    try { os = await api.perfGet(exe); } catch { /* sem leitura */ }
    if (os) {
      const patch = {};
      const parts = [];
      if (m.gpus.length > 1 && os.gpuPref !== 2) { patch.gpuPref = 2; parts.push(L('placa gráfica dedicada', 'dedicated graphics card')); }
      if (!os.fsoOff) { patch.fsoOff = true; parts.push(L('sem otimizações de ecrã inteiro', 'fullscreen optimizations off')); }
      if (!os.gameMode) { patch.gameMode = true; parts.push(L('Modo de Jogo ligado', 'Game Mode on')); }
      if (parts.length) steps.push({ kind: 'os', exe, patch, label: `Windows: ${parts.join(', ')}` });
    } else notes.push(L('Não consegui ler as definições do Windows deste jogo.', "I couldn't read this game's Windows settings."));
    if (T && m.gpu.vendor === 'nvidia') {
      let st = null;
      try { st = await api.nvGet(exe); } catch { /* sem driver */ }
      if (st?.available) {
        const est = PM.estimate({ ...baseIn, preset: rec.preset });
        const want = [['power', 1], ['pre', 1], ['shader', 0xFFFFFFFF]];
        if (est.fps > m.screen.hz * 1.05) want.push(['fps', m.screen.hz], ['vsync', 0x08416747]);
        const cur = (k) => st.values?.find((v) => v.id === NV[k])?.value ?? null;
        const changes = want.filter(([k, v]) => cur(k) !== v);
        if (changes.length) steps.push({ kind: 'nv', exe, changes, label: L('Driver NVIDIA: máximo desempenho, baixa latência, cache de shaders ilimitada', 'NVIDIA driver: maximum performance, low latency, unlimited shader cache') + (want.some(([k]) => k === 'fps') ? L(` e limite de ${m.screen.hz} FPS`, ` and a ${m.screen.hz} FPS cap`) : '') });
      }
    }
  } else notes.push(L('Não encontrei o executável do jogo: abre-o uma vez ou define o caminho em "Editar".', "I couldn't find the game's executable: open it once or set the path in \"Edit\"."));
  const g = cfgFor(a);
  if (g && T) {
    let st = null;
    try { st = await api.cfgGet(g.id); } catch { /* sem ficheiro */ }
    const key = !rec.reached || rec.preset === 'low' ? 'perf' : rec.preset === 'ultra' ? 'quality' : 'balanced';
    if (st?.running) notes.push(L(`O ${g.name} está aberto: fecha-o e pede-me outra vez para mudar as definições dentro do jogo.`, `${g.name} is open: close it and ask me again to change the in-game settings.`));
    else if (!st?.found) notes.push(L(`Abre o ${g.name} uma vez e fecha-o para eu poder mudar as definições dentro do jogo.`, `Open ${g.name} once and close it so I can change the in-game settings.`));
    else steps.push({ kind: 'cfg', gid: g.id, preset: key, label: L(`Definições dentro do jogo: "${g.presets[key].label}"`, `In-game settings: "${g.presets[key].label}"`) });
  } else if (!g) notes.push(L('Este jogo não tem um ficheiro de definições que eu possa editar; segue as sugestões de definições dentro do jogo em Desempenho.', "This game has no settings file I can edit; follow the in-game suggestions in Performance."));
  return { game: a.id, name: a.name, steps, notes, preset: PM.PRESET_LABEL[rec.preset], fps: rec.est.fps };
}

async function aiRunPlan(plan) {
  const out = [];
  for (const st of plan.steps) {
    try {
      if (st.kind === 'os') await api.perfSet(st.exe, st.patch.gpuPref ?? null, st.patch.fsoOff ?? null, st.patch.gameMode ?? null);
      else if (st.kind === 'nv') await api.nvSet(st.exe, st.changes.map(([k, v]) => ({ id: NV[k], value: v })));
      else if (st.kind === 'cfg') { const g = GAME_CFGS.find((x) => x.id === st.gid); await api.cfgSet(st.gid, g.presets[st.preset].v); }
      out.push(`✓ ${st.label}`);
    } catch (e) { out.push(`✗ ${st.label} — ${e}`); }
  }
  return out;
}

/** Devolve true se a mensagem foi tratada como um pedido para mexer nas definições. */
// "Abre o Zyntra", "abre o Vibri e o Kelvio", "open Spotify": o assistente abre as apps da biblioteca.
const AI_OPEN_RE = /^\s*(?:(?:podes|consegues|pode|poderias|can you|could you|please|por favor)\s+)*(?:abre|abres|abra|abrir|inicia|iniciar|arranca|arrancar|lanca|lancar|launch|open|start)\s+(?:me\s+)?(.+?)\s*[.!?]*$/;
const AI_FILLER_RE = /^(?:(?:o|a|os|as|um|uma|the|my|meu|minha|app|aplicacao|jogo|game|programa|program)\s+)+/;
function aiOpenScore(q, name) {
  const nn = aiNorm(name).replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!nn || !q) return 0;
  if (nn === q) return 4;
  if (nn.startsWith(q) || q.startsWith(nn)) return 3;
  if (nn.includes(q) || q.includes(nn)) return 2;
  const qw = q.split(' ').filter((w) => w.length >= 3);
  const nw = nn.split(' ');
  return qw.length && qw.every((w) => nw.some((x) => x.startsWith(w))) ? 1 : 0;
}
function aiFindApp(raw) {
  const q = aiNorm(raw).replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim().replace(AI_FILLER_RE, '').trim();
  let best = null, bestScore = 0;
  for (const a of store.apps) {
    const sc = aiOpenScore(q, a.name);
    if (sc > bestScore || (sc === bestScore && sc > 0 && best && (a.launches || 0) > (best.launches || 0))) { best = a; bestScore = sc; }
  }
  return bestScore ? best : null;
}
async function aiOpenApps(text) {
  const m = AI_OPEN_RE.exec(aiNorm(text));
  if (!m) return false;
  const parts = m[1].split(/\s*(?:,|\be\b|\band\b|\+)\s*/).map((x) => x.trim()).filter(Boolean);
  if (!parts.length) return false;
  const found = [], missing = [];
  for (const part of parts) {
    const a = aiFindApp(part);
    if (a && !found.includes(a)) found.push(a); else if (!a) missing.push(part.replace(AI_FILLER_RE, '').trim() || part);
  }
  $('#ai-in') && ($('#ai-in').value = '');
  if (!found.length) {
    aiPush({ text: L(`Não encontrei "${missing.join('", "')}" na biblioteca. Usa "Importar apps" ou "Adicionar" (\`Ctrl+N\`) para a acrescentar.`, `I couldn't find "${missing.join('", "')}" in the library. Use "Import apps" or "Add" (\`Ctrl+N\`) to add it.`), err: true });
    return true;
  }
  ai.busy = true;
  renderAi();
  for (const a of found) await launchApp(a);
  ai.busy = false;
  const lines = found.map((a) => `- ${L('A abrir', 'Opening')} **${a.name}**`);
  if (missing.length) lines.push(`- _${L('Não encontrei', "Couldn't find")}: ${missing.join(', ')}_`);
  aiPush({ text: lines.join('\n') });
  return true;
}

async function aiAction(text) {
  if (await aiOpenApps(text)) return true;
  const wantsApply = AI_APPLY_RE.test(text) && (AI_TOPIC_RE.test(text) || aiFindGame(text));
  const wantsRestore = AI_RESTORE_RE.test(text) && (AI_TOPIC_RE.test(text) || aiFindGame(text));
  if (!wantsApply && !wantsRestore) return false;
  $('#ai-in') && ($('#ai-in').value = '');
  const a = aiFindGame(text);
  if (!a) {
    const games = perfGames().slice(0, 5);
    if (!games.length) { aiPush({ text: L('Ainda não tens jogos na biblioteca. Importa a Steam/Epic primeiro.', 'You have no games in the library yet. Import Steam/Epic first.') }); return true; }
    aiPush({ text: L('Qual jogo? Escreve o nome, por exemplo:', 'Which game? Type its name, for example:') + '\n' + games.map((g) => `- ${wantsRestore ? L('Repor', 'Restore') : L('Otimizar', 'Optimize')} ${g.name}`).join('\n') });
    return true;
  }
  ai.busy = true;
  renderAi();
  try {
    if (wantsRestore && !wantsApply) {
      const out = [];
      const exe = await exeFor(a);
      if (exe && T) { try { await api.nvRestore(exe); out.push(L('✓ Driver NVIDIA reposto', '✓ NVIDIA driver restored')); } catch (e) { out.push(`– NVIDIA: ${e}`); } }
      const g = cfgFor(a);
      if (g && T) { try { await api.cfgRestore(g.id); out.push(L('✓ Definições dentro do jogo repostas', '✓ In-game settings restored')); } catch (e) { out.push(`– ${L('Dentro do jogo', 'In-game')}: ${e}`); } }
      aiPush({ text: out.length ? `**${a.name}**\n${out.map((x) => `- ${x}`).join('\n')}` : L('Não há nada para repor neste jogo.', 'There is nothing to restore for this game.') });
    } else {
      const plan = await aiBuildPlan(a);
      if (plan.err) aiPush({ text: plan.err, err: true });
      else if (!plan.steps.length) aiPush({ text: `**${plan.name}**: ${L('já está otimizado para este PC.', 'is already optimized for this PC.')}${plan.notes.length ? '\n' + plan.notes.map((x) => `- ${x}`).join('\n') : ''}` });
      else {
        const head = L(`Para **${plan.name}** neste PC (predefinição ${plan.preset}, ≈ ${plan.fps} FPS) proponho:`, `For **${plan.name}** on this PC (${plan.preset} preset, ≈ ${plan.fps} FPS) I suggest:`);
        const foot = L('Guardo o original de cada definição: podes repor com "repor definições" ou em Desempenho.', 'I keep the original of each setting: you can restore with "restore settings" or in Performance.');
        aiPush({ text: `${head}\n${plan.steps.map((x) => `- ${x.label}`).join('\n')}${plan.notes.length ? '\n' + plan.notes.map((x) => `- _${x}_`).join('\n') : ''}\n${foot}`, plan });
      }
    }
  } catch (e) { aiPush({ text: String(e), err: true }); }
  ai.busy = false;
  renderAi();
  return true;
}

function aiContext() {
  const m = hwModel();
  const topGame = perfGames()[0];
  return {
    apps: store.apps.map((a) => ({ id: a.id, name: a.name, isGame: isGameApp(a) && !NOT_A_GAME.test(a.name), playtime: a.playtime, fav: a.fav })),
    updates: store.updates,
    hw: m && {
      summary: `${m.hw.cpu.replace(/\(R\)|\(TM\)|\d+th Gen /g, '').replace(/\s+/g, ' ').trim()} + ${m.main.name.replace(/NVIDIA GeForce |AMD Radeon /, '')}`,
      lines: [`CPU ${m.hw.cpu.replace(/\(R\)|\(TM\)/g, '').replace(/\s+/g, ' ')} (${m.hw.cores} ${L('núcleos', 'cores')})`, `GPU ${m.main.name} ${m.vramGb} GB`, `${m.ramGb} GB RAM`, `${L('Ecrã', 'Display')} ${m.screen.w}×${m.screen.h} ${L('a', 'at')} ${m.screen.hz} Hz${m.hw.laptop ? L(', portátil', ', laptop') : ''}`],
      gpuTier: m.gpu.tier, cpuTier: m.cpu.tier,
    },
    perf: m ? { estimateFor: estimateForApp } : null,
    chips: aiChips(topGame),
  };
}
const aiChips = (g) => [g ? L(`Porque é que o ${g.name} está lento?`, `Why is ${g.name} slow?`) : L('Como melhoro o desempenho?', 'How do I improve performance?'), g ? L(`Otimiza o ${g.name}`, `Optimize ${g.name}`) : L('Que atualizações tenho?', 'What updates do I have?'), L('O que mais usei?', 'What did I use the most?'), L('Como exporto a biblioteca?', 'How do I export my library?')];

/* Markdown simples (negrito, código, listas) sobre texto já escapado. */
function mdLite(t) {
  const h = esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, '<code>$1</code>');
  let out = '', list = false;
  for (const l of h.split('\n')) {
    const li = /^\s*(?:[-*•]|\d+\.)\s+(.*)$/.exec(l);
    const hd = /^#{1,4}\s+(.*)$/.exec(l);
    if (li) { if (!list) { out += '<ul>'; list = true; } out += `<li>${li[1]}</li>`; }
    else { if (list) { out += '</ul>'; list = false; } if (hd) out += `<p><b>${hd[1]}</b></p>`; else if (l.trim()) out += `<p>${l}</p>`; }
  }
  return out + (list ? '</ul>' : '');
}

const planBtns = (m) => (m.plan && !m.plan.done ? `<div class="ai-act"><button type="button" class="btn primary small" data-ai-apply="${m.id}">${svg('bolt')}<span>${L('Aplicar', 'Apply')}</span></button><button type="button" class="btn ghost small" data-ai-skip="${m.id}">${L('Cancelar', 'Cancel')}</button></div>` : '');
const msgHtml = (m) => `<div class="msg ${m.role}${m.err ? ' err' : ''}"><span class="av" aria-hidden="true">${m.role === 'user' ? svg('user') : svg('spark')}</span><div class="bubble" ${m.id ? `data-mid="${m.id}"` : ''}>${m.text ? mdLite(m.text) : '<span class="typing" aria-label="A escrever"><i></i><i></i><i></i></span>'}${planBtns(m)}</div></div>`;

function setupHtml() {
  const s = ai.status;
  const row = (title, text, ctl) => `<div class="sm-row"><span class="sm-txt"><b>${title}</b><small>${text}</small></span><span class="sm-ctl">${ctl || ''}</span></div>`;
  let rows = '';
  if (!s.installed) rows = row('Instalar a IA local (Ollama)', 'Corre só neste PC, sem enviar nada para a internet. Instala com o winget (≈ 1 GB) e depois descarrega um modelo.', `<button class="btn primary small" data-ai="install" ${ai.working ? 'disabled' : ''}>${ai.working === 'install' ? 'A instalar…' : 'Instalar'}</button>`);
  else if (!s.running) rows = row(s.bundled ? 'A IA incluída está a arrancar' : 'Ollama instalado, mas parado', s.bundled ? 'Demora alguns segundos na primeira vez. Se não arrancar, carrega em Iniciar.' : 'Inicia-o para poderes conversar.', `<button class="btn primary small" data-ai="start" ${ai.working ? 'disabled' : ''}>${ai.working === 'start' ? 'A iniciar…' : 'Iniciar'}</button>`);
  else if (!s.models.length) {
    rows = AI_MODELS.map(([id, name, note]) => row(name, note, `<button class="btn ${id === AI_MODELS[0][0] ? 'primary' : 'ghost'} small" data-ai="pull" data-model="${id}" ${ai.working ? 'disabled' : ''}>Descarregar</button>`)).join('');
  } else {
    rows = row('Modelo', 'O modelo instalado que o assistente usa.', `<select id="ai-model" aria-label="Modelo">${s.models.map((x) => `<option ${x === aiModel() ? 'selected' : ''}>${esc(x)}</option>`).join('')}</select>`) +
      row('Modo', 'Automático usa a IA local; "Só integrado" responde só com os dados do Launcher.', `<div class="seg" role="radiogroup" aria-label="Modo do assistente">${[['auto', 'Automático'], ['offline', 'Só integrado']].map(([v, t]) => `<button role="radio" aria-checked="${(store.settings.aiMode || 'auto') === v}" tabindex="0" data-ai-mode="${v}">${t}</button>`).join('')}</div>`) +
      AI_MODELS.filter(([id]) => !s.models.includes(id)).map(([id, name, note]) => row(`Mais: ${name}`, note, `<button class="btn ghost small" data-ai="pull" data-model="${id}" ${ai.working ? 'disabled' : ''}>Descarregar</button>`)).join('');
  }
  const prog = ai.pull ? `<div class="sm-row"><span class="sm-txt"><b>A descarregar ${esc(ai.pull.model)}</b><small>${esc(ai.pull.status || '')}${ai.pull.pct != null ? ` · ${ai.pull.pct}%` : ''}</small><span class="gauge" aria-hidden="true"><i style="width:${ai.pull.pct || 2}%"></i></span></span></div>` : '';
  return `<div class="sm-card">${rows}${prog}</div><p class="hint">Tudo corre neste PC (127.0.0.1). Nada é instalado sem carregares no botão.</p>`;
}

function renderAi() {
  const el = $('#aiview');
  if (!el) return;
  const llm = aiUseLlm();
  const keepIn = $('#ai-in')?.value || '';
  el.innerHTML = `
    <div class="head">
      <div><p class="kicker">Assistente</p><h1 id="ai-title" tabindex="-1">Ajuda do Launcher</h1></div>
      <div class="ai-top"><span class="chip ai-chip ${llm ? 'on' : ''}">${llm ? `IA local · ${esc(aiModel())}` : 'Motor integrado'}</span><button class="btn ghost small" data-ai="setup" aria-expanded="${ai.setup}">${svg('gear')}<span>IA local</span></button></div>
    </div>
    <div class="ai-setup" ${ai.setup ? '' : 'hidden'}>${ai.setup ? setupHtml() : ''}</div>
    <div class="ai-msgs" id="ai-msgs" role="log" aria-live="polite" aria-label="Conversa" tabindex="0">${ai.msgs.map(msgHtml).join('')}</div>
    <div class="ai-chips">${aiChips(perfGames()[0]).map((c) => `<button class="chip-btn" data-ai-q="${esc(c)}">${esc(c)}</button>`).join('')}</div>
    <form class="ai-form" id="ai-form">
      <label class="sr-only" for="ai-in">Pergunta</label>
      <textarea id="ai-in" rows="1" maxlength="600" placeholder="Pergunta algo sobre as tuas apps, jogos ou o Launcher…" aria-label="Pergunta"></textarea>
      ${ai.busy ? `<button class="btn ghost" type="button" data-ai="stop">${svg('x')}<span>Parar</span></button>` : `<button class="btn primary" type="submit">${svg('play')}<span>Enviar</span></button>`}
    </form>`;
  const inp = $('#ai-in');
  inp.value = keepIn;
  const box = $('#ai-msgs');
  box.scrollTop = box.scrollHeight;
}

function paintLastBubble(m) {
  const b = $(`.bubble[data-mid="${m.id}"]`);
  if (!b) return;
  b.innerHTML = m.text ? mdLite(m.text) : '<span class="typing"><i></i><i></i><i></i></span>';
  const box = $('#ai-msgs');
  if (box) box.scrollTop = box.scrollHeight;
}

function aiHistory() {
  return ai.msgs.filter((m) => !m.err && m.text).slice(-9, -1).map((m) => ({ role: m.role, content: m.text }));
}

async function sendAi(text) {
  text = text.trim();
  if (!text || ai.busy) return;
  const ctx = aiContext();
  ai.msgs.push({ role: 'user', text });
  if (await aiAction(text)) return;
  const m = { role: 'assistant', text: '', id: uid() };
  ai.msgs.push(m);
  ai.busy = true;
  ai.cur = m.id;
  $('#ai-in') && ($('#ai-in').value = '');
  const offline = () => { m.text = Assistant.answer(text, ctx).text; };
  if (aiUseLlm()) {
    m.llm = true;
    const sys = `${Assistant.SYSTEM}\n\n${Assistant.contextText(ctx)}`;
    renderAi();
    try {
      await api.aiChat(m.id, aiModel(), [{ role: 'system', content: sys }, ...aiHistory(), { role: 'user', content: text }]);
    } catch (e) { offline(); ai.busy = false; renderAi(); }
    return;
  }
  renderAi();
  setTimeout(() => { offline(); ai.busy = false; renderAi(); }, 260);
}

function onAiEvent(p) {
  if (p.kind === 'pull') {
    if (!ai.pull || ai.pull.id !== p.id) return;
    ai.pull.status = p.status;
    if (p.total) ai.pull.pct = Math.min(100, Math.round((p.completed / p.total) * 100));
    if (store.settings.scope === 'ai' && ai.setup) $('.ai-setup').innerHTML = setupHtml();
    return;
  }
  if (p.id === (ai.pull && ai.pull.id)) {
    if (p.kind === 'error') { toast(`Download: ${p.text}`, { err: true }); }
    if (p.kind === 'done') { const model = ai.pull.model; ai.pull = null; ai.working = ''; toast(`Modelo ${model} pronto`); store.settings.aiModel = store.settings.aiModel || model; persist(); refreshAi(); }
    return;
  }
  const m = ai.msgs.find((x) => x.id === p.id);
  if (!m) return;
  if (p.kind === 'chunk') { m.text += p.text; paintLastBubble(m); }
  else if (p.kind === 'error') {
    // A IA falhou: responde com o motor integrado, para a pergunta não ficar sem resposta.
    m.fail = p.text;
  } else if (p.kind === 'done') {
    ai.busy = false;
    if (!m.text) {
      const q = [...ai.msgs].reverse().find((x) => x.role === 'user')?.text || '';
      m.text = Assistant.answer(q, aiContext()).text + (m.fail ? `\n\n_(${L('A IA local falhou', 'The local AI failed')}: ${m.fail}. ${L('Respondi com o motor integrado.', 'I answered with the built-in engine.')})_` : '');
    }
    renderAi();
    refreshAi();
  }
}
T?.event.listen('ai', (e) => onAiEvent(e.payload));

$('#aiview').addEventListener('click', async (e) => {
  const apply = e.target.closest('[data-ai-apply]');
  const skip = e.target.closest('[data-ai-skip]');
  if (apply || skip) {
    const mid = apply ? apply.dataset.aiApply : skip.dataset.aiSkip;
    const m = ai.msgs.find((x) => x.id === mid);
    if (!m?.plan || m.plan.done) return;
    m.plan.done = true;
    if (skip) { aiPush({ text: L('Está bem, não mudei nada.', "OK, I didn't change anything.") }); return; }
    ai.busy = true;
    renderAi();
    const out = await aiRunPlan(m.plan);
    ai.busy = false;
    perfState.os = null; nvState.st = null;
    aiPush({ text: `**${m.plan.name}**\n${out.map((x) => `- ${x}`).join('\n')}\n${L('Feito. Os efeitos aplicam-se na próxima vez que abrires o jogo.', 'Done. The changes take effect the next time you open the game.')}` });
    return;
  }
  const q = e.target.closest('[data-ai-q]');
  if (q) { sendAi(q.dataset.aiQ); return; }
  const mode = e.target.closest('[data-ai-mode]');
  if (mode) { setSettingQuiet('aiMode', mode.dataset.aiMode); renderAi(); return; }
  const b = e.target.closest('[data-ai]');
  if (!b) return;
  const act = b.dataset.ai;
  if (act === 'setup') { ai.setup = !ai.setup; renderAi(); if (ai.setup) refreshAi(); }
  else if (act === 'stop') { api.aiStop(); ai.busy = false; const m = ai.msgs.find((x) => x.id === ai.cur); if (m && !m.text) m.text = '_(Interrompido)_'; renderAi(); }
  else if (act === 'install') {
    ai.working = 'install'; renderAi();
    try { await api.aiInstall(); toast('IA local instalada'); } catch (err) { toast(`Instalação: ${err}`, { err: true }); }
    ai.working = ''; refreshAi();
  } else if (act === 'start') {
    ai.working = 'start'; renderAi();
    try { await api.aiStart(); } catch (err) { toast(String(err), { err: true }); }
    ai.working = ''; refreshAi();
  } else if (act === 'pull') {
    const model = b.dataset.model;
    const id = uid();
    ai.working = 'pull'; ai.pull = { id, model, status: 'A começar…', pct: null };
    renderAi();
    try { await api.aiPull(id, model); } catch (err) { toast(String(err), { err: true }); ai.pull = null; ai.working = ''; renderAi(); }
  }
});
$('#aiview').addEventListener('change', (e) => { if (e.target.id === 'ai-model') setSettingQuiet('aiModel', e.target.value); });
$('#aiview').addEventListener('submit', (e) => { e.preventDefault(); sendAi($('#ai-in').value); });
$('#aiview').addEventListener('keydown', (e) => {
  if (e.target.id === 'ai-in' && e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendAi(e.target.value); }
});
$('#aiview').addEventListener('input', (e) => { if (e.target.id === 'ai-in') { e.target.style.height = 'auto'; e.target.style.height = `${Math.min(140, e.target.scrollHeight)}px`; } });
function setSettingQuiet(k, v) { store.settings[k] = v; persist(); }

function enterAi() {
  if (!ai.msgs.length) ai.msgs.push({ role: 'assistant', text: Assistant.answer('hello', aiContext()).text });
  if (!store.hw && !perfState.loading) loadHardware();
  renderAi();
  refreshAi();
  requestAnimationFrame(() => $('#ai-in')?.focus());
}


/* ---------------- Ligação ao servidor CodeNext (visível nas Definições) ---------------- */
const srv = { info: null, checking: false, at: 0 };

async function checkServer(manual = false) {
  if (srv.checking) return;
  srv.checking = true;
  paintServer();
  try {
    srv.info = await api.serverLink(store.settings.serverPing !== false);
    srv.at = Date.now();
    if (manual) toast(srv.info.online ? `Ligado ao servidor da CodeNext (${srv.info.rttMs} ms)` : srv.info.error || 'Sem ligação ao servidor', { err: !srv.info.online });
  } catch (e) {
    srv.info = { online: false, origin: '', channel: '', published: '', rttMs: 0, registered: false, idShort: '', error: String(e) };
    if (manual) toast(String(e), { err: true });
  }
  srv.checking = false;
  paintServer();
}

function paintServer() {
  const box = $('#srv-link');
  if (!box) return;
  const i = srv.info;
  const when = srv.at ? new Date(srv.at).toLocaleString(I18N.locale, { dateStyle: 'short', timeStyle: 'short' }) : '';
  const rows = [];
  if (i) {
    rows.push(['Servidor', esc(i.origin.replace(/^https?:\/\//, ''))]);
    rows.push(['Canal de atualizações', esc(i.channel)]);
    rows.push(['Versão publicada', i.published ? esc(i.published) : '—']);
    if (i.online) rows.push(['Latência', `${i.rttMs} ms`]);
    rows.push(['Este dispositivo', store.settings.serverPing === false ? 'Registo desligado' : i.registered ? `Registado${i.idShort ? ` (${esc(i.idShort)}…)` : ''}` : 'Ainda não registado']);
  }
  const state = srv.checking ? 'A ligar…' : !i ? 'Ainda sem verificação' : i.online ? 'Ligado ao servidor da CodeNext' : 'Sem ligação';
  const dot = !i || srv.checking ? '#8a8a96' : i.online ? '#3ecf8e' : '#ef5350';
  box.innerHTML = `<div class="sm-row"><span class="sm-txt"><b><span aria-hidden="true" style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${dot};margin-right:8px"></span>${state}</b><small>${esc((i && i.error) || (when ? `Última verificação: ${when}.` : 'Verifica ao abrir e de 12 em 12 horas.'))}</small></span><button type="button" class="btn ghost small" data-srvlink="check" ${srv.checking ? 'disabled' : ''}>Testar ligação</button></div>`
    + (rows.length ? `<dl class="sm-stats">${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>` : '');
}
document.addEventListener('click', (e) => { if (e.target.closest('[data-srvlink]')) checkServer(true); });

/* ---------------- Atualização do próprio Launcher ---------------- */
function betaOn() { return store.settings.betaUpdates === true; }
function communityOn() { return store.settings.communityBuilds === true; }

const selfUpd = { info: null, checking: false, at: 0, err: '', applying: false, version: '' };

async function checkSelfUpdate(manual = false) {
  if (selfUpd.checking || selfUpd.applying) return;
  selfUpd.checking = true;
  selfUpd.err = '';
  paintSelfUpd();
  try {
    selfUpd.info = await api.selfCheck();
    selfUpd.at = Date.now();
    if (selfUpd.info) {
      if (manual || selfUpd.info.version !== store.settings.seenUpdate) {
        toast(`Launcher ${selfUpd.info.version} disponível`, { action: ['Ver', () => openSettings('about')] });
        store.settings.seenUpdate = selfUpd.info.version;
        persist();
      }
    } else if (manual) toast('O Launcher está atualizado');
  } catch (e) {
    selfUpd.err = String(e);
    if (manual) toast(`Atualizações do Launcher: ${e}`, { err: true });
  }
  selfUpd.checking = false;
  paintSelfUpd();
}

async function applySelfUpdate() {
  const u = selfUpd.info;
  if (!u || selfUpd.applying) return;
  if (u.channel === 'community' && !(await confirmDlg('Instalar uma build da comunidade?', 'Esta versão não foi feita pela CodeNext: é de uma pessoa da comunidade. Vai substituir o teu Launcher por ela. Continuar?'))) return;
  selfUpd.applying = true;
  paintSelfUpd();
  toast(`A descarregar o Launcher ${u.version}…`);
  try {
    await api.selfApply(u.downloadUrl, u.sha256 || '');
    toast('Atualizado! A reiniciar…');
  } catch (e) {
    selfUpd.applying = false;
    selfUpd.err = String(e);
    toast(String(e), { err: true });
    paintSelfUpd();
  }
}

function paintSelfUpd() {
  const box = $('#self-upd');
  const gear = $('#btn-settings');
  if (gear) gear.classList.toggle('has-dot', !!selfUpd.info);
  if (!box) return;
  const u = selfUpd.info;
  const when = selfUpd.at ? `Última verificação: ${new Date(selfUpd.at).toLocaleString(I18N.locale, { dateStyle: 'short', timeStyle: 'short' })}.` : '';
  box.innerHTML = u
    ? `<div class="sm-row"><span class="sm-txt"><b>Nova versão: ${esc(u.version)}${u.channel === 'beta' ? ' <span class="pill">beta</span>' : u.channel === 'community' ? ' <span class="pill">comunidade</span>' : ''}</b><small>Estás na ${esc(u.current)}. ${esc(when)}</small></span><button type="button" class="btn primary small" data-selfupd="apply" ${selfUpd.applying ? 'disabled' : ''}>${selfUpd.applying ? 'A atualizar…' : 'Atualizar agora'}</button></div>
       ${u.notes ? `<div class="sm-notes"><b>Novidades</b>${mdLite(u.notes)}</div>` : ''}
       ${u.channel === 'community' ? '<p class="hint sm-pad">Build da comunidade: feita por uma pessoa da comunidade a partir do código aberto, não pela CodeNext. Foi analisada e aprovada, mas isso não é uma garantia. Para voltar à oficial, desliga esta opção e reinstala a estável.</p>' : ''}
       <p class="hint sm-pad">A app descarrega o ficheiro, confere-o${u.sha256 ? ' (SHA‑256)' : ''}, substitui-se a si própria e reinicia. A biblioteca e a IA não são tocadas.</p>`
    : `<div class="sm-row"><span class="sm-txt"><b>${selfUpd.checking ? 'A procurar…' : 'O Launcher está atualizado'}</b><small>${esc(selfUpd.err || when || 'Ainda sem verificação.')}</small></span><button type="button" class="btn ghost small" data-selfupd="check" ${selfUpd.checking ? 'disabled' : ''}>Procurar agora</button></div>`;
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-selfupd]');
  if (!b) return;
  if (b.dataset.selfupd === 'check') checkSelfUpdate(true); else applySelfUpdate();
});





/* ---------------- Pronta a jogar ---------------- */
const readyOn = () => store.settings.readyOn === true && (store.settings.readyNames || []).length > 0 && !!T;
const readyPending = new Map(); // idDoJogo → { paths, at }
const fmtMb = (mb) => (mb >= 1024 ? `${(mb / 1024).toFixed(1)} GB` : `${mb} MB`);
const readyApi = {
  list: () => api.readyList().then((l) => (Array.isArray(l) ? l : [])).catch(() => []),
};

const dlgReady = $('#dlg-ready');
function readyAsk(a, running) {
  $('#rd-sub').textContent = L(`Para abrir ${a.name}, posso fechar estas apps e libertar ≈ ${fmtMb(running.reduce((n, r) => n + (r.mb || 0), 0))}:`, `To open ${a.name} I can close these apps and free ≈ ${fmtMb(running.reduce((n, r) => n + (r.mb || 0), 0))}:`);
  $('#rd-list').innerHTML = running.map((r) => `<li class="rd-row"><b>${esc(r.name)}</b><span>${esc(r.title || '')}</span><span class="st-val">${esc(fmtMb(r.mb || 0))}</span></li>`).join('');
  $('#rd-always').checked = false;
  dlgReady.returnValue = '';
  dlgReady.showModal();
  return new Promise((res) => dlgReady.addEventListener('close', () => res({ v: dlgReady.returnValue || 'cancel', always: $('#rd-always').checked }), { once: true }));
}

/** Antes de abrir um jogo: devolve false se o utilizador cancelou. */
async function gameReadyPrep(a) {
  if (!readyOn() || !isGameApp(a) || NOT_A_GAME.test(a.name)) return true;
  // Verificação nativa (<1ms) em Rust antes de alguma vez arrancar PowerShell.
  const matched = await api.readyMatching(store.settings.readyNames).catch(() => null);
  if (Array.isArray(matched) && !matched.length) return true;
  let close = store.settings.readyAsk === false;
  let toClose = Array.isArray(matched) ? matched : [];
  if (!close || !toClose.length) {
    const names = new Set(store.settings.readyNames.map((n) => n.toLowerCase()));
    const running = (await readyApi.list()).filter((r) => names.has(String(r.name).toLowerCase()));
    if (!running.length) return true;
    toClose = running.map((r) => r.name);
    if (!close) {
      const { v, always } = await readyAsk(a, running);
      if (v === 'cancel') return false;
      close = v === 'close';
      if (close && always) { store.settings.readyAsk = false; persist(); }
    }
  }
  if (!close) return true;
  toast(L('A preparar o PC…', 'Getting your PC ready…'));
  let res = [];
  try { res = await api.readyClose(toClose, store.settings.readyForce === true); } catch (e) { toast(String(e), { err: true }); return true; }
  const closed = res.filter((r) => r.closed);
  const stuck = res.filter((r) => !r.closed);
  if (store.settings.readyReopen !== false) {
    const paths = closed.map((r) => r.path).filter(Boolean);
    if (paths.length) readyPending.set(a.id, { paths, at: Date.now() });
  }
  if (closed.length) toast(L(`Fechei ${closed.length} app(s): ${closed.map((r) => r.name).join(', ')}`, `Closed ${closed.length} app(s): ${closed.map((r) => r.name).join(', ')}`));
  if (stuck.length) toast(L(`Não fecharam sozinhas: ${stuck.map((r) => r.name).join(', ')}`, `Didn't close on their own: ${stuck.map((r) => r.name).join(', ')}`), { err: true });
  return true;
}
/** Quando o jogo fecha, volta a abrir o que foi fechado. */
function readyReopen(id) {
  const p = readyPending.get(id);
  if (!p) return;
  readyPending.delete(id);
  if (Date.now() - p.at > 12 * 3600e3) return;
  setTimeout(async () => {
    let n = 0;
    for (const path of p.paths) { try { await api.launch(path); n++; } catch { /* já aberta ou movida */ } }
    if (n) toast(L(`Voltei a abrir ${n} app(s)`, `Reopened ${n} app(s)`));
  }, 3000);
}

/* Definições: lista das apps a fechar. */
const readyView = { running: [] };
function paintReady() {
  const saved = store.settings.readyNames || [];
  const byName = new Map(readyView.running.map((r) => [String(r.name).toLowerCase(), r]));
  const names = [...new Set([...saved, ...readyView.running.map((r) => r.name)])];
  $('#rd-apps').innerHTML = names.length
    ? names.sort((a, b) => ((byName.get(b.toLowerCase())?.mb || 0) - (byName.get(a.toLowerCase())?.mb || 0))).map((n) => {
      const r = byName.get(n.toLowerCase());
      return `<li class="sm-row"><label class="check"><input type="checkbox" data-rname="${esc(n)}" ${saved.some((x) => x.toLowerCase() === n.toLowerCase()) ? 'checked' : ''}><span class="box" aria-hidden="true"></span><span class="rd-n"><b>${esc(n)}</b>${r?.title ? `<small>${esc(r.title)}</small>` : ''}</span></label><span class="st-val">${r ? esc(fmtMb(r.mb || 0)) : L('fechada', 'not running')}</span></li>`;
    }).join('')
    : '';
}
$('#rd-scan').addEventListener('click', async () => {
  $('#rd-scan').disabled = true;
  $('#rd-scan-info').textContent = L('A procurar…', 'Looking…');
  readyView.running = await readyApi.list();
  $('#rd-scan').disabled = false;
  $('#rd-scan-info').textContent = readyView.running.length
    ? L('Marca as apps que queres fechar antes de jogar.', 'Tick the apps you want closed before you play.')
    : L('Não encontrei apps abertas que se possam fechar.', "I didn't find open apps that can be closed.");
  paintReady();
});
$('#rd-apps').addEventListener('change', (e) => {
  const n = e.target.dataset?.rname;
  if (!n) return;
  const list = (store.settings.readyNames || []).filter((x) => x.toLowerCase() !== n.toLowerCase());
  if (e.target.checked) list.push(n);
  store.settings.readyNames = list.slice(0, 30);
  persist();
});

/* ---------------- Estatísticas de uso ---------------- */
// store.usage = { 'AAAA-MM-DD': { idDaApp: segundos } }: o tempo de cada dia (hora local), 400 dias.
const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const usage = () => (store.usage ||= {});
function addDaily(id, secs) {
  const day = (usage()[dayKey()] ||= {});
  day[id] = (day[id] || 0) + secs;
}
function sanitizeUsage(v) {
  const out = {};
  if (!v || typeof v !== 'object') return out;
  const keys = Object.keys(v).filter((k) => /^\d{4}-\d{2}-\d{2}$/.test(k)).sort().slice(-400);
  for (const k of keys) {
    const o = {};
    for (const [id, n] of Object.entries(v[k] || {})) if (Number.isFinite(n) && n > 0) o[String(id)] = Math.round(n);
    if (Object.keys(o).length) out[k] = o;
  }
  return out;
}
const statsRange = () => ([7, 30, 90, 0].includes(store.settings.statsRange) ? store.settings.statsRange : 7);

function statsCompute(range) {
  const live = new Set(store.apps.map((a) => a.id));
  const perApp = new Map();
  const days = [];
  if (range === 0) {
    for (const a of store.apps) if (a.playtime > 0) perApp.set(a.id, a.playtime);
  } else {
    const now = new Date();
    for (let i = range - 1; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const by = usage()[dayKey(d)] || {};
      let total = 0;
      for (const [id, n] of Object.entries(by)) if (live.has(id)) { total += n; perApp.set(id, (perApp.get(id) || 0) + n); }
      days.push({ date: d, total });
    }
  }
  const total = [...perApp.values()].reduce((a, b) => a + b, 0);
  const byCat = new Map();
  for (const [id, n] of perApp) { const c = byId(id).category; byCat.set(c, (byCat.get(c) || 0) + n); }
  const top = [...perApp].sort((a, b) => b[1] - a[1]).map(([id, n]) => ({ a: byId(id), n }));
  const active = days.filter((d) => d.total > 0).length;
  return { range, days, total, top, byCat: [...byCat].sort((a, b) => b[1] - a[1]), active };
}

let statsTimer = 0;
function renderStats() {
  const el = $('#statsview');
  if (!el) return;
  const range = statsRange();
  const S = statsCompute(range);
  const rangeSeg = [[7, L('7 dias', '7 days')], [30, L('30 dias', '30 days')], [90, L('90 dias', '90 days')], [0, L('Total', 'All time')]]
    .map(([v, t]) => `<button type="button" role="radio" data-v="${v}" aria-checked="${v === range}" tabindex="${v === range ? 0 : -1}">${t}</button>`).join('');
  const nDays = range || 1;
  const avg = range ? S.total / range : 0;
  const tiles = [
    [L('Tempo total', 'Total time'), fmtTime(S.total) || '0 min'],
    range ? [L('Média por dia', 'Daily average'), fmtTime(avg) || '0 min'] : [L('Apps usadas', 'Apps used'), String(S.top.length)],
    range ? [L('Dias com uso', 'Active days'), `${S.active} / ${range}`] : [L('Jogos', 'Games'), String(S.top.filter((x) => isGameApp(x.a)).length)],
    [L('Mais usada', 'Most used'), S.top[0] ? S.top[0].a.name : '—'],
  ];
  let chart = '';
  if (range) {
    const max = Math.max(1, ...S.days.map((d) => d.total));
    const fmt = (d) => d.toLocaleDateString(I18N.locale, { weekday: 'short', day: 'numeric', month: 'short' });
    const bars = S.days.map((d, i) => `<span class="bar${i === S.days.length - 1 ? ' today' : ''}" style="--h:${(d.total / max * 100).toFixed(1)}%" title="${esc(fmt(d.date))} — ${esc(fmtTime(d.total) || '0 min')}"></span>`).join('');
    const rows = S.days.map((d) => `<tr><th scope="row">${esc(fmt(d.date))}</th><td>${esc(fmtTime(d.total) || '0 min')}</td></tr>`).join('');
    chart = `<section class="st-sec" aria-labelledby="st-ch"><h2 id="st-ch">${L('Por dia', 'Per day')}</h2>
      <div class="st-chart" aria-hidden="true">${bars}</div>
      <div class="st-axis" aria-hidden="true"><span>${esc(S.days[0].date.toLocaleDateString(I18N.locale, { day: 'numeric', month: 'short' }))}</span><span>${L('hoje', 'today')}</span></div>
      <table class="sr-only"><caption>${L('Tempo de uso por dia', 'Usage time per day')}</caption><tbody>${rows}</tbody></table></section>`;
  }
  const max1 = S.top[0]?.n || 1;
  const topHtml = S.top.slice(0, 10).map(({ a, n }) => `<li><span class="st-name"><b>${esc(a.name)}</b><small>${esc(CAT[a.category].name)} · ${esc(SOURCES[a.source].name)}</small></span><span class="st-meter" aria-hidden="true"><i style="width:${(n / max1 * 100).toFixed(1)}%"></i></span><span class="st-val">${esc(fmtTime(n))}${S.total ? ` · ${Math.round((n / S.total) * 100)}%` : ''}</span></li>`).join('');
  const maxC = S.byCat[0]?.[1] || 1;
  const catHtml = S.byCat.map(([c, n]) => `<li><span class="st-name"><b>${esc(CAT[c].name)}</b></span><span class="st-meter" aria-hidden="true"><i style="width:${(n / maxC * 100).toFixed(1)}%;background:hsl(${CAT[c].hue} 70% 58%)"></i></span><span class="st-val">${esc(fmtTime(n))}</span></li>`).join('');
  const empty = !S.total;
  el.innerHTML = `
    <div class="head"><div><p class="kicker">${L('Uso', 'Usage')}</p><h1 id="stats-title" tabindex="-1">${L('Estatísticas de uso', 'Usage statistics')}</h1></div>
      <div class="seg" role="radiogroup" aria-label="${L('Período', 'Period')}" id="st-range">${rangeSeg}</div></div>
    <div class="st-tiles">${tiles.map(([k, v]) => `<div class="st-tile"><span class="st-k">${esc(k)}</span><b class="st-v">${esc(v)}</b></div>`).join('')}</div>
    ${empty ? `<div class="welcome"><h2>${L('Ainda sem tempo de uso neste período', 'No usage recorded in this period yet')}</h2><p class="lead">${L('O Launcher conta o tempo enquanto as tuas apps estão abertas, mesmo com a janela na bandeja. O histórico por dia começa quando esta versão foi instalada.', 'The Launcher counts time while your apps are open, even with the window in the tray. Daily history starts from when this version was installed.')}</p></div>` : `
    ${chart}
    <div class="st-cols">
      <section class="st-sec" aria-labelledby="st-top"><h2 id="st-top">${L('Apps mais usadas', 'Most used apps')}</h2><ul class="st-list">${topHtml}</ul></section>
      <section class="st-sec" aria-labelledby="st-cat"><h2 id="st-cat">${L('Por categoria', 'By category')}</h2><ul class="st-list">${catHtml}</ul></section>
    </div>`}
    <p class="hint">${range ? L('Os dias anteriores a esta versão não têm detalhe; o tempo total de cada app inclui-os (vê "Total").', 'Days before this version have no detail; each app\'s all-time total includes them (see "All time").') : L('Soma de todo o tempo registado, incluindo o anterior ao histórico por dia.', 'Sum of all recorded time, including time from before daily history.')}</p>
    <div class="actions"><button type="button" class="btn ghost small danger-txt" id="st-clear">${L('Apagar histórico por dia', 'Clear daily history')}</button></div>`;
}
$('#statsview').addEventListener('click', async (e) => {
  const b = e.target.closest('#st-range [role="radio"]');
  if (b) { store.settings.statsRange = Number(b.dataset.v); persist(); renderStats(); $(`#st-range [data-v="${b.dataset.v}"]`)?.focus(); return; }
  if (e.target.closest('#st-clear')) {
    if (!(await confirmDlg(L('Apagar o histórico por dia?', 'Clear the daily history?'), L('Os tempos totais de cada app mantêm-se; só se apagam os dias.', 'Each app\'s total time is kept; only the per-day records are deleted.')))) return;
    store.usage = {};
    persist();
    renderStats();
    toast(L('Histórico apagado', 'History cleared'));
  }
});
function statsSoon() {
  if (statsTimer || store.settings.scope !== 'stats') return;
  statsTimer = setTimeout(() => { statsTimer = 0; if (store.settings.scope === 'stats') renderStats(); }, 10000);
}

/* ---------------- Coleções ---------------- */
// Listas do utilizador ("Trabalho", "Para jogar com amigos"…): ordem própria, arrastar e largar.
const cols = () => (store.collections ||= []);
const colById = (id) => cols().find((c) => c.id === id);
const colScopes = () => cols().map((c) => ({ id: `col:${c.id}`, name: c.name, icon: c.q ? 'filter' : 'collection' }));
const allScopes = () => [...ALL_SCOPES, ...colScopes()];
const inColScope = () => store.settings.scope.startsWith('col:');
const curCol = () => (inColScope() ? colById(store.settings.scope.slice(4)) : null);
const newColId = () => `c${uid().replace(/-/g, '').slice(0, 10)}`;
function sanitizeCols(v) {
  const seen = new Set();
  return (Array.isArray(v) ? v : []).map((c) => ({
    id: String(c?.id || newColId()).replace(/[^\w-]/g, '').slice(0, 24),
    name: String(c?.name || '').trim().slice(0, 40),
    ids: Array.isArray(c?.ids) ? [...new Set(c.ids.map(String))] : [],
    q: String(c?.q || '').trim().slice(0, 200),
  })).filter((c) => c.name && c.id && !seen.has(c.id) && seen.add(c.id)).slice(0, 50);
}
function addCollection(name, appId) {
  name = String(name || '').trim().slice(0, 40);
  if (!name) return null;
  let c = cols().find((x) => norm(x.name) === norm(name));
  if (!c) {
    if (cols().length >= 50) { toast(L('Máximo de 50 coleções.', 'Maximum of 50 collections.'), { err: true }); return null; }
    c = { id: newColId(), name, ids: [] };
    cols().push(c);
  }
  if (appId && !c.ids.includes(appId)) c.ids.push(appId);
  persist();
  return c;
}
function colToggle(c, appId, on) {
  const has = c.ids.includes(appId);
  if (on && !has) c.ids.push(appId);
  else if (!on && has) c.ids = c.ids.filter((x) => x !== appId);
  persist();
  render();
}

const dlgCol = $('#dlg-col');
let colApp = null;
function openColDlg(a) {
  colApp = a;
  $('#col-app').textContent = a.name;
  $('#col-new').value = '';
  paintColList();
  dlgCol.showModal();
}
function paintColList() {
  const list = cols().filter((c) => !c.q);
  $('#col-list').innerHTML = list.length
    ? list.map((c) => `<li><label class="check"><input type="checkbox" data-colid="${c.id}" ${c.ids.includes(colApp.id) ? 'checked' : ''}><span class="box" aria-hidden="true"></span>${esc(c.name)}</label></li>`).join('')
    : `<li class="hint">${L('Ainda não tens coleções. Cria a primeira em baixo.', 'You have no collections yet. Create the first one below.')}</li>`;
}
$('#col-list').addEventListener('change', (e) => {
  const c = colById(e.target.dataset?.colid);
  if (c && colApp) colToggle(c, colApp.id, e.target.checked);
});
function colCreateFromDlg() {
  const inp = $('#col-new');
  const c = addCollection(inp.value, colApp?.id);
  if (!c) return;
  inp.value = '';
  paintColList();
  render();
  toast(L(`${colApp.name} adicionada a "${c.name}"`, `${colApp.name} added to "${c.name}"`));
}
$('#col-create').addEventListener('click', colCreateFromDlg);
$('#col-new').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); colCreateFromDlg(); } });

const dlgColName = $('#dlg-colname');
let colNameFor = null;
function openColName(c = null) {
  colNameFor = c;
  $('#cn-title').textContent = c ? L('Renomear coleção', 'Rename collection') : L('Nova coleção', 'New collection');
  $('#form-colname').elements.name.value = c ? c.name : '';
  dlgColName.showModal();
  $('#form-colname').elements.name.select();
}
$('#form-colname').addEventListener('submit', (e) => {
  if (e.submitter?.value !== 'save') return;
  const name = $('#form-colname').elements.name.value.trim();
  if (!name) return;
  if (colNameFor) { colNameFor.name = name.slice(0, 40); persist(); render(); }
  else { const c = addCollection(name); if (c) setScope(`col:${c.id}`, true); }
});
$('#col-rename').addEventListener('click', () => { const c = curCol(); if (c) openColName(c); });
$('#col-delete').addEventListener('click', async () => {
  const c = curCol();
  if (!c || !(await confirmDlg(L(`Apagar a coleção "${c.name}"?`, `Delete the collection "${c.name}"?`), L('As apps não são removidas da biblioteca, só deixam de estar nesta lista.', 'The apps are not removed from the library, they just leave this list.')))) return;
  const idx = cols().indexOf(c);
  store.collections = cols().filter((x) => x !== c);
  persist();
  setScope('all', true);
  toast(L(`Coleção "${c.name}" apagada`, `Collection "${c.name}" deleted`), { action: [L('Anular', 'Undo'), () => { cols().splice(idx, 0, c); persist(); setScope(`col:${c.id}`); }] });
});
$('#nav-col').addEventListener('click', (e) => { if (e.target.closest('[data-newcol]')) openColName(null); });

function colMove(a, d) {
  const c = curCol();
  if (!c) return;
  const order = filtered().map((x) => x.id);
  const i = order.indexOf(a.id);
  const j = i + d;
  if (i < 0 || j < 0 || j >= order.length) return;
  [order[i], order[j]] = [order[j], order[i]];
  c.ids = [...order, ...c.ids.filter((x) => !order.includes(x))];
  persist();
  render();
  focusCard(a.id);
}
function colSetOrder(dragged, beforeId) {
  const c = curCol();
  if (!c) return;
  const order = filtered().map((x) => x.id).filter((x) => x !== dragged);
  const at = beforeId ? order.indexOf(beforeId) : -1;
  order.splice(at < 0 ? order.length : at, 0, dragged);
  c.ids = [...order, ...c.ids.filter((x) => !order.includes(x))];
  persist();
  render();
}

/* Arrastar: uma app para uma coleção da barra lateral, ou para reordenar dentro da coleção. */
let dragId = null;
const clearDrop = () => document.querySelectorAll('.drop, .drop-before').forEach((x) => x.classList.remove('drop', 'drop-before'));
document.addEventListener('dragstart', (e) => {
  const li = e.target.closest?.('.card');
  if (!li) return;
  dragId = li.dataset.id;
  e.dataTransfer.effectAllowed = 'copyMove';
  e.dataTransfer.setData('text/plain', dragId);
  li.classList.add('dragging');
});
document.addEventListener('dragend', () => { dragId = null; clearDrop(); document.querySelectorAll('.dragging').forEach((x) => x.classList.remove('dragging')); });
$('#nav-col').addEventListener('dragover', (e) => {
  const b = e.target.closest('[data-scope^="col:"]');
  if (!b || !dragId) return;
  e.preventDefault();
  clearDrop();
  b.classList.add('drop');
});
$('#nav-col').addEventListener('dragleave', clearDrop);
$('#nav-col').addEventListener('drop', (e) => {
  const b = e.target.closest('[data-scope^="col:"]');
  const c = b && colById(b.dataset.scope.slice(4));
  const a = byId(dragId);
  clearDrop();
  if (!c || !a) return;
  e.preventDefault();
  colToggle(c, a.id, true);
  toast(L(`${a.name} adicionada a "${c.name}"`, `${a.name} added to "${c.name}"`));
});
const manualCol = () => inColScope() && !curCol()?.q && (store.settings.colSort || 'manual') === 'manual' && !view.tag && !view.q && view.state === 'all';
$('#results').addEventListener('dragover', (e) => {
  if (!dragId || !manualCol()) return;
  e.preventDefault();
  clearDrop();
  const li = e.target.closest('.card');
  if (li && li.dataset.id !== dragId) li.classList.add('drop-before');
});
$('#results').addEventListener('drop', (e) => {
  if (!dragId || !manualCol()) return;
  e.preventDefault();
  const li = e.target.closest('.card');
  const id = dragId;
  clearDrop();
  colSetOrder(id, li && li.dataset.id !== id ? li.dataset.id : null);
});

/* ---------------- Bandeja do sistema ---------------- */
let trayKey = '';
function syncTray() {
  if (!T) return;
  const favs = store.apps.filter((a) => a.fav).sort((a, b) => a.name.localeCompare(b.name, I18N.locale));
  const recent = favs.length ? [] : [...store.apps].filter((a) => a.lastLaunch).sort((a, b) => b.lastLaunch - a.lastLaunch);
  const items = (favs.length ? favs : recent).slice(0, 10).map((a) => ({ id: a.id, name: a.name }));
  const closeToTray = store.settings.closeToTray !== false;
  const labels = { open: L('Abrir o CodeNext Launcher', 'Open CodeNext Launcher'), quit: L('Sair', 'Quit'), favorites: L('Favoritas', 'Favorites'), recent: L('Recentes', 'Recent'), empty: L('Ainda sem apps', 'No apps yet') };
  const key = JSON.stringify([items, favs.length === 0, closeToTray, I18N.lang]);
  if (key === trayKey) return;
  trayKey = key;
  api.setTray(items, favs.length === 0, labels, closeToTray).catch(() => { trayKey = ''; });
}
let traySoon = 0;
const syncTraySoon = () => { clearTimeout(traySoon); traySoon = setTimeout(syncTray, 400); };
T?.event.listen('tray-launch', (e) => { const a = byId(e.payload); if (a) launchApp(a); });


/* ---------------- Atalho global ---------------- */
const HK_DEFAULT = 'Ctrl+Alt+Space';
const hkValue = () => (store.settings.hotkey === undefined ? HK_DEFAULT : store.settings.hotkey);
function hkShow(text) {
  const el = $('#hk-show');
  if (el) el.textContent = text || hkValue() || L('Desativado', 'Off');
}
async function hkApply(v) {
  const prev = hkValue();
  try {
    await api.setHotkey(v);
    store.settings.hotkey = v;
    persist();
  } catch (e) {
    toast(`${L('Não foi possível usar esse atalho', 'Could not use that shortcut')}: ${e}`, { err: true });
    try { await api.setHotkey(prev); } catch { /* sem atalho */ }
  }
  hkShow();
}
const HK_KEYS = { Space: 'Space', ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right', Backquote: '`', Enter: 'Enter', Tab: 'Tab', Minus: '-', Equal: '=' };
function hkFromEvent(e) {
  const c = e.code;
  const key = /^Key[A-Z]$/.test(c) ? c.slice(3) : /^Digit\d$/.test(c) ? c.slice(5) : /^F\d{1,2}$/.test(c) ? c : HK_KEYS[c];
  if (!key) return null;
  const mods = [e.ctrlKey && 'Ctrl', e.altKey && 'Alt', e.shiftKey && 'Shift', e.metaKey && 'Super'].filter(Boolean);
  return mods.length ? [...mods, key].join('+') : null;
}
let hkCapturing = false;
function hkCapture() {
  if (hkCapturing) return;
  hkCapturing = true;
  hkShow(L('Prime as teclas… (Esc cancela)', 'Press the keys… (Esc cancels)'));
  const done = () => { hkCapturing = false; document.removeEventListener('keydown', onKey, true); hkShow(); };
  const onKey = (e) => {
    if (['Control', 'Alt', 'Shift', 'Meta'].includes(e.key)) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.key === 'Escape') return done();
    const accel = hkFromEvent(e);
    if (!accel) { toast(L('Usa pelo menos Ctrl, Alt, Shift ou Win com uma tecla.', 'Use at least Ctrl, Alt, Shift or Win with a key.')); return; }
    done();
    hkApply(accel);
  };
  document.addEventListener('keydown', onKey, true);
}
$('#hk-change').addEventListener('click', hkCapture);
$('#hk-off').addEventListener('click', () => hkApply(''));

/* Tira da biblioteca o que o Menu Iniciar trouxe mas não é uma app (guias em PDF, desinstaladores…). */
async function cleanJunk() {
  if (!T || store.settings.cleanV >= 3) return;
  try {
    const cand = store.apps.filter((a) => a.source === 'windows' && /\.lnk$/i.test(a.target || ''));
    const ids = new Set(await api.junk(cand.map((a) => ({ id: a.id, name: a.name, target: a.target }))));
    store.settings.cleanV = 3;
    if (!ids.size) { persist(); return; }
    const removed = store.apps.filter((a) => ids.has(a.id));
    store.apps = store.apps.filter((a) => !ids.has(a.id));
    persist();
    render();
    toast(L(`Removi ${removed.length} entradas que não são apps (guias, desinstaladores…)`, `Removed ${removed.length} entries that aren't apps (guides, uninstallers…)`), {
      action: [L('Anular', 'Undo'), () => { store.apps.push(...removed); persist(); render(); }],
    });
  } catch { /* tenta na próxima vez */ }
}

/* ---------------- Animação de entrada ---------------- */
function playIntro() {
  const sp = $('#splash');
  if (!sp) return;
  const done = () => { sp.remove(); root.classList.remove('intro'); };
  if (store.settings.motion === 'reduce' || store.settings.intro === false) { done(); return; }
  const soft = motionReduced() && store.settings.motion !== 'full';
  if (soft) sp.classList.add('soft');
  sp.classList.add('go');
  setTimeout(() => { if (!soft) root.classList.add('intro'); sp.classList.add('out'); setTimeout(done, 700); }, soft ? 1100 : 1350);
}

/* ---------------- Arranque ---------------- */
(async () => {
  for (const el of document.querySelectorAll('[data-ico]')) el.innerHTML = ICONS[el.dataset.ico];
  $('#ico-search').innerHTML = ICONS.search;
  await loadStore();
  store.perf = { ...DEFAULT_PERF, ...(store.perf || {}), cls: { ...(store.perf?.cls || {}) } };
  if (!allScopes().some((s) => s.id === store.settings.scope)) store.settings.scope = 'home';
  if (store.settings.scope === 'perf') enterPerf();
  if (store.settings.scope === 'ai') enterAi();
  applySettings();
  render();
  if (await api.startedHidden().catch(() => false)) { $('#splash')?.remove(); } else {
    await win?.show();
    playIntro();
    await win?.setFocus();
  }
  lastCheck = Date.now();
  await refreshReady();
  loadImages();
  api.setLang(I18N.lang).catch(() => {});
  cleanJunk();
  syncTray();
  if (T) api.setHotkey(hkValue()).catch((e) => toast(`${L('O atalho global não ficou ativo', 'The global shortcut is not active')}: ${e}`, { err: true }));
  store.apps.forEach(ensureCdnArt);
  store.apps.forEach(ensureAppShots);
  setTimeout(() => { if (store.settings.autoUpdate !== false) checkSelfUpdate(false); }, 9000);
  setTimeout(() => checkServer(false), 4000);
  setInterval(() => checkServer(false), 12 * 3600e3);
  setInterval(() => { if (store.settings.autoUpdate !== false) checkSelfUpdate(false); }, 12 * 3600e3);
  queueWatch();
  window.Extras?.init();
  await doImport(true);
  await checkUpdates(false, false);
  if (Date.now() - store.updatesAt > 6 * 3600e3) checkUpdates(false, true);
})();
