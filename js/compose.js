// Desenha o conteúdo exatamente nos 384 pontos que a impressora vai queimar.
import { WIDTH } from './protocol.js';
import { toBits } from './raster.js';

const PAD = 6;
export const FONTS = {
  Redonda: '"Fredoka"', Limpa: '"Nunito"', 'À mão': '"Caveat"', Máquina: '"Space Mono"', Livro: '"Playfair Display"',
};

function makeCanvas(h) {
  const c = document.createElement('canvas');
  c.width = WIDTH; c.height = Math.max(1, Math.ceil(h));
  const g = c.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = '#000'; g.strokeStyle = '#000';
  g.textBaseline = 'middle';
  return [c, g];
}

function wrap(g, text, max) {
  const lines = [];
  for (const para of text.split('\n')) {
    let line = '';
    for (const word of para.split(' ')) {
      const next = line ? line + ' ' + word : word;
      if (g.measureText(next).width <= max) { line = next; continue; }
      if (line) lines.push(line);
      line = '';
      for (const ch of word) {          // palavra maior que o papel
        if (line && g.measureText(line + ch).width > max) { lines.push(line); line = ''; }
        line += ch;
      }
    }
    lines.push(line);
  }
  return lines;
}

const fontOf = s => `${s.bold ? 700 : 400} ${s.size}px ${FONTS[s.font]}`;

function text(s) {
  if (!s.text.trim()) return null;
  const [, m] = makeCanvas(1); m.font = fontOf(s);
  const lines = wrap(m, s.text, WIDTH - PAD * 2);
  const lh = s.size * 1.25;
  const [c, g] = makeCanvas(lines.length * lh + PAD * 2);
  g.font = fontOf(s); g.textAlign = s.align;
  const x = { left: PAD, center: WIDTH / 2, right: WIDTH - PAD }[s.align];
  lines.forEach((l, i) => g.fillText(l, x, PAD + lh * (i + 0.5)));
  if (s.invert) { g.globalCompositeOperation = 'difference'; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); }
  return c;
}

function list(s) {
  const items = s.items.split('\n').map(t => t.trim()).filter(Boolean);
  if (!items.length && !s.title.trim()) return null;
  const size = s.size, lh = size * 1.3, box = Math.round(size * 0.8), indent = box + 14;
  const [, m] = makeCanvas(1);
  m.font = `700 ${size + 8}px "Fredoka"`;
  const title = s.title.trim() ? wrap(m, s.title.trim(), WIDTH - PAD * 2) : [];
  const titleH = title.length ? title.length * (size + 8) * 1.25 + 18 : 0;
  m.font = `400 ${size}px "Nunito"`;
  const rows = items.map(t => wrap(m, t, WIDTH - PAD * 2 - indent));
  const [c, g] = makeCanvas(PAD * 2 + titleH + rows.reduce((n, r) => n + r.length * lh + 10, 0));
  let y = PAD;
  if (title.length) {
    g.font = `700 ${size + 8}px "Fredoka"`; g.textAlign = 'center';
    for (const l of title) { g.fillText(l, WIDTH / 2, y + (size + 8) * 0.62); y += (size + 8) * 1.25; }
    g.fillRect(PAD, y + 6, WIDTH - PAD * 2, 3); y += 18;
  }
  g.textAlign = 'left'; g.font = `400 ${size}px "Nunito"`; g.lineWidth = 3;
  for (const r of rows) {
    g.strokeRect(PAD + 2, y + (lh - box) / 2, box, box);
    for (const l of r) { g.fillText(l, PAD + indent, y + lh / 2); y += lh; }
    y += 10;
  }
  return c;
}

function photo(s) {
  const img = s.image;
  if (!img) return null;
  const turned = s.rotate % 180 !== 0;
  const sw = turned ? img.height : img.width, sh = turned ? img.width : img.height;
  const w = Math.round(WIDTH * s.scale / 100), h = Math.round(w * sh / sw);
  if (h > 4000) throw new Error('A foto ficou comprida demais. Gire ou diminua o tamanho.');
  const [c, g] = makeCanvas(h);
  g.save();
  g.translate(WIDTH / 2, h / 2); g.rotate(s.rotate * Math.PI / 180);
  const dw = turned ? h : w, dh = turned ? w : h;
  g.drawImage(img, -dw / 2, -dh / 2, dw, dh);
  g.restore();
  return c;
}

// Devolve { bits, canvas } em preto e branco puro, ou null se não há nada para imprimir.
export function compose(tab, state) {
  const s = state[tab];
  const src = { text, list, photo }[tab](s);
  if (!src) return null;
  const g = src.getContext('2d');
  const image = g.getImageData(0, 0, src.width, src.height);
  const d = image.data;
  const gray = new Float32Array(src.width * src.height);
  const k = tab === 'photo' ? (100 + s.contrast) / 100 : 1;
  const b = tab === 'photo' ? s.brightness * 1.27 : 0;
  for (let i = 0; i < gray.length; i++) {
    const v = d[i * 4] * 0.299 + d[i * 4 + 1] * 0.587 + d[i * 4 + 2] * 0.114;
    gray[i] = Math.min(255, Math.max(0, (v - 128) * k + 128 + b));
  }
  const bits = toBits(gray, src.width, src.height, tab === 'photo' ? s.mode : 'solid');
  for (let i = 0; i < bits.length; i++) {
    d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = bits[i] ? 0 : 255;
    d[i * 4 + 3] = 255;
  }
  g.putImageData(image, 0, 0);
  return { bits, canvas: src };
}
