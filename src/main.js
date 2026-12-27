import '@fontsource/fredoka/400.css';
import '@fontsource/fredoka/700.css';
import '@fontsource/nunito/400.css';
import '@fontsource/nunito/700.css';
import '@fontsource/caveat/400.css';
import '@fontsource/caveat/700.css';
import '@fontsource/space-mono/400.css';
import '@fontsource/space-mono/700.css';
import '@fontsource/playfair-display/400.css';
import '@fontsource/playfair-display/700.css';
import './style.css';
import { buildJob } from './protocol.js';
import { createPrinter, native } from './printer.js';
import { compose, FONTS } from './compose.js';

const $ = s => document.querySelector(s);
const $$ = s => [...document.querySelectorAll(s)];
const TABS = ['text', 'photo', 'list'];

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

const printer = createPrinter();
let tab = 'text', current = null, stage = null, busy = false, connecting = false, moodTimer = 0;

function status(message, error = false) {
  $('#status').textContent = message;
  $('#status').classList.toggle('error', error);
}

const restingMood = () => (printer.connected ? 'awake' : 'sleep');

function paintButtons() {
  const button = $('#print');
  button.disabled = busy || !current;
  button.classList.toggle('busy', busy);
  button.querySelector('span').textContent = busy ? 'Imprimindo' : 'Imprimir';
}

function render() {
  try { current = compose(tab, state); if (!busy) status(''); }
  catch (err) { current = null; status(err.message, true); }
  $('.roll').replaceChildren(...(current ? [current.canvas] : []));
  stage?.setPaper(current?.canvas);
  $('#measure').textContent = current
    ? `${((current.canvas.height + 128) / 80).toFixed(1).replace('.', ',')} cm de papel`
    : tab === 'photo' ? 'Escolha uma foto para ver a prévia' : 'Escreva algo para ver a prévia';
  paintButtons();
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
  const readout = el.type === 'range' ? el.nextElementSibling : null;
  if (el.type === 'checkbox') el.checked = state[group][key]; else el.value = state[group][key];
  if (readout) readout.value = el.value;
  el.addEventListener('input', () => {
    state[group][key] = el.type === 'checkbox' ? el.checked : el.type === 'range' ? Number(el.value) : el.value;
    if (readout) readout.value = el.value;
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

function setCopies(n) {
  state.print.copies = Math.min(20, Math.max(1, Math.round(n) || 1));
  $('#copies').value = state.print.copies;
}
setCopies(state.print.copies);
$$('[data-step]').forEach(b => b.addEventListener('click', () => { setCopies(state.print.copies + Number(b.dataset.step)); changed(); }));

function showTab(next) {
  tab = next;
  $('.tabs').style.setProperty('--tab', TABS.indexOf(tab));
  $$('[data-tab]').forEach(x => x.setAttribute('aria-selected', x.dataset.tab === tab));
  $$('[data-pane]').forEach(p => p.hidden = p.dataset.pane !== tab);
  changed();
}
$$('[data-tab]').forEach(b => b.addEventListener('click', () => showTab(b.dataset.tab)));

function showView(view) {
  $$('[data-view]').forEach(b => b.setAttribute('aria-pressed', b.dataset.view === view));
  $('#view3d').classList.toggle('off', view !== '3d');
  $('#viewflat').classList.toggle('off', view !== 'flat');
}
showView('3d');
$$('[data-view]').forEach(b => b.addEventListener('click', () => showView(b.dataset.view)));

async function loadPhoto(file) {
  if (!file?.type.startsWith('image/')) return;
  try {
    state.photo.image = await createImageBitmap(file);
    state.photo.rotate = 0;
    showTab('photo');
  } catch { status('Não consegui abrir essa imagem. Tente JPG ou PNG.', true); }
}
$('#file').addEventListener('change', e => loadPhoto(e.target.files[0]));
$('#rotate').addEventListener('click', () => { state.photo.rotate = (state.photo.rotate + 90) % 360; changed(); });
addEventListener('paste', e => loadPhoto([...e.clipboardData.files][0]));
addEventListener('dragover', e => { e.preventDefault(); document.body.classList.add('dragging'); });
addEventListener('dragleave', e => { if (!e.relatedTarget) document.body.classList.remove('dragging'); });
addEventListener('drop', e => { e.preventDefault(); document.body.classList.remove('dragging'); loadPhoto(e.dataTransfer.files[0]); });

function paintConnection() {
  const on = printer.connected;
  $('#connect').dataset.state = connecting ? 'busy' : on ? 'on' : 'off';
  $('#connect span').textContent = connecting ? 'Procurando' : on ? printer.name : 'Conectar';
  $('#connect').title = on ? 'Clique para desconectar' : 'Conectar à impressora';
  if (!busy) stage?.setMood(restingMood());
}
printer.addEventListener('change', paintConnection);

async function connect(quiet = false) {
  if (connecting) return false;
  connecting = true; paintConnection(); status('');
  try { await printer.connect(); return true; }
  catch (err) {
    if (!quiet) status(err.message ?? String(err), true);
    return false;
  } finally { connecting = false; paintConnection(); }
}
$('#connect').addEventListener('click', () => (printer.connected ? printer.disconnect() : connect()));

async function print() {
  if (busy || !current) return;
  // No app, conecta e já imprime. No navegador, escolher o aparelho gasta o clique, então pede outro.
  if (!printer.connected) {
    if (!(await connect())) return;
    if (!native) { status('Conectada. Toque em Imprimir de novo.'); return; }
  }
  busy = true; paintButtons(); clearTimeout(moodTimer);
  showView('3d'); stage?.setMood('printing');
  const job = buildJob(current.bits, { energy: Number(state.print.energy) });
  const copies = state.print.copies;
  const progress = t => { $('#print').style.setProperty('--done', t); stage?.setProgress(t); };
  try {
    for (let i = 0; i < copies; i++) {
      status(copies > 1 ? `Cópia ${i + 1} de ${copies}` : '');
      progress(0);
      await printer.send(job, progress);
    }
    status('Pronto! Pode rasgar o papel.');
    stage?.setMood('happy');
    moodTimer = setTimeout(() => stage?.setMood(restingMood()), 2500);
  } catch (err) {
    status(err.message ?? String(err), true);
    stage?.setMood(restingMood());
  } finally {
    busy = false; paintButtons(); progress(1); $('#print').style.setProperty('--done', 0);
  }
}
$('#print').addEventListener('click', print);
addEventListener('keydown', e => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); print(); } });

showTab('text');
import('./stage3d.js')
  .then(m => { stage = m.createStage($('#view3d')); stage.setPaper(current?.canvas); stage.setMood(restingMood()); })
  .catch(() => { showView('flat'); $('[data-view="3d"]').disabled = true; });

if (native) {
  import('@tauri-apps/api/window').then(({ getCurrentWindow }) => {
    const pin = $('#pin');
    pin.hidden = false;
    pin.addEventListener('click', async () => {
      const on = pin.getAttribute('aria-pressed') !== 'true';
      await getCurrentWindow().setAlwaysOnTop(on);
      pin.setAttribute('aria-pressed', on);
    });
  });
  connect(true);          // tenta achar a gatinha sozinho ao abrir
} else if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').catch(() => {});
}
