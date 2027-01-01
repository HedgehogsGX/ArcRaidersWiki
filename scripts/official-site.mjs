import fs from 'node:fs';

export const SITE = 'https://arcraiders.com';

// Only a response from the official site can request a quiet retry. A 403 from
// another service (or the text "403" in an error message) doesn't qualify.
class OfficialSiteForbidden extends Error {}

export async function getOfficial(url, source) {
  const headers = { 'user-agent': `ArcRaidersWiki ${source} sync (+https://github.com/HedgehogsGX/ArcRaidersWiki)` };
  let otherFailure;
  for (let attempt = 1; ; attempt++) {
    try {
      const res = await fetch(url, { headers });
      if (res.ok) return await res.text();
      const message = `HTTP ${res.status} ${url}`;
      if (res.status === 403 && new URL(res.url || url).origin === SITE) throw new OfficialSiteForbidden(message);
      throw new Error(message);
    } catch (err) {
      // If retries never succeed, don't let a final 403 hide a different failure.
      if (!(err instanceof OfficialSiteForbidden)) otherFailure = err;
      if (attempt === 3) throw otherFailure ?? err;
      await new Promise((resolve) => setTimeout(resolve, 1500 * attempt));
    }
  }
}

// The news and map workflows publish only 'ready' results. The first job can
// request one delayed retry; only scheduled runs may skip a blocked update.
export async function runSync(main) {
  const { GITHUB_OUTPUT, GITHUB_JOB, GITHUB_EVENT_NAME, GITHUB_STEP_SUMMARY } = process.env;
  try {
    await main();
    if (GITHUB_OUTPUT) fs.appendFileSync(GITHUB_OUTPUT, 'result=ready\n');
  } catch (err) {
    if (err instanceof OfficialSiteForbidden && GITHUB_OUTPUT) {
      if (GITHUB_JOB === 'sync') {
        console.log(`${err.message}. Retrying in a new job after 60 seconds.`);
        fs.appendFileSync(GITHUB_OUTPUT, 'result=retry\n');
        return;
      }
      if (GITHUB_JOB === 'retry' && GITHUB_EVENT_NAME === 'schedule') {
        const note = 'Update skipped: arcraiders.com kept returning HTTP 403. Keeping the last published data until the next sync.';
        console.log(err.message, note);
        if (GITHUB_STEP_SUMMARY) fs.appendFileSync(GITHUB_STEP_SUMMARY, `${note}\n`);
        fs.appendFileSync(GITHUB_OUTPUT, 'result=skipped\n');
        return;
      }
    }
    console.error(err.message);
    process.exitCode = 1;
  }
}
