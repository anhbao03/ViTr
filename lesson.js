// Logic bài học thuần: không đụng DOM, chạy được cả trình duyệt lẫn Node.

function shuffle(a) {
  a = [...a];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function pickWords(words, level, n = 10) {
  const seen = new Set();
  const uniq = words.filter(w => w.level === level && !seen.has(w.simp) && seen.add(w.simp));
  return shuffle(uniq).slice(0, n);
}

export const shortMeaning = word => word.forms[0].vi.slice(0, 2).join('; ');

export const hanvietText = form => form.hanviet.map(r => r.length ? r.join('/') : '?').join(' ');

// Câu nghe: bỏ lựa chọn sai đồng âm với đáp án (的/地), vì nghe không phân biệt được.
const sound = w => w.forms[0].pinyin.toLowerCase().replace(/\s+/g, '');

export function makeQuiz(lessonWords, pool, { voice }) {
  return shuffle(lessonWords).map(word => {
    const type = voice && Math.random() < 0.5 ? 'listen' : 'meaning';
    const used = new Set([word.simp]);
    const meanings = new Set([shortMeaning(word)]);
    const wrong = [];
    for (const w of shuffle(pool)) {
      if (wrong.length === 3) break;
      if (used.has(w.simp) || (type === 'meaning' ? meanings.has(shortMeaning(w)) : sound(w) === sound(word))) continue;
      used.add(w.simp);
      meanings.add(shortMeaning(w));
      wrong.push(w);
    }
    const options = shuffle([word, ...wrong]);
    return { word, type, options, answer: options.indexOf(word) };
  });
}

// Phần trăm 0–90 cho thanh loading. total = 0: không biết tổng, tăng dần nhưng không chạm 90.
export const downloadProgress = (received, total) =>
  total > 0 ? 90 * Math.min(received / total, 1) : 90 * received / (received + 300000);

// Giọng đọc tốt nhất: zh-CN trước zh-TW trước zh-HK (tiếng Quảng); trong cùng vùng ưu tiên bản Enhanced/Premium,
// giọng mạng (Google, Microsoft Natural), rồi Tingting, Yu-shu, Li-Mu, Lili. Nhóm giọng Eloquence của Apple (Eddy, Flo…) nghe rè: để cuối.
const GOOD = [/premium|enhanced|nâng cao|cao cấp/i, /google|natural|neural/i, /tingting/i, /yu-shu/i, /li-mu/i, /lili/i];
const BAD = /^(Eddy|Flo|Grandma|Grandpa|Reed|Rocko|Sandy|Shelley)\b/;
export function pickVoice(voices) {
  const score = v => {
    const lang = v.lang.replace('_', '-');
    const base = /^(zh-CN|zh-Hans|cmn)/i.test(lang) ? 0 : /^zh-(TW|Hant)/i.test(lang) ? 100 : 400;
    const good = GOOD.findIndex(r => r.test(v.name));
    return base + (BAD.test(v.name) ? 300 : good < 0 ? GOOD.length : good);
  };
  return voices.filter(v => /^(zh|cmn|yue)/i.test(v.lang)).sort((a, b) => score(a) - score(b))[0] ?? null;
}
