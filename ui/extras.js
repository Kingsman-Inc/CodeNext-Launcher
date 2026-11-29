// CodeNext Launcher — funções extra: opções de arranque por app, programas antes/depois, plano de energia,
// notas/estado/classificação/capa, cópias de saves, monitor em jogo, filtros e coleções inteligentes,
// tarefas agendadas, modo comando e atalhos por app. Usa as funções globais de app.js.
'use strict';
(() => {
  const S = () => store.settings;
  const nowL = () => new Date().toLocaleString(I18N.locale, { dateStyle: 'medium', timeStyle: 'short' });
  const STATUS = {
    backlog: ['Na fila', 'Backlog'], playing: ['A jogar', 'Playing'], completed: ['Concluído', 'Completed'],
    wishlist: ['Lista de desejos', 'Wishlist'], dropped: ['Abandonado', 'Dropped'],
  };
  const statusName = (k) => (STATUS[k] ? L(STATUS[k][0], STATUS[k][1]) : '');
  const base = (p) => String(p).split(/[\\/]/).pop().replace(/\.[^.]+$/, '');
  const fmtSize = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
  const mkDlg = (id, html) => {
    let d = document.getElementById(id);
    if (!d) { d = document.createElement('dialog'); d.id = id; document.body.appendChild(d); }
    d.innerHTML = html;
    const h = d.querySelector('h2');
    if (h) { h.id = `${id}-t`; d.setAttribute('aria-labelledby', h.id); }
    return d;
  };
  const optHtml = (list, sel) => list.map(([v, t]) => `<option value="${esc(v)}"${String(v) === String(sel) ? ' selected' : ''}>${esc(t)}</option>`).join('');

  /* =====================================================================
     Consultas: "cat:games status:playing rating:>=4 idle:30 -tag:wip texto"
     ===================================================================== */
  const QCACHE = new Map();
  const numTest = (val, n, scale = {}) => {
    const m = /^(>=|<=|>|<|=)?(\d+(?:\.\d+)?)([smhd+]?)$/i.exec(String(val).trim());
    if (!m) return true;
    let [, op, num, u] = m;
    num = Number(num) * (scale[u.toLowerCase()] || 1);
    if (u === '+') op = '>=';
    switch (op || '=') { case '>': return n > num; case '>=': return n >= num; case '<': return n < num; case '<=': return n <= num; default: return n === num; }
  };
  const TIME_U = { s: 1, m: 60, h: 3600, d: 86400 };
  const DAY_U = { d: 1, '': 1 };
  const FLAGS = {
    fav: (a) => a.fav, favorita: (a) => a.fav, ready: (a) => isReady(a), pronta: (a) => isReady(a), setup: (a) => !isReady(a),
    running: (a) => runningSet.has(a.id), unplayed: (a) => !a.lastLaunch && a.playtime < 60, naojogado: (a) => !a.lastLaunch && a.playtime < 60,
    game: (a) => isGameApp(a), jogo: (a) => isGameApp(a), saves: (a) => !!a.x.savePath, notes: (a) => !!a.x.notes, notas: (a) => !!a.x.notes,
  };
  function term(key, val, a, now) {
    const nv = norm(val);
    switch (key) {
      case 'cat': case 'categoria': return a.category === val || norm(CAT[a.category].name).includes(nv);
      case 'src': case 'source': case 'loja': return a.source === val || norm(SOURCES[a.source].name).includes(nv);
      case 'tag': case 'etiqueta': return a.tags.some((t) => norm(t) === nv);
      case 'status': case 'estado': return a.x.status === val || (!!a.x.status && norm(statusName(a.x.status)).includes(nv));
      case 'rating': case 'nota': return numTest(val, a.x.rating);
      case 'time': case 'tempo': return numTest(val, a.playtime, TIME_U);
      case 'launches': case 'aberturas': return numTest(val, a.launches);
      case 'played': { const d = (now - a.lastLaunch) / 86400e3; return a.lastLaunch > 0 && numTest(val, d, DAY_U); }
      case 'idle': case 'parado': { const n = Number(String(val).replace(/\D/g, '')) || 0; return !a.lastLaunch || now - a.lastLaunch > n * 86400e3; }
      case 'is': return FLAGS[nv] ? FLAGS[nv](a) : true;
      default: return null;
    }
  }
  function compile(q) {
    const parts = [];
    const re = /(-?)(?:([a-zà-ú]+):)?(?:"([^"]*)"|(\S+))/gi;
    for (const m of String(q).matchAll(re)) {
      const neg = !!m[1];
      let key = m[2] ? m[2].toLowerCase() : '';
      const val = m[3] ?? m[4] ?? '';
      if (!val) continue;
      if (!key && FLAGS[val.toLowerCase()]) { key = 'is'; }
      parts.push({ neg, key, val });
    }
    return (a) => {
      const now = Date.now();
      for (const p of parts) {
        let ok = p.key ? term(p.key, p.val, a, now) : null;
        if (ok === null) {
          const nv = norm(p.key ? `${p.key}:${p.val}` : p.val);
          ok = norm(`${a.name} ${a.desc} ${a.tags.join(' ')} ${a.x.notes}`).includes(nv);
        }
        if (ok === p.neg) return false;
      }
      return true;
    };
  }
  function match(a, q) {
    let f = QCACHE.get(q);
    if (!f) { f = compile(q); if (QCACHE.size > 50) QCACHE.clear(); QCACHE.set(q, f); }
    try { return f(a); } catch { return true; }
  }
  const HAS_OP = /(^|\s)-?(cat|categoria|src|source|loja|tag|etiqueta|status|estado|rating|nota|time|tempo|launches|aberturas|played|idle|parado|is):\S/i;

  function palette(raw, add, appItem) {
    if (!HAS_OP.test(raw)) return false;
    const list = store.apps.filter((a) => match(a, raw)).sort(SORTS.name);
    add(L('Filtro', 'Filter'), { label: L(`Mostrar ${list.length} apps na biblioteca`, `Show ${list.length} apps in the library`), sub: raw, icon: 'search', run: () => applyFilter(raw) });
    list.slice(0, 10).forEach((a) => add(L('Resultados', 'Results'), appItem(a)));
    return true;
  }
  function applyFilter(q) {
    setScope('all');
    view.q = q;
    render();
  }

  /* ---- Diálogo de filtro avançado / coleção inteligente ---- */
  let advTarget = null; // coleção inteligente a editar
  function openFilter(col = null) {
    advTarget = col;
    const cats = [['', L('Qualquer categoria', 'Any category')], ...CATEGORIES.map((c) => [c.id, c.name])];
    const srcs = [['', L('Qualquer origem', 'Any source')], ...Object.entries(SOURCES).map(([k, s]) => [k, s.name])];
    const sts = [['', L('Qualquer estado', 'Any status')], ...Object.keys(STATUS).map((k) => [k, statusName(k)])];
    const d = mkDlg('dlg-adv', `<form method="dialog" class="dlg wide" id="adv-form">
      <p class="kicker">${L('Biblioteca', 'Library')}</p>
      <h2>${col ? L('Regra da coleção inteligente', 'Smart collection rule') : L('Filtro avançado', 'Advanced filter')}</h2>
      <div class="row2">
        <label class="field">${L('Texto', 'Text')}<input name="text" autocomplete="off" placeholder="${L('nome, nota…', 'name, note…')}" /></label>
        <label class="field">${L('Etiqueta', 'Tag')}<input name="tag" autocomplete="off" /></label>
      </div>
      <div class="row2">
        <label class="field">${L('Categoria', 'Category')}<select name="cat">${optHtml(cats)}</select></label>
        <label class="field">${L('Origem', 'Source')}<select name="src">${optHtml(srcs)}</select></label>
      </div>
      <div class="row2">
        <label class="field">${L('Estado', 'Status')}<select name="status">${optHtml(sts)}</select></label>
        <label class="field">${L('Classificação mínima', 'Minimum rating')}<select name="rating">${optHtml([['', L('Qualquer', 'Any')], ['1+', '★ 1+'], ['2+', '★ 2+'], ['3+', '★ 3+'], ['4+', '★ 4+'], ['5+', '★ 5']])}</select></label>
      </div>
      <div class="row2">
        <label class="field">${L('Uso', 'Usage')}<select name="use">${optHtml([['', L('Qualquer', 'Any')], ['played:<7', L('Abertas nos últimos 7 dias', 'Opened in the last 7 days')], ['played:<30', L('Abertas nos últimos 30 dias', 'Opened in the last 30 days')], ['idle:30', L('Não abertas há 30 dias', 'Not opened for 30 days')], ['idle:90', L('Não abertas há 90 dias', 'Not opened for 90 days')], ['is:unplayed', L('Nunca jogadas', 'Never played')]])}</select></label>
        <label class="field">${L('Tempo de uso', 'Time used')}<select name="time">${optHtml([['', L('Qualquer', 'Any')], ['time:<1h', L('Menos de 1 h', 'Under 1 h')], ['time:>10h', L('Mais de 10 h', 'Over 10 h')], ['time:>50h', L('Mais de 50 h', 'Over 50 h')]])}</select></label>
      </div>
      <div class="adv-checks">
        <label class="check"><input type="checkbox" name="fav" /><span class="box" aria-hidden="true"></span>${L('Só favoritas', 'Favourites only')}</label>
        <label class="check"><input type="checkbox" name="game" /><span class="box" aria-hidden="true"></span>${L('Só jogos', 'Games only')}</label>
        <label class="check"><input type="checkbox" name="ready" /><span class="box" aria-hidden="true"></span>${L('Só prontas', 'Ready only')}</label>
        <label class="check"><input type="checkbox" name="saves" /><span class="box" aria-hidden="true"></span>${L('Com pasta de saves', 'With a saves folder')}</label>
      </div>
      <label class="field">${L('Consulta (editável)', 'Query (editable)')}<input name="q" autocomplete="off" spellcheck="false" placeholder="cat:games status:playing rating:>=4 idle:30" /></label>
      <p class="hint">${L('Podes escrever diretamente: cat:, src:, tag:, status:, rating:, time:, played:, idle:, is:. Um "-" à frente nega (ex.: -tag:trabalho).', 'You can type directly: cat:, src:, tag:, status:, rating:, time:, played:, idle:, is:. A leading "-" negates (e.g. -tag:work).')}</p>
      <p class="adv-count" id="adv-count" role="status" aria-live="polite"></p>
      <div class="actions">
        <button class="btn primary" value="apply" id="adv-apply">${col ? L('Guardar regra', 'Save rule') : L('Aplicar filtro', 'Apply filter')}</button>
        ${col ? '' : `<button type="button" class="btn ghost" id="adv-smart">${L('Guardar como coleção inteligente…', 'Save as smart collection…')}</button>`}
        <button class="btn ghost" value="cancel" formnovalidate>${L('Cancelar', 'Cancel')}</button>
      </div>
    </form>`);
    const f = $('#adv-form');
    const el = f.elements;
    const build = () => {
      const t = [];
      if (el.text.value.trim()) t.push(/\s/.test(el.text.value.trim()) ? `"${el.text.value.trim()}"` : el.text.value.trim());
      if (el.tag.value.trim()) t.push(`tag:${/\s/.test(el.tag.value.trim()) ? `"${el.tag.value.trim()}"` : el.tag.value.trim()}`);
      if (el.cat.value) t.push(`cat:${el.cat.value}`);
      if (el.src.value) t.push(`src:${el.src.value}`);
      if (el.status.value) t.push(`status:${el.status.value}`);
      if (el.rating.value) t.push(`rating:${el.rating.value}`);
      if (el.use.value) t.push(el.use.value);
      if (el.time.value) t.push(el.time.value);
      for (const k of ['fav', 'game', 'ready', 'saves']) if (el[k].checked) t.push(`is:${k}`);
      el.q.value = t.join(' ');
      count();
    };
    const count = () => { const q = el.q.value.trim(); $('#adv-count').textContent = q ? L(`${store.apps.filter((a) => match(a, q)).length} apps correspondem`, `${store.apps.filter((a) => match(a, q)).length} apps match`) : ''; };
    f.addEventListener('input', (e) => { if (e.target === el.q) count(); else build(); });
    el.q.value = col ? col.q : view.q;
    count();
    $('#adv-smart')?.addEventListener('click', async () => {
      const q = el.q.value.trim();
      if (!q) { el.q.focus(); return; }
      d.close();
      const name = await askName(L('Nome da coleção inteligente', 'Smart collection name'), '');
      if (!name) return;
      const c = { id: newColId(), name: name.slice(0, 40), ids: [], q };
      cols().push(c);
      persist();
      setScope(`col:${c.id}`);
      toast(L(`Coleção "${c.name}" criada: enche-se sozinha.`, `Collection "${c.name}" created: it fills itself.`));
    });
    f.addEventListener('submit', (e) => {
      if (e.submitter?.value !== 'apply') return;
      const q = el.q.value.trim();
      if (advTarget) { advTarget.q = q || advTarget.q; persist(); render(); return; }
      view.q = q;
      render();
    });
    d.showModal();
    el.text.focus();
  }
  function askName(title, val) {
    const d = mkDlg('dlg-xname', `<form method="dialog" class="dlg">
      <h2>${esc(title)}</h2>
      <label class="field">${L('Nome', 'Name')}<input name="n" maxlength="40" autocomplete="off" value="${esc(val)}" /></label>
      <div class="actions"><button class="btn primary" value="ok">${L('Guardar', 'Save')}</button><button class="btn ghost" value="cancel" formnovalidate>${L('Cancelar', 'Cancel')}</button></div>
    </form>`);
    d.returnValue = '';
    d.showModal();
    $('input', d).focus();
    return new Promise((res) => d.addEventListener('close', () => res(d.returnValue === 'ok' ? $('input', d).value.trim() : ''), { once: true }));
  }

  /* =====================================================================
     Duplicados
     ===================================================================== */
  function findDupes() {
    const groups = new Map();
    for (const a of store.apps) {
      const keys = [];
      if (a.target && !isUri(a.target)) keys.push(`t:${a.target.toLowerCase()}`);
      keys.push(`n:${norm(a.name).replace(/[^a-z0-9]/g, '')}`);
      for (const k of keys) { if (k === 'n:') continue; (groups.get(k) || groups.set(k, []).get(k)).push(a); }
    }
    const seen = new Set();
    const out = [];
    for (const g of groups.values()) {
      if (g.length < 2) continue;
      const key = g.map((a) => a.id).sort().join(',');
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(g);
    }
    return out;
  }
  const keepScore = (a) => a.playtime + a.launches * 60 + (a.fav ? 1e6 : 0) + (isReady(a) ? 1e5 : 0) + (a.source !== 'windows' ? 5e4 : 0);
  function openDupes() {
    const groups = findDupes();
    const body = groups.length ? groups.map((g) => {
      const sorted = [...g].sort((x, y) => keepScore(y) - keepScore(x));
      return `<fieldset class="dup"><legend>${esc(sorted[0].name)}</legend>${sorted.map((a, i) => `<label class="check"><input type="checkbox" data-del="${a.id}" ${i ? 'checked' : ''}><span class="box" aria-hidden="true"></span><span class="rd-n"><b>${esc(a.name)}</b><small>${esc(SOURCES[a.source].name)} · ${esc(a.target || '—')}${i === 0 ? ` · ${L('manter', 'keep')}` : ''}</small></span></label>`).join('')}</fieldset>`;
    }).join('') : `<p class="lead">${L('Não encontrei duplicados na biblioteca.', 'No duplicates found in the library.')}</p>`;
    const d = mkDlg('dlg-dupes', `<form method="dialog" class="dlg wide">
      <p class="kicker">${L('Biblioteca', 'Library')}</p><h2>${L('Duplicados', 'Duplicates')}</h2>
      <p class="hint">${L('Marcadas estão as cópias a remover (fica a que tem mais uso). Só tira da biblioteca, não apaga ficheiros.', 'Ticked ones will be removed (the most-used copy stays). This only removes them from the library, no files are deleted.')}</p>
      <div class="dup-list">${body}</div>
      <div class="actions">${groups.length ? `<button class="btn primary" value="ok">${L('Remover marcadas', 'Remove ticked')}</button>` : ''}<button class="btn ghost" value="cancel" formnovalidate>${L('Fechar', 'Close')}</button></div>
    </form>`);
    d.returnValue = '';
    d.addEventListener('close', () => {
      if (d.returnValue !== 'ok') return;
      const ids = new Set([...d.querySelectorAll('[data-del]:checked')].map((x) => x.dataset.del));
      if (!ids.size) return;
      snapshot();
      const removed = store.apps.filter((a) => ids.has(a.id));
      store.apps = store.apps.filter((a) => !ids.has(a.id));
      for (const c of cols()) c.ids = c.ids.filter((id) => !ids.has(id));
      persist(); queueWatch(); render();
      toast(L(`${removed.length} duplicados removidos`, `${removed.length} duplicates removed`), { action: [L('Anular', 'Undo'), () => { store.apps.push(...removed); persist(); queueWatch(); render(); }] });
    }, { once: true });
    d.showModal();
  }

  /* =====================================================================
     Sessões: plano de energia, programas antes/depois, monitor
     ===================================================================== */
  const sess = new Map();
  let powerPrev = null;
  let powerUsers = 0;
  let powerCache = null;
  async function plans(force = false) {
    if (!powerCache || force) { try { powerCache = await api.powerList(); } catch { powerCache = []; } }
    return powerCache;
  }
  const hookLines = (txt) => String(txt || '').split(/\r?\n/).map((l) => l.trim()).filter(Boolean).slice(0, 8).map((l) => { const [p, ...r] = l.split('|'); return { path: p.trim().replace(/^"(.*)"$/, '$1'), args: r.join('|').trim() }; }).filter((h) => h.path);
  async function runHooks(list, tag) {
    for (let i = 0; i < list.length; i++) {
      const h = list[i];
      try { await api.runHook(h.path, h.args); } catch (e) { toast(`${tag}: ${h.path}: ${e}`, { err: true }); }
      if (i + 1 < list.length) await new Promise((r) => setTimeout(r, 150));
    }
  }
  const newMon = () => ({ n: 0, cpu: 0, gpu: 0, gpuMax: 0, temp: 0, ram: 0, hasGpu: false });
  async function setPower(guid) {
    try { await api.powerSet(guid); return true; } catch (e) { toast(`${L('Plano de energia', 'Power plan')}: ${e}`, { err: true }); return false; }
  }
  async function applyPower(a, s) {
    const guid = a.x.power || (isRealGame(a) ? S().powerGame : '');
    if (!guid) return;
    const list = await plans(false);
    const cur = list.find((p) => p.active)?.guid;
    if (list.some((p) => p.guid === guid) && cur !== guid) {
      if (!powerPrev) { powerPrev = cur; S().powerRestore = cur || ''; persist(); }
      if (await setPower(guid)) { s.power = true; powerUsers++; }
    }
  }
  async function begin(a, s, waitPower = true) {
    const p = applyPower(a, s).catch(() => {});
    if (waitPower) await p;
    const before = hookLines(a.x.before);
    if (before.length) {
      s.names = a.x.closeAfter ? before.filter((h) => /\.exe$/i.test(h.path)).map((h) => base(h.path)) : [];
      await runHooks(before, L('Antes de jogar', 'Before play'));
    }
  }
  async function restorePower(s) {
    if (!s.power) return;
    s.power = false;
    powerUsers = Math.max(0, powerUsers - 1);
    if (!powerUsers && powerPrev) {
      const g = powerPrev;
      powerPrev = null;
      S().powerRestore = '';
      persist();
      await setPower(g);
    }
  }
  async function enter(a, waitPower = true) {
    if (sess.has(a.id)) return sess.get(a.id);
    const s = { t0: Date.now(), seen: false, names: [], power: false, mon: newMon() };
    sess.set(a.id, s);
    try { await begin(a, s, waitPower); } catch { /* o jogo abre na mesma */ }
    return s;
  }
  async function leave(a, aborted = false) {
    const s = sess.get(a.id);
    if (!s) return;
    sess.delete(a.id);
    syncOverlay(false);
    updatePresence();
    await restorePower(s);
    if (aborted) return;
    const after = hookLines(a.x.after);
    if (after.length) runHooks(after, L('Depois de jogar', 'After play'));
    if (s.names.length) { try { await api.readyClose(s.names, false); } catch { /* ignora */ } }
    if (s.mon.n >= 3) {
      const m = s.mon;
      const log = (S().perfLog ||= []);
      log.unshift({ id: a.id, t: Date.now(), secs: Math.round((Date.now() - s.t0) / 1000), cpu: Math.round(m.cpu / m.n), gpu: m.hasGpu ? Math.round(m.gpu / m.n) : -1, gpuMax: Math.round(m.gpuMax), temp: Math.round(m.temp), ram: Math.round(m.ram) });
      log.length = Math.min(log.length, 60);
      persist();
      if (S().scope === 'stats') renderStats();
    }
  }
  async function launch(a) {
    // Plano de energia muda em paralelo para não atrasar a abertura da app/jogo;
    // só aguarda hooks "Antes de jogar" quando o utilizador os configurou.
    await enter(a, false);
    if (isRealGame(a)) {
      syncOverlay(false);
      setTimeout(() => syncOverlay(false), 21000);
    }
    try {
      await api.launchEx({ target: a.target, args: a.x.args, admin: a.x.admin, prio: a.x.prio, affinity: a.x.aff, dir: a.dir || '' });
    } catch (e) {
      await leave(a, true);
      throw e;
    }
  }
  function onUsage(prev, now, started) {
    for (const id of started) { const a = byId(id); if (a && !sess.has(id)) enter(a); }
    for (const id of now) { const s = sess.get(id); if (s) s.seen = true; }
    for (const id of prev) if (!now.has(id) && sess.has(id)) { const a = byId(id); if (a) leave(a); else sess.delete(id); }
    // Abertura que nunca foi detetada (sem processo para vigiar): não deixar o plano de energia preso.
    for (const [id, s] of sess) if (!s.seen && Date.now() - s.t0 > 4 * 60e3) { const a = byId(id); if (a) leave(a, true); else sess.delete(id); }
    syncOverlay(false);
    updatePresence();
  }

  /* =====================================================================
     Quadro de FPS real por cima do jogo (overlay Win32 nativo)
     ===================================================================== */
  const OV_POS = [
    ['top-left', '↖', 'Superior esquerdo', 'Top left'],
    ['top-center', '↑', 'Topo centro', 'Top center'],
    ['top-right', '↗', 'Superior direito', 'Top right'],
    ['bottom-left', '↙', 'Inferior esquerdo', 'Bottom left'],
    ['bottom-center', '↓', 'Fundo centro', 'Bottom center'],
    ['bottom-right', '↘', 'Inferior direito', 'Bottom right'],
  ];
  function ovCfg() {
    const o = (S().overlay ||= {});
    if (o.on === undefined) o.on = false;
    if (o.always === undefined) o.always = false;
    if (!o.position) o.position = 'top-left';
    if (typeof o.opacity !== 'number') o.opacity = 88;
    if (o.compact === undefined) o.compact = false;
    if (o.showMs === undefined) o.showMs = true;
    if (o.showCpu === undefined) o.showCpu = true;
    if (o.showGpu === undefined) o.showGpu = true;
    if (o.showRam === undefined) o.showRam = false;
    return o;
  }
  const isRealGame = (a) => !!a && isGameApp(a) && !NOT_A_GAME.test(a.name);
  function hasRunningGame() {
    for (const id of runningSet) { if (isRealGame(byId(id))) return true; }
    const now = Date.now();
    for (const [id, s] of sess) {
      // Só conta sessão em arranque nos primeiros 20s após abrir, antes de o processo aparecer.
      if (!s.seen && now - s.t0 < 20000 && isRealGame(byId(id))) return true;
    }
    return false;
  }
  let ovDragging = false;
  function syncOverlay(draggable = false) {
    ovDragging = !!draggable;
    const c = ovCfg();
    const visible = ovDragging || c.always || (c.on && hasRunningGame());
    api.overlaySet({
      visible,
      position: c.position || 'top-left',
      x: typeof c.x === 'number' ? c.x : null,
      y: typeof c.y === 'number' ? c.y : null,
      opacity: c.opacity || 88,
      compact: !!c.compact,
      showMs: c.showMs !== false,
      showCpu: c.showCpu !== false,
      showGpu: c.showGpu !== false,
      showRam: !!c.showRam,
      draggable: ovDragging,
    }).catch(() => {});
  }
  function ovPosLabel(c) {
    if (c.position === 'custom' && typeof c.x === 'number' && typeof c.y === 'number') {
      return L(`Personalizada (${c.x}, ${c.y})`, `Custom (${c.x}, ${c.y})`);
    }
    const found = OV_POS.find(([k]) => k === c.position);
    return found ? L(found[2], found[3]) : L('Superior esquerdo', 'Top left');
  }
  function overlayControlsHtml(prefix) {
    const c = ovCfg();
    const grid = OV_POS.map(([k, sym, pt, en]) =>
      `<button type="button" class="ov-spot${c.position === k ? ' active' : ''}" data-ov-pos="${k}" title="${esc(L(pt, en))}" aria-pressed="${c.position === k}">${sym}</button>`
    ).join('');
    const opBtns = [[65, '65%'], [85, '85%'], [95, '95%']].map(([v, t]) =>
      `<button type="button" role="radio" aria-checked="${c.opacity === v}" data-ov-op="${v}">${t}</button>`
    ).join('');
    return `
      <label class="sm-row"><span class="sm-txt"><b>${L('Mostrar quadro de FPS em jogo', 'Show in-game FPS overlay')}</b><small>${L('Aparece por cima do jogo assim que abres um jogo (sem injeção, seguro para anti-cheat).', 'Floats over the game as soon as you launch one (no DLL injection, anti-cheat safe).')}</small></span><input type="checkbox" class="sw-in" role="switch" data-ov-k="on" ${c.on ? 'checked' : ''} /><span class="tog" aria-hidden="true"></span></label>
      <label class="sm-row"><span class="sm-txt"><b>${L('Mostrar agora (sempre visível)', 'Show now (always visible)')}</b><small>${L('Mantém o quadro de FPS visível no ecrã mesmo fora de jogos.', 'Keeps the FPS overlay visible on screen even outside games.')}</small></span><input type="checkbox" class="sw-in" role="switch" data-ov-k="always" ${c.always ? 'checked' : ''} /><span class="tog" aria-hidden="true"></span></label>
      <div class="sm-row ov-pos-row">
        <span class="sm-txt"><b>${L('Posição no ecrã', 'Screen position')}</b><small data-ov-poslbl>${esc(ovPosLabel(c))}</small></span>
        <div class="ov-pos-ctl">
          <div class="ov-screen" role="group" aria-label="${L('Posição no ecrã', 'Screen position')}">${grid}</div>
          <button type="button" class="btn ghost small" data-ov-drag>${L('Arrastar no ecrã…', 'Drag on screen…')}</button>
        </div>
      </div>
      <div class="sm-row">
        <span class="sm-txt"><b>${L('Métricas visíveis', 'Visible metrics')}</b><small>${L('FPS aparece sempre. Escolhe os extras que queres no quadro.', 'FPS is always shown. Pick the extra stats you want.')}</small></span>
        <div class="ov-chips">
          <label class="check"><input type="checkbox" data-ov-k="showMs" ${c.showMs !== false ? 'checked' : ''} /><span class="box" aria-hidden="true"></span>ms</label>
          <label class="check"><input type="checkbox" data-ov-k="showCpu" ${c.showCpu !== false ? 'checked' : ''} /><span class="box" aria-hidden="true"></span>CPU</label>
          <label class="check"><input type="checkbox" data-ov-k="showGpu" ${c.showGpu !== false ? 'checked' : ''} /><span class="box" aria-hidden="true"></span>GPU</label>
          <label class="check"><input type="checkbox" data-ov-k="showRam" ${c.showRam ? 'checked' : ''} /><span class="box" aria-hidden="true"></span>RAM</label>
          <label class="check"><input type="checkbox" data-ov-k="compact" ${c.compact ? 'checked' : ''} /><span class="box" aria-hidden="true"></span>${L('Compacto', 'Compact')}</label>
        </div>
      </div>
      <div class="sm-row">
        <span class="sm-txt"><b>${L('Opacidade', 'Opacity')}</b><small>${L('Transparência do fundo do quadro.', 'Background transparency of the HUD.')}</small></span>
        <div class="seg" role="radiogroup" aria-label="${L('Opacidade', 'Opacity')}">${opBtns}</div>
      </div>
      <div class="sm-row"><span class="sm-txt"><small>${L('Dica: em jogos DirectX 11 (ex.: Euro Truck), usa modo "Janela sem bordas" ou mantém as "Otimizações de ecrã inteiro" ativas no Windows — ecrã inteiro exclusivo esconde qualquer sobreposição sem injeção.', 'Tip: in DirectX 11 games (e.g. Euro Truck), use "Borderless Window" or keep Windows "Fullscreen Optimizations" enabled — exclusive fullscreen hides any non-injected overlay.')}</small></span></div>`;
  }
  function bindOverlayEvents(rootEl) {
    if (!rootEl || rootEl.dataset.ovBound) return;
    rootEl.dataset.ovBound = '1';
    rootEl.addEventListener('change', (e) => {
      const k = e.target.dataset?.ovK;
      if (!k) return;
      const c = ovCfg();
      c[k] = !!e.target.checked;
      persist();
      syncOverlay(false);
      paintOverlayUi();
    });
    rootEl.addEventListener('click', (e) => {
      const posBtn = e.target.closest('[data-ov-pos]');
      if (posBtn) {
        const c = ovCfg();
        c.position = posBtn.dataset.ovPos;
        c.x = null;
        c.y = null;
        persist();
        syncOverlay(false);
        paintOverlayUi();
        return;
      }
      const opBtn = e.target.closest('[data-ov-op]');
      if (opBtn) {
        const c = ovCfg();
        c.opacity = Number(opBtn.dataset.ovOp) || 88;
        persist();
        syncOverlay(false);
        paintOverlayUi();
        return;
      }
      if (e.target.closest('[data-ov-drag]')) {
        syncOverlay(true);
        toast(L('Arrasta o quadro de FPS para onde quiseres e larga o rato para fixar (Esc cancela).', 'Drag the FPS overlay anywhere and release to lock it in place (Esc cancels).'));
      }
    });
  }
  function paintOverlayUi() {
    const autoHost = $('#ov-auto-card');
    if (autoHost) {
      autoHost.innerHTML = overlayControlsHtml('auto');
      bindOverlayEvents(autoHost);
    }
    paintOverlayCard();
  }
  function paintOverlayCard() {
    const pv = $('#perfview');
    if (!pv) return;
    let sec = $('#pf-overlay', pv);
    if (!sec) {
      const anchor = $('.hw', pv) || $('#perf-title', pv);
      if (!anchor) return;
      sec = document.createElement('section');
      sec.id = 'pf-overlay';
      sec.className = 'pf-sec ov-panel';
      anchor.insertAdjacentElement('afterend', sec);
      bindOverlayEvents(sec);
    }
    sec.innerHTML = `<h2>${L('Quadro de FPS em jogo', 'In-game FPS overlay')}</h2><div class="sm-card">${overlayControlsHtml('perf')}</div>`;
  }
  T?.event.listen('overlay-moved', (e) => {
    const c = ovCfg();
    c.position = 'custom';
    c.x = e.payload?.x ?? 16;
    c.y = e.payload?.y ?? 16;
    if (!c.on && !c.always) c.on = true;
    persist();
    syncOverlay(false);
    paintOverlayUi();
    toast(L(`Posição do quadro de FPS guardada (${c.x}, ${c.y})`, `FPS overlay position saved (${c.x}, ${c.y})`));
  });

  /* ---- Monitor em jogo ---- */
  const live = { cur: null, hist: [] };
  async function sampleTick() {
    if (S().monitor === false || document.hidden) return;
    const games = [...sess.entries()].filter(([id]) => runningSet.has(id));
    if (!games.length) { if (live.cur) { live.cur = null; paintMon(); } return; }
    try {
      const m = await api.sample();
      live.cur = m;
      live.hist.push(m);
      if (live.hist.length > 40) live.hist.shift();
      for (const [, s] of games) {
        const k = s.mon;
        k.n++; k.cpu += m.cpu; k.ram = Math.max(k.ram, m.ram);
        if (m.gpu != null) { k.hasGpu = true; k.gpu += m.gpu; k.gpuMax = Math.max(k.gpuMax, m.gpu); k.temp = Math.max(k.temp, m.gpuTemp || 0); }
      }
      paintMon();
    } catch { /* tenta de novo */ }
  }
  const bar = (v, warn = 85) => `<span class="mon-bar"><i style="width:${Math.max(2, Math.min(100, v))}%" class="${v >= warn ? 'hot' : ''}"></i></span>`;
  const spark = (key) => {
    const pts = live.hist.map((m) => m[key]).filter((v) => v != null);
    if (pts.length < 2) return '';
    const w = 120, h = 28;
    return `<svg class="mon-spark" viewBox="0 0 ${w} ${h}" aria-hidden="true"><polyline fill="none" stroke="currentColor" stroke-width="1.5" points="${pts.map((v, i) => `${(i / (pts.length - 1) * w).toFixed(1)},${(h - 2 - Math.min(100, v) / 100 * (h - 4)).toFixed(1)}`).join(' ')}"/></svg>`;
  };
  function paintMon() {
    const host = $('#statsview');
    if (!host || S().scope !== 'stats') return;
    let sec = $('#mon', host);
    const log = S().perfLog || [];
    if (!live.cur && !log.length) { sec?.remove(); return; }
    if (!sec) { sec = document.createElement('section'); sec.id = 'mon'; sec.className = 'mon'; host.appendChild(sec); }
    const m = live.cur;
    const running = [...sess.keys()].map((id) => byId(id)?.name).filter(Boolean);
    const tile = (label, v, extra, key) => `<div class="mon-t"><span class="mon-l">${label}</span><b>${v}</b>${bar(parseFloat(v))}${key ? spark(key) : ''}<small>${extra || ''}</small></div>`;
    const liveHtml = m ? `<div class="mon-grid">
      ${tile('CPU', `${Math.round(m.cpu)}%`, '', 'cpu')}
      ${tile('RAM', `${Math.round(m.ram)}%`, `${(m.ramUsedMb / 1024).toFixed(1)} GB`, 'ram')}
      ${m.gpu != null ? tile('GPU', `${Math.round(m.gpu)}%`, `${Math.round(m.gpuTemp)} °C`, 'gpu') + tile('VRAM', `${Math.round(m.vram)}%`, '', 'vram') : `<p class="hint">${L('GPU: só leio placas NVIDIA.', 'GPU: only NVIDIA cards are read.')}</p>`}
    </div>` : `<p class="hint">${L('Abre um jogo e os valores aparecem aqui em direto.', 'Open a game and live values show up here.')}</p>`;
    const rows = log.slice(0, 8).map((e) => `<li><span class="mon-n">${esc(byId(e.id)?.name || '?')}</span><span>${new Date(e.t).toLocaleDateString(I18N.locale, { day: 'numeric', month: 'short' })} · ${fmtTime(e.secs) || '<1 min'}</span><span>CPU ${e.cpu}%</span><span>${e.gpu >= 0 ? `GPU ${e.gpu}% (${L('pico', 'peak')} ${e.gpuMax}%) · ${e.temp} °C` : '—'}</span><span>RAM ${e.ram}%</span></li>`).join('');
    sec.innerHTML = `<h3 class="sm-h">${L('Monitor em jogo', 'In-game monitor')}${running.length ? ` · ${esc(running.join(', '))}` : ''}</h3>${liveHtml}${rows ? `<h4 class="mon-sub">${L('Últimas sessões', 'Latest sessions')}</h4><ul class="mon-log">${rows}</ul>` : ''}`;
  }

  /* =====================================================================
     Cópias de segurança dos saves
     ===================================================================== */
  async function backupApp(a, silent = false) {
    if (!a.x.savePath) return false;
    try {
      const r = await api.saveBackup(a.id, a.x.savePath, false);
      if (!silent) toast(L(`Cópia de segurança de ${a.name} guardada (${fmtSize(r.size)})`, `${a.name} backup saved (${fmtSize(r.size)})`));
      return true;
    } catch (e) { toast(`${a.name}: ${e}`, { err: true }); return false; }
  }
  async function openRestore(a) {
    const list = await api.saveList(a.id).catch(() => []);
    const rows = list.length ? list.map((s) => `<li class="sm-row"><span class="sm-txt"><b>${new Date(s.at * 1000).toLocaleString(I18N.locale, { dateStyle: 'medium', timeStyle: 'short' })}${s.pre ? ` · ${L('antes de restaurar', 'before restore')}` : ''}</b><small>${fmtSize(s.size)}</small></span><button type="button" class="btn ghost small" data-rest="${esc(s.file)}">${L('Restaurar', 'Restore')}</button><button type="button" class="btn ghost small danger-txt" data-rdel="${esc(s.file)}">${L('Apagar', 'Delete')}</button></li>`).join('')
      : `<p class="lead">${L('Ainda não há cópias de segurança deste jogo.', 'There are no backups for this game yet.')}</p>`;
    const d = mkDlg('dlg-restore', `<form method="dialog" class="dlg wide"><p class="kicker">${esc(a.name)}</p><h2>${L('Restaurar saves', 'Restore saves')}</h2>
      <p class="hint">${L('Fecha o jogo antes. O estado atual é guardado primeiro, por isso dá para desfazer.', 'Close the game first. The current state is saved before restoring, so you can undo.')}</p>
      <ul class="sm-card rest-list">${rows}</ul><div class="actions"><button class="btn ghost" value="cancel">${L('Fechar', 'Close')}</button></div></form>`);
    d.onclick = async (e) => {
      const r = e.target.closest('[data-rest]'); const x = e.target.closest('[data-rdel]');
      if (r) {
        if (runningSet.has(a.id)) { toast(L('Fecha o jogo antes de restaurar.', 'Close the game before restoring.'), { err: true }); return; }
        r.disabled = true;
        try { await api.saveRestore(a.id, r.dataset.rest, a.x.savePath); toast(L('Saves restaurados.', 'Saves restored.')); d.close(); } catch (err) { toast(String(err), { err: true }); r.disabled = false; }
      } else if (x) {
        try { await api.saveDelete(a.id, x.dataset.rdel); openRestore(a); } catch (err) { toast(String(err), { err: true }); }
      }
    };
    if (!d.open) d.showModal();
  }

  /* =====================================================================
     Edição da app: secção "Opções avançadas"
     ===================================================================== */
  const ADV_HTML = () => `<details class="adv" id="adv-box"><summary>${L('Opções avançadas', 'Advanced options')}</summary>
    <div class="adv-tabs" role="tablist" aria-label="${L('Secções das opções avançadas', 'Advanced option sections')}">
      <button type="button" role="tab" id="atab-lib" aria-controls="apane-lib" aria-selected="true" data-atab="lib">${L('Biblioteca', 'Library')}</button>
      <button type="button" role="tab" id="atab-launch" aria-controls="apane-launch" aria-selected="false" tabindex="-1" data-atab="launch">${L('Arranque', 'Launch')}</button>
      <button type="button" role="tab" id="atab-ba" aria-controls="apane-ba" aria-selected="false" tabindex="-1" data-atab="ba">${L('Antes e depois', 'Before and after')}</button>
      <button type="button" role="tab" id="atab-sv" aria-controls="apane-sv" aria-selected="false" tabindex="-1" data-atab="sv">${L('Atalho, saves e Discord', 'Shortcut, saves and Discord')}</button>
    </div>
    <div class="adv-body">
      <div class="adv-pane" id="apane-lib" role="tabpanel" aria-labelledby="atab-lib">
      <div class="row2">
        <label class="field">${L('Estado', 'Status')}<select name="x_status">${optHtml([['', '—'], ...Object.keys(STATUS).map((k) => [k, statusName(k)])])}</select></label>
        <label class="field">${L('Classificação', 'Rating')}<select name="x_rating">${optHtml([[0, '—'], ...[1, 2, 3, 4, 5].map((n) => [n, '★'.repeat(n)])])}</select></label>
      </div>
      <label class="field">${L('Notas', 'Notes')}<textarea name="x_notes" rows="3" maxlength="2000" placeholder="${L('Dicas, onde ficaste, definições…', 'Tips, where you left off, settings…')}"></textarea></label>
      <label class="field">${L('Capa personalizada', 'Custom cover')}
        <span class="path-row"><input name="x_cover" maxlength="1024" placeholder="PNG, JPG, WebP…" autocomplete="off" spellcheck="false" /><button type="button" class="btn ghost small" data-adv="cover">${L('Procurar…', 'Browse…')}</button></span>
      </label>
      </div>
      <div class="adv-pane" id="apane-launch" role="tabpanel" aria-labelledby="atab-launch" hidden>
      <label class="field">${L('Argumentos', 'Arguments')}<input name="x_args" maxlength="400" autocomplete="off" spellcheck="false" placeholder="-windowed -novid" /></label>
      <div class="row2">
        <label class="field">${L('Prioridade do processo', 'Process priority')}<select name="x_prio">${optHtml([['', L('Normal (não alterar)', 'Normal (unchanged)')], ['high', L('Alta', 'High')], ['above', L('Acima do normal', 'Above normal')], ['below', L('Abaixo do normal', 'Below normal')]])}</select></label>
        <label class="field">${L('Núcleos de CPU', 'CPU cores')}<input name="x_aff" maxlength="60" autocomplete="off" placeholder="${L('todos · ex.: 0-7 ou 0,2,4-7', 'all · e.g. 0-7 or 0,2,4-7')}" /></label>
      </div>
      <label class="check"><input type="checkbox" name="x_admin" /><span class="box" aria-hidden="true"></span>${L('Executar como administrador', 'Run as administrator')}</label>
      <label class="field">${L('Plano de energia ao jogar', 'Power plan while playing')}<select name="x_power" id="x-power"><option value="">${L('Não alterar', "Don't change")}</option></select></label>
      </div>
      <div class="adv-pane" id="apane-ba" role="tabpanel" aria-labelledby="atab-ba" hidden>
      <label class="field">${L('Programas a abrir antes (um por linha: caminho | argumentos)', 'Programs to open before (one per line: path | arguments)')}<textarea name="x_before" rows="2" maxlength="1500" spellcheck="false" placeholder="C:\\Program Files\\OBS\\obs64.exe | --startrecording"></textarea></label>
      <label class="check"><input type="checkbox" name="x_closeAfter" /><span class="box" aria-hidden="true"></span>${L('Fechar esses programas quando o jogo fechar', 'Close those programs when the game closes')}</label>
      <label class="field">${L('Programas a abrir depois (um por linha)', 'Programs to open after (one per line)')}<textarea name="x_after" rows="2" maxlength="1500" spellcheck="false" placeholder="C:\\scripts\\backup.bat"></textarea></label>
      </div>
      <div class="adv-pane" id="apane-sv" role="tabpanel" aria-labelledby="atab-sv" hidden>
      <label class="field">${L('Atalho global para abrir esta app', 'Global shortcut to open this app')}
        <span class="path-row"><input name="x_hotkey" readonly placeholder="${L('Sem atalho', 'No shortcut')}" /><button type="button" class="btn ghost small" data-adv="hk">${L('Definir', 'Set')}</button><button type="button" class="btn ghost small" data-adv="hkx">${L('Limpar', 'Clear')}</button></span>
      </label>
      <label class="field">${L('Pasta dos saves', 'Saves folder')}
        <span class="path-row"><input name="x_save" maxlength="1024" autocomplete="off" spellcheck="false" /><button type="button" class="btn ghost small" data-adv="savedet">${L('Detetar', 'Detect')}</button><button type="button" class="btn ghost small" data-adv="savebr">${L('Procurar…', 'Browse…')}</button></span>
      </label>
      <div class="adv-row"><button type="button" class="btn ghost small" data-adv="savenow">${L('Guardar cópia agora', 'Back up now')}</button><button type="button" class="btn ghost small" data-adv="saverest">${L('Restaurar…', 'Restore…')}</button></div>
      <label class="check"><input type="checkbox" name="x_noRpc" /><span class="box" aria-hidden="true"></span>${L('Não mostrar esta app na atividade do Discord', 'Hide this app from Discord activity')}</label>
      </div>
    </div></details>`;

  let hkCap = null;
  function injectEdit() {
    const fav = formEdit.querySelector('input[name="fav"]')?.closest('label');
    if (!fav || $('#adv-box')) return;
    fav.insertAdjacentHTML('afterend', ADV_HTML());
    $('#adv-box').addEventListener('click', onAdvClick);
    const tabs = [...$('#adv-box').querySelectorAll('[data-atab]')];
    const pick = (k, focus) => { for (const t of tabs) { const on = t.dataset.atab === k; t.setAttribute('aria-selected', on); t.tabIndex = on ? 0 : -1; $(`#apane-${t.dataset.atab}`).hidden = !on; if (on && focus) t.focus(); } };
    $('#adv-box').addEventListener('click', (e) => { const t = e.target.closest('[data-atab]'); if (t) pick(t.dataset.atab); });
    $('.adv-tabs', $('#adv-box')).addEventListener('keydown', (e) => {
      const i = tabs.findIndex((t) => t.getAttribute('aria-selected') === 'true');
      const j = e.key === 'ArrowRight' ? (i + 1) % tabs.length : e.key === 'ArrowLeft' ? (i + tabs.length - 1) % tabs.length : e.key === 'Home' ? 0 : e.key === 'End' ? tabs.length - 1 : -1;
      if (j >= 0) { e.preventDefault(); pick(tabs[j].dataset.atab, true); }
    });
    $('#adv-box').pickTab = pick;
  }
  async function fillAdv(a) {
    injectEdit();
    const f = formEdit.elements;
    const x = a?.x || cleanX({});
    f.x_status.value = x.status; f.x_rating.value = String(x.rating); f.x_notes.value = x.notes; f.x_cover.value = x.cover;
    f.x_args.value = x.args; f.x_prio.value = x.prio; f.x_aff.value = x.aff; f.x_admin.checked = x.admin;
    f.x_before.value = x.before; f.x_after.value = x.after; f.x_closeAfter.checked = x.closeAfter;
    f.x_hotkey.value = x.hotkey; f.x_save.value = x.savePath;
    $('#adv-box').open = false;
    $('#adv-box').pickTab?.('lib');
    f.x_noRpc.checked = !!x.noRpc;
    const sel = $('#x-power');
    const list = await plans();
    sel.innerHTML = `<option value="">${L('Não alterar', "Don't change")}</option>` + list.map((p) => `<option value="${esc(p.guid)}">${esc(p.name)}</option>`).join('');
    sel.value = x.power;
    const ok = !!a;
    for (const b of $('#adv-box').querySelectorAll('[data-adv="savenow"],[data-adv="saverest"]')) b.disabled = !ok;
  }
  async function onAdvClick(e) {
    const b = e.target.closest('[data-adv]');
    if (!b) return;
    const f = formEdit.elements;
    const k = b.dataset.adv;
    try {
      if (k === 'cover') { const p = await api.browseImg(); if (p) f.x_cover.value = p; }
      else if (k === 'savebr') { const p = await api.browseDir(); if (p) f.x_save.value = p; }
      else if (k === 'savedet') {
        const p = await api.saveDetect(f.name.value.trim());
        if (p) f.x_save.value = p; else toast(L('Não encontrei a pasta dos saves deste jogo. Escolhe-a manualmente.', "I couldn't find this game's saves folder. Pick it manually."));
      } else if (k === 'savenow') {
        if (editing) { editing.x.savePath = f.x_save.value.trim(); b.disabled = true; await backupApp(editing); b.disabled = false; persist(); }
      } else if (k === 'saverest') { if (editing) { editing.x.savePath = f.x_save.value.trim(); openRestore(editing); } }
      else if (k === 'hkx') f.x_hotkey.value = '';
      else if (k === 'hk') startCapture(f.x_hotkey, b);
    } catch (err) { toast(String(err), { err: true }); b.disabled = false; }
  }
  function startCapture(input, btn) {
    if (hkCap) hkCap();
    const old = btn.textContent;
    btn.textContent = L('Prime as teclas…', 'Press the keys…');
    const onKey = (e) => {
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); end(); return; }
      if (['Control', 'Alt', 'Shift', 'Meta'].includes(e.key)) return;
      const v = hkFromEvent(e);
      e.preventDefault(); e.stopPropagation();
      if (!v) { toast(L('Usa Ctrl, Alt ou Shift com uma tecla.', 'Use Ctrl, Alt or Shift with a key.')); return; }
      input.value = v;
      end();
    };
    const end = () => { document.removeEventListener('keydown', onKey, true); btn.textContent = old; hkCap = null; };
    hkCap = end;
    document.addEventListener('keydown', onKey, true);
  }
  function onEditSubmit(e) {
    if (e.submitter?.value !== 'save' || e.defaultPrevented) return;
    const a = byId(activeId);
    if (!a || !$('#adv-box')) return;
    const f = formEdit.elements;
    const prevCover = a.x.cover;
    a.x = cleanX({
      status: f.x_status.value, rating: f.x_rating.value, notes: f.x_notes.value.trim(), cover: f.x_cover.value.trim().replace(/^"(.*)"$/, '$1'),
      args: f.x_args.value.trim(), prio: f.x_prio.value, aff: f.x_aff.value.trim(), admin: f.x_admin.checked,
      before: f.x_before.value.trim(), after: f.x_after.value.trim(), closeAfter: f.x_closeAfter.checked,
      power: f.x_power.value, noRpc: f.x_noRpc.checked, hotkey: f.x_hotkey.value.trim(), savePath: f.x_save.value.trim().replace(/^"(.*)"$/, '$1'),
    });
    if (a.x.hotkey && store.apps.some((o) => o !== a && o.x.hotkey === a.x.hotkey)) { toast(L('Esse atalho já é de outra app: foi retirado.', 'That shortcut belongs to another app: removed.'), { err: true }); a.x.hotkey = ''; }
    if (a.x.cover !== prevCover || a.x.cover) {
      if (a.x.cover) a.art = a.x.cover; else if (prevCover && a.art === prevCover) a.art = '';
      imgs.delete(`${a.id}:art`);
      loadImages([a]);
    }
    persist();
    syncKeys();
    render();
  }

  /* ---- Atalhos globais por app ---- */
  let keysTimer = 0;
  function syncKeys() {
    clearTimeout(keysTimer);
    keysTimer = setTimeout(async () => {
      const items = store.apps.filter((a) => a.x.hotkey).map((a) => ({ id: a.id, accel: a.x.hotkey }));
      try {
        const bad = await api.setAppKeys(items, typeof hkValue === 'function' ? hkValue() : '');
        if (bad?.length) toast(L(`Atalho indisponível para: ${bad.map((id) => byId(id)?.name).filter(Boolean).join(', ')}`, `Shortcut unavailable for: ${bad.map((id) => byId(id)?.name).filter(Boolean).join(', ')}`), { err: true });
      } catch { /* sem Tauri */ }
    }, 400);
  }

  /* =====================================================================
     Discord: atividade no perfil
     ===================================================================== */
  // Mostra só que o launcher está aberto e em uso (sem nomes de jogos), desde que o launcher abriu.
  let rpcShown = '';
  let rpcSentAt = 0;
  const rpcStart = Math.floor(Date.now() / 1000);
  function updatePresence() {
    if (!S().discordOn || !/^\d{15,25}$/.test(String(S().discordId || '').trim())) {
      if (rpcShown) { rpcShown = ''; api.discordClear().catch(() => {}); }
      return;
    }
    // Reenvia de 5 em 5 minutos para recuperar se o Discord for reiniciado.
    if (rpcShown === 'open' && Date.now() - rpcSentAt < 5 * 60e3) return;
    rpcShown = 'open';
    rpcSentAt = Date.now();
    api.discordSet(String(S().discordId).trim(), L('Aberto e em uso', 'Open and in use'), '', rpcStart).catch((e) => logErr(`Discord: ${e}`));
  }

  /* ---- Registo de problemas ---- */
  const errLog = () => (S().errLog ||= []);
  function logErr(msg) {
    const l = errLog();
    if (l[0] && l[0].m === msg && Date.now() - l[0].t < 5000) return;
    l.unshift({ t: Date.now(), m: String(msg).slice(0, 300) });
    l.length = Math.min(l.length, 30);
    persist();
  }

  /* ---- Cópias de segurança da biblioteca ---- */
  async function snapshot() {
    try { const r = await api.snapSave(JSON.stringify(store)); S().lastSnap = Date.now(); persist(); return r; } catch (e) { logErr(`${L('Cópia da biblioteca', 'Library backup')}: ${e}`); return null; }
  }
  async function paintSnaps() {
    const host = $('#auto-snaps');
    if (!host) return;
    const list = await api.snapList().catch(() => []);
    host.innerHTML = list.length ? list.slice(0, 6).map((x) => `<li class="sm-row"><span class="sm-txt"><b>${new Date(x.at * 1000).toLocaleString(I18N.locale, { dateStyle: 'medium', timeStyle: 'short' })}</b><small>${fmtSize(x.size)}</small></span><button type="button" class="btn ghost small" data-snap="${esc(x.file)}">${L('Restaurar', 'Restore')}</button></li>`).join('')
      : `<li class="sm-row"><span class="sm-txt"><small>${L('Ainda não há cópias.', 'No backups yet.')}</small></span></li>`;
  }
  async function restoreSnap(file) {
    if (!(await confirmDlg(L('Restaurar biblioteca?', 'Restore library?'), L('A biblioteca atual é guardada antes e depois substituída por esta cópia.', 'The current library is saved first and then replaced by this backup.')))) return;
    try {
      const raw = await api.snapLoad(file);
      const data = JSON.parse(raw);
      if (!Array.isArray(data.apps)) throw new Error(L('Cópia inválida', 'Invalid backup'));
      await snapshot();
      store.apps = data.apps.map(sanitizeApp);
      store.collections = sanitizeCols(data.collections);
      store.usage = sanitizeUsage(data.usage);
      store.settings = { ...store.settings, ...(data.settings || {}), scope: store.settings.scope };
      persist(); queueWatch(); refreshReady().then(() => loadImages()); render();
      toast(L('Biblioteca restaurada.', 'Library restored.'));
    } catch (e) { toast(String(e), { err: true }); }
  }
  function paintErrLog() {
    const host = $('#auto-errs');
    if (!host) return;
    const l = errLog();
    host.innerHTML = l.length ? l.slice(0, 8).map((e) => `<li class="sm-row err-row"><span class="sm-txt"><b>${esc(e.m)}</b><small>${new Date(e.t).toLocaleString(I18N.locale, { dateStyle: 'short', timeStyle: 'short' })}</small></span></li>`).join('')
      : `<li class="sm-row"><span class="sm-txt"><small>${L('Sem problemas registados.', 'No problems recorded.')}</small></span></li>`;
    $('#auto-errclear').disabled = !l.length;
  }

  /* =====================================================================
     Tarefas agendadas
     ===================================================================== */
  const TASKS = {
    updates: { pt: 'Procurar atualizações das apps', en: 'Check for app updates', run: async () => { await checkUpdates(false, true); return L(`${store.updates.length} atualizações`, `${store.updates.length} updates`); } },
    import: { pt: 'Procurar apps e jogos novos', en: 'Look for new apps and games', run: async () => { const n = store.apps.length; await doImport(true); return L(`${store.apps.length - n} novas`, `${store.apps.length - n} new`); } },
    backup: { pt: 'Cópia de segurança dos saves', en: 'Back up saves', run: async () => { let ok = 0; for (const a of store.apps) if (a.x.savePath && await backupApp(a, true)) ok++; return L(`${ok} jogos`, `${ok} games`); } },
    self: { pt: 'Procurar nova versão do Launcher', en: 'Check for a new Launcher version', run: async () => { await checkSelfUpdate(false); return ''; } },
  };
  const taskCfg = (k) => ((S().tasks ||= {})[k] ||= { on: false, every: 'daily', at: '03:00', last: 0, res: '' });
  function nextDue(t) {
    const [h, m] = String(t.at || '03:00').split(':').map(Number);
    const d = new Date(t.last || Date.now());
    d.setHours(h || 0, m || 0, 0, 0);
    if (d.getTime() <= (t.last || Date.now())) d.setDate(d.getDate() + 1);
    if (t.every === 'weekly') d.setDate(d.getDate() + 6);
    return d.getTime();
  }
  let taskBusy = false;
  async function tickTasks() {
    if (taskBusy || [...runningSet].some((id) => isRealGame(byId(id)))) return;
    for (const [k, def] of Object.entries(TASKS)) {
      const t = taskCfg(k);
      if (!t.on || Date.now() < nextDue(t)) continue;
      taskBusy = true;
      try { t.res = (await def.run()) || ''; } catch (e) { t.res = String(e); }
      t.last = Date.now();
      persist();
      taskBusy = false;
      if (S().scope === 'stats') renderStats();
      paintAutoTasks();
    }
  }

  /* =====================================================================
     Separador "Automação" nas Definições
     ===================================================================== */
  function injectSettings() {
    if ($('#tab-auto')) return;
    const keysTab = $('#tab-keys');
    keysTab.insertAdjacentHTML('beforebegin', `<button type="button" role="tab" id="tab-auto" aria-controls="pane-auto" data-tab="auto" aria-selected="false" tabindex="-1">${svg('bolt')}<span class="sm-tab-txt"><b>${L('Automação', 'Automation')}</b><small>${L('Tarefas, Discord e cópias', 'Tasks, Discord and backups')}</small></span></button>`);
    $('#pane-keys').insertAdjacentHTML('beforebegin', `<section class="sm-pane" id="pane-auto" role="tabpanel" aria-labelledby="tab-auto" tabindex="0" hidden>
      <h3 class="sm-h">${L('Automação', 'Automation')}</h3>
      <p class="sm-p">${L('Tarefas que o Launcher faz sozinho enquanto está aberto (também na bandeja). Não correm enquanto estás a jogar.', 'Jobs the Launcher does by itself while it is open (also in the tray). They do not run while you are playing.')}</p>
      <div class="sm-card" id="auto-tasks"></div>
      <h3 class="sm-h">${L('Jogos', 'Games')}</h3>
      <div class="sm-card">
        <div class="sm-row"><span class="sm-txt"><b>${L('Plano de energia para jogos', 'Power plan for games')}</b><small>${L('Muda ao abrir um jogo e volta ao anterior quando fecha. Cada jogo pode ter o seu.', 'Switches when a game opens and goes back when it closes. Each game can have its own.')}</small></span><select id="s-power" class="sm-sel"></select></div>
        <label class="sm-row"><span class="sm-txt"><b>${L('Monitor em jogo', 'In-game monitor')}</b><small>${L('Mede CPU, RAM e GPU NVIDIA durante o jogo e guarda um resumo por sessão (nas Estatísticas).', 'Measures CPU, RAM and NVIDIA GPU while you play and keeps a per-session summary (in Statistics).')}</small></span><input type="checkbox" class="sw-in" role="switch" id="s-mon" /><span class="tog" aria-hidden="true"></span></label>
        <div class="sm-row"><span class="sm-txt"><b>${L('Cópia de segurança dos saves', 'Back up saves')}</b><small id="auto-bk-info"></small></span><button type="button" class="btn ghost small" id="auto-bk">${L('Guardar todas agora', 'Back up all now')}</button></div>
      </div>
      <h3 class="sm-h">${L('Quadro de FPS em jogo', 'In-game FPS overlay')}</h3>
      <div class="sm-card" id="ov-auto-card"></div>
      <h3 class="sm-h">Discord</h3>
      <div class="sm-card">
        <label class="sm-row"><span class="sm-txt"><b>${L('Mostrar o que estou a jogar no Discord', 'Show what I am playing on Discord')}</b><small>${L('Aparece no teu perfil como atividade, com o tempo de jogo. Precisa do Discord aberto.', 'Shows on your profile as an activity, with play time. Needs Discord open.')}</small></span><input type="checkbox" class="sw-in" role="switch" id="s-dcon" /><span class="tog" aria-hidden="true"></span></label>
        <div class="sm-row"><span class="sm-txt"><b>${L('ID da aplicação', 'Application ID')}</b><small>${L('Cria uma aplicação gratuita em discord.com/developers (o nome que lhe deres é o que aparece: "A jogar …"). Copia o "Application ID".', 'Create a free application at discord.com/developers (its name is what shows: "Playing …"). Copy the "Application ID".')}</small></span><input class="sm-in" id="s-dcid" inputmode="numeric" autocomplete="off" spellcheck="false" maxlength="25" placeholder="123456789012345678" aria-label="${L('ID da aplicação do Discord', 'Discord application ID')}" /></div>
        <label class="sm-row"><span class="sm-txt"><b>${L('Mostrar também apps que não são jogos', 'Also show apps that are not games')}</b><small>${L('Por defeito só os jogos aparecem. Cada app pode ser escondida nas opções avançadas.', 'By default only games show. Each app can be hidden in its advanced options.')}</small></span><input type="checkbox" class="sw-in" role="switch" id="s-dcall" /><span class="tog" aria-hidden="true"></span></label>
        <div class="sm-row"><span class="sm-txt"><b>${L('Testar a ligação', 'Test the connection')}</b><small id="s-dcinfo" role="status"></small></span><button type="button" class="btn ghost small" id="s-dctest">${L('Testar', 'Test')}</button><button type="button" class="btn ghost small" id="s-dcweb">${L('Criar aplicação', 'Create application')}</button></div>
      </div>
      <h3 class="sm-h">${L('Aplicação', 'App')}</h3>
      <div class="sm-card">
        <label class="sm-row"><span class="sm-txt"><b>${L('Abrir com o Windows', 'Start with Windows')}</b><small>${L('Arranca minimizado na bandeja.', 'Starts minimised in the tray.')}</small></span><input type="checkbox" class="sw-in" role="switch" id="s-auto" /><span class="tog" aria-hidden="true"></span></label>
        <label class="sm-row"><span class="sm-txt"><b>${L('Animação de entrada', 'Intro animation')}</b><small>${L('Ecrã com o logótipo ao abrir.', 'Logo screen when opening.')}</small></span><input type="checkbox" class="sw-in" role="switch" id="s-intro" /><span class="tog" aria-hidden="true"></span></label>
      </div>
      <h3 class="sm-h">${L('Cópias da biblioteca', 'Library backups')}</h3>
      <div class="sm-card">
        <div class="sm-row"><span class="sm-txt"><b>${L('Cópia automática', 'Automatic backup')}</b><small>${L('Guarda-se sozinha uma vez por dia e antes de remover duplicados ou restaurar. Ficam as 12 mais recentes.', 'Saved once a day and before removing duplicates or restoring. The 12 latest are kept.')}</small></span><button type="button" class="btn ghost small" id="auto-snapnow">${L('Guardar agora', 'Back up now')}</button></div>
        <ul class="snap-list" id="auto-snaps" aria-label="${L('Cópias da biblioteca', 'Library backups')}"></ul>
      </div>
      <h3 class="sm-h">${L('Problemas recentes', 'Recent problems')}</h3>
      <div class="sm-card">
        <ul class="snap-list" id="auto-errs" aria-label="${L('Problemas recentes', 'Recent problems')}"></ul>
        <div class="sm-row"><span class="sm-txt"><small>${L('Erros que apareceram como aviso (programas que não abriram, tarefas que falharam…).', 'Errors that showed as a notice (programs that failed to open, failed tasks…).')}</small></span><button type="button" class="btn ghost small" id="auto-errclear">${L('Limpar', 'Clear')}</button></div>
      </div>
      <h3 class="sm-h">${L('Biblioteca', 'Library')}</h3>
      <div class="sm-card">
        <div class="sm-row"><span class="sm-txt"><b>${L('Procurar duplicados', 'Find duplicates')}</b><small>${L('Mesmo programa ou nome repetido na biblioteca.', 'Same program or repeated name in the library.')}</small></span><button type="button" class="btn ghost small" id="auto-dup">${L('Procurar', 'Find')}</button></div>
        <div class="sm-row"><span class="sm-txt"><b>${L('Filtro avançado e coleções inteligentes', 'Advanced filter and smart collections')}</b><small>${L('Ex.: jogos que não abres há 30 dias. Guarda o filtro como coleção que se atualiza sozinha.', "E.g. games you haven't opened in 30 days. Save the filter as a collection that updates itself.")}</small></span><button type="button" class="btn ghost small" id="auto-flt">${L('Criar', 'Create')}</button></div>
      </div>
    </section>`);
    const pane = $('#pane-auto');
    pane.addEventListener('change', (e) => {
      const t = e.target;
      if (t.dataset.task) {
        const c = taskCfg(t.dataset.task);
        if (t.dataset.f === 'on') { c.on = t.checked; if (t.checked) c.last = Date.now(); } else c[t.dataset.f] = t.value;
        persist(); paintAutoTasks();
      } else if (t.id === 's-power') { S().powerGame = t.value; persist(); }
      else if (t.id === 's-mon') { S().monitor = t.checked; persist(); }
      else if (t.id === 's-dcon') { S().discordOn = t.checked; persist(); rpcShown = '\u0000'; updatePresence(); }
      else if (t.id === 's-dcall') { S().discordAll = t.checked; persist(); updatePresence(); }
      else if (t.id === 's-auto') { api.autostartSet(t.checked).catch((er) => { toast(String(er), { err: true }); t.checked = !t.checked; }); }
      else if (t.id === 's-intro') { S().intro = t.checked; persist(); }
    });
    pane.addEventListener('input', (e) => { if (e.target.id === 's-dcid') { S().discordId = e.target.value.replace(/\D/g, '').slice(0, 25); persist(); } });
    pane.addEventListener('click', async (e) => {
      const sn = e.target.closest('[data-snap]');
      if (sn) { restoreSnap(sn.dataset.snap); return; }
      const id = e.target.closest('button')?.id;
      if (id === 's-dctest') {
        const info = $('#s-dcinfo'); info.textContent = L('A ligar…', 'Connecting…');
        try { const n = await api.discordTest(String(S().discordId || '').trim()); info.textContent = L(`Ligado ao Discord${n ? ` como ${n}` : ''}.`, `Connected to Discord${n ? ` as ${n}` : ''}.`); } catch (er) { info.textContent = String(er); logErr(`Discord: ${er}`); paintErrLog(); }
      } else if (id === 's-dcweb') api.launch('https://discord.com/developers/applications').catch(() => {});
      else if (id === 'auto-snapnow') { await snapshot(); paintSnaps(); toast(L('Cópia da biblioteca guardada.', 'Library backup saved.')); }
      else if (id === 'auto-errclear') { S().errLog = []; persist(); paintErrLog(); }
      if (id === 'auto-dup') { dlgSet.close(); openDupes(); }
      else if (id === 'auto-flt') { dlgSet.close(); openFilter(); }
      else if (id === 'auto-bk') {
        const b = e.target.closest('button'); b.disabled = true;
        const r = await TASKS.backup.run(); b.disabled = false;
        toast(L(`Cópia de segurança concluída: ${r}`, `Backup finished: ${r}`));
      }
    });
  }
  function paintAutoTasks() {
    const host = $('#auto-tasks');
    if (!host) return;
    host.innerHTML = Object.entries(TASKS).map(([k, def]) => {
      const t = taskCfg(k);
      return `<div class="sm-row task-row"><label class="task-sw"><input type="checkbox" class="sw-in" role="switch" data-task="${k}" data-f="on" ${t.on ? 'checked' : ''} aria-label="${esc(L(def.pt, def.en))}" /><span class="tog" aria-hidden="true"></span></label>
        <span class="sm-txt"><b>${esc(L(def.pt, def.en))}</b><small>${t.last ? `${L('Última vez', 'Last run')}: ${new Date(t.last).toLocaleString(I18N.locale, { dateStyle: 'short', timeStyle: 'short' })}${t.res ? ` · ${esc(t.res)}` : ''}` : L('Ainda não correu', 'Has not run yet')}</small></span>
        <select class="sm-sel" data-task="${k}" data-f="every" aria-label="${L('Frequência', 'Frequency')}"><option value="daily"${t.every === 'daily' ? ' selected' : ''}>${L('Todos os dias', 'Daily')}</option><option value="weekly"${t.every === 'weekly' ? ' selected' : ''}>${L('Todas as semanas', 'Weekly')}</option></select>
        <input type="time" class="sm-time" data-task="${k}" data-f="at" value="${esc(t.at)}" aria-label="${L('Hora', 'Time')}" /></div>`;
    }).join('');
  }
  async function paintAuto() {
    paintAutoTasks();
    const sel = $('#s-power');
    const list = await plans(true);
    sel.innerHTML = `<option value="">${L('Não alterar', "Don't change")}</option>` + list.map((p) => `<option value="${esc(p.guid)}">${esc(p.name)}</option>`).join('');
    sel.value = S().powerGame || '';
    $('#s-mon').checked = S().monitor !== false;
    paintOverlayUi();
    $('#s-dcon').checked = S().discordOn === true;
    $('#s-dcid').value = S().discordId || '';
    $('#s-dcall').checked = S().discordAll === true;
    $('#s-intro').checked = S().intro !== false;
    api.autostartGet().then((v) => { $('#s-auto').checked = !!v; }).catch(() => {});
    paintSnaps(); paintErrLog();
    const n = store.apps.filter((a) => a.x.savePath).length;
    $('#auto-bk-info').textContent = n ? L(`${n} jogos com pasta de saves definida (edita o jogo para definir).`, `${n} games with a saves folder set (edit a game to set one).`) : L('Define a pasta de saves ao editar um jogo (Opções avançadas).', 'Set the saves folder when editing a game (Advanced options).');
  }

  /* =====================================================================
     Arranque
     ===================================================================== */
  function injectToolbar() {
    // Botão de filtro avançado
    const tagSel = $('#f-tag')?.closest('.select');
    if (tagSel && !$('#btn-adv')) {
      tagSel.insertAdjacentHTML('afterend', `<button type="button" class="btn ghost small" id="btn-adv">${L('Filtro avançado', 'Advanced filter')}</button>`);
      $('#btn-adv').addEventListener('click', () => openFilter());
    }
    // Editar regra de coleção inteligente
    const ca = $('#col-actions');
    if (ca && !$('#col-rule')) {
      ca.insertAdjacentHTML('afterbegin', `<button type="button" class="btn ghost small" id="col-rule" hidden>${L('Editar regra', 'Edit rule')}</button>`);
      $('#col-rule').addEventListener('click', () => { const c = curCol(); if (c?.q) openFilter(c); });
    }
  }
  function afterRender() {
    const c = curCol();
    const b = $('#col-rule');
    if (b) b.hidden = !c?.q;
  }
  function domInit() {
    injectToolbar();
    injectSettings();
    injectEdit();
    formEdit.addEventListener('submit', onEditSubmit);
  }
  let started = false;
  function init() {
    if (started) return;
    started = true;
    syncKeys();
    syncOverlay(false);
    afterRender();
    // Se o Launcher fechou com um plano de energia alterado, repõe-no.
    if (S().powerRestore) { const g = S().powerRestore; S().powerRestore = ''; persist(); setPower(g); }
    if (Date.now() - (S().lastSnap || 0) > 20 * 3600e3) setTimeout(snapshot, 8000);
    setInterval(sampleTick, 3000);
    setInterval(tickTasks, 60000);
    setTimeout(tickTasks, 25000);
  }

  // Ligações às funções do app.js (declaradas como funções globais, por isso reatribuíveis).
  const _openEdit = openEdit;
  openEdit = (a = null) => { _openEdit(a); fillAdv(a); };
  const _toast = toast;
  toast = (text, o) => { if (o && o.err) logErr(text); return _toast(text, o); };
  const _render = render;
  render = () => { _render(); afterRender(); };
  const _renderPerf = renderPerf;
  renderPerf = () => { _renderPerf(); paintOverlayCard(); };
  const _setTab = setTab;
  setTab = (id) => { _setTab(id); if (id === 'auto') paintAuto(); };
  const _renderStats = renderStats;
  renderStats = () => { _renderStats(); paintMon(); };

  domInit();
  window.Extras = { askName, launch, onUsage, match, palette, statusName, init, openFilter };
})();
