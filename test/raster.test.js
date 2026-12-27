import test from 'node:test';
import assert from 'node:assert/strict';
import { toBits } from '../src/raster.js';

const gray = (w, h, v) => new Float32Array(w * h).fill(v);

test('preto vira tinta e branco vira papel em todos os modos', () => {
  for (const mode of ['dots', 'grid', 'solid']) {
    assert.ok(toBits(gray(8, 8, 0), 8, 8, mode).every(b => b === 1), mode);
    assert.ok(toBits(gray(8, 8, 255), 8, 8, mode).every(b => b === 0), mode);
  }
});

test('cinza médio fica perto de metade dos pontos', () => {
  for (const mode of ['dots', 'grid']) {
    const bits = toBits(gray(64, 64, 128), 64, 64, mode);
    const share = bits.reduce((a, b) => a + b, 0) / bits.length;
    assert.ok(share > 0.35 && share < 0.65, mode + ' ' + share);
  }
});
