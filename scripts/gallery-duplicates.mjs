import sharp from 'sharp';

// Compare the composition inside the frame, ignoring edge logos and press footers.
// Each span samples the middle 12 of 16 cells after trimming the indicated pixels.
// The first span represents the original. Vary the bottom edge a little more to
// allow a footer to be added after a crop, or removed from a repost.
const SIZE = 80;
const GRID = 12;
function spans(ends) {
  return [0, 3, 6].flatMap((start) => ends.map((end) => {
    const step = (SIZE - start - end) / (GRID + 4);
    return Array.from({ length: GRID }, (_, i) => Math.floor(start + (i + 2.5) * step));
  }));
}
const widths = spans([0, 3, 6]);
const heights = spans([0, 3, 6, 8, -2]);

// Center and normalize so that the dot product gives a brightness- and
// contrast-independent correlation. Flat patches provide no evidence of a match.
function sample(pixels, xs, ys) {
  const values = new Float32Array(GRID * GRID);
  let n = 0, sum = 0;
  for (const y of ys) {
    for (const x of xs) {
      const v = pixels[y * SIZE + x];
      values[n++] = v;
      sum += v;
    }
  }
  let square = 0;
  for (let i = 0; i < n; i++) {
    values[i] -= sum / n;
    square += values[i] ** 2;
  }
  const norm = Math.sqrt(square) || 1;
  for (let i = 0; i < n; i++) values[i] /= norm;
  return values;
}

export async function fingerprint(image) {
  const pixels = await sharp(image).rotate().resize(SIZE, SIZE, { fit: 'fill' })
    .greyscale().blur(2).raw().toBuffer();
  return heights.flatMap((ys) => widths.map((xs) => sample(pixels, xs, ys)));
}

function matches(original, crops) {
  for (const crop of crops) {
    let score = 0;
    for (let i = 0; i < original.length; i++) score += original[i] * crop[i];
    if (score >= 0.95) return true;
  }
  return false;
}

export function isDuplicate(a, b) {
  return matches(a[0], b) || matches(b[0], a);
}
