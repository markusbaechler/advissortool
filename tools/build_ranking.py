# Schreibt den Block "ranking" in jedes Dossier. Aufruf: python3 tools/build_ranking.py
import json, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from build_sources import R, CH, W52, W2, T, TEASER, clip

def n0(x): return ('%.0f' % x)
def auto_why(st, rows):
    """Begründung aus den Zahlen: zwei stärkste Punkte dafür, der schwächste dagegen."""
    tot = st['sb'] + st['buy'] + st['hold'] + st['sell']; b = st['sb'] + st['buy']
    pro = []
    if st['revG2'] is not None and st['revG2'] >= 8: pro.append((st['s']['wachstum'], 'der Umsatz soll im nächsten Jahr um %s %% wachsen' % n0(st['revG2'])))
    if st['fpe'] and st['epsG2'] and st['epsG2'] > 0: pro.append((st['s']['bewertung'], 'erwartetes KGV %s bei %s %% Gewinnwachstum' % (n0(st['fpe']), n0(st['epsG2']))))
    q = st.get('y')
    if q and q['opM'] is not None and q['opM'] >= 15: pro.append((st['s']['qualitaet'], 'operative Marge %s %%' % n0(q['opM'])))
    pro.append((st['s']['analysten'] * 20 / 15, '%d von %d Analysten %s zum Kauf, das mittlere Kursziel liegt %s %% %s dem Kurs' % (b, tot, 'rät' if b == 1 else 'raten', n0(abs(st['upside'])), 'über' if st['upside'] >= 0 else 'unter')))
    if st['purity'] >= 5: pro.append((st['s']['themenbezug'] - 6, 'das Geschäft hängt fast ganz am Thema'))
    pro.sort(key=lambda x: -x[0])
    txt = '; '.join(x[1] for x in pro[:2]); txt = txt[0].upper() + txt[1:] + '.'
    if q and q['nd'] is not None and q['nd'] >= 3.5: con = 'Die Schulden sind hoch: Nettoschulden vom %s-Fachen des Betriebsgewinns vor Abschreibungen.' % ('%.1f' % q['nd'])
    elif tot < 8: con = 'Nur %d Analysten decken den Titel ab, das Kursziel ist entsprechend unsicher.%s' % (tot, ' Dazu ist das Risiko %s eingestuft.' % st['risk'] if st['risk'] in ('hoch', 'sehr hoch') else '')
    elif st['epsG2'] and st['epsG2'] > 100: con = 'Der Gewinnsprung von %s %% kommt von einem sehr tiefen Vorjahr. Das lässt die Bewertung günstiger aussehen, als sie ist.' % n0(st['epsG2'])
    elif st['risk'] in ('hoch', 'sehr hoch'): con = 'Das Risiko ist %s eingestuft, der Kurs kann sich schnell halbieren.' % st['risk']
    elif st['heat'] is not None and st['heat'] >= 75: con = 'Der Kurs steht nahe am Jahreshoch, die gute Nachricht ist also schon bekannt.'
    elif st['purity'] <= 3: con = 'Das Thema macht nur einen Teil des Geschäfts aus, du kaufst viel anderes mit.'
    elif st['fpe'] and st['fpe'] >= 28: con = 'Ein erwartetes KGV von %s verzeiht keine Enttäuschung.' % n0(st['fpe'])
    elif st['below'] is not None and st['below'] >= 25: con = 'Der Kurs liegt %d %% unter dem Jahreshoch. Der Markt sieht ein Problem, das du kennen solltest, bevor du kaufst.' % st['below']
    else: con = 'Die Zahlen sind Schätzungen von Analysten, keine Ergebnisse. Bilanz und Schulden sind hier nicht geprüft.'
    return txt + ' Gegenargument: ' + con

