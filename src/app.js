const $ = id => document.getElementById(id), NS = 'http://www.w3.org/2000/svg';
const svg = (t, a, p) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); p?.append(e); return e; };
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
const map = $('map'), keyOf = t => `${t.name}|${t.lat}|${t.lng}`;
let toilets = DATA.toilets, from = { lat: DATA.place.lat, lng: DATA.place.lng }, center = { ...from }, span = 700;
let shown = 5, origin = { ...from }, whole = true; // 화장실 목록을 받은 가운데. 목록이 화면을 다 덮을 때만 빨간 곳을 칠한다
const today = new Date().toDateString(), lock = store.get('swi-locked', {}); let locked = new Set(lock.day === today ? lock.keys : []);
const mx = () => 111320 * Math.cos(center.lat * Math.PI / 180);
// 지도 타일과 같은 웹 메르카토르 좌표(0~1)를 쓴다.
const wx = p => (p.lng + 180) / 360, wy = p => .5 - Math.log(Math.tan(Math.PI / 4 + p.lat * Math.PI / 360)) / (2 * Math.PI);
const ws = () => span / (40075017 * Math.cos(center.lat * Math.PI / 180)); // 화면 폭이 세계 폭에서 차지하는 비율
const xy = p => [50 + (wx(p) - wx(center)) / ws() * 100, 50 + (wy(p) - wy(center)) / ws() * 100];
const back = (x, y) => ({ lng: (wx(center) + (x - 50) / 100 * ws()) * 360 - 180, lat: Math.atan(Math.sinh(Math.PI * (1 - 2 * (wy(center) + (y - 50) / 100 * ws())))) * 180 / Math.PI });
const ground = svg('g', { class: 'ground' }), over = svg('g', {}); map.append(ground, over); let groundKey = '';
function tiles() { // 가운데나 배율이 바뀔 때만 다시 그린다
  const key = [center.lat, center.lng, span].join(); if (key === groundKey) return; groundKey = key; ground.replaceChildren();
  const s = ws(), z = Math.min(19, Math.round(Math.log2(2.6 / s))), n = 2 ** z, x0 = wx(center) - s / 2, y0 = wy(center) - s / 2, size = 100 / s / n;
  for (let i = Math.floor(x0 * n); i <= (x0 + s) * n; i++) for (let j = Math.floor(y0 * n); j <= (y0 + s) * n; j++)
    svg('image', { href: `https://tile.openstreetmap.org/${z}/${i}/${j}.png`, x: (i / n - x0) / s * 100, y: (j / n - y0) / s * 100, width: size + .08, height: size + .08 }, ground);
}
const kid = svg('g', { class: 'kid', tabindex: 0, role: 'button', 'aria-label': '아이 위치. 화살표 키로 옮깁니다.' });
svg('circle', { class: 'halo', r: 4.6 }, kid); svg('circle', { r: 1.5, cy: -2, fill: '#14342b' }, kid); svg('path', { class: 'body', d: 'M0-.5V1.6M-2 .4 0-.2 2 .4M-1.4 3.6 0 1.6 1.4 3.6' }, kid);

