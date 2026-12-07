# Baut content/historie.json: Monatsreihen ab Dezember 1995 in Franken, Start = 100.
# Quellen (öffentliche Datensätze, github.com/datasets): S&P 500 nach Robert Shiller (Monatsmittel, mit Dividenden),
# Goldpreis in Dollar (Monatsmittel), Wechselkurs Franken je Dollar (Monatsmittel). Aufruf: python3 tools/build_history.py
import csv, json, os
here = os.path.dirname(__file__); D = os.path.join(here, 'data')
sp = {r['Date'][:7]: r for r in csv.DictReader(open(os.path.join(D, 'sp500_shiller.csv')))}
gold = {r['Date'][:7]: float(r['Price']) for r in csv.DictReader(open(os.path.join(D, 'gold_monthly.csv')))}
fx = {r['Date'][:7]: float(r['Exchange rate']) for r in csv.DictReader(open(os.path.join(D, 'usdchf_monthly.csv'))) if r['Exchange rate']}
months = [m for m in sorted(sp) if '1995-12' <= m <= '2026-11' and m in gold and m in fx]
eq, go, idx, prev, div = [], [], 100.0, None, None
for m in months:
    p = float(sp[m]['SP500']); div = float(sp[m]['Dividend']) if sp[m]['Dividend'] else div
    if prev: idx *= (p + div / 12) / prev  # Kurs plus ein Zwölftel der Jahresdividende
    prev = p; eq.append(idx * fx[m]); go.append(gold[m] * fx[m])
out = dict(asOf=months[-1], months=months, eq=[round(x / eq[0] * 100, 2) for x in eq], gold=[round(x / go[0] * 100, 2) for x in go],
    crises=[['Russlandkrise 1998', '1998-04', '1998-08'], ['Technologieblase 2000', '2000-01', '2001-01'], ['Finanzkrise 2007', '2007-01', '2007-12'], ['Corona 2020', '2019-12', '2020-02'], ['Zinsschock 2022', '2021-10', '2022-01'], ['Zollschock 2025', '2024-12', '2025-03']],
    sources=dict(sp=['S&P 500 mit Dividenden, Monatswerte nach Robert Shiller', 'https://github.com/datasets/s-and-p-500'], gold=['Goldpreis in Dollar, Monatswerte', 'https://github.com/datasets/gold-prices'], fx=['Wechselkurs Franken je Dollar, Monatswerte', 'https://github.com/datasets/exchange-rates']))
json.dump(out, open(os.path.join(here, '..', 'content', 'historie.json'), 'w', encoding='utf8'), ensure_ascii=False)
print(len(months), months[0], months[-1], out['eq'][-1], out['gold'][-1])
