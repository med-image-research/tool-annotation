export function formatCount(n: number): string {
  return String(Math.trunc(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function formatConfidence(score: number): string {
  const pct = (score * 100).toFixed(2).replace(/\.00$/, '');
  return `${pct}%`;
}
