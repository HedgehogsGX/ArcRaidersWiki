import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import sharp from 'sharp';
import { review, selection } from './gallery-review.mjs';
import { selectImages } from './sync-gallery.mjs';

const image = (id) => fs.readFileSync(new URL(`../content/gallery-full/${id}.jpg`, import.meta.url));
const empty = { entries: [], home: {}, ignored: [] };
const location = { en: 'The Rust Belt', zh: '锈带', tag: 'places' };
const news = (name) => ({
  url: 'https://assets.arcraiders.com/media/' + name + '.jpg',
  title: name, source: 'https://arcraiders.com/news/test', date: '2026-12-01',
});

test('publish a single largest original across feeds and skip repeat runs', async () => {
  const full = image('rust-belt');
  const files = {
    'PatchNotes-original': full,
    copy: await sharp(full).resize(1920).jpeg({ quality: 65 }).toBuffer(),
    previous: image('queen'),
    small: await sharp(full).resize(960).jpeg().toBuffer(),
    banner: image('sunrise-over-the-rust-belt'),
  };
  const gallery = new Map([['queen', { thumb: 'content/gallery-img/queen.webp' }]]);
  const seen = [];
  const candidates = [...Object.keys(files).reverse(), 'store-update'].map(news);
  const sync = (state) => selectImages(state, candidates, {
    gallery,
    download: async (url) => {
      const name = candidates.find((r) => r.url === url).title;
      seen.push(name);
      return files[name];
    },
    judge: async (_, name) => name === 'banner' ? null : location,
  });
  const { state, originals } = await sync(empty);
  assert.equal(state.entries.length, 1);
  const [entry] = state.entries;
  assert.equal(entry.from, news('PatchNotes-original').url);
  assert.equal(originals.get(entry.id), full);
  assert.equal(seen.includes('store-update'), false);
  seen.length = 0;
  const repeat = await sync(state);
  assert.deepEqual(seen, []);
  assert.deepEqual(repeat.state, state);
  assert.equal(repeat.originals.size, 0);
});

test('a failed review cannot block another image or mark its URL as seen', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const rows = [news('first'), news('second')];
  const { state } = await selectImages(empty, rows, {
    gallery: new Map(),
    download: async (url) => image(url === rows[0].url ? 'queen' : 'rust-belt'),
    judge: async (_, name) => {
      if (name === 'first') throw new Error('malformed response');
      return location;
    },
  });
  assert.deepEqual(state.ignored, []);
  assert.deepEqual(state.entries.map((entry) => entry.from), [rows[1].url]);
});

test('a homepage slot can change in place and failed downloads remain retryable', async (t) => {
  t.mock.method(console, 'warn', () => {});
  const row = { ...news('feature'), url: 'https://assets.arcraiders.com/static/features/feature-1.jpg' };
  const sync = (state, file) => selectImages(state, [row], {
    gallery: new Map(),
    download: async () => {
      if (!file) throw new Error('temporary error');
      return file;
    },
    judge: async () => location,
  });
  const first = await sync(empty, image('queen'));
  assert.deepEqual((await sync(first.state)).state, first.state);
  assert.equal((await sync(first.state, image('queen'))).originals.size, 0);
  assert.equal((await sync(first.state, image('rust-belt'))).state.entries.length, 2);
});

test('require an unambiguous decision, a known subject and safe bilingual titles', () => {
  const yes = { ...location, eligible: true, confidence: 'high' };
  assert.deepEqual(selection(yes), location);
  const named = { ...yes, en: 'Riven Tides at Sunset', zh: '裂潮镇日落' };
  assert.equal(selection(named, 'Sunset'), null);
  assert.equal(selection(named, 'Riven Tides').tag, 'places');
  assert.equal(selection({ ...yes, confidence: 'uncertain' }), null);
  assert.equal(selection({ ...yes, eligible: false }), null);
  for (const invalid of [{ tag: 'gameplay' }, { en: '<img>' }, { zh: 'TBD' }, { eligible: 'yes' }])
    assert.throws(() => selection({ ...yes, ...invalid }));
});

test('a blank or truncated DeepSeek response must be retried without saving a decision', async (t) => {
  const key = process.env.DEEPSEEK_API_KEY;
  process.env.DEEPSEEK_API_KEY = 'test';
  t.after(() => {
    if (key === undefined) delete process.env.DEEPSEEK_API_KEY;
    else process.env.DEEPSEEK_API_KEY = key;
  });
  const replies = [
    { finish_reason: 'stop', message: { content: ' ' } },
    { finish_reason: 'length', message: { content: '{"eligible":false}' } },
    { finish_reason: 'stop', message: { content: '{"eligible":false}' } },
  ];
  t.mock.method(globalThis, 'fetch', async () => Response.json({ choices: [replies.shift()] }));
  const check = () => review(Buffer.from('test'), 'Test');
  await assert.rejects(check(), /Incomplete/);
  await assert.rejects(check(), /Incomplete/);
  assert.equal(await check(), null);
});
