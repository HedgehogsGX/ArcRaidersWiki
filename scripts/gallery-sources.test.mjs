import assert from 'node:assert/strict';
import test from 'node:test';
import { sources } from './gallery-sources.mjs';

test('news uses official originals, preserving spaces while rejecting other hosts and paths', async () => {
  const base = 'https://assets.arcraiders.com/media/';
  const post = ['Snow pass.jpg', 'nested%2Fimage.png', 'clip.gif', 'https://arcraiders.com/media/other.jpg']
    .map((file, i) => ({ tabletUrl: base + i + '.png', originalUrl: new URL(file, base).href }));
  const result = await sources.news(async (url) => url.endsWith('/news')
    ? '<a class="news-article-row_row_v1" href="/news/storm"><span class="news-article-row_title">Storm</span></a>'
    : JSON.stringify(post));
  assert.deepEqual(result.map((p) => p.url), [base + 'Snow%20pass.jpg']);
});

test('Steam resolves the official event, excludes other clans and deduplicates headers in the body', async () => {
  const file = 'a'.repeat(40) + '.jpg';
  const event = {
    gid: '123', appid: 1808500, jsondata: JSON.stringify({ localized_title_image: [file] }),
    announcement_body: {
      gid: '124', clanid: '41624047', posttime: 1704067200, headline: 'Test',
      body: `[img src="{STEAM_CLAN_IMAGE}/41624047/${file}"][/img][img]{STEAM_CLAN_IMAGE}/7/${file}[/img]`,
    },
  };
  const foreign = { ...event, gid: '999', announcement_body: { ...event.announcement_body, clanid: '7' } };
  const items = await sources.steam(async () => JSON.stringify({ events: [event, foreign] }));
  assert.deepEqual(items, [{
    url: 'https://clan.akamai.steamstatic.com/images/41624047/' + file,
    source: 'https://store.steampowered.com/news/app/1808500/view/123', date: '2024-01-01', title: 'Test',
  }]);
});

test('Nexon resolves original media through Nuxt references, not thumbnail links', async () => {
  const file = 'https://sht-vod.dn.nexoncdn.co.kr/shpd-comm/Media/AR/8_media_src.jpg';
  const data = [{ title: 1, mediaSrcPath: 2, thumbnailUrl: 3, createdAt: 4 }, 'Key art', file, 'thumb.jpg', '2026.05.02'];
  const result = await sources.keyart(async () => `<script id="__NUXT_DATA__">${JSON.stringify(data)}</script>`);
  assert.deepEqual(result.map((p) => [p.url, p.date]), [[file, '2026-05-02']]);
});

test('PR Times ignores unrelated posts, related releases and duplicate resized images', async () => {
  const base = 'https://prcdn.freetls.fastly.net/release_image/14847/';
  const item = (id, title) => `<item><title>${title}</title><link>https://prtimes.jp/main/html/rd/p/000000${id}.000014847.html</link></item>`;
  const result = await sources.releases(async (url) => {
    if (url.includes('companyrdf.php')) return item('123', '『ARC Raiders』') + item('124', 'Another game') +
      item('125', '『ARC Raiders(R)』及び『THE FINALS(R)』');
    assert.ok(url.endsWith('123.000014847.html'));
    return `${base}123/art.jpg?w=800 ${base}123/art.jpg?w=100 ${base}124/unrelated.png`;
  });
  assert.deepEqual(result.map((p) => p.url), [base + '123/art.jpg']);
});
