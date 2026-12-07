# Ordnet die Titel der Ranglisten den Titeln der Schwester-App «Anlageideen» zu und holt von dort
# Qualitäts- und Bilanzkennzahlen (Quelle dort: Yahoo Finance). Schreibt tools/data/tiefe.json.
# Aufruf: python3 tools/build_depth.py [Pfad zu anlageideen/app/data]
import json, os, sys, glob
sys.path.insert(0, os.path.dirname(__file__))
from build_sources import R, CH
A = sys.argv[1] if len(sys.argv) > 1 else '/home/claude/markusbaechler/anlageideen/app/data'
SUF = {'NYSE': '', 'Nasdaq': '', 'SIX': '.SW', 'Tokio': '.T', 'Paris': '.PA', 'Xetra': '.DE', 'London': '.L', 'Mailand': '.MI', 'Kopenhagen': '.CO', 'Sydney': '.AX', 'Oslo': '.OL', 'Stockholm': '.ST', 'Amsterdam': '.AS', 'Seoul': '.KS', 'Shanghai': '.SS'}
pool = {}
for f in glob.glob(os.path.join(A, 'themen', '*.json')):
    d = json.load(open(f, encoding='utf8'))
    for t in d['titel']: pool.setdefault(t['symbol'], (d['id'], t))
out, n = {}, 0
for theme in R:
    for row in list(R[theme]) + CH[theme]:
        n += 1; a, _, b = row[2].partition(' · '); sym = a.replace(' ', '-') + SUF.get(b, '?')
        if sym not in pool: continue
        tid, t = pool[sym]; f, an, k = t['fundamental'], t['analysten'], t['kurs']
        out['%s/%s' % (theme, row[0])] = dict(sym=sym, t=tid, opM=f.get('opMarge'), roe=f.get('roe'), nd=f.get('nettoschuldenEbitda'), fcf=f.get('fcfRendite'), div=f.get('divRendite'), r1j=k.get('r1j'),
            yUp=an.get('potenzial'), yN=an.get('anzahl'), yKz=an.get('kurszielMittel'), ys=(t.get('scores') or {}).get('total'), sig=(t.get('fazit') or {}).get('signal'), d=f.get('datum'))
json.dump(dict(asOf=json.load(open(os.path.join(A, 'kurse.json')))['stand'], titel=out), open(os.path.join(os.path.dirname(__file__), 'data', 'tiefe.json'), 'w', encoding='utf8'), ensure_ascii=False, indent=0)
print(len(out), 'von', n, 'zugeordnet')
