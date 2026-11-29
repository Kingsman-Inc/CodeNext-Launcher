// CodeNext Launcher — temas. As cores vêm das apps CodeNext (lidas, não alteradas):
//   Next Browser (toolbar.html)  → grupo "Next Browser"
//   Kings Hub / File Explorer    → grupo "Apps CodeNext" (AppThemePresets.kt, theme.ts)
//   CodeNext IDE                 → grupo "Editor" (customizationStore.js)
// Como no Vibri, um tema pode ter só 3–4 cores: o resto (superfícies, bordas, texto
// secundário, realce) é derivado por mistura de cores. Os temas do Browser trazem tudo explícito.
(function (root) {
  'use strict';

  const hexToRgb = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const toHex = (c) => '#' + c.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  const mix = (a, b, t) => { const x = hexToRgb(a), y = hexToRgb(b); return toHex(x.map((v, i) => v + (y[i] - v) * t)); };
  const lum = (h) => {
    const c = hexToRgb(h).map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); });
    return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  };

  const G = { browser: 'Next Browser', apps: 'Apps CodeNext', editor: 'Editor CodeNext' };

  // Temas completos do Next Browser (valores exatos de toolbar.html).
  const full = (id, name, bg, s1, s2, s3, s4, accent, focus, text, muted) => ({ id, name, g: 'browser', dark: true, bg, s1, s2, s3, s4, line: s3, accent, focus, text, muted });
  // Temas curtos: bg + superfícies + texto + realce; o resto é derivado.
  const short = (id, name, g, dark, bg, s1, s2, text, muted, accent) => ({ id, name, g, dark, bg, s1, s2, text, muted, accent });
  // Temas do editor: só têm fundo, barra lateral, realce e texto.
  const editor = (id, name, a, b, accent, text, dark = true) => {
    const [lo, hi] = lum(a) <= lum(b) ? [a, b] : [b, a];
    return short(id, name, 'editor', dark, lo, hi, null, text, null, accent);
  };

  const THEMES = [
    full('obsidian', 'Obsidian', '#111115', '#18181d', '#212128', '#2c2c36', '#383845', '#6366f1', '#818cf8', '#f4f4f6', '#9494a6'),
    full('oled', 'OLED', '#000000', '#0a0a0d', '#141418', '#1e1e24', '#2b2b34', '#38bdf8', '#38bdf8', '#f8fafc', '#8e8e9f'),
    full('sapphire', 'Sapphire', '#0a0f18', '#101726', '#172238', '#202f4c', '#2b3d61', '#3b82f6', '#60a5fa', '#f0f6fc', '#8b9bb4'),
    full('emerald', 'Emerald', '#080e0b', '#0d1712', '#14231b', '#1c3327', '#254233', '#10b981', '#34d399', '#f2fcf6', '#85a894'),
    full('violet', 'Violet', '#11091b', '#190e28', '#24143a', '#321c4f', '#402465', '#a855f7', '#c084fc', '#faf5ff', '#a894c2'),
    full('ruby', 'Ruby', '#14080a', '#1d0c10', '#2a1117', '#3c1820', '#4f1f2a', '#f43f5e', '#fb7185', '#fff1f2', '#b58d94'),
    full('amber', 'Amber', '#141311', '#1c1a17', '#262420', '#36322b', '#454037', '#f59e0b', '#fbbf24', '#fefce8', '#a8a090'),

    short('neutro', 'Neutro', 'apps', true, '#141518', '#25262b', '#2b2d31', '#f2f3f5', '#949ba4', '#6b8cae'),
    short('claro', 'Claro', 'apps', false, '#f2f4f8', '#ffffff', '#dfe5ef', '#161a22', '#3d4656', '#3b45b8'),
    short('cyberpunk', 'Cyberpunk', 'apps', true, '#0a0e14', '#151d2a', '#1a2433', '#eafbff', '#8ec4d0', '#00f0ff'),
    short('kingsman', 'Kingsman', 'apps', true, '#121011', '#231f20', '#2a2224', '#f2e8dc', '#b8a898', '#b08d57'),
    short('aurora', 'Aurora', 'apps', true, '#0f1218', '#1a2230', '#222c40', '#e8fff9', '#9ab8c8', '#7cf0d6'),
    short('agent47', 'Agent 47', 'apps', true, '#09090b', '#121215', '#18181c', '#f4f4f5', '#8c8c95', '#e11d2e'),

    editor('ide-dark', 'Dark+', '#181818', '#1f1f1f', '#007acc', '#cccccc'),
    editor('ide-continental', 'The Continental', '#100f12', '#0a090b', '#f59e0b', '#f3f4f6'),
    editor('ide-arasaka', 'Arasaka', '#0a0406', '#050203', '#ff003c', '#f8fafc'),
    editor('ide-tokyo', 'Tokyo Night', '#1a1b26', '#16161e', '#7aa2f7', '#a9b1d6'),
    editor('ide-dracula', 'Dracula', '#282a36', '#21222c', '#bd93f9', '#f8f8f2'),
    editor('ide-github', 'GitHub Dark', '#0d1117', '#010409', '#58a6ff', '#c9d1d9'),
    editor('ide-neon', 'Cyberpunk Neon', '#0a0e1a', '#070a13', '#00ffcc', '#e2e8f0'),
  ];

  const SYSTEM = { id: 'system', name: 'Seguir o sistema', g: 'system' };

  /** Variáveis CSS finais de um tema (com realce personalizado opcional). */
  function resolve(theme, accentOverride) {
    const t = theme;
    const dark = t.dark !== false;
    const text = t.text;
    const bg = t.bg;
    const s1 = t.s1 || mix(bg, text, 0.06);
    const s2 = t.s2 || mix(s1, text, 0.07);
    const s3 = t.s3 || mix(s2, text, 0.08);
    const s4 = t.s4 || mix(s2, text, dark ? 0.16 : 0.18);
    const accent = accentOverride || t.accent;
    const focus = (accentOverride ? null : t.focus) || (dark ? mix(accent, '#ffffff', 0.28) : mix(accent, '#000000', 0.15));
    const rgb = hexToRgb(accent).join(', ');
    return {
      '--bg': bg, '--s1': s1, '--s2': s2, '--s3': s3, '--s4': s4,
      '--line': t.line || mix(s2, text, dark ? 0.1 : 0.12),
      '--text': text,
      '--muted': t.muted || mix(text, bg, 0.45),
      '--accent': accent,
      '--glow': `rgba(${rgb}, ${dark ? 0.35 : 0.28})`,
      '--focus': focus,
      '--chip': dark ? 'rgba(255, 255, 255, 0.05)' : 'rgba(0, 0, 0, 0.05)',
      '--on-accent': lum(accent) > 0.42 ? '#0b0c10' : '#ffffff',
      colorScheme: dark ? 'dark' : 'light',
    };
  }

  const api = { THEMES, GROUPS: G, SYSTEM, resolve, mix, lum, hexToRgb };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.ThemeKit = api;
})(typeof window !== 'undefined' ? window : globalThis);
