// Boots the .NET game and gives it the page's canvas (through AndroidShim.cs), the keyboard, touches and the menu.
// The game draws in CSS pixels; this makes the canvas sharp on high-DPI screens.
import { dotnet } from './_framework/dotnet.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
let dpr = 1;
function resize() {
  dpr = window.devicePixelRatio || 1;
  canvas.width = Math.round(innerWidth * dpr);
  canvas.height = Math.round(innerHeight * dpr);
}
addEventListener('resize', resize);
resize();

// Colours arrive packed as 0xAARRGGBB.
const css = c => `rgba(${(c >>> 16) & 255},${(c >>> 8) & 255},${c & 255},${((c >>> 24) & 255) / 255})`;
const font = (size, bold, mono) =>
  `${bold ? 700 : 400} ${size}px ${mono ? 'ui-monospace, Menlo, Consolas, "DejaVu Sans Mono", monospace' : 'system-ui, sans-serif'}`;

function paint(stroke, c, w) {
  if (stroke) { ctx.lineWidth = w; ctx.strokeStyle = css(c); ctx.lineCap = 'butt'; ctx.stroke(); }
  else { ctx.fillStyle = css(c); ctx.fill(); }
}

// Android's Canvas calls, on a web canvas.
const gfx = {
  clear(c) {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = css(c);
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.restore();
  },
  rect(l, t, r, b, stroke, c, w) { ctx.beginPath(); ctx.rect(l, t, r - l, b - t); paint(stroke, c, w); },
  rrect(l, t, r, b, radius, stroke, c, w) {
    ctx.beginPath();
    ctx.roundRect(l, t, r - l, b - t, Math.max(0, Math.min(radius, (r - l) / 2, (b - t) / 2)));
    paint(stroke, c, w);
  },
  circle(x, y, r, stroke, c, w) { ctx.beginPath(); ctx.arc(x, y, Math.max(0, r), 0, Math.PI * 2); paint(stroke, c, w); },
  oval(l, t, r, b, stroke, c, w) {
    ctx.beginPath();
    ctx.ellipse((l + r) / 2, (t + b) / 2, Math.abs(r - l) / 2, Math.abs(b - t) / 2, 0, 0, Math.PI * 2);
    paint(stroke, c, w);
  },
  arc(l, t, r, b, start, sweep, center, stroke, c, w) {
    const cx = (l + r) / 2, cy = (t + b) / 2, a0 = start * Math.PI / 180, a1 = (start + sweep) * Math.PI / 180;
    ctx.beginPath();
    if (center) ctx.moveTo(cx, cy);
    ctx.ellipse(cx, cy, Math.abs(r - l) / 2, Math.abs(b - t) / 2, 0, a0, a1, sweep < 0);
    if (center) ctx.closePath();
    paint(stroke, c, w);
  },
  line(x1, y1, x2, y2, c, w, round) {
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2);
    ctx.lineWidth = w; ctx.strokeStyle = css(c); ctx.lineCap = round ? 'round' : 'butt'; ctx.stroke();
  },
  path(ops, stroke, c, w) {
    ctx.beginPath();
    for (let i = 0; i < ops.length; i += 3) {
      const op = ops[i];
      if (op === 0) ctx.moveTo(ops[i + 1], ops[i + 2]);
      else if (op === 1) ctx.lineTo(ops[i + 1], ops[i + 2]);
      else ctx.closePath();
    }
    paint(stroke, c, w);
  },
  text(s, x, y, size, c, align, bold, mono) {
    ctx.font = font(size, bold, mono);
    ctx.textBaseline = 'alphabetic';
    ctx.textAlign = align === 1 ? 'center' : align === 2 ? 'right' : 'left';
    ctx.fillStyle = css(c);
    ctx.fillText(s, x, y);
  },
  measure(s, size, bold, mono) { ctx.font = font(size, bold, mono); return ctx.measureText(s).width; },
  save() { ctx.save(); },
  restore() { ctx.restore(); },
  translate(x, y) { ctx.translate(x, y); },
  scale(x, y) { ctx.scale(x, y); },
  rotate(a) { ctx.rotate(a); },
};

