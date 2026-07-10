/* ===== Banner LED — lógica ===== */
'use strict';

/* ---------- Estado ---------- */
const LS_STATE = 'ledbanner.state.v1';
const LS_SAVED = 'ledbanner.saved.v1';

const DEFAULTS = {
  text: 'HOLA MUNDO 👋',
  upper: true,
  colorMode: 'solid',      // solid | gradient | rainbow
  color: '#00ff88',
  color2: '#00a2ff',
  bg: '#000000',
  font: 'sans',            // sans | mono | serif | narrow
  shape: 'circle',         // circle | square | rounded
  size: 6,                 // 1..10  → nº de filas de LEDs
  gap: 18,                 // 0..50  % de separación entre píxeles
  glow: 55,                // 0..100 intensidad del resplandor
  grid: true,              // LEDs apagados visibles
  dir: 'left',             // left | right | up | down | static
  speed: 45,               // 1..100
  blink: false,
  strobe: false,
  mirror: false,
  flip: false,
};
const STATE_KEYS = Object.keys(DEFAULTS);

let state = { ...DEFAULTS };

const FONTS = {
  sans:   px => `900 ${px}px system-ui, -apple-system, 'Segoe UI', Arial, sans-serif`,
  mono:   px => `bold ${px}px 'Courier New', Courier, monospace`,
  serif:  px => `900 ${px}px Georgia, 'Times New Roman', serif`,
  narrow: px => `900 ${px}px 'Arial Narrow', 'Helvetica Condensed', Arial, sans-serif`,
};

const SWATCH_TEXT = ['#00ff88', '#ff3b30', '#ffcc00', '#00a2ff', '#ff2d95', '#b45cff', '#ff7a00', '#ffffff'];
const SWATCH_BG   = ['#000000', '#0a0e2a', '#1a0505', '#031a10', '#14001f', '#101010'];

const PRESETS = [
  { label: '🎉 Cumpleaños', patch: { text: '¡FELIZ CUMPLEAÑOS! 🎂🎉', colorMode: 'rainbow', dir: 'left', blink: false } },
  { label: '❤️ Te quiero',  patch: { text: 'TE QUIERO ❤️', colorMode: 'solid', color: '#ff2d95', dir: 'left' } },
  { label: '🚕 Taxi',       patch: { text: 'TAXI 🚕 LIBRE', colorMode: 'solid', color: '#ffcc00', dir: 'static', blink: true } },
  { label: '⚽ ¡Gol!',      patch: { text: '¡GOOOOL! ⚽🔥', colorMode: 'gradient', color: '#00ff88', color2: '#ffffff', dir: 'left', speed: 70 } },
  { label: '👋 Bienvenida', patch: { text: '¡BIENVENIDOS! 👋', colorMode: 'gradient', color: '#00a2ff', color2: '#b45cff', dir: 'left' } },
  { label: '🆘 Auxilio',    patch: { text: 'S.O.S. AYUDA', colorMode: 'solid', color: '#ff3b30', dir: 'static', blink: true, speed: 80 } },
];

/* ---------- Utilidades ---------- */
const $ = sel => document.querySelector(sel);
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

