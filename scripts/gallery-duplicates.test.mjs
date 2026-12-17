import assert from 'node:assert/strict';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { fingerprint, isDuplicate } from './gallery-duplicates.mjs';

const thumb = (id) => fileURLToPath(new URL(`../content/gallery-img/${id}.webp`, import.meta.url));

test('a repost still matches after a crop, resize, JPEG compression or a press footer', async () => {
  const path = thumb('hilltop-outpost');
  const original = await fingerprint(path);
  const crop = { left: 54, top: 16, width: 650, height: 358 };
  const footer = { bottom: 30, background: '#130918' };
  for (const variant of [
    sharp(path).resize(480),
    sharp(path).extract(crop).resize(480),
    sharp(path).resize(480).extend(footer),
    sharp(path).extract(crop).resize(480).extend(footer),
  ]) {
    const repost = await fingerprint(await variant.jpeg({ quality: 55 }).toBuffer());
    assert.ok(isDuplicate(original, repost));
    assert.ok(isDuplicate(repost, original));
  }
});

test('similar subjects and layouts can be separate artwork', async () => {
  for (const [a, b] of [
    ['trials-season-5-outfit', 'trials-season-6-outfit'],
    ['hurricane', 'a-hurricane-at-the-gate'],
    ['the-ring-at-sunset', 'shared-watch'],
  ]) {
    assert.equal(isDuplicate(await fingerprint(thumb(a)), await fingerprint(thumb(b))), false);
  }
});
