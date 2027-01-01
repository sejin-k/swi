// 지도와 표지판. 아이가 선 자리(from)가 바뀔 때마다 draw()가 전부 다시 그린다.
const map = $('map'),
  keyOf = (t) => `${t.name}|${t.lat}|${t.lng}`;
let toilets = DATA.toilets,
  from = { lat: DATA.place.lat, lng: DATA.place.lng },
  center = { ...from },
  span = 700;
let trail = [],
  last = null, // 끌고 온 길 [{lat,lng,ok,name}], 빨간 곳에 들어서기 직전의 화장실
  way = null; // 다 그은 길의 결과. route.js가 채운다
let walk = null,
  level = 0,
  warnedAt = 0,
  awake = null; // 같이 걷기
let wanted = false,
  listFailed = false,
  shown = 5,
  origin = { ...from },
  whole = true; // 화장실 목록을 받은 가운데. 목록이 화면을 다 덮을 때만 빨간 곳을 칠한다
const today = new Date().toDateString(),
  lock = store.get('swi-locked', {});
let locked = new Set(lock.day === today ? lock.keys : []);
const mx = () => 111320 * Math.cos((center.lat * Math.PI) / 180);
// 지도 타일과 같은 웹 메르카토르 좌표(0~1)를 쓴다.
const wx = (p) => (p.lng + 180) / 360,
  wy = (p) => 0.5 - Math.log(Math.tan(Math.PI / 4 + (p.lat * Math.PI) / 360)) / (2 * Math.PI);
const ws = () => span / (40075017 * Math.cos((center.lat * Math.PI) / 180)); // 화면 폭이 세계 폭에서 차지하는 비율
const xy = (p) => [50 + ((wx(p) - wx(center)) / ws()) * 100, 50 + ((wy(p) - wy(center)) / ws()) * 100];
const back = (x, y) => ({
  lng: (wx(center) + ((x - 50) / 100) * ws()) * 360 - 180,
  lat: (Math.atan(Math.sinh(Math.PI * (1 - 2 * (wy(center) + ((y - 50) / 100) * ws())))) * 180) / Math.PI,
});
const ground = svg('g', { class: 'ground' }),
  over = svg('g', {});
map.append(ground, over);
let groundKey = '';
function tiles() {
  // 가운데나 배율이 바뀔 때만 다시 그린다
  const key = [center.lat, center.lng, span].join();
  if (key === groundKey) return;
  groundKey = key;
  ground.replaceChildren();
  const s = ws(),
    z = Math.min(19, Math.round(Math.log2(2.6 / s))),
    n = 2 ** z,
    x0 = wx(center) - s / 2,
    y0 = wy(center) - s / 2,
    size = 100 / s / n;
  for (let i = Math.floor(x0 * n); i <= (x0 + s) * n; i++)
    for (let j = Math.floor(y0 * n); j <= (y0 + s) * n; j++)
      svg(
        'image',
        {
          href: `https://tile.openstreetmap.org/${z}/${i}/${j}.png`,
          x: ((i / n - x0) / s) * 100,
          y: ((j / n - y0) / s) * 100,
          width: size + 0.08,
          height: size + 0.08,
        },
        ground,
      ).onerror = (e) => {
        e.target.remove();
        $('osmerr').hidden = false;
      };
}
const kid = svg('g', { class: 'kid', tabindex: 0, role: 'button', 'aria-label': '아이 위치. 화살표 키로 옮깁니다.' });
svg('circle', { class: 'halo', r: 4.6 }, kid);
svg('circle', { r: 1.5, cy: -2, fill: '#14342b' }, kid);
svg('path', { class: 'body', d: 'M0-.5V1.6M-2 .4 0-.2 2 .4M-1.4 3.6 0 1.6 1.4 3.6' }, kid);