let toastTimer;
function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2400);
}

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function b64urlEncode(str) {
  const b = btoa(unescape(encodeURIComponent(str)));
  return b.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function b64urlDecode(str) {
  const b = str.replace(/-/g, '+').replace(/_/g, '/');
  return decodeURIComponent(escape(atob(b)));
}

let persistTimer;
function persist() {
  clearTimeout(persistTimer);
  persistTimer = setTimeout(() => {
    try { localStorage.setItem(LS_STATE, JSON.stringify(state)); } catch {}
  }, 250);
}

function sanitizeState(obj) {
  const out = {};
  for (const k of STATE_KEYS) {
    if (!(k in obj)) continue;
    const v = obj[k];
    if (typeof DEFAULTS[k] === 'number') { const n = Number(v); if (Number.isFinite(n)) out[k] = n; }
    else if (typeof DEFAULTS[k] === 'boolean') out[k] = !!v;
    else if (typeof v === 'string') out[k] = v.slice(0, 500);
  }
  return out;
}

/* ---------- Rasterizado del texto a rejilla LED ---------- */
const ROWS_BY_SIZE = [44, 40, 36, 32, 28, 24, 20, 17, 14, 12, 10]; // índice = size (1..10)
const rowsFor = () => ROWS_BY_SIZE[clamp(state.size, 1, 10)];

let grid = null; // { w, h, cells: Uint32Array (RGBA empaquetado), mono: Uint8Array }
let gridKey = '';

function buildGrid() {
  const rows = rowsFor();
  let text = (state.text || '').trim() || 'LED';
  if (state.upper) text = text.toUpperCase();
  text = text.replace(/\s*\n\s*/g, '  ');

  const key = [text, state.font, rows].join('');
  if (key === gridKey && grid) return;
  gridKey = key;

  const c = document.createElement('canvas');
  const ctx = c.getContext('2d', { willReadFrequently: true });
  const fpx = Math.round(rows * 0.86);
  const font = FONTS[state.font] || FONTS.sans;
  ctx.font = font(fpx);
  const w = clamp(Math.ceil(ctx.measureText(text).width) + 4, 4, 4096);
  c.width = w; c.height = rows;
  ctx.font = font(fpx);
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff';
  ctx.fillText(text, 2, Math.round(rows / 2) + rows * 0.03);

  const data = ctx.getImageData(0, 0, w, rows).data;
  const cells = new Uint32Array(w * rows);
  const mono = new Uint8Array(w * rows);
  for (let i = 0; i < w * rows; i++) {
    const r = data[i * 4], g = data[i * 4 + 1], b = data[i * 4 + 2], a = data[i * 4 + 3];
    cells[i] = (r << 24 >>> 0) | (g << 16) | (b << 8) | a;
    // Un píxel "monocromo" proviene del texto blanco; uno con color, de un emoji.
    mono[i] = (Math.max(r, g, b) - Math.min(r, g, b)) < 40 ? 1 : 0;
  }
  grid = { w, h: rows, cells, mono };
}

/* ---------- Renderizador ---------- */
class LedRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.frame = document.createElement('canvas');
    this.fctx = this.frame.getContext('2d');
    this.glowC = document.createElement('canvas');
    this.gctx = this.glowC.getContext('2d');
    this.dots = document.createElement('canvas'); // capa de LEDs apagados
    this.dotsKey = '';
    this.W = 0; this.H = 0;
  }

  resize() {
    const dpr = clamp(window.devicePixelRatio || 1, 1, 2);
    const w = Math.round(this.canvas.clientWidth * dpr);
    const h = Math.round(this.canvas.clientHeight * dpr);
    if (!w || !h) return false;
    if (w !== this.W || h !== this.H) {
      this.W = this.canvas.width = this.frame.width = w;
      this.H = this.canvas.height = this.frame.height = h;
      this.glowC.width = Math.max(1, w >> 3);
      this.glowC.height = Math.max(1, h >> 3);
      this.dotsKey = '';
    }
    return true;
  }

  buildDots(cell, rows, cols) {
    const key = [this.W, this.H, cell, state.gap, state.shape].join(',');
    if (key === this.dotsKey) return;
    this.dotsKey = key;
    const d = this.dots;
    d.width = this.W; d.height = this.H;
    const dctx = d.getContext('2d');
    dctx.fillStyle = 'rgba(255,255,255,0.055)';
    const r = this.dotRadius(cell);
    for (let row = 0; row < rows; row++)
      for (let col = 0; col < cols; col++)
        this.dot(dctx, col * cell + cell / 2, row * cell + cell / 2, r);
  }

  dotRadius(cell) {
    return Math.max(0.5, (cell * (1 - state.gap / 100)) / 2);
  }

  dot(ctx, cx, cy, r) {
    if (state.shape === 'square') {
      ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
    } else if (state.shape === 'rounded') {
      ctx.beginPath();
      ctx.roundRect(cx - r, cy - r, r * 2, r * 2, r * 0.55);
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, 6.2832);
      ctx.fill();
    }
  }

  draw(tMs) {
    if (!this.resize() || !grid) return;
    const { W, H, ctx, fctx } = this;
    // La celda se basa en el lado menor: en vertical el texto queda como
    // una banda centrada en lugar de ocupar toda la altura.
    const cell = Math.min(W, H) / rowsFor();
    const rows = Math.ceil(H / cell);
    const cols = Math.ceil(W / cell);
    const t = tMs / 1000;

    // Desplazamiento según dirección (en celdas enteras, como un panel real)
    const cps = 2 + state.speed * 0.42; // celdas por segundo
    let ocol, orow;
    const centeredCol = Math.round((cols - grid.w) / 2);
    const centeredRow = Math.round((rows - grid.h) / 2);
    switch (state.dir) {
      case 'left':  ocol = cols - Math.floor((t * cps) % (cols + grid.w)); orow = centeredRow; break;
      case 'right': ocol = Math.floor((t * cps) % (cols + grid.w)) - grid.w; orow = centeredRow; break;
      case 'up':    ocol = centeredCol; orow = rows - Math.floor((t * cps) % (rows + grid.h)); break;
      case 'down':  ocol = centeredCol; orow = Math.floor((t * cps) % (rows + grid.h)) - grid.h; break;
      default:      ocol = centeredCol; orow = centeredRow;
    }

    // Parpadeo: ciclo ~1.6 Hz modulado por velocidad
    const blinkOn = !state.blink || ((t * (0.8 + state.speed * 0.02)) % 1) < 0.62;

    // Capa de puntos encendidos
    fctx.clearRect(0, 0, W, H);
    if (blinkOn) {
      const r = this.dotRadius(cell);
      const [r1, g1, b1] = hexToRgb(state.color);
      const [r2, g2, b2] = hexToRgb(state.color2);
      // Colores precalculados por columna (arcoíris) o por fila (degradado)
      let colStyle = null, rowStyle = null;
      if (state.colorMode === 'rainbow') {
        colStyle = new Array(cols);
        for (let c = 0; c < cols; c++)
          colStyle[c] = `hsl(${((c * 300) / cols + t * 55) % 360},100%,60%)`;
      } else if (state.colorMode === 'gradient') {
        rowStyle = new Array(grid.h);
        for (let rr = 0; rr < grid.h; rr++) {
          const f = grid.h > 1 ? rr / (grid.h - 1) : 0;
          rowStyle[rr] = `rgb(${Math.round(r1 + (r2 - r1) * f)},${Math.round(g1 + (g2 - g1) * f)},${Math.round(b1 + (b2 - b1) * f)})`;
        }
      }
      for (let row = 0; row < rows; row++) {
        const gy = row - orow;
        if (gy < 0 || gy >= grid.h) continue;
        const base = gy * grid.w;
        for (let col = 0; col < cols; col++) {
          const gx = col - ocol;
          if (gx < 0 || gx >= grid.w) continue;
          const px = grid.cells[base + gx];
          const a = (px & 255) / 255;
          if (a < 0.18) continue;
          if (grid.mono[base + gx]) {
            fctx.fillStyle = colStyle ? colStyle[col] : (rowStyle ? rowStyle[gy] : state.color);
          } else {
            fctx.fillStyle = `rgb(${(px >>> 24) & 255},${(px >>> 16) & 255},${(px >>> 8) & 255})`;
          }
          this.dot(fctx, col * cell + cell / 2, row * cell + cell / 2, r * (0.55 + 0.45 * a));
        }
      }
    }

    // Fondo (con estrobo opcional)
    const strobeOn = state.strobe && ((t * 7) % 1) < 0.45;
    ctx.fillStyle = strobeOn ? '#ffffff' : state.bg;
    ctx.fillRect(0, 0, W, H);
    if (state.grid && !strobeOn) {
      this.buildDots(cell, rows, cols);
      ctx.drawImage(this.dots, 0, 0);
    }

    // Composición con espejo / giro
    ctx.save();
    if (state.mirror) { ctx.translate(W, 0); ctx.scale(-1, 1); }
    if (state.flip)   { ctx.translate(W, H); ctx.rotate(Math.PI); }
    if (state.glow > 0) {
      const g = this.gctx, gc = this.glowC;
      g.clearRect(0, 0, gc.width, gc.height);
      g.drawImage(this.frame, 0, 0, gc.width, gc.height);
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = state.glow / 100;
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(gc, 0, 0, W, H);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.drawImage(this.frame, 0, 0);
    ctx.restore();
  }
}

