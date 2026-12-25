export const round = (n: number, decimals = 0): number => {
  const f = 10 ** decimals;
  return Math.round(n * f) / f;
};

export const r1 = (n: number): number => Math.round(n * 10) / 10;

export const r2 = (n: number): number => Math.round(n * 100) / 100;
