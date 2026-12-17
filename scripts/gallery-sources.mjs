// Discover original files on the same official channels as fetch-gallery.mjs.
// The caller handles retries, visual selection and deduplication across feeds.
import { parseListing, parseOriginals } from './fetch-news.mjs';

const SITE = 'https://arcraiders.com';
const ASSETS = 'https://assets.arcraiders.com';

async function news(getText) {
  const rows = parseListing(await getText(SITE + '/news')).slice(0, 12);
  if (!rows.length) throw new Error('No ARC Raiders news posts found');
  const images = [];
  for (const { id, date, title } of rows) {
    if (!/^[a-z0-9-]+$/i.test(id)) continue;
    const source = SITE + '/news/' + id;
    try {
      const originals = parseOriginals(await getText(source));
      for (const url of new Set(originals.values())) {
        if (!url.startsWith(ASSETS + '/media/')) continue;
        const name = decodeURIComponent(new URL(url).pathname.slice('/media/'.length));
        if (/^[^/\\]+\.(?:png|jpe?g|webp)$/i.test(name)) {
          images.push({ url: ASSETS + '/media/' + encodeURIComponent(name), source, date, title });
        }
      }
    } catch (err) {
      // One unavailable article shouldn't block the other releases.
      console.warn(`Skipping ${source}: ${err.message}`);
    }
  }
  if (!images.length) throw new Error('No original images found in ARC Raiders news');
  return images;
}

async function home(getText) {
  const html = await getText(SITE);
  const features = /https:\/\/assets\.arcraiders\.com\/static\/features\/[\w.-]+\.(?:jpe?g|png|webp)\b/gi;
  const urls = [...new Set(html.match(features))].filter((url) => !/-mobile\./i.test(url));
  if (!urls.length) throw new Error('No feature artwork found on the ARC Raiders home page');
  return urls.map((url) => ({ url, source: SITE, date: null, title: url.split('/').pop() }));
}

function nexon(category) {
  const source = 'https://arcraiders.nexon.com/ja-JP/media?category=' + category;
  return async (getText) => {
    // Nuxt stores the newest gallery records and their property values in one
    // flat array. Follow the original download link, ignoring thumbnail assets.
    const html = await getText(source);
    const payload = html.match(/<script[^>]+id="__NUXT_DATA__"[^>]*>([\s\S]+?)<\/script>/);
    const data = JSON.parse(payload?.[1] || '[]');
    const images = [];
    for (const item of data) {
      if (!Number.isInteger(item?.mediaSrcPath)) continue;
      const url = data[item.mediaSrcPath];
      if (!/^https:\/\/sht-vod\.dn\.nexoncdn\.co\.kr\/shpd-comm\/Media\/AR\/\d+_media_src\.(?:png|jpe?g|webp)$/i.test(url)) continue;
      const date = String(data[item.createdAt]).replaceAll('.', '-');
      const title = data[item.title] || url.split('/').pop();
      images.push({ url, source, date: /^\d{4}-\d\d-\d\d$/.test(date) ? date : null, title });
    }
    if (!images.length) throw new Error(`No original images found in Nexon's ${category} feed`);
    return images;
  };
}

async function steam(getText) {
  // Steam partner events include the public event ID (distinct from the
  // announcement ID), original headers and the full announcement body.
  const feed = 'https://store.steampowered.com/events/ajaxgetadjacentpartnerevents/?appid=1808500&count_before=0&count_after=20&lang_list=0&origin=https://store.steampowered.com';
  const { events } = JSON.parse(await getText(feed));
  const images = new Map();
  for (const { gid, appid, announcement_body: post, jsondata } of events || []) {
    if (appid !== 1808500 || post?.clanid !== '41624047' || post.hidden || post.banned || !/^\d+$/.test(gid)) continue;
    const source = 'https://store.steampowered.com/news/app/1808500/view/' + gid;
    const date = new Date(post.posttime * 1000).toISOString().slice(0, 10);
    const header = JSON.parse(jsondata || '{}').localized_title_image?.[0];
    const body = post.body.matchAll(/(?:\{STEAM_CLAN_IMAGE\}|https:\/\/clan\.akamai\.steamstatic\.com\/images)\/41624047\/([\da-f]{40}\.(?:png|jpe?g|webp))\b/gi);
    for (const file of [header, ...Array.from(body, (m) => m[1])]) {
      if (!/^[\da-f]{40}\.(?:png|jpe?g|webp)$/i.test(file)) continue;
      const url = 'https://clan.akamai.steamstatic.com/images/41624047/' + file;
      images.set(url, { url, source, date, title: post.headline });
    }
  }
  if (!images.size) throw new Error('No ARC Raiders announcement images found on Steam');
  return [...images.values()];
}

async function releases(getText) {
  const feed = await getText('https://prtimes.jp/companyrdf.php?company_id=14847');
  const items = feed.match(/<item\b[^>]*>[\s\S]*?<\/item>/gi);
  if (!items) throw new Error('No Nexon press releases found');
  const posts = [];
  for (const item of items) {
    const title = item.match(/<title>([^<]+)<\/title>/)?.[1];
    const link = item.match(/<link>(https:\/\/prtimes\.jp\/main\/html\/rd\/p\/(\d{9})\.000014847\.html)<\/link>/);
    // Mixed-game announcements also contain artwork for other games.
    if (!link || !/\bARC Raiders\b/i.test(title) || /THE FINALS|』(?:及び|と|、)『/i.test(title)) continue;
    const date = item.match(/<date>(\d{4}-\d\d-\d\d)<\/date>/)?.[1] || null;
    posts.push({ source: link[1], id: Number(link[2]), date, title });
  }
  const images = [];
  for (const { source, id, date, title } of posts.slice(0, 3)) {
    const html = await getText(source);
    // PR Times includes related releases and many resized variants. Match only
    // originals belonging to this company and release, without resize queries.
    const files = html.match(/https:\/\/prcdn\.freetls\.fastly\.net\/release_image\/14847\/\d+\/[\w-]+\.(?:png|jpe?g|webp)\b/gi);
    for (const url of new Set(files)) {
      if (url.includes(`/14847/${id}/`)) images.push({ url, source, date, title });
    }
  }
  if (posts.length && !images.length) throw new Error('No images found in Nexon ARC Raiders press releases');
  return images;
}

export const sources = { news, home, keyart: nexon('keyart'), wallpaper: nexon('wallpaper'), steam, releases };
