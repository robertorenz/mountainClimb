/* Mountain Climb — a physics hill-climb driving game. Plain JavaScript, no dependencies.
   World units are metres, y points up, angles are counter-clockwise radians. */
(() => {
'use strict';

/* ============================================================ helpers */
const $ = (s) => document.querySelector(s);
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const fmt = (n) => Math.round(n).toLocaleString('en-US');
const TAU = Math.PI * 2;

function hash(i, seed) {
  let h = (Math.imul(i | 0, 374761393) + Math.imul(seed | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}
function noise1(x, seed) {
  const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
  const a = hash(i, seed) * 2 - 1, b = hash(i + 1, seed) * 2 - 1;
  return a + (b - a) * u;
}
function makeRng(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* canvas drawing helpers (work in any transform) */
function path(c, p) { c.beginPath(); c.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.closePath(); }
function fillPath(c, p, fill, stroke, lw) {
  path(c, p); c.fillStyle = fill; c.fill();
  if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw || 0.05; c.lineJoin = 'round'; c.stroke(); }
}
function circle(c, x, y, r, fill) { c.beginPath(); c.arc(x, y, r, 0, TAU); c.fillStyle = fill; c.fill(); }
function line(c, p, color, lw) {
  c.beginPath(); c.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]);
  c.strokeStyle = color; c.lineWidth = lw; c.lineCap = 'round'; c.lineJoin = 'round'; c.stroke();
}
function box(c, x, y, w, h, r, fill) {
  c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, r); else c.rect(x, y, w, h);
  c.fillStyle = fill; c.fill();
}
function arcStroke(c, x, y, r, a0, a1, color, lw) { c.beginPath(); c.arc(x, y, r, a0, a1); c.strokeStyle = color; c.lineWidth = lw; c.lineCap = 'round'; c.stroke(); }

/* The driver: torso, arm to the controls, helmeted head centred on (hx, hy). */
let drawDrivers = true; // the 2.5D body slices turn this off so the driver is drawn once, not smeared
function driver(c, hx, hy, o = {}) {
  if (!drawDrivers) return;
  line(c, [hx - 0.14, hy - 0.66, hx - 0.04, hy - 0.26], o.suit || '#f26a21', 0.27);
  if (o.hand) line(c, [hx - 0.03, hy - 0.34, o.hand[0], o.hand[1]], o.arm || '#c9541a', 0.09);
  circle(c, hx, hy, 0.2, '#f0c39c');
  c.beginPath(); c.arc(hx, hy + 0.015, 0.215, -0.22, Math.PI + 0.25); c.closePath();
  c.fillStyle = o.helm || '#f4f6f8'; c.fill();
  line(c, [hx - 0.19, hy + 0.06, hx + 0.02, hy + 0.2], o.stripe || '#1f7a8c', 0.05);
  box(c, hx + 0.03, hy - 0.07, 0.19, 0.1, 0.04, '#22313b');
}
function glassWithDriver(c, win, hx, hy, o) {
  c.save(); path(c, win); c.clip();
  c.fillStyle = 'rgba(25,45,60,.55)'; c.fillRect(-5, -5, 10, 10);
  driver(c, hx, hy, o);
  c.fillStyle = 'rgba(190,230,245,.22)'; c.fillRect(-5, -5, 10, 10);
  c.restore();
}

/* ============================================================ data */
const STAGES = [
  {
    id: 'meadow', name: 'Meadow Ridge', price: 0, gravity: 9.8, grip: 1.0, seed: 11,
    oct: [[64, 6], [24, 2], [9, 0.45]], growth: 900, cap: 2.4, feature: null,
    sky: ['#5fb9e6', '#d8f0fb'], sun: '#fff4c2', far: '#93bccc', near: '#6f9f86',
    soil: '#7a4e2d', soilDark: '#5e3a20', top: '#5bab3c', topLight: '#8bd05a', deco: 'meadow',
    note: 'Rolling farm hills with plenty of grip. The place to learn.',
  },
  {
    id: 'canyon', name: 'Red Canyon', price: 5000, gravity: 9.8, grip: 0.9, seed: 23,
    oct: [[80, 8], [28, 3], [10, 0.5]], growth: 800, cap: 2.5, feature: 'terrace',
    sky: ['#ee9a55', '#fde1b8'], sun: '#fff1cf', far: '#d98c5e', near: '#b9643d',
    soil: '#b5562c', soilDark: '#8e3f1f', top: '#e0a35a', topLight: '#f3c785', deco: 'canyon',
    note: 'Sandy mesas and stepped ledges. Watch the drop-offs.',
  },
  {
    id: 'glacier', name: 'Glacier Pass', price: 15000, gravity: 9.8, grip: 0.62, seed: 37,
    oct: [[100, 11], [34, 3], [12, 0.4]], growth: 900, cap: 2.2, feature: null,
    sky: ['#8ec8e6', '#eef8fd'], sun: '#ffffff', far: '#b2cde0', near: '#85a8c1',
    soil: '#5d7a90', soilDark: '#466073', top: '#eef5fa', topLight: '#ffffff', deco: 'glacier',
    note: 'Long icy climbs. Low grip, so feather the gas.',
  },
  {
    id: 'lunar', name: 'Lunar Basin', price: 30000, gravity: 3.2, grip: 0.85, seed: 53,
    oct: [[70, 6], [22, 2.4], [8, 0.4]], growth: 1000, cap: 2.4, feature: 'craters',
    sky: ['#04060c', '#1a2338'], sun: '#e8eef7', far: '#283247', near: '#39445b',
    soil: '#7d828c', soilDark: '#5e636c', top: '#b8bdc6', topLight: '#dde1e6', deco: 'lunar', stars: true,
    note: 'Low gravity and craters. Huge jumps, easy flips.',
  },
];

const UPGRADES = [
  { id: 'engine', name: 'Engine', desc: 'More torque and top speed', icon: 'M4 9h3l2-3h6v3h2l2 2v4l-2 2h-2v2H9l-2-3H4Zm5 1v5h6v-5Z' },
  { id: 'susp', name: 'Suspension', desc: 'Softer landings, more travel', icon: 'M8 2h8v3H8Zm1 4h6l-6 3 6 3-6 3 6 3H9v-1l4-2-4-2 4-2-4-2Zm-1 13h8v3H8Z' },
  { id: 'tires', name: 'Tires', desc: 'Grip on steep and slick ground', icon: 'M12 3a9 9 0 1 1 0 18 9 9 0 0 1 0-18Zm0 4a5 5 0 1 0 0 10 5 5 0 0 0 0-10Zm0 3a2 2 0 1 1 0 4 2 2 0 0 1 0-4Z' },
  { id: 'fuel', name: 'Fuel tank', desc: 'Drive further between cans', icon: 'M7 3h6l2 2h2a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm1 2v3h5V5Z' },
];
const MAX_LEVEL = 10;
const AIR_TILT = 1.12;   // global multiplier on how hard left/right rotate a vehicle in the air
// Ground lean, as a fraction of the torque that lifts one end of the vehicle (1.0 = just balances its weight).
const GROUND_LEAN = 1.2; // left/right on the ground: just enough to lift the nose or the tail
const MOTOR_PITCH = 0.25; // how much engine/brake torque pitches the body on the ground (1 = full wheelie physics)

/* Wheel: x,y = suspension anchor in body space; L = spring rest length; the wheel hangs at (x, y - L). */
const VEHICLES = [
  {
    id: 'ridgeback', name: 'Ridgeback', price: 0, color: '#1f7a8c', upBase: 250,
    blurb: 'Open-top 4x4. Forgiving and steady.',
    mass: 200, inertia: 210, torque: 330, wmax: 52, brake: 520, grip: 1.1, air: 3.2, burn: 1.0,
    k: 11000, c: 820, view: 12,
    wheels: [{ x: -1.0, y: -0.1, r: 0.42, m: 18, L: 0.32, drive: true }, { x: 1.0, y: -0.1, r: 0.42, m: 18, L: 0.32, drive: true }],
    hull: [[-1.75, -0.42], [1.75, -0.42], [1.64, 0.05], [-1.6, 0.3], [-0.9, 1.0], [0.22, 0.84]],
    crash: [[-0.22, 0.98, 0.21]],
    rim: '#e9eef2',
    draw(c) {
      const b = '#1f7a8c', d = '#155563', k = '#2b3238';
      line(c, [-0.95, 0.28, -0.88, 1.0, -0.55, 1.02], k, 0.09);
      circle(c, -1.64, 0.12, 0.28, '#22272d'); circle(c, -1.64, 0.12, 0.13, '#8a949c');
      driver(c, -0.22, 0.98, { hand: [0.24, 0.5] });
      line(c, [0.12, 0.2, 0.28, 0.52], k, 0.06);
      fillPath(c, [-1.6, -0.36, 1.58, -0.36, 1.66, 0.0, 1.52, 0.2, 0.45, 0.24, -0.75, 0.26, -1.6, 0.32], b, d, 0.05);
      arcStroke(c, -1.0, -0.36, 0.56, 0.2, Math.PI - 0.2, d, 0.12);
      arcStroke(c, 1.0, -0.36, 0.56, 0.2, Math.PI - 0.2, d, 0.12);
      line(c, [-1.5, -0.1, 1.55, -0.1], '#f4f6f8', 0.06);
      fillPath(c, [0.45, 0.22, 0.22, 0.86, 0.3, 0.86, 0.53, 0.22], 'rgba(190,230,245,.65)');
      line(c, [0.47, 0.22, 0.24, 0.86], k, 0.06);
      box(c, 1.52, -0.08, 0.13, 0.16, 0.04, '#ffe28a');
      box(c, 1.45, -0.44, 0.32, 0.14, 0.05, k); box(c, -1.78, -0.44, 0.32, 0.14, 0.05, k);
    },
  },
  {
    id: 'hopper', name: 'Dune Hopper', price: 8000, color: '#f28c28', upBase: 500,
    blurb: 'Featherweight buggy with long-travel shocks.',
    mass: 140, inertia: 150, torque: 470, wmax: 64, brake: 420, grip: 0.98, air: 4.0, burn: 0.9,
    k: 6000, c: 480, view: 12,
    wheels: [{ x: -1.2, y: 0.05, r: 0.46, m: 14, L: 0.4, drive: true }, { x: 1.15, y: 0.05, r: 0.42, m: 12, L: 0.4, drive: false }],
    hull: [[-1.45, -0.32], [1.1, -0.32], [1.55, -0.02], [-0.75, 0.98], [0.35, 0.98], [-1.5, 0.3]],
    crash: [[-0.2, 0.68, 0.2]],
    rim: '#2b2f36',
    draw(c) {
      const o = '#f28c28', d = '#2b2f36';
      box(c, -1.45, -0.15, 0.6, 0.45, 0.06, '#59626b');
      line(c, [-1.3, 0.3, -1.52, 0.58], '#8a949c', 0.08);
      driver(c, -0.2, 0.68, { hand: [0.3, 0.38], suit: '#13856f', arm: '#0e6655', helm: '#f28c28', stripe: '#2b2f36' });
      fillPath(c, [-1.45, -0.32, 1.1, -0.32, 1.58, -0.02, 1.2, 0.12, 0.25, 0.12, -0.85, 0.02, -1.45, 0.02], o, '#b8621a', 0.05);
      line(c, [-0.95, 0.0, -0.75, 0.98, 0.35, 0.98, 0.95, 0.1], d, 0.08);
      line(c, [-0.75, 0.98, -0.25, 0.06], d, 0.06);
      line(c, [0.35, 0.98, 0.1, 0.1], d, 0.05);
      circle(c, 0.72, -0.1, 0.15, '#fff'); circle(c, 0.72, -0.1, 0.07, o);
      box(c, 1.4, -0.05, 0.12, 0.09, 0.03, '#ffe28a');
    },
  },
  {
    id: 'trail', name: 'Trail Bike', price: 15000, color: '#d64532', upBase: 800,
    blurb: 'Two wheels, all nerve. Flips on a whim.',
    mass: 95, inertia: 48, torque: 260, wmax: 74, brake: 300, grip: 1.1, air: 5.2, burn: 0.75,
    k: 5000, c: 360, view: 11,
    wheels: [{ x: -0.72, y: 0.0, r: 0.36, m: 10, L: 0.32, drive: true }, { x: 0.78, y: 0.05, r: 0.36, m: 8, L: 0.37, drive: false }],
    hull: [[-0.85, 0.32], [0.85, 0.6], [-0.3, -0.3], [0.25, -0.3], [0.62, 0.78]],
    crash: [[0.12, 1.08, 0.2]],
    rim: '#d64532',
    draw(c) {
      const r = '#d64532', d = '#2b2f36';
      box(c, -0.3, -0.3, 0.55, 0.38, 0.08, '#59626b');
      line(c, [-0.68, 0.05, -0.1, 0.0, 0.5, 0.45, 0.74, 0.52], d, 0.08);
      line(c, [-0.1, -0.2, -0.82, 0.06], '#8a949c', 0.07);
      line(c, [-0.22, 0.42, 0.12, 0.12, 0.06, -0.12], '#1f4e79', 0.15);
      fillPath(c, [-0.88, 0.34, -0.2, 0.32, 0.05, 0.54, 0.5, 0.52, 0.45, 0.3, 0.1, 0.18, -0.88, 0.2], r, '#a8301f', 0.04);
      fillPath(c, [0.55, 0.36, 0.86, 0.56, 0.8, 0.66, 0.5, 0.5], '#f4f6f8');
      line(c, [0.6, 0.5, 0.62, 0.76], d, 0.06);
      driver(c, 0.12, 1.08, { hand: [0.6, 0.74], suit: '#1f4e79', arm: '#173c5e', helm: '#d64532', stripe: '#f4f6f8' });
    },
  },
  {
    id: 'haymover', name: 'Hay Mover', price: 25000, color: '#3f8f3a', upBase: 1100,
    blurb: 'Farm tractor. Slow, heavy, climbs walls.',
    mass: 330, inertia: 430, torque: 1700, wmax: 22, brake: 2200, grip: 1.25, air: 2.2, burn: 1.1,
    k: 22000, c: 1500, view: 12.5,
    wheels: [{ x: -0.75, y: -0.15, r: 0.78, m: 30, L: 0.2, drive: true }, { x: 1.15, y: -0.5, r: 0.42, m: 14, L: 0.2, drive: false }],
    hull: [[-1.3, -0.1], [1.6, -0.3], [1.6, 0.25], [-1.35, 1.6], [-0.05, 1.6], [-1.3, 0.3]],
    crash: [[-0.62, 1.02, 0.2]],
    rim: '#f2c230',
    draw(c) {
      const g = '#3f8f3a', d = '#2b3238';
      fillPath(c, [-1.15, 0.3, -0.2, 0.35, -0.2, 1.45, -1.15, 1.45], 'rgba(190,230,245,.3)');
      line(c, [-1.2, 0.2, -1.15, 1.5], d, 0.08); line(c, [-0.15, 0.35, -0.2, 1.5], d, 0.08);
      box(c, -1.38, 1.45, 1.36, 0.17, 0.05, g);
      driver(c, -0.62, 1.02, { hand: [-0.18, 0.62], suit: '#1f5f9e', arm: '#184c80', helm: '#f2c230', stripe: '#3f8f3a' });
      line(c, [-0.05, 0.35, -0.2, 0.64], d, 0.05);
      fillPath(c, [-1.3, -0.1, -0.15, -0.25, 1.55, -0.3, 1.62, 0.25, 1.42, 0.4, -0.15, 0.42, -1.3, 0.3], g, '#2c6a28', 0.05);
      box(c, 1.47, -0.22, 0.12, 0.46, 0.03, '#22313b');
      line(c, [0.85, 0.4, 0.85, 0.98], d, 0.09);
      arcStroke(c, -0.75, -0.32, 0.92, 0.25, Math.PI - 0.15, '#2c6a28', 0.16);
      box(c, 1.56, -0.45, 0.2, 0.3, 0.04, d);
    },
  },
  {
    id: 'rally', name: 'Rally Hatch', price: 40000, color: '#1d5fa8', upBase: 1700,
    blurb: 'All-wheel-drive rally car. Fast and planted.',
    mass: 240, inertia: 260, torque: 340, wmax: 80, brake: 620, grip: 1.12, air: 3.4, burn: 1.05,
    k: 16000, c: 1100, view: 12.5,
    wheels: [{ x: -1.05, y: -0.07, r: 0.36, m: 14, L: 0.25, drive: true }, { x: 1.05, y: -0.07, r: 0.36, m: 14, L: 0.25, drive: true }],
    hull: [[-1.58, -0.3], [1.6, -0.3], [1.66, 0.02], [0.1, 0.8], [-1.12, 0.82], [-1.52, 0.48]],
    crash: [[0.1, 0.8, 0.06], [-1.12, 0.82, 0.06], [-0.5, 0.82, 0.06]],
    rim: '#f26a21',
    draw(c) {
      const body = [-1.58, -0.3, 1.6, -0.3, 1.66, 0.02, 1.5, 0.2, 0.6, 0.3, 0.1, 0.8, -1.12, 0.82, -1.52, 0.48];
      fillPath(c, body, '#eef2f5', '#b9c3cc', 0.05);
      c.save(); path(c, body); c.clip();
      line(c, [-1.7, -0.06, 1.8, -0.06], '#f26a21', 0.14);
      line(c, [-1.7, 0.1, 1.8, 0.1], '#1d5fa8', 0.06);
      c.restore();
      glassWithDriver(c, [0.52, 0.34, 0.1, 0.72, -0.5, 0.72, -0.5, 0.34], -0.02, 0.5, { hand: [0.38, 0.38], suit: '#1d5fa8', arm: '#164a85', helm: '#f26a21' });
      fillPath(c, [-0.6, 0.34, -0.6, 0.72, -1.05, 0.74, -1.38, 0.46], 'rgba(25,45,60,.6)');
      circle(c, -0.05, 0.04, 0.16, '#fff');
      box(c, 1.5, 0.0, 0.12, 0.12, 0.03, '#ffe28a'); box(c, -1.62, 0.1, 0.08, 0.16, 0.02, '#d93b2b');
      line(c, [-1.15, 0.86, -1.48, 0.92], '#22313b', 0.07);
      arcStroke(c, -1.05, -0.32, 0.46, 0.15, Math.PI - 0.15, '#22313b', 0.08);
      arcStroke(c, 1.05, -0.32, 0.46, 0.15, Math.PI - 0.15, '#22313b', 0.08);
    },
  },
  {
    id: 'basher', name: 'Boulder Basher', price: 70000, color: '#f2c230', upBase: 2600,
    blurb: 'Monster truck on giant tires. Rolls over anything.',
    mass: 450, inertia: 700, torque: 1800, wmax: 31, brake: 2400, grip: 1.12, air: 2.6, burn: 1.25,
    k: 12000, c: 1000, view: 14,
    wheels: [{ x: -1.3, y: -0.05, r: 0.85, m: 50, L: 0.5, drive: true }, { x: 1.3, y: -0.05, r: 0.85, m: 50, L: 0.5, drive: true }],
    hull: [[-1.85, -0.25], [1.85, -0.25], [1.95, 0.3], [0.62, 1.05], [-0.45, 1.07], [-1.85, 0.42], [-1.5, -0.55], [1.5, -0.55]],
    crash: [[-0.45, 1.08, 0.06], [0.62, 1.06, 0.06], [0.08, 1.08, 0.06]],
    rim: '#d93b2b',
    draw(c) {
      const y = '#f2c230', d = '#2b2f36';
      box(c, -1.5, -0.58, 3.0, 0.3, 0.06, d);
      const body = [-1.85, -0.25, 1.85, -0.25, 1.95, 0.3, 1.05, 0.42, 0.62, 1.05, -0.45, 1.07, -0.55, 0.42, -1.85, 0.42];
      fillPath(c, body, y, '#b8901c', 0.05);
      c.save(); path(c, body); c.clip();
      fillPath(c, [-1.9, -0.25, -0.1, -0.25, 0.5, -0.05, -0.05, 0.02, 0.7, 0.16, -0.2, 0.14, 0.25, 0.3, -1.9, 0.3], '#d93b2b');
      c.restore();
      glassWithDriver(c, [0.52, 0.48, 0.25, 0.95, -0.35, 0.95, -0.35, 0.48], 0.02, 0.7, { hand: [0.4, 0.5], suit: '#2b2f36', arm: '#1d2025', helm: '#d93b2b', stripe: '#f2c230' });
      for (let i = 0; i < 4; i++) box(c, -0.4 + i * 0.25, 1.07, 0.14, 0.1, 0.03, '#ffe28a');
      box(c, 1.85, -0.3, 0.22, 0.2, 0.05, d); box(c, -2.05, -0.3, 0.22, 0.2, 0.05, d);
    },
  },
];
const vehicleById = (id) => VEHICLES.find((v) => v.id === id) || VEHICLES[0];
const stageById = (id) => STAGES.find((s) => s.id === id) || STAGES[0];
const upgradeCost = (v, lvl) => Math.round(v.upBase * Math.pow(1.55, lvl) / 50) * 50;

/* ============================================================ save */
/* Test mode (?test or #test): everything unlocked, endless coins, kept in a separate sandbox save. */
const TEST = /[?&]test\b/i.test(location.search) || /^#test$/i.test(location.hash);
const SAVE_KEY = TEST ? 'mountainclimb.test.v1' : 'mountainclimb.save.v1';
const save = (() => {
  const base = { coins: 300, stage: 'meadow', vehicle: 'ridgeback', stages: ['meadow'], vehicles: ['ridgeback'], up: {}, best: {}, sound: true, runs: 0 };
  let s;
  try { s = Object.assign(base, JSON.parse(localStorage.getItem(SAVE_KEY) || '{}')); } catch { s = base; }
  if (TEST) {
    s.stages = STAGES.map((x) => x.id); s.vehicles = VEHICLES.map((x) => x.id);
    s.coins = Math.max(s.coins, 9999999); s.runs = Math.max(s.runs, 3);
  }
  return s;
})();
window.addEventListener('hashchange', () => { if (/^#test$/i.test(location.hash) !== TEST) location.reload(); });
function persist() { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch { /* storage unavailable */ } }
function levels(vid) { return (save.up[vid] = save.up[vid] || { engine: 0, susp: 0, tires: 0, fuel: 0 }); }
/* Difficulty per run. amp: hill height, growth: how fast hills get steeper with distance (higher = faster),
   fuelGap: spacing between fuel cans, burn: fuel use, coins: coin value multiplier. */
const DIFFS = [
  { id: 'easy', name: 'Easy', amp: 0.7, growth: 0.7, rough: 0.8, ridges: 0, fuelGap: 0.8, burn: 0.85, coins: 0.75 },
  { id: 'normal', name: 'Normal', amp: 1, growth: 1, rough: 1, ridges: 0, fuelGap: 1, burn: 1, coins: 1 },
  { id: 'hard', name: 'Hard', amp: 1.35, growth: 1.9, rough: 1.5, ridges: 0.7, fuelGap: 1.4, burn: 1.25, coins: 2 },
  { id: 'harder', name: 'Harder', amp: 1.55, growth: 2.4, rough: 1.8, ridges: 1.0, fuelGap: 1.6, burn: 1.4, coins: 3 },
];
const diffById = (id) => DIFFS.find((d) => d.id === id) || DIFFS[1];
// Normal keeps the original key format so bests saved before difficulties existed still count.
const bestKey = (sid, vid, did = 'normal') => sid + '|' + vid + (did === 'normal' ? '' : '|' + did);

/* ============================================================ terrain */
class Terrain {
  constructor(st, diff = DIFFS[1]) {
    this.diff = diff;
    this.st = st; this.X0 = -40; this.DX = 0.5; this.ys = [];
    this.base = this.raw(0);
    this.n = [0, 1];
    this.ensure(120);
  }
  /* layered noise; `rough` scales the short-wavelength (bumpy) layers. `ridges` adds sharp crests and kicker
     bumps on top (Hard), faded in over the first 150 m so the start stays drivable. */
  raw(x) {
    const df = this.diff;
    let h = 0;
    for (const [wl, amp] of this.st.oct) h += amp * (wl < 30 ? df.rough : 1) * noise1(x / wl, this.st.seed + wl);
    if (df.ridges) {
      const fade = smooth(40, 190, x);
      const r = 1 - Math.abs(noise1(x / 26, this.st.seed + 501));
      h += df.ridges * fade * 2.2 * r * r;
      const k = (x / 34) - Math.floor(x / 34), on = hash(Math.floor(x / 34), this.st.seed + 503) > 0.45;
      if (on) h += df.ridges * fade * 1.3 * smooth(0.55, 0.9, k) * (1 - smooth(0.9, 0.97, k));
    }
    return h;
  }
  gen(x) {
    if (x < -6) return (-6 - x) * 2.5;
    const d = Math.max(0, x - 10);
    const ramp = smooth(0, 60, d);
    const grow = Math.min(this.st.cap * this.diff.amp, 1 + (d * this.diff.growth) / this.st.growth);
    let h = (this.raw(x) - this.base) * ramp * grow * this.diff.amp;
    if (this.st.feature === 'terrace') {
      const step = 4.5, q = h / step, fl = Math.floor(q);
      h = lerp(h, (fl + smooth(0.2, 0.8, q - fl)) * step, 0.4 * ramp);
    } else if (this.st.feature === 'craters' && x > 40) {
      const cell = Math.floor(x / 45);
      if (hash(cell, 901) > 0.35) {
        const cx = cell * 45 + 10 + hash(cell, 902) * 25, R = 4 + hash(cell, 903) * 6, u = Math.abs(x - cx) / R;
        if (u < 1.8) h += R * 0.3 * this.diff.amp * smooth(40, 120, x) * (-(u < 1 ? 1 - u * u : 0) + 0.4 * Math.exp(-(((u - 1) / 0.35) ** 2)));
      }
    }
    return h;
  }
  ensure(x) { while (this.X0 + (this.ys.length - 2) * this.DX < x) this.ys.push(this.gen(this.X0 + this.ys.length * this.DX)); }
  heightAt(x) {
    let f = (x - this.X0) / this.DX; if (f < 0) f = 0;
    const i = Math.floor(f), t = f - i, ys = this.ys;
    if (i + 1 >= ys.length) this.ensure(x + 10);
    return ys[i] + (ys[i + 1] - ys[i]) * t;
  }
  normalAt(x) {
    const i = Math.max(0, Math.floor((x - this.X0) / this.DX));
    if (i + 1 >= this.ys.length) this.ensure(x + 10);
    const dy = this.ys[i + 1] - this.ys[i], len = Math.hypot(this.DX, dy);
    this.n[0] = -dy / len; this.n[1] = this.DX / len; return this.n;
  }
  /* circle vs polyline: returns penetration (or -1) and fills this.n with the push-out normal */
  wheelHit(x, y, r) {
    const X0 = this.X0, DX = this.DX, ys = this.ys;
    const i0 = Math.max(0, Math.floor((x - r - X0) / DX) - 1), i1 = Math.ceil((x + r - X0) / DX) + 1;
    if (i1 + 1 >= ys.length) this.ensure(x + r + 10);
    let best = Infinity, bx = 0, by = 1;
    for (let i = i0; i < i1; i++) {
      const ax = X0 + i * DX, ay = ys[i], ey = ys[i + 1] - ay;
      const t = clamp(((x - ax) * DX + (y - ay) * ey) / (DX * DX + ey * ey), 0, 1);
      const dx = x - (ax + DX * t), dy = y - (ay + ey * t), d2 = dx * dx + dy * dy;
      if (d2 < best) { best = d2; bx = dx; by = dy; }
    }
    const h = this.heightAt(x);
    if (y < h) { const n = this.normalAt(x); return r + (h - y) * n[1]; }
    const d = Math.sqrt(best);
    if (d >= r || d < 1e-6) return -1;
    this.n[0] = bx / d; this.n[1] = by / d;
    return r - d;
  }
}

/* ============================================================ vehicle physics */
class Car {
  constructor(def, lv, st, T) {
    this.def = def;
    this.m = def.mass; this.I = def.inertia;
    this.torque = def.torque * (1 + 0.1 * lv.engine);
    this.wmax = def.wmax * (1 + 0.035 * lv.engine);
    this.brakeT = def.brake * (1 + 0.08 * lv.engine);
    this.k = def.k * (1 + 0.05 * lv.susp);
    this.c = def.c * (1 + 0.08 * lv.susp);
    this.trMul = 0.8 + 0.02 * lv.susp;
    this.grip = def.grip * (1 + 0.045 * lv.tires) * st.grip;
    this.fuelMax = 100 * (1 + 0.15 * lv.fuel); this.fuel = this.fuelMax;
    this.air = def.air * AIR_TILT;
    // angular acceleration that just balances the vehicle's weight about one axle (the torque needed to lift the other end)
    const xs = def.wheels.map((w) => w.x), total = def.mass + def.wheels.reduce((a, w) => a + w.m, 0);
    this.liftAcc = (total * st.gravity * (Math.max(...xs) - Math.min(...xs)) * 0.5) / def.inertia;
    const x = 4;
    let lift = 0; for (const w of def.wheels) lift = Math.max(lift, w.r + w.L - w.y);
    this.x = x; this.y = T.heightAt(x) + lift + 0.03; this.a = 0; this.vx = 0; this.vy = 0; this.w = 0;
    this.wheels = def.wheels.map((w) => {
      const kt = w.m * 6000;
      return { ax: w.x, ay: w.y, r: w.r, m: w.m, I: 0.5 * w.m * w.r * w.r, L: w.L, drive: w.drive,
        x: x + w.x, y: this.y + w.y - w.L, vx: 0, vy: 0, phi: 0, om: 0, contact: false, kt, ct: 1.2 * Math.sqrt(kt * w.m) };
    });
    this.hullHit = false; this.rpm = 0;
  }
  get speed() { return Math.hypot(this.vx, this.vy); }
  get grounded() { return this.hullHit || this.wheels.some((w) => w.contact); }

  step(dt, gas, brake, tiltBack, tiltFwd, st, T) {
    const g = st.gravity;
    let c = Math.cos(this.a), s = Math.sin(this.a);
    const sx = s, sy = -c, tx = c, ty = s; // suspension axis (body down) and body forward
    const airborne = !this.grounded;
    this.vy -= g * dt;
    let om = 0, nd = 0;

    for (const W of this.wheels) {
      // --- suspension spring-damper between anchor and wheel hub
      const rx = c * W.ax - s * W.ay, ry = s * W.ax + c * W.ay;
      const ax = this.x + rx, ay = this.y + ry;
      const avx = this.vx - this.w * ry, avy = this.vy + this.w * rx;
      const dx = W.x - ax, dy = W.y - ay, dvx = W.vx - avx, dvy = W.vy - avy;
      const ds = dx * sx + dy * sy, dn = dx * tx + dy * ty;
      const vs = dvx * sx + dvy * sy, vt = dvx * tx + dvy * ty;
      let fs = -this.k * (ds - W.L) - this.c * vs;
      const lo = W.L * (1 - this.trMul), hi = W.L + 0.12;
      if (ds < lo) fs += 30 * this.k * (lo - ds) - (vs < 0 ? 3 * this.c * vs : 0);
      else if (ds > hi) fs -= 30 * this.k * (ds - hi);
      const ft = -W.kt * dn - W.ct * vt;
      const fx = sx * fs + tx * ft, fy = sy * fs + ty * ft;
      W.vx += (fx / W.m) * dt; W.vy += (fy / W.m - g) * dt;
      this.vx -= (fx / this.m) * dt; this.vy -= (fy / this.m) * dt;
      this.w -= ((rx * fy - ry * fx) / this.I) * dt;

      // --- motor and brakes; the reaction torque pitches the body (wheelies!)
      let T0 = 0;
      if (gas && W.drive) T0 = -this.torque * clamp(1 + W.om / this.wmax, 0, 1);
      else if (brake) {
        if (W.om < -0.5) T0 = Math.min(this.brakeT, (-W.om * W.I) / dt);
        else if (W.drive) T0 = this.torque * 0.6 * clamp(1 - W.om / (this.wmax * 0.3), 0, 1);
      }
      W.om += (T0 / W.I) * dt;
      // motor/brake reaction pitches the body only on the ground, and only partly, so the player's lean input wins
      if (!airborne) this.w -= ((T0 * MOTOR_PITCH) / this.I) * dt;
      W.om *= 1 - 0.3 * dt;
      if (W.drive) { om += W.om; nd++; }
    }
    this.rpm = nd ? clamp(-om / nd / this.wmax, -1, 1) : 0;

    // --- tilt control (its own keys, separate from gas/brake): tiltFwd = clockwise, tiltBack = counter-clockwise.
    // In the air: this.air. On the ground the lean is sized against the vehicle's own weight (GROUND_LEAN > 1
    // lifts one end) and its rotation rate is capped so a held press stays controllable.
    const wCap = airborne ? 6 : 1;
    const tilt = airborne ? this.air : this.liftAcc * GROUND_LEAN;
    if (tiltFwd && !tiltBack && this.w > -wCap) this.w -= tilt * dt;
    if (tiltBack && !tiltFwd && this.w < wCap) this.w += tilt * dt;
    this.w *= 1 - 0.05 * dt;
    this.vx *= 1 - 0.004 * dt;

    // --- integrate
    this.x += this.vx * dt; this.y += this.vy * dt; this.a += this.w * dt;
    for (const W of this.wheels) { W.x += W.vx * dt; W.y += W.vy * dt; W.phi += W.om * dt; }

    // --- wheel / ground contact with friction
    const n = T.n;
    for (const W of this.wheels) {
      W.contact = false;
      const pen = T.wheelHit(W.x, W.y, W.r);
      if (pen <= 0) continue;
      const nx = n[0], ny = n[1];
      W.contact = true;
      W.x += nx * pen; W.y += ny * pen;
      const vn = W.vx * nx + W.vy * ny;
      let jn = 0;
      if (vn < 0) { jn = -vn * W.m; W.vx -= vn * nx; W.vy -= vn * ny; }
      const ttx = ny, tty = -nx, rx = -nx * W.r, ry = -ny * W.r;
      const vt = (W.vx - W.om * ry) * ttx + (W.vy + W.om * rx) * tty;
      const kt = 1 / W.m + (W.r * W.r) / W.I;
      const lim = this.grip * jn;
      const jt = clamp(-vt / kt, -lim, lim);
      W.vx += (jt * ttx) / W.m; W.vy += (jt * tty) / W.m;
      W.om += (jt * W.r) / W.I;
    }

    // --- body / ground contact
    c = Math.cos(this.a); s = Math.sin(this.a);
    this.hullHit = false;
    for (const [hx, hy] of this.def.hull) {
      const rx = c * hx - s * hy, ry = s * hx + c * hy, px = this.x + rx, py = this.y + ry;
      const h = T.heightAt(px);
      if (py >= h) continue;
      const nn = T.normalAt(px), nx = nn[0], ny = nn[1];
      const pen = (h - py) * ny;
      this.hullHit = true;
      const vpx = this.vx - this.w * ry, vpy = this.vy + this.w * rx;
      const vn = vpx * nx + vpy * ny;
      if (vn < 0) {
        const rn = rx * ny - ry * nx, j = (-1.15 * vn) / (1 / this.m + (rn * rn) / this.I);
        this.vx += (j * nx) / this.m; this.vy += (j * ny) / this.m; this.w += (rn * j) / this.I;
        const ttx = ny, tty = -nx, rt = rx * tty - ry * ttx;
        const vt = vpx * ttx + vpy * tty;
        const jt = clamp(-vt / (1 / this.m + (rt * rt) / this.I), -0.6 * j, 0.6 * j);
        this.vx += (jt * ttx) / this.m; this.vy += (jt * tty) / this.m; this.w += (rt * jt) / this.I;
      }
      this.x += nx * pen * 0.5; this.y += ny * pen * 0.5;
    }
  }
  crashHit(T) {
    const c = Math.cos(this.a), s = Math.sin(this.a);
    for (const [hx, hy, r] of this.def.crash) {
      const px = this.x + c * hx - s * hy, py = this.y + s * hx + c * hy;
      if (py - r < T.heightAt(px)) return true;
    }
    return false;
  }
}

/* ============================================================ world (one run) */
class World {
  constructor(st, def, diff = DIFFS[1]) {
    this.st = st; this.def = def; this.diff = diff;
    this.T = new Terrain(st, diff);
    this.car = new Car(def, levels(def.id), st, this.T);
    this.items = []; this.deco = []; this.chunk = 0; this.nextFuel = 150; this.fuelN = 0;
    this.startX = this.car.x; this.dist = 0; this.coins = 0; this.bonus = 0;
    this.popups = []; this.dead = false; this.over = false; this.reason = null; this.deadT = 0;
    this.airT = 0; this.airRot = 0; this.emptyT = 0; this.flipT = 0; this.lowWarned = false;
    this.best = save.best[bestKey(st.id, def.id, diff.id)] || 0;
    this.generate(this.car.x + 150);
  }
  generate(upto) {
    this.T.ensure(upto + 60);
    while (this.chunk * 50 < upto) this.makeChunk(this.chunk++);
  }
  makeChunk(k) {
    const x0 = k * 50, x1 = x0 + 50, rnd = makeRng(this.st.seed * 7919 + k * 104729), T = this.T;
    const fuels = [];
    while (this.nextFuel < x1) {
      if (this.nextFuel >= x0) { const x = this.nextFuel; fuels.push(x); this.items.push({ type: 'fuel', x, y: T.heightAt(x) + 0.8, got: false }); }
      this.nextFuel += (200 + 28 * this.fuelN++) * this.diff.fuelGap;
    }
    if (k >= 1 && rnd() < 0.78) {
      const cx = x0 + 4 + rnd() * 32, cols = 4 + Math.floor(rnd() * 5), rows = 1 + Math.floor(rnd() * 3);
      if (!fuels.some((f) => f > cx - 6 && f < cx + cols + 6)) {
        const r = rnd(), v = cx < 400 ? 5 : cx < 1200 ? (r < 0.6 ? 25 : 5) : cx < 2500 ? (r < 0.6 ? 100 : 25) : (r < 0.5 ? 500 : 100);
        for (let i = 0; i < cols; i++) {
          const x = cx + i * 0.85, h = T.heightAt(x);
          for (let j = 0; j < rows; j++) this.items.push({ type: 'coin', x, y: h + 0.9 + j * 0.8, v, got: false });
        }
      }
    }
    if (k >= 0) {
      const n = 3 + Math.floor(rnd() * 4);
      for (let i = 0; i < n; i++) {
        const x = x0 + rnd() * 50;
        if (x > -4) this.deco.push({ x, kind: rnd(), s: 0.7 + rnd() * 0.7 });
      }
    }
  }
  popup(text, amt, color) { this.popups.push({ text, amt, x: this.car.x, y: this.car.y + 2.4, t: 0, color: color || '#13212b' }); }
  die(reason) {
    if (this.dead) return;
    this.dead = true; this.reason = reason; this.deadT = 0;
    if (reason === 'crash') Sound.crash();
  }
  step(dt, inp, live) {
    const car = this.car, alive = live && !this.dead;
    const g = alive && inp.gas && car.fuel > 0, b = alive && inp.brake;
    car.step(dt, g, b, alive && inp.tiltBack, alive && inp.tiltFwd, this.st, this.T);
    if (!live) return;
    if (this.dead) { this.deadT += dt; return; }
    car.fuel = Math.max(0, car.fuel - dt * (0.95 + (g ? 2.3 : 0)) * this.def.burn * this.diff.burn);
    if (car.crashHit(this.T)) { this.die('crash'); return; }
    const grounded = car.grounded;
    if (!grounded) { this.airT += dt; this.airRot += car.w * dt; }
    else if (this.airT > 0) this.land();
    const sp = car.speed;
    if (car.fuel <= 0) {
      this.emptyT += dt;
      if ((sp < 0.6 && this.emptyT > 2.5) || this.emptyT > 14) this.die('fuel');
    }
    if (Math.cos(car.a) < -0.2 && grounded && sp < 1.5) { this.flipT += dt; if (this.flipT > 2) this.die('flip'); }
    else this.flipT = 0;
  }
  land() {
    const rot = this.airRot, t = this.airT;
    this.airT = 0; this.airRot = 0;
    const flips = Math.floor((Math.abs(rot) + 0.5) / TAU);
    if (flips > 0) {
      const amt = 300 * flips * flips;
      this.bonus += amt;
      this.popup((rot > 0 ? 'Backflip' : 'Front flip') + (flips > 1 ? ' x' + flips : ''), amt, '#13856f');
      Sound.flip();
    }
    if (t > 1.4) {
      const amt = Math.round(t * 10) * 5;
      this.bonus += amt;
      this.popup('Air time ' + t.toFixed(1) + ' s', amt, '#1f7a8c');
    }
  }
  update(dt) {
    const car = this.car;
    this.dist = Math.max(this.dist, car.x - this.startX);
    this.generate(car.x + 120);
    for (const it of this.items) {
      if (it.got || Math.abs(it.x - car.x) > 3.5) continue;
      let near = (it.x - car.x) ** 2 + (it.y - car.y) ** 2 < 2.2;
      for (const W of car.wheels) if ((it.x - W.x) ** 2 + (it.y - W.y) ** 2 < (W.r + 0.35) ** 2) near = true;
      if (!near || this.dead) continue;
      it.got = true;
      if (it.type === 'coin') { this.coins += Math.round(it.v * this.diff.coins); Sound.coin(); bumpCoins(); }
      else { car.fuel = car.fuelMax; this.lowWarned = false; Sound.fuel(); this.popup('Fuel', 0, '#d93b2b'); }
    }
    if (this.items.length > 400) this.items = this.items.filter((it) => it.x > car.x - 40);
    if (this.deco.length > 300) this.deco = this.deco.filter((d) => d.x > car.x - 60);
    for (const p of this.popups) p.t += dt;
    this.popups = this.popups.filter((p) => p.t < 1.8);
  }
}

/* ============================================================ audio */
const Sound = {
  ctx: null, master: null,
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); return; }
    try {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      const ctx = (this.ctx = new AC());
      this.master = ctx.createGain(); this.master.gain.value = save.sound ? 0.8 : 0; this.master.connect(ctx.destination);
      this.filter = ctx.createBiquadFilter(); this.filter.type = 'lowpass'; this.filter.frequency.value = 500;
      this.eg = ctx.createGain(); this.eg.gain.value = 0;
      this.o1 = ctx.createOscillator(); this.o1.type = 'sawtooth'; this.o1.frequency.value = 40;
      this.o2 = ctx.createOscillator(); this.o2.type = 'square'; this.o2.frequency.value = 20;
      const g2 = ctx.createGain(); g2.gain.value = 0.5;
      this.o1.connect(this.filter); this.o2.connect(g2); g2.connect(this.filter);
      this.filter.connect(this.eg); this.eg.connect(this.master);
      this.o1.start(); this.o2.start();
    } catch { this.ctx = null; }
  },
  setOn(on) { if (this.master) this.master.gain.value = on ? 0.8 : 0; },
  engine(rpm, thr, active) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, r = Math.abs(rpm), f = 34 + r * 95 + thr * 10;
    this.o1.frequency.setTargetAtTime(f, t, 0.05);
    this.o2.frequency.setTargetAtTime(f * 0.5, t, 0.05);
    this.filter.frequency.setTargetAtTime(260 + r * 1200 + thr * 400, t, 0.06);
    this.eg.gain.setTargetAtTime(active ? 0.05 + 0.07 * thr : 0, t, 0.08);
  },
  tone(freq, dur, type, vol, delay = 0, slide = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + delay, o = this.ctx.createOscillator(), g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t);
    if (slide) o.frequency.exponentialRampToValueAtTime(freq * slide, t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.02);
  },
  coin() { this.tone(988, 0.07, 'square', 0.05); this.tone(1319, 0.12, 'square', 0.05, 0.06); },
  fuel() { [523, 659, 784].forEach((f, i) => this.tone(f, 0.12, 'triangle', 0.12, i * 0.07)); },
  flip() { this.tone(440, 0.3, 'triangle', 0.12, 0, 2); },
  click() { this.tone(660, 0.05, 'triangle', 0.06); },
  crash() {
    if (!this.ctx) return;
    const ctx = this.ctx, len = ctx.sampleRate * 0.5, buf = ctx.createBuffer(1, len, ctx.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2;
    const src = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    f.type = 'lowpass'; f.frequency.value = 700; g.gain.value = 0.5;
    src.buffer = buf; src.connect(f); f.connect(g); g.connect(this.master); src.start();
  },
};

