type Brush = CanvasRenderingContext2D;

function oval(g: Brush, color: string, x: number, y: number, rx: number, ry: number, tilt = 0) {
  g.fillStyle = color;
  g.beginPath();
  g.ellipse(x, y, rx, ry, tilt, 0, Math.PI * 2);
  g.fill();
}

function plate(g: Brush, color: string, x: number, y: number, w: number, h: number, r: number) {
  g.fillStyle = color;
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fill();
}

function paint(g: Brush, color: string, path: string) {
  g.fillStyle = color;
  g.fill(new Path2D(path));
}

function island(g: Brush, seed: number, den: boolean) {
  oval(g, '#125c62a3', 3, 21, 56, 27);
  oval(g, '#193f4966', 3, 16, 54, 27);
  paint(g, '#2e5350', 'M-50 -6Q-59 19 -39 27C-15 41 31 36 48 22Q57 17 51 -7Z');
  paint(g, '#608070', 'M-50 -6Q-57 21 -37 26L-22 30 -25 14 10 11 6 31 22 28 35 16 48 14 50 0Z');
  paint(g, '#92a87a', 'M-52 -7L-48 14 -40 23 -35 2 -30 12 -28 22 -21 24 -20 4Z');
  paint(g, '#3f6a5e', 'M-53 1C-55 -39 52 -39 53 1Q47 24 5 25T-53 1');
  oval(g, '#98be60', 0, -3, 53, 25);
  oval(g, '#d6db88', -2, -6, 51, 23);
  oval(g, den ? '#f6d58d' : '#ecddae', 0, -4, 45, 20);
  oval(g, '#f8eaba', -4, -6, 41, 17);
  paint(g, '#fff6d6', 'M-43 -7Q-32 -24 4 -22Q-26 -21 -43 -7');
  for (let i = 0; i < 13; i++) {
    const a = 1.97 * i + seed, f = 0.25 + (i * 7 % 13) * 0.05;
    oval(g, i % 3 ? '#ceab6e61' : '#fffae7', f * 45 * Math.cos(a), f * 20 * Math.sin(a) - 3, 1 + i%3, 1);
  }
  for (let i = 0; i < 8; i++) {
    const a = seed * 0.7 + i * 0.82, x = 48 * Math.cos(a), y = 22 * Math.sin(a) - 3;
    oval(g, '#799f49', x, y, 5, 3);
    oval(g, '#bdcf59', x - 1, y - 2, 5, 3);
    if (Math.abs(x) < 32 || i % 2) continue;
    for (let j = -1; j <= 1; j++) oval(g, j ? '#699c47' : '#8eb53f', x + j * 3, y - 5, 2.4, j ? 6 : 9, j * 0.65);
    if (i % 4 === 0) {
      for (let k = 0; k < 5; k++) oval(g, '#fff4ba', x + Math.cos(k*1.26)*3, y - 8 + Math.sin(k*1.26)*3, 2, 2);
      oval(g, '#ff9642', x, y - 8, 2, 2);
    }
  }
}

function lodge(g: Brush) {
  oval(g, '#935b345e', 1, -6, 45, 16);
  plate(g, '#6d4636', -37, -71, 75, 66, 13);
  plate(g, '#d48a4b', -34, -72, 64, 63, 12);
  for (let i = 1; i <= 4; i++) {
    plate(g, '#a36340', -36, -8 - i*10, 72, 2, 1);
    oval(g, '#f3ba64', -33, -13 - i*10, 4, 4);
  }
  plate(g, '#8e4734', 20, -92, 13, 33, 2);
  plate(g, '#633e33', 18, -93, 18, 6, 2);
  plate(g, '#f4ad65', 18, -95, 18, 4, 2);
  paint(g, '#61362e', 'M-51 -44Q-56 -58 -10 -97Q-4 -104 6 -98Q50 -67 52 -46Q51 -35 39 -38L6 -60Q3 -65 -4 -62L-39 -39Q-49 -35 -51 -44');
  paint(g, '#ac4730', 'M-53 -47Q-48 -71 -7 -101Q1 -108 10 -99Q40 -77 53 -48L49 -43Q42 -40 33 -48L0 -67 -35 -47Q-48 -38 -53 -47');
  paint(g, '#f07539', 'M-53 -49Q-47 -76 -7 -102Q2 -108 9 -99Q38 -81 51 -51L27 -61 2 -79Q-20 -57 -53 -49');
  paint(g, '#ffb44d', 'M-53 -50Q-45 -79 -8 -102Q-2 -106 5 -103Q-21 -88 -31 -63L-31 -75Q-44 -58 -53 -50');
  paint(g, '#ffc860', 'M-32 -76Q-8 -107 3 -104L15 -94 0 -99Q-20 -85 -32 -76');
  paint(g, '#ff9452', 'M8 -94L31 -71 24 -74 40 -59Q23 -69 8 -94');
  plate(g, '#633c34', -19, -47, 33, 41, 16);
  plate(g, '#392c29', -15, -43, 27, 38, 13);
  plate(g, '#704337', -24, -12, 44, 9, 3);
  plate(g, '#f8bf72', -24, -13, 44, 5, 3);
  oval(g, '#773e30', 23, -29, 9, 10);
  oval(g, '#ffe680', 23, -29, 7, 8);
  plate(g, '#954b35', 22, -38, 2, 17, 1);
  plate(g, '#954b35', 15, -30, 16, 2, 1);
  for (const d of [-1,1]) oval(g, '#ffcd69', d*5, -59, 4, 8, 0.7*d);
}

