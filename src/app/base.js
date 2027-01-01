// 화면 곳곳에서 쓰는 작은 도구
const $ = (id) => document.getElementById(id),
  NS = 'http://www.w3.org/2000/svg';
const svg = (t, a, p) => {
  const e = document.createElementNS(NS, t);
  for (const k in a) e.setAttribute(k, a[k]);
  p?.append(e);
  return e;
};
const store = {
  get(k, d) {
    try {
      return JSON.parse(localStorage.getItem(k)) ?? d;
    } catch {
      return d;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem(k, JSON.stringify(v));
    } catch {}
  },
};