/* ============================================================ rendering */
const cv = $('#game'), ctx = cv.getContext('2d');
let W = 0, H = 0, DPR = 1;
const cam = { x: 0, y: 0, s: 40 };
function resize() {
  DPR = Math.min(window.devicePixelRatio || 1, 2);
  W = window.innerWidth; H = window.innerHeight;
  cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
}
window.addEventListener('resize', resize); resize();

function drawWheel(c, x, y, r, phi, rim) {
  circle(c, x, y, r, '#1d2126');
  c.save(); c.translate(x, y); c.rotate(phi);
  c.fillStyle = '#2f353c';
  for (let i = 0; i < 12; i++) { c.rotate(TAU / 12); c.fillRect(r * 0.86, -r * 0.09, r * 0.16, r * 0.18); }
  circle(c, 0, 0, r * 0.58, rim);
  circle(c, 0, 0, r * 0.44, 'rgba(0,0,0,.18)');
  c.strokeStyle = rim; c.lineWidth = r * 0.12;
  for (let i = 0; i < 5; i++) { const a = (i * TAU) / 5; c.beginPath(); c.moveTo(0, 0); c.lineTo(Math.cos(a) * r * 0.5, Math.sin(a) * r * 0.5); c.stroke(); }
  circle(c, 0, 0, r * 0.17, '#d9dde2');
  c.restore();
}
function drawCar(c, car) {
  const ca = Math.cos(car.a), sa = Math.sin(car.a);
  for (const Wh of car.wheels) {
    const ax = car.x + ca * Wh.ax - sa * Wh.ay, ay = car.y + sa * Wh.ax + ca * Wh.ay;
    line(c, [ax, ay, Wh.x, Wh.y], '#3a424a', Math.max(0.09, Wh.r * 0.22));
    line(c, [ax, ay, lerp(ax, Wh.x, 0.55), lerp(ay, Wh.y, 0.55)], '#8a949c', Math.max(0.06, Wh.r * 0.14));
  }
  c.save(); c.translate(car.x, car.y); c.rotate(car.a); car.def.draw(c); c.restore();
  for (const Wh of car.wheels) drawWheel(c, Wh.x, Wh.y, Wh.r, Wh.phi, car.def.rim);
}

