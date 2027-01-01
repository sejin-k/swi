// 쉬 수첩. 기록은 이 휴대폰의 localStorage에만 둔다.
const clock = (t) => new Date(t).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' }),
  long = (m) => (m < 60 ? `${m}분` : `${Math.floor(m / 60)}시간${m % 60 ? ` ${m % 60}분` : ''}`);
function diary() {
  const log = store.get('swi-log', []),
    last = log.at(-1);
  $('undo').hidden = !last || Date.now() - last.t > 600000;
  if (!last) {
    $('diarytext').textContent = '다녀올 때마다 [쉬 했어요]를 누르면 우리 아이가 보통 얼마 만에 가는지 알려 줍니다.';
    return;
  }
  const ago = Math.floor((Date.now() - last.t) / 60000),
    r = rhythm(log.map((x) => x.t)),
    same = new Date(last.t).toDateString() === new Date().toDateString();
  $('diarytext').textContent =
    (same
      ? `마지막 쉬는 ${clock(last.t)}${last.name ? `, ${last.name}` : ''}. ${ago < 1 ? '방금 적었습니다.' : `${long(ago)} 지났습니다.`}`
      : '오늘은 아직 적은 것이 없습니다.') +
    (r
      ? ` 우리 아이는 보통 ${long(r.every)}마다 갑니다(간격 ${r.count}번).${same ? ` 다음은 ${clock(last.t + r.every * 60000)}쯤입니다.` : ''}`
      : ` 지금까지 ${log.length}번 적었습니다. 같은 날 간격이 3번 모이면 보통 얼마 만에 가는지 알려 줍니다.`);
}
function note(name = '') {
  store.set('swi-log', [...store.get('swi-log', []), { t: Date.now(), name }].slice(-300));
  diary();
  $('diary').scrollIntoView({
    block: 'center',
    behavior: matchMedia('(prefers-reduced-motion:reduce)').matches ? 'auto' : 'smooth',
  });
}
$('did').addEventListener('click', () => note());
$('undo').addEventListener('click', () => {
  store.set('swi-log', store.get('swi-log', []).slice(0, -1));
  diary();
});
setInterval(diary, 30000);
