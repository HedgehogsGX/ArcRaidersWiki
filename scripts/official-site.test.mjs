import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

// Run the actual entry points with isolated content and no network or API keys.
function sync(t, source, replies, job = 'retry', event = 'schedule') {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'arc-sync-'));
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
  fs.mkdirSync(path.join(cwd, 'scripts'));
  fs.mkdirSync(path.join(cwd, 'content'));
  const script = `fetch-${source}.mjs`;
  for (const name of [script, 'official-site.mjs', 'glossary.mjs', 'glossary-client.json'])
    fs.copyFileSync(new URL(name, import.meta.url), path.join(cwd, 'scripts', name));
  const published = path.join(cwd, 'content', `${source}.js`);
  fs.writeFileSync(published, '// last good update');
  const mock = `
    const replies = ${JSON.stringify(replies)};
    globalThis.setTimeout = (callback) => callback();
    globalThis.fetch = async () => {
      const reply = replies.shift();
      if (typeof reply === 'string') return new Response(reply);
      if (!reply) throw new Error('Unexpected request');
      return new Response(null, { status: reply });
    };
  `;
  const args = ['--import', `data:text/javascript,${encodeURIComponent(mock)}`, `scripts/${script}`];
  const env = { GITHUB_OUTPUT: 'output', GITHUB_STEP_SUMMARY: 'summary', GITHUB_JOB: job, GITHUB_EVENT_NAME: event };
  const { status, stderr } = spawnSync(process.execPath, args, { cwd, env, encoding: 'utf8' });
  const read = (name) => fs.existsSync(path.join(cwd, name)) ? fs.readFileSync(path.join(cwd, name), 'utf8').trim() : '';
  const output = read('output');
  if (output !== 'result=ready') {
    assert.equal(fs.readFileSync(published, 'utf8'), '// last good update');
    assert.deepEqual(fs.readdirSync(path.join(cwd, 'content')), [`${source}.js`]);
  }
  return { status, stderr, output, summary: read('summary'), content: fs.readFileSync(published, 'utf8') };
}

for (const source of ['news', 'map-conditions']) {
  test(`${source}: retry once, then skip a blocked scheduled update without failing`, (t) => {
    const first = sync(t, source, [403, 403, 403], 'sync');
    assert.equal(first.status, 0, first.stderr);
    assert.equal(first.output, 'result=retry');
    const second = sync(t, source, [403, 403, 403]);
    assert.equal(second.status, 0, second.stderr);
    assert.equal(second.output, 'result=skipped');
    assert.match(second.summary, /skipped.*403/);
  });

  test(`${source}: manual blocks, mixed errors and broken pages still fail`, (t) => {
    for (const run of [
      sync(t, source, [403, 403, 403], 'retry', 'workflow_dispatch'),
      sync(t, source, [503, 403, 403]),
      sync(t, source, ['<p>403</p>']),
    ]) {
      assert.equal(run.status, 1);
      assert.equal(run.output, '');
    }
  });
}

test('a blocked article skips the whole update; recovery publishes the complete post', (t) => {
  const list = '<a class="news-article-row_row" href="/news/update">Update</a>';
  const article = '<div class="payload-richtext"><p>New announcement</p></div>';
  const blocked = sync(t, 'news', [list, 403, 403, 403]);
  assert.equal(blocked.status, 0, blocked.stderr);
  assert.equal(blocked.output, 'result=skipped');
  const ok = sync(t, 'news', [list, 403, 403, article]);
  assert.equal(ok.status, 0, ok.stderr);
  assert.equal(ok.output, 'result=ready');
  assert.match(ok.content, /New announcement/);
});
