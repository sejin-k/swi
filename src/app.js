const $ = id => document.getElementById(id), NS = 'http://www.w3.org/2000/svg';
const svg = (t, a, p) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); p?.append(e); return e; };
const store = { get(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } }, set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} } };
const say = t => { $('status').className = 'long'; $('status').textContent = t; };
const map = $('map'), keyOf = t => `${t.name}|${t.lat}|${t.lng}`;
let toilets = DATA.toilets, from = { lat: DATA.place.lat, lng: DATA.place.lng }, center = { ...from }, span = 700;
let trail = [], last = null; // 끌고 온 길 [{lat,lng,min}], 빨간 곳에 들어서기 직전의 화장실
let walk = null, level = 0, warnedAt = 0, awake = null; // 같이 걷기
let wanted = false, listFailed = false, shown = 5, origin = { ...from }, whole = true; // 화장실 목록을 받은 가운데. 목록이 화면을 다 덮을 때만 빨간 곳을 칠한다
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
    svg('image', { href: `https://tile.openstreetmap.org/${z}/${i}/${j}.png`, x: (i / n - x0) / s * 100, y: (j / n - y0) / s * 100, width: size + .08, height: size + .08 }, ground).onerror = e => { e.target.remove(); $('osmerr').hidden = false; };
}
const kid = svg('g', { class: 'kid', tabindex: 0, role: 'button', 'aria-label': '아이 위치. 화살표 키로 옮깁니다.' });
svg('circle', { class: 'halo', r: 4.6 }, kid); svg('circle', { r: 1.5, cy: -2, fill: '#14342b' }, kid); svg('path', { class: 'body', d: 'M0-.5V1.6M-2 .4 0-.2 2 .4M-1.4 3.6 0 1.6 1.4 3.6' }, kid);