/* ---- shared ground pieces (world space, y up) */
function surfPath(T, i0, i1, ox = 0, oy = 0) {
  ctx.beginPath();
  for (let i = i0; i <= i1; i++) { const x = T.X0 + i * T.DX + ox, y = T.ys[i] + oy; if (i === i0) ctx.moveTo(x, y); else ctx.lineTo(x, y); }
}
/* the cut-away soil face under the surface line: fill, two strata bands and pebbles */
function groundFace(T, st, i0, i1, x0, x1, yb) {
  ctx.beginPath(); ctx.moveTo(T.X0 + i0 * T.DX, yb);
  for (let i = i0; i <= i1; i++) ctx.lineTo(T.X0 + i * T.DX, T.ys[i]);
  ctx.lineTo(T.X0 + i1 * T.DX, yb); ctx.closePath(); ctx.fillStyle = st.soil; ctx.fill();
  ctx.save(); ctx.translate(0, -1.3); surfPath(T, i0, i1); ctx.strokeStyle = st.soilDark; ctx.lineWidth = 1.1; ctx.stroke();
  ctx.translate(0, -2.4); surfPath(T, i0, i1); ctx.globalAlpha = 0.5; ctx.lineWidth = 0.7; ctx.stroke(); ctx.restore();
  ctx.fillStyle = 'rgba(0,0,0,.13)';
  for (let xi = Math.floor(x0); xi < x1; xi++) {
    for (let k = 0; k < 2; k++) {
      const px = xi + hash(xi * 3 + k, st.seed), dep = 0.8 + hash(xi * 5 + k, st.seed + 9) * 4.5, r = 0.06 + hash(xi * 7 + k, 3) * 0.1;
      ctx.beginPath(); ctx.arc(px, T.heightAt(px) - dep, r, 0, TAU); ctx.fill();
    }
  }
}
/* distance posts every 100 m and the best-distance flag, shifted by (ox, oy) for depth */
function drawMarkers(w, T, x0, x1, labels, ox, oy) {
  for (let m = Math.ceil((x0 - w.startX) / 100) * 100; m + w.startX < x1; m += 100) {
    if (m <= 0) continue;
    const x = w.startX + m, h = T.heightAt(x), px = x + ox, py = h + oy;
    box(ctx, px - 0.06, py - 0.2, 0.12, 1.9, 0.03, '#6b4a2b');
    box(ctx, px - 0.75, py + 1.35, 1.5, 0.6, 0.1, '#f4f6f8');
    labels.push([px, py + 1.65, m + ' m', '#13212b']);
  }
  if (w.best > 5) {
    const x = w.startX + w.best, h = T.heightAt(x), px = x + ox, py = h + oy;
    if (x > x0 && x < x1) {
      line(ctx, [px, py - 0.2, px, py + 2.6], '#2b3238', 0.07);
      fillPath(ctx, [px, py + 2.6, px + 1.0, py + 2.3, px, py + 2.0], '#13856f');
      labels.push([px, py + 3.0, 'Best', '#13856f']);
    }
  }
}

