// Protocolo da MX10 ("cat printer"). Referência dos bytes: NaitLee/Cat-Printer e s8n/cataclysm.
export const WIDTH = 384;          // pontos na largura (48 mm)
export const FEED = 128;           // fileiras em branco no fim, para conseguir rasgar
export const SERVICE = 0xae30;
export const WRITE_CHAR = 0xae01;
export const NOTIFY_CHAR = 0xae02;

export function crc8(bytes) {
  let crc = 0;
  for (const b of bytes) {
    crc ^= b;
    for (let i = 0; i < 8; i++) crc = crc & 0x80 ? ((crc << 1) ^ 0x07) & 0xff : (crc << 1) & 0xff;
  }
  return crc;
}

export function frame(cmd, payload) {
  return Uint8Array.from([0x51, 0x78, cmd, 0x00, payload.length & 0xff, payload.length >> 8, ...payload, crc8(payload), 0xff]);
}

// row: 384 valores 0/1. O pixel da esquerda vai no bit menos significativo.
export function packRow(row) {
  const out = new Uint8Array(row.length / 8);
  for (let x = 0; x < row.length; x++) if (row[x]) out[x >> 3] |= 1 << (x & 7);
  return out;
}

const LATTICE_START = [0xaa, 0x55, 0x17, 0x38, 0x44, 0x5f, 0x5f, 0x5f, 0x44, 0x38, 0x2c];
const LATTICE_END = [0xaa, 0x55, 0x17, 0, 0, 0, 0, 0, 0, 0, 0x17];

export function buildJob(bits, { energy = 0x4000, speed = 32 } = {}) {
  if (!bits.length || bits.length % WIDTH) throw new Error('A imagem precisa ter 384 pontos de largura.');
  const parts = [
    frame(0xa3, [0]), frame(0xa3, [0]),
    frame(0xa4, [0x32]),
    frame(0xbd, [speed]),
    frame(0xaf, [energy & 0xff, (energy >> 8) & 0xff]),
    frame(0xbe, [0x01]),
    frame(0xa9, [0]),
    frame(0xa6, LATTICE_START),
  ];
  for (let y = 0; y < bits.length; y += WIDTH) parts.push(frame(0xa2, packRow(bits.subarray(y, y + WIDTH))));
  parts.push(frame(0xa6, LATTICE_END), frame(0xbd, [8]));
  // A MX10 não obedece o comando de avanço (0xA1): avança imprimindo fileiras em branco.
  const blank = frame(0xa2, new Uint8Array(WIDTH / 8));
  for (let i = 0; i < FEED; i++) parts.push(blank);
  parts.push(frame(0xa3, [0]));

  const job = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { job.set(p, at); at += p.length; }
  return job;
}