function draw() {
  const hold = +$('hold').value;
  $('holdv').textContent = hold + '분';
  store.set('swi-hold', hold);
  for (const e of document.querySelectorAll('.holdtext')) e.textContent = hold + '분';
  if (hold !== shown) {
    shown = hold;
    const ol = document.querySelector('.gaps'),
      v = (li) => +li.dataset.g.split(',')[hold - 2];
    for (const li of [...ol.children].sort((a, b) => v(a) - v(b))) {
      li.querySelector('b').textContent = v(li) + '%';
      li.querySelector('i').style.setProperty('--w', v(li) + '%');
      ol.append(li);
    }
  }
  const r = plan(
      from,
      toilets.filter((t) => !locked.has(keyOf(t))),
      { hold, now: new Date(), limit: 3 },
    ),
    first = r[0];
  const ok = !!first?.inTime,
    soon = ok && first.min === hold,
    prev = trail.at(-1),
    moved = !prev || prev.ok !== ok || meters(prev, from) > 4;
  if (moved) {
    if (ok) last = null;
    else if (prev?.ok) last = { lat: prev.lat, lng: prev.lng, name: prev.name };
    trail.push({ ...from, ok, name: first?.name });
    if (trail.length > 400) trail.shift();
  }
  $('sign').className = soon ? 'soon' : ok ? '' : 'none';
  $('signtop').textContent = soon
    ? '다음 화장실, 더 멀어지면 못 닿음'
    : ok
      ? '다음 화장실'
      : `여기서는 ${hold}분 안에 화장실 없음`;
  $('signname').textContent = first ? first.name : '2km 안에 없음';
  $('signmin').textContent = first ? first.min + '분' : '';
  $('arrow').style.display = first ? '' : 'none';
  $('status').className = '';
  $('status').textContent =
    !ok && last
      ? last.name === first?.name
        ? '들어오기 전에 들렀어야 할 마지막 화장실입니다.'
        : `들어오기 전 마지막은 ${last.name}`
      : !first
        ? '가까운 가게에 물어보세요.'
        : !ok
          ? '안고 가거나 가까운 가게에 물어보세요.'
          : first.open
            ? `지금 열림 (${first.hours})`
            : '문이 열렸는지는 자료에 없습니다.';
  if (walk !== null) warn(soon ? 1 : ok ? 0 : 2, first);
  tiles();
  over.replaceChildren();
  whole = meters(origin, center) + span * 0.71 + reach(hold) < 2500;
  if (!whole) more();
  $('retry').hidden = whole || !listFailed;
  $('legend').lastChild.textContent = whole
    ? `빨간 곳에서는 ${hold}분 안에 닿는 화장실이 자료에 없습니다.`
    : listFailed
      ? '이 근처 화장실 목록을 받지 못했습니다.'
      : '이 근처 화장실 목록을 받는 중입니다.';
  if (whole) {
    const m = svg('mask', { id: 'far' }, over),
      R = (reach(hold) / span) * 100,
      now = new Date();
    svg('rect', { width: 100, height: 100, fill: '#fff' }, m);
    for (const t of toilets) {
      const [x, y] = xy(t);
      if (x > -R && x < 100 + R && y > -R && y < 100 + R && !locked.has(keyOf(t)) && isOpen(t.hours, now) !== false)
        svg('circle', { cx: x, cy: y, r: R }, m);
    }
    svg('rect', { class: 'far', width: 100, height: 100, mask: 'url(#far)' }, over);
  }
  const hits = new Set(r.map(keyOf)),
    inView = toilets.map((t) => [t, ...xy(t)]).filter(([, x, y]) => x > 0 && x < 100 && y > 0 && y < 100);
  for (const [t, x, y] of inView)
    if (!hits.has(keyOf(t))) svg('rect', { class: 'wc', x: x - 1.2, y: y - 1.2, width: 2.4, height: 2.4 }, over);
  const [kx, ky] = xy(from);
  if (first) {
    const [x, y] = xy(first);
    $('arrow').style.transform = `rotate(${(Math.atan2(y - ky, x - kx) * 180) / Math.PI + 90}deg)`;
  }
  for (let i = 1; i < trail.length; i++) {
    const [a, b] = xy(trail[i - 1]),
      [x, y] = xy(trail[i]);
    svg('path', { class: trail[i].ok ? 'trail' : 'trail no', d: `M${a} ${b}L${x} ${y}` }, over);
  }
  if (last) {
    const [x, y] = xy(last),
      g = svg(
        'g',
        { class: 'post', transform: `translate(${Math.min(82, Math.max(18, x))} ${Math.max(13, y)})` },
        over,
      );
    svg('path', { d: 'M0 0V-6' }, g);
    svg('rect', { x: -13, y: -12.4, width: 26, height: 6.8, rx: 1 }, g);
    svg('text', { y: -7.5, 'text-anchor': 'middle' }, g).textContent = '여기가 마지막';
  }
  if (first) {
    const [x, y] = xy(first),
      d = Math.hypot(x - kx, y - ky),
      a = Math.atan2(y - ky, x - kx);
    for (let s = 6, i = 0; s < d - 2; s += 2.4, i++) {
      const o = i % 2 ? 0.9 : -0.9;
      svg(
        'ellipse',
        {
          class: first.inTime ? 'step' : 'step no',
          rx: 1,
          ry: 0.55,
          transform: `translate(${kx + Math.cos(a) * s - Math.sin(a) * o} ${ky + Math.sin(a) * s + Math.cos(a) * o}) rotate(${(a * 180) / Math.PI})`,
        },
        over,
      );
    }
  }
  r.forEach((t, i) => {
    const [x, y] = xy(t);
    if (x < 0 || x > 100 || y < 0 || y > 100) return;
    svg('rect', { class: 'wc hit', x: x - 2, y: y - 2, width: 4, height: 4 }, over);
    if (!i) {
      const g = svg(
        'text',
        {
          class: 'tag',
          x: Math.min(80, Math.max(20, x)),
          y: y < 10 || (y > ky && y < 92) ? y + 6.4 : y - 3.6,
          'text-anchor': 'middle',
        },
        over,
      );
      g.textContent = t.name.length > 14 ? t.name.slice(0, 13) + '…' : t.name;
    }
  });
  drawStops();
  const bar = (100 / span) * 100;
  svg('path', { class: 'bar', d: `M4 95.5V97H${4 + bar}V95.5` }, over);
  svg('text', { class: 'tag', x: 4, y: 93.6 }, over).textContent = '100m';
  kid.setAttribute('transform', `translate(${kx} ${ky})`);
  if (!kid.isConnected) map.append(kid);
  $('list').replaceChildren(
    ...r.map((t) => {
      const li = document.createElement('li');
      if (!t.inTime) li.className = 'late';
      const el = (tag, cls, text) => {
        const e = document.createElement(tag);
        if (cls) e.className = cls;
        e.textContent = text ?? '';
        return e;
      };
      const row = el('div', 'row');
      row.append(el('span', 'name', t.name), el('span', 'min', `${t.min}분`));
      const facts = [
        t.open ? `지금 열림 (${t.hours})` : `여는 시간 확인 안 됨${t.hours ? ` (자료에는 “${t.hours}”)` : ''}`,
        t.kid && '어린이 변기 있음',
        t.diaper && '기저귀교환대 있음',
        t.more && `바로 옆에 ${t.more}곳 더`,
        `${t.year}년 자료`,
      ]
        .filter(Boolean)
        .join(', ');
      const act = el('div', 'act'),
        go = el('a', 'go', '길찾기'),
        did = el('button', '', '쉬 했어요'),
        no = el('button', '', '잠겼어요');
      no.type = did.type = 'button';
      did.onclick = () => note(t.name);
      go.href = `https://map.kakao.com/link/to/${encodeURIComponent(t.name)},${t.lat},${t.lng}`;
      go.target = '_blank';
      go.rel = 'noopener';
      no.onclick = () => {
        locked.add(keyOf(t));
        store.set('swi-locked', { day: today, keys: [...locked] });
        draw();
      };
      act.append(go, did, no);
      li.append(row, el('p', 'facts', facts), act);
      return li;
    }),
  );
}
