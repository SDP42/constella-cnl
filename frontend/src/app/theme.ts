export const DIV_COLORS_MAP: Record<string, string> = {
  EB: '#2b4bff', HON: '#e59a00', FMSG: '#ff5a3c', FMCT: '#7b5cff', SVC: '#0c8f7a',
}
export const DIV_NAME: Record<string, string> = {
  EB: 'Enterprise Business', HON: 'Licensed & Own Brands', FMSG: 'Gadgets & Drones', FMCT: 'Consumer & AI Tech', SVC: 'Services & Annuity',
}
export const KIND: Record<string, { label: string; color: string }> = {
  cross_sell: { label: 'Cross-sell', color: '#2b4bff' },
  upsell: { label: 'Upsell', color: '#7b5cff' },
  solution: { label: 'Solution', color: '#d9381e' },
  recurring: { label: 'Annuity', color: '#0c8f7a' },
}
export const CHART = { grid: 'rgba(11,16,38,0.06)', axis: '#4a5272' }
