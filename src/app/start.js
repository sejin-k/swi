// 보내기, 받은 주소 읽기, 첫 화면
$('send').addEventListener('click', async () => {
  const text = way?.stops.length
      ? `이 길에서 미리 들를 화장실: ${way.stops.map((x) => x.name).join(', ')}`
      : `${$('signtop').textContent}: ${$('signname').textContent} ${$('signmin').textContent}`.trim(),
    url = `${location.href.split('#')[0]}#${from.lat.toFixed(5)},${from.lng.toFixed(5)},${$('hold').value}${way ? packed() : ''}`;
  try {
    if (navigator.share) await navigator.share({ title: document.title, text, url });
    else {
      await navigator.clipboard.writeText(`${text} ${url}`);
      $('send').textContent = '복사했습니다';
    }
  } catch {}
});
const hash = location.hash.slice(1).split('~')[0].split(',').map(Number),
  shared =
    hash.length === 3 &&
    hash[0] > 36 &&
    hash[0] < 39 &&
    hash[1] > 126 &&
    hash[1] < 129 &&
    hash[2] >= 2 &&
    hash[2] <= 15;
if (shared) {
  from = { lat: hash[0], lng: hash[1] };
  center = { ...from };
} // 받은 주소의 자리에서 시작한다
$('hold').value = shared ? hash[2] : store.get('swi-hold', 5);
diary();
if (shared) unpack(location.hash.split('~').slice(1));
draw();
if (shared) finish().then(() => way && (fit(), draw()));
// 처음 온 사람에게 한 번만, 아이가 빨간 곳으로 걸어 들어가는 모습을 보여 준다. 지도를 만지면 멈춘다.
if (!shared && !store.get('swi-seen', false) && !matchMedia('(prefers-reduced-motion:reduce)').matches) {
  const start = { ...from },
    hold = +$('hold').value,
    now = new Date(),
    ways = [];
  const go = (k, m) => ({
    lat: start.lat + (Math.sin((k * Math.PI) / 8) * m) / 111195,
    lng: start.lng + (Math.cos((k * Math.PI) / 8) * m) / mx(),
  });
  const fine = (p) => !!plan(p, toilets, { hold, now, limit: 1 })[0]?.inTime;
  if (fine(start))
    for (let k = 0; k < 16; k++)
      for (let m = 20; m <= 300; m += 10)
        if (!fine(go(k, m))) {
          ways.push([m, k]);
          break;
        }
  const best = ways.sort((a, b) => a[0] - b[0]).find(([m]) => m >= 60) ?? ways[0];
  if (best) {
    demo = true;
    const t0 = performance.now() + 900,
      end = Math.min(330, Math.max(170, best[0] + 25));
    const step = (t) => {
      if (!demo) return;
      const e = Math.min(1, Math.max(0, (t - t0) / 2600));
      if (e > 0) {
        from = go(best[1], end * e);
        draw();
      }
      if (e < 1) requestAnimationFrame(step);
      else {
        demo = false;
        finish();
      }
    };
    requestAnimationFrame(step);
  }
}
store.set('swi-seen', true);