/* ---------- Bucle de animación ---------- */
const previewR = new LedRenderer($('#preview'));
const screenR = new LedRenderer($('#screen'));
let displaying = false;
let paused = false;
let animMs = 0;
let lastTs = 0;

function loop(ts) {
  const dt = lastTs ? Math.min(ts - lastTs, 100) : 16;
  lastTs = ts;
  if (!paused) animMs += dt;
  buildGrid();
  if (displaying) screenR.draw(animMs);
  else previewR.draw(animMs);
  requestAnimationFrame(loop);
}

/* ---------- Modo pantalla completa ---------- */
const display = $('#display');
const overlay = $('#overlay');
let overlayTimer = null;
let wakeLock = null;

async function acquireWakeLock() {
  try { wakeLock = await navigator.wakeLock.request('screen'); } catch {}
}
document.addEventListener('visibilitychange', () => {
  if (displaying && document.visibilityState === 'visible') acquireWakeLock();
});

async function enterDisplay() {
  displaying = true;
  display.hidden = false;
  paused = false;
  updatePauseBtn();
  try { await display.requestFullscreen({ navigationUI: 'hide' }); } catch {}
  try { await screen.orientation.lock('landscape'); } catch {}
  acquireWakeLock();
  showOverlay();
}

function exitDisplay() {
  displaying = false;
  display.hidden = true;
  if (wakeLock) { wakeLock.release().catch(() => {}); wakeLock = null; }
  try { screen.orientation.unlock(); } catch {}
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
}

