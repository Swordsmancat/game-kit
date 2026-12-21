import { Left } from '../../v33/core/types';
import { palette as p } from '../../v33/view';
import { quarter, type State } from './core/score';

type Canvas = CanvasRenderingContext2D;
const floor = 260;
const iron = '#080f1d';
const dusk = { beat: '#302234', reply: '#172c45', mirror: '#272444' };
const moon = { beat: '#ad4551', reply: '#518ac5', mirror: '#70529e' };

function line(c: Canvas, color: string, width: number, x: number, y: number, u: number, v: number) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(u, v);
  c.stroke();
}

function backdrop(c: Canvas, s: State, pulse: number) {
  c.fillStyle = dusk[s.mode];
  c.fillRect(0, 61, 800, 205);
  c.fillStyle = moon[s.mode];
  c.beginPath();
  c.arc(400, 204, 62 + 4 * pulse, 0, 2 * Math.PI);
  c.fill();
  if (s.mode === 'mirror') {
    c.strokeStyle = p.violet;
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(400, 130);
    c.lineTo(480, 204);
    c.lineTo(400, 278);
    c.lineTo(320, 204);
    c.closePath();
    c.stroke();
    line(c, p.violet, 3, 428, 148, 369, 249);
    line(c, p.violet, 2, 441, 156, 387, 253);
  } else if (s.mode === 'reply') {
    for (let i = -3; i <= 3; i++) {
      const h = Math.cos(i * 2 + s.frame / quarter * Math.PI * 2) * 9 + 16;
      line(c, p.sky, 6, 400 + i * 13, 205 - h, 400 + i * 13, 205 + h);
    }
  } else {
    for (let i = 0; i < 4; i++) line(c, dusk.beat, 4, 335, 208 + 11 * i, 465, 208 + 11 * i);
  }
  c.fillStyle = iron;
  c.beginPath();
  c.moveTo(0, 139);
  c.lineTo(116, 197);
  c.lineTo(180, 173);
  c.lineTo(394, 255);
  c.lineTo(644, 169);
  c.lineTo(700, 192);
  c.lineTo(800, 136);
  c.lineTo(800, floor);
  c.lineTo(0, floor);
  c.fill();
  for (let i = 0; i < 2; i++) {
    c.save();
    c.translate(i * 800, 0);
    c.scale(i ? -1 : 1, 1);
    c.fillRect(44, 61, 15, 201);
    c.fillRect(0, 95, 167, 9);
    line(c, iron, 7, 54, 142, 111, 98);
    c.fillRect(131, 104, 3, 29);
    c.fillStyle = i ? p.hot : p.mint;
    c.fillRect(123, 132, 19, 25);
    c.fillRect(131, 161, 3, 12);
    c.fillStyle = iron;
    c.restore();
  }
  c.fillStyle = p.line;
  c.fillRect(0, floor, 800, 6);
}

