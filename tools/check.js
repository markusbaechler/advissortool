// Prüft alle Dossiers auf fehlende Verweise. Aufruf: node tools/check.js
const fs = require('fs');
const path = require('path');

const dir = path.join(__dirname, '..', 'content');
const index = JSON.parse(fs.readFileSync(path.join(dir, 'index.json'), 'utf8'));
const required = ['name', 'tick', 'cat', 'one', 'pro', 'con', 'exit', 'next', 'unknown'];
let bad = 0;
const fail = (m) => { console.error(m); bad += 1; };

for (const t of index.themes.filter((x) => x.id)) {
  const d = JSON.parse(fs.readFileSync(path.join(dir, t.id + '.json'), 'utf8'));
  if (d.id !== t.id) fail(t.id + ': id stimmt nicht');
  const need = [...d.problem.sources, ...d.timeline.sources, ...(d.news || []).map((n) => n.source).filter(Boolean)];
  const rk = ((d.ranking || {}).stocks || []).map((x) => x.id);
  for (const l of d.lanes) for (const i of l.ideas) if (!d.ideas[i] && !rk.includes(i)) fail(t.id + ': Idee ' + i + ' fehlt');
  for (const [k, i] of Object.entries(d.ideas)) {
    for (const f of i.facts) need.push(f[2]);
    for (const f of required) if (!i[f]) fail(t.id + '/' + k + ': Feld ' + f + ' fehlt');
  }
  for (const k of need) if (!d.sources[k]) fail(t.id + ': Quelle ' + k + ' fehlt');
  if (d.ranking) {
    const ids = d.ranking.stocks.map((x) => x.id);
    const n = d.ranking.stocks.filter((x) => !x.ch).length;
    if (n !== 10) fail(t.id + ': Rangliste hat ' + n + ' statt 10 Titel');
    for (const c of d.ranking.cool) if (!ids.includes(c)) fail(t.id + ': abgekühlter Titel ' + c + ' fehlt');
    if (d.ranking.top3.length !== 3) fail(t.id + ': Top 3 unvollständig');
    for (const x of d.ranking.top3) if (!ids.includes(x.id) || !x.why) fail(t.id + ': Top-3-Titel ' + x.id + ' fehlt oder ohne Begründung');
    for (const x of d.ranking.stocks) if (!x.url || !x.date || !x.s || x.sb + x.buy + x.hold + x.sell < 1) fail(t.id + '/' + x.id + ': Kennzahlen unvollständig');
  }
  if (JSON.stringify(d).includes('ß')) fail(t.id + ': enthält scharfes S');
}
const f = JSON.parse(fs.readFileSync(path.join(dir, 'fundament.json'), 'utf8'));
for (const l of f.lage) for (const x of l.facts) if (!f.sources[x[1]]) fail('fundament: Quelle ' + x[1] + ' fehlt');
for (const b of f.bausteine) {
  if (!f.sources[b.source]) fail('fundament: Quelle ' + b.source + ' fehlt');
  if (!b.etfs.some((e) => e.big && e.repl === 'physisch')) fail('fundament: ' + b.name + ' ohne wählbaren Fonds');
}
for (const k of f.kosten) if (!f.sources[k[2]]) fail('fundament: Quelle ' + k[2] + ' fehlt');
if (JSON.stringify(f).includes('ß')) fail('fundament: enthält scharfes S');
console.log(bad ? bad + ' Fehler' : 'Alle Dossiers in Ordnung');
process.exit(bad ? 1 : 0);