document.addEventListener('fullscreenchange', () => {
  if (!document.fullscreenElement && displaying) exitDisplay();
});

function showOverlay() {
  overlay.classList.remove('hide');
  clearTimeout(overlayTimer);
  overlayTimer = setTimeout(() => overlay.classList.add('hide'), 3000);
}

function updatePauseBtn() {
  $('#btnPause').textContent = paused ? '▶' : '⏸';
}

// Un toque: mostrar controles · Doble toque: pausar
let lastTap = 0;
display.addEventListener('pointerdown', e => {
  if (e.target.closest('.btn')) return;
  const now = Date.now();
  if (now - lastTap < 320) {
    paused = !paused;
    updatePauseBtn();
    toast(paused ? 'Pausado' : 'Reproduciendo');
  }
  lastTap = now;
  showOverlay();
});

$('#btnExit').addEventListener('click', exitDisplay);
$('#btnPause').addEventListener('click', () => { paused = !paused; updatePauseBtn(); showOverlay(); });
$('#btnSlower').addEventListener('click', () => { setState('speed', clamp(state.speed - 10, 1, 100)); syncControls(); toast(`Velocidad ${state.speed}`); showOverlay(); });
$('#btnFaster').addEventListener('click', () => { setState('speed', clamp(state.speed + 10, 1, 100)); syncControls(); toast(`Velocidad ${state.speed}`); showOverlay(); });

