/** Stellar classes: each CNL division is one colour of the partner's spectrum (MASTER v6, the Spectrum Rule). */
export const DIV_COLORS_MAP: Record<string, string> = {
  EB: '#7c9bff', HON: '#f6c66b', FMSG: '#ff8a65', FMCT: '#c39bff', SVC: '#5fddb8',
}
export const DIV_NAME: Record<string, string> = {
  EB: 'Enterprise Business', HON: 'Licensed & Own Brands', FMSG: 'Gadgets & Drones', FMCT: 'Consumer & AI Tech', SVC: 'Services & Annuity',
}
export const KIND: Record<string, { label: string; color: string }> = {
  cross_sell: { label: 'Cross-sell', color: '#8fb8ff' },
  upsell: { label: 'Upsell', color: '#c39bff' },
  solution: { label: 'Solution', color: '#f6c66b' },
  recurring: { label: 'Annuity', color: '#5fddb8' },
}
export const CHART = { grid: 'rgba(236,228,214,0.06)', axis: '#aba6bc' }
