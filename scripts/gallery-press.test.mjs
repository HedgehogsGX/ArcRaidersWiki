import assert from 'node:assert/strict';
import test from 'node:test';
import { press } from './gallery-press.mjs';

const folder = (id, name) => [id, [], name, 'application/vnd.google-apps.folder'];
const pages = {
  root: [folder('other', 'THE FINALS'), folder('game', 'ARC Raiders')],
  game: [folder('assets', 'Assets')],
  assets: [folder('trailers', 'Trailers'), folder('shots', 'Screenshots'), folder('brand', 'Logos & brand assets')],
  brand: [folder('logos', 'Logotypes'), folder('walls', 'Wallpapers')],
  walls: [folder('mobile', 'Mobile')],
  mobile: [['wall', [], 'City.jpg', 'image/jpeg']],
  shots: [['art', [], 'Raider.png', 'image/png'], ['clip', [], 'Trailer.mp4', 'video/mp4'], ['logo', [], 'Logo.png', 'image/png']],
};

function readPage(url) {
  const id = url.split('/').pop();
  if (id === 'press') return '<a href="https://drive.google.com/drive/folders/root?usp=sharing"> MEDIA KIT </a>';
  assert.ok(Object.hasOwn(pages, id), 'Unexpected Drive folder ' + id);
  const data = JSON.stringify([pages[id], null]).replaceAll('"', '\\x22');
  return "window['_DRIVE_ivd'] = '" + data + "';";
}

test('only ARC Raiders stills and nested wallpapers enter the gallery feed', async () => {
  const rows = await press(readPage);
  assert.deepEqual(rows.map((r) => r.title), ['Raider.png', 'City.jpg']);
  assert.equal(rows[0].url, 'https://drive.usercontent.google.com/download?id=art&export=download');
});

test('a login page or broken Drive listing is visible as a feed failure', async () => {
  await assert.rejects(press((url) => url.endsWith('/shots') ? '<title>Sign in</title>' : readPage(url)), /Drive folder listing/);
});