document.addEventListener('keydown', e => {
  if (!displaying) return;
  if (e.key === ' ') { e.preventDefault(); paused = !paused; updatePauseBtn(); }
  else if (e.key === 'Escape') exitDisplay();
  else if (e.key === 'ArrowUp') { setState('speed', clamp(state.speed + 5, 1, 100)); syncControls(); }
  else if (e.key === 'ArrowDown') { setState('speed', clamp(state.speed - 5, 1, 100)); syncControls(); }
});

/* ---------- Controles ---------- */
function setState(key, val) {
  state[key] = val;
  persist();
  $('#qrBox').hidden = true;
}

function bindSeg(sel, key) {
  const seg = $(sel);
  seg.addEventListener('click', e => {
    const btn = e.target.closest('button[data-v]');
    if (!btn) return;
    setState(key, btn.dataset.v);
    [...seg.children].forEach(b => b.classList.toggle('on', b === btn));
    if (key === 'colorMode') updateColorRows();
  });
}

function bindRange(sel, key, outSel, fmt) {
  const el = $(sel), out = $(outSel);
  el.addEventListener('input', () => {
    setState(key, Number(el.value));
    out.textContent = fmt(state[key]);
  });
}

function bindCheck(sel, key) {
  $(sel).addEventListener('change', e => setState(key, e.target.checked));
}

function buildSwatches(rootSel, colors, key) {
  const root = $(rootSel);
  root.innerHTML = '';
  for (const c of colors) {
    const b = document.createElement('button');
    b.className = 'swatch';
    b.style.background = c;
    b.dataset.c = c;
    b.title = c;
    b.addEventListener('click', () => { setState(key, c); markSwatch(root, c); });
    root.appendChild(b);
  }
  const custom = document.createElement('input');
  custom.type = 'color';
  custom.className = 'swatch';
  custom.title = 'Color personalizado';
  custom.value = state[key];
  custom.addEventListener('input', () => { setState(key, custom.value); markSwatch(root, custom.value); });
  root.appendChild(custom);
}

function markSwatch(root, color) {
  [...root.querySelectorAll('.swatch')].forEach(s =>
    s.classList.toggle('on', s.dataset.c === color));
}

function updateColorRows() {
  $('#rowColor1').hidden = state.colorMode === 'rainbow';
  $('#rowColor2').hidden = state.colorMode !== 'gradient';
}

function markSeg(sel, val) {
  [...$(sel).children].forEach(b => b.classList.toggle('on', b.dataset.v === val));
}

const fmtPlain = v => String(v);
const fmtPct = v => v + '%';

function syncControls() {
  $('#inpText').value = state.text;
  $('#chkUpper').checked = state.upper;
  markSeg('#segColorMode', state.colorMode);
  markSeg('#segDir', state.dir);
  $('#selFont').value = state.font;
  $('#selShape').value = state.shape;
  $('#rngSize').value = state.size;   $('#outSize').textContent = fmtPlain(state.size);
  $('#rngGap').value = state.gap;     $('#outGap').textContent = fmtPct(state.gap);
  $('#rngGlow').value = state.glow;   $('#outGlow').textContent = fmtPct(state.glow);
  $('#rngSpeed').value = state.speed; $('#outSpeed').textContent = fmtPlain(state.speed);
  $('#chkGrid').checked = state.grid;
  $('#chkBlink').checked = state.blink;
  $('#chkStrobe').checked = state.strobe;
  $('#chkMirror').checked = state.mirror;
  $('#chkFlip').checked = state.flip;
  markSwatch($('#swText'), state.color);
  markSwatch($('#swText2'), state.color2);
  markSwatch($('#swBg'), state.bg);
  updateColorRows();
}

