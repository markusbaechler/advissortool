/* Radar: zeigt recherchierte Themen-Dossiers und das Fundament (content/*.json) und merkt sich die eigenen Entscheide. */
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

  const defaults = () => ({ version: 1, updatedAt: null, picks: {}, plan: 500000, amounts: { core: 0, sat: 0, cash: 0, gold: 0 }, targets: { core: 50, sat: 20, cash: 25, gold: 5 }, limits: { kern: 3, wette: 1 }, split: { ch: 20 }, bench: 0, undo: 0, tax: {}, profile: { horizon: 10, tol: 30, liqMin: 20, liqMax: 30, ideas: 20, ch: 20, gold: 5, em: 'em', dist: 'acc', start: 500000, years: 20 }, rk: { shock: -30, dep: 0 }, depth: 2 });
  function migrate(raw) { const d = defaults(); if (!raw || typeof raw !== 'object') return d; return { ...d, ...raw, picks: { ...(raw.picks || {}) }, amounts: { ...d.amounts, ...(raw.amounts || {}) }, targets: { ...d.targets, ...(raw.targets || {}) }, limits: { ...d.limits, ...(raw.limits || {}) }, split: { ...d.split, ...(raw.split || {}) }, tax: { ...(raw.tax || {}) }, profile: { ...d.profile, ...(raw.profile || {}) } }; }
  let state; try { state = migrate(JSON.parse(localStorage.getItem(LS))); } catch { state = defaults(); }
  function save() { state.updatedAt = new Date().toISOString(); try { localStorage.setItem(LS, JSON.stringify(state)); } catch { /* ohne Speicher weiterarbeiten */ } }

  let index = { themes: [] }, fund = null, sortBy = 'total'; let hist = null;
  const dossiers = {};
  const nf = (v, n = 0) => new Intl.NumberFormat('de-CH', { minimumFractionDigits: n, maximumFractionDigits: n }).format(v);
  const pc = (v, sign) => (v == null ? '<span class="sub">k. A.</span>' : (sign && v > 0 ? '+' : '') + nf(v, Math.abs(v) < 100 ? 1 : 0) + ' %');
  const clip = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
  const RISK = { tief: 1, mittel: 2, hoch: 3, 'sehr hoch': 4 };
  const buyShare = (x) => ((x.sb + x.buy) / (x.sb + x.buy + x.hold + x.sell)) * 100;
  const total = () => BUCKETS.reduce((a, [k]) => a + (+state.amounts[k] || 0), 0);
  const basis = () => total() || +state.plan || 0;   // Grundlage für die Grenzen: echtes Vermögen, sonst Planvermögen
  const limitPct = (idea) => (idea.cat === 'fundament' ? 0 : idea.cat === 'kern' ? state.limits.kern : state.limits.wette);
  const catPill = (idea) => (idea.cat === 'fundament' ? '<span class="pill">Teil des Fundaments</span>' : idea.cat === 'kern' ? `<span class="pill kern">Kernposition, max. ${state.limits.kern} %</span>` : `<span class="pill wette">Wette, max. ${state.limits.wette} %</span>`);
  const key = (t, i) => t + '/' + i;
  const pick = (t, i) => (state.picks[key(t, i)] || {}).status;
  const mark = (t, i) => ({ vor: '<span class="mk" style="color:var(--acc)">Vorgemerkt</span>', wette: '<span class="mk" style="color:var(--ok)">Meine Wette</span>', watch: '<span class="mk" style="color:var(--warn)">Beobachte ich</span>', nein: '<span class="mk" style="color:var(--mute)">Passt nicht</span>' }[pick(t, i)] || '');
  const src = (d, k) => (d.sources[k] ? `<a href="${esc(d.sources[k][1])}" target="_blank" rel="noopener">${esc(d.sources[k][0])}</a>` : '');
  const srcs = (d, list) => (list || []).map((k) => src(d, k)).filter(Boolean).join(', ');

  async function getJSON(path) { const r = await fetch(path, { cache: 'no-cache' }); if (!r.ok) throw new Error(path + ' ' + r.status); return r.json(); }
  async function loadAll() {
    index = await getJSON('content/index.json');
    await Promise.all([...index.themes.filter((t) => t.id).map(async (t) => { dossiers[t.id] = await getJSON(`content/${t.id}.json`); }), getJSON('content/fundament.json').then((f) => { fund = f; }), getJSON('content/historie.json').then((h) => { hist = h; })]);
    // Titel, die nur in der Rangliste stehen, erhalten einen Kurz-Steckbrief
    Object.values(dossiers).forEach((d) => { d.rk = {}; ((d.ranking || {}).stocks || []).forEach((x) => { d.rk[x.id] = x; if (!d.ideas[x.id]) d.ideas[x.id] = { name: x.name, tick: x.tick, cat: RISK[x.risk] <= 2 ? 'kern' : 'wette', one: x.role, lite: true }; }); });
    await liveApply();
  }

  /* ---------- Spielstand: belohnt wird Disziplin, nicht Aktivität ---------- */
  const LEVELS = [[0, 'Startklar'], [40, 'Auf Entdeckung'], [100, 'Mit Strategie'], [180, 'Mit Disziplin'], [280, 'Meisterhafte Geduld']];
  function game() {
    const ps = Object.values(state.picks), seen = Object.keys(state.seen || {}).filter((k) => dossiers[k]).length, nThemes = Object.keys(dossiers).length;
    const pre = ps.filter((p) => p.pre).length, waited = ps.filter((p) => p.status === 'wette' && p.pre).length, tracked = ps.filter((p) => p.now > 0).length, no = (state.undo || 0) + ps.filter((p) => p.status === 'nein').length;
    const pts = seen * 5 + pre * 20 + waited * 15 + Math.min(no, 6) * 10 + tracked * 5 + (state.sim ? 10 : 0) + (state.played ? 10 : 0) + (state.exported ? 10 : 0) + ((state.ritual || {}).months || []).length * 15;
    const badges = [['thema', 'Erstes Thema', 'Öffne ein Thema', seen >= 1], ['alle', 'Weitblick', `Alle ${nThemes} Themen geöffnet`, nThemes > 0 && seen >= nThemes], ['adv', 'Advocatus bestanden', 'Schreib vor einer Wette auf, woran sie scheitern könnte', pre >= 1], ['geduld', 'Geduld', 'Bestätige eine Wette erst nach 48 Stunden', waited >= 1], ['nein', 'Nein gesagt', 'Verwirf eine Idee. Nicht kaufen ist auch ein Entscheid', no >= 1], ['zeit', 'Zeitreise', 'Spiel im Simulator die Zeitreise ab', !!state.played], ['krise', 'Krisenfest', 'Stell im Simulator deine Eckwerte ein', !!state.sim], ['sicher', 'Gesichert', 'Exportiere eine Sicherung', !!state.exported], ['ritual', 'Drei in Folge', 'Mach das Monatsritual drei Monate hintereinander', ritual().streak >= 3]].map(([id, name, how, got]) => ({ id, name, how, got }));
    let lv = 0; LEVELS.forEach(([min], i) => { if (pts >= min) lv = i; });
    const next = LEVELS[lv + 1];
    return { pts, lv, name: LEVELS[lv][1], next, prog: next ? (pts - LEVELS[lv][0]) / (next[0] - LEVELS[lv][0]) : 1, badges };
  }
  function gameCard() {
    const g = game(), R = 34, C = 2 * Math.PI * R;
    return `<div class="card game"><svg viewBox="0 0 84 84" class="ring" aria-hidden="true"><circle cx="42" cy="42" r="${R}" class="bg"/><circle cx="42" cy="42" r="${R}" class="fg" stroke-dasharray="${C}" stroke-dashoffset="${C * (1 - g.prog)}" style="--c:${C}"/><text x="42" y="47" text-anchor="middle">${g.pts}</text></svg>
      <div><div class="sub">Stufe ${g.lv + 1} von ${LEVELS.length}</div><b class="lvl">${g.name}</b><div class="sub">${g.next ? `Noch ${g.next[0] - g.pts} Punkte bis «${g.next[1]}».` : 'Höchste Stufe erreicht.'} Punkte gibt es für Sorgfalt und Geduld, nicht fürs Kaufen.</div></div>
      <div class="badges">${g.badges.map((b) => `<span class="badge${b.got ? ' got' : ''}" title="${esc(b.how)}">${b.got ? '★' : '☆'} ${esc(b.name)}${b.got ? '' : `<small>${esc(b.how)}</small>`}</span>`).join('')}</div></div>`;
  }
  function toast(msg, party) {
    let t = $('#toast'); if (!t) { t = document.createElement('div'); t.id = 'toast'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = msg; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), 3800);
    if (party && !matchMedia('(prefers-reduced-motion: reduce)').matches) { const box = document.createElement('div'); box.className = 'confetti'; box.innerHTML = Array.from({ length: 28 }, (_, i) => `<i style="left:${(i * 37) % 100}%;background:${['#3554f4', '#12b886', '#ff7a45', '#8b5cf6', '#f5b700'][i % 5]};animation-delay:${(i % 7) * 60}ms"></i>`).join(''); document.body.appendChild(box); setTimeout(() => box.remove(), 2600); }
  }
  function gameCheck() {
    const g = game(), had = state.badges || [], now = g.badges.filter((b) => b.got).map((b) => b.id), fresh = now.filter((b) => !had.includes(b));
    const up = state.lv != null && g.lv > state.lv;
    if (fresh.length || state.lv !== g.lv) { state.badges = now; state.lv = g.lv; save(); }
    if (up) toast(`Neue Stufe: ${g.name}`, true); else if (fresh.length) toast(`Abzeichen: ${g.badges.find((b) => b.id === fresh[0]).name}`, true);
  }

  /* ---------- Drei Räume: Inspirieren, Investieren, Kontrollieren ---------- */
  const cut = (html, ...ids) => { const t = document.createElement('template'); t.innerHTML = html; return ids.map((id) => { const e = t.content.getElementById(id); return e ? e.outerHTML : ''; }).join('').replace(/<h2>\d+\.\s*/g, '<h2>'); };
  function nextStep() { const d = decision(); return `<div class="next"><div><span>Dein nächster Schritt</span><b>${esc(d[0])}</b><small>${esc(d[1])}</small></div>${d[2] ? `<button class="btn pri sm" data-go="${d[2]}">Los</button>` : '<span class="lamp g" style="margin:0"></span>'}</div>`; }
  const themeHeat = (d) => { const hs = ((d.ranking || {}).stocks || []).filter((x) => !x.ch && x.heat != null); if (!hs.length) return null; const a = hs.reduce((q, x) => q + x.heat, 0) / hs.length; return a < 35 ? ['abgekühlt', 'g'] : a < 65 ? ['mittendrin', 'y'] : ['heiss gelaufen', 'r']; };
  function inspire() {
    const ready = index.themes.filter((t) => t.id && dossiers[t.id]), lead = ready[0] && dossiers[ready[0].id];
    const lists = ready.map((t) => (dossiers[t.id].news || []).map((n) => ({ ...n, d: dossiers[t.id] })));
    const news = []; for (let i = 0; news.length < 3 && lists.some((l) => l[i]); i++) lists.forEach((l) => { if (l[i] && news.length < 3) news.push(l[i]); });
    const lamp = (l) => (l >= 75 ? 'r' : l >= 50 ? 'y' : 'g');
    const intro = state.intro ? '' : `<div class="card intro"><h2 style="margin-top:0">So funktioniert Radar</h2><ol><li><b>Inspirieren.</b> Lies ein Thema: das Problem, warum jetzt, wer es löst.</li><li><b>Investieren.</b> Vier Schritte: Titel auswählen, merken, Geld aufteilen, in Raten einsteigen.</li><li><b>Kontrollieren.</b> Einmal im Monat zehn Minuten. Die App sagt dir, was zu tun ist.</li></ol><p class="sub">Oben steht immer dein nächster Schritt. Wie viel du sehen willst, bestimmst du:</p><div class="more" style="border:0;margin:0;padding:0">${depthCtl()}<button class="btn pri sm" data-intro>Verstanden</button></div></div>`;
    return `${intro}${nextStep()}${lead ? `<div class="hero"><div class="kicker">Inspirieren</div><h1>${lead.hero.lines.map(esc).join('<br>')}</h1><p>${esc(lead.hero.text)}</p><button class="btn pri" data-go="thema-${esc(lead.id)}">Thema entdecken</button></div>` : ''}
    <section class="block"><h2>Die Lage in vier Zeigern</h2><div class="lage4">${fund.lage.map((l) => `<div class="card"><span class="lamp ${lamp(l.level)}"></span><b>${esc(l.name)}</b><div class="sub">${esc(l.verdict)}</div></div>`).join('')}</div><details class="fach"><summary>Die Fakten dahinter</summary>${cut(fundament(), 'f2').replace(/<h2>.*?<\/h2>/, '')}</details></section>
    <section class="block"><h2>Themen</h2><p class="lead">Jede Karte ist eine Geschichte: das Problem, warum jetzt, wer es löst.</p><div class="grid">${ready.map((t) => { const d = dossiers[t.id], h = themeHeat(d); return `<div class="card tcard" data-go="thema-${esc(t.id)}"><h3>${esc(t.title)}</h3><div class="sub">${esc(t.teaser)}</div><div class="st">${h ? `<span class="lamp ${h[1]}"></span>Kurse ${h[0]}` : ''}${(state.seen || {})[t.id] ? ' · gelesen' : ''}</div></div>`; }).join('')}</div><p class="sub">Die Ampel zeigt, wo die Kurse der zehn Titel in ihrem Jahresband stehen. Grün heisst abgekühlt, rot heiss gelaufen.</p></section>
    ${news.length ? `<section class="block"><h2>Neu</h2><div class="three">${news.map((n, i) => `<div class="card"><div class="num">${i + 1}</div><div><b>${esc(n.title)}</b> ${KIND[n.kind] || ''}<div class="sub">${esc(n.text)} ${n.source ? src(n.d, n.source) : ''} <span class="pill">${esc(n.d.title)}</span></div></div></div>`).join('')}</div></section>` : ''}
    ${gameCard()}`;
  }
  const STEPS = [['auswaehlen', 'Auswählen', 'Welche Titel kommen in Frage?'], ['merken', 'Merken', 'Was behalte ich im Auge?'], ['aufteilen', 'Aufteilen', 'Wie viel wohin?'], ['einsteigen', 'Einsteigen', 'Wann und in welchen Raten?']];
  function invest(step) {
    const g = genius(), nW = picksOf('watch').length, nV = picksOf('vor').length;
    const sum = { auswaehlen: `${Object.values(dossiers).reduce((a, d) => a + ((d.ranking || {}).stocks || []).length, 0)} Titel`, merken: `${nW + nV} gemerkt`, aufteilen: `${g.core + g.sat} % Aktien`, einsteigen: `${g.months} Monatsraten` };
    const sel = state.selTheme && dossiers[state.selTheme] ? state.selTheme : '';
    const body = {
      auswaehlen: () => `<label class="field" style="margin-bottom:14px">Thema<select data-seltheme><option value="">Alle Themen</option>${Object.values(dossiers).map((d) => `<option value="${esc(d.id)}"${sel === d.id ? ' selected' : ''}>${esc(d.title)}</option>`).join('')}</select></label>${sel ? rankBlock(sel, dossiers[sel]).replace(/<h2>\d+\.\s*/g, '<h2>') + `<p><button class="btn" data-go="thema-${esc(sel)}">Die Geschichte zum Thema</button></p>` : vergleich().replace(/<div class="kicker">.*?<\/p>/s, '<p class="lead">Alle Themen nebeneinander. Tippe auf einen Titel für den Steckbrief, dort merkst du ihn vor.</p>').replace(/<p style="margin-top:16px">.*?<\/p>$/s, '')}`,
      merken: () => wetten('merken'),
      aufteilen: () => `${cut(fundament(), 'f1', 'f3', 'f4')}<section class="block"><div class="card dec"><h2 style="margin-top:0">Was bedeutet diese Aufteilung?</h2><p class="sub">Ein Simulator für alles: Blick nach vorn, Zeitreise durch die Krisen seit 1996, Stresstest, Rückkehrzeit und Szenarien.</p><button class="btn pri" data-go="simulator">Simulator öffnen</button></div></section>`,
      einsteigen: () => `${cut(fundament(), 'f6')}${nV ? `<section class="block"><div class="card dec"><b>${nV} Titel in Bedenkzeit.</b><p class="sub">Bestätigen kannst du im Schritt Merken, sobald die 48 Stunden um sind.</p><button class="btn sm" data-go="investieren-merken">Zu den Vorgemerkten</button></div></section>` : ''}<p class="sub">Gekauft wird von dir selbst bei Saxo. Die App löst keine Aufträge aus. Ob ein Titel bei Saxo handelbar ist, ist nicht geprüft.</p>`,
    };
    const cur = STEPS.find((x) => x[0] === step) || STEPS[0];
    return `${nextStep()}<div class="kicker">Investieren</div><h1>${cur[2]}</h1><div class="steps">${STEPS.map(([k, l], i) => `<button class="${k === cur[0] ? 'on' : ''}" data-go="investieren-${k}"><i>${i + 1}</i><b>${l}</b><small>${sum[k]}</small></button>`).join('')}</div>${body[cur[0]]()}`;
  }
  function control(tab) {
    const bal = tab === 'balancing', B = BUCKETS, tot = total();
    const nEv = score().w.length, open = nEv >= 3 || (+state.depth || 2) === 3, rt = ritual();
    const look = open ? `<details class="fach"><summary>Rückblick: Wie gut entscheide ich?</summary>${cut(cockpit(), 'c1', 'c4')}</details>` : `<div class="card lock"><b>Rückblick: noch ${3 - nEv} von 3 ausgewerteten Wetten bis zur Freischaltung</b><div class="bar" style="margin:8px 0"><i style="width:${(nEv / 3) * 100}%"></i></div><div class="sub">Trefferquote, Kalibrierung und Verhaltens-Spiegel sagen erst ab drei ausgewerteten Wetten etwas aus. Ausgewertet ist eine Wette, sobald du unten ihren heutigen Kurs einträgst. In der Stufe Profi siehst du alles sofort.</div></div><details class="fach"><summary>Kurse nachführen</summary>${cut(cockpit(), 'c1')}</details>`;
    const over = `<div class="card rit${rt.done ? ' ok' : ''}"><div><b>${rt.done ? `Monatsritual für ${rt.label} erledigt` : `Monatsritual für ${rt.label} offen`}</b><div class="sub">Zehn Minuten, vier Schritte.${rt.streak ? ` Serie: ${rt.streak} ${rt.streak === 1 ? 'Monat' : 'Monate'} in Folge.` : ''}</div></div><button class="btn ${rt.done ? '' : 'pri '}sm" data-go="brief">${rt.done ? 'Ansehen' : 'Starten'}</button></div>${wetten('wache')}${cut(cockpit(), 'c2', 'c5')}${look}`;
    return `${nextStep()}<div class="kicker">Kontrollieren</div><h1>${bal ? 'Bin ich noch im Plan?' : 'Stimmt noch alles?'}</h1><div class="steps two"><button class="${bal ? '' : 'on'}" data-go="kontrollieren"><b>Überwachen</b><small>${picksOf('wette').length} Wetten</small></button><button class="${bal ? 'on' : ''}" data-go="kontrollieren-balancing"><b>Balancing</b><small>${tot ? chf(tot) : 'Depot leer'}</small></button></div>${bal ? cut(fundament(), 'f7') : over}`;
  }

  /* ---------- Entdecken ---------- */
  function radar() {
    const ready = index.themes.filter((t) => t.id && dossiers[t.id]);
    const lead = ready[0] && dossiers[ready[0].id];
    // Meldungen reihum aus allen Dossiers, damit kein Thema die Liste allein füllt
    const lists = ready.map((t) => (dossiers[t.id].news || []).map((n) => ({ ...n, d: dossiers[t.id] })));
    const news = []; for (let i = 0; news.length < 3 && lists.some((l) => l[i]); i++) lists.forEach((l) => { if (l[i] && news.length < 3) news.push(l[i]); });
    return `${lead ? `<div class="hero"><div class="kicker">Deine Entdeckung</div><h1>${lead.hero.lines.map(esc).join('<br>')}</h1><p>${esc(lead.hero.text)}</p><button class="btn pri" data-go="thema-${esc(lead.id)}">Thema entdecken</button></div>` : ''}
    ${(() => { const dc = decision(); return `<div class="card dec" style="margin-bottom:18px"><div class="sub">Diesen Monat entscheiden</div><b>${esc(dc[0])}</b><p style="margin:6px 0 10px">${esc(dc[1])}</p><button class="btn sm" data-go="brief">Monatsbrief lesen</button></div>`; })()}
    ${gameCard()}
    ${news.length ? `<section class="block"><h2>3 Dinge, die du wissen solltest</h2><div class="three">${news.map((n, i) => `<div class="card"><div class="num">${i + 1}</div><div><b>${esc(n.title)}</b> ${KIND[n.kind] || ''}<div class="sub">${esc(n.text)} ${n.source ? src(n.d, n.source) : ''} <span class="pill">${esc(n.d.title)}</span></div></div></div>`).join('')}</div><p class="asof">Stand ${date(lead.asOf)}</p></section>` : ''}
    <section class="block"><h2>Deine Themen</h2><p class="lead">Jedes Thema ist eine Reise: das Problem, die Lösungen, die Firmen dahinter, deine Wette.</p><div class="grid">${index.themes.map((t) => { const d = t.id && dossiers[t.id]; return `<div class="card tcard${d ? '' : ' locked'}"${d ? ` data-go="thema-${esc(t.id)}"` : ''}><h3>${esc(t.title)}</h3><div class="sub">${esc(t.teaser)}</div><div class="st">${d ? `<span class="pill new">Bereit</span> ${Object.keys(d.ideas).length} Ideen` : 'Noch nicht recherchiert'}</div></div>`; }).join('')}</div></section>
    <section class="block"><div class="card dec"><h2 style="margin-top:0">Simulator</h2><p class="sub">Was wird aus deinem Geld? Sechs Regler, dazu eine Zeitreise durch die Krisen seit 1996 mit echten Kursen.</p><button class="btn pri" data-go="simulator">Simulator öffnen</button></div></section>
    <section class="block"><div class="card"><h2>Alle Titel im Quervergleich</h2><p class="sub">Die Top 10 aller Themen in einer Tabelle: Wachstum, Bewertung, Analystenmeinung. Sortierbar nach jeder Spalte.</p><button class="btn" data-go="vergleich">Zum Quervergleich</button></div></section>`;
  }

  /* ---------- Thema ---------- */
  function thema(id) {
    const d = dossiers[id];
    if (d && !(state.seen || {})[id]) { state.seen = { ...(state.seen || {}), [id]: 1 }; save(); }
    if (!d) return '<p>Dieses Thema ist noch nicht recherchiert.</p><button class="btn" data-go="radar">Zurück</button>';
    const chip = (i) => `<button class="chip" data-idea="${esc(key(id, i))}">${mark(id, i)}<b>${esc(d.ideas[i].name)}</b><small>${esc(d.ideas[i].tick)}</small></button>`;
    return `<div class="kicker">Thema</div><h1>${esc(d.title)}</h1><p class="asof">Recherchiert mit KI, Stand ${date(d.asOf)}. Quellen sind verlinkt. Keine Anlageempfehlung.</p>
    <div class="chap"><a href="#k1" data-jump="k1">1 Das Problem</a><a href="#k2" data-jump="k2">2 Warum jetzt</a><a href="#k3" data-jump="k3">3 Wer löst es</a><a href="#k5" data-jump="k5">4 Hype-Check</a></div>
    <section class="block" id="k1"><h2>1. Das Problem</h2><div class="stats">${d.problem.stats.map(([v, l]) => `<div class="card stat"><b>${esc(v)}</b><span>${esc(l)}</span></div>`).join('')}</div><p class="sub">${KIND.fakt} ${srcs(d, d.problem.sources)}</p><p>${KIND.einschaetzung} ${esc(d.problem.view)}</p></section>
    <section class="block" id="k2"><h2>2. Warum jetzt</h2><div class="tl">${d.timeline.items.map(([w, t]) => `<div><time>${esc(w)}</time>${esc(t)}</div>`).join('')}</div><p class="sub">${KIND.fakt} ${srcs(d, d.timeline.sources)}</p></section>
    <section class="block" id="k3"><h2>3. Wer löst es, und wer verdient daran?</h2><p class="lead">Tippe auf eine Firma für den Steckbrief.</p><div class="lanes">${d.lanes.map((l) => `<div class="lane"><h3>${esc(l.name)}</h3><p>${esc(l.desc)}</p>${l.ideas.map(chip).join('')}${(l.others || []).map(([n, t]) => `<div class="chip off"><b>${esc(n)}</b><small>${esc(t)}</small></div>`).join('')}</div>`).join('')}</div></section>
    <section class="block" id="k5"><h2>4. Hype-Check</h2><div class="card"><p style="margin-top:0">${KIND.einschaetzung} <b>${esc(d.hype.lead)}</b></p>${d.hype.parts.map(([n, lvl, t]) => `<h3>${esc(n)}</h3><div class="meter"><i style="left:${+lvl}%"></i></div><div class="meterlab"><span>unbeachtet</span><span>heiss gelaufen</span></div><p class="sub">${esc(t)}</p>`).join('')}<p class="sub" style="margin-bottom:0">${esc(d.hype.note)}</p></div></section>
    <section class="block" id="k6"><div class="card dec"><h2 style="margin-top:0">Überzeugt dich das Thema?</h2><p class="sub">Im nächsten Schritt siehst du die zehn besten Titel dazu, mit Rangliste, Schweizer Firmen und Bewertung.</p><button class="btn pri" data-seltheme-go="${esc(id)}">Titel auswählen</button> <button class="btn" data-go="inspirieren">Zurück</button></div>
    <h3 style="margin-top:22px">Quellen</h3><ul class="src">${Object.keys(d.sources).map((k) => `<li>${src(d, k)}</li>`).join('')}</ul></section>`;
  }

  /* ---------- Top 10 und Quervergleich ---------- */
  const COLS = [['total', 'Punkte'], ['revG2', 'Umsatz&shy;wachstum'], ['epsG2', 'Gewinn&shy;wachstum'], ['fpe', 'KGV erwartet'], ['buy', 'Analysten: kaufen'], ['upside', 'Kursziel'], ['heat', 'Abstand zum Jahres&shy;hoch'], ['purity', 'Themen&shy;bezug'], ['risk', 'Risiko']];
  const sortVal = (x, c) => (c === 'total' ? x.s.total : c === 'buy' ? buyShare(x) : c === 'risk' ? -RISK[x.risk] : c === 'fpe' ? (x.fpe == null ? null : -x.fpe) : c === 'heat' ? (x.heat == null ? null : -x.heat) : x[c]);
  const band = (x) => (x.heat == null ? '<span class="sub">k. A.</span>' : `<span class="band" title="Tief ${nf(x.w52[0], 2)}, Hoch ${nf(x.w52[1], 2)}"><i style="left:${x.heat}%"></i></span><div class="sub">${x.below ? '−' + x.below + ' %' : 'am Hoch'}</div>`);
  const chPill = (x) => (x.ch ? ' <span class="pill ch">Schweiz</span>' : '');
  const PARTS = [['wachstum', 'Wachstum', 'var(--ok)'], ['bewertung', 'Bewertung', 'var(--acc)'], ['qualitaet', 'Qualität', '#22c1dc'], ['bilanz', 'Bilanz', '#f59fc1'], ['analysten', 'Analysten', 'var(--warn)'], ['themenbezug', 'Themenbezug', 'var(--acc2)']];
  const segs = (s) => `<span class="seg" title="${PARTS.map(([k, l]) => `${l} ${s[k]}`).join(', ')}">${PARTS.map(([k, , c]) => `<i style="width:${s[k]}%;background:${c}"></i>`).join('')}</span>`;
  const dots = (n) => `<span class="dots" title="${n} von 5">${'●'.repeat(n)}<span>${'●'.repeat(5 - n)}</span></span>`;
  function rankTable(rows, withTheme) {
    const list = rows.slice().sort((a, b) => { const va = sortVal(a.x, sortBy), vb = sortVal(b.x, sortBy); return (vb == null ? -1e9 : vb) - (va == null ? -1e9 : va); });
    return `<label class="field sortm">Sortieren nach<select data-sortsel>${COLS.map(([c, l]) => `<option value="${c}"${sortBy === c ? ' selected' : ''}>${l.replace(/&shy;/g, '')}</option>`).join('')}</select></label><div class="rkwrap"><table class="rk"><thead><tr><th>#</th><th>Firma</th>${COLS.map(([c, l]) => `<th><button data-sort="${c}" class="${sortBy === c ? 'on' : ''}">${l}${sortBy === c ? ' ▾' : ''}</button></th>`).join('')}</tr></thead><tbody>${list.map(({ t, x, top }, n) => `<tr class="${top ? 'top' : ''}"><td>${n + 1}</td><td><button class="lnk" data-idea="${esc(key(t, x.id))}">${esc(x.name)}</button>${top ? ` <span class="pill new">Top ${top}</span>` : ''}${chPill(x)} ${mark(t, x.id)}<div class="sub">${withTheme ? `<b>${esc(dossiers[t].title)}</b> · ` : ''}${esc(x.role)}</div></td><td><b>${x.s.total}</b>${segs(x.s)}</td><td>${pc(x.revG2, 1)}</td><td>${pc(x.epsG2, 1)}</td><td>${x.fpe == null ? '<span class="sub">k. A.</span>' : nf(x.fpe, 1)}</td><td>${Math.round(buyShare(x))} %<div class="sub">${x.sb + x.buy} von ${x.sb + x.buy + x.hold + x.sell}</div></td><td>${pc(x.upside, 1)}</td><td>${band(x)}</td><td>${dots(x.purity)}</td><td><span class="risk r${RISK[x.risk]}">${esc(x.risk)}</span></td></tr>`).join('')}</tbody></table></div>`;
  }
  const METHOD = `<details class="fach"><summary>Fachansicht: So entstehen die Punkte</summary><p>Sechs Bausteine, zusammen 100 Punkte. Die Farben im Balken zeigen, woher die Punkte kommen. Zwei unabhängige Quellen fliessen ein.</p><table><tr><td><b style="color:var(--ok)">Wachstum, bis 20</b><div class="sub">Erwartetes Umsatzwachstum im nächsten Geschäftsjahr. 60 % und mehr ergibt die volle Punktzahl.</div></td></tr><tr><td><b style="color:var(--acc)">Bewertung, bis 20</b><div class="sub">Erwartetes KGV geteilt durch erwartetes Gewinnwachstum (PEG). 0.5 und tiefer ergibt 20 Punkte, 3 und höher null.</div></td></tr><tr><td><b style="color:#22c1dc">Qualität, bis 20</b><div class="sub">Operative Marge, Eigenkapitalrendite und freier Geldfluss im Verhältnis zum Börsenwert. Zweite Quelle.</div></td></tr><tr><td><b style="color:#f59fc1">Bilanz, bis 10</b><div class="sub">Nettoschulden im Verhältnis zum Betriebsgewinn vor Abschreibungen. Keine Nettoschulden ergibt 10 Punkte, das Vierfache und mehr null. Zweite Quelle.</div></td></tr><tr><td><b style="color:var(--warn)">Analysten, bis 15</b><div class="sub">Anteil der Kaufempfehlungen (bis 9) plus Abstand zum Kursziel (bis 6). Liegen zwei Kursziele vor, zählt ihr Mittel.</div></td></tr><tr><td><b style="color:var(--acc2)">Themenbezug, bis 15</b><div class="sub">Wie viel vom Geschäft hängt am Thema? 1 bis 5, je 3 Punkte. Das ist eine Einschätzung, keine Messung.</div></td></tr></table><p class="sub"><b>Ohne zweite Quelle.</b> Für rund jeden vierten Titel fehlen Qualitäts- und Bilanzdaten. Diese Titel erhalten dort einen tiefen Ersatzwert (7 von 20 und 4 von 10) und sind im Steckbrief gekennzeichnet.</p><p class="sub"><b>Grenzen.</b> Analysten sind fast immer optimistisch, Kursziele treffen selten ein. Schätzungen für Firmen ohne Gewinn sind kaum belastbar. Die Punktzahl vergleicht Titel innerhalb eines Themas. Sie sagt nicht, ob der Titel steigt. Der Datenstand ist je Titel verschieden und steht im Steckbrief.</p><p class="sub"><b>Kurs im Jahresband.</b> Zeigt, wo der Kurs zwischen dem Tief und dem Hoch der letzten 52 Wochen steht. Links heisst abgekühlt, rechts heiss gelaufen. Der Wert fliesst nicht in die Punkte ein. Kurs und Band stammen teils von verschiedenen Tagen.</p></details>`;
  // Bewertung: erwartetes KGV im Verhältnis zum erwarteten Gewinnwachstum (PEG). Nur Titel mit Gewinn.
  const peg = (x) => (x.fpe == null || x.epsG2 == null ? null : x.epsG2 <= 0 ? Infinity : x.fpe / x.epsG2);
  function valBlock(rows) {
    const ok = rows.filter((r) => peg(r.x) != null).sort((a, b) => peg(a.x) - peg(b.x)), out = rows.length - ok.length;
    if (ok.length < 4) return `<h3 style="margin-top:22px">Unterbewertet und überbewertet</h3><p class="sub">Zu wenige Titel mit Gewinn für einen Vergleich. Firmen ohne Gewinn lassen sich so nicht bewerten.</p>`;
    const n = Math.min(3, Math.floor(ok.length / 2)), cheap = ok.slice(0, n), dear = ok.slice(-n).reverse();
    const card = ({ t, x }, low) => { const g = peg(x), an = Math.round(buyShare(x));
      const why = low ? `Erwartetes KGV ${nf(x.fpe, 1)} bei ${nf(x.epsG2, 0)} % erwartetem Gewinnwachstum. Das Verhältnis beträgt ${nf(g, 2)}. ${g < 1 ? 'Unter 1 gilt als günstig.' : 'Das ist kein Schnäppchen, aber der tiefste Wert in diesem Vergleich.'} ${an} % der Analysten raten zum Kauf, ihr mittleres Kursziel liegt ${nf(x.upside, 0)} % über dem Kurs.${x.below >= 30 ? ` Der Kurs steht ${x.below} % unter dem Jahreshoch.` : ''} Vorbehalt: ${x.fpe < 8 || x.epsG > 300 ? 'Der Wert ist auffällig. Entweder traut der Markt den Gewinnen nicht, oder die Schätzung ist überholt. Vor einem Kauf prüfen.' : 'Günstig wirkt ein Titel auch dann, wenn die Gewinnschätzung zu hoch ist.'}`
        : `Erwartetes KGV ${nf(x.fpe, 1)} bei ${x.epsG2 <= 0 ? 'sinkendem Gewinn' : 'nur ' + nf(x.epsG2, 0) + ' % erwartetem Gewinnwachstum'}.${g === Infinity ? '' : ` Das Verhältnis beträgt ${nf(g, 1)}. ${g > 2 ? 'Über 2 gilt als teuer.' : 'Das ist nicht extrem, aber einer der höchsten Werte in diesem Vergleich.'}`} ${x.upside < 10 ? `Auch die Analysten sehen kaum Luft: Ihr mittleres Kursziel liegt ${nf(Math.abs(x.upside), 0)} % ${x.upside < 0 ? 'unter' : 'über'} dem Kurs.` : `Analysten sehen trotzdem ${nf(x.upside, 0)} % Potenzial.`}${x.below != null && x.below < 15 ? ` Der Kurs steht nahe am Jahreshoch.` : ''} Vorbehalt: ${RISK[x.risk] === 1 ? 'Stabile Firmen sind oft dauerhaft teuer. Teuer heisst nicht, dass der Kurs fällt.' : 'Ein hoher Preis kann berechtigt sein, wenn das Wachstum länger anhält als geschätzt.'}`;
      return `<div class="card val ${low ? 'lo' : 'hi'}"><b>${esc(x.name)}</b>${chPill(x)} <span class="sub">${esc(x.tick)}${rows.some((r) => r.t !== t) ? ' · ' + esc(dossiers[t].title) : ''}</span><p>${why}</p><button class="btn sm" data-idea="${esc(key(t, x.id))}">Steckbrief</button></div>`; };
    return `<h3 style="margin-top:22px">Unterbewertet und überbewertet</h3><p class="sub">${KIND.einschaetzung} Regel: erwartetes KGV geteilt durch erwartetes Gewinnwachstum. Die ${n} tiefsten Werte gelten als unterbewertet, die ${n} höchsten als überbewertet. ${out ? `${out} Titel ohne Gewinn oder ohne Schätzung sind nicht dabei, sie lassen sich so nicht bewerten.` : ''} Das Mass ist grob: Es beruht auf Schätzungen für ein einziges Jahr.</p>
    <div class="val2"><div><div class="vh" style="color:var(--ok)">Am stärksten unterbewertet</div>${cheap.map((r) => card(r, true)).join('')}</div><div><div class="vh" style="color:var(--bad)">Am stärksten überbewertet</div>${dear.map((r) => card(r, false)).join('')}</div></div>`;
  }
  function rankBlock(id, d) {
    const r = d.ranking; if (!r) return '';
    const pos = (x) => r.top3.findIndex((t) => t.id === x.id) + 1;
    const swiss = r.stocks.filter((x) => x.ch), withBand = r.stocks.filter((x) => x.heat != null), deep = withBand.filter((x) => x.below >= 30).length;
    const mini = (x, extra) => `<div class="card"><div><b>${esc(x.name)}</b>${chPill(x)} <span class="sub">${esc(x.tick)}</span><div class="sub">${esc(x.role)}</div><p>${x.s.total} Punkte · ${x.below == null ? 'Jahresband k. A.' : x.below + ' % unter dem Jahreshoch'} · Risiko ${esc(x.risk)}${extra || ''}</p><button class="btn sm" data-idea="${esc(key(id, x.id))}">Steckbrief</button></div></div>`;
    return `<section class="block" id="k4"><h2>4. Die Top 10 im Vergleich${swiss.length ? ', dazu Schweizer Firmen' : ''}</h2><p class="lead">Gleiche Kennzahlen, eine Tabelle. Tippe auf eine Spalte zum Sortieren, auf eine Firma für den Steckbrief.</p>
    ${rankTable(r.stocks.map((x) => ({ t: id, x, top: pos(x) })))}
    <p class="sub">${KIND.fakt} Kennzahlen und Analystenmeinungen von stockanalysis.com, abgerufen bis ${date(r.asOf)}. «k. A.» heisst: keine Schätzung vorhanden.</p>${METHOD}
    <h3 style="margin-top:22px">Die drei, die im Vergleich am besten dastehen</h3><p class="sub">${KIND.einschaetzung} Regel: die drei höchsten Punktzahlen, aber höchstens ein Titel mit sehr hohem Risiko. ${esc(r.note)}</p>
    <div class="top3">${r.top3.map((t, n) => { const x = d.rk[t.id]; return `<div class="card"><div class="num">${n + 1}</div><div><b>${esc(x.name)}</b> <span class="sub">${esc(x.tick)}</span><div class="sub">${x.s.total} Punkte · Risiko ${esc(x.risk)}</div><p>${esc(t.why)}</p><button class="btn sm" data-idea="${esc(key(id, t.id))}">Steckbrief</button></div></div>`; }).join('')}</div>
    ${valBlock(r.stocks.map((x) => ({ t: id, x })))}
    <h3 style="margin-top:22px">Noch nicht heiss gelaufen</h3><p class="sub">${KIND.fakt} ${deep} von ${withBand.length} Titeln notieren 30 % oder mehr unter ihrem Jahreshoch. ${KIND.einschaetzung} Regel: die höchsten Punktzahlen unter den Titeln im unteren Drittel ihres Jahresbandes, ohne die Top 3. Ein gefallener Kurs ist kein Kaufsignal: Er kann abgekühlt sein oder zu Recht gefallen.</p>
    ${r.cool.length ? `<div class="top3">${r.cool.map((c) => mini(d.rk[c])).join('')}</div>` : '<p class="sub">Kein weiterer Titel im unteren Drittel.</p>'}
    <h3 style="margin-top:22px">Schweizer Firmen im Thema</h3>${swiss.length ? `<div class="top3">${swiss.map((x) => mini(x, ` · erwartetes KGV ${x.fpe == null ? 'k. A.' : nf(x.fpe, 1)}`)).join('')}</div>` : ''}<p class="sub">${esc(r.chNote)}</p>
    <p class="sub">Das ist eine Rangfolge nach offenen Regeln, keine Anlageberatung. Ob ein Titel bei Saxo handelbar ist, ist nicht geprüft.</p></section>`;
  }
  function vergleich() {
    const rows = []; Object.values(dossiers).forEach((d) => ((d.ranking || {}).stocks || []).forEach((x) => rows.push({ t: d.id, x, top: d.ranking.top3.findIndex((t) => t.id === x.id) + 1 })));
    return `<div class="kicker">Quervergleich</div><h1>${rows.length} Titel, eine Tabelle</h1><p class="lead">Alle Themen nebeneinander. Die Punkte sind über Themen hinweg nur bedingt vergleichbar, weil der Themenbezug mitzählt.</p>${rankTable(rows, true)}${METHOD}${valBlock(rows)}<p style="margin-top:16px"><button class="btn" data-go="radar">Zurück zum Radar</button></p>`;
  }

  // Wie weit ist es zurück zum Jahreshoch, und wie lange dauerte das bei gleicher Bewertung?
  function backRow(x) {
    if (!x.w52 || x.below == null || x.below < 5) return '';
    const up = (Math.max(x.w52[1], x.price) / x.price - 1) * 100, g = x.epsG2;
    const yrs = g != null && g > 0 ? Math.log(1 + up / 100) / Math.log(1 + Math.min(g, 60) / 100) : null;
    return `<tr><td>Rückkehr zum Jahreshoch<div class="sub">${yrs == null ? 'Dauer nicht berechenbar: kein Gewinnwachstum geschätzt.' : `Wüchse der Kurs nur mit dem geschätzten Gewinn (${nf(Math.min(g, 60), 0)} % pro Jahr${g > 60 ? ', gedeckelt' : ''}): rund ${yrs < 1 ? 'ein Jahr oder weniger' : nf(yrs, 1) + ' Jahre'}. Rechnung, keine Prognose.`}</div></td><td><b>+${nf(up, 0)} %</b><div class="sub">nötig</div></td></tr>`;
  }
  // Eine Karte je Titel: fünf Stationen, ein Urteil, Tiefe nach Regler
  const STN = ['Entdeckt', 'Gemerkt', 'Geprüft', 'Gekauft', 'Überwacht'];
  const stationOf = (po) => (!po ? 0 : po.status === 'watch' ? 1 : po.status === 'vor' ? 2 : po.status === 'wette' ? (po.now > 0 ? 4 : 3) : 0);
  const stations = (po) => { const n = stationOf(po); return `<div class="stn" aria-label="Station ${n + 1} von 5: ${STN[n]}">${STN.map((l, i) => `<span class="${i < n ? 'done' : i === n ? 'on' : ''}"><i></i>${l}</span>`).join('')}</div>`; };
  function verdict(x) {
    const t = x.s.total, lvl = t >= 68 ? 'g' : t >= 52 ? 'y' : 'r', word = t >= 68 ? 'Stark' : t >= 52 ? 'Solide' : 'Schwach';
    const notes = [];
    if (RISK[x.risk] >= 3) notes.push(`Risiko ${x.risk}`);
    if (x.below != null && x.below >= 30) notes.push(`Kurs ${x.below} % unter dem Jahreshoch`); else if (x.heat != null && x.heat >= 85) notes.push('Kurs nahe am Jahreshoch');
    if (!x.y) notes.push('Bilanz nicht geprüft'); else if (x.y.nd != null && x.y.nd >= 3.5) notes.push('hohe Schulden');
    return `<div class="verd ${lvl}"><span class="lamp ${lvl}"></span><div><b>${word} im Vergleich: ${t} von 100 Punkten.</b><div class="sub">${notes.length ? 'Beachte: ' + notes.join(', ') + '.' : 'Kein besonderes Warnsignal in den Zahlen.'} Das ist eine Einordnung, keine Empfehlung.</div></div></div>`;
  }
  const depthCtl = () => `<div class="depth" role="group" aria-label="Tiefe der Anzeige">${[[1, 'Einfach'], [2, 'Genau'], [3, 'Profi']].map(([v, l]) => `<button data-depth="${v}" class="${(+state.depth || 2) === v ? 'on' : ''}">${l}</button>`).join('')}</div>`;
  function ideaDialog(k) {
    const [t, i] = k.split('/'); const d = dossiers[t]; const idea = d && d.ideas[i]; if (!idea) return;
    const p = pick(t, i), po = state.picks[k], pct = limitPct(idea), x = d.rk[i];
    const n = x ? x.sb + x.buy + x.hold + x.sell : 0;
    const kenn = x ? `<table><tr><td>Kurs am ${date(x.date)}${x.live ? ' <span class="pill new">Tageskurs</span>' : ''}</td><td><b>${nf(x.price, x.price < 1000 ? 2 : 0)} ${esc(x.cur)}</b></td></tr>${x.w52 ? `<tr><td>Kurs im Jahresband<div class="sub">52 Wochen: Tief ${nf(x.w52[0], 2)}, Hoch ${nf(x.w52[1], 2)}</div></td><td>${band(x)}</td></tr>` : ''}<tr><td>Mittleres Kursziel der Analysten<div class="sub d2">Spanne ${nf(x.low, x.low < 1000 ? 2 : 0)} bis ${nf(x.high, x.high < 1000 ? 2 : 0)}</div></td><td><b>${nf(x.target, x.target < 1000 ? 2 : 0)} ${esc(x.cur)}</b><div class="sub">${pc(x.upside, 1)}</div></td></tr><tr><td>Risiko <span class="sub">(Einschätzung)</span></td><td><span class="risk r${RISK[x.risk]}">${esc(x.risk)}</span></td></tr></table>
      <div class="d2"><h3 style="margin-top:16px">Woher die Punkte kommen</h3><div class="pts">${PARTS.map(([pk, l, c]) => `<div><span>${l}</span><div><i style="width:${(x.s[pk] / ({ wachstum: 20, bewertung: 20, qualitaet: 20, bilanz: 10, analysten: 15, themenbezug: 15 })[pk]) * 100}%;background:${c}"></i></div><b>${x.s[pk]}</b></div>`).join('')}</div>
      <h3 style="margin-top:16px">Was sagen die Analysten?</h3><div class="abar"><i style="width:${(x.sb / n) * 100}%;background:var(--ok)"></i><i style="width:${(x.buy / n) * 100}%;background:#8fe0bd"></i><i style="width:${(x.hold / n) * 100}%;background:var(--warn)"></i><i style="width:${(x.sell / n) * 100}%;background:var(--bad)"></i></div><p class="sub" style="margin-top:4px">${n} Analysten: ${x.sb} starker Kauf, ${x.buy} Kauf, ${x.hold} Halten, ${x.sell} Verkauf</p>
      <table>${backRow(x)}<tr><td colspan="2" style="text-align:left">Was steckt schon im Preis?<div class="sub">${implied(x)}</div></td></tr></table></div>
      <div class="d3"><h3 style="margin-top:16px">Wachstum und Bewertung</h3><table><tr><td>Umsatzwachstum<div class="sub">laufendes / nächstes Geschäftsjahr, Schätzung</div></td><td><b>${pc(x.revG, 1)} / ${pc(x.revG2, 1)}</b></td></tr><tr><td>Gewinnwachstum je Aktie<div class="sub">laufendes / nächstes Geschäftsjahr, Schätzung</div></td><td><b>${pc(x.epsG, 1)} / ${pc(x.epsG2, 1)}</b></td></tr><tr><td>Erwartetes KGV</td><td><b>${x.fpe == null ? 'k. A.' : nf(x.fpe, 1)}</b></td></tr></table></div>
      <div id="deep">${x.y ? '<p class="sub">Zweite Quelle wird geladen …</p>' : '<p class="sub"><span class="pill">eine Quelle</span> Für diesen Titel gibt es keine zweite Quelle. Qualität und Bilanz sind nicht geprüft.</p>'}</div><p class="sub d3">${KIND.fakt} <a href="${esc(x.url)}" target="_blank" rel="noopener">stockanalysis.com</a> (Quelle 1), Analystendaten vom ${date(x.date0 || x.date)}. Schätzungen sind Meinungen von Analysten, keine Tatsachen über die Zukunft.</p>` : '';
    const full = idea.lite ? kenn : `<div class="d2"><div class="vs"><div class="pro"><h3>Dafür</h3>${esc(idea.pro)}</div><div class="con"><h3>Dagegen</h3>${esc(idea.con)}</div></div><h3 style="margin-top:16px">Wann liege ich falsch?</h3><p>${esc(idea.exit)} <span class="sub">(Vorschlag)</span></p></div>${kenn}
      <div class="d3"><h3>Fakten</h3><table>${idea.facts.map(([f, v, s]) => `<tr><td>${esc(f)}<div class="sub">${src(d, s)}</div></td><td><b>${esc(v)}</b></td></tr>`).join('')}</table><h3>Was noch nicht geprüft ist</h3><p class="sub">${esc(idea.unknown)}</p></div>`;
    dlg.innerHTML = `<div class="dl">${stations(po)}<div class="sub" style="margin-top:12px">${esc(idea.tick)} · ${esc(d.title)}</div><h2>${esc(idea.name)}${x ? chPill(x) : ''}</h2><p>${esc(idea.one)}</p>${x ? verdict(x) : catPill(idea)}${full}
      <p class="sub d2">${pct ? `Dein Rahmen: höchstens <b>${chf((basis() * pct) / 100)}</b> (${pct} % von ${chf(basis())}${total() ? '' : ', Planvermögen'}).` : `Wird über die Aufteilung gesteuert (Ziel ${state.targets.gold} %).`} Stand ${date(d.asOf)}.</p>
      <div class="more"><span class="sub">Wie viel willst du sehen?</span>${depthCtl()}</div></div>
      <div class="act">${p === 'wette' || p === 'vor' ? `<button class="btn pri sel" data-pick="wette" data-key="${esc(k)}">${p === 'vor' ? 'Vorgemerkt' : 'Meine Wette'}</button>` : `<button class="btn pri" data-adv="${esc(k)}">Prüfen und wetten</button>`}${[['watch', 'Merken'], ['nein', 'Passt nicht']].map(([s, l]) => `<button class="btn${p === s ? ' sel' : ''}" data-pick="${s}" data-key="${esc(k)}">${l}</button>`).join('')}<button class="btn" data-close style="margin-left:auto">Schliessen</button></div>`;
    dlg.showModal(); dlg.scrollTop = 0;
    if (x) deepFill(x);
  }

  /* ---------- Zweite Quelle: Schwester-App «Anlageideen» (Yahoo Finance, täglich) ---------- */
  const DEEP = '/anlageideen/data/'; const deepCache = {}; let live = null;
  const deepGet = (f) => (deepCache[f] = deepCache[f] || getJSON(DEEP + f).catch(() => null));
  // Tageskurse überschreiben die gespeicherten Kurse, Kursziel-Abstand und Jahresband werden neu gerechnet
  async function liveApply() {
    const k = await deepGet('kurse.json'); if (!k || !k.werte) return;
    live = k.stand; let n = 0;
    Object.values(dossiers).forEach((d) => ((d.ranking || {}).stocks || []).forEach((x) => {
      const v = x.y && k.werte[x.y.sym]; if (!v || !v.p || v.cur !== x.cur || !(v.p / x.price > 0.4 && v.p / x.price < 2.5)) return;
      x.price0 = x.price; x.date0 = x.date; x.price = v.p; x.date = v.d; x.live = true; n += 1;
      if (x.target) x.upside = (x.target / v.p - 1) * 100;
      if (v.hi52 && v.lo52) { const lo = Math.min(v.lo52, v.p), hi = Math.max(v.hi52, v.p); x.w52 = [lo, hi]; x.heat = Math.round(((v.p - lo) / (hi - lo)) * 100); x.below = Math.round((1 - v.p / hi) * 100); }
      x.r1m = v.r1m; x.r1j = v.r1j; x.r5j = v.r5j;
    }));
    live = { stand: k.stand, n };
  }
  const SIG = { Positiv: 'ok', Neutral: 'warn', Vorsicht: 'bad' };
  async function deepFill(x) {
    const box = () => document.getElementById('deep'); if (!x.y || !box()) return;
    const [th, ch] = await Promise.all([deepGet(`themen/${x.y.t}.json`), deepGet(`charts/${encodeURIComponent(x.y.sym)}.json`)]);
    const t = th && th.titel.find((z) => z.symbol === x.y.sym);
    if (!box() || !box().isConnected) return;
    if (!t) { box().innerHTML = '<p class="sub"><span class="pill">eine Quelle</span> Die zweite Quelle ist gerade nicht erreichbar. Qualität und Bilanz stammen aus dem Stand der letzten Auswertung.</p>'; return; }
    const f = t.fundamental || {}, an = t.analysten || {}, v = (val, unit = ' %', n = 1) => (val == null ? '<span class="sub">keine Daten</span>' : `<b>${nf(val, n)}${unit}</b>`);
    const row = (l, sub, val) => `<tr><td>${l}${sub ? `<div class="sub">${sub}</div>` : ''}</td><td>${val}</td></tr>`;
    const diff = an.kurszielMittel && x.target && an.waehrung === x.cur ? (an.kurszielMittel / x.target - 1) * 100 : null;
    const chg = (an.aenderungen || []).slice(0, 3), news = ((t.geruechte || {}).medien || []).slice(0, 3);
    const perf = [['1 Monat', x.r1m], ['1 Jahr', x.r1j], ['5 Jahre', x.r5j]].filter((p) => p[1] != null);
    box().innerHTML = `${ch && ch.d1 && ch.d1.length > 5 ? `<h3 style="margin-top:18px">Kursverlauf</h3><div class="segc"><button class="btn sm sel" data-chr="d1">1 Jahr</button>${ch.w5 && ch.w5.length > 5 ? '<button class="btn sm" data-chr="w5">5 Jahre</button>' : ''}</div><div class="chart sm"><canvas id="cv-deep" role="img" aria-label="Kursverlauf"></canvas></div>` : ''}
      ${perf.length ? `<div class="tiles t3">${perf.map(([l, p]) => `<div class="tile ${p >= 0 ? 'ok' : 'bad'}"><span>${l}</span><b>${p > 0 ? '+' : ''}${nf(p, 1)} %</b></div>`).join('')}</div>` : ''}
      <div class="d3"><h3 style="margin-top:18px">Qualität und Bilanz</h3><table>${row('Operative Marge', 'Was vom Umsatz als Betriebsgewinn bleibt', v(f.opMarge))}${row('Eigenkapitalrendite', '', v(f.roe))}${row('Freier Geldfluss', 'in Prozent des Börsenwerts', v(f.fcfRendite))}${row('Nettoschulden', 'als Vielfaches des Betriebsgewinns vor Abschreibungen. Über 3 gilt als hoch.', f.nettoschuldenEbitda == null ? v(null) : `<b style="color:${f.nettoschuldenEbitda > 3 ? 'var(--bad)' : 'inherit'}">${nf(f.nettoschuldenEbitda, 1)}-fach</b>`)}${row('Dividendenrendite', '', v(f.divRendite))}${row('Schwankung zum Markt (Beta)', 'Über 1 schwankt stärker als der Markt', v(f.beta, '', 2))}</table></div>
      <div class="d2"><h3 style="margin-top:18px">Zwei Quellen im Vergleich</h3><table><tr><td></td><td class="sub">Quelle 1</td><td class="sub">Quelle 2</td></tr><tr><td>Mittleres Kursziel</td><td><b>${nf(x.target, x.target < 1000 ? 2 : 0)}</b></td><td>${an.kurszielMittel ? `<b>${nf(an.kurszielMittel, an.kurszielMittel < 1000 ? 2 : 0)}</b>` : '<span class="sub">keine Daten</span>'}</td></tr><tr><td>Analysten</td><td><b>${x.sb + x.buy + x.hold + x.sell}</b></td><td><b>${an.anzahl == null ? 'k. A.' : an.anzahl}</b></td></tr><tr><td>Urteil der Auswertung</td><td><b>${x.s.total} Punkte</b></td><td>${t.fazit && t.fazit.signal ? `<span class="lamp ${{ ok: 'g', warn: 'y', bad: 'r' }[SIG[t.fazit.signal]] || 'y'}"></span> <b>${esc(t.fazit.signal)}</b>${t.fazit.score != null ? ` (${t.fazit.score})` : ''}` : '<span class="sub">keine Daten</span>'}</td></tr></table>
      <p class="sub">${diff == null ? 'Die Kursziele lassen sich nicht direkt vergleichen.' : Math.abs(diff) > 15 ? `<b style="color:var(--warn)">Die beiden Kursziele liegen ${nf(Math.abs(diff), 0)} % auseinander.</b> Das zeigt, wie unsicher solche Ziele sind. Verlass dich auf keines der beiden.` : `Die beiden Kursziele liegen nur ${nf(Math.abs(diff), 0)} % auseinander. Die Quellen bestätigen sich.`}</p></div>
      <div class="d3">${chg.length ? `<h3 style="margin-top:18px">Letzte Änderungen der Banken</h3><table>${chg.map((c) => row(`${esc(c.haus)}`, date(c.datum), `<b>${esc(c.zu || '')}</b>${c.kursziel ? `<div class="sub">Ziel ${nf(c.kursziel, 0)}${c.kurszielVorher ? `, vorher ${nf(c.kurszielVorher, 0)}` : ''}</div>` : ''}`)).join('')}</table>` : ''}
      ${news.length ? `<h3 style="margin-top:18px">Neueste Meldungen</h3><ul class="src">${news.map((m) => `<li><a href="${esc(m.url)}" target="_blank" rel="noopener">${esc(m.titel)}</a> <span class="sub">${esc(m.quelle || '')}, ${date(m.datum)}</span></li>`).join('')}</ul>` : ''}
      <p class="sub">${KIND.fakt} Quelle 2: Yahoo Finance, aufbereitet in deiner App <a href="/anlageideen/#/titel/${esc(x.y.t)}/${esc(x.y.sym)}" target="_blank" rel="noopener">Anlageideen</a>, Stand ${date(f.datum || th.stand)}. Dort gibt es die ganze Analyse.</p></div>`;
    const draw = (key) => { const cv = document.getElementById('cv-deep'); if (!cv) return; const pts = ch[key], ys = pts.map((q) => q[1]), min = Math.min(...ys) * 0.97; plot(cv, { n: ys.length, max: Math.max(...ys) - min, lines: [{ y: ys.map((q) => q - min), color: ys[ys.length - 1] >= ys[0] ? '#12b886' : '#f0506e', w: 2 }], ticks: [[0, new Date(pts[0][0]).toLocaleDateString('de-CH', { month: 'short', year: '2-digit' })], [ys.length - 1, 'heute']], noY: true }); };
    box().onclick = (e) => { const b = e.target.closest('[data-chr]'); if (!b) return; box().querySelectorAll('[data-chr]').forEach((z) => z.classList.toggle('sel', z === b)); draw(b.dataset.chr); };
    if (ch && ch.d1) draw('d1');
  }

  /* ---------- Rückkehrzeit ---------- */
  // Fester Startwert: dieselben Eingaben geben immer dieselben Zahlen.
  const RKN = 1500, RKM = 480, RKVOL = 16, RKRET = [3, 5, 7];
  let rkZ = null; const rkCache = {};
  function rkNormals() {
    if (rkZ) return rkZ;
    let a = 20261207; const u = () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    rkZ = new Float32Array(RKN * RKM);
    for (let i = 0; i < rkZ.length; i += 2) { const r = Math.sqrt(-2 * Math.log(u() || 1e-12)), w = 2 * Math.PI * u(); rkZ[i] = r * Math.cos(w); rkZ[i + 1] = r * Math.sin(w); }
    return rkZ;
  }
  // Monate, bis das Depot wieder den Stand vor dem Einbruch erreicht (Einzahlungen herausgerechnet)
  function rkRun(g, B, shock, dep, rebal, ret) {
    const key = [g.core, g.sat, g.liq, g.gold, B, shock, dep, rebal, ret].join('|'); if (rkCache[key]) return rkCache[key];
    const Z = rkNormals(), m = Math.log(1 + ret / 100) / 12, sd = RKVOL / 100 / Math.sqrt(12);
    let e0 = (B * g.core / 100) * (1 + shock / 100) + (B * g.sat / 100) * Math.max(0, 1 + (1.5 * shock) / 100), o0 = B * (g.liq + g.gold) / 100;
    if (rebal) { const v = e0 + o0; e0 = v * (g.core + g.sat) / 100; o0 = v - e0; }
    const out = new Float32Array(RKN);
    for (let n = 0; n < RKN; n++) {
      let e = e0, t = 0, hit = Infinity;
      if (e + o0 >= B) hit = 0;
      else for (t = 1; t <= RKM; t++) { e = e * Math.exp(m + sd * Z[n * RKM + t - 1]) + dep; if (e + o0 >= B + dep * t) { hit = t; break; } }
      out[n] = hit;
    }
    const srt = Array.from(out).sort((x, y) => x - y), q = (f) => srt[Math.min(RKN - 1, Math.floor(f * RKN))];
    return (rkCache[key] = { med: q(0.5), lo: q(0.1), hi: q(0.9), late: srt.filter((x) => x > 120).length / RKN });
  }
  const rkT = (mo) => (mo === Infinity ? 'über 40 J.' : mo < 12 ? `${Math.round(mo)} Mt.` : `${nf(mo / 12, 1)} J.`);
  function rueckkehr(g, B) {
    const rk = state.rk || { shock: -30, dep: 0 }, shock = +rk.shock || -30, dep = +rk.dep || 0;
    const lossChf = (B * g.core / 100) * (-shock / 100) + (B * g.sat / 100) * Math.min(1, (-1.5 * shock) / 100), lossPct = (lossChf / B) * 100;
    const eqNow = B * (g.core + g.sat) / 100 - lossChf, need = eqNow > 0 ? (lossChf / eqNow) * 100 : null;
    const vars = [['Nur warten', 'Nichts tun, nichts verkaufen.', 0, false], ['Im Tief nachkaufen', `Liquidität einsetzen, bis die Aktienquote wieder bei ${g.core + g.sat} % liegt.`, 0, true]];
    if (dep > 0) vars.push([`${chf(dep)} pro Monat einzahlen`, 'Jede Einzahlung kauft Aktien zum tieferen Kurs.', dep, false], ['Nachkaufen und einzahlen', 'Beides zusammen.', dep, true]);
    const res = vars.map((v) => RKRET.map((r) => rkRun(g, B, shock, v[2], v[3], r)));
    const base = res[0][1], best = res[res.length - 1][1], gain = base.med - best.med;
    const table = [10, 20, 30, 40, 50, 54].map((l) => { const up = (100 / (100 - l) - 1) * 100; return `<tr><td>minus ${l} %</td><td><b>plus ${nf(up, 0)} %</b></td><td>${RKRET.map((r) => nf(Math.log(1 + up / 100) / Math.log(1 + r / 100), 1)).join(' / ')}</td></tr>`; }).join('');
    return `<h3 id="rk" style="margin-top:26px">Rückkehrzeit: Wie lange, bis du wieder dort bist?</h3><p class="lead">Ein Einbruch ist erst vorbei, wenn der alte Stand wieder erreicht ist. Hier 1500 mögliche Verläufe für dein Depot. Wie es in echten Krisen war, zeigt der <a href="#simulator">Simulator</a>.</p>
      <div class="card"><div class="fgrid"><label class="field">Einbruch der Weltaktien<select data-rk="shock">${fund.stress.map(([n, s]) => `<option value="${s}"${s === shock ? ' selected' : ''}>${s} % (${esc(n)})</option>`).join('')}</select></label>
      <label class="field">Einzahlung pro Monat, CHF<input type="number" data-rk="dep" min="0" max="100000" step="500" value="${dep}"></label></div>
      <p>Dein Depot fiele um <b>${nf(lossPct, 0)} %</b>, das sind <b>${chf(lossChf)}</b>. ${need == null ? '' : `Damit du wieder bei ${chf(B)} stehst, müssen deine Aktien um <b>${nf(need, 0)} %</b> steigen. Der nötige Gewinn ist immer grösser als der Verlust, weil er von einem tieferen Stand aus rechnet.`}</p>
      <table class="rkt"><tr><th>Mittlere Rendite pro Jahr</th>${RKRET.map((r) => `<th>${r} %</th>`).join('')}</tr>${vars.map((v, i) => `<tr><td><b>${esc(v[0])}</b><div class="sub">${esc(v[1])}</div></td>${res[i].map((x) => `<td><b class="nw">${rkT(x.med)}</b><div class="sub">${rkT(x.lo)} bis ${rkT(x.hi)}</div></td>`).join('')}</tr>`).join('')}</table>
      <p class="sub">Fett: der mittlere Verlauf. Darunter die Spanne, in der 8 von 10 Verläufen liegen. Mit Einzahlungen gilt als zurück, wer wieder mehr hat als vor dem Einbruch plus alles Eingezahlte.</p>
      <p><b>${gain >= 3 ? `Bei 5 % Rendite bist du im mittleren Verlauf nach ${rkT(base.med)} zurück, wenn du nur wartest, und nach ${rkT(best.med)}, wenn du ${dep > 0 ? 'nachkaufst und einzahlst' : 'im Tief nachkaufst'}.` : `Bei 5 % Rendite bist du im mittleren Verlauf nach ${rkT(base.med)} zurück.`}</b> ${base.late > 0.02 ? `In ${nf(base.late * 100, 0)} von 100 Verläufen dauert es ohne Zutun länger als zehn Jahre.` : ''} Liquidität verkürzt die Rückkehr nur, wenn du sie im Tief auch einsetzt. Wer nur wartet, hat von ihr in der Erholung nichts.</p>
      <p class="sub" style="margin-bottom:0">${KIND.einschaetzung} Modellrechnung, keine Prognose. Annahmen: Aktien schwanken um ${RKVOL} % pro Jahr (von mir gesetzt, nicht aus einer Quelle), die Rendite ist jeden Monat gleich wahrscheinlich verteilt, Liquidität und Gold bleiben stabil, eigene Ideen fallen anderthalbmal so stark und erholen sich wie der Markt. Kosten, Steuern und Teuerung fehlen. Nach echten Einbrüchen fiel die Erholung oft kräftiger aus als hier angenommen, das Modell rechnet damit nicht.</p></div>
      <div class="card" style="margin-top:14px"><h3 style="margin-top:0">Die Rechnung dahinter</h3><table class="rkt"><tr><th>Verlust</th><th>Nötiger Gewinn</th><th>Jahre bei ${RKRET.join(' / ')} %</th></tr>${table}</table>
      <p class="sub">Gerade Rechnung ohne Schwankung. Sie zeigt, warum grosse Verluste so teuer sind: Der nötige Gewinn wächst schneller als der Verlust.</p>
      <p style="margin-bottom:0">${KIND.fakt} So lange dauerte es wirklich: Nach dem Corona-Einbruch 2020 war der MSCI World innert eines Jahres zurück. Der Zollschock vom April 2025 (minus 20 %) war Anfang Oktober 2025 aufgeholt. Die Einbrüche von 2000 und 2007 brauchten zusammen über 13 Jahre. ${src(fund, 'ft')}</p></div>`;
  }

  /* ---------- Simulator ---------- */
  const SIMDEF = () => { const g = genius(); return { start: Math.round(basis() / 10000) * 10000, dep: 1000, years: clip(+g.p.years || 20, 1, 40), eq: g.core + g.sat, gold: g.gold, cost: 0.3, ret: 5, from: '1995-12' }; };
  const simS = () => { const s = { ...SIMDEF(), ...(state.sim || {}) }; s.eq = clip(+s.eq, 0, 100); s.gold = clip(+s.gold, 0, 100 - s.eq); return s; };
  const chfS = (v) => (Math.abs(v) >= 1e6 ? `CHF ${nf(v / 1e6, 2)} Mio.` : chf(Math.round(v / 100) * 100));
  const axS = (v) => (v >= 1e6 ? `${nf(v / 1e6, v >= 1e7 ? 0 : 1)} Mio.` : `${nf(v / 1000, 0)}k`);
  const durS = (mo, dat) => (mo == null ? 'noch nicht zurück' : mo < 1 ? 'kein Einbruch' : mo === 1 ? (dat ? 'einem Monat' : '1 Monat') : mo < 24 ? `${mo} Monate${dat ? 'n' : ''}` : `${nf(mo / 12, 1)} Jahre${dat ? 'n' : ''}`);
  const monS = (m) => new Date(+m.slice(0, 4), +m.slice(5) - 1, 1).toLocaleDateString('de-CH', { month: 'long', year: 'numeric' });
  const SIMF = { start: [0, 2000000, 10000, 'Startbetrag', (v) => chf(v)], dep: [0, 10000, 100, 'Einzahlung pro Monat', (v) => chf(v)], years: [1, 40, 1, 'Dauer', (v) => `${v} Jahre`], eq: [0, 100, 5, 'Aktienanteil', (v) => `${v} %`], gold: [0, 30, 1, 'Goldanteil', (v) => `${v} %`], cost: [0, 2, 0.05, 'Kosten pro Jahr', (v) => `${nf(v, 2)} %`] };

  // Blick nach vorn: 800 Zufallsverläufe, Aktien schwanken, Gold und Liquidität bleiben stabil
  function simFuture(s) {
    const N = 800, M = s.years * 12, Z = rkNormals(), m = Math.log(1 + s.ret / 100) / 12, sd = RKVOL / 100 / Math.sqrt(12), w = s.eq / 100, c = s.cost / 1200;
    const cols = []; for (let y = 0; y <= s.years; y++) cols.push(new Float32Array(N));
    let under = 0;
    for (let n = 0; n < N; n++) {
      let v = s.start; cols[0][n] = v;
      for (let t = 1; t <= M; t++) { v = v * (1 + w * (Math.exp(m + sd * Z[n * RKM + t - 1]) - 1) - c) + s.dep; if (t % 12 === 0) cols[t / 12][n] = v; }
      if (v < s.start + s.dep * M) under++;
    }
    const q = (a, f) => a[Math.min(N - 1, Math.floor(f * N))];
    const lo = [], mid = [], hi = [], paid = [];
    cols.forEach((col, y) => { const a = Array.from(col).sort((x, z) => x - z); lo.push(q(a, 0.1)); mid.push(q(a, 0.5)); hi.push(q(a, 0.9)); paid.push(s.start + s.dep * 12 * y); });
    return { lo, mid, hi, paid, under: under / N };
  }
  // Zeitreise: derselbe Mix mit echten Monatswerten
  const mixR = (s, i) => (s.eq / 100) * (hist.eq[i] / hist.eq[i - 1] - 1) + (s.gold / 100) * (hist.gold[i] / hist.gold[i - 1] - 1) - s.cost / 1200;
  function simPast(s) {
    const i0 = Math.max(0, hist.months.indexOf(s.from)), n = hist.months.length - i0;
    const val = [s.start], paid = [s.start], dd = [0], since = [0], ev = [];
    let v = s.start, p = s.start, u = 1, top = 1, topI = 0, low = 0;
    for (let k = 1; k < n; k++) {
      const r = mixR(s, i0 + k); v = v * (1 + r) + s.dep; p += s.dep; u *= 1 + r;
      if (u >= top) { if (low <= -10) ev.push({ k, from: topI, mo: k - topI, depth: low }); top = u; topI = k; low = 0; } else low = Math.min(low, (u / top - 1) * 100);
      val.push(v); paid.push(p); dd.push((u / top - 1) * 100); since.push(k - topI);
    }
    if (low <= -10) ev.push({ k: null, from: topI, mo: null, depth: low });
    return { i0, n, val, paid, dd, since, ev };
  }
  // Je Krise: Einbruch und Rückkehrzeit für Aktien allein, den Mix und den Mix mit Einzahlungen
  function simCrises(s) {
    const H = hist, N = H.months.length;
    return H.crises.map(([name, a, b]) => {
      let pk = H.months.indexOf(a); const end = H.months.indexOf(b);
      for (let i = pk; i <= end; i++) if (H.eq[i] > H.eq[pk]) pk = i;
      const run = (ret, dep) => { let v = 1, low = 0; const c = dep / Math.max(1, s.start); for (let i = pk + 1; i < N; i++) { v = v * (1 + ret(i)) + c; const ref = 1 + c * (i - pk); low = Math.min(low, (v / ref - 1) * 100); if (v >= ref) return { mo: low > -0.5 ? 0 : i - pk, low }; } return { mo: null, low }; };
      return { name, peak: H.months[pk], eq: run((i) => H.eq[i] / H.eq[i - 1] - 1, 0), mix: run((i) => mixR(s, i), 0), dep: s.dep > 0 && s.start > 0 ? run((i) => mixR(s, i), s.dep) : null };
    });
  }
  const CSSV = getComputedStyle(document.documentElement), CL = { line: CSSV.getPropertyValue('--line').trim() || '#dfe5f2', mute: CSSV.getPropertyValue('--mute').trim() || '#5d6785', acc: CSSV.getPropertyValue('--acc').trim() || '#3554f4', ink: CSSV.getPropertyValue('--ink').trim() || '#131a33' };
  function plot(cv, o) {
    const r = cv.getBoundingClientRect(); if (!r.width) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2); cv.width = Math.round(r.width * dpr); cv.height = Math.round(r.height * dpr);
    const c = cv.getContext('2d'); c.scale(dpr, dpr);
    const W = r.width, Ht = r.height, L = 4, R = 4, T = 16, B = 24, max = (o.max || 1) * 1.08;
    const x = (i) => L + ((W - L - R) * i) / Math.max(1, o.n - 1), y = (v) => Ht - B - ((Ht - T - B) * v) / max;
    c.font = '12px system-ui,sans-serif'; c.textBaseline = 'bottom';
    (o.bands || []).forEach(([a, b]) => { c.fillStyle = 'rgba(226,61,91,.10)'; c.fillRect(x(a), T, Math.max(1, x(b) - x(a)), Ht - T - B); });
    const step = [1, 2, 2.5, 5, 10].map((k) => k * 10 ** Math.floor(Math.log10(max / 4))).find((k) => max / k <= 4.5) || max;
    if (!o.noY) for (let v = step; v < max; v += step) { c.strokeStyle = CL.line; c.lineWidth = 1; c.beginPath(); c.moveTo(L, y(v)); c.lineTo(W - R, y(v)); c.stroke(); c.fillStyle = CL.mute; c.textAlign = 'left'; c.fillText(axS(v), L + 2, y(v) - 2); }
    c.strokeStyle = CL.line; c.beginPath(); c.moveTo(L, Ht - B); c.lineTo(W - R, Ht - B); c.stroke();
    c.textBaseline = 'top'; (o.ticks || []).forEach(([i, t], k, arr) => { c.fillStyle = CL.mute; c.textAlign = k === 0 ? 'left' : k === arr.length - 1 ? 'right' : 'center'; c.fillText(t, x(i), Ht - B + 6); });
    if (o.area) { c.fillStyle = 'rgba(53,84,244,.14)'; c.beginPath(); o.area.hi.forEach((v, i) => (i ? c.lineTo(x(i), y(v)) : c.moveTo(x(i), y(v)))); for (let i = o.area.lo.length - 1; i >= 0; i--) c.lineTo(x(i), y(o.area.lo[i])); c.closePath(); c.fill(); }
    const upto = o.upto == null ? o.n - 1 : o.upto;
    o.lines.forEach((l) => { c.strokeStyle = l.color; c.lineWidth = l.w || 2; c.setLineDash(l.dash || []); c.lineJoin = 'round'; c.beginPath(); for (let i = 0; i <= Math.min(upto, l.y.length - 1); i++) (i ? c.lineTo(x(i), y(l.y[i])) : c.moveTo(x(i), y(l.y[i]))); c.stroke(); c.setLineDash([]); });
    if (o.dot != null) { const l = o.lines[0]; c.fillStyle = CL.acc; c.beginPath(); c.arc(x(upto), y(l.y[upto]), 4.5, 0, 7); c.fill(); }
  }
  const bt = { pos: null, raf: 0, playing: false, last: 0, cache: null };
  function btStop() { cancelAnimationFrame(bt.raf); bt.playing = false; }
  function simDraw(only) {
    if (!$('#cv-fut')) return;
    const s = simS();
    Object.entries(SIMF).forEach(([k, f]) => { const o = $('#o-' + k), inp = $(`[data-sim="${k}"]`); if (o) o.textContent = f[4](s[k]); if (inp && document.activeElement !== inp) inp.value = s[k]; });
    $('#o-rest').textContent = `Rest: ${100 - s.eq - s.gold} % Liquidität ohne Zins.`;
    document.querySelectorAll('[data-simret]').forEach((b) => b.classList.toggle('sel', +b.dataset.simret === s.ret));
    if (only !== 'past') {
      const f = simFuture(s), e = s.years, paid = f.paid[e];
      plot($('#cv-fut'), { n: e + 1, max: Math.max(...f.hi), area: { lo: f.lo, hi: f.hi }, lines: [{ y: f.mid, color: CL.acc, w: 2.5 }, { y: f.paid, color: CL.mute, dash: [5, 5], w: 1.5 }], ticks: [[0, 'heute'], [Math.round(e / 2), `${Math.round(e / 2)} J.`], [e, `${e} Jahre`]].filter((t, i) => e > 1 || i !== 1) });
      $('#fut-tiles').innerHTML = [['Eingezahlt', paid, ''], ['Schlechter Verlauf', f.lo[e], 'bad'], ['Mittlerer Verlauf', f.mid[e], 'acc'], ['Guter Verlauf', f.hi[e], 'ok']].map(([l, v, cl]) => `<div class="tile ${cl}"><span>${l}</span><b>${chfS(v)}</b>${cl && paid ? `<small>${v >= paid ? '+' : ''}${nf((v / paid - 1) * 100, 0)} % auf das Eingezahlte</small>` : '<small>ohne jede Rendite</small>'}</div>`).join('');
      $('#fut-say').innerHTML = `<b>Nach ${e} Jahren hast du im mittleren Verlauf ${chfS(f.mid[e])}.</b> In 8 von 10 Verläufen liegt das Ergebnis zwischen ${chfS(f.lo[e])} und ${chfS(f.hi[e])}. ${f.under >= 0.005 ? `In ${Math.max(1, Math.round(f.under * 100))} von 100 Verläufen hast du am Ende weniger als eingezahlt.` : 'In praktisch keinem Verlauf hast du am Ende weniger als eingezahlt.'}`;
    }
    const p = simPast(s); bt.cache = p; if (bt.pos == null || bt.pos > p.n - 1 || !only) { if (!bt.playing) bt.pos = p.n - 1; }
    btFrame();
    const cr = simCrises(s), longest = Math.max(1, ...cr.flatMap((c) => [c.eq.mo, c.mix.mo, c.dep ? c.dep.mo : 0].map((m) => (m == null ? hist.months.length - hist.months.indexOf(c.peak) : m))));
    const bar = (lab, x, col, pk) => { const mo = x.mo == null ? hist.months.length - 1 - hist.months.indexOf(pk) : x.mo; return `<div class="cbar"><span>${lab}</span><div><i style="width:${Math.max(1.5, (mo / longest) * 100)}%;background:${col}${x.mo == null ? ';opacity:.55' : ''}"></i></div><b>${x.mo === 0 ? 'kein Einbruch' : durS(x.mo)}</b><small>${x.mo === 0 ? '' : `tiefster Punkt ${nf(x.low, 0)} %`}</small></div>`; };
    $('#crises').innerHTML = cr.map((c) => `<div class="card crisis"><h3>${esc(c.name)}</h3><div class="sub">Höchststand im ${monS(c.peak)}</div>${bar('Nur Aktien', c.eq, 'var(--bad)', c.peak)}${bar('Dein Mix', c.mix, 'var(--acc)', c.peak)}${c.dep ? bar('Mit Einzahlungen', c.dep, 'var(--ok)', c.peak) : ''}</div>`).join('');
    const worst = cr.reduce((a, c) => ((c.mix.mo == null ? 999 : c.mix.mo) > (a.mix.mo == null ? 999 : a.mix.mo) ? c : a), cr[0]);
    $('#cr-say').innerHTML = `<b>Am längsten dauerte es nach der Krise «${esc(worst.name)}»: ${durS(worst.mix.mo)} für deinen Mix${worst.eq.mo !== worst.mix.mo ? `, ${durS(worst.eq.mo)} für Aktien allein` : ''}.</b>${worst.dep ? ` Mit ${chf(s.dep)} pro Monat waren es ${durS(worst.dep.mo)}.` : ''} Die Krisen von 2000 und 2007 verschmelzen in Franken zu einer einzigen langen Durststrecke, weil der Dollar in dieser Zeit stark an Wert verlor.`;
  }
  function btFrame() {
    const p = bt.cache, cv = $('#cv-past'); if (!p || !cv) return;
    const k = Math.round(bt.pos), s = simS(), bands = [];
    let a = null; for (let i = 0; i <= k; i++) { if (p.dd[i] <= -10 && a == null) a = i - p.since[i]; if (p.dd[i] === 0 && a != null) { bands.push([a, i]); a = null; } } if (a != null) bands.push([a, k]);
    const yr = (y) => hist.months.indexOf(`${y}-01`) - p.i0, first = +hist.months[p.i0].slice(0, 4) + (hist.months[p.i0].endsWith('-01') ? 0 : 1), lastY = +hist.asOf.slice(0, 4);
    const ticks = [first, Math.round((first + lastY) / 2 / 5) * 5, lastY].filter((y, i, arr) => arr.indexOf(y) === i && yr(y) >= 0).map((y) => [yr(y), String(y)]);
    plot(cv, { n: p.n, max: Math.max(...p.val), upto: k, dot: 1, bands, lines: [{ y: p.val, color: CL.acc, w: 2.5 }, { y: p.paid, color: CL.mute, dash: [5, 5], w: 1.5 }], ticks });
    $('#bt-date').textContent = monS(hist.months[p.i0 + k]); $('#bt-val').textContent = chfS(p.val[k]); $('#bt-paid').textContent = chfS(p.paid[k]);
    const st = $('#bt-st'); st.className = 'tile ' + (p.dd[k] <= -10 ? 'bad' : p.dd[k] < 0 ? '' : 'ok');
    st.innerHTML = `<span>Stand</span><b>${p.dd[k] < -0.05 ? `${nf(p.dd[k], 0)} % unter dem Höchst` : 'Auf Höchststand'}</b><small>${p.dd[k] < -0.05 ? `seit ${durS(p.since[k], 1).replace('kein Einbruch', 'diesem Monat')}` : 'Einzahlungen herausgerechnet'}</small>`;
    $('#bt-scrub').max = p.n - 1; if (document.activeElement !== $('#bt-scrub')) $('#bt-scrub').value = k;
    const done = p.ev.filter((e) => (e.k == null ? k === p.n - 1 : e.k <= k));
    $('#bt-log').innerHTML = done.length ? done.map((e) => `<li><b>${monS(hist.months[p.i0 + e.from])}:</b> Einbruch um ${nf(-e.depth, 0)} %. ${e.mo == null ? '<span style="color:var(--warn)">Bis heute nicht aufgeholt.</span>' : `Zurück nach <b>${durS(e.mo, 1)}</b>, im ${monS(hist.months[p.i0 + e.k])}.`}</li>`).join('') : '<li class="sub">Noch kein Einbruch von 10 % oder mehr.</li>';
    $('#bt-play').textContent = bt.playing ? 'Pause' : k >= p.n - 1 ? 'Abspielen' : 'Weiter';
  }
  function btPlay() {
    const p = bt.cache; if (!p) return;
    if (bt.playing) { btStop(); btFrame(); return; }
    if (bt.pos >= p.n - 1) bt.pos = 0;
    if (!state.played) { state.played = true; save(); gameCheck(); }
    bt.playing = true; bt.last = 0;
    const tick = (t) => { if (!bt.playing || !$('#cv-past')) { btStop(); return; } if (bt.last) bt.pos = Math.min(p.n - 1, bt.pos + ((t - bt.last) / 1000) * (p.n / 16)); bt.last = t; if (bt.pos >= p.n - 1) bt.playing = false; btFrame(); if (bt.playing) bt.raf = requestAnimationFrame(tick); };
    bt.raf = requestAnimationFrame(tick);
  }
  function simulator() {
    const s = simS();
    const sl = (k) => { const f = SIMF[k]; return `<label class="sl"><span>${f[3]}</span><output id="o-${k}">${f[4](s[k])}</output><input type="range" data-sim="${k}" min="${f[0]}" max="${f[1]}" step="${f[2]}" value="${s[k]}" aria-label="${f[3]}"></label>`; };
    const starts = [['1995-12', 'Dez. 1995: Beginn der Daten'], ['2000-09', 'Sept. 2000: am Höchst'], ['2007-06', 'Juni 2007: vor der Finanzkrise'], ['2009-03', 'März 2009: am Tiefpunkt'], ['2015-01', 'Januar 2015'], ['2020-02', 'Feb. 2020: vor Corona']];
    return `<div class="kicker">Simulator</div><h1>Was wird aus deinem Geld?</h1><p class="lead">Alle Rechnungen an einem Ort: wohin die Reise gehen kann, wie sie in den letzten 30 Jahren verlaufen wäre, und was ein Schock mit deinem Plan macht.</p>
    <div class="chap"><a href="#s1" data-jump="s1">1 Eckwerte</a><a href="#s2" data-jump="s2">2 Blick nach vorn</a><a href="#s3" data-jump="s3">3 Zeitreise</a><a href="#s4" data-jump="s4">4 Krisen</a><a href="#f5" data-jump="f5">5 Stresstest</a><a href="#c3" data-jump="c3">6 Szenarien</a></div>
    <section class="block" id="s1"><h2>1. Deine Eckwerte</h2><div class="card"><div class="sliders">${Object.keys(SIMF).map(sl).join('')}</div><p class="sub" id="o-rest" style="margin-bottom:10px"></p><button class="btn sm" data-simreset>Werte aus meinem Profil</button></div></section>
    <section class="block" id="s2"><h2>2. Blick nach vorn</h2><p class="lead">800 mögliche Verläufe. Die Fläche zeigt, wo 8 von 10 landen, die Linie den mittleren.</p><div class="card">
      <div class="segc"><span class="sub">Aktienrendite pro Jahr:</span>${[[3, 'vorsichtig 3 %'], [5, 'mittel 5 %'], [7, 'zuversichtlich 7 %']].map(([v, l]) => `<button class="btn sm${s.ret === v ? ' sel' : ''}" data-simret="${v}">${l}</button>`).join('')}</div>
      <div class="chart"><canvas id="cv-fut" role="img" aria-label="Mögliche Entwicklung des Vermögens"></canvas></div><div class="leg"><span><i style="background:var(--acc)"></i>mittlerer Verlauf</span><span><i style="background:rgba(53,84,244,.25)"></i>8 von 10 Verläufen</span><span><i class="dash"></i>eingezahlt</span></div>
      <div class="tiles" id="fut-tiles"></div><p id="fut-say"></p>
      <p class="sub" style="margin-bottom:0">${KIND.einschaetzung} Modellrechnung, keine Prognose. Annahmen von mir: Aktien schwanken um ${RKVOL} % pro Jahr, Gold und Liquidität bleiben stabil, die Aufteilung wird laufend gehalten. Steuern und Teuerung fehlen.</p></div></section>
    <section class="block" id="s3"><h2>3. Zeitreise mit echten Kursen</h2><p class="lead">Dasselbe Depot, gestartet in der Vergangenheit. Drück auf Abspielen und sieh zu, wie es durch die Krisen geht.</p><div class="card">
      <label class="field">Einstieg<select data-simfrom>${starts.map(([v, l]) => `<option value="${v}"${s.from === v ? ' selected' : ''}>${l}</option>`).join('')}</select></label>
      <div class="tiles bt"><div class="tile"><span id="bt-date">&nbsp;</span><b id="bt-val">&nbsp;</b><small>Depotwert</small></div><div class="tile"><span>Eingezahlt</span><b id="bt-paid">&nbsp;</b><small>Start plus Einzahlungen</small></div><div class="tile" id="bt-st"></div></div>
      <div class="chart"><canvas id="cv-past" role="img" aria-label="Verlauf des Depots seit dem Einstieg"></canvas></div>
      <div class="btctl"><button class="btn pri" id="bt-play" data-btplay>Abspielen</button><input type="range" id="bt-scrub" min="0" max="1" step="1" value="0" aria-label="Zeitpunkt wählen"></div>
      <div class="leg"><span><i style="background:var(--acc)"></i>Depotwert</span><span><i class="dash"></i>eingezahlt</span><span><i style="background:rgba(226,61,91,.25)"></i>mehr als 10 % unter dem Höchst</span></div>
      <h3>Logbuch der Einbrüche</h3><ul class="btlog" id="bt-log"></ul>
      <p class="sub" style="margin-bottom:0">${KIND.fakt} Echte Monatswerte in Franken bis ${monS(hist.asOf)}: ${src(hist, 'sp')}, ${src(hist, 'gold')}, ${src(hist, 'fx')}. ${KIND.einschaetzung} Aktien sind hier US-Aktien als Näherung für Weltaktien, eine frei verfügbare Reihe für den Weltindex habe ich nicht. Monatswerte glätten: Kurze Abstürze wie Corona fielen an einzelnen Tagen tiefer aus. Liquidität ohne Zins, Aufteilung laufend gehalten.</p></div></section>
    <section class="block" id="s4"><h2>4. Rückkehrzeit je Krise</h2><p class="lead">Wie lange es vom Höchststand vor der Krise dauerte, bis der alte Stand wieder erreicht war. Gerechnet in Franken, für deine Eckwerte.</p><div class="grid crg" id="crises"></div><div class="card" style="margin-top:14px"><p id="cr-say" style="margin-top:0"></p><p class="sub" style="margin-bottom:0">«Mit Einzahlungen» heisst: Du hast am Höchststand deinen Startbetrag im Depot und zahlst weiter ein. Zurück bist du, sobald das Depot mehr wert ist als Startbetrag plus alle Einzahlungen. Balken zeigen die Dauer, blasse Balken laufen noch.</p></div></section>
    ${cut(fundament(), 'f5').replace('<h2>', '<h2>5. ')}${cut(cockpit(), 'c3').replace('<h2>', '<h2>6. ').replace('Szenario-Simulator', 'Fünf Szenarien')}
    <p style="margin-top:14px"><button class="btn" data-go="investieren-aufteilen">Zurück zur Aufteilung</button></p>`;
  }

  /* ---------- Fundament-Genius ---------- */
  function genius() {
    const p = state.profile, L = fund.lage;
    const stress = L.reduce((a, l) => a + l.level, 0) / L.length;
    const liq = Math.round(+p.liqMin + (Math.max(+p.liqMax, +p.liqMin) - +p.liqMin) * stress / 100);
    const gold = +p.gold, sat = +p.ideas, core = Math.max(0, 100 - liq - gold - sat);
    const ch = Math.round((core * +p.ch) / 100), welt = core - ch;
    const months = Math.round(6 + (stress / 100) * 18);
    const choose = (b) => { const ok = b.etfs.filter((e) => e.big && e.repl === 'physisch'); const want = ok.filter((e) => e.dist === p.dist || e.dist === 'any'); const pool = want.length ? want : ok; return { e: pool.slice().sort((a, c) => a.ter - c.ter)[0], fallback: !want.length }; };
    const blocks = fund.bausteine.filter((b) => !b.when || b.when === p.em).map((b) => ({ b, ...choose(b), share: b.id === 'welt' ? welt : b.id === 'ch' ? ch : gold })).filter((x) => x.share > 0);
    const ter = core ? blocks.filter((x) => x.b.id !== 'gold').reduce((a, x) => a + x.e.ter * x.share, 0) / core : 0;
    return { p, stress, liq, gold, sat, core, ch, welt, months, blocks, ter };
  }
  const why = (e, p) => (!e.big ? 'zu klein' : e.repl !== 'physisch' ? (e.repl === 'ETC' ? 'kein Fonds' : 'bildet den Index nur über ein Tauschgeschäft ab') : e.dist !== 'any' && e.dist !== p.dist ? (e.dist === 'acc' ? 'legt Erträge wieder an' : 'schüttet aus') : 'teurer');
  function fundament() {
    const g = genius(), p = g.p, B = basis();
    const sel = (k, opts) => `<select data-prof="${k}">${opts.map(([v, l]) => `<option value="${v}"${String(p[k]) === String(v) ? ' selected' : ''}>${l}</option>`).join('')}</select>`;
    const numf = (k, min, max, step) => `<input type="number" data-prof="${k}" min="${min}" max="${max}" step="${step}" value="${+p[k]}">`;
    const eq = g.core + g.sat * 1.5;
    const worst = Math.abs((eq * fund.stress[0][1]) / 100);
    const alloc = [['Aktien Welt', g.welt], ['Aktien Schweiz', g.ch], ['Eigene Ideen', g.sat], ['Liquidität', g.liq], ['Gold', g.gold]];
    const A = (B * g.core) / 100, yrs = +p.years || 20, fv = (t) => A * Math.pow(1.05 - t / 100, yrs), lost = fv(g.ter) - fv(0.5);
    const start = +p.start || 0, eqStart = (start * g.core) / 100;
    const tot = total();
    const rows = BUCKETS.map(([k, n]) => { const ist = tot ? ((+state.amounts[k] || 0) / tot) * 100 : 0; return { k, n, ist, ziel: +state.targets[k], gap: +state.targets[k] - ist }; });
    const far = rows.filter((r) => Math.abs(r.gap) > 5);
    const verdict = !tot ? '<b>Dein Depot ist noch leer.</b> <span class="sub">Trag die Beträge ein, sobald du startest. Bis dahin rechnet die App mit dem Planvermögen.</span>' : far.length ? `<b>${far.map((r) => esc(r.n)).join(', ')}: mehr als 5 Prozentpunkte vom Ziel entfernt.</b> <span class="sub">Zeit für einen Abgleich. Der Einzahlungsrechner unten zeigt, wohin neues Geld gehört.</span>` : '<b>Alles im Rahmen.</b>';
    const same = BUCKETS.every(([k]) => +state.targets[k] === { core: g.core, sat: g.sat, cash: g.liq, gold: g.gold }[k]);
    return `<div class="kicker">Fundament-Genius</div><h1>Dein Fundament, begründet</h1><p class="lead">Dein Profil plus die aktuelle Lage ergeben eine Aufteilung und konkrete, günstige ETF. Jede Regel ist offengelegt. Die Lage verschiebt nur innerhalb deiner Bandbreiten, nie deine Strategie.</p>
    <div class="chap"><a href="#f1" data-jump="f1">1 Dein Profil</a><a href="#f2" data-jump="f2">2 Lagebild</a><a href="#f3" data-jump="f3">3 Vorschlag</a><a href="#f4" data-jump="f4">4 ETF</a><a href="#f5" data-jump="f5">5 Stresstest</a><a href="#rk" data-jump="rk">Rückkehrzeit</a><a href="#f6" data-jump="f6">6 Einstieg</a><a href="#f7" data-jump="f7">7 Mein Depot</a></div>
    <section class="block" id="f1"><h2>1. Dein Profil</h2><div class="card"><p class="sub" style="margin-top:0">Vorausgefüllt mit deinen Antworten aus dem Gespräch. Jede Änderung rechnet den Vorschlag sofort neu.</p><div class="fgrid">
      <label class="field">Anlagehorizont${sel('horizon', [[3, 'unter 5 Jahre'], [7, '5 bis 10 Jahre'], [10, 'über 10 Jahre']])}</label>
      <label class="field">Verlust, den ich aushalte${sel('tol', [[10, 'bis 10 %'], [20, 'bis 20 %'], [30, 'bis 30 %'], [40, 'bis 40 %'], [50, 'bis 50 %']])}</label>
      <label class="field">Liquidität mindestens %${numf('liqMin', 0, 60, 1)}</label><label class="field">Liquidität höchstens %${numf('liqMax', 0, 80, 1)}</label>
      <label class="field">Eigene Ideen %${numf('ideas', 0, 30, 1)}</label><label class="field">Schweiz-Anteil am Basisplan %${numf('ch', 0, 40, 5)}</label>
      <label class="field">Gold %${numf('gold', 0, 15, 1)}</label>
      <label class="field">Schwellenländer${sel('em', [['em', 'ja, mit dabei'], ['noem', 'nein, nur Industrieländer']])}</label>
      <label class="field">Erträge${sel('dist', [['acc', 'wieder anlegen'], ['dis', 'auszahlen']])}</label>
      <label class="field">Geld, das jetzt bereitliegt (CHF)${numf('start', 0, 100000000, 10000)}</label></div>
      ${+p.horizon < 5 ? '<p style="color:var(--bad)"><b>Achtung:</b> Bei weniger als fünf Jahren Horizont sind Aktien als Hauptanlage ungeeignet. Die Einbrüche im Stresstest dauerten bis zu 31 Monate, die Erholung deutlich länger.</p>' : ''}</div></section>
    <section class="block" id="f2"><h2>2. Lagebild</h2><p class="lead">Vier Zeiger, jeder mit Fakten und Quelle. Links heisst Rückenwind, rechts Gegenwind.</p><div class="lage">${fund.lage.map((l) => `<div class="card"><h3>${esc(l.name)}</h3><div class="meter"><i style="left:${l.level}%"></i></div><div class="meterlab"><span>Rückenwind</span><span>Gegenwind</span></div><p><b>${esc(l.verdict)}</b></p><ul class="facts">${l.facts.map(([t, s]) => `<li>${esc(t)} <span class="sub">${src(fund, s)}</span></li>`).join('')}</ul><p class="sub" style="margin-bottom:0">${KIND.einschaetzung} ${esc(l.view)}</p></div>`).join('')}</div>
      <div class="card" style="margin-top:14px"><h3>Drei Szenarien statt einer Prognose</h3><p class="sub">Niemand kann Märkte zuverlässig vorhersagen. Darum zeigt die App, was in jedem Fall mit deinem Depot passiert.</p><table>${fund.szenarien.map(([n, t]) => `<tr><td><b>${esc(n)}</b></td><td style="text-align:left">${esc(t)}</td></tr>`).join('')}</table></div>
      <p class="asof">Stand ${date(fund.asOf)}. Die Zeigerstellung ist eine Einschätzung auf Basis der verlinkten Fakten.</p></section>
    <section class="block" id="f3"><h2>3. Der Vorschlag</h2><div class="card"><div class="stack">${alloc.filter(([, v]) => v > 0).map(([n, v], i) => `<i style="width:${v}%;background:${['var(--acc)', '#5fd0e6', 'var(--acc2)', '#5b6787', 'var(--warn)'][i]}" title="${esc(n)} ${v} %"></i>`).join('')}</div>
      <table>${alloc.map(([n, v], i) => `<tr><td><span class="sw" style="background:${['var(--acc)', '#5fd0e6', 'var(--acc2)', '#5b6787', 'var(--warn)'][i]}"></span>${esc(n)}</td><td><b>${v} %</b> <span class="sub">${chf((B * v) / 100)}</span></td></tr>`).join('')}</table>
      <p class="sub">Gerechnet auf ${chf(B)}${tot ? '' : ' (Planvermögen)'}.</p>
      <details class="fach"><summary>Fachansicht: So kommt der Vorschlag zustande</summary><p class="sub">Der Mittelwert der vier Zeiger beträgt <b>${Math.round(g.stress)} von 100</b>. Er bestimmt zwei Dinge: Die Liquidität liegt bei ${Math.round(g.stress)} % des Weges zwischen deinem Minimum (${+p.liqMin} %) und Maximum (${+p.liqMax} %), also bei ${g.liq} %. Und der Einstieg wird auf ${g.months} Monate verteilt (6 Monate bei reinem Rückenwind, 24 bei reinem Gegenwind). Gold, eigene Ideen und der Schweiz-Anteil kommen unverändert aus deinem Profil. Der Rest ist der Basisplan. Anleihen fehlen, weil du sie nicht willst. Ihre Rolle als Puffer übernimmt die Liquidität.</p></details>
      <p style="margin-bottom:0"><button class="btn pri" data-apply${same ? ' disabled' : ''}>${same ? 'Ist als Ziel übernommen' : 'Als meine Ziele übernehmen'}</button></p></div></section>
    <section class="block" id="f4"><h2>4. Die ETF dazu</h2><p class="lead">Regel: gross genug für engen Handel, bildet den Index mit echten Titeln ab, und dann der günstigste. Kosten sind das Einzige, was sicher ist.</p>
      ${g.blocks.map((x) => `<div class="card" style="margin-bottom:14px"><h3>${esc(x.b.name)} · ${x.share} % · ${chf((B * x.share) / 100)}</h3><p class="sub">${esc(x.b.why)}</p><div class="pickd"><div><span class="pill new">Vorschlag</span> <b>${esc(x.e.name)}</b><div class="sub">ISIN ${esc(x.e.isin)}${x.e.ticker ? ' · SIX ' + esc(x.e.ticker) : ''} · ${esc(x.e.size)} · ${esc(x.e.dom)}${x.fallback ? ' · Hinweis: In deiner gewünschten Ertragsart gibt es keinen Fonds, der die Regel erfüllt.' : ''}</div></div><div class="ter">${nf(x.e.ter, 2)} %<small>pro Jahr</small></div></div>
        <details class="fach"><summary>Alle geprüften Fonds</summary><div class="rkwrap"><table class="rk"><thead><tr><th>Fonds</th><th>Kosten (TER)</th><th>Grösse</th><th>Erträge</th><th>Warum nicht</th></tr></thead><tbody>${x.b.etfs.slice().sort((a, c) => a.ter - c.ter).map((e) => `<tr class="${e === x.e ? 'top' : ''}"><td>${esc(e.name)}<div class="sub">${esc(e.isin)}${e.note ? ' · ' + esc(e.note) : ''}</div></td><td>${nf(e.ter, 2)} %</td><td>${esc(e.size)}</td><td>${e.dist === 'acc' ? 'anlegen' : e.dist === 'dis' ? 'auszahlen' : 'keine'}</td><td>${e === x.e ? '<b>Vorschlag</b>' : why(e, p)}</td></tr>`).join('')}</tbody></table></div></details>
        <p class="sub" style="margin-bottom:0">${KIND.fakt} ${src(fund, x.b.source)}, Stand ${date(x.b.asOf)}.</p></div>`).join('')}
      <div class="card"><h3>Kosten fressen Rendite: der Beweis</h3><p>Dein Basisplan kostet mit diesen Fonds im Schnitt <b>${nf(g.ter, 2)} % pro Jahr</b>. Ein Fonds mit 0.50 % auf denselben Index kostet dich über ${sel('years', [[10, '10 Jahre'], [20, '20 Jahre'], [30, '30 Jahre']])} rund <b style="color:var(--ok)">${chf(lost)}</b> mehr.</p><p class="sub">Annahme: ${chf(A)} im Basisplan, 5 % Rendite pro Jahr vor Kosten, keine weiteren Einzahlungen. Die Rendite ist eine Rechenannahme, keine Prognose.</p>
      <table>${fund.kosten.map(([n, v, s, k]) => `<tr><td>${esc(n)}<div class="sub">${src(fund, s)}</div></td><td>${k === 'offen' ? '<span class="sub">' + esc(v) + '</span>' : '<b>' + esc(v) + '</b>'}</td></tr>`).join('')}</table>
      <p class="sub" style="margin-bottom:0">Nicht geprüft: ob jeder Fonds bei Saxo handelbar ist und in welcher Währung. Irische Fonds werden an der SIX oft in USD gehandelt, dann fällt ein Währungswechsel an.</p></div></section>
    <section class="block" id="f5"><h2>5. Stresstest</h2><p class="lead">Was die grossen Einbrüche der Geschichte mit diesem Depot gemacht hätten.</p><div class="card"><table>${fund.stress.map(([n, s, dur]) => { const loss = (eq * s) / 100; return `<tr><td><b>${esc(n)}</b><div class="sub">Weltaktien ${s} % in ${esc(dur)}</div></td><td><b style="color:${Math.abs(loss) > +p.tol ? 'var(--bad)' : 'var(--ink)'}">${nf(loss, 0)} %</b><div class="sub">${chf((B * loss) / 100)}</div></td></tr>`; }).join('')}</table>
      <p><b>${worst > +p.tol ? `Im schlimmsten Fall verlöre das Depot rund ${Math.round(worst)} %. Das ist mehr als die ${+p.tol} %, die du aushalten willst.` : `Auch im schlimmsten Fall bleibt der Verlust mit rund ${Math.round(worst)} % innerhalb deiner Grenze von ${+p.tol} %.`}</b> <span class="sub">${worst > +p.tol ? 'Dieser Einbruch zog sich allerdings über 31 Monate und nicht über ein Jahr. Wenn dir das trotzdem zu viel ist: Liquidität erhöhen oder eigene Ideen kürzen.' : ''}</span></p>
      <p class="sub" style="margin-bottom:0">${KIND.fakt} Einbrüche des MSCI World laut ${src(fund, 'ft')}. Die Quelle nennt die Währung nicht. In Franken fielen die Verluste teils anders aus. ${KIND.einschaetzung} Annahmen: Liquidität und Gold bleiben stabil, deine eigenen Ideen fallen anderthalbmal so stark wie der Markt.</p></div>${rueckkehr(g, B)}</section>
    <section class="block" id="f6"><h2>6. Einstiegsplan</h2><div class="card"><p style="margin-top:0">Von ${chf(start)} gehen <b>${chf(eqStart)}</b> in den Basisplan. Vorschlag: in <b>${g.months} Monatsraten zu ${chf(eqStart / g.months)}</b>, aufgeteilt auf Welt (${chf((start * g.welt) / 100 / g.months)}) und Schweiz (${chf((start * g.ch) / 100 / g.months)}).</p>
      <table><tr><td>Gold</td><td><b>${chf((start * g.gold) / 100)}</b> <span class="sub">in 3 Raten</span></td></tr><tr><td>Eigene Ideen</td><td><b>${chf((start * g.sat) / 100)}</b> <span class="sub">nur wenn eine Wette überzeugt</span></td></tr><tr><td>Liquidität</td><td><b>${chf((start * g.liq) / 100)}</b> <span class="sub">bleibt stehen</span></td></tr></table>
      <p class="sub" style="margin-bottom:0">${KIND.einschaetzung} Bei teuren Märkten und angespannter Lage ist ein gestaffelter Einstieg eine Versicherung gegen Reue: Du verzichtest auf etwas erwartete Rendite und vermeidest, alles kurz vor einem Einbruch anzulegen. Fällt der Markt um mehr als 20 %, lohnt es sich, die restlichen Raten vorzuziehen.</p></div></section>
    <section class="block" id="f7"><h2>7. Mein Depot</h2>
    <div class="card"><h3>Aufteilung${tot ? ` · ${chf(tot)}` : ''}</h3>${rows.map((r) => `<div class="frow"><div>${esc(r.n)}</div><div class="bar"><i style="width:${Math.min(100, r.ist)}%"></i></div><div class="r">${Math.round(r.ist)} % <span class="sub">/ ${r.ziel}</span></div></div>`).join('')}<p style="margin-bottom:0">${verdict}</p></div>
    <div class="card" style="margin-top:14px"><h3>Einzahlungsrechner</h3><p class="sub">Wohin gehört neues Geld, damit du dich dem Ziel näherst, ohne etwas zu verkaufen?</p><label class="field" style="max-width:220px">Betrag in CHF<input type="number" id="dep" min="0" step="1000" value="10000"></label><div id="depout" style="margin-top:10px"></div></div>
    <div class="card" style="margin-top:14px"><h3>Aktuelle Beträge in CHF</h3><p class="sub">Aus deinem Saxo-Depot, gerundet genügt.</p><div class="fgrid">${BUCKETS.map(([k, n]) => `<label class="field">${esc(n)}<input type="number" min="0" step="1000" data-amt="${k}" value="${+state.amounts[k] || 0}"></label>`).join('')}</div>
    <h3>Ziele in %</h3><div class="fgrid">${BUCKETS.map(([k, n]) => `<label class="field">${esc(n)}<input type="number" min="0" max="100" step="1" data-tgt="${k}" value="${+state.targets[k]}"></label>`).join('')}</div>
    <h3>Grenzen für eigene Ideen</h3><div class="fgrid"><label class="field">Planvermögen in CHF<input type="number" min="0" step="10000" data-set="plan" value="${+state.plan}"></label><label class="field">Kernposition, max. %<input type="number" min="0" step="0.5" data-lim="kern" value="${+state.limits.kern}"></label><label class="field">Wette, max. %<input type="number" min="0" step="0.5" data-lim="wette" value="${+state.limits.wette}"></label></div>
    <p id="ferr" class="sub" style="color:var(--bad)"></p><button class="btn pri" data-save>Speichern</button></div>
    <div class="card" style="margin-top:14px"><h3>Sicherung</h3><p class="sub">Deine Wetten, dein Profil und deine Beträge liegen nur in diesem Browser. Mit der Sicherungsdatei überträgst du sie auf ein anderes Gerät.</p><button class="btn sm" data-export>Sicherung herunterladen</button> <label class="btn sm" style="display:inline-block">Sicherung laden<input id="imp" type="file" accept=".json,application/json" hidden></label></div>
    <h3 style="margin-top:22px">Quellen</h3><ul class="src">${Object.keys(fund.sources).map((k) => `<li>${src(fund, k)}</li>`).join('')}</ul></section>`;
  }
  // Verteilt eine Einzahlung auf die Töpfe, die am weitesten unter dem Ziel liegen
  function deposit() {
    const out = $('#depout'), amt = Math.max(0, +($('#dep') || {}).value || 0); if (!out) return;
    const tot = total() + amt;
    const need = BUCKETS.map(([k, n]) => ({ k, n, v: Math.max(0, (tot * +state.targets[k]) / 100 - (+state.amounts[k] || 0)) }));
    const sum = need.reduce((a, r) => a + r.v, 0), ch = clip(+state.split.ch || 0, 0, 100);
    out.innerHTML = !amt || !sum ? '<p class="sub">Betrag eingeben.</p>' : `<table>${need.filter((r) => r.v > 0).map((r) => { const v = (r.v / sum) * amt; return `<tr><td>${esc(r.n)}${r.k === 'core' ? `<div class="sub">davon Welt ${chf((v * (100 - ch)) / 100)}, Schweiz ${chf((v * ch) / 100)}</div>` : ''}</td><td><b>${chf(v)}</b></td></tr>`; }).join('')}</table>`;
  }

  /* ---------- Entscheidungssystem: Advocatus, Wächter, Scoreboard, Cockpit ---------- */
  const DAY = 864e5, today = () => new Date().toISOString().slice(0, 10);
  const days = (d) => Math.floor((Date.now() - new Date(d).getTime()) / DAY);
  const picksOf = (...st) => Object.keys(state.picks).filter((k) => st.includes(state.picks[k].status)).map((k) => { const [t, i] = k.split('/'), d = dossiers[t]; return d && d.ideas[i] ? { k, t, i, d, idea: d.ideas[i], x: d.rk[i], p: state.picks[k] } : null; }).filter(Boolean);
  function setPick(k, status, extra) {
    const [t, i] = k.split('/'), x = dossiers[t].rk[i], old = state.picks[k] || {};
    state.picks[k] = { note: old.note, hist: [...(old.hist || []), { d: today(), s: status }], status, date: today(), ...(x ? { price: x.price, cur: x.cur, pdate: x.date, tgt: x.target, buy: Math.round(buyShare(x)), sc: x.s.total, heat: x.heat } : {}), b0: +state.bench || null, ...extra };
  }
  // Was steckt im Preis? Nötiges Gewinnwachstum über fünf Jahre, damit das KGV auf den langjährigen Durchschnitt fällt.
  const AVG_PE = 17.8;
  function implied(x) {
    if (!x || x.fpe == null) return 'Die Firma schreibt keinen Gewinn. Der Kurs lässt sich nicht aus Gewinnen herleiten, im Preis steckt allein die Hoffnung auf künftige Erträge.';
    if (x.fpe <= AVG_PE) return `Das erwartete KGV von ${nf(x.fpe, 1)} liegt unter dem langjährigen Marktdurchschnitt von ${AVG_PE}. Im Kurs steckt kein Wachstum. Der Markt zweifelt an den Gewinnen.`;
    const g = (Math.pow(x.fpe / AVG_PE, 1 / 5) - 1) * 100;
    return `Damit das KGV von ${nf(x.fpe, 1)} in fünf Jahren auf den langjährigen Marktdurchschnitt von ${AVG_PE} sinkt, muss der Gewinn fünf Jahre lang um <b>${nf(g, 0)} % pro Jahr</b> wachsen, ohne dass der Kurs steigt. Analysten erwarten für das nächste Jahr ${x.epsG2 == null ? 'keine Angabe' : nf(x.epsG2, 0) + ' %'}. ${x.epsG2 != null && x.epsG2 > g * 1.5 ? 'Die Hürde ist tiefer als die Erwartung.' : 'Die Hürde ist anspruchsvoll.'}`;
  }
  function etfWeight(id) { const g = genius(), B = basis(), D = fund.durchblick; let chf = 0, w = 0; const a = D[g.p.em].top.find((r) => r[1] === id); if (a) { chf += (B * g.welt / 100) * a[2] / 100; w = a[2]; } const c = D.ch.top.find((r) => r[1] === id); if (c) chf += (B * g.ch / 100) * c[2] / 100; return { chf, w }; }
  function contra(t, i) {
    const d = dossiers[t], idea = d.ideas[i], x = d.rk[i], out = [];
    if (!idea.lite && idea.con) out.push([9, idea.con]);
    if (x) {
      const g = peg(x), bs = Math.round(buyShare(x)), n = x.sb + x.buy + x.hold + x.sell, same = picksOf('wette', 'vor').filter((b) => b.t === t && b.i !== i).length, ew = etfWeight(i);
      if (x.fpe == null) out.push([8, 'Die Firma schreibt keinen Gewinn. Du kaufst keine Erträge, sondern eine Hoffnung.']);
      else if (g > 2) out.push([7, `Teuer: erwartetes KGV ${nf(x.fpe, 1)} bei ${x.epsG2 <= 0 ? 'sinkendem Gewinn' : nf(x.epsG2, 0) + ' % Gewinnwachstum'}.`]);
      if (RISK[x.risk] === 4) out.push([8, 'Risiko sehr hoch: Rechne damit, dass diese Position auf null fallen kann.']);
      if (x.below >= 40) out.push([7, `Der Kurs steht ${x.below} % unter dem Jahreshoch. Der Markt sieht etwas, das gegen den Titel spricht. Weisst du, was es ist?`]);
      if (x.heat >= 75) out.push([7, 'Der Kurs steht nahe am Jahreshoch. Du kaufst nach dem Anstieg, nicht davor.']);
      if (bs >= 85 && n > 5) out.push([6, `${bs} % der Analysten raten zum Kauf. Wenn fast alle derselben Meinung sind, steckt sie im Kurs. Was weisst du, das sie nicht wissen?`]);
      if (n <= 5) out.push([6, `Nur ${n} Analysten verfolgen den Titel. Kursziel und Schätzungen sind wenig belastbar.`]);
      if (ew.chf > 0) out.push([6, `Du besitzt den Titel schon: Über deine ETF hältst du nach Plan rund ${chf(ew.chf)} davon. Die Wette käme obendrauf.`]);
      if (same >= 2) out.push([6, `Du hast bereits ${same} Wetten im selben Thema. Sie steigen und fallen gemeinsam.`]);
      if (x.purity <= 2) out.push([5, 'Der Themenbezug ist schwach. Du kaufst vor allem das angestammte Geschäft, nicht das Thema.']);
      if (x.upside < 10) out.push([5, `Selbst die Analysten sehen kaum Potenzial: Ihr mittleres Kursziel liegt ${nf(Math.abs(x.upside), 0)} % ${x.upside < 0 ? 'unter' : 'über'} dem Kurs.`]);
    }
    out.push([1, 'Die meisten Einzeltitel schneiden auf lange Sicht schlechter ab als der breite Markt. Die Beweislast liegt bei der Wette, nicht beim ETF. (Befund aus der Forschung, hier nicht verlinkt.)']);
    return out.sort((a, b) => b[0] - a[0]).slice(0, 3).map((r) => r[1]);
  }
  function advocatus(k) {
    const [t, i] = k.split('/'), d = dossiers[t], idea = d.ideas[i], x = d.rk[i];
    dlg.innerHTML = `<div class="dl"><div class="kicker">Advocatus Diaboli</div><h2>Bevor du auf ${esc(idea.name)} wettest</h2><p class="sub">Die drei stärksten Gegenargumente. Wenn du sie nicht entkräften kannst, ist es keine Wette, sondern ein Wunsch.</p>
      <ol class="contra">${contra(t, i).map((c) => `<li>${esc(c)}</li>`).join('')}</ol>
      <h3>Was steckt schon im Preis?</h3><p>${implied(x)}</p>
      <h3>Pre-Mortem</h3><p class="sub">Stell dir vor, es ist Dezember ${new Date().getFullYear() + 2} und diese Wette ist gescheitert. Was ist passiert?</p><textarea id="pm" rows="3" placeholder="Der wahrscheinlichste Grund für das Scheitern, in deinen Worten."></textarea>
      <h3 style="margin-top:14px">Wie sicher bist du?</h3><p class="sub">Dass der Titel in zwei Jahren besser abschneidet als dein Welt-ETF. Die App misst später, ob deine Sicherheit berechtigt war.</p><select id="prob">${[50, 60, 70, 80, 90].map((v) => `<option value="${v}"${v === 60 ? ' selected' : ''}>${v} %${v === 50 ? ' (Münzwurf)' : ''}</option>`).join('')}</select>
      <p class="sub" style="margin-top:14px"><b>Schlaf-drüber-Regel.</b> Die Wette wird vorgemerkt. Bestätigen kannst du sie frühestens in 48 Stunden. Wer warten muss, kauft seltener aus einer Laune heraus.</p><p id="aerr" class="sub" style="color:var(--bad)"></p></div>
      <div class="act"><button class="btn pri" data-commit="${esc(k)}">Vormerken</button><button class="btn" data-idea="${esc(k)}" style="margin-left:auto">Zurück</button></div>`;
    dlg.scrollTop = 0;
  }
  // Thesen-Wächter: prüft jede Wette bei jedem Öffnen
  function watch(b) {
    const { p, x } = b, m = []; let lvl = 0; const up = (l, t) => { lvl = Math.max(lvl, l); m.push(t); };
    if (p.review && p.review.v === 'gebrochen') up(2, `Du hast die These am ${date(p.review.d)} als gebrochen markiert.`);
    if (p.review && p.review.v === 'wackelt') up(1, `Du hast die These am ${date(p.review.d)} als wacklig markiert.`);
    if (p.now && p.price) { const r = (p.now / p.price - 1) * 100; if (r <= -50) up(2, `Kurs ${nf(-r, 0)} % unter dem Stand beim Entscheid.`); else if (r <= -25) up(1, `Kurs ${nf(-r, 0)} % unter dem Stand beim Entscheid.`); }
    if (x && p.tgt && x.target < p.tgt * 0.9) up(1, `Analysten haben das Kursziel seit deinem Entscheid um ${nf((1 - x.target / p.tgt) * 100, 0)} % gesenkt.`);
    if (x && p.buy != null && buyShare(x) < p.buy - 15) up(1, `Der Anteil der Kaufempfehlungen ist von ${p.buy} % auf ${Math.round(buyShare(x))} % gefallen.`);
    if (x && p.sc != null && x.s.total < p.sc - 15) up(1, `Die Punktzahl ist von ${p.sc} auf ${x.s.total} gefallen.`);
    const due = days((p.review && p.review.d) || p.date) >= 30; if (due) m.push('Prüfung fällig: Gilt deine These noch?');
    return { lvl, m, due };
  }
  const LAMP = ['<span class="lamp g"></span>These hält', '<span class="lamp y"></span>These wackelt', '<span class="lamp r"></span>These gebrochen'];

  /* ---------- Meine Wetten ---------- */
  function wetten(mode) {
    const bets = picksOf('wette'), vor = picksOf('vor'), wl = picksOf('watch');
    const head = (b) => `<div class="bet"><div><b>${esc(b.idea.name)}</b> <span class="pill">${STN[stationOf(b.p)]}</span><div class="sub">${esc(b.idea.tick)} · ${esc(b.d.title)}${b.p.date ? ' · seit ' + date(b.p.date) : ''}${b.p.price ? ` · Kurs beim Entscheid ${nf(b.p.price, b.p.price < 1000 ? 2 : 0)} ${esc(b.p.cur)}` : ''}${b.p.prob ? ` · Sicherheit ${b.p.prob} %` : ''}</div></div><button class="btn sm" data-idea="${esc(b.k)}">Karte</button></div>`;
    const row = (b) => { const w = watch(b); return `<div class="card" style="margin-bottom:12px">${head(b)}
      <div class="wbox l${w.lvl}"><b>${LAMP[w.lvl]}</b>${w.m.length ? `<ul>${w.m.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : '<div class="sub">Kein Warnsignal.</div>'}<div class="sub" style="margin:6px 0">Ich liege falsch, wenn: ${esc(b.idea.lite ? (b.p.pre || 'noch nicht festgelegt') : b.idea.exit)}</div><div class="rev">${[['haelt', 'Hält'], ['wackelt', 'Wackelt'], ['gebrochen', 'Gebrochen']].map(([v, l]) => `<button class="btn sm${b.p.review && b.p.review.v === v ? ' sel' : ''}" data-rev="${v}" data-key="${esc(b.k)}">${l}</button>`).join('')}</div></div>
      ${b.p.pre ? `<p class="sub" style="margin:10px 0 0"><b>Mein Pre-Mortem:</b> ${esc(b.p.pre)}</p>` : ''}${b.idea.lite ? '' : `<p style="margin:10px 0 0"><span class="sub">Nächster Prüfstein:</span> ${esc(b.idea.next)}</p>`}
      <label class="field" style="margin-top:10px">Mein Grund, in einem Satz (Tagebuch)<textarea data-note="${esc(b.k)}" rows="2" placeholder="Warum glaube ich daran?">${esc(b.p.note || '')}</textarea></label></div>`; };
    const amp = (b) => { const x = b.d.rk[b.i], usedNow = picksOf('wette').reduce((a, z) => a + limitPct(z.idea), 0); const L = [[Date.now() >= b.p.until, 'Bedenkzeit von 48 Stunden ist um'], [usedNow + limitPct(b.idea) <= +state.targets.sat, 'Passt in deinen Rahmen für eigene Ideen'], [(+state.amounts.core || 0) > 0, 'Die Basis ist zuerst angelegt'], [!x || x.heat == null || x.heat < 85, 'Kurs steht nicht am Jahreshoch']]; const ok = L.filter((l) => l[0]).length; return `<div class="amp"><b>Einstiegs-Ampel: ${ok} von 4 grün</b>${L.map(([g, l]) => `<div><span class="lamp ${g ? 'g' : 'r'}"></span>${l}</div>`).join('')}<div class="sub">${ok === 4 ? 'Du darfst. Du musst nicht.' : 'Die Ampel prüft deine eigenen Regeln. Den richtigen Zeitpunkt am Markt kennt niemand.'}</div></div>`; };
    const vrow = (b) => { const ready = Date.now() >= b.p.until; return `<div class="card" style="margin-bottom:12px">${head(b)}${amp(b)}<p class="sub" style="margin:10px 0"><b>Mein Pre-Mortem:</b> ${esc(b.p.pre)}</p><p style="margin:0 0 10px">${ready ? '<b>Die Bedenkzeit ist um.</b> Gilt dein Entscheid noch?' : `Bedenkzeit bis <b>${new Date(b.p.until).toLocaleString('de-CH', { weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' })}</b>.`}</p><button class="btn pri sm" data-confirm="${esc(b.k)}"${ready ? '' : ' disabled'}>Wette bestätigen</button> <button class="btn sm" data-drop="${esc(b.k)}">Verwerfen</button></div>`; };
    const wrow = (b) => `<div class="card" style="margin-bottom:12px">${head(b)}</div>`;
    const used = bets.reduce((a, b) => a + limitPct(b.idea), 0), room = state.targets.sat;
    if (mode === 'merken') return `${vor.length ? `<section class="block"><h2>Vorgemerkt, in Bedenkzeit</h2>${vor.map(vrow).join('')}</section>` : ''}<section class="block"><h2>Gemerkt</h2>${wl.length ? wl.map(wrow).join('') : '<div class="card"><p style="margin:0">Noch nichts gemerkt. Tippe im Schritt Auswählen bei einem Titel auf «Beobachten».</p></div>'}</section>`;
    if (mode === 'wache') return bets.length ? `<section class="block"><h2>Stimmen meine Thesen noch?</h2><p class="lead">Jede Wette hat ein Kriterium, wann du falsch liegst. Der Wächter prüft es bei jedem Öffnen.</p>${bets.map(row).join('')}<div class="card"><h3>Dein Rahmen</h3><p class="sub">Wenn du jede Wette bis zur Grenze füllst, bindest du ${used} % deines Vermögens (${chf((basis() * used) / 100)}). Vorgesehen sind ${room} % für eigene Ideen.${used > room ? ' <b style="color:var(--bad)">Das ist mehr als vorgesehen.</b>' : ''}</p><div class="bar"><i style="width:${Math.min(100, (used / room) * 100)}%"></i></div></div></section>` : `<div class="card"><span class="lamp g"></span><b>Nichts zu überwachen.</b><p class="sub" style="margin-bottom:0">Du hast noch keine bestätigte Wette. Sobald du eine hast, prüft der Wächter hier deine Thesen.</p></div>`;
    return `<div class="kicker">Meine Wetten</div><h1>Woran ich glaube</h1><p class="lead">Jede Wette hat ein Kriterium, wann du falsch liegst. Der Thesen-Wächter prüft es bei jedem Öffnen. Gekauft und verkauft wird von dir selbst bei Saxo.</p>
    ${vor.length ? `<section class="block"><h2>Vorgemerkt</h2>${vor.map(vrow).join('')}</section>` : ''}
    ${bets.length ? bets.map(row).join('') + `<div class="card"><h3>Dein Rahmen</h3><p class="sub">Wenn du jede Wette bis zur Grenze füllst, bindest du ${used} % deines Vermögens (${chf((basis() * used) / 100)}). Vorgesehen sind ${room} % für eigene Ideen.${used > room ? ' <b style="color:var(--bad)">Das ist mehr als vorgesehen.</b>' : ''}</p><div class="bar"><i style="width:${Math.min(100, (used / room) * 100)}%"></i></div></div>` : `<div class="card"><p style="margin:0">${vor.length ? 'Noch keine bestätigte Wette.' : 'Noch keine Wette. Lies ein Thema und entscheide bei jeder Firma: Wette, beobachten oder passt nicht.'}</p><p style="margin-bottom:0"><button class="btn pri" data-go="radar">Themen ansehen</button></p></div>`}
    <section class="block"><h2>Beobachtungsliste</h2>${wl.length ? wl.map(wrow).join('') : '<p class="sub">Leer.</p>'}</section>
    <p class="sub">Der Wächter prüft bei jedem Öffnen. Signale aus Kennzahlen (Kursziel, Kaufempfehlungen, Punkte) erscheinen erst, wenn die Dossiers aufgefrischt werden. Den aktuellen Kurs trägst du im Cockpit ein.</p>`;
  }

  /* ---------- Cockpit ---------- */
  function score() {
    const B0 = +state.bench || 0;
    const rows = picksOf('wette', 'watch', 'nein').filter((b) => b.p.price).map((b) => { const p = b.p, ok = p.now > 0 && p.b0 > 0 && B0 > 0; const ret = ok ? (p.now / p.price - 1) * 100 - (p.status === 'wette' ? 0.5 : 0) : null, bm = ok ? (B0 / p.b0 - 1) * 100 : null; return { ...b, ret, bm, ex: ok ? ret - bm : null }; });
    const done = (st) => rows.filter((r) => r.p.status === st && r.ex != null);
    const w = done('wette'), n = done('nein'), cal = w.filter((r) => r.p.prob);
    return { rows, w, n, hit: w.length ? (w.filter((r) => r.ex > 0).length / w.length) * 100 : null, avg: w.length ? w.reduce((a, r) => a + r.ex, 0) / w.length : null, missed: n.filter((r) => r.ex > 0), cal, said: cal.length ? cal.reduce((a, r) => a + r.p.prob, 0) / cal.length : null, was: cal.length ? (cal.filter((r) => r.ex > 0).length / cal.length) * 100 : null, brier: cal.length ? cal.reduce((a, r) => a + Math.pow(r.p.prob / 100 - (r.ex > 0 ? 1 : 0), 2), 0) / cal.length : null };
  }
  function mirror() {
    const b = picksOf('wette', 'vor'), out = [], n = b.length; if (!n) return { n, out };
    const sh = (f) => Math.round((b.filter(f).length / n) * 100);
    const hot = sh((r) => r.p.heat != null && r.p.heat >= 60), cold = sh((r) => r.p.heat != null && r.p.heat <= 25), wild = sh((r) => r.x && RISK[r.x.risk] === 4), noNote = sh((r) => !r.p.note), sure = b.filter((r) => r.p.prob).reduce((a, r) => a + r.p.prob, 0) / (b.filter((r) => r.p.prob).length || 1);
    const byT = {}; b.forEach((r) => { byT[r.d.title] = (byT[r.d.title] || 0) + 1; }); const top = Object.entries(byT).sort((a, c) => c[1] - a[1])[0];
    if (hot >= 50) out.push(['warn', 'Du kaufst nach dem Anstieg', `${hot} % deiner Wetten standen beim Entscheid im oberen Bereich ihres Jahresbandes. Das ist das klassische Muster, Gewinnern nachzulaufen.`]);
    if (cold >= 50) out.push(['warn', 'Du greifst nach fallenden Messern', `${cold} % deiner Wetten standen beim Entscheid im untersten Viertel ihres Jahresbandes. Gefallen heisst nicht günstig.`]);
    if (n >= 3 && top[1] / n >= 0.6) out.push(['warn', 'Klumpen in einem Thema', `${top[1]} von ${n} Wetten liegen im Thema «${top[0]}». Sie steigen und fallen gemeinsam.`]);
    if (wild >= 40) out.push(['warn', 'Viele Lose', `${wild} % deiner Wetten haben sehr hohes Risiko. Das sind Lose, keine Anlagen.`]);
    if (sure >= 75) out.push(['warn', 'Sehr selbstsicher', `Im Schnitt gibst du dir ${Math.round(sure)} % Sicherheit. Profis treffen bei Einzeltiteln selten mehr als 55 bis 60 %. Diese Vergleichszahl ist eine Faustregel, kein belegter Wert.`]);
    if (noNote >= 50) out.push(['info', 'Wenig Begründung', `Bei ${noNote} % deiner Wetten fehlt der Grund im Tagebuch. Ohne Notiz kannst du später nicht prüfen, ob du aus dem richtigen Grund recht hattest.`]);
    if ((state.undo || 0) >= 3) out.push(['info', 'Häufige Meinungswechsel', `Du hast ${state.undo} Entscheide wieder zurückgenommen.`]);
    if (n > 20) out.push(['warn', 'Zu viele Wetten', `${n} Wetten sind mehr als die 10 bis 20, die du dir vorgenommen hast.`]);
    if (!out.length) out.push(['ok', 'Kein auffälliges Muster', `${n} ${n === 1 ? 'Wette' : 'Wetten'} ausgewertet. Je mehr Entscheide, desto aussagekräftiger.`]);
    return { n, out };
  }
  function simRows() {
    const B = basis(), tg = state.targets, ch = clip(+state.split.ch || 0, 0, 100);
    const w = { welt: (tg.core * (100 - ch)) / 100, ch: (tg.core * ch) / 100, ideen: +tg.sat, gold: +tg.gold };
    return fund.sim.map((s) => { const loss = Object.keys(w).reduce((a, k) => a + (w[k] * (s.s[k] || 0)) / 100, 0); return { ...s, loss, chf: (B * loss) / 100 }; });
  }
  const TAXV = { ja: 'erfüllt', nein: 'nicht erfüllt', '': 'offen' };
  function taxState() { const a = fund.steuer.map(([k]) => (state.tax || {})[k] || ''); return a.includes('nein') ? 1 : a.includes('') ? 0 : 2; }
  function decision() {
    const b = picksOf('wette').map((r) => ({ r, w: watch(r) })), vor = picksOf('vor').filter((r) => Date.now() >= r.p.until), tot = total();
    const red = b.find((z) => z.w.lvl === 2), yel = b.find((z) => z.w.lvl === 1), due = b.find((z) => z.w.due);
    const gaps = BUCKETS.map(([k, n]) => ({ n, gap: tot ? +state.targets[k] - ((+state.amounts[k] || 0) / tot) * 100 : 0 })).sort((a, c) => Math.abs(c.gap) - Math.abs(a.gap))[0];
    if (red) return [`Verkaufen oder begründen: ${red.r.idea.name}`, 'Die These gilt als gebrochen. Entweder du verkaufst, oder du schreibst auf, warum sie doch noch gilt.', 'kontrollieren'];
    if (vor.length) return [`Bestätigen oder verwerfen: ${vor[0].idea.name}`, 'Die Bedenkzeit ist um.', 'investieren-merken'];
    if (tot && Math.abs(gaps.gap) > 5) return [`Abgleichen: ${gaps.n}`, `${gaps.n} liegt ${nf(Math.abs(gaps.gap), 0)} Prozentpunkte ${gaps.gap > 0 ? 'unter' : 'über'} dem Ziel. Die nächste Einzahlung gehört dorthin.`, 'kontrollieren-balancing'];
    if (yel) return [`Prüfen: ${yel.r.idea.name}`, yel.w.m[0], 'kontrollieren'];
    if (due) return [`Prüfen: ${due.r.idea.name}`, 'Die letzte Prüfung liegt mehr als 30 Tage zurück. Gilt deine These noch?', 'kontrollieren'];
    if (!tot) return ['Die erste Rate anlegen', `Dein Depot ist leer. Laut deinem Plan gehört die erste von ${genius().months} Monatsraten in den Basisplan.`, 'investieren-einsteigen'];
    if (!ritual().done) return ['Monatsritual machen', 'Zehn Minuten, vier Haken. Danach ist für diesen Monat alles erledigt.', 'brief'];
    return ['Nichts tun', 'Kein Entscheid ist fällig. Das ist in den meisten Monaten die richtige Antwort.', ''];
  }
  function brief() {
    const g = genius(), tot = total(), b = picksOf('wette').map((r) => watch(r)), bad = b.filter((w) => w.lvl > 0).length, dec = decision(), sc = score();
    const far = BUCKETS.filter(([k]) => tot && Math.abs(+state.targets[k] - ((+state.amounts[k] || 0) / tot) * 100) > 5).length;
    const lamp = !tot ? ['y', 'Noch nicht gestartet', 'Der Plan steht, das Depot ist leer.'] : far || bad ? ['y', 'Teilweise auf Kurs', `${far ? far + ' Töpfe ausserhalb der Bandbreite. ' : ''}${bad ? bad + ' Wetten mit Warnsignal.' : ''}`] : ['g', 'Auf Kurs', 'Aufteilung im Rahmen, keine Wette mit Warnsignal.'];
    const hard = fund.lage.slice().sort((a, c) => c.level - a.level)[0], mine = picksOf('wette', 'vor', 'watch').map((r) => r.t);
    const nws = Object.values(dossiers).filter((d) => mine.includes(d.id)).concat(Object.values(dossiers)).map((d) => (d.news || [])[0] && { ...d.news[0], d }).filter(Boolean)[0];
    return `<div class="brief"><div class="kicker">Monatsbrief · ${new Date().toLocaleDateString('de-CH', { month: 'long', year: 'numeric' })}</div><h1><span class="lamp ${lamp[0]} big"></span>${lamp[1]}</h1><p class="lead">${esc(lamp[2])}</p>
    <h2>Drei Dinge</h2><div class="three">
      <div class="card"><div class="num">1</div><div><b>Die Lage: ${esc(hard.name)} ist der grösste Gegenwind</b><div class="sub">${esc(hard.verdict)}. ${esc(hard.facts[0][0])} Der Lagewert steht bei ${Math.round(g.stress)} von 100.</div></div></div>
      <div class="card"><div class="num">2</div><div><b>Deine Wetten: ${b.length ? `${b.length - bad} von ${b.length} ohne Warnsignal` : 'noch keine'}</b><div class="sub">${sc.hit == null ? 'Für eine Trefferquote fehlen noch aktuelle Kurse. Trag sie im Cockpit ein.' : `Trefferquote gegen den Welt-ETF: ${nf(sc.hit, 0)} %, im Schnitt ${sc.avg > 0 ? '+' : ''}${nf(sc.avg, 1)} Prozentpunkte.`}</div></div></div>
      <div class="card"><div class="num">3</div><div><b>${nws ? esc(nws.title) : 'Keine Meldung'}</b><div class="sub">${nws ? esc(nws.text) + ' <span class="pill">' + esc(nws.d.title) + '</span>' : ''}</div></div></div></div>
    <h2 style="margin-top:22px">Eine Entscheidung</h2><div class="card dec"><b>${esc(dec[0])}</b><p style="margin:6px 0 10px">${esc(dec[1])}</p><button class="btn pri sm noprint" data-go="${dec[2]}">Dorthin</button></div>
    <p class="asof" style="margin-top:14px">Erstellt am ${date(new Date())} aus deinen Einträgen und den Dossiers mit Stand ${date(fund.asOf)}.</p></div>`;
  }
  const ym = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  const RIT = [['lage', 'Lage gelesen', 'Die drei Dinge oben', ''], ['wetten', 'Wetten geprüft', 'Stimmen meine Thesen noch?', 'kontrollieren'], ['plan', 'Aufteilung geprüft', 'Bin ich noch im Plan?', 'kontrollieren-balancing'], ['entscheid', 'Entscheid getroffen', 'Auch «nichts tun» ist ein Entscheid', '']];
  function ritual() {
    const now = new Date(), cur = ym(now), r = state.ritual || {}, done = (r.months || []).includes(cur);
    let streak = 0; const d = new Date(now.getFullYear(), now.getMonth(), 1); if (!done) d.setMonth(d.getMonth() - 1);
    while ((r.months || []).includes(ym(d))) { streak++; d.setMonth(d.getMonth() - 1); }
    return { cur, done, streak, ticks: r.ym === cur ? r.ticks || [] : [], label: now.toLocaleDateString('de-CH', { month: 'long' }) };
  }
  function briefPage() {
    const rt = ritual(), all = RIT.every(([k]) => rt.ticks.includes(k));
    return `${brief()}<div class="card ritbox noprint"><h2 style="margin-top:0">Zehn-Minuten-Ritual</h2><p class="sub">Einmal im Monat, vier Haken. Mehr braucht es in den meisten Monaten nicht.${rt.streak ? ` <b>Serie: ${rt.streak} ${rt.streak === 1 ? 'Monat' : 'Monate'} in Folge.</b>` : ''}</p>${RIT.map(([k, l, t, to]) => `<label class="tick"><input type="checkbox" data-rit="${k}"${rt.done || rt.ticks.includes(k) ? ' checked' : ''}${rt.done ? ' disabled' : ''}><span><b>${l}</b><small>${t}</small></span>${to && !rt.done ? `<button class="btn sm" data-go="${to}">Öffnen</button>` : ''}</label>`).join('')}${rt.done ? `<p style="margin-bottom:0"><span class="lamp g"></span><b>Für ${rt.label} erledigt.</b> Bis nächsten Monat.</p>` : `<button class="btn pri" data-ritdone${all ? '' : ' disabled'}>Für ${rt.label} abschliessen</button>`}</div><p class="noprint"><button class="btn" data-print>Drucken oder als PDF sichern</button> <button class="btn" data-go="kontrollieren">Zu Kontrollieren</button></p>`;
  }
  function cockpit() {
    const sc = score(), g = genius(), B = basis(), D = fund.durchblick, W = D[g.p.em], mine = picksOf('wette', 'vor', 'watch'), mr = mirror(), tx = taxState(), dec = decision();
    const pcs = (v) => (v == null ? '<span class="sub">offen</span>' : `<b style="color:${v > 0 ? 'var(--ok)' : 'var(--bad)'}">${v > 0 ? '+' : ''}${nf(v, 1)}</b>`);
    const ST = { wette: 'Wette', watch: 'Beobachtet', nein: 'Verworfen' };
    const weltChf = (B * g.welt) / 100, chChf = (B * g.ch) / 100, sumTop = W.top.reduce((a, r) => a + r[2], 0);
    const dup = mine.map((r) => ({ r, ew: etfWeight(r.i) })).filter((z) => z.ew.chf > 0);
    const young = picksOf('wette').map((r) => days(r.p.date)).sort((a, c) => a - c)[0];
    return `<div class="kicker">Cockpit</div><h1>Entscheiden statt sammeln</h1>
    <div class="card dec" style="margin-bottom:8px"><div class="sub">Diesen Monat</div><b>${esc(dec[0])}</b><p style="margin:6px 0 10px">${esc(dec[1])}</p><button class="btn pri sm" data-go="brief">Monatsbrief lesen</button></div>
    <div class="chap"><a href="#c1" data-jump="c1">1 Scoreboard</a><a href="#c2" data-jump="c2">2 Durchblick</a><a href="#c3" data-jump="c3">3 Szenarien</a><a href="#c4" data-jump="c4">4 Verhaltens-Spiegel</a><a href="#c5" data-jump="c5">5 Steuer-Ampel</a></div>
    <section class="block" id="c1"><h2>1. Ehrliches Scoreboard</h2><p class="lead">Jeder Entscheid gegen den Welt-ETF, nach Kosten. Auch was du verworfen hast, läuft mit.</p>
      <div class="stats"><div class="card stat"><b>${sc.hit == null ? '–' : nf(sc.hit, 0) + ' %'}</b><span>Trefferquote deiner Wetten (${sc.w.length} ausgewertet)</span></div><div class="card stat"><b>${sc.avg == null ? '–' : (sc.avg > 0 ? '+' : '') + nf(sc.avg, 1)}</b><span>Prozentpunkte gegenüber dem Welt-ETF, im Schnitt</span></div><div class="card stat"><b>${sc.n.length ? sc.missed.length + ' von ' + sc.n.length : '–'}</b><span>verworfene Ideen, die den Markt geschlagen hätten</span></div></div>
      <div class="card" style="margin-top:14px"><label class="field" style="max-width:260px">Kurs deines Welt-ETF heute<input type="number" min="0" step="0.01" data-bench value="${+state.bench || ''}" placeholder="z. B. 128.40"></label><p class="sub">Einmal eintragen, bevor du Entscheide triffst. Die App merkt sich den Stand bei jedem Entscheid.</p>
      ${sc.rows.length ? `<div class="rkwrap"><table class="rk sb"><thead><tr><th>Titel</th><th>Entscheid</th><th>Kurs damals</th><th>Kurs heute</th><th>Welt-ETF damals</th><th>Titel %</th><th>Welt-ETF %</th><th>Differenz</th></tr></thead><tbody>${sc.rows.map((r) => `<tr><td><button class="lnk" data-idea="${esc(r.k)}">${esc(r.idea.name)}</button><div class="sub">${date(r.p.date)}</div></td><td>${ST[r.p.status]}${r.p.prob ? `<div class="sub">${r.p.prob} % sicher</div>` : ''}</td><td>${nf(r.p.price, r.p.price < 1000 ? 2 : 0)} ${esc(r.p.cur)}</td><td><input type="number" min="0" step="0.01" data-now="${esc(r.k)}" value="${r.p.now || ''}"></td><td><input type="number" min="0" step="0.01" data-b0="${esc(r.k)}" value="${r.p.b0 || ''}"></td><td>${pcs(r.ret)}</td><td>${pcs(r.bm)}</td><td>${pcs(r.ex)}${r.ex != null && r.p.status === 'nein' ? `<div class="sub">${r.ex > 0 ? 'verpasst' : 'zu Recht verworfen'}</div>` : ''}</td></tr>`).join('')}</tbody></table></div>` : '<p class="sub">Noch kein Entscheid mit Kurs. Markiere im Thema Titel als Wette, beobachtet oder passt nicht.</p>'}
      <h3 style="margin-top:16px">Kalibrierung: Bist du so gut, wie du glaubst?</h3>${sc.cal.length ? `<p>Du hast dir im Schnitt <b>${nf(sc.said, 0)} %</b> Sicherheit gegeben und lagst in <b>${nf(sc.was, 0)} %</b> der Fälle richtig. ${sc.said - sc.was > 10 ? 'Du überschätzt dich.' : sc.was - sc.said > 10 ? 'Du unterschätzt dich.' : 'Das passt zusammen.'} Brier-Wert: <b>${nf(sc.brier, 2)}</b> <span class="sub">(0 ist perfekt, 0.25 entspricht einem Münzwurf)</span>.${sc.cal.length < 5 ? ' <span class="sub">Ab etwa zehn Wetten wird das aussagekräftig.</span>' : ''}</p>` : '<p class="sub">Erscheint, sobald Wetten mit Sicherheitsangabe und aktuellem Kurs vorliegen.</p>'}
      <p class="sub" style="margin-bottom:0">${KIND.einschaetzung} Vereinfachungen: Kurse in der Währung des Titels, ohne Währungseffekt und ohne Dividenden. Bei Wetten sind 0.5 % für Kauf und Verkauf abgezogen (Annahme). Ein Vergleich mit einem Themen-ETF fehlt noch.</p></div></section>
    <section class="block" id="c2"><h2>2. Durchblick-Analyse</h2><p class="lead">Was steckt wirklich in deinem Basisplan, und wo kaufst du doppelt?</p>
      ${dup.length ? `<div class="card" style="margin-bottom:14px;border-color:var(--warn)"><h3>Du kaufst doppelt</h3><table>${dup.map(({ r, ew }) => { const lim = (B * limitPct(r.idea)) / 100; return `<tr><td><b>${esc(r.idea.name)}</b><div class="sub">über ETF ${chf(ew.chf)}, als ${r.p.status === 'watch' ? 'mögliche ' : ''}Wette bis ${chf(lim)}</div></td><td><b>${chf(ew.chf + lim)}</b><div class="sub">${nf(((ew.chf + lim) / B) * 100, 1)} % deines Vermögens</div></td></tr>`; }).join('')}</table></div>` : ''}
      <div class="card"><h3>${esc(W.fund)}: die grössten Positionen</h3><p class="sub">${W.n} Firmen, aber die zehn grössten Aktien machen ${nf(sumTop, 0)} % aus. Bei ${chf(weltChf)} im Welt-ETF sind das ${chf((weltChf * sumTop) / 100)}.</p><table>${W.top.map(([n, id, w]) => `<tr><td>${esc(n)}${id && mine.some((r) => r.i === id) ? ' <span class="pill wette">auch auf deiner Liste</span>' : ''}</td><td><b>${nf(w, 2)} %</b> <span class="sub">${chf((weltChf * w) / 100)}</span></td></tr>`).join('')}</table><p class="sub" style="margin-bottom:0">${KIND.fakt} ${src(fund, W.source)}, Stand ${date(W.asOf)}.</p></div>
      ${g.ch ? `<div class="card" style="margin-top:14px"><h3>${esc(D.ch.fund)}: die grössten Positionen</h3><p class="sub">Roche, Novartis und Nestlé machen zusammen ${nf(D.ch.top.slice(0, 3).reduce((a, r) => a + r[2], 0), 0)} % aus. Dein Schweiz-Anteil ist vor allem eine Wette auf Pharma und Nahrungsmittel.</p><table>${D.ch.top.slice(0, 6).map(([n, id, w]) => `<tr><td>${esc(n)}${id && mine.some((r) => r.i === id) ? ' <span class="pill wette">auch auf deiner Liste</span>' : ''}</td><td><b>${nf(w, 2)} %</b> <span class="sub">${chf((chChf * w) / 100)}</span></td></tr>`).join('')}</table><p class="sub" style="margin-bottom:0">${KIND.fakt} ${src(fund, D.ch.source)}, Stand ${date(D.ch.asOf)}.</p></div>` : ''}</section>
    <section class="block" id="c3"><h2>3. Szenario-Simulator</h2><p class="lead">Fünf Schocks, gerechnet auf deine Zielaufteilung und ${chf(B)}.</p><div class="card"><table>${simRows().map((s) => `<tr><td><b>${esc(s.name)}</b><div class="sub">${esc(s.text)}</div><div class="sub">Welt ${s.s.welt} %, Schweiz ${s.s.ch} %, eigene Ideen ${s.s.ideen} %, Gold ${s.s.gold > 0 ? '+' : ''}${s.s.gold} %. ${esc(s.anchor)}</div></td><td><b style="color:${Math.abs(s.loss) > +state.profile.tol ? 'var(--bad)' : 'var(--ink)'}">${nf(s.loss, 0)} %</b><div class="sub nw">${chf(s.chf)}</div></td></tr>`).join('')}</table><p class="sub" style="margin-bottom:0">${KIND.einschaetzung} Alle Prozentwerte je Baustein sind Annahmen, keine Prognosen. Sie zeigen die Grössenordnung, nicht den Betrag. Rot heisst: mehr als die ${+state.profile.tol} %, die du aushalten willst. Liquidität bleibt in jedem Szenario stabil.</p></div></section>
    <section class="block" id="c4"><h2>4. Verhaltens-Spiegel</h2><p class="lead">Dein grösster Gegner ist nicht der Markt. Die App wertet deine eigenen Muster aus.</p>${mr.n ? mr.out.map(([c, t, x]) => `<div class="card mir ${c}" style="margin-bottom:12px"><b>${esc(t)}</b><div class="sub">${esc(x)}</div></div>`).join('') : '<p class="sub">Erscheint, sobald du Wetten hast.</p>'}</section>
    <section class="block" id="c5"><h2>5. Steuer-Ampel</h2><p class="lead">Kursgewinne sind für Private steuerfrei, solange du nicht als gewerbsmässiger Händler giltst. Sind alle Kriterien erfüllt, bist du auf der sicheren Seite.</p><div class="card"><p style="margin-top:0"><b>${['<span class="lamp y"></span>Noch nicht vollständig beantwortet', '<span class="lamp y"></span>Mindestens ein Kriterium ist nicht erfüllt', '<span class="lamp g"></span>Alle Kriterien erfüllt'][tx]}</b>${tx === 1 ? ' <span class="sub">Das heisst nicht automatisch gewerbsmässig. Das Steueramt beurteilt dann den Einzelfall. Sprich mit einer Steuerfachperson.</span>' : ''}</p>
      <table>${fund.steuer.map(([k, n, t, hint]) => `<tr><td><b>${esc(n)}</b><div class="sub">${esc(t)} ${esc(hint)}${k === 'hold' && young != null ? ` Deine jüngste Wette ist ${young} Tage alt.` : ''}</div></td><td><select data-tax="${k}">${Object.entries(TAXV).map(([v, l]) => `<option value="${v}"${((state.tax || {})[k] || '') === v ? ' selected' : ''}>${l}</option>`).join('')}</select></td></tr>`).join('')}</table>
      <p class="sub" style="margin-bottom:0">${KIND.fakt} Kriterien nach ${src(fund, 'tg')} und ${src(fund, 'fin')}. Die Thurgauer Praxis nennt als sechstes Kriterium, dass die Anlagen allen Anlegern offenstehen. Das ist bei börsenkotierten Titeln gegeben. Massgebend ist die Praxis deines Wohnkantons. Die App ersetzt keine Steuerberatung.</p></div></section>`;
  }

  /* ---------- Suche über alles ---------- */
  const PLACES = [['Themen und Lage', 'Inspirieren', ''], ['Titel auswählen, Rangliste', 'Investieren', 'investieren-auswaehlen'], ['Merkliste, Vorgemerkt, Bedenkzeit', 'Investieren', 'investieren-merken'], ['Aufteilung, Profil, Basisplan, ETF', 'Investieren', 'investieren-aufteilen'], ['Einstieg in Raten, Tranchen', 'Investieren', 'investieren-einsteigen'], ['Simulator, Zeitreise, Stresstest, Rückkehrzeit, Szenarien', 'Investieren', 'simulator'], ['Thesen-Wächter, Durchblick, Steuer-Ampel, Scoreboard, Verhaltens-Spiegel, Kalibrierung', 'Kontrollieren', 'kontrollieren'], ['Balancing, Depot, Einzahlungsrechner, Sicherung, Export', 'Kontrollieren', 'kontrollieren-balancing'], ['Monatsritual, Monatsbrief', 'Kontrollieren', 'brief']];
  function searchHits(q) {
    q = q.trim().toLowerCase(); if (q.length < 2) return '';
    const out = [], has = (...v) => v.some((x) => String(x || '').toLowerCase().includes(q));
    Object.values(dossiers).forEach((d) => { if (has(d.title)) out.push(`<button data-go="thema-${esc(d.id)}"><b>${esc(d.title)}</b><small>Thema</small></button>`); });
    Object.values(dossiers).forEach((d) => Object.keys(d.ideas).forEach((i) => { const it = d.ideas[i]; if (has(it.name, it.tick)) out.push(`<button data-idea="${esc(key(d.id, i))}"><b>${esc(it.name)}</b><small>${esc(it.tick)} · ${esc(d.title)}</small></button>`); }));
    PLACES.forEach(([n, room, to]) => { if (has(n)) out.push(`<button data-go="${to || 'inspirieren'}"><b>${esc(n.split(', ').find((w) => w.toLowerCase().includes(q)) || n)}</b><small>${room}</small></button>`); });
    return out.length ? out.slice(0, 12).join('') : '<p class="sub" style="padding:10px 4px">Nichts gefunden. Suche nach Firma, Kürzel, Thema oder Funktion.</p>';
  }
  function searchOpen() {
    let b = $('#search'); if (!b) { b = document.createElement('div'); b.id = 'search'; document.body.appendChild(b); }
    b.innerHTML = `<div class="sbox"><div class="srow"><input type="search" id="sq" placeholder="Firma, Kürzel, Thema oder Funktion" aria-label="Suche" autocomplete="off"><button class="btn sm" data-sclose>Schliessen</button></div><div id="sres"><p class="sub" style="padding:10px 4px">Eine Suche für alles: Titel, Themen und jede Funktion der App.</p></div></div>`;
    b.hidden = false; const i = $('#sq'); i.oninput = () => { $('#sres').innerHTML = searchHits(i.value); }; i.onkeydown = (e) => { if (e.key === 'Escape') searchClose(); }; i.focus();
    b.onclick = (e) => { if (e.target === b) searchClose(); };
  }
  function searchClose() { const b = $('#search'); if (b) b.hidden = true; }

  /* ---------- Steuerung ---------- */
  const ALIAS = { radar: '', wetten: 'investieren-merken', fundament: 'investieren-aufteilen', cockpit: 'kontrollieren', vergleich: 'investieren-auswaehlen', investieren: 'investieren-auswaehlen' };
  function route() { let h = location.hash.slice(1); if (h in ALIAS) h = ALIAS[h]; return h.startsWith('thema-') || h.startsWith('investieren-') || h.startsWith('kontrollieren') || ['brief', 'simulator'].includes(h) ? h : 'inspirieren'; }
  function render() {
    if (!render.keep) view.classList.remove('still');
    const r = route();
    const room = r.startsWith('investieren') || r === 'simulator' ? 'investieren' : r.startsWith('kontrollieren') || r === 'brief' ? 'kontrollieren' : 'inspirieren';
    document.querySelectorAll('#nav button').forEach((b) => b.classList.toggle('on', b.dataset.go === room));
    const n = Object.values(state.picks).filter((p) => p.status === 'wette' || p.status === 'vor').length;
    $('#cnt').hidden = !n; $('#cnt').textContent = n;
    view.innerHTML = r.startsWith('thema-') ? thema(r.slice(6)) : r.startsWith('investieren-') ? invest(r.slice(12)) : r.startsWith('kontrollieren') ? control(r.slice(14)) : { inspirieren: inspire, brief: briefPage, simulator }[r]();
    btStop(); if (r === 'simulator') { bt.pos = null; simDraw(); }
    labelTables();
    applyDepth();
    gameCheck();
    deposit();
    const imp = $('#imp');
    if (imp) imp.onchange = async () => { try { const raw = JSON.parse(await imp.files[0].text()); if (!raw || typeof raw.picks !== 'object') throw new Error(); state = migrate(raw); save(); render(); } catch { $('#ferr').textContent = 'Die Datei ist keine gültige Sicherung.'; } };
  }
  // Auf dem Handy wird jede Tabellenzeile zur Karte. Dafür braucht jede Zelle ihre Spaltenüberschrift.
  function applyDepth() {
    const v = +state.depth || 2; document.body.className = `depth-${v}`;
    document.querySelectorAll('[data-depth]').forEach((b) => b.classList.toggle('on', +b.dataset.depth === v));
    document.querySelectorAll('main details.fach').forEach((d) => { if (v === 3) d.open = true; else if (d.dataset.auto) d.open = false; d.dataset.auto = 1; });
  }
  const D2COL = ['Umsatzwachstum', 'Gewinnwachstum', 'KGV erwartet', 'Analysten: kaufen', 'Themenbezug'];
  function labelTables() {
    document.querySelectorAll('table.rk').forEach((tb) => {
      const th = [...tb.querySelectorAll('thead th')].map((h) => h.textContent.replace(/[\u00ad▾]/g, '').trim());
      const title = th.findIndex((h) => h !== '#');
      tb.querySelectorAll('tbody tr').forEach((tr) => [...tr.children].forEach((td, i) => { if (th[i] === '#') td.classList.add('num'); else if (i === title) td.classList.add('full'); else if (th[i]) td.dataset.l = th[i]; if (D2COL.includes(th[i])) td.classList.add('d2'); }));
      tb.querySelectorAll('thead th').forEach((h, i) => { if (D2COL.includes(th[i])) h.classList.add('d2'); });
    });
  }
  function go(v) { if (v in ALIAS) v = ALIAS[v]; if (v === 'inspirieren') v = ''; const same = location.hash.slice(1) === v; if (same) render(); else location.hash = v; window.scrollTo(0, 0); }
  function rerender() { const y = window.scrollY; view.classList.add('still'); render.keep = true; render(); render.keep = false; window.scrollTo(0, y); }
  window.addEventListener('hashchange', render);
  document.addEventListener('change', (e) => {
    const ds = e.target.dataset;
    if (ds.rit) { const rt = ritual(), tk = rt.ticks.filter((k) => k !== ds.rit); if (e.target.checked) tk.push(ds.rit); state.ritual = { ...(state.ritual || {}), ym: rt.cur, ticks: tk }; save(); rerender(); return; }
    if ('seltheme' in ds) { state.selTheme = e.target.value; save(); rerender(); return; }
    if ('sortsel' in ds) { sortBy = e.target.value; rerender(); return; }
    if (ds.sim) { save(); return; }
    if ('simfrom' in ds) { state.sim = { ...simS(), from: e.target.value }; save(); btStop(); bt.pos = null; simDraw('past'); return; }
    if (ds.rk) { state.rk = { ...(state.rk || {}), [ds.rk]: ds.rk === 'dep' ? clip(+e.target.value || 0, 0, 100000) : +e.target.value }; save(); rerender(); }
    if (ds.prof) { state.profile[ds.prof] = ['em', 'dist'].includes(ds.prof) ? e.target.value : Math.max(0, +e.target.value || 0); save(); rerender(); }
    else if (ds.note && state.picks[ds.note]) { state.picks[ds.note].note = e.target.value.trim(); save(); }
    else if (ds.now && state.picks[ds.now]) { state.picks[ds.now].now = Math.max(0, +e.target.value || 0); save(); rerender(); }
    else if (ds.b0 && state.picks[ds.b0]) { state.picks[ds.b0].b0 = Math.max(0, +e.target.value || 0); save(); rerender(); }
    else if ('bench' in ds) { state.bench = Math.max(0, +e.target.value || 0); save(); rerender(); }
    else if (ds.tax) { state.tax = { ...(state.tax || {}), [ds.tax]: e.target.value }; save(); rerender(); }
  });
  document.addEventListener('input', (e) => { if (e.target.id === 'dep') deposit(); });
  let simRaf = 0;
  document.addEventListener('input', (e) => {
    const k = e.target.dataset.sim;
    if (k) { const cur = simS(); cur[k] = +e.target.value; if (k === 'eq') cur.gold = Math.min(cur.gold, 100 - cur.eq); if (k === 'gold') cur.eq = Math.min(cur.eq, 100 - cur.gold); state.sim = cur; btStop(); cancelAnimationFrame(simRaf); simRaf = requestAnimationFrame(() => simDraw()); }
    if (e.target.id === 'bt-scrub') { btStop(); bt.pos = +e.target.value; btFrame(); }
  });
  let rsT = 0; window.addEventListener('resize', () => { clearTimeout(rsT); rsT = setTimeout(() => { if ($('#cv-fut')) simDraw(); }, 120); });

  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-go],[data-jump],[data-ritdone],[data-intro],[data-search],[data-sclose],[data-idea],[data-pick],[data-close],[data-save],[data-export],[data-sort],[data-apply],[data-adv],[data-commit],[data-confirm],[data-drop],[data-rev],[data-print],[data-btplay],[data-seltheme-go],[data-depth],[data-simret],[data-simreset]');
    if (!t) return;
    const ds = t.dataset;
    if (ds.depth) { state.depth = +ds.depth; save(); applyDepth(); if (route() === 'kontrollieren') rerender(); return; }
    if ('btplay' in ds) { btPlay(); return; }
    if ('ritdone' in ds) { const rt = ritual(); state.ritual = { ...(state.ritual || {}), months: [...new Set([...((state.ritual || {}).months || []), rt.cur])] }; save(); rerender(); toast(`Ritual erledigt. Serie: ${ritual().streak} ${ritual().streak === 1 ? 'Monat' : 'Monate'}`, true); return; }
    if ('intro' in ds) { state.intro = 1; save(); rerender(); return; }
    if ('search' in ds) { searchOpen(); return; }
    if ('sclose' in ds) { searchClose(); return; }
    if (t.closest('#search')) searchClose();
    if (ds.selthemeGo) { state.selTheme = ds.selthemeGo; save(); go('investieren-auswaehlen'); return; }
    if (ds.simret) { state.sim = { ...simS(), ret: +ds.simret }; save(); simDraw('future'); return; }
    if ('simreset' in ds) { delete state.sim; save(); btStop(); bt.pos = null; simDraw(); return; }
    if (ds.jump) { e.preventDefault(); document.getElementById(ds.jump).scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    else if (ds.go) go(ds.go);
    else if (ds.sort) { sortBy = ds.sort; rerender(); }
    else if ('apply' in ds) { const g = genius(); state.targets = { core: g.core, sat: g.sat, cash: g.liq, gold: g.gold }; state.split = { ch: +g.p.ch }; save(); rerender(); }
    else if (ds.idea) ideaDialog(ds.idea);
    else if (ds.adv) advocatus(ds.adv);
    else if (ds.commit) {
      const pm = $('#pm').value.trim(); if (pm.length < 20) { $('#aerr').textContent = 'Schreib mindestens einen ganzen Satz zum Pre-Mortem. Das ist der Preis für die Wette.'; return; }
      setPick(ds.commit, 'vor', { pre: pm, prob: +$('#prob').value, until: Date.now() + 2 * DAY }); save(); dlg.close(); rerender();
    } else if (ds.confirm) { const p = state.picks[ds.confirm]; if (p && Date.now() >= p.until) { p.status = 'wette'; p.hist.push({ d: today(), s: 'wette' }); p.review = { d: today(), v: 'haelt' }; save(); rerender(); } }
    else if (ds.drop) { delete state.picks[ds.drop]; state.undo = (state.undo || 0) + 1; save(); rerender(); }
    else if (ds.rev) { const p = state.picks[ds.key]; if (p) { p.review = { d: today(), v: ds.rev }; save(); rerender(); } }
    else if ('print' in ds) window.print();
    else if (ds.pick) {
      if ((state.picks[ds.key] || {}).status === ds.pick || (ds.pick === 'wette' && state.picks[ds.key])) { delete state.picks[ds.key]; state.undo = (state.undo || 0) + 1; } else setPick(ds.key, ds.pick);
      save(); dlg.close(); rerender();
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
      if (!state.exported) { state.exported = true; save(); gameCheck(); }
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }));
      a.download = `radar-sicherung-${new Date().toISOString().slice(0, 10)}.json`; a.click(); URL.revokeObjectURL(a.href);
    }
  });

  view.innerHTML = '<p class="sub">Lädt …</p>';
  loadAll().then(() => { if (!location.hash && state.intro) { const to = decision()[2]; if (to) { history.replaceState(null, '', '#' + to); } } render(); }).catch(() => { view.innerHTML = '<div class="card"><b>Die Inhalte konnten nicht geladen werden.</b><p class="sub">Bitte Seite neu laden.</p></div>'; });
})();
