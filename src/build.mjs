import { mkdir, readFile, writeFile, rm, copyFile, access } from 'node:fs/promises';
import { plan, meters } from './plan.mjs';
const BASE = process.env.SITE_URL ?? 'https://sejin-k.github.io/swi/';
const d = JSON.parse(await readFile('data/data.json', 'utf8')), all = JSON.parse(await readFile('data/toilets.json', 'utf8'));
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const json = x => JSON.stringify(x).replace(/</g, '\\u003c');
const logic = (await readFile('src/plan.mjs', 'utf8')).replace(/^export /gm, ''), css = await readFile('src/style.css', 'utf8'), app = (await Promise.all(['base', 'map', 'notices', 'diary', 'drag', 'route', 'walk', 'start'].map(f => readFile(`src/app/${f}.js`, 'utf8')))).join('\n'); // 한 페이지에 차례로 이어 붙인다
const kor = w => { const [y, m, x] = w.split('-').map(Number); return `${y}년 ${m}월 ${x}일 주`; };
const gen = (path, text) => `<a href="https://www.genrank.com/ko-kr/${path}">${esc(text)}</a>`;
const has = async f => access(f).then(() => true, () => false);

const H = 3, worst = Math.min(...d.places.map(p => p.gaps[H])), ranked = [...d.places].sort((a, b) => a.gaps[5] - b.gaps[5]), said = [...d.places].sort((a, b) => b.answers - a.answers);
// AI가 많이 말한 순서와 화장실 순서가 어긋나는 곳을 한 문장으로 적는다. 어긋나지 않으면 적지 않는다.
const off = said.filter(p => p.answers >= 5).map(p => ({ p, rank: ranked.filter(x => x.gaps[5] < p.gaps[5]).length + 1 })).sort((a, b) => b.rank - a.rank)[0];
const second = off && off.rank > d.places.length / 2 ? ` ${esc(off.p.name)}${(off.p.name.charCodeAt(off.p.name.length - 1) - 0xac00) % 28 ? '은' : '는'} AI 답에 ${said.filter(x => x.answers > off.p.answers).length + 1}번째로 많이 나왔지만(${off.p.answers}개), 5분 기준으로는 ${off.rank}번째입니다.` : '';
const ICON = `<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 10 10'%3E%3Ccircle cx='5' cy='5' r='5' fill='%23ffcf24'/%3E%3Ccircle cx='5' cy='3' r='1.3' fill='%2314342b'/%3E%3Cpath d='M5 4.5v2M3 5.4l2-.6 2 .6M3.6 8.6 5 6.5l1.4 2.1' stroke='%2314342b' fill='none'/%3E%3C/svg%3E">`;
const gapRows = (list, root, extra = () => '') => `<ol class="gaps">${list.map(x => `<li data-g="${Object.values(x.gaps).join()}"><a href="${root}p/${encodeURIComponent(x.slug)}/">${esc(x.name)}</a><b>${x.gaps[5]}%</b><i style="--w:${x.gaps[5]}%"></i>${extra(x)}</li>`).join('')}</ol>`;
const GAPNOTE = '넓이는 장소 가운데에서 반경 500m를 20m 간격으로 나눠 잽니다. 물, 산, 건물 자리도 들어가고, 자료에 없는 유료 시설 안 화장실은 빠져 있습니다.';

