/**
 * Display rounding only. A score you need rounds up and a grade you are promised
 * rounds down, so following the screen never leaves you short.
 */
const tidy = (n: number) => String(Number(n.toFixed(6)));
const up = (n: number, d: number) => Math.ceil(n * 10 ** d - 1e-7) / 10 ** d;
const down = (n: number, d: number) => Math.floor(n * 10 ** d + 1e-7) / 10 ** d;

export const gradeText = (n: number) => `${(Math.round(n * 100) / 100).toFixed(2)}%`;
export const floorGradeText = (n: number) => `${down(n, 2).toFixed(2)}%`;
export const needPercentText = (fraction: number) => `${tidy(up(fraction * 100, 1))}%`;
export const needPointsText = (points: number) => tidy(up(points, 2));
export const numText = (n: number) => tidy(Math.round(n * 100) / 100);