function fighter(c: Canvas, s: State, foe: boolean, wind: number, exposed: boolean) {
  const mirror = s.mode === 'mirror';
  const color = foe ? mirror ? p.violet : p.hot : p.mint;
  const age = s.frame - s.contactAt;
  const reach = Math.max(0, 1 - Math.max(0, age - 3) / 10);
  const block = s.contact === 'guard';
  const cut = s.contact === 'strike' || s.contact === 'finish';
  const thrust = (foe ? block || s.contact === 'hurt' : cut) ? reach : 0;
  const parry = !foe && block ? reach : 0;
  const recoil = (foe ? cut : s.contact === 'hurt') ? reach : 0;
  const lift = foe ? wind * (1 - reach) : 0;
  const stagger = foe && exposed ? 1 - reach : 0;
  const advance = (foe ? block ? 64 : 139 : 123) * thrust + parry * 58 + 25 * lift - 23 * recoil;
  const bob = Math.sin(s.frame * Math.PI / quarter) * 3 + parry * 10;
  c.save();
  c.translate(foe ? 550 - advance : 250 + advance, floor);
  c.scale(foe ? -1 : 1, 1);
  c.fillStyle = '#050915';
  c.beginPath();
  c.ellipse(0, 0, 72, 7, 0, 0, Math.PI * 2);
  c.fill();
  c.lineCap = 'round';
  line(c, p.line, 18, -3, -42, -32 - 18 * thrust, -8);
  line(c, color, 15, 5, -41, 32 + 13 * thrust, -8);
  c.translate(15 * thrust - 17 * recoil - 11 * stagger, bob);
  c.rotate((thrust - recoil - stagger) * .14);
  const cloth = foe ? mirror ? '#7660bb' : '#aa4351' : '#208b89';
  line(c, cloth, 10, -10, -82, -50, -93 + bob);
  line(c, cloth, 9, -50, -93 + bob, -82 - 20 * thrust, -87 - bob);
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(-18, -84);
  c.lineTo(17, -84);
  c.lineTo(13, -57);
  c.lineTo(28, -34);
  c.lineTo(-36, -34);
  c.lineTo(-16, -57);
  c.fill();
  c.fillStyle = cloth;
  c.fillRect(-20, -60, 39, 8);
  c.fillStyle = iron;
  c.fillRect(-16, -116, 33, 32);
  c.strokeStyle = color;
  c.lineWidth = 4;
  c.strokeRect(-16, -116, 33, 32);
  line(c, p.ink, 5, 6, -99, 17, -101);
  if (foe && !mirror) {
    line(c, p.gold, 6, -13, -115, -26, -131);
    line(c, p.gold, 6, 13, -115, 25, -131);
  } else {
    c.fillStyle = color;
    c.beginPath();
    c.moveTo(-35, -108);
    c.lineTo(-6, -131);
    c.lineTo(35, -108);
    c.fill();
  }
  const x = 31 + 24 * thrust + 28 * parry - 5 * lift;
  const y = -68 + 24 * parry - 19 * lift + 8 * stagger;
  line(c, cloth, 17, -9, -75, x, y);
  line(c, color, 10, 6, -74, x, y);
  c.translate(x, y);
  c.rotate(-.56 + .5 * thrust - .79 * parry - lift * 1.1 + .97 * (recoil + stagger));
  if (thrust || parry) {
    c.globalAlpha = .44 * reach;
    c.fillStyle = parry ? p.sky : color;
    c.beginPath();
    c.moveTo(0, 0);
    c.arc(0, 0, 99, parry ? -.4 : -1.12, parry ? .54 : 0);
    c.fill();
    c.globalAlpha = 1;
  }
  line(c, p.gold, 7, 4, -12, 4, 12);
  line(c, parry || lift > .65 ? p.gold : color, 11, 10, 0, 92, 0);
  line(c, p.ink, 4, 12, -2, 100, -2);
  c.restore();
}

export function arena(c: Canvas, s: State, pulse: number, cue: number, lead: number) {
  backdrop(c, s, pulse);
  const wind = cue === Left ? Math.max(0, 1 - lead / quarter) : 0;
  const age = s.frame - s.contactAt;
  const hit = s.contact === 'finish';
  c.save();
  if (age < 7 && (hit || s.contact === 'hurt')) c.translate((7 - age) * Math.cos(3 * age), 0);
  fighter(c, s, true, wind, s.mode === 'beat' && s.guards > 0 && !s.broken && cue !== Left);
  fighter(c, s, false, wind, false);
  if (age < 12) {
    c.translate(s.contact === 'guard' ? 378 : s.contact === 'hurt' ? 253 : 545, 196);
    c.globalAlpha = 1 - age / 12;
    for (let i = 0; i < 12; i++) {
      c.rotate(Math.PI / 6);
      line(c, i % 2 ? p.ink : s.contact === 'hurt' ? p.hot : p.gold, hit ? 7 : 4,
        6 + 3 * age, 0, (hit ? 76 : 33) + 2 * age, 0);
    }
  }
  c.restore();
}