def new_doc(theme, t, stocks, top):
    core = [s for s in stocks if not s['ch'] and s['heat'] is not None]
    avg = round(sum(s['heat'] for s in core) / len(core)); far = sum(1 for s in core if s['below'] >= 20)
    nm = {s['id']: s['name'] for s in stocks}
    calm = [s for s in stocks if s['risk'] == 'tief' and not s['ch']][:2]
    chs = [s['name'] for s in stocks if s['ch']]
    ways = [['Die drei Besten der Rangliste', 'Höchste Punktzahl aus Wachstum, Bewertung, Analysten und Themenbezug.', ', '.join(nm[i] for i in top)]]
    if calm: ways.append(['Die Ruhigen', 'Tiefes Risiko, dafür weniger Kurspotenzial.', ', '.join(s['name'] for s in calm)])
    if chs: ways.append(['Der Schweizer Weg', 'In Franken, an der SIX oder mit Sitz in der Schweiz.', ', '.join(chs)])
    return dict(id=theme, title=t['title'], asOf='2026-12-07',
        hero=dict(lines=t['hero'], text=t['herotext']),
        problem=dict(stats=t['stats'], sources=t['ssrc'], view=t['view']),
        timeline=dict(items=t['timeline'], sources=t['tsrc']),
        lanes=[dict(name=a, desc=b, ideas=c) for a, b, c in t['lanes']],
        hype=dict(lead=t['lead'], parts=[['Die zehn Titel im Schnitt', avg, 'Die zehn Titel stehen im Schnitt bei %d %% ihres Jahresbands (0 = Jahrestief, 100 = Jahreshoch). %d von %d liegen mehr als 20 %% unter ihrem Jahreshoch.' % (avg, far, len(core))]], note='Der Zeiger ist hier gerechnet, nicht geschätzt: Er zeigt, wo die Kurse in ihrem Jahresband stehen. Über die Bewertung sagt er nichts.'),
        ways=dict(items=ways, note='Ein Themenfonds wäre ein vierter Weg. Ich habe für dieses Thema keinen geprüft, deshalb nenne ich keinen. Die Steckbriefe dieses Themas zeigen Kennzahlen, aber noch kein von Hand geschriebenes Dafür und Dagegen.'),
        news=[dict(title=a, kind=b, text=c, source=d) for a, b, c, d in t['news']], ideas={}, sources=t['sources'])

