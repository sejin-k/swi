// 브라우저와 테스트가 함께 쓰는 계산. 걷는 시간은 직선거리로 어림한 값이다.
export const DETOUR = 1.3; // 직선거리 대비 실제 길 (가정)
export const CHILD_MPM = 50; // 아이 걸음, 분당 미터 = 시속 3km (가정)

export function meters(a, b) {
  const r = Math.PI / 180,
    R = 6371000;
  const dLat = (b.lat - a.lat) * r,
    dLng = (b.lng - a.lng) * r;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}
export const walkMinutes = (m) => Math.max(1, Math.ceil((m * DETOUR) / CHILD_MPM));

// 여닫는 시각을 확실히 읽을 때만 true/false. "정시", "9시간", "연중무휴"처럼 알 수 없으면 null이다.
export function isOpen(hours, date) {
  if (!hours || !date) return null;
  let h = hours.replace(/\s/g, '');
  if (h.startsWith('(')) {
    // (평일)09:00~18:00+(주말)10:00~17:00+(공휴일)...
    const part = h.split('+').find((x) => x.startsWith([0, 6].includes(date.getDay()) ? '(주말)' : '(평일)'));
    if (!part) return null;
    h = part.replace(/^\(..\)/, '');
  }
  if (/^(24시간?|상시|상시개방|24시간개방)$/.test(h)) return true;
  const m = h.match(/^(\d{1,2})(?::(\d{2})|시)[~\-–](\d{1,2})(?::(\d{2})|시)$/);
  if (!m) return null;
  const s = +m[1] * 60 + +(m[2] ?? 0),
    e = +m[3] * 60 + +(m[4] ?? 0);
  if (s > 1440 || e > 1440 || s === e) return null;
  const n = date.getHours() * 60 + date.getMinutes();
  return s < e ? n >= s && n < e : n >= s || n < e;
}

export function plan(from, toilets, { hold = 5, now = new Date(), limit = 5 } = {}) {
  // 저녁 6시부터 아침 9시까지는 여는 시간을 모르는 곳이 닫혔을 수 있어, 제때 닿으면서 열린 것이 확인된 곳을 먼저 권한다.
  const h = now ? now.getHours() : 12,
    night = h < 9 || h >= 18,
    sure = (t) => (night && !(t.open === true && t.inTime) ? 1 : 0);
  const near = toilets
    .filter((t) => Number.isFinite(t.lat) && Number.isFinite(t.lng))
    .map((t) => {
      const m = meters(from, t);
      const min = walkMinutes(m);
      return { ...t, meters: Math.round(m), min, open: isOpen(t.hours, now), inTime: min <= hold };
    })
    .filter((t) => t.open !== false && t.meters <= 2000)
    .sort(
      (a, b) =>
        (a.min > 15) - (b.min > 15) ||
        sure(a) - sure(b) ||
        a.min - b.min ||
        (b.open === true) - (a.open === true) ||
        (b.kid === true) - (a.kid === true) ||
        a.meters - b.meters,
    );
  // 15분이 넘는 곳은 급할 때 쓸모가 없다. 전부 멀면 가장 가까운 한 곳만 보인다.
  const usable = near.filter((t) => t.min <= 15);
  const out = []; // 40m 안에 붙은 화장실은 같은 건물로 보고 하나로 묶는다
  for (const t of usable.length ? usable : near.slice(0, 1)) {
    const same = out.find((o) => meters(o, t) < 40);
    if (same) same.more++;
    else if (out.length < limit) out.push({ ...t, more: 0 });
  }
  return out;
}

// 아이가 hold분 안에 갈 수 있는 직선거리(m). walkMinutes(m) <= hold 와 같은 조건이다.
export const reach = (hold) => (hold * CHILD_MPM) / DETOUR;

// 가운데에서 반경 radius 안을 step 간격으로 나눠, hold분 안에 닿는 화장실이 없는 자리의 비율(%)
export function gap(center, toilets, hold, radius = 500, step = 20) {
  const ky = 111195,
    kx = ky * Math.cos((center.lat * Math.PI) / 180),
    r2 = reach(hold) ** 2;
  const pts = toilets
    .map((t) => [(t.lng - center.lng) * kx, (t.lat - center.lat) * ky])
    .filter(([x, y]) => Math.hypot(x, y) < radius + reach(hold));
  let all = 0,
    red = 0;
  for (let y = -radius; y <= radius; y += step)
    for (let x = -radius; x <= radius; x += step) {
      if (x * x + y * y > radius * radius) continue;
      all++;
      if (!pts.some(([a, b]) => (a - x) ** 2 + (b - y) ** 2 <= r2)) red++;
    }
  return Math.round((red / all) * 100);
}

// 쉬 한 시각(ms)들에서 보통 간격(분)을 낸다. 같은 날 10분~6시간 간격만 보고, 3번 이상 있을 때만 말한다.
export function rhythm(times) {
  const s = [...times].sort((a, b) => a - b),
    gaps = [];
  for (let i = 1; i < s.length; i++) {
    const m = (s[i] - s[i - 1]) / 60000;
    if (m >= 10 && m <= 360 && new Date(s[i]).toDateString() === new Date(s[i - 1]).toDateString()) gaps.push(m);
  }
  if (gaps.length < 3) return null;
  gaps.sort((a, b) => a - b);
  const h = gaps.length >> 1;
  return { count: gaps.length, every: Math.round(gaps.length % 2 ? gaps[h] : (gaps[h - 1] + gaps[h]) / 2) };
}

// 길(path)을 step 간격으로 짚어 가며, 제때 닿던 곳에서 못 닿는 곳으로 넘어가기 직전의 화장실을 차례로 모은다.
// find(점)은 그 자리에서 권할 화장실({name, lat, lng, inTime}) 또는 undefined를 준다.
export function route(path, find, step = 15) {
  const points = [];
  let length = 0;
  path.forEach((p, i) => {
    if (!i) return points.push({ lat: p.lat, lng: p.lng });
    const a = path[i - 1],
      m = meters(a, p),
      n = Math.max(1, Math.ceil(m / step));
    length += m;
    for (let k = 1; k <= n; k++)
      points.push({ lat: a.lat + ((p.lat - a.lat) * k) / n, lng: a.lng + ((p.lng - a.lng) * k) / n });
  });
  const stops = [];
  let before = null, // 마지막으로 제때 닿던 화장실
    red = 0;
  const close = () => {
    // 30m도 안 되는 빨간 곳은 지나치는 것으로 본다
    if (before && red >= 30) {
      const same = stops.find((s) => s.lat === before.lat && s.lng === before.lng);
      if (same) same.redMeters += red;
      else stops.push({ name: before.name, lat: before.lat, lng: before.lng, redMeters: red });
    }
    red = 0;
  };
  points.forEach((p, i) => {
    const t = find(p);
    p.ok = !!t?.inTime;
    p.name = t?.name;
    if (!p.ok) {
      if (i) red += meters(points[i - 1], p);
      return;
    }
    close();
    before = t;
  });
  close();
  return {
    points,
    meters: Math.round(length / 10) * 10,
    minutes: Math.ceil(length / CHILD_MPM),
    startsRed: !points[0]?.ok,
    stops: stops.map(({ redMeters, ...s }) => ({ ...s, red: Math.max(1, Math.round(redMeters / CHILD_MPM)) })),
  };
}
