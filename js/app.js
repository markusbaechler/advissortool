/* Radar: zeigt recherchierte Themen-Dossiers (content/*.json) und merkt sich die eigenen Entscheide. */
(function () {
  'use strict';
  const LS = 'radar.state';
  const BUCKETS = [['core', 'Basisplan (ETF)'], ['sat', 'Eigene Ideen'], ['cash', 'Liquidität'], ['gold', 'Gold']];
  const $ = (s) => document.querySelector(s);
  const view = $('#view'), dlg = $('#dlg');
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const chf = (v) => 'CHF ' + new Intl.NumberFormat('de-CH').format(Math.round(v));
  const date = (d) => new Date(d).toLocaleDateString('de-CH', { day: 'numeric', month: 'long', year: 'numeric' });
  const KIND = { fakt: '<span class="pill fakt">Fakt</span>', einschaetzung: '<span class="pill mein">Einschätzung</span>' };

  const defaults = () => ({ version: 1, updatedAt: null, picks: {}, plan: 500000, amounts: { core: 0, sat: 0, cash: 0, gold: 0 }, targets: { core: 50, sat: 20, cash: 25, gold: 5 }, limits: { kern: 3, wette: 1 } });
  function migrate(raw) { const d = defaults(); if (!raw || typeof raw !== 'object') return d; return { ...d, ...raw, picks: { ...(raw.picks || {}) }, amounts: { ...d.amounts, ...(raw.amounts || {}) }, targets: { ...d.targets, ...(raw.targets || {}) }, limits: { ...d.limits, ...(raw.limits || {}) } }; }
  let state; try { state = migrate(JSON.parse(localStorage.getItem(LS))); } catch { state = defaults(); }
  function save() { state.updatedAt = new Date().toISOString(); try { localStorage.setItem(LS, JSON.stringify(state)); } catch { /* ohne Speicher weiterarbeiten */ } }

  let index = { themes: [] };
  const dossiers = {};
  const total = () => BUCKETS.reduce((a, [k]) => a + (+state.amounts[k] || 0), 0);
  const basis = () => total() || +state.plan || 0;   // Grundlage für die Grenzen: echtes Vermögen, sonst Planvermögen
  const limitPct = (idea) => (idea.cat === 'fundament' ? 0 : idea.cat === 'kern' ? state.limits.kern : state.limits.wette);
  const catPill = (idea) => (idea.cat === 'fundament' ? '<span class="pill">Teil des Fundaments</span>' : idea.cat === 'kern' ? `<span class="pill kern">Kernposition, max. ${state.limits.kern} %</span>` : `<span class="pill wette">Wette, max. ${state.limits.wette} %</span>`);
  const key = (t, i) => t + '/' + i;
  const pick = (t, i) => (state.picks[key(t, i)] || {}).status;
  const mark = (t, i) => ({ wette: '<span class="mk" style="color:var(--ok)">Meine Wette</span>', watch: '<span class="mk" style="color:var(--warn)">Beobachte ich</span>', nein: '<span class="mk" style="color:var(--mute)">Passt nicht</span>' }[pick(t, i)] || '');
  const src = (d, k) => (d.sources[k] ? `<a href="${esc(d.sources[k][1])}" target="_blank" rel="noopener">${esc(d.sources[k][0])}</a>` : '');
  const srcs = (d, list) => (list || []).map((k) => src(d, k)).filter(Boolean).join(', ');

  async function getJSON(path) { const r = await fetch(path, { cache: 'no-cache' }); if (!r.ok) throw new Error(path + ' ' + r.status); return r.json(); }
  async function loadAll() {
    index = await getJSON('content/index.json');
    await Promise.all(index.themes.filter((t) => t.id).map(async (t) => { dossiers[t.id] = await getJSON(`content/${t.id}.json`); }));
  }

  /* ---------- Entdecken ---------- */
  function radar() {
    const ready = index.themes.filter((t) => t.id && dossiers[t.id]);
    const lead = ready[0] && dossiers[ready[0].id];
    // Meldungen reihum aus allen Dossiers, damit kein Thema die Liste allein füllt
    const lists = ready.map((t) => (dossiers[t.id].news || []).map((n) => ({ ...n, d: dossiers[t.id] })));
    const news = []; for (let i = 0; news.length < 3 && lists.some((l) => l[i]); i++) lists.forEach((l) => { if (l[i] && news.length < 3) news.push(l[i]); });
    return `${lead ? `<div class="hero"><div class="kicker">Deine Entdeckung</div><h1>${lead.hero.lines.map(esc).join('<br>')}</h1><p>${esc(lead.hero.text)}</p><button class="btn pri" data-go="thema-${esc(lead.id)}">Thema entdecken</button></div>` : ''}
    ${news.length ? `<section class="block"><h2>3 Dinge, die du wissen solltest</h2><div class="three">${news.map((n, i) => `<div class="card"><div class="num">${i + 1}</div><div><b>${esc(n.title)}</b> ${KIND[n.kind] || ''}<div class="sub">${esc(n.text)} ${n.source ? src(n.d, n.source) : ''} <span class="pill">${esc(n.d.title)}</span></div></div></div>`).join('')}</div><p class="asof">Stand ${date(lead.asOf)}</p></section>` : ''}
    <section class="block"><h2>Deine Themen</h2><p class="lead">Jedes Thema ist eine Reise: das Problem, die Lösungen, die Firmen dahinter, deine Wette.</p><div class="grid">${index.themes.map((t) => { const d = t.id && dossiers[t.id]; return `<div class="card tcard${d ? '' : ' locked'}"${d ? ` data-go="thema-${esc(t.id)}"` : ''}><h3>${esc(t.title)}</h3><div class="sub">${esc(t.teaser)}</div><div class="st">${d ? `<span class="pill new">Bereit</span> ${Object.keys(d.ideas).length} Ideen` : 'Noch nicht recherchiert'}</div></div>`; }).join('')}</div></section>
    <section class="block"><div class="card"><h2>Ich gegen den Markt</h2><p class="sub" style="margin:0">Folgt in einem späteren Schritt: Jede Wette wird gegen den passenden Vergleichsindex gemessen, mit Trefferquote und ohne Schönfärben.</p></div></section>`;
  }

  /* ---------- Thema ---------- */
  function thema(id) {
    const d = dossiers[id];
    if (!d) return '<p>Dieses Thema ist noch nicht recherchiert.</p><button class="btn" data-go="radar">Zurück</button>';
    const chip = (i) => `<button class="chip" data-idea="${esc(key(id, i))}">${mark(id, i)}<b>${esc(d.ideas[i].name)}</b><small>${esc(d.ideas[i].tick)}</small></button>`;
    return `<div class="kicker">Thema</div><h1>${esc(d.title)}</h1><p class="asof">Recherchiert mit KI, Stand ${date(d.asOf)}. Quellen sind verlinkt. Keine Anlageempfehlung.</p>
    <div class="chap"><a href="#k1" data-jump="k1">1 Das Problem</a><a href="#k2" data-jump="k2">2 Warum jetzt</a><a href="#k3" data-jump="k3">3 Wer löst es</a><a href="#k4" data-jump="k4">4 Hype-Check</a><a href="#k5" data-jump="k5">5 Deine Wette</a></div>
    <section class="block" id="k1"><h2>1. Das Problem</h2><div class="stats">${d.problem.stats.map(([v, l]) => `<div class="card stat"><b>${esc(v)}</b><span>${esc(l)}</span></div>`).join('')}</div><p class="sub">${KIND.fakt} ${srcs(d, d.problem.sources)}</p><p>${KIND.einschaetzung} ${esc(d.problem.view)}</p></section>
    <section class="block" id="k2"><h2>2. Warum jetzt</h2><div class="tl">${d.timeline.items.map(([w, t]) => `<div><time>${esc(w)}</time>${esc(t)}</div>`).join('')}</div><p class="sub">${KIND.fakt} ${srcs(d, d.timeline.sources)}</p></section>
    <section class="block" id="k3"><h2>3. Wer löst es, und wer verdient daran?</h2><p class="lead">Tippe auf eine Firma für den Steckbrief mit Dafür und Dagegen.</p><div class="lanes">${d.lanes.map((l) => `<div class="lane"><h3>${esc(l.name)}</h3><p>${esc(l.desc)}</p>${l.ideas.map(chip).join('')}${(l.others || []).map(([n, t]) => `<div class="chip off"><b>${esc(n)}</b><small>${esc(t)}</small></div>`).join('')}</div>`).join('')}</div></section>
    <section class="block" id="k4"><h2>4. Hype-Check</h2><div class="card"><p style="margin-top:0">${KIND.einschaetzung} <b>${esc(d.hype.lead)}</b></p>${d.hype.parts.map(([n, lvl, t]) => `<h3>${esc(n)}</h3><div class="meter"><i style="left:${+lvl}%"></i></div><div class="meterlab"><span>unbeachtet</span><span>heiss gelaufen</span></div><p class="sub">${esc(t)}</p>`).join('')}<p class="sub" style="margin-bottom:0">${esc(d.hype.note)}</p></div></section>
    <section class="block" id="k5"><h2>5. Deine Wette</h2><div class="card"><p style="margin-top:0">Wege, auf das Thema zu setzen:</p><table>${d.ways.items.map(([n, t, w]) => `<tr><td><b>${esc(n)}</b><div class="sub">${esc(t)}</div></td><td>${esc(w)}</td></tr>`).join('')}</table><p class="sub">${esc(d.ways.note)}</p><button class="btn pri" data-go="wetten">Zu meinen Wetten</button> <button class="btn" data-go="radar">Zurück zum Radar</button></div>
    <h3 style="margin-top:22px">Quellen</h3><ul class="src">${Object.keys(d.sources).map((k) => `<li>${src(d, k)}</li>`).join('')}</ul></section>`;
  }

  function ideaDialog(k) {
    const [t, i] = k.split('/'); const d = dossiers[t]; const idea = d && d.ideas[i]; if (!idea) return;
    const p = pick(t, i), pct = limitPct(idea);
    dlg.innerHTML = `<div class="dl"><div class="sub">${esc(idea.tick)}</div><h2>${esc(idea.name)}</h2><p>${esc(idea.one)}</p>${catPill(idea)}
      <div class="vs"><div class="pro"><h3>Dafür</h3>${esc(idea.pro)}</div><div class="con"><h3>Dagegen</h3>${esc(idea.con)}</div></div>
      <h3>Fakten</h3><table>${idea.facts.map(([f, v, s]) => `<tr><td>${esc(f)}<div class="sub">${src(d, s)}</div></td><td><b>${esc(v)}</b></td></tr>`).join('')}</table>
      <h3 style="margin-top:16px">Wann liege ich falsch?</h3><p>${esc(idea.exit)} <span class="sub">(Vorschlag)</span></p>
      <h3>Was noch nicht geprüft ist</h3><p class="sub">${esc(idea.unknown)}</p>
      <p class="sub">${pct ? `Dein Rahmen: höchstens <b>${chf((basis() * pct) / 100)}</b> (${pct} % von ${chf(basis())}${total() ? '' : ', Planvermögen'}).` : `Wird über die Aufteilung im Fundament gesteuert (Ziel ${state.targets.gold} %).`} Stand ${date(d.asOf)}.</p></div>
      <div class="act">${[['wette', 'Meine Wette', ' pri'], ['watch', 'Beobachten', ''], ['nein', 'Passt nicht', '']].map(([s, l, c]) => `<button class="btn${c}${p === s ? ' sel' : ''}" data-pick="${s}" data-key="${esc(k)}">${l}</button>`).join('')}<button class="btn" data-close style="margin-left:auto">Schliessen</button></div>`;
    dlg.showModal(); dlg.scrollTop = 0;
  }

  /* ---------- Meine Wetten ---------- */
  function wetten() {
    const list = (s) => Object.keys(state.picks).filter((k) => state.picks[k].status === s).map((k) => { const [t, i] = k.split('/'); return dossiers[t] && dossiers[t].ideas[i] ? { k, t, d: dossiers[t], idea: dossiers[t].ideas[i], since: state.picks[k].date } : null; }).filter(Boolean);
    const bets = list('wette'), watch = list('watch');
    const row = (x) => `<div class="card" style="margin-bottom:12px"><div class="bet"><div><b>${esc(x.idea.name)}</b> ${catPill(x.idea)}<div class="sub">${esc(x.idea.tick)} · ${esc(x.d.title)}${x.since ? ' · seit ' + date(x.since) : ''}</div></div><button class="btn sm" data-idea="${esc(x.k)}">Steckbrief</button></div><p style="margin:10px 0 4px"><span class="sub">Nächster Prüfstein:</span> ${esc(x.idea.next)}</p><p style="margin:0"><span class="sub">Ich liege falsch, wenn:</span> ${esc(x.idea.exit)}</p></div>`;
    const used = bets.reduce((a, x) => a + limitPct(x.idea), 0), room = state.targets.sat;
    return `<div class="kicker">Meine Wetten</div><h1>Woran ich glaube</h1><p class="lead">Jede Wette hat einen Prüfstein und ein Kriterium, wann du falsch liegst. Gekauft und verkauft wird von dir selbst bei Saxo.</p>
    ${bets.length ? bets.map(row).join('') + `<div class="card"><h3>Dein Rahmen</h3><p class="sub">Wenn du jede Wette bis zur Grenze füllst, bindest du ${used} % deines Vermögens (${chf((basis() * used) / 100)}). Vorgesehen sind ${room} % für eigene Ideen.</p><div class="bar"><i style="width:${Math.min(100, (used / room) * 100)}%"></i></div></div>` : '<div class="card"><p style="margin:0">Noch keine Wette. Lies ein Thema und entscheide bei jeder Firma: Wette, beobachten oder passt nicht.</p><p style="margin-bottom:0"><button class="btn pri" data-go="radar">Themen ansehen</button></p></div>'}
    <section class="block"><h2>Beobachtungsliste</h2>${watch.length ? watch.map(row).join('') : '<p class="sub">Leer.</p>'}</section>`;
  }

  /* ---------- Fundament ---------- */
  function fundament() {
    const tot = total();
    const rows = BUCKETS.map(([k, n]) => { const ist = tot ? ((+state.amounts[k] || 0) / tot) * 100 : 0; return { k, n, ist, ziel: +state.targets[k], gap: +state.targets[k] - ist }; });
    const low = rows.filter((r) => r.k !== 'cash').sort((a, b) => b.gap - a.gap)[0];
    const far = rows.filter((r) => Math.abs(r.gap) > 5);
    const verdict = !tot ? '<b>Dein Depot ist noch leer.</b> <span class="sub">Trag die Beträge ein, sobald du startest. Bis dahin rechnet die App die Grenzen für deine Wetten mit dem Planvermögen.</span>'
      : far.length ? `<b>${far.map((r) => esc(r.n)).join(', ')}: mehr als 5 Prozentpunkte vom Ziel entfernt.</b> <span class="sub">Nächste Einzahlung am besten in «${esc(low.n)}».</span>`
      : `<b>Alles im Rahmen.</b> <span class="sub">${low.gap > 0.5 ? `Nächste Einzahlung am besten in «${esc(low.n)}».` : ''}</span>`;
    return `<div class="kicker">Fundament</div><h1>Der ruhige Teil</h1><p class="lead">Deine ETF-Strategie legst du selbst fest. Die App rechnet nur nach und sagt dir, wohin die nächste Einzahlung am besten fliesst.</p>
    <div class="card"><h3>Aufteilung${tot ? ` · ${chf(tot)}` : ''}</h3>${rows.map((r) => `<div class="frow"><div>${esc(r.n)}</div><div class="bar"><i style="width:${Math.min(100, r.ist)}%"></i></div><div class="r">${Math.round(r.ist)} % <span class="sub">/ ${r.ziel}</span></div></div>`).join('')}<p style="margin-bottom:0">${verdict}</p></div>
    <div class="card" style="margin-top:14px"><h3>Aktuelle Beträge in CHF</h3><p class="sub">Aus deinem Saxo-Depot, gerundet genügt.</p><div class="fgrid">${BUCKETS.map(([k, n]) => `<label class="field">${esc(n)}<input type="number" min="0" step="1000" data-amt="${k}" value="${+state.amounts[k] || 0}"></label>`).join('')}</div>
    <h3>Ziele in %</h3><div class="fgrid">${BUCKETS.map(([k, n]) => `<label class="field">${esc(n)}<input type="number" min="0" max="100" step="1" data-tgt="${k}" value="${+state.targets[k]}"></label>`).join('')}</div>
    <h3>Grenzen für eigene Ideen</h3><div class="fgrid"><label class="field">Planvermögen in CHF<input type="number" min="0" step="10000" data-set="plan" value="${+state.plan}"></label><label class="field">Kernposition, max. %<input type="number" min="0" step="0.5" data-lim="kern" value="${+state.limits.kern}"></label><label class="field">Wette, max. %<input type="number" min="0" step="0.5" data-lim="wette" value="${+state.limits.wette}"></label></div>
    <p id="ferr" class="sub" style="color:var(--bad)"></p><button class="btn pri" data-save>Speichern</button></div>
    <div class="card" style="margin-top:14px"><h3>Sicherung</h3><p class="sub">Deine Wetten und Beträge liegen nur in diesem Browser. Mit der Sicherungsdatei überträgst du sie auf ein anderes Gerät.</p><button class="btn sm" data-export>Sicherung herunterladen</button> <label class="btn sm" style="display:inline-block">Sicherung laden<input id="imp" type="file" accept=".json,application/json" hidden></label></div>`;
  }

  /* ---------- Steuerung ---------- */
  function route() { const h = location.hash.slice(1); return h.startsWith('thema-') || h === 'wetten' || h === 'fundament' ? h : 'radar'; }
  function render() {
    const r = route();
    document.querySelectorAll('#nav button').forEach((b) => b.classList.toggle('on', b.dataset.go === (r.startsWith('thema-') ? 'radar' : r)));
    const n = Object.values(state.picks).filter((p) => p.status === 'wette').length;
    $('#cnt').hidden = !n; $('#cnt').textContent = n;
    view.innerHTML = r.startsWith('thema-') ? thema(r.slice(6)) : { radar, wetten, fundament }[r]();
    const imp = $('#imp');
    if (imp) imp.onchange = async () => { try { const raw = JSON.parse(await imp.files[0].text()); if (!raw || typeof raw.picks !== 'object') throw new Error(); state = migrate(raw); save(); render(); } catch { $('#ferr').textContent = 'Die Datei ist keine gültige Sicherung.'; } };
  }
  function go(v) { if (route() === v) { render(); } else location.hash = v === 'radar' ? '' : v; window.scrollTo(0, 0); }
  window.addEventListener('hashchange', render);

  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-go],[data-jump],[data-idea],[data-pick],[data-close],[data-save],[data-export]');
    if (!t) return;
    const ds = t.dataset;
    if (ds.jump) { e.preventDefault(); document.getElementById(ds.jump).scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    else if (ds.go) go(ds.go);
    else if (ds.idea) ideaDialog(ds.idea);
    else if (ds.pick) {
      if ((state.picks[ds.key] || {}).status === ds.pick) delete state.picks[ds.key]; else state.picks[ds.key] = { status: ds.pick, date: new Date().toISOString().slice(0, 10) };
      save(); dlg.close(); const y = window.scrollY; render(); window.scrollTo(0, y);
    } else if ('close' in ds) dlg.close();
    else if ('save' in ds) {
      const tg = {}; view.querySelectorAll('[data-tgt]').forEach((i) => { tg[i.dataset.tgt] = +i.value || 0; });
      const sum = Object.values(tg).reduce((a, b) => a + b, 0);
      if (Math.abs(sum - 100) > 0.01) { $('#ferr').textContent = `Die Ziele ergeben ${sum} % statt 100 %.`; return; }
      state.targets = tg;
      view.querySelectorAll('[data-amt]').forEach((i) => { state.amounts[i.dataset.amt] = Math.max(0, +i.value || 0); });
      view.querySelectorAll('[data-lim]').forEach((i) => { state.limits[i.dataset.lim] = Math.max(0, +i.value || 0); });
      state.plan = Math.max(0, +view.querySelector('[data-set=plan]').value || 0);
      save(); render();
    } else if ('export' in ds) {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }));
      a.download = `radar-sicherung-${new Date().toISOString().slice(0, 10)}.json`; a.click(); URL.revokeObjectURL(a.href);
    }
  });

  view.innerHTML = '<p class="sub">Lädt …</p>';
  loadAll().then(render).catch(() => { view.innerHTML = '<div class="card"><b>Die Inhalte konnten nicht geladen werden.</b><p class="sub">Bitte Seite neu laden.</p></div>'; });
})();