/* ============================================================ 2.5D view
   Same 2D physics; the world gets depth z (metres into the screen) drawn with an oblique projection:
   a point at depth z is shifted by (z * KX, z * KY). The track is D deep and the vehicle drives in LANE. */
const D25 = { D: 3.2, KX: 0.42, KY: 0.3, LANE: 1.6, HALF: 0.72 };
const is25d = () => save.view === '25d';
const shadeCache = new Map();
function shade(hex, f) {
  const q = Math.round(f * 50) / 50, key = hex + q;
  let v = shadeCache.get(key);
  if (!v) {
    const n = parseInt(hex.slice(1), 16), c = (s) => Math.min(255, Math.round(((n >> s) & 255) * q));
    v = `rgb(${c(16)},${c(8)},${c(0)})`; shadeCache.set(key, v);
  }
  return v;
}
function drawWorld25(w, st, T, t, x0, x1, yb, labels) {
  const { D, KX, KY, LANE } = D25, dx = D * KX, dy = D * KY;
  const i0 = Math.max(0, Math.floor((x0 - dx - T.X0) / T.DX)), i1 = Math.ceil((x1 - T.X0) / T.DX);
  // scenery stands along the back edge, behind the road
  for (const d of w.deco) if (d.x > x0 - dx - 3 && d.x < x1 + 3) {
    const z = D + 0.15 + hash(Math.floor(d.x * 10), 77) * 1.6;
    ctx.save(); ctx.globalAlpha = 1;
    drawDeco(ctx, d.kind, d.x + z * KX, T.heightAt(d.x) + z * KY, d.s, st);
    ctx.restore();
  }
  // road top: one quad per terrain segment, lit by its slope
  const lx = -0.45, ly = 0.89;
  for (let i = i0; i < i1; i++) {
    const xa = T.X0 + i * T.DX, ya = T.ys[i], xb = xa + T.DX, yb2 = T.ys[i + 1];
    const s = (yb2 - ya) / T.DX, inv = 1 / Math.hypot(s, 1);
    const f = 0.72 + 0.32 * ((-s * lx + ly) * inv);
    ctx.beginPath(); ctx.moveTo(xa, ya); ctx.lineTo(xb + 0.01, yb2); ctx.lineTo(xb + dx + 0.01, yb2 + dy); ctx.lineTo(xa + dx, ya + dy); ctx.closePath();
    ctx.fillStyle = shade(st.top, f); ctx.fill();
  }
  // wheel ruts and a lighter back lip
  ctx.save(); ctx.globalAlpha = 0.16; ctx.strokeStyle = '#000'; ctx.lineWidth = 0.28; ctx.lineJoin = 'round';
  for (const z of [LANE - D25.HALF, LANE + D25.HALF]) { surfPath(T, i0, i1, z * KX, z * KY); ctx.stroke(); }
  ctx.restore();
  surfPath(T, i0, i1, dx, dy); ctx.strokeStyle = st.topLight; ctx.lineWidth = 0.08; ctx.stroke();
  // distance posts at the back of the road
  drawMarkers(w, T, x0, x1, labels, (D - 0.3) * KX, (D - 0.3) * KY);
  // coins and fuel in the vehicle's lane
  ctx.save(); ctx.translate(LANE * KX, LANE * KY);
  for (const it of w.items) if (!it.got && it.x > x0 - dx && it.x < x1) drawItem(ctx, it, t);
  ctx.restore();
  // front soil face and the grass lip along the front edge
  groundFace(T, st, i0, i1, x0 - dx, x1, yb);
  surfPath(T, i0, i1); ctx.strokeStyle = shade(st.top, 0.82); ctx.lineWidth = 0.2; ctx.lineJoin = 'round'; ctx.stroke();
  drawCar25(ctx, w.car);
}
function wheelSolid(c, Wh, rim, zBack, zFront, dark) {
  const { KX, KY } = D25;
  for (let k = 0; k <= 4; k++) {
    const z = lerp(zBack, zFront, k / 4);
    circle(c, Wh.x + z * KX, Wh.y + z * KY, Wh.r, k === 4 ? '#1d2126' : '#121417');
  }
  drawWheel(c, Wh.x + zFront * KX, Wh.y + zFront * KY, Wh.r, Wh.phi, dark ? shade(rim, 0.55) : rim);
  if (dark) circle(c, Wh.x + zFront * KX, Wh.y + zFront * KY, Wh.r, 'rgba(0,0,0,.35)');
}
/* The body (without driver) pre-rendered once per vehicle, zoom level and shade, so the 2.5D slices are
   cheap image stamps. Canvas filters would re-process the whole canvas for every shape and freeze the page. */
