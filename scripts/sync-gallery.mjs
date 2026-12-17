#!/usr/bin/env node
// Discover new official releases. Only a successful review is persisted, so a
// temporary feed, download or model failure can be retried on the next run.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { buildGallery, curatedUrls, get, previous, ROOT, SYNC } from './fetch-gallery.mjs';
import { sources } from './gallery-sources.mjs';
import { press } from './gallery-press.mjs';
import { fingerprint, isDuplicate } from './gallery-duplicates.mjs';
import { review } from './gallery-review.mjs';

const hash = (buf) => createHash('sha256').update(buf).digest('hex');
const feedList = { ...sources, press };
async function getText(url) {
  const res = await fetch(url, { signal: AbortSignal.timeout(25000),
    headers: { 'user-agent': 'ArcRaidersWiki gallery (+https://github.com/HedgehogsGX/ArcRaidersWiki)' } });
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${new URL(url).hostname}`);
  return res.text();
}

export async function discover(feeds = feedList) {
  const results = await Promise.allSettled(Object.values(feeds).map((feed) => feed(getText)));
  const fresh = new Map();
  let healthy = 0;
  for (const [i, result] of results.entries()) {
    const name = Object.keys(feeds)[i];
    if (result.status === 'rejected') {
      console.warn(`::warning::Gallery feed ${name} failed: ${result.reason.message}`);
      continue;
    }
    healthy++;
    console.log(`${name}: ${result.value.length} original links`);
    for (const row of result.value) if (!fresh.has(row.url)) fresh.set(row.url, row);
  }
  if (!healthy || !fresh.size) throw new Error('No official gallery feeds returned images');
  return [...fresh.values()];
}

const promo = /infographic|twitch[-_ ]?drops|roadmap|store[-_ ]?update|leaderboard|media[-_ ]?kit[-_ ]?logo|price[-_ ]?list|community[-_ ]?(?:art|screenshots?)|fan[-_ ]?art|photo[-_ ]?(?:competition|contest)/i;

// The homepage reuses file names. Check the bytes even for a known URL there.
// Other feeds publish immutable CMS, Drive or CDN identifiers.
export async function selectImages(state, candidates, { download = get, judge = review, gallery = previous() } = {}) {
  const ignored = new Set(state.ignored);
  const known = new Set([...curatedUrls, ...state.entries.map((a) => a.from), ...ignored]);
  const hashes = new Set(state.entries.map((a) => a.sha256));
  const originals = new Map();
  const accepted = [];
  const home = { ...state.home };
  const pending = [];
  let failures = 0;
  let reviewFailures = 0;
  let reviewed = 0;
  for (const row of candidates) {
    const { url, title } = row;
    const feature = url.startsWith('https://assets.arcraiders.com/static/features/');
    if (!feature && known.has(url)) continue;
    known.add(url);
    if (!feature && (promo.test(url) || /fan art|community showcase|photo (?:competition|contest)/i.test(title))) {
      ignored.add(url);
      continue;
    }
    // A large press drop can be processed over multiple runs. Leave unprocessed
    // links out of state so the next check picks up where this one stopped.
    if (pending.length >= 20) break;
    try {
      const file = await download(url);
      const sha256 = hash(file);
      if (feature && home[url] === sha256) continue;
      const remember = () => {
        if (feature) home[url] = sha256;
        else ignored.add(url);
      };
      const info = await sharp(file, { limitInputPixels: 50000000 }).metadata();
      if (!['jpeg', 'png', 'webp'].includes(info.format) || info.pages > 1 || hashes.has(sha256) ||
          Math.max(info.width, info.height) < 1600 || Math.min(info.width, info.height) < 600) {
        remember();
        continue;
      }
      const jpeg = await sharp(file).rotate().resize(896, 896, { fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: 88 }).toBuffer();
      pending.push({ ...row, file, jpeg, print: await fingerprint(jpeg), sha256, feature, remember, pixels: info.width * info.height });
    } catch (err) {
      failures++;
      console.warn(`::warning::Gallery image unavailable: ${url} (${err.message})`);
    }
  }

  // Compare to every currently published preview, then also to earlier choices
  // in this run. Prefer the largest original if publishers post multiple sizes.
  const prints = [];
  if (pending.length) {
    for (const p of gallery.values()) prints.push(await fingerprint(path.join(ROOT, p.thumb)));
  }
  for (const row of pending.sort((a, b) => b.pixels - a.pixels)) {
    const { file, jpeg, print, sha256, url, source, date, title, remember } = row;
    if (hashes.has(sha256) || prints.some((prior) => isDuplicate(prior, print))) {
      console.log('Already pictured:', url);
      remember();
      continue;
    }
    let result;
    try {
      result = await judge(jpeg, title);
      reviewed++;
    } catch (err) {
      reviewFailures++;
      console.warn(`::warning::Cannot review ${url}. Will retry. ${err.message.slice(0, 200)}`);
      continue;
    }
    hashes.add(sha256);
    if (!result) {
      console.log('Excluded by visual review:', url);
      remember();
      continue;
    }
    const id = 'art-' + sha256.slice(0, 20);
    if (gallery.has(id)) throw new Error('Gallery id collision: ' + id);
    accepted.push({ id, from: url, source, date, sha256, ...result });
    if (row.feature) remember();
    originals.set(id, file);
    prints.push(print);
    console.log('Selected:', result.en, result.zh, source);
  }
  if (failures) console.warn(`${failures} image(s) will be retried`);
  if (reviewFailures && !reviewed) throw new Error('Visual review failed, no new artwork published');
  return { state: { entries: [...accepted, ...state.entries], home, ignored: [...ignored].sort() }, originals };
}

async function main() {
  if (process.env.CHECK_VISION === 'true') {
    // Optional, manually requested check of the paid API on existing examples.
    const scene = await sharp(path.join(ROOT, 'content/gallery-img/the-ring-at-sunset.webp')).jpeg().toBuffer();
    const title = await review(scene, 'ARC Raiders');
    if (!title) throw new Error('Visual review failed to recognize a gallery landscape');
    console.log('Landscape accepted:', title);
    const news = path.join(ROOT, 'content/news-img');
    const card = fs.readdirSync(news).find((name) => /EventHeader_StoreUpdate.*webp/i.test(name));
    if (card && await review(await sharp(path.join(news, card)).jpeg().toBuffer(), 'ARC Raiders'))
      throw new Error('Visual review incorrectly selected a store banner');
    if (card) console.log('Store banner excluded.');
  }
  const before = fs.readFileSync(SYNC, 'utf8');
  const { state, originals } = await selectImages(JSON.parse(before), await discover());
  const next = JSON.stringify(state, null, 2) + '\n';
  if (before === next) return console.log('No new artwork.');
  if (originals.size) await buildGallery(state.entries, originals);
  fs.writeFileSync(SYNC, next);
  console.log(`Added ${originals.size} new gallery pictures.`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
