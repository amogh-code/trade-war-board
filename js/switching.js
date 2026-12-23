// How easily buyers change supplier (theta), from three published studies. Economists do not agree,
// so the board always runs all three and shows the spread.

/** Caliendo & Parro (2015), Table 1, 99% sample. As in the paper, basic metals, machinery and cars take the overall 4.49. */
const byIndustry = {
  A01: 9.11, A02: 9.11, A03: 9.11, B05: 13.53, B06: 13.53, B07: 13.53, B08: 13.53, B09: 13.53, C10T12: 2.62, C13T15: 8.1, C16: 11.5, C17_18: 16.52,
  C19: 64.85, C20: 3.13, C21: 3.13, C22: 1.67, C23: 2.41, C24A: 4.49, C24B: 4.49, C25: 6.99,
  C26: 8.54,                       // mean of office 12.95, communication 3.95 and medical 8.71
  C27: 12.91, C28: 4.49, C29: 4.49, C301: .39, C302T309: .39, C31T33: 3.98,
};
export const STUDIES = [
  { id: 'slow', theta: () => 1.12, name: 'Boehm, Levchenko & Pandalai-Nayar (2023)' },   // long-run tariff elasticity 2.12, less one
  { id: 'usual', theta: () => 4, name: 'Simonovska & Waugh (2014)' },
  { id: 'fine', theta: ind => byIndustry[ind] || 4.49, name: 'Caliendo & Parro (2015)' },
];
export const thetaFor = (w, id) => Float64Array.from(w.ind, STUDIES.find(s => s.id === id).theta);