const spriteCache = new Map();
function bodySprite(def, ppm, dark) {
  const key = def.id + '|' + ppm + '|' + dark;
  let s = spriteCache.get(key);
  if (s) return s;
  if (spriteCache.size > 48) spriteCache.clear();
  const xs = [...def.hull.map((p) => p[0]), ...def.crash.map((p) => p[0])];
  const ys = [...def.hull.map((p) => p[1]), ...def.crash.map((p) => p[1] + p[2])];
  const minX = Math.min(...xs) - 0.5, maxX = Math.max(...xs) + 0.5, minY = Math.min(...ys) - 0.5, maxY = Math.max(...ys) + 0.6;
  const cvs = document.createElement('canvas');
  cvs.width = Math.ceil((maxX - minX) * ppm); cvs.height = Math.ceil((maxY - minY) * ppm);
  const c = cvs.getContext('2d');
  c.setTransform(ppm, 0, 0, -ppm, -minX * ppm, maxY * ppm);
  drawDrivers = false; def.draw(c); drawDrivers = true;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalCompositeOperation = 'source-atop'; c.fillStyle = `rgba(0,0,0,${(1 - dark).toFixed(2)})`; c.fillRect(0, 0, cvs.width, cvs.height);
  s = { cvs, minX, maxY, w: maxX - minX, h: maxY - minY };
  spriteCache.set(key, s);
  return s;
}
function drawCar25(c, car) {
  const { KX, KY, LANE, HALF } = D25, zf = LANE + HALF, zn = LANE - HALF, tw = 0.32;
  const ca = Math.cos(car.a), sa = Math.sin(car.a), def = car.def;
  const struts = (z, col) => {
    for (const Wh of car.wheels) {
      const ax = car.x + ca * Wh.ax - sa * Wh.ay + z * KX, ay = car.y + sa * Wh.ax + ca * Wh.ay + z * KY;
      line(c, [ax, ay, Wh.x + z * KX, Wh.y + z * KY], col, Math.max(0.09, Wh.r * 0.22));
    }
  };
  // far side: wheels and struts in shadow
  struts(zf, '#22272c');
  for (const Wh of car.wheels) wheelSolid(c, Wh, def.rim, zf + tw, zf, true);
  // body as stacked image slices, darker towards the back, then the crisp full drawing in front
  const ppm = clamp(Math.round((cam.s * DPR) / 8) * 8, 24, 160);
  const back = bodySprite(def, ppm, 0.5), mid = bodySprite(def, ppm, 0.7);
  const N = 12;
  for (let k = 0; k < N; k++) {
    const z = lerp(zf - 0.1, zn + 0.12, k / N), sp = k < N / 2 ? back : mid;
    c.save(); c.translate(car.x + z * KX, car.y + z * KY); c.rotate(car.a); c.scale(1, -1);
    c.drawImage(sp.cvs, sp.minX, -sp.maxY, sp.w, sp.h);
    c.restore();
  }
  const zl = zn + 0.12;
  c.save(); c.translate(car.x + zl * KX, car.y + zl * KY); c.rotate(car.a); def.draw(c); c.restore();
  // near side: struts and solid tires
  struts(zn, '#3a424a');
  for (const Wh of car.wheels) wheelSolid(c, Wh, def.rim, zn + tw, zn, false);
}

