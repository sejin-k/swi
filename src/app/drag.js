// 손가락과 키보드로 아이를 옮기고, 참을 시간과 배율을 바꾼다.
const at = (e) => {
  const b = map.getBoundingClientRect();
  return [((e.clientX - b.left) / b.width) * 100, ((e.clientY - b.top) / b.height) * 100].map((v) =>
    Math.min(96, Math.max(4, v)),
  );
};
let drag = false,
  demo = false;
const restart = () => {
  trail = [];
  last = null;
  way = null;
  $('route').hidden = true;
};
map.addEventListener('pointerdown', (e) => {
  demo = false;
  if (walk !== null) stop();
  drag = true;
  map.setPointerCapture(e.pointerId);
  const to = back(...at(e));
  if (meters(from, to) > span * 0.1) restart();
  way = null;
  from = to;
  draw();
});
map.addEventListener('pointermove', (e) => {
  if (drag) {
    from = back(...at(e));
    draw();
  }
});
for (const n of ['pointerup', 'pointercancel'])
  map.addEventListener(n, () => {
    if (!drag) return;
    drag = false;
    const [x, y] = xy(from);
    if (x < 12 || x > 88 || y < 12 || y > 88) {
      center = { ...from };
      draw();
    }
    finish();
  });
kid.addEventListener('keydown', (e) => {
  const d = { ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
  if (!d) return;
  e.preventDefault();
  from = { lat: from.lat + (d[1] * 20) / 111320, lng: from.lng + (d[0] * 20) / mx() };
  const [x, y] = xy(from);
  if (x < 8 || x > 92 || y < 8 || y > 92) center = { ...from };
  draw();
  finish();
  kid.focus();
});
$('hold').addEventListener('input', () => {
  demo = false;
  draw();
  finish();
});
for (const [id, k] of [
  ['in', 0.5],
  ['out', 2],
])
  $(id).addEventListener('click', () => {
    span = Math.min(2400, Math.max(300, span * k));
    center = { ...from };
    draw();
  });
$('place').addEventListener('change', (e) => {
  location.href = `${ROOT}p/${encodeURIComponent(e.target.value)}/`;
});
