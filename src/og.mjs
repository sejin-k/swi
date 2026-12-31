// 공유 그림의 HTML을 만든다. node src/og.mjs <폴더>, 그다음 1200x630으로 찍어 og/에 둔다.
import { readFileSync, writeFileSync } from 'node:fs'; 
const d = JSON.parse(readFileSync('data/data.json')), out = process.argv[2];
const home = d.places.find(p => p.slug === '수원화성');
[['home', home], ...d.places.map(p => [p.slug, p])].forEach(([slug, p], i) => {
  const red = slug !== 'home' && p.gaps[5] >= 60, top = slug === 'home' ? '여기서는 5분 안에' : p.name, big = slug === 'home' ? '화장실 없음' : p.gaps[5] + '%', sub = slug === 'home' ? '아이를 끌고 가면 다음 화장실이 바뀝니다' : '5분 참는 아이가 화장실에 제때 못 닿는 넓이';
  const bg = slug === 'home' || red ? '#b93226' : '#0a6640';
  writeFileSync(`${out}/og_${i}.html`, `<meta charset=utf-8><style>*{margin:0;box-sizing:border-box}body{width:1200px;height:630px;background:#f3f1e7;font-family:"Apple SD Gothic Neo";padding:44px;letter-spacing:-.03em}div{height:100%;background:${bg};border-radius:44px;box-shadow:inset 0 0 0 14px ${bg},inset 0 0 0 22px #fff;color:#fff;padding:62px 72px;position:relative}p{font-weight:800;white-space:nowrap}svg{position:absolute;right:76px;bottom:70px}</style><div><p style="font-size:66px">${top}</p><p style="font-size:${slug === 'home' ? 176 : 210}px;line-height:1.25">${big}</p><p style="font-size:41px;margin-top:22px">${sub}</p>${slug === 'home' ? '' : '<svg width=170 height=170 viewBox="-5 -5 10 10"><circle r=4.6 fill="#ffcf24" stroke="#14342b" stroke-width=.8 /><circle cy=-2 r=1.4 fill="#14342b"/><path d="M0-.5V1.6M-2 .4 0-.2 2 .4M-1.4 3.6 0 1.6 1.4 3.6" fill=none stroke="#14342b" stroke-width=1.1 stroke-linecap=round /></svg>'}</div>`);
  writeFileSync(`${out}/og_${i}.txt`, slug);
});