/* scenery props, drawn standing at (x, h) */
function drawDeco(c, kind, x, h, s, st) {
  c.save(); c.translate(x, h - 0.1); c.scale(s, s);
  if (st.deco === 'meadow') {
    if (kind < 0.45) { box(c, -0.12, 0, 0.24, 1.6, 0.06, '#6b4a2b'); circle(c, -0.45, 1.8, 0.65, '#3f8231'); circle(c, 0.45, 1.85, 0.6, '#3f8231'); circle(c, 0, 2.3, 0.75, '#4f9a3d'); circle(c, -0.15, 2.45, 0.35, '#62ad4c'); }
    else if (kind < 0.8) { circle(c, -0.3, 0.3, 0.38, '#4f9a3d'); circle(c, 0.25, 0.32, 0.42, '#3f8231'); circle(c, 0, 0.55, 0.35, '#62ad4c'); }
    else { fillPath(c, [-0.5, 0, -0.35, 0.4, 0.1, 0.55, 0.5, 0.3, 0.55, 0], '#8d969c'); fillPath(c, [-0.35, 0.4, 0.1, 0.55, 0.0, 0.35], '#b3bbc0'); }
  } else if (st.deco === 'canyon') {
    if (kind < 0.5) {
      const g = '#5f8f3e';
      box(c, -0.18, 0, 0.36, 2.0, 0.18, g);
      line(c, [-0.18, 0.9, -0.6, 0.9, -0.6, 1.5], g, 0.26); line(c, [0.18, 1.2, 0.55, 1.2, 0.55, 1.75], g, 0.24);
      line(c, [0, 0.2, 0, 1.8], '#4d7732', 0.04);
    } else { fillPath(c, [-0.7, 0, -0.5, 0.5, 0, 0.7, 0.6, 0.45, 0.75, 0], '#9a4a28'); fillPath(c, [-0.5, 0.5, 0, 0.7, -0.1, 0.45], '#b86a42'); }
  } else if (st.deco === 'glacier') {
    if (kind < 0.65) {
      box(c, -0.1, 0, 0.2, 0.5, 0.04, '#5b4130');
      for (let i = 0; i < 3; i++) { const y = 0.4 + i * 0.6, w = 0.9 - i * 0.22; fillPath(c, [-w, y, w, y, 0, y + 0.95], '#2f5d4f'); fillPath(c, [-w * 0.45, y + 0.5, w * 0.45, y + 0.5, 0, y + 0.95], '#f4f8fb'); }
    } else { fillPath(c, [-0.6, 0, -0.4, 0.45, 0.2, 0.6, 0.6, 0], '#6f8ea6'); fillPath(c, [-0.45, 0.4, 0.2, 0.6, 0.35, 0.45, -0.2, 0.35], '#f4f8fb'); }
  } else {
    fillPath(c, [-0.6, 0, -0.45, 0.35, 0, 0.5, 0.5, 0.3, 0.6, 0], '#6d737c'); fillPath(c, [-0.45, 0.35, 0, 0.5, -0.05, 0.3], '#9aa0a8');
  }
  c.restore();
}

function drawItem(c, it, t) {
  if (it.type === 'coin') {
    const col = it.v >= 500 ? '#d93b2b' : it.v >= 100 ? '#1f9e89' : it.v >= 25 ? '#f08c1a' : '#f4b400';
    const r = it.v >= 100 ? 0.34 : 0.3, sx = Math.max(0.15, Math.abs(Math.cos(t * 3 + it.x)));
    c.save(); c.translate(it.x, it.y); c.scale(sx, 1);
    circle(c, 0, 0, r, 'rgba(0,0,0,.25)'); circle(c, 0, 0, r * 0.9, col);
    circle(c, 0, 0, r * 0.62, 'rgba(255,255,255,.35)'); circle(c, 0, 0, r * 0.5, col);
    c.restore();
  } else {
    const b = Math.sin(t * 3 + it.x) * 0.08;
    c.save(); c.translate(it.x, it.y + b);
    box(c, -0.32, -0.42, 0.64, 0.8, 0.1, '#d93b2b');
    box(c, -0.18, 0.38, 0.36, 0.12, 0.04, '#2b2f36');
    box(c, 0.12, 0.3, 0.14, 0.18, 0.03, '#8a949c');
    line(c, [-0.2, -0.25, 0.2, 0.15], '#f6b0a6', 0.07); line(c, [0.2, -0.25, -0.2, 0.15], '#f6b0a6', 0.07);
    c.restore();
  }
}

function drawRange(par, base, amp, wl, color, seed) {
  ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(0, H);
  const off = cam.x * cam.s * par, yoff = cam.y * cam.s * par * 0.25;
  for (let sx = 0; sx <= W + 10; sx += 10) {
    const u = (off + sx) / wl;
    const n = 0.62 * noise1(u, seed) + 0.28 * noise1(u * 2.7, seed + 1) + 0.1 * noise1(u * 7, seed + 2);
    ctx.lineTo(sx, H * base - amp * H * (n + 0.6) + yoff);
  }
  ctx.lineTo(W, H); ctx.closePath(); ctx.fill();
}

function render(now) {
  const w = world; if (!w) return;
  const st = w.st, T = w.T, S = cam.s, t = now / 1000;
  ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, st.sky[0]); sky.addColorStop(1, st.sky[1]);
  ctx.fillStyle = sky; ctx.fillRect(0, 0, W, H);

  if (st.stars) {
    for (let i = 0; i < 140; i++) {
      const x = (hash(i, 7) * W * 1.5 - cam.x * S * 0.02) % (W * 1.5), y = hash(i, 8) * H * 0.7;
      ctx.globalAlpha = 0.4 + 0.6 * Math.abs(Math.sin(t * 0.8 + i));
      ctx.fillStyle = '#fff'; ctx.fillRect((x + W * 1.5) % (W * 1.5), y, 1.6, 1.6);
    }
    ctx.globalAlpha = 1;
    const ex = W * 0.78, ey = H * 0.2, er = Math.min(W, H) * 0.07;
    circle(ctx, ex, ey, er, '#2d6fb6');
    ctx.save(); ctx.beginPath(); ctx.arc(ex, ey, er, 0, TAU); ctx.clip();
    circle(ctx, ex - er * 0.3, ey - er * 0.2, er * 0.45, '#3f9a5a'); circle(ctx, ex + er * 0.45, ey + er * 0.35, er * 0.35, '#3f9a5a');
    ctx.fillStyle = 'rgba(4,6,12,.45)'; ctx.beginPath(); ctx.arc(ex + er * 0.6, ey, er * 1.05, 0, TAU); ctx.fill();
    ctx.restore();
  } else {
    const sx = W * 0.8, sy = H * 0.17, sr = Math.min(W, H) * 0.06;
    const glow = ctx.createRadialGradient(sx, sy, sr * 0.5, sx, sy, sr * 4);
    glow.addColorStop(0, 'rgba(255,255,255,.55)'); glow.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = glow; ctx.fillRect(sx - sr * 4, sy - sr * 4, sr * 8, sr * 8);
    circle(ctx, sx, sy, sr, st.sun);
    ctx.fillStyle = 'rgba(255,255,255,.85)';
    for (let i = 0; i < 6; i++) {
      const span = W + 400, x = ((hash(i, 31) * span - cam.x * S * 0.05 - t * 6) % span + span) % span - 200, y = H * (0.08 + hash(i, 32) * 0.25), r = 26 + hash(i, 33) * 30;
      ctx.beginPath(); ctx.ellipse(x, y, r * 1.8, r * 0.55, 0, 0, TAU); ctx.ellipse(x + r * 0.5, y - r * 0.35, r * 0.9, r * 0.6, 0, 0, TAU); ctx.fill();
    }
  }
  drawRange(0.06, 0.62, 0.2, 320, st.far, st.seed + 3);
  drawRange(0.16, 0.76, 0.18, 200, st.near, st.seed + 5);

  // ---- world space
  ctx.save();
  ctx.translate(W / 2, H / 2); ctx.scale(S, -S); ctx.translate(-cam.x, -cam.y);
  const x0 = cam.x - W / 2 / S - 3, x1 = cam.x + W / 2 / S + 3, yb = cam.y - H / 2 / S - 2;
  T.ensure(x1 + 2);

  const labels = [];
  if (is25d()) {
    drawWorld25(w, st, T, t, x0, x1, yb, labels);
    ctx.restore();
    drawLabels(w, labels, S, true);
    return;
  }
  for (const d of w.deco) if (d.x > x0 - 3 && d.x < x1 + 3) drawDeco(ctx, d.kind, d.x, T.heightAt(d.x), d.s, st);
  const i0 = Math.max(0, Math.floor((x0 - T.X0) / T.DX)), i1 = Math.ceil((x1 - T.X0) / T.DX);
  groundFace(T, st, i0, i1, x0, x1, yb);
  const surf = () => surfPath(T, i0, i1);
  surf(); ctx.strokeStyle = st.top; ctx.lineWidth = 0.5; ctx.lineJoin = 'round'; ctx.stroke();
  ctx.save(); ctx.translate(0, 0.12); surf(); ctx.strokeStyle = st.topLight; ctx.lineWidth = 0.12; ctx.stroke(); ctx.restore();

  drawMarkers(w, T, x0, x1, labels, 0, 0);
  for (const it of w.items) if (!it.got && it.x > x0 && it.x < x1) drawItem(ctx, it, t);
  drawCar(ctx, w.car);
  ctx.restore();
  drawLabels(w, labels, S, false);
}

/* ---- screen-space labels and popups */
function drawLabels(w, labels, S, deep) {
  const toS = (x, y) => [W / 2 + (x - cam.x) * S, H / 2 - (y - cam.y) * S];
  const po = deep ? D25.LANE : 0;
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = `700 ${Math.max(11, S * 0.32)}px Rubik, system-ui, sans-serif`;
  for (const [x, y, txt, col] of labels) { const [sx, sy] = toS(x, y); ctx.fillStyle = col; ctx.fillText(txt, sx, sy); }
  for (const p of w.popups) {
    const [sx, sy] = toS(p.x + po * D25.KX, p.y + po * D25.KY);
    const a = 1 - smooth(1.1, 1.8, p.t), yy = sy - p.t * 40;
    ctx.globalAlpha = a;
    ctx.font = '800 22px Rubik, system-ui, sans-serif';
    ctx.lineWidth = 5; ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.strokeText(p.text, sx, yy);
    ctx.fillStyle = p.color; ctx.fillText(p.text, sx, yy);
    if (p.amt) {
      ctx.font = '700 17px Rubik, system-ui, sans-serif';
      ctx.strokeText('+' + fmt(p.amt), sx, yy + 24); ctx.fillStyle = '#b07d00'; ctx.fillText('+' + fmt(p.amt), sx, yy + 24);
    }
    ctx.globalAlpha = 1;
  }
}

