// CodeNext Launcher — modelo de desempenho (estimativa APROXIMADA de FPS).
// Sem rede e sem dependências: classifica CPU/GPU por tabelas de desempenho relativo
// e compara com o "peso" de cada jogo. Serve para decidir predefinições, não é um benchmark.
(function (root) {
  'use strict';
  const L = (pt, en) => (root.I18N ? root.I18N.L(pt, en) : pt);

  /* ---------- GPU: desempenho relativo (RTX 3060 desktop = 100, 1080p, rasterização) ---------- */
  const NV30 = { 3050: 62, 3060: 100, '3060 ti': 130, 3070: 150, '3070 ti': 160, 3080: 195, '3080 ti': 220, 3090: 235, '3090 ti': 250 };
  const NV20 = { 2060: 80, '2060 super': 95, 2070: 100, '2070 super': 110, 2080: 125, '2080 super': 130, '2080 ti': 150 };
  const NV40 = { 4050: 85, 4060: 125, '4060 ti': 150, 4070: 185, '4070 super': 215, '4070 ti': 235, '4070 ti super': 260, 4080: 300, '4080 super': 310, 4090: 430 };
  const NV50 = { 5050: 110, 5060: 165, '5060 ti': 195, 5070: 240, '5070 ti': 300, 5080: 370, 5090: 520 };
  const GTX = { 1050: 30, '1050 ti': 38, 1060: 52, 1070: 68, '1070 ti': 76, 1080: 85, '1080 ti': 105, 1650: 40, '1650 super': 52, 1660: 58, '1660 super': 63, '1660 ti': 66 };
  // Variantes portáteis: fração do desktop equivalente (potência limitada).
  const NV_MOBILE = { 4090: 0.6, 4080: 0.72, 4070: 0.8, 4060: 0.88, 4050: 0.95, 3080: 0.8, 3070: 0.85, 3060: 0.95, 3050: 0.9, 5090: 0.64, 5080: 0.7, 5070: 0.72, 5060: 0.85, 5050: 0.85 };
  const AMD = {
    580: 45, '5500 xt': 48, '5600 xt': 78, 5700: 92, '5700 xt': 105, '6500 xt': 48, 6600: 100, '6600 xt': 115, '6650 xt': 120, 6700: 130, '6700 xt': 150,
    '6750 xt': 160, 6800: 190, '6800 xt': 220, '6900 xt': 240, '6950 xt': 260, 7600: 125, '7600 xt': 140, '7700 xt': 180, '7800 xt': 210,
    '7900 gre': 235, '7900 xt': 260, '7900 xtx': 300, '9060 xt': 170, 9070: 235, '9070 xt': 270,
  };
  const INTEL_ARC = { a380: 55, a580: 90, a750: 105, a770: 125, b570: 100, b580: 120 };

  const gpuTier = (s) => (s < 20 ? L('Gráficos integrados básicos', 'Basic integrated graphics') : s < 45 ? L('Entrada', 'Entry') : s < 80 ? L('Média-baixa', 'Lower-mid') : s < 130 ? L('Média', 'Mid') : s < 200 ? L('Média-alta', 'Upper-mid') : s < 300 ? L('Alta', 'High') : L('Entusiasta', 'Enthusiast'));

  function gpuInfo(rawName) {
    const n = String(rawName || '').toLowerCase().replace(/\((r|tm)\)/g, '').replace(/\s+/g, ' ').trim();
    const mobile = /laptop|mobile|max-q|notebook/.test(n);
    const out = (score, extra) => ({ name: rawName, score, tier: gpuTier(score), mobile, vendor: 'unknown', integrated: false, rtx: false, ...extra });
    let m;
    if ((m = /rtx\s*(\d{4})\s*(ti super|super|ti)?/.exec(n))) {
      const num = Number(m[1]);
      const key = m[2] ? `${num} ${m[2]}` : num;
      const table = num >= 5000 ? NV50 : num >= 4000 ? NV40 : num >= 3000 ? NV30 : NV20;
      let s = table[key] ?? table[num] ?? 100;
      if (mobile) s *= NV_MOBILE[num] ?? 0.8;
      return out(Math.round(s), { vendor: 'nvidia', rtx: true, gen: Math.floor(num / 1000) * 10, fg: num >= 4000 });
    }
    if ((m = /gtx\s*(\d{3,4})\s*(ti super|super|ti)?/.exec(n))) {
      const key = m[2] ? `${m[1]} ${m[2]}` : Number(m[1]);
      return out(Math.round((GTX[key] ?? GTX[Number(m[1])] ?? 45) * (mobile ? 0.85 : 1)), { vendor: 'nvidia' });
    }
    if ((m = /rx\s*(\d{3,4})\s*(xtx|xt|gre)?/.exec(n)) && /radeon|amd|rx/.test(n)) {
      const key = m[2] ? `${m[1]} ${m[2]}` : Number(m[1]);
      return out(Math.round((AMD[key] ?? AMD[Number(m[1])] ?? 90) * (mobile || /\b\d{4}m\b|\bm\b/.test(n) ? 0.8 : 1)), { vendor: 'amd', fsr: true, fg: Number(m[1]) >= 6000 });
    }
    if ((m = /arc\s*(?:pro\s*)?([ab]\d{3})/.exec(n))) return out(INTEL_ARC[m[1]] ?? 90, { vendor: 'intel', xess: true });
    if (/arc.*(140|130)[vt]/.test(n)) return out(38, { vendor: 'intel', integrated: true, xess: true });
    if (/arc(\(tm\))? graphics/.test(n)) return out(32, { vendor: 'intel', integrated: true, xess: true });
    if (/iris.*xe|iris plus/.test(n)) return out(25, { vendor: 'intel', integrated: true, xess: true });
    if (/uhd|hd graphics|intel.*graphics/.test(n)) return out(/uhd.*7\d\d/.test(n) ? 12 : 8, { vendor: 'intel', integrated: true });
    if ((m = /radeon\s*(\d{3})m/.exec(n))) return out({ 780: 40, 760: 30, 680: 30, 660: 22 }[m[1]] ?? 28, { vendor: 'amd', integrated: true, fsr: true });
    if (/vega\s*(\d+)/.test(n)) return out(Number(/vega\s*(\d+)/.exec(n)[1]) >= 10 ? 20 : 16, { vendor: 'amd', integrated: true, fsr: true });
    if (/radeon.*graphics/.test(n)) return out(32, { vendor: 'amd', integrated: true, fsr: true });
    if (/nvidia|geforce/.test(n)) return out(60, { vendor: 'nvidia', unknown: true });
    if (/amd|radeon/.test(n)) return out(60, { vendor: 'amd', unknown: true, fsr: true });
    return out(50, { unknown: true });
  }

  /* ---------- CPU: desempenho relativo em jogos (Core i5-12400 = 100) ---------- */
  const cpuTier = (s) => (s < 55 ? L('Entrada', 'Entry') : s < 85 ? L('Média-baixa', 'Lower-mid') : s < 115 ? L('Média', 'Mid') : s < 150 ? L('Média-alta', 'Upper-mid') : L('Alta', 'High'));

  function cpuInfo(rawName, cores, threads, mhz) {
    const n = String(rawName || '').toLowerCase().replace(/\((r|tm)\)/g, '').replace(/\s+/g, ' ').trim();
    let score = null;
    let m;
    if ((m = /core\s*ultra\s*([3579])\s*(\d{3})([a-z]*)/.exec(n))) {
      const base = { 3: 95, 5: 125, 7: 140, 9: 155 }[m[1]];
      const suf = m[3];
      score = base * (/hx/.test(suf) ? 1.05 : /h$/.test(suf) ? 0.9 : /u$/.test(suf) ? 0.6 : /k/.test(suf) ? 1.05 : 0.95);
    } else if ((m = /i([3579])[- ](\d{4,5})([a-z]{0,3})/.exec(n))) {
      const digits = m[2];
      const gen = digits.length === 5 ? Number(digits.slice(0, 2)) : Number(digits[0]);
      const base = { 6: 55, 7: 60, 8: 72, 9: 82, 10: 88, 11: 98, 12: 112, 13: 122, 14: 128 }[gen] ?? 100;
      const tier = { 3: 0.7, 5: 0.9, 7: 1.05, 9: 1.15 }[m[1]];
      const s = m[3];
      score = base * tier * (/hx/.test(s) ? 0.97 : /^h/.test(s) ? 0.85 : /^p/.test(s) ? 0.75 : /^u/.test(s) ? 0.5 : /^t/.test(s) ? 0.75 : /^k/.test(s) ? 1.06 : 1);
    } else if ((m = /ryzen\s*([3579])\s*(\d{4})(x3d|xt|x|ge|gt|g|u|hs|hx|h)?/.exec(n))) {
      const base = { 1: 48, 2: 60, 3: 76, 4: 82, 5: 105, 6: 96, 7: 125, 8: 120, 9: 150 }[m[2][0]] ?? 100;
      const tier = { 3: 0.72, 5: 1, 7: 1.1, 9: 1.2 }[m[1]];
      const s = m[3] || '';
      score = base * tier * ({ x3d: 1.3, x: 1.05, xt: 1.07, g: 0.88, ge: 0.88, gt: 0.9, u: 0.62, hs: 0.88, hx: 1.1, h: 0.9 }[s] ?? 1);
    }
    let unknown = false;
    if (score == null) {
      unknown = true;
      const ghz = (Number(mhz) || 3000) / 1000;
      score = 100 * (ghz / 3.5) * Math.sqrt(Math.min(Number(cores) || 4, 8) / 6);
    }
    score = Math.round(score);
    return { name: rawName, score, tier: cpuTier(score), cores, threads, unknown };
  }

  /* ---------- Jogos: desempenho na máquina de referência (RTX 3060 + i5-12400, 1080p, Ultra) ---------- */
  const CLASSES = {
    light: { label: L('Leve (indie, MOBA, simulação)', 'Light (indie, MOBA, simulation)'), gpu: 230, cpu: 260, vram: [1, 1.5, 2, 3] },
    esports: { label: L('Competitivo (CS2, Valorant)', 'Competitive (CS2, Valorant)'), gpu: 190, cpu: 240, vram: [1.5, 2, 3, 4] },
    mid: { label: L('Moderado (GTA V, Witcher 3)', 'Moderate (GTA V, Witcher 3)'), gpu: 70, cpu: 115, vram: [2.5, 3.5, 4.5, 6] },
    heavy: { label: L('AAA exigente (Cyberpunk, Starfield)', 'Demanding AAA (Cyberpunk, Starfield)'), gpu: 45, cpu: 90, vram: [3.5, 4.5, 5.5, 7] },
    extreme: { label: L('Muito exigente (path tracing)', 'Very demanding (path tracing)'), gpu: 28, cpu: 75, vram: [5, 6.5, 8, 10] },
  };
  // gpu/cpu opcionais afinam a classe; as notas aparecem como sugestões do jogo.
  const GAMES = [
    { re: /cyberpunk/i, cls: 'heavy', gpu: 62, cpu: 105, tips: [L('Ray Tracing desligado dá +40–60% de FPS.', 'Ray Tracing off gives +40–60% FPS.'), L('Densidade da multidão em Média poupa CPU nas zonas da cidade.', 'Crowd density on Medium saves CPU in city areas.')] },
    { re: /euro truck|american truck/i, cls: 'light', gpu: 115, cpu: 130, tips: [L('Em cidades densas o limite é o CPU: baixa a densidade de tráfego, não a resolução.', 'In dense cities the CPU is the limit: lower traffic density, not resolution.')] },
    { re: /counter-?strike|cs2/i, cls: 'esports', gpu: 150, cpu: 200 },
    { re: /valorant/i, cls: 'esports', gpu: 380, cpu: 350 },
    { re: /league of legends|dota|rocket league|minecraft|stardew|terraria/i, cls: 'light' },
    { re: /overwatch|rainbow six/i, cls: 'esports', gpu: 170 },
    { re: /apex legends/i, cls: 'mid', gpu: 120, cpu: 160 },
    { re: /fortnite/i, cls: 'mid', gpu: 85, cpu: 140, tips: [L('Modo de Desempenho (DX11) aumenta muito o FPS em CPU/GPU fracos.', 'Performance Mode (DX11) greatly increases FPS on weaker CPUs/GPUs.')] },
    { re: /gta ?v enhanced|grand theft auto v enhanced/i, cls: 'heavy', gpu: 62, cpu: 110, tips: [L('A versão Enhanced é mais pesada: o Ray Tracing custa muito FPS.', 'The Enhanced version is heavier: Ray Tracing costs a lot of FPS.')] },
    { re: /gta ?v|grand theft auto v/i, cls: 'mid', gpu: 95, cpu: 150 },
    { re: /red dead redemption 2/i, cls: 'heavy', gpu: 55, cpu: 100 },
    { re: /elden ring|dark souls/i, cls: 'mid', gpu: 62, cpu: 100, tips: [L('O jogo limita a 60 FPS.', 'The game is capped at 60 FPS.')] },
    { re: /witcher 3/i, cls: 'mid', gpu: 80, cpu: 110 },
    { re: /baldur/i, cls: 'mid', gpu: 75, cpu: 95 },
    { re: /forza horizon/i, cls: 'mid', gpu: 85, cpu: 120 },
    { re: /hogwarts|starfield|star wars jedi|ghost of tsushima|alan wake|black myth|wukong|horizon (zero|forbidden)/i, cls: 'heavy' },
    { re: /warzone|call of duty/i, cls: 'heavy', gpu: 75, cpu: 120 },
  ];

  const PRESETS = ['low', 'medium', 'high', 'ultra'];
  const PRESET_LABEL = { low: L('Baixo', 'Low'), medium: L('Médio', 'Medium'), high: L('Alto', 'High'), ultra: 'Ultra' };
  const PRESET_GPU = { low: 1.75, medium: 1.4, high: 1.18, ultra: 1 };
  const PRESET_CPU = { low: 1.12, medium: 1.07, high: 1.03, ultra: 1 };
  const UPSCALE = { off: { label: L('Desligado', 'Off'), gain: 1 }, quality: { label: L('Qualidade', 'Quality'), gain: 1.3 }, balanced: { label: L('Equilibrado', 'Balanced'), gain: 1.45 }, performance: { label: L('Desempenho', 'Performance'), gain: 1.7 } };
  const RES = { 1080: [1920, 1080], 1440: [2560, 1440], 2160: [3840, 2160] };

  function gameProfile(name, clsOverride) {
    const found = GAMES.find((g) => g.re.test(name || ''));
    const cls = clsOverride || found?.cls || 'mid';
    const c = CLASSES[cls];
    return { cls, label: c.label, gpu: found?.gpu ?? c.gpu, cpu: found?.cpu ?? c.cpu, vram: c.vram, tips: found?.tips || [], known: !!found };
  }

  const soft = (a, b) => Math.pow(Math.pow(a, -5) + Math.pow(b, -5), -1 / 5);

  /** inputs: { gpu, cpu, game, preset, width, height, upscale, ramGb, vramGb } */
  function estimate(i) {
    const pxF = (i.width * i.height) / (1920 * 1080);
    const idx = PRESETS.indexOf(i.preset);
    const up = UPSCALE[i.upscale || 'off'].gain;
    let gpuFps = (i.game.gpu * (i.gpu.score / 100) * PRESET_GPU[i.preset]) / Math.pow(pxF, 0.75);
    if (i.gpu.integrated) gpuFps *= 0.9;
    gpuFps *= up;
    let cpuFps = i.game.cpu * (i.cpu.score / 100) * PRESET_CPU[i.preset];
    if (i.ramGb && i.ramGb < 12) cpuFps *= 0.85;
    const need = i.game.vram[idx] * Math.sqrt(pxF);
    let vramOk = true;
    if (i.vramGb && i.vramGb < need) {
      vramOk = false;
      gpuFps *= Math.pow(Math.max(0.45, i.vramGb / need), 1.5);
    }
    const fps = soft(gpuFps, cpuFps);
    const limit = !vramOk ? 'vram' : gpuFps < cpuFps ? 'gpu' : 'cpu';
    return { fps: Math.round(fps), lo: Math.round(fps * 0.82), hi: Math.round(fps * 1.18), low1: Math.round(fps * 0.76), gpuFps: Math.round(gpuFps), cpuFps: Math.round(cpuFps), limit, vramNeed: Math.round(need * 10) / 10, vramOk };
  }

  function recommend(base, target) {
    for (let k = PRESETS.length - 1; k >= 0; k--) {
      const e = estimate({ ...base, preset: PRESETS[k] });
      if (e.fps >= target) return { preset: PRESETS[k], est: e, reached: true };
    }
    return { preset: 'low', est: estimate({ ...base, preset: 'low' }), reached: false };
  }

  /** Definições dentro do jogo para uma predefinição, ajustadas ao hardware. */
  function ingame(ctx) {
    const { preset, gpu, vramGb, game, est } = ctx;
    const idx = PRESETS.indexOf(preset);
    const lv = (k) => PRESET_LABEL[PRESETS[Math.max(0, Math.min(3, k))]];
    const texIdx = vramGb ? (vramGb >= game.vram[Math.min(3, idx + 1)] * Math.sqrt((ctx.width * ctx.height) / (1920 * 1080)) ? Math.min(3, idx + 1) : idx) : idx;
    const gpuBound = est.limit === 'gpu';
    const rows = [
      [L('Texturas', 'Textures'), lv(texIdx), vramGb ? L(`Segue a memória de vídeo (${vramGb} GB): não pesa no FPS se couber.`, `Follows your video memory (${vramGb} GB): it doesn't cost FPS if it fits.`) : ''],
      [L('Sombras', 'Shadows'), lv(gpuBound ? idx - 1 : idx), L('Uma das opções que mais FPS custa.', 'One of the costliest options for FPS.')],
      ['Anti-aliasing', idx >= 2 ? 'TAA / DLAA' : L('TAA ou FXAA', 'TAA or FXAA'), ''],
      [L('Efeitos e pós-processamento', 'Effects and post-processing'), lv(idx), ''],
      [L('Distância de visão e detalhe', 'View distance and detail'), lv(est.limit === 'cpu' ? idx - 1 : idx), est.limit === 'cpu' ? L('O CPU limita: menos objetos e distância ajudam mais do que baixar a resolução.', 'The CPU is the limit: fewer objects and shorter distance help more than lowering the resolution.') : ''],
      [L('Oclusão ambiente / volumétricos', 'Ambient occlusion / volumetrics'), idx >= 3 ? L('Alto', 'High') : idx >= 1 ? L('Médio', 'Medium') : L('Baixo', 'Low'), L('Custo alto, diferença visual pequena.', 'High cost, small visual difference.')],
    ];
    const rtOk = ctx.gpu.rtx && gpu.score >= 200 && (game.cls === 'heavy' || game.cls === 'extreme');
    rows.push(['Ray Tracing', rtOk && idx >= 2 ? L('Ligado (com upscaling)', 'On (with upscaling)') : L('Desligado', 'Off'), rtOk ? '' : L('Custa muito FPS no teu hardware.', 'Costs a lot of FPS on your hardware.')]);
    const upName = gpu.rtx ? 'DLSS' : gpu.vendor === 'amd' ? 'FSR' : gpu.vendor === 'intel' ? 'XeSS' : 'FSR';
    rows.push(['Upscaling', ctx.upscale && ctx.upscale !== 'off' ? `${upName} ${UPSCALE[ctx.upscale].label}` : gpuBound && !ctx.reached ? `${upName} ${L('Qualidade', 'Quality')}` : L('Desligado', 'Off'), '']);
    rows.push([L('V-Sync / limite de FPS', 'V-Sync / FPS limit'), ctx.hz && est.fps > ctx.hz ? L(`Limitar a ${ctx.hz} FPS`, `Cap at ${ctx.hz} FPS`) : L('Desligado', 'Off'), ctx.hz ? L('Evita calor e consumo acima do que o ecrã mostra.', 'Avoids heat and power use beyond what the display shows.') : '']);
    return rows;
  }

  /** Sugestões ordenadas por impacto. ctx traz hardware, estimativas e o estado do Windows. */
  function suggest(ctx) {
    const { hw, gpu, cpu, game, rec, est, target, os } = ctx;
    const out = [];
    const add = (level, title, text, action) => out.push({ level, title, text, action });
    const upName = gpu.rtx ? 'DLSS' : gpu.vendor === 'amd' ? 'FSR' : gpu.vendor === 'intel' ? 'XeSS' : 'FSR';

    if (!rec.reached) {
      const q = estimate({ ...ctx.base, preset: 'low', upscale: 'quality' });
      add('warn', L(`Abaixo dos ${target} FPS mesmo em Baixo`, `Below ${target} FPS even on Low`), q.fps >= target
        ? L(`Com ${upName} Qualidade chegas a ≈ ${q.fps} FPS. Em alternativa, baixa a resolução.`, `With ${upName} Quality you reach ≈ ${q.fps} FPS. Alternatively, lower the resolution.`)
        : L(`Baixa a resolução (1080p ou menos) e usa ${upName} em Desempenho. O hardware está no limite deste jogo.`, `Lower the resolution (1080p or less) and use ${upName} on Performance. Your hardware is at its limit for this game.`));
    } else if (rec.preset !== 'ultra') {
      add('tip', L(`Predefinição recomendada: ${PRESET_LABEL[rec.preset]}`, `Recommended preset: ${PRESET_LABEL[rec.preset]}`), L(`Dá ≈ ${rec.est.fps} FPS (${rec.est.lo}–${rec.est.hi}) em vez de ${estimate({ ...ctx.base, preset: 'ultra' }).fps} em Ultra.`, `Gives ≈ ${rec.est.fps} FPS (${rec.est.lo}–${rec.est.hi}) instead of ${estimate({ ...ctx.base, preset: 'ultra' }).fps} on Ultra.`));
    } else {
      add('ok', L('O teu hardware aguenta o máximo', 'Your hardware can handle the maximum'), L(`Ultra dá ≈ ${rec.est.fps} FPS, acima dos ${target} pedidos.`, `Ultra gives ≈ ${rec.est.fps} FPS, above the ${target} requested.`));
    }
    if (est.limit === 'gpu' && !rec.reached || (est.limit === 'gpu' && est.fps < target * 1.1)) {
      const q = estimate({ ...ctx.base, preset: rec.preset, upscale: 'quality' });
      if (q.fps > est.fps * 1.1) add('tip', L(`${upName} em Qualidade: +${Math.round((q.fps / est.fps - 1) * 100)}% de FPS`, `${upName} on Quality: +${Math.round((q.fps / est.fps - 1) * 100)}% FPS`), L(`Estimativa ≈ ${q.fps} FPS com a mesma predefinição. A imagem quase não perde detalhe.`, `Estimate ≈ ${q.fps} FPS with the same preset. The image barely loses any detail.`));
    }
    if (est.limit === 'cpu') add('tip', L('O CPU é o limite', 'The CPU is the limit'), L(`O GPU aguentava ${est.gpuFps} FPS, o CPU só ${est.cpuFps}. Baixar a resolução não ajuda: reduz a densidade de objetos, tráfego e distância de visão.`, `The GPU could do ${est.gpuFps} FPS, the CPU only ${est.cpuFps}. Lowering the resolution won't help: reduce object density, traffic and view distance.`));
    if (est.limit === 'vram') add('warn', L('Falta memória de vídeo', 'Not enough video memory'), L(`Esta predefinição precisa de ≈ ${est.vramNeed} GB e a placa tem ${ctx.vramGb} GB. Baixa as texturas um nível.`, `This preset needs ≈ ${est.vramNeed} GB and the card has ${ctx.vramGb} GB. Lower textures one level.`));
    if (gpu.fg && (est.fps < target * 1.4)) add('tip', gpu.rtx ? 'Frame Generation (DLSS 3)' : L('Geração de frames (FSR 3)', 'Frame Generation (FSR 3)'), L('Se o jogo suportar, quase duplica os FPS mostrados. Funciona melhor a partir de ~45 FPS reais; aumenta ligeiramente a latência.', 'If the game supports it, it nearly doubles the displayed FPS. Works best from ~45 real FPS; adds slight latency.'));
    if (ctx.ramGb && ctx.ramGb < 16 && game.cls !== 'light') add('warn', L('Pouca memória RAM', 'Low RAM'), L(`${ctx.ramGb} GB é pouco para este jogo. Fecha o browser e outras apps enquanto jogas.`, `${ctx.ramGb} GB is low for this game. Close the browser and other apps while you play.`));
    if (hw.laptop && os) {
      if (os.gpuPref !== 2 && ctx.gpuCount > 1) add('warn', L('Usar a placa gráfica dedicada', 'Use the dedicated graphics card'), L('Este portátil tem dois GPUs. Define o jogo para Alto desempenho (botão abaixo) para não correr no integrado.', 'This laptop has two GPUs. Set the game to High performance (button below) so it does not run on the integrated one.'), { kind: 'gpu', label: L('Aplicar', 'Apply') });
      if (!/alto|high|ultimate|máximo|maximo/i.test(hw.plan || '')) add('tip', L('Plano de energia', 'Power plan'), L(`O plano ativo é "${hw.plan}". Liga o carregador e escolhe Alto desempenho para não perder FPS.`, `The active plan is "${hw.plan}". Plug in the charger and choose High performance so you don't lose FPS.`));
      else add('ok', L('Plano de energia', 'Power plan'), L(`"${hw.plan}" está bem para jogar. Mantém o portátil ligado à corrente.`, `"${hw.plan}" is fine for gaming. Keep the laptop plugged in.`));
    }
    if (os) {
      if (!os.fsoOff) add('tip', L('Otimizações de ecrã inteiro', 'Fullscreen optimizations'), L('Desligá-las remove uma camada do Windows e pode reduzir a latência em alguns jogos. É reversível.', 'Turning them off removes a Windows layer and can reduce latency in some games. It is reversible.'), { kind: 'fso', label: L('Desligar', 'Turn off') });
      if (!os.gameMode) add('tip', L('Modo de Jogo do Windows', 'Windows Game Mode'), L('Está desligado. Ligado, o Windows dá prioridade ao jogo.', 'It is off. When on, Windows prioritizes the game.'), { kind: 'gm', label: L('Ligar', 'Turn on') });
    }
    if (ctx.hz && est.fps > ctx.hz * 1.15) add('tip', L(`Ecrã de ${ctx.hz} Hz`, `${ctx.hz} Hz display`), L(`O jogo pode passar dos ${ctx.hz} FPS. Limita os FPS a ${ctx.hz} (ou usa G-Sync/FreeSync) para menos calor e consumo.`, `The game can exceed ${ctx.hz} FPS. Cap FPS at ${ctx.hz} (or use G-Sync/FreeSync) for less heat and power use.`));
    if (!game.known) add('tip', L('Jogo sem perfil próprio', 'Game without its own profile'), L(`Estimativa feita com a classe "${game.label}". Muda a classe acima se o jogo for mais leve ou mais pesado.`, `Estimate made with the "${game.label}" class. Change the class above if the game is lighter or heavier.`));
    for (const t of game.tips) add('tip', L('Dica deste jogo', 'Tip for this game'), t);
    return out;
  }

  const api = { gpuInfo, cpuInfo, gameProfile, estimate, recommend, ingame, suggest, CLASSES, PRESETS, PRESET_LABEL, UPSCALE, RES };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.PerfModel = api;
})(typeof window !== 'undefined' ? window : globalThis);
