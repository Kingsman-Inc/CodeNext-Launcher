// CodeNext Launcher — assistente integrado (sem modelo, sem rede).
// Responde com os dados reais da app: hardware, biblioteca, tempo de uso, atualizações e o
// modelo de FPS. Também monta o "contexto" que se dá a uma IA local (Ollama) quando existe.
// Fala inglês (por defeito) ou português, conforme o idioma escolhido (I18N).
(function (root) {
  'use strict';
  const L = (pt, en) => (root.I18N ? root.I18N.L(pt, en) : pt);
  const norm = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const fmtTime = (s) => {
    s = Math.round(s);
    if (s < 60) return s > 0 ? L('menos de 1 min', 'under 1 min') : '0 min';
    const m = Math.floor(s / 60);
    if (m < 60) return `${m} min`;
    const h = Math.floor(m / 60);
    return h >= 100 ? `${h} h` : `${h} h ${String(m % 60).padStart(2, '0')} min`;
  };

  // As expressões reconhecem perguntas nos dois idiomas, qualquer que seja o idioma da interface.
  const FAQ = [
    { re: /export|importar (a )?biblioteca|import (the )?library|backup|copia de seguranca|outro pc|mudar de pc|another pc|new pc/, a: () => L('**Exportar e importar:** em Definições › Geral › Biblioteca. "Exportar" grava um ficheiro `.json` com as tuas apps, favoritos, tema e tempo de uso. Noutro PC, "Importar" junta ou substitui. Tudo fica local.', '**Export and import:** in Settings › General › Library. "Export" saves a `.json` file with your apps, favorites, theme and usage time. On another PC, "Import" merges or replaces. Everything stays local.') },
    { re: /tema|cor\b|aparencia|escuro|claro|personaliz|theme|colou?r|appearance|dark|light|customi/, a: () => L('**Temas:** Definições › Aparência. Há 20 temas das apps CodeNext (Next Browser, Kingsman, Agent 47, Cyberpunk, Tokyo Night…), "Seguir o sistema" e uma cor de destaque personalizada.', '**Themes:** Settings › Appearance. There are 20 themes from the CodeNext apps (Next Browser, Kingsman, Agent 47, Cyberpunk, Tokyo Night…), "Follow system" and a custom accent color.') },
    { re: /favorit|estrela|\bstar\b/, a: () => L('**Favoritas:** carrega na estrela do cartão ou na tecla `F` com a app selecionada. Aparecem em "Favoritas" e no carrossel do Início.', '**Favorites:** click the star on the card or press `F` with the app selected. They show up in "Favorites" and in the Home carousel.') },
    { re: /adicionar|nova app|app nova|nao aparece|falta|add (an? )?app|missing|not showing|doesn.?t show/, a: () => L('**Adicionar apps:** "Importar apps" procura Steam, Epic e Menu Iniciar. Para o resto, usa "Adicionar" (`Ctrl+N`) e escolhe o `.exe`, atalho ou endereço.', '**Adding apps:** "Import apps" scans Steam, Epic and the Start Menu. For anything else, use "Add" (`Ctrl+N`) and pick the `.exe`, shortcut or address.') },
    { re: /remover|apagar|tirar|remove|delete|uninstall/, a: () => L('**Remover:** tecla `Del` ou menu do cartão. Não desinstala nada, só sai da biblioteca. Há "Anular" logo a seguir.', '**Removing:** press `Del` or use the card menu. It does not uninstall anything, it only leaves the library. There is an "Undo" right after.') },
    { re: /atalho|teclado|tecla|shortcut|keyboard|hotkey|keybind/, a: () => L('**Atalhos:** `Ctrl+K` paleta, setas para mover, `Enter` abrir, `F` favorita, `E` editar, `I` detalhes, `Del` remover, `Alt+1…9` secções, `Ctrl+,` definições.', '**Shortcuts:** `Ctrl+K` palette, arrow keys to move, `Enter` open, `F` favorite, `E` edit, `I` details, `Del` remove, `Alt+1…9` sections, `Ctrl+,` settings.') },
    { re: /paleta|pesquis|procurar|calcul|palette|search|calculat/, a: () => L('**Paleta (`Ctrl+K`):** procura apps, corre ações, faz contas (`2*8+4`) e pesquisa na web.', '**Palette (`Ctrl+K`):** searches apps, runs actions, does math (`2*8+4`) and searches the web.') },
    { re: /dlc/, a: () => L('**DLC:** abre os detalhes de um jogo Steam (`I`). Mostra os DLC instalados com nome e quantos existem no total.', '**DLC:** open the details of a Steam game (`I`). It shows the installed DLC by name and how many exist in total.') },
    { re: /tempo de uso|contar|horas|medir|playtime|hours|track|measure|how long/, a: () => L('**Tempo de uso:** o Launcher vê que programas estão abertos (a cada 5 s) e soma o tempo. Só conta com o Launcher aberto.', '**Usage time:** the Launcher checks which programs are open (every 5 s) and adds up the time. It only counts while the Launcher is open.') },
    { re: /privacidade|dados|internet|rede|enviado|privacy|data|network|sent|offline/, a: () => L('**Privacidade:** tudo fica neste PC (`%APPDATA%\\CodeNext Launcher`). Só há pedidos à loja da Steam para os nomes dos DLC e ao winget para atualizações.', '**Privacy:** everything stays on this PC (`%APPDATA%\\CodeNext Launcher`). The only requests are to the Steam store for DLC names and to winget for updates.') },
    { re: /gpu dedicada|placa dedicada|integrad|fullscreen|ecra inteiro|modo de jogo|dedicated gpu|integrated|game mode/, a: () => L('**Definições do Windows por jogo:** em Desempenho, no fim da página. Podes escolher a GPU, desligar as otimizações de ecrã inteiro e ligar o Modo de Jogo.', '**Per-game Windows settings:** in Performance, at the bottom of the page. You can pick the GPU, turn off fullscreen optimizations and turn on Game Mode.') },
  ];

  const nameMatch = (q, name) => {
    const nq = norm(q), nn = norm(name);
    if (nq.includes(nn)) return true;
    const words = nn.split(/[^a-z0-9]+/).filter((w) => w.length > 3 && !/^(the|game|games|simulator|edition)$/.test(w));
    return words.length > 0 && words.some((w) => nq.includes(w));
  };

  const list = (items) => items.map((x) => `- ${x}`).join('\n');

  /** ctx: { apps, updates, hw, perf: { estimateFor(app, target) } } */
  function answer(question, ctx) {
    const q = norm(question);
    const apps = ctx.apps || [];
    const games = apps.filter((a) => a.isGame);
    const hasWord = (re) => re.test(q);

    if (/^(ola|oi|bom dia|boa tarde|boa noite|ajuda|help|hello|hi|hey|good (morning|afternoon|evening)|\?)$/.test(q.trim()) || q.trim() === '') {
      return {
        text: L('Olá! Sou o assistente do Launcher e trabalho só neste PC. Posso:\n', "Hi! I'm the Launcher assistant and I only work on this PC. I can:\n") + list([
          L('abrir as tuas apps (ex.: "Abre o Zyntra e o Vibri")', 'open your apps (e.g. "Open Zyntra and Vibri")'),
          L('explicar porque um jogo anda lento e que definições usar', 'explain why a game runs slowly and which settings to use'),
          L('aplicar as definições recomendadas a um jogo (ex.: "Otimiza o Rocket League")', 'apply the recommended settings to a game (e.g. "Optimize Rocket League")'),
          L('dizer que atualizações tens', 'tell you which updates you have'),
          L('mostrar o que mais usas', 'show what you use the most'),
          L('ajudar a usar a app (temas, importar, atalhos…)', 'help you use the app (themes, importing, shortcuts…)'),
        ]),
        chips: ctx.chips,
      };
    }

    if (hasWord(/atualiza|update|desatualiz|versao nova|novidades|outdated|new version|upgrade/)) {
      const u = ctx.updates || [];
      if (!u.length) return { text: L('Não tenho atualizações pendentes. Para ter a certeza, vai a **Atualizações** e carrega em "Procurar agora".', 'I have no pending updates. To be sure, go to **Updates** and press "Check now".') };
      const lines = u.slice(0, 8).map((x) => `**${x.name}**${x.kind === 'steam' ? ' (Steam)' : x.to ? ` ${x.from || '?'} → ${x.to}` : ''}`);
      const more = u.length > 8 ? L(`\n…e mais ${u.length - 8}.`, `\n…and ${u.length - 8} more.`) : '';
      return {
        text: `${L(`Tens **${u.length}** atualização(ões) pendente(s):`, `You have **${u.length}** pending update${u.length === 1 ? '' : 's'}:`)}\n${list(lines)}${more}\n${L('Abre **Atualizações** (ícone no topo) para as instalar.', 'Open **Updates** (icon at the top) to install them.')}`,
      };
    }

    if (hasWord(/mais (joguei|usei|usada|usado|jogado)|quanto (joguei|usei)|horas|tempo de jogo|tempo de uso|most (played|used)|(did|have) i (play|use)|how (much|long) .*(play|use)|hours|playtime/) && !hasWord(/como|contar|medir|how do|how does|track|measure|count/)) {
      const top = [...apps].filter((a) => a.playtime >= 60).sort((a, b) => b.playtime - a.playtime).slice(0, 5);
      if (!top.length) return { text: L('Ainda não registei tempo de uso. O Launcher soma o tempo enquanto as apps estão abertas, por isso volta a perguntar daqui a algum tempo.', "I haven't recorded any usage time yet. The Launcher adds up the time while apps are open, so ask again in a while.") };
      const total = apps.reduce((n, a) => n + a.playtime, 0);
      return { text: `${L('O que mais usaste', 'What you used the most')}:\n${list(top.map((a) => `**${a.name}** — ${fmtTime(a.playtime)}`))}\n${L('Total registado', 'Total recorded')}: **${fmtTime(total)}**.` };
    }

    if (hasWord(/fps|lento|lag|desempenho|performance|graficos|definicoes graficas|qualidade|trava|engasga|melhorar|otimiz|corre|aguenta|consigo jogar|roda|slow|laggy|stutter|graphics|quality|improve|optimi|\brun\b|can i play|handle/)) {
      if (!ctx.hw) return { text: L('Ainda não analisei o hardware. Abre **Desempenho** (ícone do raio, no topo) para eu ler o teu PC; depois consigo estimar FPS e sugerir definições.', "I haven't analyzed your hardware yet. Open **Performance** (lightning icon at the top) so I can read your PC; then I can estimate FPS and suggest settings.") };
      let game = games.find((a) => nameMatch(question, a.name));
      const target = Number((/(\d{2,3})\s*fps/.exec(q) || [])[1]) || 60;
      if (!game) game = [...games].sort((a, b) => b.playtime - a.playtime)[0];
      if (!game) return { text: L(`O teu hardware é ${ctx.hw.summary}. Ainda não tens jogos na biblioteca para eu estimar. Importa a Steam/Epic/Microsoft Store ou usa **Desempenho** com "Outro jogo".`, `Your hardware is ${ctx.hw.summary}. You have no games in the library for me to estimate yet. Import from Steam/Epic/Microsoft Store or use **Performance** with "Another game".`) };
      const r = ctx.perf.estimateFor(game, target);
      const head = L(`Para **${game.name}** em ${ctx.hw.summary}, a ${r.res}:`, `For **${game.name}** on ${ctx.hw.summary}, at ${r.res}:`);
      const body = [
        L(`Predefinição recomendada para ${target} FPS: **${r.presetLabel}**${r.reached ? '' : ' (nem em Baixo chega, vê abaixo)'} — cerca de **${r.fps} FPS** (${r.lo}–${r.hi}).`,
          `Recommended preset for ${target} FPS: **${r.presetLabel}**${r.reached ? '' : " (even Low doesn't reach it, see below)"} — about **${r.fps} FPS** (${r.lo}–${r.hi}).`),
        `${r.limitText}`,
      ];
      const tips = r.tips.slice(0, 3).map((t) => `**${t.title}.** ${t.text}`);
      return {
        text: `${head}\n${list(body)}${tips.length ? `\n${L('Sugestões', 'Suggestions')}:\n${list(tips)}` : ''}\n${L('É uma estimativa aproximada; em **Desempenho** ajustas a resolução e o upscaling.', "It's a rough estimate; in **Performance** you can adjust the resolution and upscaling.")}`,
      };
    }

    if (hasWord(/hardware|computador|\bpc\b|gpu|cpu|placa|processador|\bram\b|memoria|specs|especificac|computer|processor|memory|graphics card|my system/)) {
      if (!ctx.hw) return { text: L('Ainda não li o hardware. Abre **Desempenho** e carrega em "Analisar este PC".', "I haven't read your hardware yet. Open **Performance** and press \"Analyze this PC\".") };
      return { text: `${L('O teu PC', 'Your PC')}:\n${list(ctx.hw.lines)}\n${L('Nível gráfico', 'Graphics tier')}: **${ctx.hw.gpuTier}**, ${L('processador', 'processor')}: **${ctx.hw.cpuTier}**.` };
    }

    if (hasWord(/quantas|quantos|apps tenho|jogos tenho|how many|apps do i have|games do i have/)) {
      const favs = apps.filter((a) => a.fav).length;
      const n = (ctx.updates || []).length;
      return {
        text: L(`Tens **${apps.length}** apps na biblioteca, das quais **${games.length}** são jogos e **${favs}** são favoritas.${n ? ` Há ${n} atualização(ões) pendente(s).` : ''}`,
          `You have **${apps.length}** apps in the library, **${games.length}** of them games and **${favs}** favorites.${n ? ` There ${n === 1 ? 'is 1 pending update' : `are ${n} pending updates`}.` : ''}`),
      };
    }

    for (const f of FAQ) if (f.re.test(q)) return { text: f.a() };

    return {
      text: L('Não tenho a certeza do que queres saber. Experimenta perguntar, por exemplo:\n', "I'm not sure what you want to know. Try asking, for example:\n") +
        list(L(['"Porque é que o Cyberpunk está lento?"', '"Que atualizações tenho?"', '"O que mais usei?"', '"Como exporto a biblioteca?"'], ['"Why is Cyberpunk slow?"', '"What updates do I have?"', '"What did I use the most?"', '"How do I export my library?"'])) +
        L('\nSe instalares uma IA local (botão em cima), consigo responder a perguntas mais livres.', '\nIf you install a local AI (button at the top), I can answer more open questions.'),
      chips: ctx.chips,
    };
  }

  /** Texto de contexto, compacto, para dar a uma IA local. */
  function contextText(ctx) {
    const apps = ctx.apps || [];
    const out = [];
    out.push(L('# Dados do utilizador (CodeNext Launcher, tudo local)', '# User data (CodeNext Launcher, all local)'));
    if (ctx.hw) out.push(L(`Hardware: ${ctx.hw.lines.join('; ')}. GPU nível ${ctx.hw.gpuTier}, CPU nível ${ctx.hw.cpuTier}.`, `Hardware: ${ctx.hw.lines.join('; ')}. GPU tier ${ctx.hw.gpuTier}, CPU tier ${ctx.hw.cpuTier}.`));
    out.push(L(`Biblioteca: ${apps.length} apps (${apps.filter((a) => a.isGame).length} jogos, ${apps.filter((a) => a.fav).length} favoritas).`, `Library: ${apps.length} apps (${apps.filter((a) => a.isGame).length} games, ${apps.filter((a) => a.fav).length} favorites).`));
    const top = [...apps].filter((a) => a.playtime >= 60).sort((a, b) => b.playtime - a.playtime).slice(0, 8);
    if (top.length) out.push(L('Mais usadas: ', 'Most used: ') + top.map((a) => `${a.name} (${fmtTime(a.playtime)})`).join(', ') + '.');
    const fav = apps.filter((a) => a.fav).slice(0, 8).map((a) => a.name);
    if (fav.length) out.push(L('Favoritas: ', 'Favorites: ') + fav.join(', ') + '.');
    const u = ctx.updates || [];
    out.push(u.length
      ? L('Atualizações pendentes: ', 'Pending updates: ') + u.slice(0, 10).map((x) => `${x.name}${x.to ? ` (${x.from || '?'}→${x.to})` : ''}`).join(', ') + '.'
      : L('Atualizações pendentes: nenhuma conhecida.', 'Pending updates: none known.'));
    if (ctx.hw && ctx.perf) {
      const gs = [...apps.filter((a) => a.isGame)].sort((a, b) => b.playtime - a.playtime).slice(0, 3);
      for (const g of gs) {
        const r = ctx.perf.estimateFor(g, 60);
        out.push(L(`Estimativa para ${g.name} a ${r.res}: ${r.presetLabel} ≈ ${r.fps} FPS (${r.limitText}).`, `Estimate for ${g.name} at ${r.res}: ${r.presetLabel} ≈ ${r.fps} FPS (${r.limitText}).`));
      }
    }
    return out.join('\n');
  }

  const system = () => L(
    'És o assistente do CodeNext Launcher, uma app de Windows que organiza apps e jogos, mede tempo de uso, procura atualizações e sugere definições gráficas. ' +
    'Responde sempre em português europeu, de forma curta e prática (no máximo 6 frases ou uma lista curta). ' +
    'Usa apenas os dados fornecidos abaixo; se algo não estiver lá, diz que não sabes em vez de inventar. Nunca inventes valores de FPS: usa as estimativas dadas e lembra que são aproximadas. ' +
    'Se a estimativa de FPS de um jogo for 60 ou mais, o jogo corre bem: diz isso e só sugere melhorias opcionais (limitar FPS, DLSS). Só falas em "lento" quando a estimativa for abaixo de 60 FPS. Não repitas números sem sentido. ' +
    'Podes indicar secções da app: Início, Desempenho, Atualizações, Definições (Aparência, Acessibilidade, Geral, Atalhos, Sobre).',
    "You are the assistant of CodeNext Launcher, a Windows app that organizes apps and games, tracks usage time, checks for updates and suggests graphics settings. " +
    'Always answer in English, briefly and practically (at most 6 sentences or a short list). ' +
    "Use only the data provided below; if something isn't there, say you don't know instead of making it up. Never invent FPS values: use the given estimates and remind the user they are approximate. " +
    'If a game\'s FPS estimate is 60 or more, the game runs well: say so and only suggest optional improvements (capping FPS, DLSS). Only call a game "slow" when the estimate is below 60 FPS. Do not repeat meaningless numbers. ' +
    'You can point to app sections: Home, Performance, Updates, Settings (Appearance, Accessibility, General, Shortcuts, About).');

  const api = { answer, contextText, get SYSTEM() { return system(); }, fmtTime };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.Assistant = api;
})(typeof window !== 'undefined' ? window : globalThis);
