// Embark's public Google Drive media kit. Follow the Press link so a replacement
// kit or folder can be picked up without recording any file IDs in the sync.
const PRESS = 'https://www.embark-studios.com/press';
const FOLDER = 'application/vnd.google-apps.folder';
const STILLS = /^(?:screenshots?|key art|concept art|characters?|environments?|wallpapers?)$/i;

// Drive embeds the initial listing as a JS-escaped JSON string. Decode only
// the data, never run the page's scripts or rely on translated UI labels.
function listing(html) {
  const raw = html.match(/window\['_DRIVE_ivd'\]\s*=\s*'([^']+)'/)?.[1];
  if (!raw) throw new Error('Missing public Drive folder listing');
  const [rows, next] = JSON.parse(JSON.parse('"' + raw.replace(/\\x([\da-f]{2})/gi, '\\u00$1') + '"'));
  if (!Array.isArray(rows) || next) throw new Error('Incomplete public Drive folder listing');
  return rows
    .filter(([id, , name]) => typeof id === 'string' && /^[\w-]+$/.test(id) && typeof name === 'string')
    .map(([id, , title, type]) => ({ id, title, type }));
}

export async function press(getText) {
  const html = await getText(PRESS);
  const root = html.match(/href=["']https:\/\/drive\.google\.com\/drive\/folders\/([\w-]+)[^"']*["'][^>]*>\s*MEDIA KIT\s*<\/a>/i)?.[1];
  if (!root) throw new Error('Embark media kit link missing');
  const folder = async (id) => listing(await getText('https://drive.google.com/drive/folders/' + id));
  async function child(parent, name) {
    const entry = parent.find((r) => r.type === FOLDER && r.title === name);
    if (!entry) throw new Error('Missing press folder ' + name);
    return folder(entry.id);
  }

  const game = await child(await folder(root), 'ARC Raiders');
  const assets = await child(game, 'Assets');
  const collections = assets.filter((r) => r.type === FOLDER && STILLS.test(r.title));
  // The kit also puts Wallpapers under Logos & brand assets. Ignore the
  // graphics in that parent folder and its logo, background and guideline sets.
  const brand = assets.find((r) => r.type === FOLDER && r.title === 'Logos & brand assets');
  if (brand) {
    const rows = await folder(brand.id);
    collections.push(...rows.filter((r) => r.type === FOLDER && /^wallpapers?$/i.test(r.title)));
  }

  async function stills(collection, depth = 0) {
    const rows = await folder(collection.id);
    const images = rows.filter((r) => /^image\/(?:png|jpeg|webp)$/.test(r.type) && !/logo/i.test(r.title));
    if (depth < 2) {
      const nested = rows.filter((r) => r.type === FOLDER && !/logos?|videos?|trailers?/i.test(r.title));
      for (const sub of nested) images.push(...(await stills(sub, depth + 1)));
    }
    return images;
  }
  const files = (await Promise.all(collections.map((r) => stills(r)))).flat();
  if (!files.length) throw new Error('No ARC Raiders stills in the Embark media kit');
  return files.map(({ id, title }) => ({
    url: 'https://drive.usercontent.google.com/download?id=' + id + '&export=download',
    source: PRESS,
    date: null,
    title,
  }));
}