// ---------------------------------------------------------------- menu
const menu = document.getElementById('menu');
const form = document.getElementById('menu-form');
const message = document.getElementById('message');
const nameBox = document.getElementById('name');
const serverBox = document.getElementById('server');
const codeBox = document.getElementById('code');
let menuOpen = true;

const ui = {
  showMenu(text) {
    menuOpen = true;
    menu.classList.remove('hidden');
    message.classList.remove('busy');
    message.textContent = text || '';
    for (const b of form.querySelectorAll('button')) b.disabled = false;
  },
  hideMenu() { menuOpen = false; menu.classList.add('hidden'); },
};

// ---------------------------------------------------------------- start .NET
const { setModuleImports, getAssemblyExports, getConfig, runMain } = await dotnet.create();
setModuleImports('main.js', { gfx, ui, page: { isHttps: () => location.protocol === 'https:' } });
const exports = await getAssemblyExports(getConfig().mainAssemblyName);
const game = exports.WebClient.WebHost;
await runMain();

// Opened from this computer (Run: web client (local)): play against the local server unless told otherwise.
const isLocal = ['localhost', '127.0.0.1', '[::1]'].includes(location.hostname);
const serverKey = isLocal ? 'shapeshooter.server.local' : 'shapeshooter.server';
document.getElementById('title').textContent = game.GameName().toUpperCase();
nameBox.value = localStorage.getItem('shapeshooter.name') || '';
serverBox.value = localStorage.getItem(serverKey) || (isLocal ? game.LocalServer() : game.DefaultServer());
const savedShape = localStorage.getItem('shapeshooter.shape') || '0';
for (const r of form.querySelectorAll('input[name=shape]')) r.checked = r.value === savedShape;
document.getElementById('loading').classList.add('hidden');
ui.showMenu('');

async function start(mode) {
  if (mode === 'join' && codeBox.value.trim().length !== 4) { message.textContent = 'Codes have 4 letters.'; return; }
  const shape = form.querySelector('input[name=shape]:checked')?.value || '0';
  localStorage.setItem('shapeshooter.name', nameBox.value.trim());
  localStorage.setItem(serverKey, serverBox.value.trim());
  localStorage.setItem('shapeshooter.shape', shape);
  for (const b of form.querySelectorAll('button')) b.disabled = true;
  message.classList.add('busy');
  message.textContent = 'Connecting…';
  const code = mode === 'join' ? codeBox.value.trim() : mode === 'private' ? 'NEW' : '';
  const playMode = mode === 'join' || mode === 'private' ? 'play' : mode;
  const error = await game.Start(playMode, nameBox.value, Number(shape), code, serverBox.value);
  if (error) ui.showMenu(error);
}
form.addEventListener('submit', e => { e.preventDefault(); start('play'); });
for (const b of form.querySelectorAll('button[type=button]')) b.addEventListener('click', () => start(b.dataset.mode));

// ---------------------------------------------------------------- input
function touch(kind, e) {
  if (menuOpen || e.pointerType !== 'touch') return;
  game.Touch(kind, e.pointerId, e.clientX, e.clientY);
  e.preventDefault();
}
canvas.addEventListener('pointerdown', e => touch(0, e));
canvas.addEventListener('pointermove', e => touch(1, e));
canvas.addEventListener('pointerup', e => touch(2, e));
canvas.addEventListener('pointercancel', e => touch(3, e));
canvas.addEventListener('contextmenu', e => e.preventDefault());
const gameKeys = [' ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'];
addEventListener('keydown', e => {
  if (menuOpen || e.repeat) return;
  game.Key(e.key, true);
  if (gameKeys.includes(e.key)) e.preventDefault();
});
addEventListener('keyup', e => { if (!menuOpen) game.Key(e.key, false); });
addEventListener('blur', () => { for (const k of ['a', 'd', 'w', 's', 'j', ' ', 'k', 'l', 'z', 'x', 'i', 'c', 'u', 'v', 'Shift', 'r',
  'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']) game.Key(k, false); });

// ---------------------------------------------------------------- the frame loop
let last = performance.now();
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!menuOpen) {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    game.Frame(dt, innerWidth, innerHeight);
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