WHY = {
 'nvidia': 'Höchste Punktzahl im Feld: Umsatz und Gewinn wachsen laut Schätzungen um rund 70 %, bei einem erwarteten KGV von 14. Gegenargument: Das ist der bekannteste Titel des Themas, hier weisst du nichts, was der Markt nicht weiss.',
 'lumentum': 'Umsatz und Gewinn sollen um rund 60 % wachsen, bei engem Bezug zum Thema. Gegenargument: Der Kurs schwankt stark, und 6 von 26 Analysten raten nur zum Halten.',
 'broadcom': 'Breiter aufgestellt als Nvidia, 47 von 50 Analysten raten zum Kauf. Gegenargument: Die Bewertung setzt voraus, dass die grossen Rechenzentrumsbetreiber weiter so viel bestellen.',
 'ionq': 'Reine Quantenfirma, 11 von 13 Analysten raten zum Kauf. Gegenargument: Kein Gewinn, keine Bewertungskennzahl möglich. Die Punktzahl stammt fast nur aus Analystenoptimismus und Themenbezug. Das ist ein Los, keine Anlage.',
 'alphabet': 'Eigene Quantenchips, bezahlt aus einem hochprofitablen Kerngeschäft. Gegenargument: Quanten machen einen verschwindend kleinen Teil des Konzerns aus. Du kaufst vor allem Suche, Cloud und Werbung.',
 'formfactor': 'Verdient an der Ausrüstung, egal welche Quantentechnik gewinnt. Gegenargument: Der Quantenanteil am Umsatz ist klein, die Aktie hängt am Halbleiterzyklus.',
 'rheinmetall': 'Höchste Punktzahl: Umsatz wächst um rund ein Drittel pro Jahr, erwartetes KGV 22. Gegenargument: Du hast selbst gesagt, der Rüstungshype sei fast vorbei. Die Erwartungen sind hoch, ein Waffenstillstand in der Ukraine träfe den Kurs.',
 'kongsberg': 'Flugabwehr und Lenkwaffen sind der Engpass der Aufrüstung, dazu ein ziviles Marinegeschäft. Gegenargument: Erwartetes KGV 43, das verzeiht keine Enttäuschung.',
 'leonardo': 'Günstigste Bewertung unter den europäischen Titeln mit vollem Themenbezug, 14 von 19 Analysten raten zum Kauf. Gegenargument: Staatlicher Grossaktionär Italien, tiefere Margen als die Konkurrenz.',
 'axsome': 'Einziger Titel im Feld mit zugelassenen Medikamenten, starkem Wachstum und messbarer Bewertung. Gegenargument: Der erwartete Gewinnsprung von über 200 % im nächsten Jahr ist eine Schätzung, kein Ergebnis.',
 'helus': 'Dein eigener Kandidat. Punktgleich mit Definium, alle 11 Analysten raten zum Kauf. Gegenargument: Kein Umsatz. Die Punktzahl stammt nur aus Analystenoptimismus und Themenbezug. Eine gescheiterte Studie kann den Kurs halbieren.',
 'definium': 'Punktgleich mit Helus, alle 19 Analysten raten zum Kauf. Gegenargument: Kein Umsatz, der Wert hängt an einer einzigen Zulassung.',
 'lifestance': 'Macht schon heute Umsatz mit Therapieplätzen, unabhängig von einer Medikamentenzulassung. Gegenargument: Tiefe Margen, abhängig von den Tarifen der US-Krankenkassen.',
 'harmonic': 'Erfinder des Wellgetriebes, das in fast jedem Robotergelenk steckt. Engster Themenbezug unter den Zulieferern. Gegenargument: Erwartetes KGV 61, und chinesische Nachbauten drücken die Preise.',
 'regal': 'Antriebe und Motoren, 10 von 11 Analysten raten zum Kauf, erwartetes KGV 14. Gegenargument: Roboter sind nur ein kleiner Teil des Geschäfts, und die Schuldenlast ist hier nicht geprüft.',
 'mobis': 'Liefert die Antriebe für Atlas von Boston Dynamics, erwartetes KGV unter 8. Gegenargument: Im Kern ein Autozulieferer. Der Roboteranteil am Umsatz ist heute praktisch null.',
}
NOTE = {
 'kuenstliche-intelligenz': 'Alle zehn Titel sind bekannt und werden fast einhellig zum Kauf empfohlen. Wenn alle derselben Meinung sind, steckt sie im Kurs. Die Rangliste zeigt, wer im Vergleich am besten dasteht, nicht, ob das Thema als Ganzes zu teuer ist.',
 'quantencomputing': 'Die vier reinen Quantenfirmen stehen oben, weil Analysten optimistisch sind und der Themenbezug voll zählt. Keine von ihnen verdient Geld. Deshalb höchstens ein solcher Titel unter den ersten drei.',
 'geopolitik': 'Europäische Titel liegen vorn, weil sie stärker wachsen. Die US-Konzerne sind stabiler, wachsen aber kaum. Kursziele europäischer Titel stammen von weniger Analysten.',
 'mentale-gesundheit': 'Vier der zehn Firmen haben keinen Umsatz. Ihre Punktzahl ist deshalb wenig aussagekräftig, sie misst nur Hoffnung. Helus und Definium sind punktgleich.',
 'humanoide-roboter': 'Keine Firma in dieser Liste verdient heute nennenswert Geld mit humanoiden Robotern. Bewertet wird das angestammte Geschäft. Der Themenbezug ist eine Einschätzung.',
}
CHNOTE = {
 'kuenstliche-intelligenz': 'Schweizer Firmen verdienen an der Infrastruktur, nicht an den Chips selbst. Nicht aufgenommen, aber im selben Feld tätig: Comet und Inficon (Ausrüstung für die Chipfertigung).',
 'quantencomputing': 'Keine börsenkotierte Schweizer Firma mit nennenswertem Quantengeschäft gefunden. ID Quantique (Genf) gehört mehrheitlich IonQ, Zurich Instruments gehört Rohde & Schwarz, Terra Quantum (St. Gallen) ist privat. Diese drei Angaben stammen aus meinem Wissensstand und sind hier nicht nachgeprüft.',
 'geopolitik': 'Die Schweiz hat keinen kotierten Rüstungskonzern. Ruag gehört dem Bund, Mowag gehört General Dynamics, die Zürcher Flugabwehr gehört Rheinmetall. Kotiert sind nur Zulieferer mit einem Teilgeschäft in der Verteidigung.',
 'mentale-gesundheit': 'Beide Schweizer Titel sind kleine Firmen mit Verlusten und nur drei Analysten. Newron hat den Sitz in Italien und ist an der SIX kotiert. Roche und Novartis forschen ebenfalls an Hirnerkrankungen, das Thema macht dort aber nur einen kleinen Teil aus.',
 'humanoide-roboter': 'Der Themenbezug der kotierten Schweizer Titel ist schwach: Sie liefern Sensoren, nicht Roboter. Die spannendsten Schweizer Firmen sind privat: Maxon (Antriebe, Sachseln) und ANYbotics (Laufroboter, Zürich). Diese Angabe ist hier nicht nachgeprüft.',
}
RISK_ORDER = {'tief': 1, 'mittel': 2, 'hoch': 3, 'sehr hoch': 4}

