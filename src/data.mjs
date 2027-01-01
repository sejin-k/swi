// 내려받은 원자료를 화면용 data/data.json, data/toilets.json으로 바꾼다.
import { readFile, writeFile } from 'node:fs/promises';
import { meters, gap } from './plan.mjs';
import { TOILET } from './genrank.mjs';

const HOLDS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15];
export function parseCsv(t) {
  const rows = [];
  let row = [],
    cell = '',
    q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) {
      if (c === '"') {
        if (t[i + 1] === '"') {
          cell += '"';
          i++;
        } else q = false;
      } else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') {
      row.push(cell);
      cell = '';
    } else if (c === '\n') {
      row.push(cell.replace(/\r$/, ''));
      rows.push(row);
      row = [];
      cell = '';
    } else cell += c;
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  const [h, ...b] = rows;
  return b
    .filter((r) => r.length === h.length)
    .map((r) => Object.fromEntries(h.map((k, i) => [k.trim(), r[i].trim()])));
}
export function toToilet(r) {
  const lat = +r['위도'],
    lng = +r['경도'];
  if (!(lat > 36.8 && lat < 38.4 && lng > 126.3 && lng < 127.95) || r['구분'] === '이동화장실') return null; // 경기도 밖 좌표는 오기로 본다
  const kid = Object.entries(r).some(([k, v]) => k.includes('어린이용') && +v > 0);
  const hours = r['개방시간'] === ':~:' ? '' : r['개방시간'];
  return {
    name: r['화장실명'],
    lat: +lat.toFixed(6),
    lng: +lng.toFixed(6),
    hours,
    kid,
    diaper: r['기저귀교환대유무'] === 'Y',
    year: r['데이터기준일자'].slice(0, 4),
    addr: r['소재지도로명주소'] || r['소재지지번주소'],
  };
}
if (import.meta.url === `file://${process.argv[1]}`) {
  const csv = new TextDecoder('euc-kr').decode(await readFile('data/toilets_gg.csv'));
  const seen = new Set(),
    all = parseCsv(csv)
      .map(toToilet)
      .filter(Boolean)
      .filter((t) => {
        const k = `${t.name}|${t.lat}|${t.lng}`;
        return !seen.has(k) && seen.add(k);
      });
  const res = JSON.parse(await readFile('data/raw/places.json', 'utf8')),
    fam = JSON.parse(await readFile('data/family.json', 'utf8'));
  const places = [];
  for (const c of JSON.parse(await readFile('data/places.config.json', 'utf8'))) {
    let own = all.filter((t) => new RegExp(c.match).test(t.name) && t.addr.includes(c.addr));
    if (!own.length) {
      console.log('화장실 없음, 제외:', c.name);
      continue;
    }
    const med = (k) => own.map((t) => t[k]).sort((a, b) => a - b)[own.length >> 1];
    const mid = { lat: med('lat'), lng: med('lng') };
    own = own.filter((t) => meters(mid, t) < (c.radius ?? 2000));
    const lat = own.reduce((s, t) => s + t.lat, 0) / own.length,
      lng = own.reduce((s, t) => s + t.lng, 0) / own.length;
    const near = all.filter((t) => meters({ lat, lng }, t) < 2500);
    let answers = 0,
      said = 0;
    const qs = new Map();
    for (const q of res)
      for (const r of q.responses)
        if (r.status === 'ok' && r.entities?.some((e) => e.slug === c.slug)) {
          answers++;
          if (TOILET.test(r.response_text)) said++;
          qs.set(q.question.slug, q.question.text);
        }
    if (!answers) {
      console.log('GenRank 답 없음, 제외:', c.name);
      continue;
    }
    places.push({
      slug: c.slug,
      name: c.name,
      lat,
      lng,
      own: own.length,
      near: near.length,
      gaps: Object.fromEntries(HOLDS.map((h) => [h, gap({ lat, lng }, near, h)])),
      answers,
      said,
      questions: [...qs].slice(0, 3).map(([slug, text]) => ({ slug, text })),
      week: res[0].week_start,
    });
    console.log(
      c.name,
      `자기 화장실 ${own.length}, 2.5km 안 ${near.length}, AI 답 ${answers}, 화장실 언급 ${said} |`,
      own
        .slice(0, 3)
        .map((t) => t.name)
        .join(', '),
    );
  }
  const slugs = new Set(places.map((p) => p.slug));
  let recs = 0,
    recSaid = 0; // 여러 곳을 추천한 답도 한 번만 센다
  for (const q of res)
    for (const r of q.responses)
      if (r.status === 'ok' && r.entities?.some((e) => slugs.has(e.slug))) {
        recs++;
        if (TOILET.test(r.response_text)) recSaid++;
      }
  console.log(`이 장소들을 추천한 답 ${recs}개, 그중 화장실 언급 ${recSaid}개`);
  // 질문마다, 답에 나온 장소와 그 장소를 말한 답의 수
  const questions = res
    .map((q) => {
      const ok = q.responses.filter((r) => r.status === 'ok');
      return {
        slug: q.question.slug,
        text: q.question.text,
        answers: ok.length,
        said: ok.filter((r) => TOILET.test(r.response_text)).length,
        places: places
          .map((p) => ({ slug: p.slug, answers: ok.filter((r) => r.entities?.some((e) => e.slug === p.slug)).length }))
          .filter((p) => p.answers),
      };
    })
    .filter((q) => q.places.length);
  await writeFile('data/toilets.json', JSON.stringify(all.map(({ addr, ...t }) => t)));
  await writeFile(
    'data/data.json',
    JSON.stringify(
      {
        week: res[0].week_start,
        family: { answers: fam.answers, mentions: fam.mentions, weeks: fam.weeks },
        recs,
        recSaid,
        total: all.length,
        places,
        questions,
      },
      null,
      1,
    ),
  );
  console.log(`화장실 ${all.length}곳, 장소 ${places.length}곳`);
}
