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

// Tra từ Việt → Trung trên dict.json. Bỏ dấu để gõ không dấu vẫn tìm được: "hoc" ↔ "học".
const fold = s => s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/g, 'd');
const isLetter = c => c !== undefined && /\p{L}/u.test(c);

export const indexDict = rows => rows.map(([simp, trad, pinyin, vi]) => ({
  simp, trad, pinyin, vi, fold: fold(vi),
  pen: /^\p{Lu}/u.test(pinyin) || vi.startsWith('biến thể') ? 1 : 0, // tên riêng, họ, biến thể xếp sau
}));

// Hạng khớp: 0 trùng cả một nghĩa, 2 đứng đầu nghĩa, 4 là một từ trong nghĩa, 6 đầu từ (đang gõ dở), 9 không khớp.
// Trả [hạng, vị trí nghĩa]: nghĩa đứng trước (nghĩa chính) xếp trên.
function tier(text, q) {
  let best = [9, 0];
  text.split(/\/|; /).forEach((m, k) => {
    let t = m === q ? 0 : 9;
    for (let i = m.indexOf(q); t && i >= 0; i = m.indexOf(q, i + 1)) {
      if (!isLetter(m[i - 1])) t = Math.min(t, isLetter(m[i + q.length]) ? 6 : i === 0 ? 2 : 4);
    }
    if (t < best[0]) best = [t, k];
  });
  return best;
}

export function searchVi(index, query, hsk = new Map(), limit = 30) {
  const q = query.trim().toLowerCase().normalize('NFC');
  if (!q) return [];
  const qf = fold(q);
  const hits = [];
  for (const r of index) {
    if (!r.fold.includes(qf)) continue;
    const exact = tier(r.vi.toLowerCase().normalize('NFC'), q);
    const loose = tier(r.fold, qf);
    if (loose[0] === 9) continue;
    // Gõ có dấu thì khớp đúng dấu xếp trên mọi khớp bỏ dấu ("mèo" trước "mẹo"); gõ không dấu thì coi như nhau.
    const [t, k] = exact[0] <= loose[0] + 1 ? exact : [loose[0] + (q === qf ? 1 : 10), loose[1]];
    hits.push([t, r.pen, k, hsk.get(r.simp) ?? 9, [...r.simp].length, r]);
  }
  hits.sort((a, b) => a[0] - b[0] || a[1] - b[1] || a[2] - b[2] || a[3] - b[3] || a[4] - b[4]);
  return hits.slice(0, limit).map(h => h[5]);
}

export const hvText = (r, hv) => {
  const s = [...r.simp];
  return [...(r.trad || r.simp)].map((c, i) => hv[c] ?? hv[s[i]] ?? '?').join(' ');
};

// Ôn tập: mục { simp, savedAt (ms epoch), reviews }. Từ bị bỏ khi ôn đủ REVIEW_MAX lần hoặc lưu quá REVIEW_TTL.
export const REVIEW_TTL = 86400000;
export const REVIEW_MAX = 2;

export const addLearned = (list, simps, now) =>
  [...list.filter(e => !simps.includes(e.simp)), ...simps.map(simp => ({ simp, savedAt: now, reviews: 0 }))];

export const recordReview = (list, simp) =>
  list.map(e => (e.simp === simp ? { ...e, reviews: e.reviews + 1 } : e)).filter(e => e.reviews < REVIEW_MAX);

export const pruneReview = (list, known, now) => list.filter(e =>
  typeof e?.simp === 'string' && known.has(e.simp) && Number.isFinite(e.savedAt) && now - e.savedAt < REVIEW_TTL
  && Number.isInteger(e.reviews) && e.reviews >= 0 && e.reviews < REVIEW_MAX);

export const reviewBatch = (list, n = 10) => [...list].sort((a, b) => a.savedAt - b.savedAt).slice(0, n).map(e => e.simp);

// Bọc localStorage (hoặc null khi trình duyệt chặn). save/clear trả 'ok', 'full' (hết dung lượng) hoặc 'blocked'.
export function reviewStore(storage, key = 'vitr.review') {
  const save = list => {
    try {
      if (!storage) return 'blocked';
      storage.setItem(key, JSON.stringify(list));
      return 'ok';
    } catch (err) {
      return /^(QuotaExceededError|NS_ERROR_DOM_QUOTA_REACHED)$/.test(err?.name) ? 'full' : 'blocked';
    }
  };
  return {
    load() {
      try {
        const v = JSON.parse(storage?.getItem(key) ?? '[]');
        return Array.isArray(v) ? v : [];
      } catch { return []; }
    },
    save,
    clear() {
      try { storage?.removeItem(key); } catch { /* chặn: save([]) báo trạng thái */ }
      return save([]); // ghi lại [] để biết bộ nhớ còn đầy không
    },
  };
}