async function question(q) {
  const url = `${BASE}q/${encodeURIComponent(q.slug)}/`, list = q.places.map(x => ({ ...d.places.find(p => p.slug === x.slug), n: x.answers })).sort((a, b) => b.n - a.n || a.gaps[5] - b.gaps[5]);
  const title = `“${q.text}” AI가 말한 곳의 화장실 | 쉬!`, desc = `AI 답 ${q.answers}개에 나온 경기도 장소 ${list.map(x => x.name).join(', ')}. 5분 참는 아이가 화장실에 제때 못 닿는 넓이를 비교합니다.`;
  const og = `${BASE}og/${encodeURIComponent(list[0].slug)}.png`;
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><meta name="description" content="${esc(desc)}"><link rel="canonical" href="${url}"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${url}"><meta property="og:type" content="website"><meta property="og:image" content="${og}"><meta name="twitter:card" content="summary_large_image">${ICON}<style>${css}</style></head><body><main>
<p class="say">AI에게 물었습니다</p><h1>${esc(q.text)}</h1>
<p class="fact">AI 답 ${q.answers}개에 나온 경기도 장소 ${list.length}곳입니다. 화장실을 말한 답은 ${q.said}개였습니다.</p>
<h2>5분 참는 아이가 제때 못 닿는 넓이</h2>${gapRows(list, '../../', x => `<small>AI 답 ${q.answers}개 중 ${x.n}개에 나옴. 2.5km 안 화장실 ${x.near}곳</small>`)}
<p class="src">출처: GenRank.com ${gen(`q/${encodeURIComponent(q.slug)}`, q.text)}, ${kor(d.week)} 측정. 화장실: 경기데이터드림 공중화장실 현황.</p><p class="note">${GAPNOTE}</p>
<h2>다른 질문</h2><ul class="qs">${d.questions.filter(x => x !== q).map(x => `<li><a href="../${encodeURIComponent(x.slug)}/">${esc(x.text)}</a></li>`).join('')}</ul><p><a class="go" href="../../">지도에서 아이 옮겨 보기</a></p></main></body></html>`;
}
async function page(p, home) {
  const root = home ? './' : '../../', url = home ? BASE : `${BASE}p/${encodeURIComponent(p.slug)}/`;
  const near = all.filter(t => meters(p, t) < 2500), first = plan(p, near, { now: null, limit: 3 });
  const title = home ? '쉬! 아이 걸음으로 제때 닿는 화장실' : `${p.name} 화장실, 아이 걸음으로 몇 분? | 쉬!`;
  const desc = home ? `지도에 갈 길을 그으면, 참을 수 있는 시간에 맞춰 미리 들를 화장실을 차례로 알려 줍니다. 걷는 동안에는 ‘다음 화장실’ 표지판이 따라옵니다. 경기도 공중·개방화장실 ${d.total.toLocaleString('ko-KR')}곳.`
    : `${p.name} 근처 공중·개방화장실 ${p.near}곳에서 아이 걸음으로 가장 가까운 곳을 찾습니다. 어린이 변기와 기저귀교환대도 표시합니다.`;
  const og = await has(`og/${home ? 'home' : p.slug}.png`) ? `${BASE}og/${encodeURIComponent(home ? 'home' : p.slug)}.png` : null;
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}"><link rel="canonical" href="${url}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${url}"><meta property="og:type" content="website">${og ? `<meta property="og:image" content="${og}"><meta name="twitter:card" content="summary_large_image">` : ''}
${ICON}<style>${css}</style></head><body><main>
<p class="say">“쉬 마려워!”</p><h1>${home ? '갈 길을 그으면<br>미리 들를 화장실이 나옵니다' : `${esc(p.name)}에서<br>제일 가까운 화장실`}</h1>
<div id="sign"><p id="signtop">다음 화장실</p><div><svg id="arrow" viewBox="-12 -12 24 24" aria-hidden="true"><path d="M0-10 8 0H3.2V10H-3.2V0H-8Z"/></svg><strong id="signname">${first[0] ? esc(first[0].name) : '자료에 없음'}</strong><b id="signmin">${first[0] ? first[0].min + '분' : ''}</b></div><p id="status" role="status">지도에서 아이를 끌어 갈 길을 그으세요.</p></div>
<svg id="map" viewBox="0 0 100 100" aria-label="아이와 주변 화장실 지도"></svg><p class="osm">지도 © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> 기여자<span id="osmerr" hidden>. 지도 그림을 받지 못했습니다. 화장실 위치와 시간은 그대로 쓸 수 있습니다.</span></p>
<section id="route" aria-live="polite" hidden><h2 id="routehead">미리 들를 화장실</h2><p id="routetext"></p><ol id="stops"></ol></section>
<div class="tools"><button id="here" type="button">내 위치</button><button id="send" type="button">보내기</button><button id="in" class="z" type="button" aria-label="확대">+</button><button id="out" class="z" type="button" aria-label="축소">−</button></div>
<button id="walk" type="button" aria-pressed="false">같이 걷기</button><p id="walknote">걷는 동안 표지판이 따라옵니다. 마지막 화장실에서 멀어지기 전에 소리로 알립니다.</p>
<p id="net" hidden>인터넷이 끊겼습니다. 이미 받은 이 근처 화장실은 계속 찾을 수 있습니다.</p><noscript><p class="fact">자바스크립트가 꺼져 있어 지도를 움직일 수 없습니다. 아래 목록은 이 장소에서 가까운 화장실입니다.</p></noscript>
<p id="legend"><i></i><span>빨간 곳에서는 5분 안에 닿는 화장실이 자료에 없습니다.</span></p><button id="retry" type="button" hidden>목록 다시 받기</button>
<label for="hold">아이가 참을 수 있는 시간 <output id="holdv">5분</output></label><input id="hold" type="range" min="2" max="15" value="5">
<ol id="list">${first.map(t => `<li>${esc(t.name)}, 아이 걸음 약 ${t.min}분</li>`).join('')}</ol>
<section id="diary"><h2>쉬 수첩</h2><p id="diarytext">다녀올 때마다 [쉬 했어요]를 누르면 우리 아이가 보통 얼마 만에 가는지 알려 줍니다.</p><div class="act"><button id="did" type="button">쉬 했어요</button><button id="undo" type="button" hidden>방금 기록 지우기</button></div></section>
<section><h2><span class="holdtext">5분</span> 참는 아이와 갈 만한 순서</h2><p class="fact">AI 답에 나온 경기도 ${d.places.length}곳을 화장실에 제때 못 닿는 넓이가 좁은 곳부터 놓았습니다.${second}</p>${gapRows(ranked, root, x => `<small>출처: GenRank.com ${gen(`e/${encodeURIComponent(x.slug)}`, `AI 답 ${x.answers}개에 나옴`)}, ${kor(d.week)}</small>`)}
<p class="note">위의 시간 막대를 옮기면 순서도 바뀝니다. 3분밖에 못 참으면 ${d.places.length}곳 모두 ${worst}% 이상입니다. ${GAPNOTE}</p><p class="src">장소 출처: GenRank.com ${gen('c/places', '장소')}, ${kor(d.week)} AI 답.</p><p class="src" id="stale" hidden></p></section>
<section id="placeinfo"><h2>AI는 화장실을 말하지 않았습니다</h2>
<p class="fact">${p.answers >= 5 ? `${esc(p.name)} 이름이 나온 AI 답 ${p.answers}개 가운데 화장실을 말한 답은 ${p.said}개입니다.` : `${esc(p.name)} 등 경기도에서 갈 만한 ${d.places.length}곳의 이름이 나온 AI 답 ${d.recs}개 가운데 화장실을 말한 답은 ${d.recSaid}개입니다.`} 이 자리에서 2.5km 안에는 공중·개방화장실 ${p.near}곳이 있습니다.</p>
<p class="src">출처: GenRank.com ${gen(`e/${encodeURIComponent(p.slug)}`, p.name)}, ${kor(p.week)} 측정. 물은 질문: ${p.questions.map(q => gen(`q/${encodeURIComponent(q.slug)}`, q.text)).join(' / ')}</p></section>
<section><h2>아이와 갈 곳을 물어도 마찬가지</h2><p class="fact">동물원, 아쿠아리움, 테마파크, 워터파크, 박물관을 물은 AI 답 ${d.family.answers}개 중 화장실, 수유실, 기저귀 교환을 말한 답은 ${d.family.mentions}개입니다.</p>
<p class="src">출처: GenRank.com ${gen('c/places-entertainment', '엔터테인먼트 시설')}, ${gen('c/places-cultural', '박물관 및 문화 명소')}, ${kor(d.family.weeks[0])}부터 ${kor(d.family.weeks.at(-1))}까지.</p></section>
<h2>다른 곳 보기</h2><select id="place" aria-label="장소">${d.places.map(x => `<option value="${esc(x.slug)}"${x === p ? ' selected' : ''}>${esc(x.name)}</option>`).join('')}</select>
<h2>AI에게 물은 말로 찾기</h2><ul class="qs">${d.questions.map(x => `<li><a href="${root}q/${encodeURIComponent(x.slug)}/">${esc(x.text)}</a></li>`).join('')}</ul>
<p class="note">걷는 시간은 직선거리에 1.3을 곱하고 아이 걸음을 시속 3km로 보아 어림한 값이라 강, 큰길, 담이 있으면 더 걸립니다. 처음 위치는 그 장소 화장실들의 가운데입니다. 문이 잠겼으면 [잠겼어요]를 눌러 다음 곳을 보세요. 위치와 누른 기록은 모으지 않고 휴대폰에만 둡니다. 다만 지도 그림을 받을 때 보고 있는 구역이 OpenStreetMap에 전달됩니다. [보내기]를 누를 때만 아이가 선 자리와 그은 길이 주소에 담깁니다.</p>
<p class="note">화장실: <a href="https://data.gg.go.kr/">경기데이터드림</a> 공중화장실 현황(제공표준). 유료 시설 안쪽 화장실은 빠져 있을 수 있습니다. 지도: © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> 기여자.</p>
</main><script type="module">const ROOT=${json(root)},DATA=${json({ week: d.week, place: { lat: p.lat, lng: p.lng }, toilets: near })};
${logic}
${app}</script></body></html>`;
}
await rm('dist', { recursive: true, force: true }); await mkdir('dist/og', { recursive: true });
const home = d.places.find(p => p.slug === '수원화성'); await writeFile('dist/index.html', await page(home, true));
for (const p of d.places) { await mkdir(`dist/p/${p.slug}`, { recursive: true }); await writeFile(`dist/p/${p.slug}/index.html`, await page(p, false)); if (await has(`og/${p.slug}.png`)) await copyFile(`og/${p.slug}.png`, `dist/og/${p.slug}.png`); }
if (await has('og/home.png')) await copyFile('og/home.png', 'dist/og/home.png');
for (const q of d.questions) { await mkdir(`dist/q/${q.slug}`, { recursive: true }); await writeFile(`dist/q/${q.slug}/index.html`, await question(q)); }
await copyFile('data/toilets.json', 'dist/toilets.json'); await writeFile('dist/.nojekyll', '');
await writeFile('dist/robots.txt', `User-agent: *\nAllow: /\nSitemap: ${BASE}sitemap.xml\n`);
await writeFile('dist/sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${['', ...d.places.map(p => `p/${encodeURIComponent(p.slug)}/`), ...d.questions.map(q => `q/${encodeURIComponent(q.slug)}/`)].map(u => `<url><loc>${BASE}${u}</loc></url>`).join('')}</urlset>`);
console.log(`${d.places.length + d.questions.length + 1}쪽을 만들었습니다.`);
