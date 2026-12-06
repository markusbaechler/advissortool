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
  for (const l of d.lanes) for (const i of l.ideas) if (!d.ideas[i]) fail(t.id + ': Idee ' + i + ' fehlt');
  for (const [k, i] of Object.entries(d.ideas)) {
    for (const f of i.facts) need.push(f[2]);
    for (const f of required) if (!i[f]) fail(t.id + '/' + k + ': Feld ' + f + ' fehlt');
  }
  for (const k of need) if (!d.sources[k]) fail(t.id + ': Quelle ' + k + ' fehlt');
  if (JSON.stringify(d).includes('ß')) fail(t.id + ': enthält scharfes S');
}
console.log(bad ? bad + ' Fehler' : 'Alle Dossiers in Ordnung');
process.exit(bad ? 1 : 0);
