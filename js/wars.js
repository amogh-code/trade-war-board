// Who is who, what is what, and the ready-made wars.

export const GOODS = [
  { id: 'all', name: 'Everything', ind: ['A01', 'A02', 'A03', 'B05', 'B06', 'B07', 'B08', 'C10T12', 'C13T15', 'C16', 'C17_18', 'C19', 'C20', 'C21', 'C22', 'C23', 'C24A', 'C24B', 'C25', 'C26', 'C27', 'C28', 'C29', 'C301', 'C302T309', 'C31T33'] },
  { id: 'car', name: 'Cars', ind: ['C29'] },
  { id: 'phone', name: 'Electronics', ind: ['C26', 'C27'] },
  { id: 'shirt', name: 'Clothes', ind: ['C13T15'] },
  { id: 'steel', name: 'Metals', ind: ['C24A', 'C24B', 'C25'] },
  { id: 'food', name: 'Food', ind: ['A01', 'A03', 'C10T12'] },
  { id: 'pill', name: 'Medicine', ind: ['C21'] },
  { id: 'gear', name: 'Machines', ind: ['C28'] },
  { id: 'chair', name: 'Toys, furniture', ind: ['C31T33'] },
  { id: 'oil', name: 'Fuel', ind: ['B05', 'B06', 'C19'] },
  { id: 'plane', name: 'Planes, ships', ind: ['C301', 'C302T309'] },
  { id: 'flask', name: 'Chemicals', ind: ['C20', 'C22'] },
];

export const NAMES = {
  AGO: 'Angola', ARE: 'UAE', ARG: 'Argentina', AUS: 'Australia', AUT: 'Austria', BEL: 'Belgium', BGD: 'Bangladesh', BGR: 'Bulgaria', BLR: 'Belarus', BRA: 'Brazil', BRN: 'Brunei',
  CAN: 'Canada', CHE: 'Switzerland', CHL: 'Chile', CHN: 'China', CIV: 'Ivory Coast', CMR: 'Cameroon', COD: 'DR Congo', COL: 'Colombia', CRI: 'Costa Rica', CYP: 'Cyprus', CZE: 'Czechia',
  DEU: 'Germany', DNK: 'Denmark', EGY: 'Egypt', ESP: 'Spain', EST: 'Estonia', FIN: 'Finland', FRA: 'France', GBR: 'Britain', GRC: 'Greece', HKG: 'Hong Kong', HRV: 'Croatia', HUN: 'Hungary',
  IDN: 'Indonesia', IND: 'India', IRL: 'Ireland', ISL: 'Iceland', ISR: 'Israel', ITA: 'Italy', JOR: 'Jordan', JPN: 'Japan', KAZ: 'Kazakhstan', KHM: 'Cambodia', KOR: 'Korea', LAO: 'Laos',
  LTU: 'Lithuania', LUX: 'Luxembourg', LVA: 'Latvia', MAR: 'Morocco', MEX: 'Mexico', MLT: 'Malta', MMR: 'Myanmar', MYS: 'Malaysia', NGA: 'Nigeria', NLD: 'Netherlands', NOR: 'Norway',
  NZL: 'New Zealand', PAK: 'Pakistan', PER: 'Peru', PHL: 'Philippines', POL: 'Poland', PRT: 'Portugal', ROU: 'Romania', RUS: 'Russia', SAU: 'Saudi Arabia', SEN: 'Senegal', SGP: 'Singapore',
  STP: 'São Tomé', SVK: 'Slovakia', SVN: 'Slovenia', SWE: 'Sweden', THA: 'Thailand', TUN: 'Tunisia', TUR: 'Türkiye', TWN: 'Taiwan', UKR: 'Ukraine', USA: 'America', VNM: 'Vietnam',
  ZAF: 'South Africa', ROW: 'Everyone else',
};

