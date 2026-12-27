import { buildJob } from './protocol.js';
import { Printer } from './printer.js';
import { compose, FONTS } from './compose.js';

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];

const state = {
  text: { text: 'Oi! Eu sou a gatinha.', font: 'Redonda', size: 44, align: 'center', bold: true, invert: false },
  photo: { image: null, mode: 'dots', brightness: 10, contrast: 15, scale: 100, rotate: 0 },
  list: { title: '', items: '', size: 30 },
  print: { energy: '16384', copies: 1 },
};
try {
  const saved = JSON.parse(localStorage.getItem('gatinha') || '{}');
  for (const k of ['text', 'list', 'print']) Object.assign(state[k], saved[k]);
} catch { /* sem rascunho salvo */ }

const printer = new Printer();
let tab = 'text', current = null, stage = null, busy = false;

function status(message, error = false) {
  $('#status').textContent = message;
  $('#status').classList.toggle('error', error);
}

function render() {
  try { current = compose(tab, state); status(''); }
  catch (err) { current = null; status(err.message, true); }
  const roll = $('.roll');
  roll.replaceChildren(...(current ? [current.canvas] : []));
  stage?.setPaper(current?.canvas);
  $('#measure').textContent = current
    ? `Vai gastar ${((current.canvas.height + 128) / 80).toFixed(1).replace('.', ',')} cm de papel`
    : tab === 'photo' ? 'Escolha uma foto para ver a prévia' : 'Escreva algo para ver a prévia';
  $('#print').disabled = busy || !current;
}

let pending = 0;
function changed() {
  cancelAnimationFrame(pending);
  pending = requestAnimationFrame(async () => {
    // garante que a fonte escolhida já carregou antes de desenhar
    const f = FONTS[state.text.font];
    await Promise.all([`400 30px ${f}`, `700 30px ${f}`, '400 30px "Nunito"', '700 30px "Fredoka"']
      .map(x => document.fonts.load(x))).catch(() => {});
    render();
    localStorage.setItem('gatinha', JSON.stringify({ text: state.text, list: state.list, print: state.print }));
  });
}

for (const name of Object.keys(FONTS)) {
  const b = document.createElement('button');
  b.dataset.value = name; b.textContent = name; b.style.fontFamily = FONTS[name];
  $('[data-choice="text.font"]').append(b);
}

for (const el of $$('[data-bind]')) {
  const [group, key] = el.dataset.bind.split('.');
  if (el.type === 'checkbox') el.checked = state[group][key]; else el.value = state[group][key];
  el.addEventListener('input', () => {
    state[group][key] = el.type === 'checkbox' ? el.checked : el.type === 'range' || el.type === 'number' ? Number(el.value) : el.value;
    changed();
  });
}

for (const box of $$('[data-choice]')) {
  const [group, key] = box.dataset.choice.split('.');
  const paint = () => [...box.children].forEach(b => b.setAttribute('aria-pressed', b.dataset.value === String(state[group][key])));
  box.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    state[group][key] = b.dataset.value; paint(); changed();
  });
  paint();
}

for (const b of $$('[data-tab]')) b.addEventListener('click', () => {
  tab = b.dataset.tab;
  $$('[data-tab]').forEach(x => x.setAttribute('aria-selected', x === b));
  $$('[data-pane]').forEach(p => p.hidden = p.dataset.pane !== tab);
  changed();
});

function showView(view) {
  $$('[data-view]').forEach(b => b.setAttribute('aria-pressed', b.dataset.view === view));
  $('#view3d').hidden = view !== '3d';
  $('#viewflat').hidden = view !== 'flat';
}
$$('[data-view]').forEach(b => b.addEventListener('click', () => showView(b.dataset.view)));

async function loadPhoto(file) {
  if (!file?.type.startsWith('image/')) return;
  try {
    state.photo.image = await createImageBitmap(file);
    state.photo.rotate = 0;
    $('[data-tab="photo"]').click();
  } catch { status('Não consegui abrir essa imagem. Tente JPG ou PNG.', true); }
}
$('#file').addEventListener('change', e => loadPhoto(e.target.files[0]));
$('#rotate').addEventListener('click', () => { state.photo.rotate = (state.photo.rotate + 90) % 360; changed(); });
addEventListener('paste', e => loadPhoto([...e.clipboardData.files][0]));
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => { e.preventDefault(); loadPhoto(e.dataTransfer.files[0]); });

function paintConnection() {
  $('#connect').classList.toggle('on', printer.connected);
  $('#connect').textContent = printer.connected ? `${printer.device.name} conectada` : 'Conectar impressora';
}
printer.addEventListener('change', paintConnection);

async function connect() {
  status('Procurando a impressora…');
  try { await printer.connect(); status('Conectada.'); return true; }
  catch (err) {
    status(err.name === 'NotFoundError' ? 'Nenhuma impressora escolhida. Ligue a gatinha e feche o app Fun Print.' : err.message, true);
    return false;
  }
}
$('#connect').addEventListener('click', () => printer.connected ? printer.disconnect() : connect());

$('#print').addEventListener('click', async () => {
  if (busy || !current) return;
  if (!printer.connected) { if (await connect()) status('Conectada. Toque em Imprimir de novo.'); return; }
  busy = true; $('#print').disabled = true;
  const job = buildJob(current.bits, { energy: Number(state.print.energy) });
  const copies = Math.min(20, Math.max(1, Math.round(state.print.copies) || 1));
  try {
    for (let i = 0; i < copies; i++) {
      status(copies > 1 ? `Imprimindo cópia ${i + 1} de ${copies}…` : 'Imprimindo…');
      await printer.send(job, t => stage?.setProgress(t));
    }
    status('Pronto. Pode rasgar o papel.');
  } catch (err) { status(err.message, true); }
  finally { busy = false; $('#print').disabled = !current; stage?.setProgress(1); }
});

changed();
import('./stage3d.js')
  .then(m => { stage = m.createStage($('#view3d')); stage.setPaper(current?.canvas); })
  .catch(() => { showView('flat'); $('[data-view="3d"]').disabled = true; });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(() => {});
