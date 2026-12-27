// Cinza (0 preto, 255 branco) para pontos (1 = queima o papel).
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

export function toBits(gray, w, h, mode = 'solid') {
  const bits = new Uint8Array(w * h);
  if (mode === 'dots') {                       // Floyd-Steinberg
    const g = Float32Array.from(gray);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const ink = g[i] < 128;
      bits[i] = ink ? 1 : 0;
      const err = g[i] - (ink ? 0 : 255);
      if (x + 1 < w) g[i + 1] += err * 7 / 16;
      if (y + 1 < h) {
        if (x > 0) g[i + w - 1] += err * 3 / 16;
        g[i + w] += err * 5 / 16;
        if (x + 1 < w) g[i + w + 1] += err / 16;
      }
    }
    return bits;
  }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    const limit = mode === 'grid' ? (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) * 16 : 128;
    bits[i] = gray[i] < limit ? 1 : 0;
  }
  return bits;
}
