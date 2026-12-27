import test from 'node:test';
import assert from 'node:assert/strict';
import { crc8, frame, packRow, buildJob, WIDTH, FEED } from '../src/protocol.js';

const hex = a => [...a].map(b => b.toString(16).padStart(2, '0')).join(' ');

test('crc8 bate com os valores conhecidos', () => {
  assert.equal(crc8([0x00]), 0x00);
  assert.equal(crc8([0x10]), 0x70);
  assert.equal(crc8([0x32]), 0x9e);
});

test('monta o quadro 51 78 ... crc ff', () => {
  assert.equal(hex(frame(0xa4, [0x32])), '51 78 a4 00 01 00 32 9e ff');
  assert.equal(hex(frame(0xbd, [0x20])), '51 78 bd 00 01 00 20 e0 ff');
});

test('linha de 384 pontos vira 48 bytes, primeiro pixel no bit 0', () => {
  const row = new Uint8Array(WIDTH);
  row[0] = 1; row[9] = 1; row[383] = 1;
  const b = packRow(row);
  assert.equal(b.length, 48);
  assert.equal(b[0], 0x01);
  assert.equal(b[1], 0x02);
  assert.equal(b[47], 0x80);
});

test('trabalho: energia little-endian, uma linha por fileira e avanço em branco', () => {
  const job = buildJob(new Uint8Array(WIDTH * 3), { energy: 0x4000 });
  const s = hex(job);
  assert.ok(s.startsWith('51 78 a3 00 01 00 00 00 ff'));
  assert.ok(s.includes('51 78 af 00 02 00 00 40'));
  assert.equal(s.split('51 78 a2 00 30 00').length - 1, 3 + FEED);
  assert.ok(!s.includes('51 78 a1'), 'MX10 ignora o comando de avanço');
  assert.ok(s.endsWith('51 78 a3 00 01 00 00 00 ff'));
});

test('recusa imagem com largura errada', () => {
  assert.throws(() => buildJob(new Uint8Array(100), {}));
});
