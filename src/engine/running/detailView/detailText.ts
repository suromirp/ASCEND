// Number and time forms of the screen "Run in detail".

export const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
export const pct = (a: number, b: number) => ((a - b) / b) * 100;
export const nl = (n: number, decimals = 1) => {
  const f = 10 ** decimals;
  return String(Math.round(n * f) / f).replace('.', ',');
};
export const secs = (n: number) => `${Math.round(n)} ${Math.round(n) === 1 ? 'seconde' : 'seconden'}`;
export const beats = (n: number) => `${Math.round(n)} ${Math.round(n) === 1 ? 'slag' : 'slagen'}`;
export const kmList = (list: number[]) => (list.length === 1 ? `km ${list[0]}` : `km ${list.slice(0, -1).join(', ')} en ${list[list.length - 1]}`);

/** "27:40", or "1:04:10" from an hour on. */
export function clock(sec: number): string {
  const s = Math.round(Math.max(0, sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = String(s % 60).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${r}` : `${m}:${r}`;
}

/** "6,03 km", or "800 m" under a kilometre. */
export function distanceLabel(m: number): string {
  return m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(2).replace('.', ',')} km`;
}
