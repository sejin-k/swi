// 내 위치와 같이 걷기
// 받은 위치에 아이를 세운다. 근처 자료가 없거나 목록을 못 받으면 false.
async function stand(p) {
  const pos = { lat: p.coords.latitude, lng: p.coords.longitude };
  if (meters(origin, pos) > 1500) {
    try {
      say('경기도 화장실 목록을 받고 있습니다.');
      const near = (await list()).filter((t) => meters(pos, t) < 2500);
      if (!near.length) {
        say('지금 계신 곳 근처 자료가 없습니다. 아직 경기도만 됩니다.');
        return false;
      }
      restart();
      toilets = near;
      origin = { ...pos };
      center = { ...pos };
    } catch {
      say('화장실 목록을 받지 못했습니다. 인터넷 연결을 확인하고 다시 눌러 주세요.');
      return false;
    }
  }
  demo = false;
  from = pos;
  const [x, y] = xy(from);
  if (x < 25 || x > 75 || y < 25 || y > 75) center = { ...from };
  $('placeinfo').hidden = true;
  draw();
  return true;
}
const GPS = { enableHighAccuracy: true, timeout: 15000, maximumAge: 2000 };
const lost = (e) =>
  say(
    e.code === 1
      ? '위치 권한이 꺼져 있습니다. 브라우저 설정에서 켜거나 지도에서 아이를 옮기세요.'
      : '위치를 받지 못했습니다. 지도에서 아이를 옮기세요.',
  );
$('here').addEventListener('click', () => {
  if (!navigator.geolocation) return say('이 브라우저는 위치를 알려 주지 않습니다. 지도에서 아이를 옮기세요.');
  say('위치를 찾고 있습니다.');
  navigator.geolocation.getCurrentPosition(
    (p) => {
      restart();
      stand(p);
    },
    lost,
    GPS,
  );
});
// 같이 걷기: 걷는 동안 표지판이 따라오고, 마지막 화장실에서 멀어지기 전에 소리로 알린다.
const speak = (t) => {
  try {
    speechSynthesis.cancel();
    speechSynthesis.speak(Object.assign(new SpeechSynthesisUtterance(t), { lang: 'ko-KR' }));
  } catch {}
};
function warn(now, first) {
  // 0 여유 있음, 1 더 멀어지면 못 닿음, 2 못 닿음. 위치가 흔들려도 같은 말을 되풀이하지 않게 1분에 한 번만 말한다.
  const worse = now > level;
  if (!worse) {
    level = now;
    return;
  }
  if (Date.now() - warnedAt < 60000 && now < 2) return;
  level = now;
  warnedAt = Date.now();
  navigator.vibrate?.([200, 100, 200]);
  speak(
    now === 1
      ? `더 멀어지면 제때 못 가요. 지금 들르세요. ${first.name}, ${first.min}분.`
      : last
        ? `제때 닿는 화장실이 자료에 없어요. 마지막 화장실은 ${last.name}.`
        : '제때 닿는 화장실이 자료에 없어요.',
  );
}
const stayAwake = async () => {
  try {
    awake = await navigator.wakeLock.request('screen');
  } catch {}
};
function stop() {
  if (walk === null) return;
  navigator.geolocation.clearWatch(walk);
  walk = null;
  awake?.release();
  awake = null;
  $('walk').textContent = '같이 걷기';
  $('walk').setAttribute('aria-pressed', false);
  $('walknote').textContent = WALKNOTE;
}
const WALKNOTE = $('walknote').textContent;
$('walk').addEventListener('click', () => {
  if (walk !== null) {
    stop();
    draw();
    finish();
    return;
  }
  if (!navigator.geolocation) return say('이 브라우저는 위치를 알려 주지 않습니다. 지도에서 아이를 옮기세요.');
  demo = false;
  level = 0;
  warnedAt = 0;
  restart();
  say('위치를 찾고 있습니다.');
  speak('같이 걸을게요.');
  stayAwake();
  $('sign').scrollIntoView({ block: 'start' });
  $('walk').textContent = '그만 걷기';
  $('walk').setAttribute('aria-pressed', true);
  let busy = false;
  const id = (walk = navigator.geolocation.watchPosition(
    async (p) => {
      if (busy || walk !== id) return;
      busy = true;
      const ok = await stand(p);
      busy = false;
      if (walk !== id) return;
      if (!ok) return stop();
      const far = Math.round(p.coords.accuracy);
      $('walknote').textContent =
        far > 60
          ? `위치가 ${far}m까지 어긋날 수 있습니다. 하늘이 보이는 곳에서 더 정확합니다.`
          : '따라가는 중입니다. 화면을 켜 두세요. 멀어지기 전에 소리로 알립니다.';
    },
    (e) => {
      if (walk !== id) return;
      if (e.code === 1) {
        stop();
        lost(e);
      } else $('walknote').textContent = '위치 신호가 끊겼습니다. 잡히면 이어서 따라갑니다.';
    },
    GPS,
  ));
});
document.addEventListener('visibilitychange', () => {
  if (walk !== null && !document.hidden) stayAwake();
});