function draw() {
  const hold = +$('hold').value; $('holdv').textContent = hold + '분'; store.set('swi-hold', hold);
  for (const e of document.querySelectorAll('.holdtext')) e.textContent = hold + '분';
  if (hold !== shown) { shown = hold; const ol = document.querySelector('.gaps'), v = li => +li.dataset.g.split(',')[hold - 2];
    for (const li of [...ol.children].sort((a, b) => v(a) - v(b))) { li.querySelector('b').textContent = v(li) + '%'; li.querySelector('i').style.setProperty('--w', v(li) + '%'); ol.append(li); } }
  const r = plan(from, toilets.filter(t => !locked.has(keyOf(t))), { hold, now: new Date(), limit: 3 }), first = r[0];
  const ok = !!first?.inTime, soon = ok && first.min === hold, prev = trail.at(-1), moved = !prev || prev.ok !== ok || meters(prev, from) > 4;
  if (moved) { if (ok) last = null; else if (prev?.ok) last = { lat: prev.lat, lng: prev.lng, name: prev.name }; trail.push({ ...from, ok, name: first?.name }); if (trail.length > 400) trail.shift(); }
  $('sign').className = soon ? 'soon' : ok ? '' : 'none'; $('signtop').textContent = soon ? '다음 화장실, 더 멀어지면 못 닿음' : ok ? '다음 화장실' : `여기서는 ${hold}분 안에 화장실 없음`;
  $('signname').textContent = first ? first.name : '2km 안에 없음'; $('signmin').textContent = first ? first.min + '분' : ''; $('arrow').style.display = first ? '' : 'none';
  $('status').className = ''; $('status').textContent = !ok && last ? (last.name === first?.name ? '들어오기 전에 들렀어야 할 마지막 화장실입니다.' : `들어오기 전 마지막은 ${last.name}`)
    : !first ? '가까운 가게에 물어보세요.' : !ok ? '안고 가거나 가까운 가게에 물어보세요.' : first.open ? `지금 열림 (${first.hours})` : '문이 열렸는지는 자료에 없습니다.';
  if (walk !== null) warn(soon ? 1 : ok ? 0 : 2, first);
  tiles(); over.replaceChildren();
  whole = meters(origin, center) + span * .71 + reach(hold) < 2500; if (!whole) more(); $('retry').hidden = whole || !listFailed;
  $('legend').lastChild.textContent = whole ? `빨간 곳에서는 ${hold}분 안에 닿는 화장실이 자료에 없습니다.` : listFailed ? '이 근처 화장실 목록을 받지 못했습니다.' : '이 근처 화장실 목록을 받는 중입니다.';
  if (whole) { const m = svg('mask', { id: 'far' }, over), R = reach(hold) / span * 100, now = new Date(); svg('rect', { width: 100, height: 100, fill: '#fff' }, m);
    for (const t of toilets) { const [x, y] = xy(t); if (x > -R && x < 100 + R && y > -R && y < 100 + R && !locked.has(keyOf(t)) && isOpen(t.hours, now) !== false) svg('circle', { cx: x, cy: y, r: R }, m); }
    svg('rect', { class: 'far', width: 100, height: 100, mask: 'url(#far)' }, over); }
  const hits = new Set(r.map(keyOf)), inView = toilets.map(t => [t, ...xy(t)]).filter(([, x, y]) => x > 0 && x < 100 && y > 0 && y < 100);
  for (const [t, x, y] of inView) if (!hits.has(keyOf(t))) svg('rect', { class: 'wc', x: x - 1.2, y: y - 1.2, width: 2.4, height: 2.4 }, over);
  const [kx, ky] = xy(from);
  if (first) { const [x, y] = xy(first); $('arrow').style.transform = `rotate(${Math.atan2(y - ky, x - kx) * 180 / Math.PI + 90}deg)`; }
  for (let i = 1; i < trail.length; i++) { const [a, b] = xy(trail[i - 1]), [x, y] = xy(trail[i]); svg('path', { class: trail[i].ok ? 'trail' : 'trail no', d: `M${a} ${b}L${x} ${y}` }, over); }
  if (last) { const [x, y] = xy(last), g = svg('g', { class: 'post', transform: `translate(${Math.min(82, Math.max(18, x))} ${Math.max(13, y)})` }, over);
    svg('path', { d: 'M0 0V-6' }, g); svg('rect', { x: -13, y: -12.4, width: 26, height: 6.8, rx: 1 }, g); svg('text', { y: -7.5, 'text-anchor': 'middle' }, g).textContent = '여기가 마지막'; }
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
let listing;
const list = () => { if (listing) return listing; const slow = setTimeout(() => say('인터넷이 느려 화장실 목록(1.3MB)을 아직 받고 있습니다.'), 2500);
  return listing = fetch(`${ROOT}toilets.json`, { signal: AbortSignal.timeout(30000) }).then(r => { if (!r.ok) throw 0; return r.json(); }).catch(e => { listing = null; throw e; }).finally(() => clearTimeout(slow)); };
async function more() { // 처음 받은 2.5km 밖으로 나가면 전체 목록에서 다시 고른다
  if (wanted || listFailed) return; wanted = true;
  try { const all = await list(); origin = { ...center }; toilets = all.filter(t => meters(origin, t) < 2500); wanted = false; draw(); }
  catch { wanted = false; listFailed = true; $('retry').hidden = false; $('legend').lastChild.textContent = '이 근처 화장실 목록을 받지 못했습니다.'; }
}
const again = () => { if (!listFailed) return; listFailed = false; $('retry').hidden = true; draw(); };
$('retry').addEventListener('click', again);
const net = () => { $('net').hidden = navigator.onLine; if (!navigator.onLine) return; again(); $('osmerr').hidden = true; groundKey = ''; tiles(); };
addEventListener('online', net); addEventListener('offline', net);
const weeksOld = Math.floor((Date.now() - Date.parse(DATA.week)) / 604800000); // 측정 주 시작일부터 지난 주
if (weeksOld >= 3) { $('stale').hidden = false; $('stale').textContent = `이 AI 답은 ${weeksOld}주 전에 측정한 것입니다. 새 측정을 아직 읽지 못했습니다. 화장실 자료와는 상관이 없습니다.`; }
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
let drag = false, demo = false;
const restart = () => { trail = []; last = null; };
map.addEventListener('pointerdown', e => { demo = false; if (walk !== null) stop(); drag = true; map.setPointerCapture(e.pointerId); const to = back(...at(e)); if (meters(from, to) > span * .1) restart(); from = to; draw(); });
map.addEventListener('pointermove', e => { if (drag) { from = back(...at(e)); draw(); } });
for (const n of ['pointerup', 'pointercancel']) map.addEventListener(n, () => { if (!drag) return; drag = false; const [x, y] = xy(from); if (x < 12 || x > 88 || y < 12 || y > 88) { center = { ...from }; draw(); } });
kid.addEventListener('keydown', e => { const d = { ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key]; if (!d) return; e.preventDefault();
  from = { lat: from.lat + d[1] * 20 / 111320, lng: from.lng + d[0] * 20 / mx() }; const [x, y] = xy(from); if (x < 8 || x > 92 || y < 8 || y > 92) center = { ...from }; draw(); kid.focus(); });
$('hold').addEventListener('input', () => { demo = false; restart(); draw(); });
for (const [id, k] of [['in', .5], ['out', 2]]) $(id).addEventListener('click', () => { span = Math.min(2400, Math.max(300, span * k)); center = { ...from }; draw(); });
$('place').addEventListener('change', e => { location.href = `${ROOT}p/${encodeURIComponent(e.target.value)}/`; });
// 받은 위치에 아이를 세운다. 근처 자료가 없거나 목록을 못 받으면 false.
async function stand(p) {
  const pos = { lat: p.coords.latitude, lng: p.coords.longitude };
  if (meters(origin, pos) > 1500) {
    try { say('경기도 화장실 목록을 받고 있습니다.'); const near = (await list()).filter(t => meters(pos, t) < 2500);
      if (!near.length) { say('지금 계신 곳 근처 자료가 없습니다. 아직 경기도만 됩니다.'); return false; }
      restart(); toilets = near; origin = { ...pos }; center = { ...pos };
    } catch { say('화장실 목록을 받지 못했습니다. 인터넷 연결을 확인하고 다시 눌러 주세요.'); return false; }
  }
  demo = false; from = pos; const [x, y] = xy(from); if (x < 25 || x > 75 || y < 25 || y > 75) center = { ...from };
  $('placeinfo').hidden = true; draw(); return true;
}
const GPS = { enableHighAccuracy: true, timeout: 15000, maximumAge: 2000 };
const lost = e => say(e.code === 1 ? '위치 권한이 꺼져 있습니다. 브라우저 설정에서 켜거나 지도에서 아이를 옮기세요.' : '위치를 받지 못했습니다. 지도에서 아이를 옮기세요.');
$('here').addEventListener('click', () => {
  if (!navigator.geolocation) return say('이 브라우저는 위치를 알려 주지 않습니다. 지도에서 아이를 옮기세요.');
  say('위치를 찾고 있습니다.'); navigator.geolocation.getCurrentPosition(p => { restart(); stand(p); }, lost, GPS);
});
// 같이 걷기: 걷는 동안 표지판이 따라오고, 마지막 화장실에서 멀어지기 전에 소리로 알린다.
const speak = t => { try { speechSynthesis.cancel(); speechSynthesis.speak(Object.assign(new SpeechSynthesisUtterance(t), { lang: 'ko-KR' })); } catch {} };
function warn(now, first) { // 0 여유 있음, 1 더 멀어지면 못 닿음, 2 못 닿음. 위치가 흔들려도 같은 말을 되풀이하지 않게 1분에 한 번만 말한다.
  const worse = now > level; if (!worse) { level = now; return; }
  if (Date.now() - warnedAt < 60000 && now < 2) return;
  level = now; warnedAt = Date.now(); navigator.vibrate?.([200, 100, 200]);
  speak(now === 1 ? `더 멀어지면 제때 못 가요. 지금 들르세요. ${first.name}, ${first.min}분.` : last ? `제때 닿는 화장실이 자료에 없어요. 마지막 화장실은 ${last.name}.` : '제때 닿는 화장실이 자료에 없어요.');
}
const stayAwake = async () => { try { awake = await navigator.wakeLock.request('screen'); } catch {} };
function stop() { if (walk === null) return; navigator.geolocation.clearWatch(walk); walk = null; awake?.release(); awake = null; $('walk').textContent = '같이 걷기'; $('walk').setAttribute('aria-pressed', false); $('walknote').textContent = WALKNOTE; }
const WALKNOTE = $('walknote').textContent;
$('walk').addEventListener('click', () => {
  if (walk !== null) { stop(); draw(); return; }
  if (!navigator.geolocation) return say('이 브라우저는 위치를 알려 주지 않습니다. 지도에서 아이를 옮기세요.');
  demo = false; level = 0; warnedAt = 0; restart(); say('위치를 찾고 있습니다.'); speak('같이 걸을게요.'); stayAwake(); $('walk').textContent = '그만 걷기'; $('walk').setAttribute('aria-pressed', true);
  let busy = false; const id = walk = navigator.geolocation.watchPosition(async p => {
    if (busy || walk !== id) return; busy = true; const ok = await stand(p); busy = false; if (walk !== id) return;
    if (!ok) return stop();
    const far = Math.round(p.coords.accuracy); $('walknote').textContent = far > 60 ? `위치가 ${far}m까지 어긋날 수 있습니다. 하늘이 보이는 곳에서 더 정확합니다.` : '따라가는 중입니다. 화면을 켜 두세요. 멀어지기 전에 소리로 알립니다.';
  }, e => { if (walk !== id) return; if (e.code === 1) { stop(); lost(e); } else $('walknote').textContent = '위치 신호가 끊겼습니다. 잡히면 이어서 따라갑니다.'; }, GPS);
});
document.addEventListener('visibilitychange', () => { if (walk !== null && !document.hidden) stayAwake(); });
$('send').addEventListener('click', async () => {
  const text = `${$('signtop').textContent}: ${$('signname').textContent} ${$('signmin').textContent}`.trim(), url = `${location.href.split('#')[0]}#${from.lat.toFixed(5)},${from.lng.toFixed(5)},${$('hold').value}`;
  try { if (navigator.share) await navigator.share({ title: document.title, text, url }); else { await navigator.clipboard.writeText(`${text} ${url}`); $('send').textContent = '복사했습니다'; } } catch {}
});
const hash = location.hash.slice(1).split(',').map(Number), shared = hash.length === 3 && hash[0] > 36 && hash[0] < 39 && hash[1] > 126 && hash[1] < 129 && hash[2] >= 2 && hash[2] <= 15;
if (shared) { from = { lat: hash[0], lng: hash[1] }; center = { ...from }; } // 받은 주소의 자리에서 시작한다
$('hold').value = shared ? hash[2] : store.get('swi-hold', 5); diary(); draw();
// 처음 온 사람에게 한 번만, 아이가 빨간 곳으로 걸어 들어가는 모습을 보여 준다. 지도를 만지면 멈춘다.
if (!shared && !store.get('swi-seen', false) && !matchMedia('(prefers-reduced-motion:reduce)').matches) {
  const start = { ...from }, hold = +$('hold').value, now = new Date(), ways = [];
  const go = (k, m) => ({ lat: start.lat + Math.sin(k * Math.PI / 8) * m / 111195, lng: start.lng + Math.cos(k * Math.PI / 8) * m / mx() });
  const fine = p => !!plan(p, toilets, { hold, now, limit: 1 })[0]?.inTime;
  if (fine(start)) for (let k = 0; k < 16; k++) for (let m = 20; m <= 300; m += 10) if (!fine(go(k, m))) { ways.push([m, k]); break; }
  const best = ways.sort((a, b) => a[0] - b[0]).find(([m]) => m >= 60) ?? ways[0];
  if (best) { demo = true; const t0 = performance.now() + 900, end = Math.min(330, best[0] + 25);
    const step = t => { if (!demo) return; const e = Math.min(1, Math.max(0, (t - t0) / 2600)); if (e > 0) { from = go(best[1], end * e); draw(); } if (e < 1) requestAnimationFrame(step); else demo = false; }; requestAnimationFrame(step); }
}
store.set('swi-seen', true);
