import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export const pinyinKey = (numeric) => numeric.replace(/\s+/g, '').replace(/u:|ü/g, 'v');

export function parseCvdict(text) {
  const map = new Map();
  for (const line of text.split('\n')) {
    const m = /^(\S+) (\S+) \[([^\]]*)\] \/(.*)\/\s*$/.exec(line);
    if (!m || line.startsWith('#')) continue;
    const [, trad, simp, pin, defs] = m;
    if (!map.has(simp)) map.set(simp, []);
    map.get(simp).push({ trad, simp, pin, key: pinyinKey(pin), vi: defs.split('/') });
  }
  return map;
}

export function parseUnihan(text) {
  const map = new Map();
  for (const line of text.split('\n')) {
    const [cp, field, value] = line.split('\t');
    if (field !== 'kVietnamese' || !cp.startsWith('U+')) continue;
    map.set(String.fromCodePoint(parseInt(cp.slice(2), 16)), value.trim().split(/\s+/));
  }
  return map;
}

function hanViet(simp, trad, thieuChuu, unihan) {
  const s = [...simp];
  const useSimp = s.length === [...trad].length;
  return [...trad].map((t, i) => thieuChuu.get(t) || (useSimp && thieuChuu.get(s[i])) || unihan.get(t) || []);
}

export function parseThieuChuu(text) {
  const map = new Map();
  for (const line of text.split('\n')) {
    const tab = line.indexOf('\t');
    if (tab < 0) continue;
    const key = line.slice(0, tab);
    if ([...key].length !== 1) continue;
    const readings = line.slice(tab + 1).split('<br>')[0].split('|').map(r => r.trim()).filter(Boolean);
    if (readings.length) map.set(key, readings);
  }
  return map;
}

// Bỏ markup tham chiếu của CVDICT: 個|个[ge4] → 个, "họ [An1]" → "họ", ghi chú "(biến thể của X)";
// dòng LT:/Lượng từ: xuống cuối.
function cleanVi(vi) {
  const out = [...new Set(vi.map(s => s.replace(/[^\s|[\](),:;]+\|([^\s|[\](),:;]+)/g, '$1').replace(/\|?\s*\[[^\]]*\]/g, '')
    .replace(/\s*\([^)]*biến thể[^)]*\)\s*/gi, ' ')
    .replace(/^(LT|lượng từ):\s*/i, 'lượng từ: ').replace(/\(LT:\s*/g, '(lượng từ: ').trim()).filter(Boolean))];
  const lt = s => s.startsWith('lượng từ: ');
  return [...out.filter(s => !lt(s)), ...out.filter(lt)];
}