function updateCamera(dt) {
  const car = world.car;
  const base = Math.min(H / world.def.view, W / 18);
  const target = base * (1 - clamp(car.speed / 40, 0, 1) * 0.22);
  cam.s += (target - cam.s) * Math.min(1, dt * 2);
  const S = cam.s;
  let tx, ty;
  if (state === 'menu') { tx = car.x + W * 0.06 / S; ty = car.y - H * 0.14 / S; }
  else { tx = car.x + clamp(car.vx * 0.35, -3, 7) + W * 0.08 / S; ty = car.y + 0.8; }
  if (is25d()) { tx += D25.LANE * D25.KX; ty += D25.LANE * D25.KY; }
  const k = Math.min(1, dt * 4);
  cam.x += (tx - cam.x) * k; cam.y += (ty - cam.y) * Math.min(1, dt * 3);
}

/* ============================================================ input */
const input = { gas: false, brake: false, tiltBack: false, tiltFwd: false };
const KEYMAP = {
  ArrowUp: 'gas', KeyW: 'gas',
  ArrowDown: 'brake', KeyS: 'brake',
  ArrowLeft: 'tiltBack', KeyA: 'tiltBack',
  ArrowRight: 'tiltFwd', KeyD: 'tiltFwd',
};
const releaseAll = () => { input.gas = input.brake = input.tiltBack = input.tiltFwd = false; };
window.addEventListener('keydown', (e) => {
  Sound.init();
  if (modalOpen()) return;
  const act = KEYMAP[e.code];
  if (act) { input[act] = true; e.preventDefault(); }
  else if ((e.code === 'Escape' || e.code === 'KeyP') && state === 'play') pause();
  else if (e.code === 'KeyR' && state === 'play') startRun();
  else if (e.code === 'KeyV') setView(is25d() ? '2d' : '25d');
  else if ((e.code === 'Enter' || e.code === 'Space') && state === 'menu' && document.activeElement === document.body) { e.preventDefault(); startRun(); }
});
window.addEventListener('keyup', (e) => {
  const act = KEYMAP[e.code];
  if (act) input[act] = false;
});
window.addEventListener('blur', releaseAll);
function bindPedal(el, key) {
  const on = (e) => { e.preventDefault(); Sound.init(); input[key] = true; el.classList.add('down'); try { el.setPointerCapture(e.pointerId); } catch { /* ignore */ } };
  const off = () => { input[key] = false; el.classList.remove('down'); };
  el.addEventListener('pointerdown', on);
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach((ev) => el.addEventListener(ev, off));
  el.addEventListener('contextmenu', (e) => e.preventDefault());
}
bindPedal($('#pedal-gas'), 'gas'); bindPedal($('#pedal-brake'), 'brake');
bindPedal($('#tilt-back'), 'tiltBack'); bindPedal($('#tilt-fwd'), 'tiltFwd');
document.addEventListener('pointerdown', () => Sound.init(), { capture: true });

/* ============================================================ modal */
const modalRoot = $('#modal-root');
let modalClose = null;
const modalOpen = () => !!modalClose;
function modal({ title, html, buttons, onDismiss }) {
  closeModal();
  modalRoot.innerHTML = `<div class="scrim"><div class="modal" role="dialog" aria-modal="true" aria-labelledby="m-title"><h2 id="m-title"></h2><div class="mbody">${html || ''}</div><div class="mbtns"></div></div></div>`;
  modalRoot.querySelector('#m-title').textContent = title;
  const row = modalRoot.querySelector('.mbtns');
  let primary = null;
  for (const b of buttons) {
    const el = document.createElement('button');
    el.className = 'btn ' + (b.cls || ''); el.textContent = b.label;
    el.addEventListener('click', () => { Sound.click(); closeModal(); b.onClick && b.onClick(); });
    row.appendChild(el);
    if (b.cls && /primary|teal|danger/.test(b.cls)) primary = el;
  }
  const key = (e) => {
    if (e.code === 'Escape' && onDismiss) { e.preventDefault(); closeModal(); onDismiss(); }
  };
  document.addEventListener('keydown', key);
  modalRoot.querySelector('.scrim').addEventListener('click', (e) => { if (e.target.classList.contains('scrim') && onDismiss) { closeModal(); onDismiss(); } });
  modalClose = () => { document.removeEventListener('keydown', key); modalRoot.innerHTML = ''; };
  (primary || row.lastChild).focus();
  releaseAll();
}
function closeModal() { if (modalClose) { const f = modalClose; modalClose = null; f(); } }
function info(title, text) { modal({ title, html: `<p>${text}</p>`, buttons: [{ label: 'OK', cls: 'primary' }], onDismiss: () => {} }); }

/* ============================================================ game flow */
let state = 'menu', world = null, tab = 'stage';
const hud = $('#hud'), pedals = $('#pedals'), menu = $('#menu');
const fuelEl = $('#fuel'), fuelBar = $('#fuelbar'), distEl = $('#dist'), runCoinsEl = $('#runcoins'), hudBest = $('#hudbest');
function bumpCoins() { runCoinsEl.classList.remove('bump'); void runCoinsEl.offsetWidth; runCoinsEl.classList.add('bump'); }
let toastTimer = 0;
function toast(msg) { const el = $('#toast'); el.textContent = msg; el.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 1800); }

function buildWorld() {
  world = new World(stageById(save.stage), vehicleById(save.vehicle), diffById(save.diff));
  const S = Math.min(H / world.def.view, W / 18);
  cam.s = S; cam.x = world.car.x; cam.y = world.car.y;
}
function startRun() {
  closeModal();
  buildWorld();
  state = 'play';
  menu.hidden = true; hud.hidden = false; pedals.hidden = false;
  hudBest.textContent = 'Best ' + fmt(world.best) + ' m';
  save.runs++; persist();
  if (save.runs <= 2) toast('Up arrow to drive · left and right to tilt');
}
function toMenu() {
  closeModal();
  state = 'menu';
  menu.hidden = false; hud.hidden = true; pedals.hidden = true;
  buildWorld(); renderMenu();
}
function bankRun() {
  const w = world, earned = w.coins + w.bonus;
  save.coins += earned;
  const key = bestKey(w.st.id, w.def.id, w.diff.id), prev = save.best[key] || 0, isBest = w.dist > prev + 0.5;
  if (isBest) save.best[key] = Math.round(w.dist);
  persist();
  return { earned, isBest, prev };
}
function pause() {
  if (state !== 'play') return;
  state = 'paused';
  modal({
    title: 'Paused',
    html: `<p>${fmt(world.dist)} m on ${world.st.name}. Leaving now still banks the ${fmt(world.coins + world.bonus)} coins you have picked up.</p>`,
    buttons: [
      { label: 'Garage', onClick: () => { bankRun(); toMenu(); } },
      { label: 'Restart', onClick: () => { bankRun(); startRun(); } },
      { label: 'Resume', cls: 'primary', onClick: () => { state = 'play'; } },
    ],
    onDismiss: () => { state = 'play'; },
  });
}
const REASONS = {
  crash: ['Driver down', 'The driver took a knock. Ease off the gas before big drops and tilt forward in the air to bring the nose down.'],
  fuel: ['Out of fuel', 'The tank ran dry. Upgrade the fuel tank or keep a steady pace between cans.'],
  flip: ['Flipped over', 'The vehicle landed on its back. Use left and right in the air to land on your wheels.'],
};
function gameOver() {
  state = 'over';
  const w = world, r = bankRun(), [title, tip] = REASONS[w.reason] || REASONS.crash;
  modal({
    title,
    html: `<div class="result-big">${fmt(w.dist)} m</div>
      ${r.isBest ? '<span class="newbest">New best on this stage</span>' : `<span>Best ${fmt(Math.max(r.prev, w.dist))} m</span>`}
      <div class="ledger">
        <div><span>Coins collected</span><b><i class="coin"></i>${fmt(w.coins)}</b></div>
        <div><span>Stunt bonus</span><b><i class="coin"></i>${fmt(w.bonus)}</b></div>
        <div class="total"><span>Total banked</span><b><i class="coin"></i>${fmt(r.earned)}</b></div>
      </div>
      <p style="margin-top:12px;font-size:14px">${tip}</p>`,
    buttons: [
      { label: 'Garage', onClick: toMenu },
      { label: 'Retry', cls: 'primary', onClick: startRun },
    ],
  });
}

