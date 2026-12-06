# Rohdaten: stockanalysis.com, Seite "Forecast" je Titel. d = Datum des Datenstands.
# Felder: id, name, tick, rolle, themenbezug(1-5), risiko, daten
def D(date, price, cur, rating, n, target, low, high, up, sb, buy, hold, sell, revG, revG2, epsG, epsG2, fpe):
    return dict(date=date, price=price, cur=cur, rating=rating, analysts=n, target=target, low=low, high=high, upside=up, sb=sb, buy=buy, hold=hold, sell=sell, revG=revG, revG2=revG2, epsG=epsG, epsG2=epsG2, fpe=fpe)
N = None
R = {
 'kuenstliche-intelligenz': [
  ('nvidia','Nvidia','NVDA · Nasdaq','KI-Chips, Marktführer',5,'mittel','stocks/nvda',D('2026-12-04',138.81,'USD','Buy',63,239.11,130,369,72.26,39,10,12,0,96.26,71.55,102.44,71.97,14.38)),
  ('broadcom','Broadcom','AVGO · Nasdaq','Netzwerkchips und massgeschneiderte KI-Chips',4,'mittel','stocks/avgo',D('2026-12-04',317.18,'USD','Strong Buy',50,519.17,398.47,660,63.68,39,8,3,0,65.86,64.54,70.85,65.4,27.22)),
  ('tsmc','TSMC','TSM · NYSE','Fertigt fast alle KI-Chips',4,'mittel','stocks/tsm',D('2026-11-27',353.34,'USD','Strong Buy',21,586.69,440,1000,66.04,14,6,1,0,46.67,38.09,66.98,35.55,21.08)),
  ('micron','Micron Technology','MU · Nasdaq','Hochleistungsspeicher',4,'hoch','stocks/mu',D('2026-12-04',727.08,'USD','Strong Buy',49,1500,361,3000,106.26,37,8,4,0,106.31,14.74,131.23,16.76,4.16)),
  ('lumentum','Lumentum','LITE · Nasdaq','Laser für optische Verbindungen',5,'hoch','stocks/lite',D('2026-12-02',577.87,'USD','Buy',26,1026,638,1400,77.55,17,3,6,0,120.31,58.51,188.8,60.13,23.08)),
  ('coherent','Coherent','COHR · NYSE','Laser und Optik für Rechenzentren',4,'mittel','stocks/cohr',D('2026-11-17',187.22,'USD','Strong Buy',27,371.92,228,524.96,98.65,18,5,4,0,57.41,39.06,84.9,52.12,18.05)),
  ('arista','Arista Networks','ANET · NYSE','Netzwerk-Switches für Rechenzentren',4,'mittel','stocks/anet',D('2026-10-26',172.37,'USD','Strong Buy',32,243.59,190,290,41.32,24,7,1,0,40.81,29.03,38.15,26.86,41.87)),
  ('gev','GE Vernova','GEV · NYSE','Gasturbinen und Netztechnik',3,'mittel','stocks/gev',D('2026-10-30',857.87,'USD','Strong Buy',38,1191,940,1450,38.81,26,6,6,0,23.28,13.94,-6.29,65.09,54.91)),
  ('vertiv','Vertiv','VRT · NYSE','Kühlung und Stromverteilung',5,'mittel','stocks/vrt',D('2026-12-04',191.86,'USD','Strong Buy',32,323.12,200,416,68.41,23,4,5,0,43.87,33.11,71.21,37.76,26.68)),
  ('bloom','Bloom Energy','BE · NYSE','Strom direkt am Rechenzentrum',4,'hoch','stocks/be',D('2026-11-24',163.02,'USD','Buy',29,279.31,102,380,71.33,11,6,11,0,123.61,58.80,330.08,63.80,49.87)),
 ],
 'quantencomputing': [
  ('ionq','IonQ','IONQ · NYSE','Reine Quantenfirma, gefangene Ionen',5,'sehr hoch','stocks/ionq',D('2026-11-06',32.62,'USD','Strong Buy',13,56.3,40,75,72.59,10,1,2,0,258.13,77.67,N,N,N)),
  ('rigetti','Rigetti Computing','RGTI · Nasdaq','Reine Quantenfirma, supraleitende Chips',5,'sehr hoch','stocks/rgti',D('2026-11-11',7.16,'USD','Buy',14,19.57,7.12,40,173.32,8,1,4,0,184.56,105.77,N,N,N)),
  ('dwave','D-Wave Quantum','QBTS · NYSE','Quantenrechner für Optimierung',5,'sehr hoch','stocks/qbts',D('2026-11-12',6.52,'USD','Strong Buy',17,23.72,10.88,35,263.80,13,1,3,0,52.13,102.94,N,N,N)),
  ('qubt','Quantum Computing Inc.','QUBT · Nasdaq','Photonische Quantentechnik, kaum Umsatz',5,'sehr hoch','stocks/qubt',D('2026-11-10',4.83,'USD','Buy',6,18,10,32,272.67,4,0,2,0,4162.11,80.99,N,N,N)),
  ('ibm','IBM','IBM · NYSE','Konzern mit klarem Quanten-Fahrplan',2,'tief','stocks/ibm',D('2026-10-27',257.81,'USD','Buy',25,259.3,174,300,0.58,9,3,11,1,4.49,3.79,7.16,6.57,20.76)),
  ('alphabet','Alphabet','GOOGL · Nasdaq','Eigene Quantenchips, Cloud',1,'tief','stocks/googl',D('2026-12-03',285.39,'USD','Strong Buy',59,394.39,300,500,38.19,42,11,6,0,24.03,27.38,19.05,19.72,22.18)),
  ('honeywell','Honeywell','HON · Nasdaq','Mehrheitseigner von Quantinuum',2,'tief','stocks/hon',D('2026-10-26',220.03,'USD','Buy',24,253.48,186,290,15.20,11,3,9,1,-46.18,1.74,-56.84,16.60,26.06)),
  ('keysight','Keysight Technologies','KEYS · NYSE','Steuer- und Messelektronik',2,'tief','stocks/keys',D('2026-10-30',307.20,'USD','Buy',12,418,350,487,36.07,7,3,2,0,32.38,15.39,60.25,21.44,26.77)),
  ('formfactor','FormFactor','FORM · Nasdaq','Prüftechnik, auch für Tiefsttemperaturen',2,'mittel','stocks/form',D('2026-10-19',95.03,'USD','Buy',10,153.89,100,200,61.94,6,0,4,0,31.59,16.98,135.12,23.89,31.09)),
  ('microsoft','Microsoft','MSFT · Nasdaq','Eigene Quantenforschung, Cloud-Zugang',1,'tief','stocks/msft',D('2026-11-24',492.85,'USD','Strong Buy',58,637.36,440,870,29.32,41,14,3,0,19.32,20.72,15.91,20.97,24.61)),
 ],
 'geopolitik': [
  ('rheinmetall','Rheinmetall','RHM · Xetra','Munition, Panzer, Flugabwehr',5,'hoch','quote/etr/RHM',D('2026-11-19',735.80,'EUR','Buy',22,1296,900,1780,76.17,11,6,5,0,33.32,33.97,36.57,46.82,21.93)),
  ('bae','BAE Systems','BA. · London','Flugzeuge, Schiffe, U-Boote, Elektronik',5,'tief','quote/lon/BA',D('2026-10-09',2012,'GBX','Buy',20,2314,1700,2620,15.02,8,3,7,0,17.59,8.72,11.65,14.03,23.96)),
  ('kongsberg','Kongsberg','KOG · Oslo','Flugabwehr, Lenkwaffen, Marinetechnik',5,'mittel','quote/osl/KOG',D('2026-10-16',315.30,'NOK','Buy',11,398.45,329,554,26.37,5,2,3,0,34.78,49.59,-19.43,55.51,43.29)),
  ('hensoldt','Hensoldt','HAG · Xetra','Radar und Sensoren',5,'mittel','quote/etr/HAG',D('2026-10-16',86.72,'EUR','Buy',16,92.06,62,105,6.16,8,1,6,0,14.69,16.92,29.92,31.18,45.55)),
  ('leonardo','Leonardo','LDO · Mailand','Helikopter, Elektronik, Kampfflugzeuge',5,'mittel','quote/bit/LDO',D('2026-10-09',49.37,'EUR','Buy',19,68.07,55,82,37.89,7,7,5,0,14.26,11.15,27.05,19.90,20.49)),
  ('saab','Saab','SAAB B · Stockholm','Kampfjets, Radar, U-Boote',5,'mittel','quote/sto/SAAB.B',D('2026-10-27',651.90,'SEK','Hold',14,648.14,330,760,-0.58,2,2,8,1,24.78,21.17,28.31,27.38,43.42)),
  ('thales','Thales','HO · Paris','Elektronik, Radar, Cybersicherheit',4,'tief','quote/epa/HO',D('2026-11-27',239.20,'EUR','Buy',19,284.68,250,330,19.01,9,2,7,0,7.89,9.04,11.02,14.40,22.08)),
  ('lockheed','Lockheed Martin','LMT · NYSE','Kampfjets, Raketen, grösster US-Rüstungskonzern',5,'tief','stocks/lmt',D('2026-10-26',635.20,'USD','Buy',23,645.48,498,835,1.62,8,3,11,0,8.35,6.91,42.78,8.31,20.70)),
  ('rtx','RTX','RTX · NYSE','Flugabwehr (Patriot), Triebwerke',4,'tief','stocks/rtx',D('2026-10-22',191.01,'USD','Buy',24,227.78,200,250,19.25,10,6,8,0,8.54,7.53,15.26,8.51,26.35)),
  ('northrop','Northrop Grumman','NOC · NYSE','Bomber, Raumfahrt, Raketenabwehr',5,'tief','stocks/noc',D('2026-10-26',565.41,'USD','Buy',26,633.5,430,815,12.04,12,3,10,1,5.00,6.48,13.17,0.65,18.97)),
 ],
 'mentale-gesundheit': [
  ('helus','Helus Pharma','HELP · Nasdaq','Psilocin gegen Depression, vor Zulassung',5,'sehr hoch','stocks/help',D('2026-10-23',10.36,'USD','Strong Buy',11,41.4,15.15,70.32,299.61,10,1,0,0,N,N,30.57,39.93,N)),
  ('compass','Compass Pathways','CMPS · Nasdaq','Psilocybin, Zulassungsgesuch eingereicht',5,'sehr hoch','stocks/cmps',D('2026-10-16',10.75,'USD','Strong Buy',16,23.75,13,65,120.93,12,3,1,0,N,N,N,N,N)),
  ('definium','Definium Therapeutics','DFTX · Nasdaq','LSD-Tablette gegen Depression',5,'sehr hoch','stocks/mnmd',D('2026-12-05',35.81,'USD','Strong Buy',19,72.83,55,91,103.38,14,5,0,0,N,N,N,N,N)),
  ('ghresearch','GH Research','GHRS · Nasdaq','Inhalierbares DMT, vor entscheidenden Studien',5,'sehr hoch','stocks/ghrs',D('2026-08-31',27.28,'USD','Strong Buy',9,42.89,38,65,57.22,7,2,0,0,N,N,-48.1,-58.12,N)),
  ('axsome','Axsome Therapeutics','AXSM · Nasdaq','Zugelassene Medikamente gegen Depression',4,'hoch','stocks/axsm',D('2026-10-26',144.06,'USD','Strong Buy',22,280.33,245,380,94.59,18,3,1,0,49.09,59.2,14.12,223.8,39.0)),
  ('lifestance','LifeStance Health','LFST · Nasdaq','Ambulante Psychotherapie und Psychiatrie',5,'mittel','stocks/lfst',D('2026-10-15',12.56,'USD','Buy',11,14.4,12,18,14.65,7,2,2,0,19.96,14.48,97.1,19.82,34.94)),
  ('uhs','Universal Health Services','UHS · NYSE','Spitäler und Psychiatrie, kauft Talkspace',3,'tief','stocks/uhs',D('2026-10-07',186.89,'USD','Buy',20,196.12,166,290,4.94,6,0,13,1,7.12,4.80,3.39,6.28,8.32)),
  ('acadia','Acadia Healthcare','ACHC · Nasdaq','Psychiatrische Kliniken',5,'mittel','stocks/achc',D('2026-09-28',31.90,'USD','Buy',14,33.79,17,41,5.92,6,2,5,1,3.48,5.84,-22.36,18.93,20.54)),
  ('neuronetics','Neuronetics','STIM · Nasdaq','Magnetstimulation, eigene Kliniken',5,'sehr hoch','stocks/stim',D('2026-12-03',1.64,'USD','Strong Buy',5,5.75,4,7,250.61,4,1,0,0,8.77,9.10,N,N,N)),
  ('jnj','Johnson & Johnson','JNJ · NYSE','Spravato, breiter Pharmakonzern',1,'tief','stocks/jnj',D('2026-10-26',266.48,'USD','Buy',23,279.41,190,320,4.85,11,5,6,0,7.46,6.50,3.05,4.48,23.96)),
 ],
 'humanoide-roboter': [
  ('schaeffler','Schaeffler','SHA0 · Xetra','Lager und Drehantriebe für Gelenke',3,'mittel','quote/etr/SHA0',D('2026-10-07',5.85,'EUR','Buy',11,8.70,6.5,12,48.72,6,0,5,0,-0.31,3.15,79.0,129.68,20.80)),
  ('harmonic','Harmonic Drive Systems','6324 · Tokio','Wellgetriebe, Erfinder der Technik',5,'hoch','quote/tyo/6324',D('2026-11-06',4265,'JPY','Buy',10,7597,3300,11000,78.12,7,0,2,0,26.70,14.31,310.03,46.94,61.24)),
  ('timken','Timken','TKR · NYSE','Lager und Antriebstechnik',2,'tief','stocks/tkr',D('2026-10-12',114.97,'USD','Buy',12,144.2,130,160,25.42,5,2,5,0,5.82,3.10,17.58,16.15,18.35)),
  ('cognex','Cognex','CGNX · Nasdaq','Industrielle Bildverarbeitung',3,'mittel','stocks/cgnx',D('2026-10-12',55.55,'USD','Buy',20,79.37,60,92,42.88,9,5,6,0,15.29,11.0,66.17,19.28,32.77)),
  ('mobis','Hyundai Mobis','012330 · Seoul','Antriebe für Atlas von Boston Dynamics',2,'mittel','quote/krx/012330',D('2026-10-16',352500,'KRW','Buy',30,641500,470000,920000,81.99,17,10,3,0,5.43,6.15,11.74,12.11,7.72)),
  ('unitree','Unitree Robotics','688836 · Shanghai','Roboterbauer, liefert in Stückzahlen',5,'sehr hoch','quote/sha/688836',D('2026-12-04',708.98,'CNY','Hold',10,696.06,345,995,-1.82,1,3,4,1,60.72,78.33,N,72.65,460.17)),
  ('tesla','Tesla','TSLA · Nasdaq','Optimus, im Kern Autohersteller',2,'hoch','stocks/tsla',D('2026-11-24',400.0,'USD','Buy',45,419.05,128.11,600,4.76,16,5,23,0,13.71,13.43,4.14,25.17,231.39)),
  ('regal','Regal Rexnord','RRX · NYSE','Motoren und Antriebe (Marke Kollmorgen)',3,'mittel','stocks/rrx',D('2026-10-12',147.92,'USD','Strong Buy',11,231.1,196,275,56.23,9,1,1,0,4.41,14.07,9.98,21.75,13.94)),
  ('teradyne','Teradyne','TER · Nasdaq','Chiptester, dazu Leichtbauroboter',2,'mittel','stocks/ter',D('2026-10-29',274.37,'USD','Buy',17,424.67,340,550,54.78,11,1,5,0,63.98,23.82,138.47,26.01,29.05)),
  ('nabtesco','Nabtesco','6268 · Tokio','Präzisionsgetriebe für Industrieroboter',4,'mittel','quote/tyo/6268',D('2026-09-08',4792,'JPY','Hold',11,5399,3540,6800,12.67,3,0,5,1,12.69,5.33,N,N,N)),
 ],
}
# Schweizer Firmen je Thema (an der SIX kotiert), gleiche Felder wie oben
CH = {
 'kuenstliche-intelligenz': [
  ('hubersuhner','Huber+Suhner','HUBN · SIX','Glasfaser-Verbindungen für Rechenzentren',3,'mittel','quote/swx/HUBN',D('2026-12-03',170.80,'CHF','Buy',5,248.20,200,300,45.32,3,1,1,0,17.03,26.61,21.78,46.83,34.80)),
  ('abb','ABB','ABBN · SIX','Stromverteilung und Elektrifizierung für Rechenzentren',2,'tief','quote/swx/ABBN',D('2026-10-20',70.96,'CHF','Hold',27,83.31,66.67,96.11,17.40,2,2,21,2,14.82,11.66,22.79,12.75,26.95)),
  ('vat','VAT Group','VACN · SIX','Vakuumventile für die Chipfertigung',3,'hoch','quote/swx/VACN',D('2026-10-06',698.20,'CHF','Buy',18,713.11,390,860,2.14,7,3,7,1,23.57,41.27,48.18,60.03,65.99)),
 ],
 'quantencomputing': [],
 'geopolitik': [
  ('cicor','Cicor Technologies','CICN · SIX','Elektronik für Luftfahrt und Verteidigung',3,'mittel','quote/swx/CICN',D('2026-09-21',132.00,'CHF','Strong Buy',10,173.89,165,192,31.73,6,3,1,0,15.66,9.54,2.66,31.87,17.26)),
  ('montana','Montana Aerospace','AERO · SIX','Flugzeugstrukturteile, zivil und militärisch',3,'mittel','quote/swx/AERO',D('2026-11-19',22.70,'CHF','Buy',6,33.94,24.68,53.04,49.52,4,1,1,0,9.56,9.47,515.70,39.95,21.67)),
 ],
 'mentale-gesundheit': [
  ('idorsia','Idorsia','IDIA · SIX','Schlafmittel Quviviq, schreibt Verluste',3,'sehr hoch','quote/swx/IDIA',D('2026-10-27',4.506,'CHF','Buy',3,5.33,4.5,6,18.35,2,0,1,0,-4.15,23.92,N,N,N)),
  ('newron','Newron Pharmaceuticals','NWRN · SIX','Wirkstoff gegen Schizophrenie, noch in Studien',5,'sehr hoch','quote/swx/NWRN',D('2026-10-08',7.21,'CHF','Strong Buy',3,43.27,18.98,72.95,500.14,3,0,0,0,-49.79,297.16,N,N,N)),
 ],
 'humanoide-roboter': [
  ('sensirion','Sensirion','SENS · SIX','Sensoren für Durchfluss, Gas und Feuchte',2,'mittel','quote/swx/SENS',D('2026-09-21',83.20,'CHF','Buy',4,89.00,79,100,6.97,2,1,1,0,3.70,8.73,73.63,12.96,37.15)),
  ('lem','LEM Holding','LEHN · SIX','Stromsensoren für Antriebe und Motorsteuerungen',2,'mittel','quote/swx/LEHN',D('2026-10-30',604.00,'CHF','Hold',5,594.80,475,719,-1.52,0,0,5,0,14.43,5.32,188.33,12.45,22.00)),
 ],
}
# 52-Wochen-Band (Tief, Hoch) von der Übersichtsseite je Titel. None: kein aktueller Wert.
W52 = {'nvidia':(124.50,243.37),'broadcom':(278,495),'tsmc':(275.08,487.47),'micron':(192.59,1255),'lumentum':(229.59,1143),'coherent':(142.46,440),'arista':(115.42,217.41),'gev':(574.80,1195.94),'vertiv':(147.82,379.94),'bloom':(75.70,351.28),
 'ionq':(20.28,73.65),'rigetti':(6.87,30.21),'dwave':(6.08,32.39),'qubt':(6.08,16.79),'ibm':(199.19,332.46),'alphabet':(262.73,408.61),'honeywell':(195.87,260.28),'keysight':(165.06,389.93),'formfactor':(41.84,160.27),'microsoft':(349.20,559.15),
 'rheinmetall':(900.20,1966),'bae':(1529,2360),'kongsberg':(228.5,427),'hensoldt':(63.18,101.90),'leonardo':(44.25,66.26),'saab':(445.10,748.80),'thales':(211.90,274.20),'lockheed':(445.43,692),'rtx':(168.65,226.88),'northrop':(470.06,774),
 'helus':(3.76,15.15),'compass':(4.88,15.87),'definium':(11.80,49.70),'ghresearch':(12.04,31.44),'axsome':(123,260.19),'lifestance':(4.77,13.56),'uhs':(140.08,246.33),'acadia':(11.43,35.83),'neuronetics':(0.80,3.44),'jnj':(193.45,288.11),
 'schaeffler':(5.37,11.98),'harmonic':(2420,9150),'timken':(73.62,146.37),'cognex':None,'mobis':(288000,822000),'unitree':(458.02,1100),'tesla':(297.38,498.83),'regal':(127.96,247.80),'teradyne':(182.16,487.91),'nabtesco':(3196,6113),
 'hubersuhner':(138,288),'abb':(53.78,89.14),'vat':(305.10,727.20),'cicor':(110.20,229),'montana':(19.78,35.30),'idorsia':(2.80,7.56),'newron':(9.83,31.85),'sensirion':(49.50,94.30),'lem':(254.50,590)}
def clip(x, lo, hi): return max(lo, min(hi, x))
def score(d, purity):
    g = 6 if d['revG2'] is None else clip(d['revG2'], 0, 60) / 60 * 25
    if d['fpe'] is None or d['epsG2'] is None or d['epsG2'] <= 0: v = 3
    else: v = clip((3 - d['fpe'] / d['epsG2']) / 2.5, 0, 1) * 25
    tot = d['sb'] + d['buy'] + d['hold'] + d['sell']
    a = (d['sb'] + d['buy']) / tot * 15 + clip(d['upside'], 0, 60) / 60 * 10
    p = purity * 5
    return dict(wachstum=round(g), bewertung=round(v), analysten=round(a), themenbezug=p, total=round(g + v + a + p))
if __name__ == '__main__':
    for t, rows in R.items():
        print(t)
        for r in sorted(rows, key=lambda r: -score(r[7], r[4])['total']):
            s = score(r[7], r[4]); print('  %3d %-26s W%2d B%2d A%2d T%2d  %s' % (s['total'], r[1], s['wachstum'], s['bewertung'], s['analysten'], s['themenbezug'], r[5]))