// Bỏ dòng "biến thể của X" nếu form còn nghĩa khác; từ chỉ có một form toàn biến thể (vd. 一点儿) thì mượn nghĩa của X.
const isVariant = s => /^biến thể/i.test(s);
function dropVariants(vi, cvdict) {
  const rest = vi.filter(s => !isVariant(s));
  if (rest.length) return rest;
  const base = /của ([^\s,;(]+)/.exec(vi[0] ?? '')?.[1];
  const hit = base && cvdict && (cvdict.get(base) ?? []).find(c => c.key === c.key.toLowerCase());
  const borrowed = hit ? cleanVi(hit.vi).filter(s => !isVariant(s)) : [];
  return borrowed.length ? borrowed : vi;
}

// Form thường lên đầu; tên riêng (pinyin viết hoa) sau; form có nghĩa đầu là biến thể hoặc họ xuống cuối.
const formRank = f => /variant of|^surname /i.test(f.meanings[0] ?? '') ? 2
  : /^\p{Lu}/u.test(f.transcriptions.pinyin) ? 1 : 0;

export function buildWords(hsk, cvdict, thieuChuu, unihan) {
  const words = [];
  for (const e of hsk) {
    const nums = e.level.map(l => /^new-(\d)$/.exec(l)).filter(Boolean).map(m => +m[1]).filter(n => n <= 5);
    if (!nums.length) continue;
    const forms = [...e.forms].sort((a, b) => formRank(a) - formRank(b)).map(f => {
      const key = pinyinKey(f.transcriptions.numeric);
      const cands = cvdict.get(e.simplified) ?? [];
      const hit = cands.find(c => c.trad === f.traditional && c.key === key)
        ?? cands.find(c => c.key === key)
        ?? cands.find(c => c.key === c.key.toLowerCase());
      return {
        trad: f.traditional,
        pinyin: f.transcriptions.pinyin,
        hanviet: hanViet(e.simplified, f.traditional, thieuChuu, unihan),
        vi: hit ? dropVariants(cleanVi(hit.vi), e.forms.length === 1 && cvdict) : cleanVi(f.meanings),
        en: !hit,
      };
    });
    // Form chỉ ghi "biến thể của …" là nhiễu trên thẻ: bỏ nếu từ còn form khác.
    const real = forms.filter(f => !f.vi.every(isVariant));
    words.push({ simp: e.simplified, level: Math.min(...nums), forms: real.length ? real : forms });
  }
  return words;
}

// Pinyin số → có dấu: "ni3 hao3" → "nǐ hǎo". Dấu đặt trên a/e, rồi o trong "ou", rồi nguyên âm cuối.
const MARKS = { a: 'āáǎà', e: 'ēéěè', i: 'īíǐì', o: 'ōóǒò', u: 'ūúǔù', ü: 'ǖǘǚǜ' };
export function numToMarks(pin) {
  return pin.split(' ').map(tok => {
    const m = /^([a-z:]+)([0-5])$/i.exec(tok);
    if (!m) return tok;
    const s = m[1].replace(/u:/g, 'ü').replace(/U:/g, 'Ü');
    const tone = Number(m[2]);
    const low = s.toLowerCase();
    let i = low.search(/[ae]/);
    if (i < 0) i = low.indexOf('ou');
    if (i < 0) i = Math.max(...[...low.matchAll(/[iouü]/g)].map(x => x.index), -1);
    if (tone === 0 || tone === 5 || i < 0) return s;
    const mark = MARKS[low[i]][tone - 1];
    return s.slice(0, i) + (s[i] === low[i] ? mark : mark.toUpperCase()) + s.slice(i + 1);
  }).join(' ');
}

// Từ điển tra cứu (dict.json): mọi mục CVDICT [giản, phồn hoặc '', pinyin có dấu, nghĩa nối bằng '/'],
// kèm bảng âm Hán Việt theo chữ (Thiều Chửu, dự phòng Unihan) để app tự ghép âm cho từng kết quả.
export function buildDict(cvdict, thieuChuu, unihan) {
  const rows = [];
  const chars = new Set();
  for (const list of cvdict.values()) for (const e of list) {
    const vi = dropVariants(cleanVi(e.vi), null);
    if (!vi.length) continue;
    rows.push([e.simp, e.trad === e.simp ? '' : e.trad, numToMarks(e.pin), vi.join('/')]);
    for (const c of e.trad + e.simp) chars.add(c);
  }
  const hv = {};
  for (const c of chars) {
    const r = thieuChuu.get(c) ?? unihan.get(c);
    if (r?.length) hv[c] = r.join('/');
  }
  return { hv, rows };
}

function main() {
  const raw = new URL('../data/raw/', import.meta.url);
  const hsk = JSON.parse(readFileSync(new URL('complete.json', raw), 'utf8'));
  const cvdict = parseCvdict(readFileSync(new URL('CVDICT.u8', raw), 'utf8'));
  const thieuChuu = parseThieuChuu(readFileSync(new URL('TudienThienChuu.tab', raw), 'utf8'));
  const dir = new URL('unihan/', raw);
  const unihanText = readdirSync(dir).filter(f => /^Unihan.*\.txt$/.test(f))
    .map(f => readFileSync(new URL(f, dir), 'utf8')).join('\n');
  const unihan = parseUnihan(unihanText);
  const words = buildWords(hsk, cvdict, thieuChuu, unihan);
  writeFileSync(new URL('../words.json', import.meta.url), JSON.stringify(words));
  for (let l = 1; l <= 5; l++) console.log(`HSK${l}: ${words.filter(w => w.level === l).length}`);
  const forms = words.flatMap(w => w.forms);
  console.log(`forms en:true: ${forms.filter(f => f.en).length} / ${forms.length}`);
  console.log(`chars without Hán Việt: ${forms.flatMap(f => f.hanviet).filter(h => !h.length).length}`);
  const dict = buildDict(cvdict, thieuChuu, unihan);
  writeFileSync(new URL('../dict.json', import.meta.url), JSON.stringify(dict));
  console.log(`dict.json: ${dict.rows.length} mục, ${Object.keys(dict.hv).length} chữ có âm Hán Việt`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