TIEFE = json.load(open(os.path.join(os.path.dirname(__file__), 'data', 'tiefe.json'), encoding='utf8'))
def lin(x, lo, hi): return clip((x - lo) / (hi - lo), 0, 1)
def raw(d, purity, q):
    """Sechs Bausteine, zusammen 100: Wachstum 20, Bewertung 20, Qualität 20, Bilanz 10, Analysten 15, Themenbezug 15.
    Qualität und Bilanz stammen aus der zweiten Quelle (Yahoo über «Anlageideen»). Fehlen sie, gibt es einen tiefen Ersatzwert."""
    g = 5 if d['revG2'] is None else clip(d['revG2'], 0, 60) / 60 * 20
    v = 2.5 if (d['fpe'] is None or d['epsG2'] is None or d['epsG2'] <= 0) else clip((3 - d['fpe'] / d['epsG2']) / 2.5, 0, 1) * 20
    if q:
        parts = [(q['opM'], 0, 30, 8), (q['roe'], 0, 25, 6), (q['fcf'], 0, 6, 6)]
        have = [(x, lo, hi, w) for x, lo, hi, w in parts if x is not None]
        ql = sum(lin(x, lo, hi) * w for x, lo, hi, w in have) / sum(w for *_, w in have) * 20 if have else 7
        bl = 4 if q['nd'] is None else (1 - lin(q['nd'], 0, 4)) * 10
    else: ql, bl = 7, 4
    tot = d['sb'] + d['buy'] + d['hold'] + d['sell']
    ups = [d['upside']] + ([q['yUp']] if q and q.get('yUp') is not None and (q.get('yN') or 0) >= 3 else [])
    a = (d['sb'] + d['buy']) / tot * 9 + clip(sum(ups) / len(ups), 0, 60) / 60 * 6
    p = purity * 3
    x = g + v + ql + bl + a + p
    return dict(wachstum=round(g), bewertung=round(v), qualitaet=round(ql), bilanz=round(bl), analysten=round(a), themenbezug=p, total=round(x)), x

base = os.path.join(os.path.dirname(__file__), '..', 'content')
for theme, rows in R.items():
    stocks = []
    nch = set(r[0] for r in CH[theme])
    for (sid, name, tick, role, purity, risk, path, d) in list(rows) + CH[theme]:
        q = TIEFE['titel'].get('%s/%s' % (theme, sid))
        s, exact = raw(d, purity, q)
        w = (W2 if theme in T else W52).get(sid); heat = None
        if w:
            lo, hi = min(w[0], d['price']), max(w[1], d['price'])
            heat = round((d['price'] - lo) / (hi - lo) * 100); 
        stocks.append(dict(y=q, id=sid, name=name, tick=tick, role=role, purity=purity, risk=risk, url='https://stockanalysis.com/%s/forecast/' % path, s=s, _x=exact, ch=sid in nch, w52=list(w) if w else None, heat=heat, below=round((1 - d['price'] / max(w[1], d['price'])) * 100) if w else None, **d))
    stocks.sort(key=lambda x: -x['_x'])
    top, wild = [], 0
    for st in stocks:
        if len(top) == 3: break
        if st['ch']: continue
        if st['risk'] == 'sehr hoch':
            if wild: continue
            wild += 1
        top.append(st['id'])
    cool = [st['id'] for st in stocks if st['heat'] is not None and st['heat'] <= 35 and st['id'] not in top][:3]
    for st in stocks: del st['_x']
    p = os.path.join(base, theme + '.json')
    if theme in T:
        byid = {st['id']: st for st in stocks}
        doc = new_doc(theme, T[theme], stocks, top)
        doc['ranking'] = dict(asOf='2026-12-07', note=T[theme]['note'], stocks=stocks, chNote=T[theme]['chnote'], cool=cool, top3=[dict(id=t, why=auto_why(byid[t], stocks)) for t in top])
    else:
        byid = {st['id']: st for st in stocks}
        doc = json.load(open(p, encoding='utf8'))
        doc['ranking'] = dict(asOf='2026-12-07', note=NOTE[theme], stocks=stocks, chNote=CHNOTE[theme], cool=cool, top3=[dict(id=t, why=auto_why(byid[t], stocks)) for t in top])
    json.dump(doc, open(p, 'w', encoding='utf8'), ensure_ascii=False, indent=1)
    hs = [st for st in stocks if st['heat'] is not None]
    print(theme, top, cool, [(st['id'], st['heat'], st['below']) for st in hs])

# Themenliste: neue Themen freischalten
ip = os.path.join(base, 'index.json'); idx = json.load(open(ip, encoding='utf8'))
for th in idx['themes']:
    for k, t in T.items():
        if th['title'] == t['title']: th['id'] = k; th['teaser'] = TEASER[k]
json.dump(idx, open(ip, 'w', encoding='utf8'), ensure_ascii=False, indent=1)
