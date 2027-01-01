import test from 'node:test'; import assert from 'node:assert/strict';
import { meters, walkMinutes, isOpen, plan, gap, reach, rhythm, route } from '../src/plan.mjs';
import { client, summarize } from '../src/genrank.mjs';
const at = (h, m = 0) => new Date(2027, 0, 5, h, m);
test('거리: 위도 0.01도는 약 1112m', () => assert.ok(Math.abs(meters({ lat: 37, lng: 127 }, { lat: 37.01, lng: 127 }) - 1112) < 2));
test('걷는 시간은 올림, 최소 1분', () => { assert.equal(walkMinutes(0), 1); assert.equal(walkMinutes(200), 6); });
test('개방시간: 일반, 자정 넘김, 모름', () => {
  assert.equal(isOpen('09:00~18:00', at(9)), true); assert.equal(isOpen('09:00~18:00', at(18)), false);
  assert.equal(isOpen('22:00~06:00', at(2)), true); assert.equal(isOpen('22:00~06:00', at(12)), false);
  assert.equal(isOpen('24시간', at(3)), true); assert.equal(isOpen('연중무휴', at(3)), null); assert.equal(isOpen('', at(3)), null);
  assert.equal(isOpen('평일 09:00~18:00', at(12)), null);
});
test('닫힌 곳과 좌표 없는 곳은 빼고 가까운 순', () => {
  const p = plan({ lat: 37.3, lng: 127 }, [
    { name: '멀다', lat: 37.304, lng: 127, hours: '24시간' }, { name: '닫힘', lat: 37.3, lng: 127, hours: '09:00~10:00' },
    { name: '좌표없음', hours: '24시간' }, { name: '가깝다', lat: 37.301, lng: 127, hours: '' }], { hold: 5, now: at(20) });
  assert.deepEqual(p.map(x => [x.name, x.inTime]), [['가깝다', true], ['멀다', false]]); assert.equal(p[0].open, null);
});
test('답 세기: 실패한 답 제외, 한 답의 같은 장소는 한 번', () => {
  const e = { id: '1', slug: 'a', name: 'A' };
  const s = summarize([{ question: { slug: 'q' }, week_start: '2026-12-27', responses: [
    { status: 'ok', model_id: 'x', response_text: '공원이 넓어요', entities: [e, e] },
    { status: 'ok', model_id: 'y', response_text: '화장실이 가까워요', entities: [e] },
    { status: 'failed', model_id: 'z', response_text: '화장실', entities: [e] }] }]);
  assert.equal(s.answers, 2); assert.equal(s.mentions, 1); assert.equal(s.places[0].answers, 2); assert.equal(s.places[0].models, 2);
});
test('클라이언트: 분당 한도는 기다렸다 재시도, 하루 한도는 바로 멈춤, 키 없으면 오류', async () => {
  const res = (status, body, h = {}) => new Response(JSON.stringify(body), { status, headers: h });
  const waits = []; let n = 0;
  const get = client({ key: 'k', wait: async ms => { waits.push(ms); }, fetchFn: async () => n++ ? res(200, { ok: 1 }) : res(429, { code: 'RATE_LIMITED' }, { 'Retry-After': '7' }) });
  assert.deepEqual(await get('/runs'), { ok: 1 }); assert.ok(waits.includes(7000));
  let c = 0; const g2 = client({ key: 'k', wait: async () => {}, fetchFn: async () => { c++; return res(429, { code: 'QUOTA_EXCEEDED' }); } });
  await assert.rejects(g2('/runs'), /QUOTA_EXCEEDED/); assert.equal(c, 1);
  assert.throws(() => client({ key: '' }), /GENRANK_API_KEY/);
});
test('15분 넘는 곳은 숨기고, 전부 멀면 하나만', () => {
  const o = { lat: 37.3, lng: 127 }, t = (name, d) => ({ name, lat: 37.3 + d, lng: 127, hours: '24시간' });
  assert.deepEqual(plan(o, [t('가까움', .001), t('멂', .012)]).map(x => x.name), ['가까움']);
  assert.deepEqual(plan(o, [t('멂', .012), t('더 멂', .015)]).map(x => x.name), ['멂']);
});
test('경기도 데이터의 개방시간 표기', () => {
  assert.equal(isOpen('00:00~24:00', at(23, 59)), true); assert.equal(isOpen(':~:', at(12)), null);
});
test('개방시간: 실제 자료의 다른 표기', () => {
  for (const x of ['정시', '9시간', '연중무휴', '미개방요일', '00:00~00:00']) assert.equal(isOpen(x, at(12)), null, x);
  assert.equal(isOpen('상시', at(3)), true); assert.equal(isOpen('24시', at(3)), true); assert.equal(isOpen('9시~18시', at(19)), false);
  const w = '(평일)09:00~18:00+(주말)10:00~12:00+(공휴일)00:00~00:00';
  assert.equal(isOpen(w, at(17)), true); assert.equal(isOpen(w, new Date(2027, 0, 9, 17)), false); assert.equal(isOpen('24시간', null), null);
});
test('CSV: 따옴표 안의 쉼표, 좌표 오기와 이동화장실 제외', async () => {
  const { parseCsv, toToilet } = await import('../src/data.mjs');
  assert.deepEqual(parseCsv('a,b\r\n"x,""y""",2\r\n'), [{ a: 'x,"y"', b: '2' }]);
  const r = { 구분: '공중화장실', 화장실명: 'A', 위도: '37.3', 경도: '127', 개방시간: ':~:', 기저귀교환대유무: 'Y', 데이터기준일자: '2026-01-02', '남성용-어린이용대변기수': '1', 소재지도로명주소: '', 소재지지번주소: 'B' };
  const t = toToilet(r); assert.equal(t.kid, true); assert.equal(t.diaper, true); assert.equal(t.hours, ''); assert.equal(t.addr, 'B');
  assert.equal(toToilet({ ...r, 위도: '' }), null); assert.equal(toToilet({ ...r, 구분: '이동화장실' }), null);
});
test('밤에는 열린 것이 확인된 곳을 먼저, 낮에는 가까운 곳을 먼저', () => {
  const o = { lat: 37.3, lng: 127 }, ts = [{ name: '복지관', lat: 37.301, lng: 127, hours: '정시' }, { name: '공원', lat: 37.303, lng: 127, hours: '24시간' }];
  assert.equal(plan(o, ts, { now: at(20), hold: 10 })[0].name, '공원'); assert.equal(plan(o, ts, { now: at(20), hold: 5 })[0].name, '복지관'); assert.equal(plan(o, ts, { now: at(14) })[0].name, '복지관');
});
test('같은 건물의 화장실은 하나로 묶는다', () => {
  const t = name => ({ name, lat: 37.301, lng: 127, hours: '24시간' });
  const p = plan({ lat: 37.3, lng: 127 }, [t('1층'), t('2층'), { ...t('다른 곳'), lat: 37.303 }]);
  assert.deepEqual(p.map(x => [x.name, x.more]), [['1층', 1], ['다른 곳', 0]]);
});
test('못 닿는 넓이: 화장실이 없으면 100%, 시간이 길면 줄고, plan의 제때 판정과 같다', () => {
  const c = { lat: 37.3, lng: 127 }, one = [{ name: 'a', lat: 37.3, lng: 127, hours: '' }];
  assert.equal(gap(c, [], 5), 100); assert.equal(gap(c, one, 15), 0);
  const want = 100 - (reach(5) / 500) ** 2 * 100; assert.ok(Math.abs(gap(c, one, 5) - want) <= 1);
  for (const m of [185, 200]) assert.equal(plan({ lat: 37.3 + m / 111195, lng: 127 }, one, { hold: 5 })[0].inTime, m <= reach(5));
});
test('쉬 간격: 3번 모이기 전에는 말하지 않고, 밤을 넘긴 간격은 뺀다', () => {
  const t = (d, h, m = 0) => +new Date(2027, 0, d, h, m);
  assert.equal(rhythm([t(5, 9), t(5, 10), t(5, 11)]), null);
  assert.deepEqual(rhythm([t(5, 9), t(5, 10), t(5, 12), t(5, 13, 30), t(6, 0, 30)]), { count: 3, every: 90 });
  assert.equal(rhythm([t(5, 9), t(5, 9, 1), t(5, 9, 2), t(5, 9, 3)]), null);
});

test('미리 들를 곳: 못 닿는 곳에 들어서기 직전 화장실을 차례로, 짧은 빨간 곳은 지나침', () => {
  const o = { lat: 37.3, lng: 127 }, up = m => ({ lat: 37.3 + m / 111195, lng: 127 }), t = (name, m) => ({ name, ...up(m), hours: '24시간' });
  const ts = [t('A', 0), t('B', 800), t('C', 1180)], find = p => plan(p, ts, { hold: 5, now: at(12), limit: 1 })[0]; // 5분이면 192m까지 닿는다
  const r = route([o, up(700), up(1500)], find);
  assert.deepEqual(r.stops.map(s => [s.name, s.red]), [['A', 8], ['C', 3]]);
  assert.equal(r.meters, 1500); assert.equal(r.minutes, 30); assert.equal(r.startsRed, false);
  const all = route([o, up(150)], find); assert.equal(all.stops.length, 0);
  assert.equal(route([up(400), up(500)], find).startsRed, true);
});
