# Schreibt den Block "ranking" in jedes Dossier. Aufruf: python3 tools/build_ranking.py
import json, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from ranking_data import R, CH, W52, score, clip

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

def raw(d, purity):
    s = score(d, purity)
    g = 6 if d['revG2'] is None else clip(d['revG2'], 0, 60) / 60 * 25
    v = 3 if (d['fpe'] is None or d['epsG2'] is None or d['epsG2'] <= 0) else clip((3 - d['fpe'] / d['epsG2']) / 2.5, 0, 1) * 25
    tot = d['sb'] + d['buy'] + d['hold'] + d['sell']
    a = (d['sb'] + d['buy']) / tot * 15 + clip(d['upside'], 0, 60) / 60 * 10
    return s, g + v + a + purity * 5

base = os.path.join(os.path.dirname(__file__), '..', 'content')
for theme, rows in R.items():
    stocks = []
    nch = set(r[0] for r in CH[theme])
    for (sid, name, tick, role, purity, risk, path, d) in list(rows) + CH[theme]:
        s, exact = raw(d, purity)
        w = W52.get(sid); heat = None
        if w:
            lo, hi = min(w[0], d['price']), max(w[1], d['price'])
            heat = round((d['price'] - lo) / (hi - lo) * 100); 
        stocks.append(dict(id=sid, name=name, tick=tick, role=role, purity=purity, risk=risk, url='https://stockanalysis.com/%s/forecast/' % path, s=s, _x=exact, ch=sid in nch, w52=list(w) if w else None, heat=heat, below=round((1 - d['price'] / max(w[1], d['price'])) * 100) if w else None, **d))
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
    missing = [t for t in top if t not in WHY]
    if missing: sys.exit('Begründung fehlt: %s' % missing)
    p = os.path.join(base, theme + '.json')
    doc = json.load(open(p, encoding='utf8'))
    doc['ranking'] = dict(asOf='2026-12-06', note=NOTE[theme], stocks=stocks, chNote=CHNOTE[theme], cool=cool, top3=[dict(id=t, why=WHY[t]) for t in top])
    json.dump(doc, open(p, 'w', encoding='utf8'), ensure_ascii=False, indent=1)
    hs = [st for st in stocks if st['heat'] is not None]
    print(theme, top, cool, [(st['id'], st['heat'], st['below']) for st in hs])