function wood(g: Brush) {
  oval(g, '#4d493b94', 1, 25, 35, 11);
  for (let i = 0; i < 3; i++) {
    const x = i === 2 ? -25 : -29, y = [16, 24, 12][i]!;
    plate(g, '#81412c', x - 1, y - 6, 59, 13, 6);
    plate(g, '#db8544', x + 2, y - 5, 54, 9, 4);
    plate(g, '#ffc969', x + 3, y - 5, 52, 4, 2);
    oval(g, '#703d2e', x, y, 5, 6.3);
    oval(g, '#ffd37f', x, y - 0.6, 4, 5);
    oval(g, '#ca743d', x, y, 2, 3);
  }
  for (const x of [-16, 14]) {
    plate(g, '#962d24', x - 1, 6, 7, 26, 3);
    plate(g, '#f2472a', x, 5, 5, 25, 2);
    plate(g, '#ff9671', x, 6, 2, 16, 1);
  }
  paint(g, '#ee4127', 'M17 26Q32 28 32 38L25 35 22 40Z');
}

// Cache the layered illustrations once. World motion and cues stay live.
function stamp(draw: (g: Brush) => void) {
  const c = document.createElement('canvas');
  c.width = 384;
  c.height = 480;
  const ctx = c.getContext('2d')!;
  ctx.scale(3, 3);
  ctx.translate(64, 112);
  draw(ctx);
  return (g: Brush) => g.drawImage(c, -64, -112, 128, 160);
}

const banks = Array.from({ length: 5 }, (_, i) => stamp(g => island(g, i, i === 4)));
const den = stamp(lodge);
export const bundle = stamp(wood);

export function stone(g: Brush, id: number, home: boolean, time: number, shortRoof: boolean) {
  const swell = Math.sin(time * 2 + id);
  g.strokeStyle = '#adf2d4ac';
  g.lineWidth = 1.8;
  g.beginPath();
  g.ellipse(1, 14, 60 + swell * 3, 35 + swell, 0, 0.4, 2.73);
  g.stroke();
  banks[home ? 4 : id % 4]!(g);
  if (!home) return;
  // Leave the water or bridge behind the roof visible on stacked riverbanks.
  g.save();
  if (shortRoof) g.scale(0.84, 0.78);
  den(g);
  for (let i = 0; i < 3; i++) {
    const p = (time / 3 + i / 3) % 1;
    g.globalAlpha = 0.6 * (1 - p);
    oval(g, '#fff5d7', 28 + p * 12 + 4 * Math.sin(p * 9), -97 - p * 33, 3 + p * 5, 4 + p * 4);
  }
  g.globalAlpha = 1;
  oval(g, '#fff4a049', 23, -29, 13 + swell, 13 + swell);
  g.restore();
}

export function plank(g: Brush, length: number, open: number, preview = false) {
  const d = length * open;
  for (const offset of [-13, 10]) {
    plate(g, '#114f5288', 0, offset + 6, d, 5, 2);
    plate(g, '#6b4835', 0, offset, d, 5, 2);
    plate(g, '#e1af69', 0, offset, d, 2, 1);
  }
  const n = Math.round(length / 14);
  for (let i = 1; i < n; i++) {
    const x = i * length / n;
    if (x > d) break;
    const t = Math.min(1, (d - x) / 18);
    const width = (length / n - 1) * t, h = 18 + i % 3;
    plate(g, '#925535', x, -h, width, 2 * h + 4, 2.3);
    plate(g, preview ? '#fff5b7' : i % 2 ? '#efae5c' : '#ffc775', x, -h, width, 2 * h, 2);
    plate(g, '#ffe4a0', x + 1, -h + 1, 2, h + 9, 1);
    for (const y of [-13, 13]) oval(g, '#8f5e45', x + width/2, y, 1.5, 1.6);
  }
}
