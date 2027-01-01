// 아이와 가는 곳을 묻는 질문의 4주치 답에서 화장실을 말한 답을 센다. 결과: data/family.json
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { client, summarize } from './genrank.mjs';
const SLUGS = [
  'educational-attractions-families-ko',
  'cultural-best-general-8',
  'entertainment-best-general-10',
  'entertainment-best-general-12',
  'entertainment-best-general-13',
  'entertainment-best-general-14',
];
const get = client({ perMinute: 6000 }); // 한 번에 25건 이하로만 부르므로 분당 30건 한도 안이다
const weeks = [
  ...new Set(
    (await get('/runs', { weeks: 4 })).runs
      .filter((r) => r.scope === 'national' && r.status === 'completed')
      .map((r) => r.week_start),
  ),
].sort();
await mkdir('data/raw', { recursive: true });
const all = await Promise.all(
  weeks.flatMap((week) =>
    SLUGS.map(async (s) => {
      const f = `data/raw/${s}_${week}.json`;
      try {
        return JSON.parse(await readFile(f, 'utf8'));
      } catch {}
      try {
        const r = await get(`/questions/${s}/results`, { week });
        await writeFile(f, JSON.stringify(r));
        return r;
      } catch (e) {
        if (/WEEK_NOT_MEASURED/.test(e.message)) return null;
        throw e;
      }
    }),
  ),
);
const rows = all.filter(Boolean),
  s = summarize(rows);
await writeFile('data/family.json', JSON.stringify(s, null, 1));
console.log(
  `답 ${s.answers}개 중 화장실·수유실·기저귀교환을 말한 답 ${s.mentions}개, 주: ${s.weeks.join(', ')}, 빠진 주차 ${all.length - rows.length}건`,
);
for (const q of SLUGS) {
  const r = summarize(rows.filter((x) => x.question.slug === q));
  console.log(r.mentions + '/' + r.answers, q);
}
console.log(
  s.places
    .slice(0, 60)
    .map((p) => `${p.name} ${p.answers}/${p.toiletAnswers}`)
    .join(', '),
);
