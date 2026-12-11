// CodeNext Launcher — categorias, plataformas, temas e regras de classificação.

/* Ícones em traço (24×24). */
const ICONS = {
  filter: '<path d="M3 5h18l-7 8v6l-4-2v-4z"/>',
  home: '<path d="M3 11.5 12 4l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  all: '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
  fav: '<path d="m12 3 2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1-4.4-4.3 6.1-.9z"/>',
  recent: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  dev: '<path d="m8 8-5 4 5 4M16 8l5 4-5 4M14 4l-4 16"/>',
  web: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
  prod: '<path d="M9 11l3 3 8-8"/><path d="M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9"/>',
  media: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m10 9 5 3-5 3z"/>',
  games: '<path d="M6 12h4M8 10v4M15 11h.01M18 13h.01"/><path d="M17.3 5H6.7a4 4 0 0 0-4 3.6L2 15a3 3 0 0 0 5.3 2.1L9 15h6l1.7 2.1A3 3 0 0 0 22 15l-.7-6.4a4 4 0 0 0-4-3.6z"/>',
  social: '<path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/>',
  system: '<rect x="2" y="3" width="20" height="14" rx="2"/><path d="M8 21h8M12 17v4"/>',
  tools: '<path d="M14.7 6.3a4 4 0 0 0-5.4 5.4L3 18l3 3 6.3-6.3a4 4 0 0 0 5.4-5.4l-2.5 2.5-2.4-.6-.6-2.4z"/>',
  steam: '<circle cx="12" cy="12" r="9"/><circle cx="15.5" cy="9.5" r="2.5"/><path d="m4 13 5 2M9 15a2 2 0 1 0 1.5 3"/>',
  rockstar: '<path d="M7 20V4h6a4 4 0 0 1 0 8H7M12 12l5 8"/>',
  store: '<path d="M5 8h14l-1 12H6z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
  epic: '<path d="M5 3h14v14l-7 4-7-4z"/><path d="M9 8h6M9 8v6h6"/>',
  windows: '<path d="M3 5.5 11 4v7H3zM13 3.7 21 2.5V11h-8zM3 13h8v7l-8-1.4zM13 13h8v8.5L13 20.3z"/>',
  codenext: '<path d="m7 8-4 4 4 4M17 8l4 4-4 4"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
  more: '<circle cx="12" cy="5" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="12" cy="19" r="1.4"/>',
  x: '<path d="M18 6 6 18M6 6l12 12"/>',
  play: '<path d="M7 4.5v15l13-7.5z"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  download: '<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  calc: '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 7h8M8 12h.01M12 12h.01M16 12h.01M8 16h.01M12 16h.01M16 16h.01"/>',
  globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>',
  upd: '<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5h.01"/>',
  chev_l: '<path d="m15 6-6 6 6 6"/>',
  chev_r: '<path d="m9 6 6 6-6 6"/>',
  pause: '<path d="M8 5v14M16 5v14"/>',
  refresh: '<path d="M21 12a9 9 0 1 1-3-6.7L21 8M21 3v5h-5"/>',
  palette: '<path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.8-.9 1.5-1.9-.3-1 .4-2.1 1.5-2.1H17a4 4 0 0 0 4-4c0-5-4-10-9-10z"/><circle cx="7.5" cy="11" r="1"/><circle cx="10" cy="7.5" r="1"/><circle cx="14.5" cy="7.5" r="1"/>',
  access: '<circle cx="12" cy="5" r="1.6"/><path d="M5 8.5 12 10l7-1.5M12 10v4.5M9 21l3-6.5 3 6.5"/>',
  keys: '<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>',
  spark: '<path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z"/><path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z"/>',
  bolt: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  collection: '<path d="M12 3 3 8l9 5 9-5z"/><path d="m3 13 9 5 9-5M3 17.5l9 5 9-5"/>',
};

/* hue = cor de reserva do mosaico quando a app não tem ícone/capa. */
const CATEGORIES = [
  { id: 'games', name: I18N.L('Jogos', 'Games'), icon: 'games', hue: 350 },
  { id: 'dev', name: I18N.L('Desenvolvimento', 'Development'), icon: 'dev', hue: 245 },
  { id: 'web', name: I18N.L('Internet', 'Internet'), icon: 'web', hue: 200 },
  { id: 'social', name: I18N.L('Comunicação', 'Communication'), icon: 'social', hue: 270 },
  { id: 'media', name: I18N.L('Multimédia', 'Multimedia'), icon: 'media', hue: 305 },
  { id: 'prod', name: I18N.L('Produtividade', 'Productivity'), icon: 'prod', hue: 160 },
  { id: 'system', name: I18N.L('Sistema', 'System'), icon: 'system', hue: 215 },
  { id: 'tools', name: I18N.L('Utilitários', 'Utilities'), icon: 'tools', hue: 35 },
];

const SOURCES = {
  steam: { name: 'Steam', icon: 'steam' },
  epic: { name: 'Epic Games', icon: 'epic' },
  rockstar: { name: 'Rockstar Games', icon: 'rockstar' },
  store: { name: 'Microsoft Store', icon: 'store' },
  windows: { name: 'Windows', icon: 'windows' },
  codenext: { name: 'CodeNext', icon: 'codenext' },
  user: { name: I18N.L('Minhas', 'Mine'), icon: 'user' },
};