function initControls() {
  $('#inpText').addEventListener('input', e => setState('text', e.target.value));
  bindCheck('#chkUpper', 'upper');
  bindSeg('#segColorMode', 'colorMode');
  bindSeg('#segDir', 'dir');
  $('#selFont').addEventListener('change', e => setState('font', e.target.value));
  $('#selShape').addEventListener('change', e => setState('shape', e.target.value));
  bindRange('#rngSize', 'size', '#outSize', fmtPlain);
  bindRange('#rngGap', 'gap', '#outGap', fmtPct);
  bindRange('#rngGlow', 'glow', '#outGlow', fmtPct);
  bindRange('#rngSpeed', 'speed', '#outSpeed', fmtPlain);
  bindCheck('#chkGrid', 'grid');
  bindCheck('#chkBlink', 'blink');
  bindCheck('#chkStrobe', 'strobe');
  bindCheck('#chkMirror', 'mirror');
  bindCheck('#chkFlip', 'flip');

  buildSwatches('#swText', SWATCH_TEXT, 'color');
  buildSwatches('#swText2', SWATCH_TEXT, 'color2');
  buildSwatches('#swBg', SWATCH_BG, 'bg');

  $('#emojiRow').addEventListener('click', e => {
    const b = e.target.closest('.emoji');
    if (!b) return;
    const inp = $('#inpText');
    inp.value += (inp.value && !inp.value.endsWith(' ') ? ' ' : '') + b.textContent;
    setState('text', inp.value);
  });

  const presetRow = $('#presetRow');
  for (const p of PRESETS) {
    const b = document.createElement('button');
    b.className = 'chip';
    b.textContent = p.label;
    b.addEventListener('click', () => {
      Object.assign(state, p.patch);
      persist();
      syncControls();
      toast('Plantilla aplicada');
    });
    presetRow.appendChild(b);
  }

  $('#btnPlay').addEventListener('click', enterDisplay);
}

/* ---------- Mensajes guardados ---------- */
function getSaved() {
  try { return JSON.parse(localStorage.getItem(LS_SAVED)) || []; } catch { return []; }
}
function setSaved(list) {
  try { localStorage.setItem(LS_SAVED, JSON.stringify(list)); } catch {}
  renderSaved();
}

function renderSaved() {
  const list = getSaved();
  const ul = $('#savedList');
  ul.innerHTML = '';
  $('#savedEmpty').hidden = list.length > 0;
  for (const item of list) {
    const li = document.createElement('li');
    const dot = document.createElement('span');
    dot.className = 'saved-dot';
    dot.style.background = item.s.colorMode === 'rainbow'
      ? 'linear-gradient(90deg,#f00,#ff0,#0f0,#0ff,#00f,#f0f)'
      : item.s.color;
    const load = document.createElement('button');
    load.className = 'saved-load';
    load.textContent = item.s.text;
    load.title = 'Cargar este mensaje';
    load.addEventListener('click', () => {
      state = { ...DEFAULTS, ...sanitizeState(item.s) };
      persist();
      syncControls();
      toast('Mensaje cargado');
    });
    const del = document.createElement('button');
    del.className = 'saved-del';
    del.textContent = '🗑';
    del.title = 'Eliminar';
    del.addEventListener('click', () => setSaved(getSaved().filter(x => x.id !== item.id)));
    li.append(dot, load, del);
    ul.appendChild(li);
  }
}

function initSaved() {
  $('#btnSave').addEventListener('click', () => {
    const list = getSaved();
    list.unshift({ id: Date.now(), s: { ...state } });
    setSaved(list.slice(0, 50));
    toast('Mensaje guardado 💾');
  });
  renderSaved();
}

/* ---------- Compartir ---------- */
function shareUrl() {
  const base = location.origin + location.pathname;
  return base + '#s=' + b64urlEncode(JSON.stringify(state));
}

