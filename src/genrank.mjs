// GenRank API v2 읽기 전용 클라이언트. 키는 서버 환경 변수에서만 읽는다.
const BASE = 'https://www.genrank.com/api/v2';
export const TOILET = /화장실|기저귀\s*(교환|갈이)|수유실|유아\s*변기|어린이\s*변기/;

export function client({
  key = process.env.GENRANK_API_KEY,
  fetchFn = fetch,
  wait = (ms) => new Promise((r) => setTimeout(r, ms)),
  perMinute = 10,
} = {}) {
  if (!key) throw new Error('GENRANK_API_KEY가 없습니다. .env.example을 보고 .env를 만드세요.');
  let last = 0;
  return async function get(path, params = {}) {
    const q = new URLSearchParams({ language: 'ko', ...params });
    for (let i = 0; i < 4; i++) {
      const gap = 60000 / perMinute - (Date.now() - last);
      if (gap > 0) await wait(gap);
      last = Date.now();
      const r = await fetchFn(`${BASE}${path}?${q}`, { headers: { Authorization: `Bearer ${key}` } });
      if (r.ok) return r.json();
      const body = await r.json().catch(() => ({}));
      if ((r.status === 429 && body.code === 'RATE_LIMITED') || r.status === 503) {
        await wait(1000 * (+r.headers.get('Retry-After') || 60));
        continue;
      }
      throw new Error(`GenRank ${r.status} ${body.code ?? ''}: ${body.error ?? path}`);
    }
    throw new Error(`GenRank가 계속 응답하지 않습니다: ${path}`);
  };
}

// 답 전문에서 장소별 추천 횟수와 화장실을 말한 답을 센다. 비율이 아니라 센 수만 낸다.
export function summarize(results) {
  const places = new Map();
  let answers = 0,
    mentions = 0;
  const weeks = new Set(),
    quotes = [];
  for (const { question, week_start, responses } of results)
    for (const r of responses) {
      if (r.status !== 'ok' || !r.response_text) continue;
      answers++;
      weeks.add(r.week_start ?? week_start);
      const said = TOILET.test(r.response_text);
      if (said) {
        mentions++;
        quotes.push({ question: question.slug, model: r.model_id });
      }
      for (const id of new Set((r.entities ?? []).map((e) => e.id))) {
        const e = r.entities.find((x) => x.id === id);
        const p = places.get(id) ?? {
          id,
          slug: e.slug,
          name: e.name,
          answers: 0,
          toiletAnswers: 0,
          models: new Set(),
          questions: new Set(),
        };
        p.answers++;
        if (said) p.toiletAnswers++;
        p.models.add(r.model_id);
        p.questions.add(question.slug);
        places.set(id, p);
      }
    }
  return {
    answers,
    mentions,
    weeks: [...weeks].sort(),
    quotes,
    places: [...places.values()]
      .map((p) => ({ ...p, models: p.models.size, questions: [...p.questions] }))
      .sort((a, b) => b.answers - a.answers),
  };
}