/* ============================================================ menu UI */
function renderMenu() {
  $('#bank').textContent = fmt(save.coins);
  document.querySelectorAll('.tabs button').forEach((b) => b.classList.toggle('on', b.dataset.tab === tab));
  const st = stageById(save.stage), v = vehicleById(save.vehicle), df = diffById(save.diff);
  $('#sel-label').textContent = st.name + ' · ' + v.name;
  $('#best').textContent = fmt(save.best[bestKey(st.id, v.id, df.id)] || 0) + ' m';
  document.querySelectorAll('#diff button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.diff === df.id)));
  $('#diff-note').textContent = df.coins === 1 ? 'Standard hills and fuel' : `Coins ×${df.coins}`;
  const box = $('#cards');
  box.innerHTML = '';
  if (tab === 'stage') STAGES.forEach((s) => box.appendChild(stageCard(s)));
  else if (tab === 'vehicle') VEHICLES.forEach((d) => box.appendChild(vehicleCard(d)));
  else UPGRADES.forEach((u) => box.appendChild(upgradeCard(u, v)));
}
function priceTag(p) { return `<span class="tag buy"><i class="coin"></i>${fmt(p)}</span>`; }
function stageCard(s) {
  const owned = save.stages.includes(s.id), sel = save.stage === s.id;
  const el = document.createElement('button');
  el.className = 'card' + (sel ? ' sel' : '');
  const bestAny = Math.max(0, ...VEHICLES.map((v) => save.best[bestKey(s.id, v.id, diffById(save.diff).id)] || 0));
  el.innerHTML = `<canvas width="380" height="184"></canvas><h3></h3><p></p>
    <div class="foot">${owned ? `<span>Best ${fmt(bestAny)} m</span>` + (sel ? '<span class="tag on">Selected</span>' : '<span class="tag">Select</span>') : '<span>Locked</span>' + priceTag(s.price)}</div>`;
  el.querySelector('h3').textContent = s.name; el.querySelector('p').textContent = s.note;
  drawStageThumb(el.querySelector('canvas'), s);
  el.addEventListener('click', () => {
    Sound.click();
    if (owned) { save.stage = s.id; persist(); buildWorld(); renderMenu(); }
    else buy('stage', s);
  });
  return el;
}
function vehicleStats(d) {
  const nd = d.wheels.filter((w) => w.drive), r = nd[0].r, total = d.mass + d.wheels.reduce((a, w) => a + w.m, 0);
  return [
    ['Power', clamp((d.torque * nd.length) / r / total / 9, 0.08, 1)],
    ['Speed', clamp((d.wmax * r) / 30, 0.08, 1)],
    ['Grip', clamp(d.grip / 1.3, 0.08, 1)],
  ];
}
function vehicleCard(d) {
  const owned = save.vehicles.includes(d.id), sel = save.vehicle === d.id;
  const el = document.createElement('button');
  el.className = 'card' + (sel ? ' sel' : '');
  el.innerHTML = `<canvas width="380" height="184"></canvas><h3></h3><p></p>
    <div class="stats">${vehicleStats(d).map(([n, v]) => `<div class="stat"><span>${n}</span><div class="meter"><i style="width:${Math.round(v * 100)}%"></i></div></div>`).join('')}</div>
    <div class="foot">${owned ? (sel ? '<span class="tag on">Selected</span>' : '<span class="tag">Select</span>') + `<span>${d.wheels.every((w) => w.drive) ? 'All-wheel drive' : 'Rear drive'}</span>` : '<span>Locked</span>' + priceTag(d.price)}</div>`;
  el.querySelector('h3').textContent = d.name; el.querySelector('p').textContent = d.blurb;
  drawVehicleThumb(el.querySelector('canvas'), d);
  el.addEventListener('click', () => {
    Sound.click();
    if (owned) { save.vehicle = d.id; persist(); buildWorld(); renderMenu(); }
    else buy('vehicle', d);
  });
  return el;
}
function upgradeCard(u, v) {
  const lv = levels(v.id)[u.id], maxed = lv >= MAX_LEVEL, cost = upgradeCost(v, lv);
  const el = document.createElement('div');
  el.className = 'card up';
  el.innerHTML = `<div class="row"><div class="ico"><svg viewBox="0 0 24 24"><path d="${u.icon}"/></svg></div><div><h3></h3><p></p></div></div>
    <div class="pips">${Array.from({ length: MAX_LEVEL }, (_, i) => `<i class="${i < lv ? 'on' : ''}"></i>`).join('')}</div>
    <div class="foot"><span>Level ${lv} of ${MAX_LEVEL}</span></div>
    <button class="btn teal" ${maxed || save.coins < cost ? 'disabled' : ''}>${maxed ? 'Fully upgraded' : `Upgrade <i class="coin"></i>${fmt(cost)}`}</button>`;
  el.querySelector('h3').textContent = u.name; el.querySelector('p').textContent = u.desc;
  el.querySelector('.btn').addEventListener('click', () => {
    if (maxed || save.coins < cost) return;
    save.coins -= cost; levels(v.id)[u.id]++; persist();
    Sound.tone(523, 0.1, 'triangle', 0.1); Sound.tone(784, 0.16, 'triangle', 0.1, 0.08);
    buildWorld(); renderMenu();
  });
  return el;
}
function buy(kind, item) {
  if (save.coins < item.price) {
    info('Not enough coins', `${item.name} costs ${fmt(item.price)} coins. You have ${fmt(save.coins)}, so you need ${fmt(item.price - save.coins)} more. Every run banks the coins you collect.`);
    return;
  }
  modal({
    title: 'Unlock ' + item.name + '?',
    html: `<p>This spends <b>${fmt(item.price)}</b> of your ${fmt(save.coins)} coins.</p>`,
    buttons: [
      { label: 'Cancel' },
      { label: 'Unlock', cls: 'primary', onClick: () => {
        save.coins -= item.price;
        if (kind === 'stage') { save.stages.push(item.id); save.stage = item.id; } else { save.vehicles.push(item.id); save.vehicle = item.id; }
        persist(); Sound.fuel(); buildWorld(); renderMenu();
      } },
    ],
    onDismiss: () => {},
  });
}
function drawStageThumb(canvas, s) {
  const c = canvas.getContext('2d'), w = canvas.width, h = canvas.height;
  const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, s.sky[0]); g.addColorStop(1, s.sky[1]);
  c.fillStyle = g; c.fillRect(0, 0, w, h);
  const layer = (col, base, amp, wl, seed) => {
    c.fillStyle = col; c.beginPath(); c.moveTo(0, h);
    for (let x = 0; x <= w; x += 6) c.lineTo(x, h * base - amp * (noise1(x / wl, seed) + 0.6));
    c.lineTo(w, h); c.fill();
  };
  layer(s.far, 0.6, 40, 90, s.seed + 3);
  layer(s.near, 0.75, 30, 60, s.seed + 5);
  const T = new Terrain(s), y = (x) => h * 0.86 - T.heightAt(120 + x / 9) * 7;
  c.fillStyle = s.soil; c.beginPath(); c.moveTo(0, h);
  for (let x = 0; x <= w; x += 4) c.lineTo(x, y(x));
  c.lineTo(w, h); c.fill();
  c.strokeStyle = s.top; c.lineWidth = 6; c.beginPath();
  for (let x = 0; x <= w; x += 4) x ? c.lineTo(x, y(x)) : c.moveTo(x, y(x));
  c.stroke();
  if (s.stars) { c.fillStyle = '#fff'; for (let i = 0; i < 30; i++) c.fillRect(hash(i, 4) * w, hash(i, 5) * h * 0.4, 2, 2); }
}
function drawVehicleThumb(canvas, d) {
  const c = canvas.getContext('2d'), w = canvas.width, h = canvas.height;
  const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#eef4f8'); g.addColorStop(1, '#dde6ec');
  c.fillStyle = g; c.fillRect(0, 0, w, h);
  c.fillStyle = '#cfd9e0'; c.fillRect(0, h * 0.86, w, h);
  const minY = Math.min(...d.wheels.map((wh) => wh.y - wh.L * 0.75 - wh.r));
  const maxY = Math.max(...d.hull.map((p) => p[1]), ...d.crash.map((p) => p[1] + p[2]));
  const S = Math.min(w / 4.8, (h * 0.8) / (maxY - minY));
  c.save(); c.translate(w / 2, h * 0.86); c.scale(S, -S); c.translate(0, -minY);
  for (const wh of d.wheels) line(c, [wh.x, wh.y, wh.x, wh.y - wh.L * 0.75], '#3a424a', Math.max(0.09, wh.r * 0.22));
  d.draw(c);
  for (const wh of d.wheels) drawWheel(c, wh.x, wh.y - wh.L * 0.75, wh.r, 0.3, d.rim);
  c.restore();
}
document.querySelectorAll('.tabs button').forEach((b) => b.addEventListener('click', () => { Sound.click(); tab = b.dataset.tab; renderMenu(); $('#cards').scrollLeft = 0; }));
function setView(v) {
  save.view = v; persist();
  document.querySelectorAll('#view button').forEach((b) => b.setAttribute('aria-checked', String(b.dataset.view === (is25d() ? '25d' : '2d'))));
}
document.querySelectorAll('#view button').forEach((b) => b.addEventListener('click', () => { Sound.click(); setView(b.dataset.view); }));
setView(save.view === '25d' ? '25d' : '2d');
document.querySelectorAll('#diff button').forEach((b) => b.addEventListener('click', () => {
  Sound.click(); save.diff = b.dataset.diff; persist(); buildWorld(); renderMenu();
}));
$('#btn-drive').addEventListener('click', () => { Sound.init(); startRun(); });
$('#btn-pause').addEventListener('click', pause);
$('#btn-settings').addEventListener('click', settings);
function settings() {
  modal({
    title: 'Settings',
    html: `<div class="setrow"><span>Sound</span><button class="switch" id="sw-sound" role="switch" aria-checked="${save.sound}" aria-label="Sound"></button></div>
      <div class="setrow"><span>Gas</span><span><kbd>↑</kbd> <kbd>W</kbd> or the Gas pedal</span></div>
      <div class="setrow"><span>Brake / reverse</span><span><kbd>↓</kbd> <kbd>S</kbd> or the Brake pedal</span></div>
      <div class="setrow"><span>Tilt back · forward</span><span><kbd>←</kbd> <kbd>A</kbd> · <kbd>→</kbd> <kbd>D</kbd> or the tilt buttons</span></div>
      <div class="setrow"><span>Switch 2D / 2.5D</span><span><kbd>V</kbd> or the switch on the start screen</span></div>
      <div class="setrow"><span>Pause · restart</span><span><kbd>Esc</kbd> · <kbd>R</kbd></span></div>
      <p style="font-size:14px">Tilt works in the air and on the ground: tilt back to lift the nose into a wheelie, tilt forward to bring it down. Land a full rotation for a flip bonus.</p>
      ${TEST ? `<div class="setrow"><span>Test mode upgrades</span><span style="display:flex;gap:8px"><button class="btn" id="t-max">Max all</button><button class="btn" id="t-zero">Clear all</button></span></div>
      <p style="font-size:14px">Test mode keeps a separate save, so your real progress is untouched. Remove <kbd>?test</kbd> or <kbd>#test</kbd> from the address to leave it.</p>` : ''}`,
    buttons: [
      { label: 'Reset progress', cls: 'danger', onClick: confirmReset },
      { label: 'Done', cls: 'primary' },
    ],
    onDismiss: () => {},
  });
  const sw = $('#sw-sound');
  sw.addEventListener('click', () => { save.sound = !save.sound; sw.setAttribute('aria-checked', save.sound); Sound.init(); Sound.setOn(save.sound); persist(); });
  const setAll = (lv) => {
    for (const v of VEHICLES) { const l = levels(v.id); for (const u of UPGRADES) l[u.id] = lv; }
    persist(); buildWorld(); renderMenu(); Sound.click();
    toast(lv ? 'All vehicles fully upgraded' : 'All upgrades cleared');
  };
  if (TEST) { $('#t-max').addEventListener('click', () => setAll(MAX_LEVEL)); $('#t-zero').addEventListener('click', () => setAll(0)); }
}
function confirmReset() {
  modal({
    title: 'Reset all progress?',
    html: '<p>This removes your coins, unlocked vehicles and stages, upgrades and best distances. It cannot be undone.</p>',
    buttons: [
      { label: 'Keep progress', onClick: settings },
      { label: 'Reset', cls: 'danger', onClick: () => {
        try { localStorage.removeItem(SAVE_KEY); } catch { /* ignore */ }
        Object.assign(save, { coins: 300, stage: 'meadow', vehicle: 'ridgeback', stages: ['meadow'], vehicles: ['ridgeback'], up: {}, best: {}, runs: 0 });
        if (TEST) Object.assign(save, { coins: 9999999, stages: STAGES.map((x) => x.id), vehicles: VEHICLES.map((x) => x.id), runs: 3 });
        persist(); buildWorld(); renderMenu();
      } },
    ],
    onDismiss: settings,
  });
}

/* ============================================================ main loop */
const STEP = 1 / 600;
let last = performance.now(), acc = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (world && state !== 'paused') {
    acc += dt;
    const live = state === 'play' || state === 'over';
    let n = 0;
    while (acc >= STEP && n < 40) { world.step(STEP, input, state === 'play'); acc -= STEP; n++; }
    if (n >= 40) acc = 0;
    if (live) world.update(dt);
    if (state === 'play' && world.dead && world.deadT > 1.4) gameOver();
    updateCamera(dt);
  }
  if (world) {
    render(now);
    if (state === 'play') {
      const car = world.car, f = car.fuel / car.fuelMax;
      fuelBar.style.width = (f * 100).toFixed(1) + '%';
      fuelEl.classList.toggle('low', f < 0.25);
      if (f < 0.25 && !world.lowWarned && !world.dead) { world.lowWarned = true; toast('Low fuel'); }
      distEl.textContent = fmt(world.dist) + ' m';
      runCoinsEl.textContent = fmt(world.coins + world.bonus);
    }
    const active = state === 'play' && !world.dead;
    Sound.engine(world.car.rpm, active && input.gas && world.car.fuel > 0 ? 1 : 0, active);
  }
  requestAnimationFrame(frame);
}

if (TEST) {
  const b = document.createElement('span');
  b.className = 'test-badge'; b.textContent = 'Test mode';
  $('.brand').appendChild(b);
}

/* small hook for debugging from the console */
window.MountainClimb = { get world() { return world; }, get state() { return state; }, save, input, render, startRun, toMenu };

buildWorld();
renderMenu();
requestAnimationFrame(frame);
if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => renderMenu());
})();