export const TRADES = {
  A01: 'farms', A02: 'forests', A03: 'fishing boats', B05: 'coal mines', B06: 'oil fields', B07: 'ore mines', B08: 'quarries', B09: 'drillers', C10T12: 'food factories', C13T15: 'clothes makers',
  C16: 'sawmills', C17_18: 'paper mills', C19: 'refineries', C20: 'chemical plants', C21: 'medicine makers', C22: 'plastics makers', C23: 'glass and cement', C24A: 'steel mills', C24B: 'metal smelters',
  C25: 'metal shops', C26: 'electronics makers', C27: 'electrical makers', C28: 'machine makers', C29: 'car plants', C301: 'shipyards', C302T309: 'plane makers', C31T33: 'furniture and toys',
  D: 'power plants', E: 'waterworks', F: 'builders', G: 'shops', H49: 'truckers', H50: 'shippers', H51: 'airlines', H52: 'warehouses', H53: 'couriers', I: 'restaurants', J58T60: 'studios', J61: 'phone networks',
  J62_63: 'software firms', K: 'banks', L: 'landlords', M: 'engineers', N: 'agencies', O: 'government', P: 'schools', Q: 'hospitals', R: 'entertainers', S: 'repair shops', T: 'home help',
};

export const EU = 'AUT BEL BGR HRV CYP CZE DNK EST FIN FRA DEU GRC HUN IRL ITA LVA LTU LUX MLT NLD POL PRT ROU SVK SVN ESP SWE'.split(' ');
const FTA = 'AUS CHL COL CRI ISR JOR KOR MAR PER SGP'.split(' ');
const PARTNER = { CAN: 'Canada', CHN: 'China', JPN: 'Japan', MEX: 'Mexico', GBR: 'UK' };
export const partnerGroup = c => PARTNER[c] || (EU.includes(c) ? 'EU' : FTA.includes(c) ? 'Free-trade partners' : 'Rest of World');

/**
 * A move is { by: 'USA', on: 'CHN' | '*', goods: 'phone', rate: 0.25 }, or a table of rates by industry
 * in place of goods and rate. Ready-made wars are lists of moves.
 */
export function readyMade(id, tariffs, econ) {
  if (id === 'trump1') return [
    { by: 'USA', on: 'CHN', table: tariffs.peak2018 },
    { by: 'USA', on: '*', except: ['CAN', 'MEX', 'KOR', 'AUS', 'BRA', 'ARG'], table: { C24A: .25, C24B: .1 } },
    { by: 'CHN', on: 'USA', goods: 'all', rate: .14 },
  ];
  if (id === 'now') {
    const groups = {}; for (const c of econ) if (c !== 'USA') (groups[partnerGroup(c)] ||= []).push(c);
    return Object.entries(groups).map(([g, on]) => ({ by: 'USA', on, table: tariffs.today[g] }));
  }
  if (id === 'india') return [{ by: 'USA', on: 'IND', table: Object.fromEntries(GOODS[0].ind.filter(k => !['C21', 'C26', 'C19', 'B05', 'B06'].includes(k)).map(k => [k, k === 'C29' ? .25 : .5])) }];
  if (id === 'all') return [{ by: '*', on: '*', goods: 'all', rate: .25 }];
}

/** Turns moves into the engine's list of tariffs. */
export function tariffsFrom(w, moves, add, empty) {
  const every = w.econ.map((_, i) => i), at = c => w.econ.indexOf(c), t = empty(w);
  const list = (x, not = []) => (x === '*' ? every : [].concat(x).map(at)).filter(i => !not.includes(w.econ[i]));
  for (const m of moves) {
    const by = list(m.by), on = list(m.on, m.except);
    if (m.table) for (const [k, r] of Object.entries(m.table)) add(w, t, by, on, [w.ind.indexOf(k)], r);
    else add(w, t, by, on, GOODS.find(g => g.id === m.goods).ind.map(k => w.ind.indexOf(k)), m.rate);
  }
  return t;
}