function initShare() {
  $('#btnCopy').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(shareUrl());
      toast('Enlace copiado 📋');
    } catch {
      prompt('Copia el enlace:', shareUrl());
    }
  });

  const btnShare = $('#btnShare');
  if (navigator.share) {
    btnShare.addEventListener('click', () =>
      navigator.share({ title: 'Banner LED', text: state.text, url: shareUrl() }).catch(() => {}));
  } else {
    btnShare.disabled = true;
    btnShare.style.opacity = 0.5;
  }

  $('#btnQr').addEventListener('click', () => {
    const box = $('#qrBox');
    if (!box.hidden) { box.hidden = true; return; }
    try {
      const qr = qrcode(0, 'M');
      qr.addData(shareUrl());
      qr.make();
      const n = qr.getModuleCount();
      const cvs = $('#qrCanvas');
      const scale = Math.floor(256 / (n + 8)) || 1;
      const size = scale * (n + 8);
      cvs.width = cvs.height = size;
      const ctx = cvs.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, size, size);
      ctx.fillStyle = '#000';
      for (let r = 0; r < n; r++)
        for (let c = 0; c < n; c++)
          if (qr.isDark(r, c)) ctx.fillRect((c + 4) * scale, (r + 4) * scale, scale, scale);
      box.hidden = false;
    } catch (err) {
      toast('El mensaje es demasiado largo para un QR');
    }
  });
}

function loadFromHash() {
  const m = location.hash.match(/#s=([A-Za-z0-9\-_]+)/);
  if (!m) return false;
  try {
    const incoming = sanitizeState(JSON.parse(b64urlDecode(m[1])));
    state = { ...DEFAULTS, ...incoming };
    history.replaceState(null, '', location.pathname + location.search);
    toast('Banner compartido cargado ✨');
    return true;
  } catch { return false; }
}

/* ---------- Dictado por voz ---------- */
function initVoice() {
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  const btn = $('#btnVoice');
  if (!SR) {
    btn.disabled = true;
    btn.style.opacity = 0.5;
    btn.title = 'Dictado no disponible en este navegador';
    return;
  }
  let rec = null;
  btn.addEventListener('click', () => {
    if (rec) { rec.stop(); return; }
    rec = new SR();
    rec.lang = 'es-ES';
    rec.interimResults = false;
    rec.continuous = false;
    btn.classList.add('rec');
    toast('Escuchando… 🎤');
    rec.onresult = e => {
      const txt = e.results[0][0].transcript;
      const inp = $('#inpText');
      inp.value = (inp.value ? inp.value + ' ' : '') + txt;
      setState('text', inp.value);
    };
    rec.onend = () => { btn.classList.remove('rec'); rec = null; };
    rec.onerror = () => { toast('No se pudo reconocer la voz'); };
    rec.start();
  });
}

/* ---------- Instalación PWA ---------- */
function initInstall() {
  const btn = $('#btnInstall');
  let deferred = null;
  window.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    deferred = e;
    btn.hidden = false;
  });
  btn.addEventListener('click', async () => {
    if (deferred) {
      deferred.prompt();
      await deferred.userChoice;
      deferred = null;
      btn.hidden = true;
    }
  });
  window.addEventListener('appinstalled', () => {
    btn.hidden = true;
    toast('¡App instalada! 🎉');
  });
  // Sugerencia para iOS (sin beforeinstallprompt)
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  if (isIOS && !standalone) {
    btn.hidden = false;
    btn.addEventListener('click', () =>
      toast('En Safari: Compartir → «Añadir a pantalla de inicio»'), { once: true });
  }
}

/* ---------- Arranque ---------- */
function init() {
  try {
    const saved = JSON.parse(localStorage.getItem(LS_STATE));
    if (saved) state = { ...DEFAULTS, ...sanitizeState(saved) };
  } catch {}
  loadFromHash();

  initControls();
  syncControls();
  initSaved();
  initShare();
  initVoice();
  initInstall();

  requestAnimationFrame(loop);

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('sw.js').catch(() => {});
  }
}

init();
