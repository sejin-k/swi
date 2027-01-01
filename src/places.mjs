// GenRank 장소 분야의 최신 주 답을 모두 받아 저장한다. 결과: data/raw/places.json
import { writeFile, mkdir } from 'node:fs/promises';
import { client } from './genrank.mjs';
const get = client({ perMinute: 25 });
const qs = (await get('/categories/places/questions', { limit: 200 })).questions
  .filter((q) => q.status === 'active')
  .map((q) => q.slug);
await mkdir('data/raw', { recursive: true });
const reg = (await get('/regions')).regions;
const gg = reg.find((r) => r.name_ko === '경기도');
const ids = new Set([gg.id, ...reg.filter((r) => r.parent_id === gg.id).map((r) => r.id)]);
const camps = reg
  .filter((r) => ids.has(r.id) && r.leaves.some((l) => l.key === 'places-campsites'))
  .map((r) => `places-campsites--${r.slug}`);
const all = [...qs, ...camps],
  out = [],
  missing = [];
for (let i = 0; i < all.length; i += 50) {
  const r = await get('/questions/results', { slugs: all.slice(i, i + 50).join(',') });
  out.push(...r.results);
  missing.push(...r.missing);
}
await writeFile('data/raw/places.json', JSON.stringify(out));
console.log(`질문 ${out.length}개, 없음 ${missing.length}개, 경기 지역 ${ids.size}곳`);
