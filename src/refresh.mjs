// 새 주 측정이 끝났을 때만 GenRank를 다시 읽는다. 키는 환경 변수 GENRANK_API_KEY.
import { readFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { client } from './genrank.mjs';
const now = JSON.parse(await readFile('data/data.json', 'utf8')).week;
const done = (await client()('/runs', { weeks: 2 })).runs
  .filter((r) => r.scope === 'national' && r.status === 'completed')
  .map((r) => r.week_start)
  .sort()
  .at(-1);
if (done <= now) console.log(`새 주가 없습니다 (${now}).`);
else
  for (const f of ['places', 'family', 'data']) execFileSync(process.execPath, [`src/${f}.mjs`], { stdio: 'inherit' });