function draw() {
  const hold = +$('hold').value; $('holdv').textContent = hold + '분'; store.set('swi-hold', hold);
  for (const e of document.querySelectorAll('.holdtext')) e.textContent = hold + '분';
  if (hold !== shown) { shown = hold; const ol = document.querySelector('.gaps'), v = li => +li.dataset.g.split(',')[hold - 2];
    for (const li of [...ol.children].sort((a, b) => v(b) - v(a))) { li.querySelector('b').textContent = v(li) + '%'; li.querySelector('i').style.setProperty('--w', v(li) + '%'); ol.append(li); } }
  const r = plan(from, toilets.filter(t => !locked.has(keyOf(t))), { hold, now: new Date(), limit: 3 }), first = r[0];
  $('status').textContent = !first ? '2km 안에 열린 화장실이 자료에 없습니다. 가까운 가게에 물어보세요.'
    : first.inTime ? `아이 걸음 ${first.min}분, ${first.name}. ${first.open ? '지금 출발하세요.' : '문이 열렸는지는 자료에 없습니다.'}` : `가장 가까운 곳도 아이 걸음 ${first.min}분입니다. 안고 가거나 가게에 물어보세요.`;
  tiles(); over.replaceChildren();
  whole = meters(origin, center) + span * .71 + reach(hold) < 2500; if (!whole) more();
  $('legend').lastChild.textContent = whole ? `빨간 곳에서는 ${hold}분 안에 닿는 화장실이 자료에 없습니다.` : '이 근처 화장실 목록을 받는 중입니다.';
  if (whole) { const m = svg('mask', { id: 'far' }, over), R = reach(hold) / span * 100, now = new Date(); svg('rect', { width: 100, height: 100, fill: '#fff' }, m);
    for (const t of toilets) { const [x, y] = xy(t); if (x > -R && x < 100 + R && y > -R && y < 100 + R && !locked.has(keyOf(t)) && isOpen(t.hours, now) !== false) svg('circle', { cx: x, cy: y, r: R }, m); }
    svg('rect', { class: 'far', width: 100, height: 100, mask: 'url(#far)' }, over); }
  const hits = new Set(r.map(keyOf)), inView = toilets.map(t => [t, ...xy(t)]).filter(([, x, y]) => x > 0 && x < 100 && y > 0 && y < 100);
  for (const [t, x, y] of inView) if (!hits.has(keyOf(t))) svg('rect', { class: 'wc', x: x - 1.2, y: y - 1.2, width: 2.4, height: 2.4 }, over);
  const [kx, ky] = xy(from);
  if (first) { const [x, y] = xy(first), d = Math.hypot(x - kx, y - ky), a = Math.atan2(y - ky, x - kx);
    for (let s = 6, i = 0; s < d - 2; s += 2.4, i++) { const o = i % 2 ? .9 : -.9;
      svg('ellipse', { class: first.inTime ? 'step' : 'step no', rx: 1, ry: .55, transform: `translate(${kx + Math.cos(a) * s - Math.sin(a) * o} ${ky + Math.sin(a) * s + Math.cos(a) * o}) rotate(${a * 180 / Math.PI})` }, over); } }
  r.forEach((t, i) => { const [x, y] = xy(t); if (x < 0 || x > 100 || y < 0 || y > 100) return;
    svg('rect', { class: 'wc hit', x: x - 2, y: y - 2, width: 4, height: 4 }, over);
    if (!i) { const g = svg('text', { class: 'tag', x: Math.min(80, Math.max(20, x)), y: y < 10 || (y > ky && y < 92) ? y + 6.4 : y - 3.6, 'text-anchor': 'middle' }, over); g.textContent = t.name.length > 14 ? t.name.slice(0, 13) + '…' : t.name; } });
  const bar = 100 / span * 100; svg('path', { class: 'bar', d: `M4 95.5V97H${4 + bar}V95.5` }, over); svg('text', { class: 'tag', x: 4, y: 93.6 }, over).textContent = '100m';
  kid.setAttribute('transform', `translate(${kx} ${ky})`); if (!kid.isConnected) map.append(kid);
  $('list').replaceChildren(...r.map(t => {
    const li = document.createElement('li'); if (!t.inTime) li.className = 'late';
    const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; e.textContent = text ?? ''; return e; };
    const row = el('div', 'row'); row.append(el('span', 'name', t.name), el('span', 'min', `${t.min}분`));
    const facts = [t.open ? `지금 열림 (${t.hours})` : `여는 시간 확인 안 됨${t.hours ? ` (자료에는 “${t.hours}”)` : ''}`, t.kid && '어린이 변기 있음', t.diaper && '기저귀교환대 있음', t.more && `바로 옆에 ${t.more}곳 더`, `${t.year}년 자료`].filter(Boolean).join(', ');
    const act = el('div', 'act'), go = el('a', 'go', '길찾기'), did = el('button', '', '쉬 했어요'), no = el('button', '', '잠겼어요'); no.type = did.type = 'button'; did.onclick = () => note(t.name);
    go.href = `https://map.kakao.com/link/to/${encodeURIComponent(t.name)},${t.lat},${t.lng}`; go.target = '_blank'; go.rel = 'noopener';
    no.onclick = () => { locked.add(keyOf(t)); store.set('swi-locked', { day: today, keys: [...locked] }); draw(); };
    act.append(go, did, no); li.append(row, el('p', 'facts', facts), act); return li;
  }));
}
let wanted = false, listing;
const list = () => listing ??= fetch(`${ROOT}toilets.json`).then(r => { if (!r.ok) throw 0; return r.json(); }).catch(e => { listing = null; throw e; });
async function more() { // 처음 받은 2.5km 밖으로 나가면 전체 목록에서 다시 고른다
  if (wanted) return; wanted = true;
  try { const all = await list(); origin = { ...center }; toilets = all.filter(t => meters(origin, t) < 2500); wanted = false; draw(); }
  catch { $('legend').lastChild.textContent = '이 근처 화장실 목록을 받지 못했습니다. 인터넷 연결을 확인하세요.'; setTimeout(() => { wanted = false; }, 5000); }
}
const clock = t => new Date(t).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' }), long = m => m < 60 ? `${m}분` : `${Math.floor(m / 60)}시간${m % 60 ? ` ${m % 60}분` : ''}`;
function diary() {
  const log = store.get('swi-log', []), last = log.at(-1); $('undo').hidden = !last || Date.now() - last.t > 600000;
  if (!last) { $('diarytext').textContent = '다녀올 때마다 [쉬 했어요]를 누르면 우리 아이가 보통 얼마 만에 가는지 알려 줍니다.'; return; }
  const ago = Math.floor((Date.now() - last.t) / 60000), r = rhythm(log.map(x => x.t)), same = new Date(last.t).toDateString() === new Date().toDateString();
  $('diarytext').textContent = (same ? `마지막 쉬는 ${clock(last.t)}${last.name ? `, ${last.name}` : ''}. ${ago < 1 ? '방금 적었습니다.' : `${long(ago)} 지났습니다.`}` : '오늘은 아직 적은 것이 없습니다.')
    + (r ? ` 우리 아이는 보통 ${long(r.every)}마다 갑니다(간격 ${r.count}번).${same ? ` 다음은 ${clock(last.t + r.every * 60000)}쯤입니다.` : ''}` : ` 지금까지 ${log.length}번 적었습니다. 같은 날 간격이 3번 모이면 보통 얼마 만에 가는지 알려 줍니다.`);
}
function note(name = '') { store.set('swi-log', [...store.get('swi-log', []), { t: Date.now(), name }].slice(-300)); diary(); $('diary').scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth' }); }
$('did').addEventListener('click', () => note()); $('undo').addEventListener('click', () => { store.set('swi-log', store.get('swi-log', []).slice(0, -1)); diary(); }); setInterval(diary, 30000);
const at = e => { const b = map.getBoundingClientRect(); return [(e.clientX - b.left) / b.width * 100, (e.clientY - b.top) / b.height * 100].map(v => Math.min(96, Math.max(4, v))); };
let drag = false;
map.addEventListener('pointerdown', e => { drag = true; map.setPointerCapture(e.pointerId); from = back(...at(e)); draw(); });
map.addEventListener('pointermove', e => { if (drag) { from = back(...at(e)); draw(); } });
for (const n of ['pointerup', 'pointercancel']) map.addEventListener(n, () => { if (!drag) return; drag = false; const [x, y] = xy(from); if (x < 12 || x > 88 || y < 12 || y > 88) { center = { ...from }; draw(); } });
kid.addEventListener('keydown', e => { const d = { ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key]; if (!d) return; e.preventDefault();
  from = { lat: from.lat + d[1] * 20 / 111320, lng: from.lng + d[0] * 20 / mx() }; const [x, y] = xy(from); if (x < 8 || x > 92 || y < 8 || y > 92) center = { ...from }; draw(); kid.focus(); });
$('hold').addEventListener('input', draw);
for (const [id, k] of [['in', .5], ['out', 2]]) $(id).addEventListener('click', () => { span = Math.min(2400, Math.max(300, span * k)); center = { ...from }; draw(); });
$('place').addEventListener('change', e => { location.href = `${ROOT}p/${encodeURIComponent(e.target.value)}/`; });
$('here').addEventListener('click', () => {
  const say = t => { $('status').textContent = t; };
  if (!navigator.geolocation) return say('이 브라우저는 위치를 알려 주지 않습니다. 지도에서 아이를 옮기세요.');
  say('위치를 찾고 있습니다.');
  navigator.geolocation.getCurrentPosition(async p => {
    const pos = { lat: p.coords.latitude, lng: p.coords.longitude };
    try { say('경기도 화장실 목록을 받고 있습니다.'); const all = await list(), near = all.filter(t => meters(pos, t) < 2500);
      if (!near.length) return say('지금 계신 곳 근처 자료가 없습니다. 아직 경기도만 됩니다.');
      toilets = near; origin = { ...pos }; from = pos; center = { ...pos }; $('placeinfo').hidden = true; draw();
    } catch { say('화장실 목록을 받지 못했습니다. 인터넷 연결을 확인하고 다시 눌러 주세요.'); }
  }, () => say('위치를 받지 못했습니다. 지도에서 아이를 옮기세요.'), { enableHighAccuracy: true, timeout: 8000 });
});
$('send').addEventListener('click', async () => {
  const text = $('status').textContent, url = location.href;
  try { if (navigator.share) await navigator.share({ title: document.title, text, url }); else { await navigator.clipboard.writeText(`${text} ${url}`); $('send').textContent = '복사했습니다'; } } catch {}
});
$('hold').value = store.get('swi-hold', 5); diary(); draw();