/* Apps CodeNext reconhecidas pelo nome ao importar → categoria certa. */
const CODENEXT_APPS = [
  [/next ?browser/i, 'web'], [/codenext.*(ide|studio)|^code ?next$/i, 'dev'], [/fan ?control/i, 'system'],
  [/kings? ?(hub|net)/i, 'social'], [/zyntra|flowdesk/i, 'prod'], [/serralharia ?civil|or[çc]amentos/i, 'prod'], [/vibri/i, 'media'],
  [/games? ?(hub|radar)/i, 'tools'], [/boostora/i, 'system'], [/kelvio/i, 'media'], [/volttrix/i, 'tools'], [/code(nest|next) ?monitor/i, 'system'],
  [/code(next|nest) ?setup/i, 'tools'], [/codenext/i, 'tools'],
];

/* Palavras-chave → categoria (só para apps importadas sem categoria). */
const KEYWORDS = [
  ['games', /game|steam|epic|xbox|minecraft|launcher|riot|valorant|league|battle\.?net|origin|ubisoft|gog|roblox|fortnite/i],
  ['dev', /code|studio|git|python|node|rust|java|terminal|powershell|cmd|docker|android|sdk|visual|jetbrains|intellij|pycharm|sql|postman|vim|putty|wsl/i],
  ['web', /chrome|edge|firefox|brave|opera|browser|vivaldi|tor browser/i],
  ['social', /discord|teams|slack|whatsapp|telegram|zoom|skype|signal|messenger|outlook|mail/i],
  ['media', /vlc|spotify|obs|photo|video|music|audio|media|player|premiere|resolve|gimp|blender|audacity|netflix|youtube|image|paint|camera|clipchamp|capcut/i],
  ['prod', /word|excel|powerpoint|office|notion|onenote|obsidian|calendar|todo|notes|pdf|acrobat|libreoffice|evernote|onedrive|drive|dropbox/i],
  ['system', /settings|definiç|control|task ?manager|device|disk|monitor|driver|nvidia|amd|intel|registry|regedit|hardware|fan|msi|afterburner|cpu|gpu|windows security|update/i],
];

function guessCategory(name, source) {
  if (source === 'steam' || source === 'epic') return 'games';
  for (const [id, re] of KEYWORDS) if (re.test(name)) return id;
  return 'tools';
}

/* Pontos de partida que existem em qualquer Windows (só os que existirem ficam "Prontas"). */
const SEED_APPS = [
  { name: I18N.L('Explorador de Ficheiros', 'File Explorer'), target: '%SystemRoot%\\explorer.exe', category: 'tools', source: 'windows', tags: [I18N.L('ficheiros', 'files')], desc: I18N.L('Pastas, discos e ficheiros.', 'Folders, drives and files.') },
  { name: I18N.L('Bloco de Notas', 'Notepad'), target: '%SystemRoot%\\System32\\notepad.exe', category: 'prod', source: 'windows', tags: [I18N.L('texto', 'text')], desc: I18N.L('Editor de texto simples.', 'Simple text editor.') },
  { name: I18N.L('Calculadora', 'Calculator'), target: 'calculator:', icon: '%SystemRoot%\\System32\\calc.exe', category: 'tools', source: 'windows', tags: [], desc: I18N.L('Contas rápidas e conversões.', 'Quick math and conversions.') },
  { name: I18N.L('Linha de Comandos', 'Command Prompt'), target: '%SystemRoot%\\System32\\cmd.exe', category: 'dev', source: 'windows', tags: ['terminal'], desc: I18N.L('Consola clássica do Windows.', 'The classic Windows console.') },
  { name: 'PowerShell', target: '%SystemRoot%\\System32\\WindowsPowerShell\\v1.0\\powershell.exe', category: 'dev', source: 'windows', tags: ['terminal'], desc: I18N.L('Shell e scripting do Windows.', 'Windows shell and scripting.') },
  { name: I18N.L('Gestor de Tarefas', 'Task Manager'), target: '%SystemRoot%\\System32\\Taskmgr.exe', category: 'system', source: 'windows', tags: [I18N.L('processos', 'processes')], desc: I18N.L('Processos, desempenho e arranque.', 'Processes, performance and startup.') },
  { name: I18N.L('Definições', 'Settings'), target: 'ms-settings:', icon: '%SystemRoot%\\ImmersiveControlPanel\\SystemSettings.exe', category: 'system', source: 'windows', tags: [], desc: I18N.L('Definições do Windows.', 'Windows settings.') },
  { name: I18N.L('Painel de Controlo', 'Control Panel'), target: '%SystemRoot%\\System32\\control.exe', category: 'system', source: 'windows', tags: [], desc: I18N.L('Opções clássicas do sistema.', 'Classic system options.') },
  { name: I18N.L('Monitor de Recursos', 'Resource Monitor'), target: '%SystemRoot%\\System32\\resmon.exe', category: 'system', source: 'windows', tags: [I18N.L('desempenho', 'performance')], desc: I18N.L('CPU, memória, disco e rede em detalhe.', 'CPU, memory, disk and network in detail.') },
  { name: I18N.L('Ferramenta de Recorte', 'Snipping Tool'), target: 'shell:AppsFolder\\Microsoft.ScreenSketch_8wekyb3d8bbwe!App', category: 'tools', source: 'windows', tags: [I18N.L('captura', 'capture')], desc: I18N.L('Captura uma zona do ecrã.', 'Captures an area of the screen.') },
];
