# Alle Titel beider Serien: R (zehn je Thema), CH (Schweizer Zusatztitel), W52/W2 (Jahresband)
import os, sys
sys.path.insert(0, os.path.dirname(__file__))
from ranking_data import R, CH, W52, D, clip
from themes_new import T, TEASER

# Zweite Serie: Kennzahlen aus tools/data/ einlesen und an die Themen aus themes_new.py hängen
here = os.path.dirname(__file__)
def num(x): return None if x == 'N' else float(x)
RAW, W2 = {}, {}
for line in open(os.path.join(here, 'data', 'kennzahlen.txt'), encoding='utf8'):
    line = line.strip()
    if '|' not in line or line.startswith('#'): continue
    ch = line.startswith('CH ')
    p = (line[3:] if ch else line).split('|')
    RAW[p[0]] = (ch, p[1], D(p[2], float(p[3]), p[4], p[5], int(p[6]), *[num(x) for x in p[7:11]], *[int(x) for x in p[11:15]], *[num(x) for x in p[15:20]]))
for line in open(os.path.join(here, 'data', 'jahresband.txt'), encoding='utf8'):
    a = line.split()
    if len(a) == 3: W2[a[0]] = (float(a[1]), float(a[2]))
for theme, t in T.items():
    R[theme], CH[theme] = [], []
    for sid, (name, tick, role, purity, risk) in t['meta'].items():
        ch, path, d = RAW[sid]
        (CH if ch else R)[theme].append((sid, name, tick, role, purity, risk, path, d))
    if len(R[theme]) != 10: sys.exit('%s: %d statt 10 Titel' % (theme, len(R[theme])))

