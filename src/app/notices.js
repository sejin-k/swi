// 느린 응답, 받지 못한 자료, 끊긴 인터넷, 오래된 측정을 화면에 알린다.
const say = (t) => {
  $('status').className = 'long';
  $('status').textContent = t;
};
let listing;
const list = () => {
  if (listing) return listing;
  const slow = setTimeout(() => say('인터넷이 느려 화장실 목록(1.3MB)을 아직 받고 있습니다.'), 2500);
  return (listing = fetch(`${ROOT}toilets.json`, { signal: AbortSignal.timeout(30000) })
    .then((r) => {
      if (!r.ok) throw 0;
      return r.json();
    })
    .catch((e) => {
      listing = null;
      throw e;
    })
    .finally(() => clearTimeout(slow)));
};
async function more() {
  // 처음 받은 2.5km 밖으로 나가면 전체 목록에서 다시 고른다
  if (wanted || listFailed) return;
  wanted = true;
  try {
    const all = await list();
    origin = { ...center };
    toilets = all.filter((t) => meters(origin, t) < 2500);
    wanted = false;
    draw();
  } catch {
    wanted = false;
    listFailed = true;
    $('retry').hidden = false;
    $('legend').lastChild.textContent = '이 근처 화장실 목록을 받지 못했습니다.';
  }
}
const again = () => {
  if (!listFailed) return;
  listFailed = false;
  $('retry').hidden = true;
  draw();
};
$('retry').addEventListener('click', again);
const net = () => {
  $('net').hidden = navigator.onLine;
  if (!navigator.onLine) return;
  again();
  $('osmerr').hidden = true;
  groundKey = '';
  tiles();
};
addEventListener('online', net);
addEventListener('offline', net);
const weeksOld = Math.floor((Date.now() - Date.parse(DATA.week)) / 604800000); // 측정 주 시작일부터 지난 주
if (weeksOld >= 3) {
  $('stale').hidden = false;
  $('stale').textContent =
    `이 AI 답은 ${weeksOld}주 전에 측정한 것입니다. 새 측정을 아직 읽지 못했습니다. 화장실 자료와는 상관이 없습니다.`;
}
