// 미리 들를 화장실: 그은 길을 15m마다 짚어 보고, 빨간 곳에 들어서기 전 마지막 화장실을 차례로 뽑는다.
const LONG_ENOUGH = 150; // 이보다 짧으면 길이라기보다 아이를 옮겨 본 것이다
let finishing = 0;
async function finish() {
  const turn = ++finishing,
    path = trail.map(({ lat, lng }) => ({ lat, lng })),
    hold = +$('hold').value;
  let length = 0;
  for (let i = 1; i < path.length; i++) length += meters(path[i - 1], path[i]);
  if (length < LONG_ENOUGH) {
    way = null;
    $('route').hidden = true;
    return;
  }
  let pool = toilets;
  if (path.some((p) => meters(origin, p) > 1900)) {
    // 처음 받은 목록이 길을 다 덮지 못한다
    try {
      pool = await list();
    } catch {
      if (turn === finishing)
        showRoute('이 길 근처 화장실 목록을 받지 못했습니다. 인터넷 연결을 확인하고 다시 그어 주세요.');
      return;
    }
    if (turn !== finishing || drag) return;
  }
  const near = pool.filter((t) => !locked.has(keyOf(t)) && path.some((p) => meters(p, t) < reach(hold) + 20)),
    now = new Date();
  way = route(path, (p) => plan(p, near, { hold, now, limit: 1 })[0]);
  trail = way.points;
  const end = trail.at(-1),
    lastOk = trail.findLast((p) => p.ok);
  last = end.ok || !lastOk ? null : { lat: lastOk.lat, lng: lastOk.lng, name: lastOk.name };
  const walkText = `그은 길은 약 ${way.meters}m, 아이 걸음으로 ${way.minutes}분입니다.`;
  showRoute(
    way.stops.length
      ? `${walkText} 아이가 마렵다고 하기 전에 아래 화장실에 먼저 다녀오세요. 지나치면 한동안 제때 갈 곳이 없습니다.${way.startsRed ? ' 출발하는 자리도 빨간 곳이라 나서기 전에 한 번 다녀오세요.' : ''}`
      : way.startsRed
        ? `${walkText} 출발하는 자리부터 빨간 곳이라 나서기 전에 다녀오세요.`
        : `${walkText} 어디서든 ${hold}분 안에 닿는 화장실이 있습니다.`,
  );
  if (way.stops.some((x) => xy(x).some((v) => v < 3 || v > 97))) fit();
  draw();
}
// 길과 들를 곳이 모두 보이게 지도를 맞춘다.
function fit() {
  const all = [...trail, ...way.stops],
    lat = all.map((p) => p.lat),
    lng = all.map((p) => p.lng),
    low = { lat: Math.min(...lat), lng: Math.min(...lng) },
    high = { lat: Math.max(...lat), lng: Math.max(...lng) };
  center = { lat: (low.lat + high.lat) / 2, lng: (low.lng + high.lng) / 2 };
  span = Math.min(2400, Math.max(300, 1.35 * Math.max((high.lat - low.lat) * 111195, (high.lng - low.lng) * mx())));
}
function showRoute(text) {
  const stops = way?.stops ?? [];
  $('routetext').textContent = text;
  $('routehead').textContent = stops.length ? `미리 들를 화장실 ${stops.length}곳` : '이 길은';
  $('stops').replaceChildren(
    ...stops.map((s) => {
      const li = document.createElement('li'),
        name = document.createElement('b'),
        why = document.createElement('span');
      name.textContent = s.name;
      why.textContent = `여기를 지나면 약 ${s.red}분 걷는 동안 ${$('hold').value}분 안에 닿는 화장실이 없습니다`;
      li.append(name, why);
      return li;
    }),
  );
  $('route').hidden = false;
}
// 들를 화장실 자리에 차례 번호를 단다.
function drawStops() {
  way?.stops.forEach((s, i) => {
    const [x, y] = xy(s);
    if (x < 0 || x > 100 || y < 0 || y > 100) return;
    svg('circle', { class: 'stop', cx: x, cy: y, r: 3.4 }, over);
    svg('text', { class: 'stopno', x, y: y + 1.6, 'text-anchor': 'middle' }, over).textContent = i + 1;
  });
}
// 그은 길을 주소에 담고 되살린다. 점은 40개까지만 담는다.
const packed = () => {
  const each = Math.ceil(trail.length / 40);
  return trail
    .filter((_, i) => i % each === 0 || i === trail.length - 1)
    .map((p) => `~${p.lat.toFixed(5)},${p.lng.toFixed(5)}`)
    .join('');
};
const unpack = (parts) => {
  const points = parts
    .slice(0, 60)
    .map((x) => x.split(',').map(Number))
    .filter(([lat, lng]) => lat > 36 && lat < 39 && lng > 126 && lng < 129);
  trail = points.map(([lat, lng]) => ({ lat, lng, ok: true }));
};
