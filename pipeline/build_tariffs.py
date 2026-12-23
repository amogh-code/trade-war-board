"""Works out three sets of real tariffs by industry, for the board's ready-made wars and for the test.

    python3 pipeline/build_tariffs.py path/to/tariff-rate-tracker path/to/budget-lab-interactives data/tariffs.json

Source: The Budget Lab at Yale (2026), Tariff Rate Tracker and State of U.S. Tariffs (MIT licence).

peak2018  extra US rate on China at the September 2019 peak: lists 1-3 at 25%, list 4A at 15%
          (each industry's rate is the share of its tariff lines on each list, times the rate)
avg2019   the same, averaged over 2019 (list 3 rose from 10 to 25% in May, 4A began in September)
today     extra US rate by partner and industry on 24 November 2026, over 1 January 2025.
          The source gives partners and product groups separately, so a cell is partner x group / average.
"""
import csv, json, sys
from collections import defaultdict
trk, dash, dst = sys.argv[1:4]
GTAP = dict(A01='PDR WHT GRO V_F OSD C_B PFB OCR CTL OAP RMK WOL', A02='FRS', A03='FSH', B05='COA', B06='OIL GAS GDT', B07='OXT', B08='OXT',
    C10T12='CMT OMT VOL MIL PCR SGR OFD B_T', C13T15='TEX WAP LEA', C16='LUM', C17_18='PPP', C19='P_C', C20='CHM', C21='BPH', C22='RPP', C23='NMM',
    C24A='I_S', C24B='NFM', C25='FMP', C26='ELE', C27='EEQ', C28='OME', C29='MVH', C301='OTN', C302T309='OTN', C31T33='OMF')
lists = {}
for r in csv.DictReader(open(f'{trk}/resources/s301_product_lists.csv')): 
    if r['list'] in ('1', '2', '3', '3_addl', '4A'): lists.setdefault(r['hts8'].zfill(8), r['list'])
cw = {r['hs10'].zfill(10): r['gtap_code'] for r in csv.DictReader(open(f'{trk}/resources/hs10_gtap_crosswalk.csv'))}
tot, by = defaultdict(float), defaultdict(lambda: defaultdict(float))
for h, g in cw.items():
    tot[g] += 1; by[g][lists.get(h[:8])] += 1
def rates(rule):
    out = {}
    for ind, gs in GTAP.items():
        gs = gs.split(); t = sum(tot[g] for g in gs)
        out[ind] = round(sum(by[g][l] * x for g in gs for l, x in rule.items()) / t, 4) if t else 0
    # Counting tariff lines misleads for electronics: phones, laptops and consoles are a handful of
    # lines but about 60% of the value, and they were on list 4B, which never took effect.
    out['C26'] = round(.30 * rule['3'] + .10 * rule['4A'], 4)
    return out
peak = {'1': .25, '2': .25, '3': .25, '3_addl': .25, '4A': .15}
avg = {'1': .25, '2': .25, '3': .20, '3_addl': .20, '4A': .05}

def read(kind):
    t = defaultdict(dict)
    for r in csv.DictReader(open(f'{dash}/tools/state-of-tariffs/data/statutory-rates/{kind}/data.csv')):
        if r['scenario'].startswith('tracker_actual') and r['time'] in ('2025-01-01', '2026-11-24'): t[r['time']][r['series']] = float(r['value'])
    return {k: max(0, v - t['2025-01-01'][k]) / 100 for k, v in t['2026-11-24'].items()}
grp, partner, whole = read('daily-rate-by-hs'), read('daily-rate-by-country'), read('daily-rate-overall')
print('overall', whole, partner)
GROUP = dict(A01='Agriculture & live animals', A02='Wood, paper & printing', A03='Agriculture & live animals', B05='Energy (mineral fuels)', B06='Energy (mineral fuels)',
    B07='Minerals & ores', B08='Minerals & ores', C10T12='Processed foods, beverages & tobacco', C13T15='Textiles, apparel & footwear', C16='Wood, paper & printing',
    C17_18='Wood, paper & printing', C19='Energy (mineral fuels)', C20='Chemicals (ex-pharma)', C21='Pharmaceuticals', C22='Plastics & rubber', C23='Stone, cement, ceramics & glass',
    C24A='Iron & steel', C24B='Aluminum', C25='Other base metals', C26='Electronics & electrical equipment', C27='Electronics & electrical equipment', C28='Industrial machinery & computers',
    C29='Motor vehicles & parts', C301='Other transport equipment', C302T309='Other transport equipment', C31T33='Miscellaneous manufactures')
avgall = list(whole.values())[0]
today = {p: {i: round(min(.6, r * grp[g] / avgall), 4) for i, g in GROUP.items()} for p, r in partner.items()}
for p in today: today[p]['C24B'] = round(min(.6, partner[p] * (grp['Aluminum'] + grp['Precious metals & stones']) / 2 / avgall), 4)
json.dump({'peak2018': rates(peak), 'avg2019': rates(avg), 'today': today, 'todayAverage': round(avgall, 4)}, open(dst, 'w'), indent=1)
print(rates(peak)); print(today['China']); print(today['Mexico'])
