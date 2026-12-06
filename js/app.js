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

  const defaults = () => ({ version: 1, updatedAt: null, picks: {}, plan: 500000, amounts: { core: 0, sat: 0, cash: 0, gold: 0 }, targets: { core: 50, sat: 20, cash: 25, gold: 5 }, limits: { kern: 3, wette: 1 }, split: { ch: 20 }, profile: { horizon: 10, tol: 30, liqMin: 20, liqMax: 30, ideas: 20, ch: 20, gold: 5, em: 'em', dist: 'acc', start: 500000, years: 20 } });
  function migrate(raw) { const d = defaults(); if (!raw || typeof raw !== 'object') return d; return { ...d, ...raw, picks: { ...(raw.picks || {}) }, amounts: { ...d.amounts, ...(raw.amounts || {}) }, targets: { ...d.targets, ...(raw.targets || {}) }, limits: { ...d.limits, ...(raw.limits || {}) }, split: { ...d.split, ...(raw.split || {}) }, profile: { ...d.profile, ...(raw.profile || {}) } }; }
  let state; try { state = migrate(JSON.parse(localStorage.getItem(LS))); } catch { state = defaults(); }
  function save() { state.updatedAt = new Date().toISOString(); try { localStorage.setItem(LS, JSON.stringify(state)); } catch { /* ohne Speicher weiterarbeiten */ } }

  let index = { themes: [] }, fund = null, sortBy = 'total';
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
  const mark = (t, i) => ({ wette: '<span class="mk" style="color:var(--ok)">Meine Wette</span>', watch: '<span class="mk" style="color:var(--warn)">Beobachte ich</span>', nein: '<span class="mk" style="color:var(--mute)">Passt nicht</span>' }[pick(t, i)] || '');
  const src = (d, k) => (d.sources[k] ? `<a href="${esc(d.sources[k][1])}" target="_blank" rel="noopener">${esc(d.sources[k][0])}</a>` : '');
  const srcs = (d, list) => (list || []).map((k) => src(d, k)).filter(Boolean).join(', ');

  async function getJSON(path) { const r = await fetch(path, { cache: 'no-cache' }); if (!r.ok) throw new Error(path + ' ' + r.status); return r.json(); }
  async function loadAll() {
    index = await getJSON('content/index.json');
    await Promise.all([...index.themes.filter((t) => t.id).map(async (t) => { dossiers[t.id] = await getJSON(`content/${t.id}.json`); }), getJSON('content/fundament.json').then((f) => { fund = f; })]);
    // Titel, die nur in der Rangliste stehen, erhalten einen Kurz-Steckbrief
    Object.values(dossiers).forEach((d) => { d.rk = {}; ((d.ranking || {}).stocks || []).forEach((x) => { d.rk[x.id] = x; if (!d.ideas[x.id]) d.ideas[x.id] = { name: x.name, tick: x.tick, cat: RISK[x.risk] <= 2 ? 'kern' : 'wette', one: x.role, lite: true }; }); });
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
    <section class="block"><div class="card"><h2>Alle Titel im Quervergleich</h2><p class="sub">Die Top 10 aller Themen in einer Tabelle: Wachstum, Bewertung, Analystenmeinung. Sortierbar nach jeder Spalte.</p><button class="btn" data-go="vergleich">Zum Quervergleich</button></div></section>`;
  }

  /* ---------- Thema ---------- */
  function thema(id) {
    const d = dossiers[id];
    if (!d) return '<p>Dieses Thema ist noch nicht recherchiert.</p><button class="btn" data-go="radar">Zurück</button>';
    const chip = (i) => `<button class="chip" data-idea="${esc(key(id, i))}">${mark(id, i)}<b>${esc(d.ideas[i].name)}</b><small>${esc(d.ideas[i].tick)}</small></button>`;
    return `<div class="kicker">Thema</div><h1>${esc(d.title)}</h1><p class="asof">Recherchiert mit KI, Stand ${date(d.asOf)}. Quellen sind verlinkt. Keine Anlageempfehlung.</p>
    <div class="chap"><a href="#k1" data-jump="k1">1 Das Problem</a><a href="#k2" data-jump="k2">2 Warum jetzt</a><a href="#k3" data-jump="k3">3 Wer löst es</a>${d.ranking ? '<a href="#k4" data-jump="k4">4 Top 10</a>' : ''}<a href="#k5" data-jump="k5">5 Hype-Check</a><a href="#k6" data-jump="k6">6 Deine Wette</a></div>
    <section class="block" id="k1"><h2>1. Das Problem</h2><div class="stats">${d.problem.stats.map(([v, l]) => `<div class="card stat"><b>${esc(v)}</b><span>${esc(l)}</span></div>`).join('')}</div><p class="sub">${KIND.fakt} ${srcs(d, d.problem.sources)}</p><p>${KIND.einschaetzung} ${esc(d.problem.view)}</p></section>
    <section class="block" id="k2"><h2>2. Warum jetzt</h2><div class="tl">${d.timeline.items.map(([w, t]) => `<div><time>${esc(w)}</time>${esc(t)}</div>`).join('')}</div><p class="sub">${KIND.fakt} ${srcs(d, d.timeline.sources)}</p></section>
    <section class="block" id="k3"><h2>3. Wer löst es, und wer verdient daran?</h2><p class="lead">Tippe auf eine Firma für den Steckbrief mit Dafür und Dagegen.</p><div class="lanes">${d.lanes.map((l) => `<div class="lane"><h3>${esc(l.name)}</h3><p>${esc(l.desc)}</p>${l.ideas.map(chip).join('')}${(l.others || []).map(([n, t]) => `<div class="chip off"><b>${esc(n)}</b><small>${esc(t)}</small></div>`).join('')}</div>`).join('')}</div></section>
    ${rankBlock(id, d)}
    <section class="block" id="k5"><h2>5. Hype-Check</h2><div class="card"><p style="margin-top:0">${KIND.einschaetzung} <b>${esc(d.hype.lead)}</b></p>${d.hype.parts.map(([n, lvl, t]) => `<h3>${esc(n)}</h3><div class="meter"><i style="left:${+lvl}%"></i></div><div class="meterlab"><span>unbeachtet</span><span>heiss gelaufen</span></div><p class="sub">${esc(t)}</p>`).join('')}<p class="sub" style="margin-bottom:0">${esc(d.hype.note)}</p></div></section>
    <section class="block" id="k6"><h2>6. Deine Wette</h2><div class="card"><p style="margin-top:0">Wege, auf das Thema zu setzen:</p><table>${d.ways.items.map(([n, t, w]) => `<tr><td><b>${esc(n)}</b><div class="sub">${esc(t)}</div></td><td>${esc(w)}</td></tr>`).join('')}</table><p class="sub">${esc(d.ways.note)}</p><button class="btn pri" data-go="wetten">Zu meinen Wetten</button> <button class="btn" data-go="radar">Zurück zum Radar</button></div>
    <h3 style="margin-top:22px">Quellen</h3><ul class="src">${Object.keys(d.sources).map((k) => `<li>${src(d, k)}</li>`).join('')}</ul></section>`;
  }

  /* ---------- Top 10 und Quervergleich ---------- */
  const COLS = [['total', 'Punkte'], ['revG2', 'Umsatz&shy;wachstum'], ['epsG2', 'Gewinn&shy;wachstum'], ['fpe', 'KGV erwartet'], ['buy', 'Analysten: kaufen'], ['upside', 'Kursziel'], ['heat', 'Abstand zum Jahres&shy;hoch'], ['purity', 'Themen&shy;bezug'], ['risk', 'Risiko']];
  const sortVal = (x, c) => (c === 'total' ? x.s.total : c === 'buy' ? buyShare(x) : c === 'risk' ? -RISK[x.risk] : c === 'fpe' ? (x.fpe == null ? null : -x.fpe) : c === 'heat' ? (x.heat == null ? null : -x.heat) : x[c]);
  const band = (x) => (x.heat == null ? '<span class="sub">k. A.</span>' : `<span class="band" title="Tief ${nf(x.w52[0], 2)}, Hoch ${nf(x.w52[1], 2)}"><i style="left:${x.heat}%"></i></span><div class="sub">${x.below ? '−' + x.below + ' %' : 'am Hoch'}</div>`);
  const chPill = (x) => (x.ch ? ' <span class="pill ch">Schweiz</span>' : '');
  const segs = (s) => `<span class="seg" title="Wachstum ${s.wachstum}, Bewertung ${s.bewertung}, Analysten ${s.analysten}, Themenbezug ${s.themenbezug}"><i style="width:${s.wachstum}%;background:var(--ok)"></i><i style="width:${s.bewertung}%;background:var(--acc)"></i><i style="width:${s.analysten}%;background:var(--warn)"></i><i style="width:${s.themenbezug}%;background:var(--acc2)"></i></span>`;
  const dots = (n) => `<span class="dots" title="${n} von 5">${'●'.repeat(n)}<span>${'●'.repeat(5 - n)}</span></span>`;
  function rankTable(rows, withTheme) {
    const list = rows.slice().sort((a, b) => { const va = sortVal(a.x, sortBy), vb = sortVal(b.x, sortBy); return (vb == null ? -1e9 : vb) - (va == null ? -1e9 : va); });
    return `<div class="rkwrap"><table class="rk"><thead><tr><th>#</th><th>Firma</th>${COLS.map(([c, l]) => `<th><button data-sort="${c}" class="${sortBy === c ? 'on' : ''}">${l}${sortBy === c ? ' ▾' : ''}</button></th>`).join('')}</tr></thead><tbody>${list.map(({ t, x, top }, n) => `<tr class="${top ? 'top' : ''}"><td>${n + 1}</td><td><button class="lnk" data-idea="${esc(key(t, x.id))}">${esc(x.name)}</button>${top ? ` <span class="pill new">Top ${top}</span>` : ''}${chPill(x)} ${mark(t, x.id)}<div class="sub">${withTheme ? `<b>${esc(dossiers[t].title)}</b> · ` : ''}${esc(x.role)}</div></td><td><b>${x.s.total}</b>${segs(x.s)}</td><td>${pc(x.revG2, 1)}</td><td>${pc(x.epsG2, 1)}</td><td>${x.fpe == null ? '<span class="sub">k. A.</span>' : nf(x.fpe, 1)}</td><td>${Math.round(buyShare(x))} %<div class="sub">${x.sb + x.buy} von ${x.sb + x.buy + x.hold + x.sell}</div></td><td>${pc(x.upside, 1)}</td><td>${band(x)}</td><td>${dots(x.purity)}</td><td><span class="risk r${RISK[x.risk]}">${esc(x.risk)}</span></td></tr>`).join('')}</tbody></table></div>`;
  }
  const METHOD = `<details class="fach"><summary>Fachansicht: So entstehen die Punkte</summary><p>Vier Bausteine zu je höchstens 25 Punkten. Die Farben im Balken zeigen, woher die Punkte kommen.</p><table><tr><td><b style="color:var(--ok)">Wachstum</b><div class="sub">Erwartetes Umsatzwachstum im nächsten Geschäftsjahr. 60 % und mehr ergibt 25 Punkte. Ohne Schätzung: 6 Punkte.</div></td></tr><tr><td><b style="color:var(--acc)">Bewertung</b><div class="sub">Erwartetes KGV geteilt durch erwartetes Gewinnwachstum (PEG). 0.5 und tiefer ergibt 25 Punkte, 3 und höher null. Ohne Gewinn: 3 Punkte.</div></td></tr><tr><td><b style="color:var(--warn)">Analysten</b><div class="sub">Anteil der Kaufempfehlungen (bis 15 Punkte) plus Abstand zum mittleren Kursziel (bis 10 Punkte, gedeckelt bei 60 %).</div></td></tr><tr><td><b style="color:var(--acc2)">Themenbezug</b><div class="sub">Wie viel vom Geschäft hängt am Thema? 1 bis 5, je 5 Punkte. Das ist eine Einschätzung, keine Messung.</div></td></tr></table><p class="sub"><b>Grenzen.</b> Analysten sind fast immer optimistisch, Kursziele treffen selten ein. Schätzungen für Firmen ohne Gewinn sind kaum belastbar. Die Punktzahl vergleicht Titel innerhalb eines Themas. Sie sagt nicht, ob der Titel steigt. Der Datenstand ist je Titel verschieden und steht im Steckbrief.</p><p class="sub"><b>Kurs im Jahresband.</b> Zeigt, wo der Kurs zwischen dem Tief und dem Hoch der letzten 52 Wochen steht. Links heisst abgekühlt, rechts heiss gelaufen. Der Wert fliesst nicht in die Punkte ein. Kurs und Band stammen teils von verschiedenen Tagen.</p></details>`;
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

  function ideaDialog(k) {
    const [t, i] = k.split('/'); const d = dossiers[t]; const idea = d && d.ideas[i]; if (!idea) return;
    const p = pick(t, i), pct = limitPct(idea), x = d.rk[i];
    const n = x ? x.sb + x.buy + x.hold + x.sell : 0;
    const kenn = x ? `<h3 style="margin-top:16px">Kennzahlen und Analysten</h3><div class="abar"><i style="width:${(x.sb / n) * 100}%;background:var(--ok)"></i><i style="width:${(x.buy / n) * 100}%;background:#8fe0bd"></i><i style="width:${(x.hold / n) * 100}%;background:var(--warn)"></i><i style="width:${(x.sell / n) * 100}%;background:var(--bad)"></i></div><p class="sub" style="margin-top:4px">${n} Analysten: ${x.sb} starker Kauf, ${x.buy} Kauf, ${x.hold} Halten, ${x.sell} Verkauf</p>
      <table><tr><td>Kurs am ${date(x.date)}</td><td><b>${nf(x.price, x.price < 1000 ? 2 : 0)} ${esc(x.cur)}</b></td></tr>${x.w52 ? `<tr><td>Kurs im Jahresband<div class="sub">52 Wochen: Tief ${nf(x.w52[0], 2)}, Hoch ${nf(x.w52[1], 2)}</div></td><td>${band(x)}</td></tr>` : ''}<tr><td>Mittleres Kursziel<div class="sub">Spanne ${nf(x.low, x.low < 1000 ? 2 : 0)} bis ${nf(x.high, x.high < 1000 ? 2 : 0)}</div></td><td><b>${nf(x.target, x.target < 1000 ? 2 : 0)} ${esc(x.cur)}</b><div class="sub">${pc(x.upside, 1)}</div></td></tr><tr><td>Umsatzwachstum<div class="sub">laufendes / nächstes Geschäftsjahr, Schätzung</div></td><td><b>${pc(x.revG, 1)} / ${pc(x.revG2, 1)}</b></td></tr><tr><td>Gewinnwachstum je Aktie<div class="sub">laufendes / nächstes Geschäftsjahr, Schätzung</div></td><td><b>${pc(x.epsG, 1)} / ${pc(x.epsG2, 1)}</b></td></tr><tr><td>Erwartetes KGV</td><td><b>${x.fpe == null ? 'k. A.' : nf(x.fpe, 1)}</b></td></tr><tr><td>Punkte im Themenvergleich<div class="sub">Wachstum ${x.s.wachstum} · Bewertung ${x.s.bewertung} · Analysten ${x.s.analysten} · Themenbezug ${x.s.themenbezug}</div></td><td><b>${x.s.total} von 100</b>${segs(x.s)}</td></tr><tr><td>Risiko <span class="sub">(Einschätzung)</span></td><td><span class="risk r${RISK[x.risk]}">${esc(x.risk)}</span></td></tr></table><p class="sub">${KIND.fakt} <a href="${esc(x.url)}" target="_blank" rel="noopener">stockanalysis.com</a>, Stand ${date(x.date)}. Schätzungen sind Meinungen von Analysten, keine Tatsachen über die Zukunft.</p>` : '';
    const full = idea.lite ? `<p class="sub">Für diesen Titel gibt es noch keinen ausführlichen Steckbrief mit Dafür und Dagegen, nur die Kennzahlen.</p>${kenn}` : `<div class="vs"><div class="pro"><h3>Dafür</h3>${esc(idea.pro)}</div><div class="con"><h3>Dagegen</h3>${esc(idea.con)}</div></div>
      <h3>Fakten</h3><table>${idea.facts.map(([f, v, s]) => `<tr><td>${esc(f)}<div class="sub">${src(d, s)}</div></td><td><b>${esc(v)}</b></td></tr>`).join('')}</table>${kenn}
      <h3 style="margin-top:16px">Wann liege ich falsch?</h3><p>${esc(idea.exit)} <span class="sub">(Vorschlag)</span></p>
      <h3>Was noch nicht geprüft ist</h3><p class="sub">${esc(idea.unknown)}</p>`;
    dlg.innerHTML = `<div class="dl"><div class="sub">${esc(idea.tick)}</div><h2>${esc(idea.name)}${x ? chPill(x) : ''}</h2><p>${esc(idea.one)}</p>${catPill(idea)}${full}
      <p class="sub">${pct ? `Dein Rahmen: höchstens <b>${chf((basis() * pct) / 100)}</b> (${pct} % von ${chf(basis())}${total() ? '' : ', Planvermögen'}).` : `Wird über die Aufteilung im Fundament gesteuert (Ziel ${state.targets.gold} %).`} Stand ${date(d.asOf)}.</p></div>
      <div class="act">${[['wette', 'Meine Wette', ' pri'], ['watch', 'Beobachten', ''], ['nein', 'Passt nicht', '']].map(([s, l, c]) => `<button class="btn${c}${p === s ? ' sel' : ''}" data-pick="${s}" data-key="${esc(k)}">${l}</button>`).join('')}<button class="btn" data-close style="margin-left:auto">Schliessen</button></div>`;
    dlg.showModal(); dlg.scrollTop = 0;
  }

  /* ---------- Meine Wetten ---------- */
  function wetten() {
    const list = (s) => Object.keys(state.picks).filter((k) => state.picks[k].status === s).map((k) => { const [t, i] = k.split('/'); return dossiers[t] && dossiers[t].ideas[i] ? { k, t, d: dossiers[t], idea: dossiers[t].ideas[i], p: state.picks[k] } : null; }).filter(Boolean);
    const bets = list('wette'), watch = list('watch');
    const row = (x) => `<div class="card" style="margin-bottom:12px"><div class="bet"><div><b>${esc(x.idea.name)}</b> ${catPill(x.idea)}<div class="sub">${esc(x.idea.tick)} · ${esc(x.d.title)}${x.p.date ? ' · seit ' + date(x.p.date) : ''}${x.p.price ? ` · Kurs beim Entscheid ${nf(x.p.price, x.p.price < 1000 ? 2 : 0)} ${esc(x.p.cur)} (Stand ${date(x.p.pdate)})` : ''}</div></div><button class="btn sm" data-idea="${esc(x.k)}">Steckbrief</button></div>${x.idea.lite ? '' : `<p style="margin:10px 0 4px"><span class="sub">Nächster Prüfstein:</span> ${esc(x.idea.next)}</p><p style="margin:0"><span class="sub">Ich liege falsch, wenn:</span> ${esc(x.idea.exit)}</p>`}<label class="field" style="margin-top:10px">Mein Grund, in einem Satz (Tagebuch)<textarea data-note="${esc(x.k)}" rows="2" placeholder="Warum glaube ich daran? Was müsste passieren, damit ich verkaufe?">${esc(x.p.note || '')}</textarea></label></div>`;
    const used = bets.reduce((a, x) => a + limitPct(x.idea), 0), room = state.targets.sat;
    return `<div class="kicker">Meine Wetten</div><h1>Woran ich glaube</h1><p class="lead">Jede Wette hat einen Prüfstein und ein Kriterium, wann du falsch liegst. Gekauft und verkauft wird von dir selbst bei Saxo.</p>
    ${bets.length ? bets.map(row).join('') + `<div class="card"><h3>Dein Rahmen</h3><p class="sub">Wenn du jede Wette bis zur Grenze füllst, bindest du ${used} % deines Vermögens (${chf((basis() * used) / 100)}). Vorgesehen sind ${room} % für eigene Ideen.${used > room ? ' <b style="color:var(--bad)">Das ist mehr als vorgesehen.</b>' : ''}</p><div class="bar"><i style="width:${Math.min(100, (used / room) * 100)}%"></i></div></div>` : '<div class="card"><p style="margin:0">Noch keine Wette. Lies ein Thema und entscheide bei jeder Firma: Wette, beobachten oder passt nicht.</p><p style="margin-bottom:0"><button class="btn pri" data-go="radar">Themen ansehen</button></p></div>'}
    <section class="block"><h2>Beobachtungsliste</h2>${watch.length ? watch.map(row).join('') : '<p class="sub">Leer.</p>'}</section>
    <p class="sub">Der Kurs beim Entscheid stammt aus der Rangliste und ist die Grundlage, um später zu messen, ob deine Wetten den Markt schlagen. Aktuelle Kurse zeigt die App nicht.</p>`;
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
    <div class="chap"><a href="#f1" data-jump="f1">1 Dein Profil</a><a href="#f2" data-jump="f2">2 Lagebild</a><a href="#f3" data-jump="f3">3 Vorschlag</a><a href="#f4" data-jump="f4">4 ETF</a><a href="#f5" data-jump="f5">5 Stresstest</a><a href="#f6" data-jump="f6">6 Einstieg</a><a href="#f7" data-jump="f7">7 Mein Depot</a></div>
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
      <p class="sub" style="margin-bottom:0">${KIND.fakt} Einbrüche des MSCI World laut ${src(fund, 'ft')}. Die Quelle nennt die Währung nicht. In Franken fielen die Verluste teils anders aus. ${KIND.einschaetzung} Annahmen: Liquidität und Gold bleiben stabil, deine eigenen Ideen fallen anderthalbmal so stark wie der Markt.</p></div></section>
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

  /* ---------- Steuerung ---------- */
  function route() { const h = location.hash.slice(1); return h.startsWith('thema-') || ['wetten', 'fundament', 'vergleich'].includes(h) ? h : 'radar'; }
  function render() {
    const r = route();
    document.querySelectorAll('#nav button').forEach((b) => b.classList.toggle('on', b.dataset.go === (r.startsWith('thema-') || r === 'vergleich' ? 'radar' : r)));
    const n = Object.values(state.picks).filter((p) => p.status === 'wette').length;
    $('#cnt').hidden = !n; $('#cnt').textContent = n;
    view.innerHTML = r.startsWith('thema-') ? thema(r.slice(6)) : { radar, wetten, fundament, vergleich }[r]();
    deposit();
    const imp = $('#imp');
    if (imp) imp.onchange = async () => { try { const raw = JSON.parse(await imp.files[0].text()); if (!raw || typeof raw.picks !== 'object') throw new Error(); state = migrate(raw); save(); render(); } catch { $('#ferr').textContent = 'Die Datei ist keine gültige Sicherung.'; } };
  }
  function go(v) { if (route() === v) { render(); } else location.hash = v === 'radar' ? '' : v; window.scrollTo(0, 0); }
  function rerender() { const y = window.scrollY; render(); window.scrollTo(0, y); }
  window.addEventListener('hashchange', render);
  document.addEventListener('change', (e) => {
    const ds = e.target.dataset;
    if (ds.prof) { state.profile[ds.prof] = ['em', 'dist'].includes(ds.prof) ? e.target.value : Math.max(0, +e.target.value || 0); save(); rerender(); }
    else if (ds.note && state.picks[ds.note]) { state.picks[ds.note].note = e.target.value.trim(); save(); }
  });
  document.addEventListener('input', (e) => { if (e.target.id === 'dep') deposit(); });

  document.addEventListener('click', (e) => {
    const t = e.target.closest('[data-go],[data-jump],[data-idea],[data-pick],[data-close],[data-save],[data-export],[data-sort],[data-apply]');
    if (!t) return;
    const ds = t.dataset;
    if (ds.jump) { e.preventDefault(); document.getElementById(ds.jump).scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    else if (ds.go) go(ds.go);
    else if (ds.sort) { sortBy = ds.sort; rerender(); }
    else if ('apply' in ds) { const g = genius(); state.targets = { core: g.core, sat: g.sat, cash: g.liq, gold: g.gold }; state.split = { ch: +g.p.ch }; save(); rerender(); }
    else if (ds.idea) ideaDialog(ds.idea);
    else if (ds.pick) {
      if ((state.picks[ds.key] || {}).status === ds.pick) delete state.picks[ds.key]; else { const [pt, pi] = ds.key.split('/'), x = dossiers[pt].rk[pi]; state.picks[ds.key] = { note: (state.picks[ds.key] || {}).note, status: ds.pick, date: new Date().toISOString().slice(0, 10), ...(x ? { price: x.price, cur: x.cur, pdate: x.date } : {}) }; }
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
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }));
      a.download = `radar-sicherung-${new Date().toISOString().slice(0, 10)}.json`; a.click(); URL.revokeObjectURL(a.href);
    }
  });

  view.innerHTML = '<p class="sub">Lädt …</p>';
  loadAll().then(render).catch(() => { view.innerHTML = '<div class="card"><b>Die Inhalte konnten nicht geladen werden.</b><p class="sub">Bitte Seite neu laden.</p></div>'; });
})();
