import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pinyinKey, parseCvdict, parseUnihan, parseThieuChuu, buildWords, numToMarks, buildDict } from './scripts/build-data.mjs';

test('pinyinKey', () => {
  assert.equal(pinyinKey('nu:3 er2'), 'nv3er2');
  assert.equal(pinyinKey('lü4'), 'lv4');
  assert.equal(pinyinKey('Ai4'), 'Ai4');
});

test('parseCvdict', () => {
  const m = parseCvdict('# c\n\n愛 爱 [Ai4] /họ Ái/\n愛 爱 [ai4] /yêu/thích/\n');
  assert.equal(m.get('爱').length, 2);
  assert.deepEqual(m.get('爱')[1], { trad: '愛', simp: '爱', pin: 'ai4', key: 'ai4', vi: ['yêu', 'thích'] });
});

test('parseUnihan', () => {
  const m = parseUnihan('U+611B\tkVietnamese\tái\nU+611B\tkMandarin\tài\nU+884C\tkVietnamese\thành hàng\n');
  assert.deepEqual(m.get('愛'), ['ái']);
  assert.deepEqual(m.get('行'), ['hành', 'hàng']);
});

test('parseThieuChuu', () => {
  const m = parseThieuChuu('丁\tđinh|chênh<br>1. Can Ðinh\n东\tđông<br>1. Phương đông\n愛慕\tái mộ<br>x\n');
  assert.deepEqual(m.get('丁'), ['đinh', 'chênh']);
  assert.deepEqual(m.get('东'), ['đông']);
  assert.equal(m.has('愛慕'), false);
});

test('buildWords', () => {
  const f = (traditional, pinyin, numeric, meanings) => ({ traditional, transcriptions: { pinyin, numeric }, meanings });
  const hsk = [
    { simplified: '爱', level: ['new-2', 'old-1'], forms: [f('愛', 'ài', 'ai4', ['love'])] },
    { simplified: '猫', level: ['new-3', 'new-1'], forms: [f('貓', 'māo', 'mao1', ['cat'])] },
    { simplified: '学习', level: ['new-1'], forms: [f('學習', 'xué xí', 'xue2 xi2', ['study'])] },
    { simplified: '龘', level: ['new-7'], forms: [f('龘', 'dá', 'da2', ['dragon'])] },
    { simplified: '保', level: ['new-1'], forms: [f('保', 'Bǎo', 'Bao3', ['Bulgaria']), f('葆', 'bǎo', 'bao3', ['variant of 保']), f('保', 'bǎo', 'bao3', ['to protect'])] },
    { simplified: '儿', level: ['new-1'], forms: [f('兒', 'ér', 'er2', ['son'])] },
  ];
  const cv = parseCvdict('愛 爱 [Ai4] /họ Ái/\n愛 爱 [ai4] /LT:個|个[ge4],座[zuo4]/yêu/xem 愛|爱[ai4]/cũng viết 愛|爱/họ [Ai4]/[Ai4]/yêu/\n'
    + '學習 学习 [xue2 xi2] /học tập/\n');
  const tc = parseThieuChuu('爱\tái<br>x\n習\ttập<br>x\n儿\tnhân<br>x\n兒\tnhi<br>x\n');
  const uh = parseUnihan('U+611B\tkVietnamese\tái\nU+5B78\tkVietnamese\thọc\nU+7FD2\tkVietnamese\tnôm\n');
  const w = buildWords(hsk, cv, tc, uh);
  assert.equal(w.length, 5);
  assert.deepEqual(w[0], { simp: '爱', level: 2, forms: [{ trad: '愛', pinyin: 'ài', hanviet: [['ái']],
    vi: ['yêu', 'xem 爱', 'cũng viết 爱', 'họ', 'lượng từ: 个,座'], en: false }] });
  assert.deepEqual(w[1], { simp: '猫', level: 1, forms: [{ trad: '貓', pinyin: 'māo', hanviet: [[]], vi: ['cat'], en: true }] });
  assert.deepEqual(w[2].forms[0].hanviet, [['học'], ['tập']]);
  // Form thường đứng trước tên riêng, biến thể/họ đứng cuối.
  assert.deepEqual(w[3].forms.map(x => [x.trad, x.pinyin]), [['保', 'bǎo'], ['保', 'Bǎo'], ['葆', 'bǎo']]);
  // Thiều Chửu tra theo phồn thể trước: 兒 → nhi, không phải 儿 → nhân.
  assert.deepEqual(w[4].forms[0].hanviet, [['nhi']]);
});

test('words.json', () => {
  const words = JSON.parse(readFileSync(new URL('./words.json', import.meta.url), 'utf8'));
  for (const l of [1, 2, 3, 4, 5]) assert.ok(words.some(w => w.level === l), `thiếu HSK${l}`);
  assert.ok(words.every(w => w.level >= 1 && w.level <= 5));
  assert.ok(words.find(w => w.simp === '爱').forms[0].hanviet[0].includes('ái'));
  assert.equal(words.find(w => w.simp === '学习').forms[0].en, false);
  const pos = words.flatMap(w => w.forms.flatMap(f => f.hanviet));
  assert.ok(pos.filter(r => r.length === 0).length / pos.length < 0.01, 'thiếu âm Hán Việt quá 1%');
  assert.ok(!shortMeaning(words.find(w => w.simp === '白')).startsWith('họ'));
  assert.deepEqual(words.filter(w => /[[|]/.test(shortMeaning(w))).map(w => w.simp), []);
  assert.deepEqual(words.flatMap(w => w.forms.flatMap(f => f.vi)).filter(v => /[[|]/.test(v)), []);
  assert.ok(hanvietText(words.find(w => w.simp === '儿子').forms[0]).startsWith('nhi'));
  assert.deepEqual(words.filter(w => /biến thể/i.test(shortMeaning(w))).map(w => w.simp), []);
  assert.ok(shortMeaning(words.find(w => w.simp === '比')).startsWith('so sánh'));
  assert.deepEqual(words.flatMap(w => w.forms.flatMap(f => f.vi)).filter(v => /^biến thể/i.test(v)), []);
  assert.deepEqual(words.flatMap(w => w.forms.flatMap(f => f.vi)).filter(v => v.includes('LT:')), []);
});

import { pickWords, shortMeaning, hanvietText, makeQuiz } from './lesson.js';

const mk = (simp, level, vi, pinyin = simp) => ({ simp, level, forms: [{ trad: simp, pinyin, hanviet: [], vi, en: false }] });
const pool = Array.from({ length: 40 }, (_, i) => mk('字' + i, 1, ['nghĩa ' + i]))
  .concat([mk('字0', 1, ['trùng simp']), mk('甲', 1, ['giống']), mk('乙', 1, ['giống']), mk('丙', 1, ['giống']), mk('别', 2, ['khác cấp'])]);

test('pickWords', () => {
  for (let i = 0; i < 100; i++) {
    const p = pickWords(pool, 1);
    assert.equal(p.length, 10);
    assert.equal(new Set(p.map(w => w.simp)).size, 10);
    assert.ok(p.every(w => w.level === 1));
  }
});

test('shortMeaning', () => {
  assert.equal(shortMeaning(mk('a', 1, ['một', 'hai', 'ba'])), 'một; hai');
  assert.equal(shortMeaning(mk('a', 1, ['một'])), 'một');
});

test('hanvietText', () => {
  assert.equal(hanvietText({ hanviet: [['học'], ['tập']] }), 'học tập');
  assert.equal(hanvietText({ hanviet: [['hành', 'hàng'], []] }), 'hành/hàng ?');
});

test('makeQuiz', () => {
  const lvl = pool.filter(w => w.level === 1);
  const types = new Set();
  for (let i = 0; i < 100; i++) {
    const lesson = pickWords(lvl, 1);
    const q = makeQuiz(lesson, lvl, { voice: true });
    assert.equal(q.length, 10);
    assert.deepEqual(new Set(q.map(x => x.word.simp)), new Set(lesson.map(w => w.simp)));
    for (const x of q) {
      types.add(x.type);
      assert.equal(x.options.length, 4);
      assert.equal(new Set(x.options.map(o => o.simp)).size, 4);
      assert.equal(x.options[x.answer].simp, x.word.simp);
      if (x.type === 'meaning') assert.equal(new Set(x.options.map(shortMeaning)).size, 4);
    }
  }
  assert.deepEqual(types, new Set(['meaning', 'listen']));
  const noVoice = makeQuiz(pickWords(lvl, 1), lvl, { voice: false });
  assert.ok(noVoice.every(x => x.type === 'meaning'));
  // Câu nghe không có lựa chọn sai đồng âm với đáp án (的/地).
  const homo = [mk('的', 1, ['của'], 'de'), mk('地', 1, ['đất'], 'De'), mk('得', 1, ['được'], 'd e'), mk('甲', 1, ['a']), mk('乙', 1, ['b']), mk('丙', 1, ['c'])];
  for (let i = 0; i < 50; i++) {
    const [x] = makeQuiz([homo[0]], homo, { voice: true });
    if (x.type === 'listen') assert.deepEqual(new Set(x.options.map(o => o.simp)), new Set(['的', '甲', '乙', '丙']));
  }
});

import { downloadProgress } from './lesson.js';

test('downloadProgress', () => {
  assert.equal(downloadProgress(0, 100), 0);
  assert.equal(downloadProgress(50, 100), 45);
  assert.equal(downloadProgress(200, 100), 90);
  assert.equal(downloadProgress(0, 0), 0);
  assert.equal(downloadProgress(300000, 0), 45);
  assert.ok(downloadProgress(1e9, 0) < 90);
});

import { pickVoice } from './lesson.js';

test('pickVoice', () => {
  const v = (name, lang) => ({ name, lang });
  const apple = [v('Eddy (Chinese (China mainland))', 'zh-CN'), v('Flo (Chinese (China mainland))', 'zh-CN'),
    v('Li-Mu', 'zh-CN'), v('Meijia', 'zh-TW'), v('Sinji', 'zh-HK'), v('Tingting', 'zh-CN'), v('Yu-shu', 'zh-CN')];
  assert.equal(pickVoice(apple).name, 'Tingting');
  assert.equal(pickVoice([...apple, v('Tingting (Enhanced)', 'zh-CN')]).name, 'Tingting (Enhanced)');
  assert.equal(pickVoice([v('Google US English', 'en-US'), v('Google 普通话（中国大陆）', 'zh-CN'), ...apple]).name, 'Google 普通话（中国大陆）');
  assert.equal(pickVoice([v('Eddy (Chinese (Taiwan))', 'zh-TW'), v('Meijia', 'zh-TW')]).name, 'Meijia');
  assert.equal(pickVoice([v('Sinji', 'zh-HK'), v('Eddy (Chinese (China mainland))', 'zh-CN')]).name, 'Eddy (Chinese (China mainland))');
  assert.equal(pickVoice([v('Samantha', 'en-US')]), null);
});

test('numToMarks', () => {
  assert.equal(numToMarks('ni3 hao3'), 'nǐ hǎo');
  assert.equal(numToMarks('lu:4 nu:3'), 'lǜ nǚ');
  assert.equal(numToMarks('liu2 gui4 xiong2 ou3'), 'liú guì xióng ǒu');
  assert.equal(numToMarks('Ai4 er2 r5 ma5'), 'Ài ér r ma');
  assert.equal(numToMarks('m2 · xx5'), 'm · xx');
});

test('buildDict', () => {
  const cv = parseCvdict('學習 学习 [xue2 xi2] /học tập/xem 學|学[xue2]/\n好 好 [hao3] /tốt/\n'
    + '辭典 辞典 [ci2 dian3] /biến thể của 詞典|词典[ci2 dian3]/\n愛 爱 [ai4] /biến thể của 爱/yêu/\n');
  const tc = parseThieuChuu('習\ttập<br>x\n好\thảo|hiếu<br>x\n');
  const uh = parseUnihan('U+5B78\tkVietnamese\thọc\nU+611B\tkVietnamese\tái\n');
  const d = buildDict(cv, tc, uh);
  assert.deepEqual(d.rows, [['学习', '學習', 'xué xí', 'học tập/xem 学'], ['好', '', 'hǎo', 'tốt'],
    ['辞典', '辭典', 'cí diǎn', 'biến thể của 词典'], ['爱', '愛', 'ài', 'yêu']]);
  assert.deepEqual(d.hv, { 學: 'học', 習: 'tập', 好: 'hảo/hiếu', 愛: 'ái' });
});

import { indexDict, searchVi, hvText } from './lesson.js';

test('searchVi', () => {
  const ix = indexDict([
    ['哭', '', 'kū', 'khóc'],
    ['学校', '學校', 'xué xiào', 'trường học'],
    ['學', '', 'Xué', 'họ Học'],
    ['学', '學', 'xué', 'học/bắt chước'],
    ['学习', '學習', 'xué xí', 'học tập/nghiên cứu'],
    ['棒', '', 'bàng', 'tốt'],
    ['好', '', 'hǎo', 'tốt/hay'],
    ['窍门', '', 'qiào mén', 'mẹo'],
    ['猫', '', 'māo', 'con mèo'],
  ]);
  const hsk = new Map([['好', 1]]);
  const find = (q, n) => searchVi(ix, q, hsk, n).map(r => r.simp);
  assert.deepEqual(find('học'), ['学', '学习', '学校', '學']);   // đúng nghĩa > đầu nghĩa > trong nghĩa; tên riêng cuối
  assert.deepEqual(find('Hoc'), ['学', '学习', '学校', '學']);   // gõ không dấu, không phân biệt hoa thường
  assert.deepEqual(find('tốt'), ['好', '棒']);                    // ngang hạng: từ HSK trước
  assert.deepEqual(find('trườ'), ['学校']);                       // đang gõ dở
  assert.deepEqual(find('mèo'), ['猫', '窍门']);                  // gõ có dấu: khớp đúng dấu trước
  assert.deepEqual(find('meo'), ['窍门', '猫']);
  assert.deepEqual(find('  '), []);
  assert.equal(find('học', 2).length, 2);
  assert.equal(hvText(ix[1], { 學: 'học', 校: 'hiệu/giáo' }), 'học hiệu/giáo');
  assert.equal(hvText(ix[5], {}), '?');
});

import { REVIEW_TTL, REVIEW_MAX, addLearned, recordReview, pruneReview, reviewBatch, reviewStore } from './lesson.js';

test('review list', () => {
  assert.equal(REVIEW_TTL, 86400000);
  assert.equal(REVIEW_MAX, 2);
  const known = new Set(['爱', '猫', '狗']);
  let l = addLearned([], ['爱', '猫'], 1000);
  assert.deepEqual(l, [{ simp: '爱', savedAt: 1000, reviews: 0 }, { simp: '猫', savedAt: 1000, reviews: 0 }]);
  assert.equal(pruneReview(l, known, 1000 + REVIEW_TTL - 1).length, 2);   // còn 1 ms
  assert.equal(pruneReview(l, known, 1000 + REVIEW_TTL).length, 0);       // đúng 24 giờ là hết
  l = recordReview(l, '爱');
  assert.equal(l.find(e => e.simp === '爱').reviews, 1);
  l = recordReview(l, '爱');
  assert.deepEqual(l.map(e => e.simp), ['猫']);                            // ôn đủ 2 lần thì bỏ
  assert.deepEqual(recordReview(l, '鼠'), l);                              // từ không có: không đổi
  l = recordReview(addLearned(addLearned([], ['狗'], 1), ['猫'], 5), '猫');
  l = addLearned(l, ['猫'], 9);                                            // học lại: đặt lại hạn, không nhân đôi
  assert.deepEqual(l, [{ simp: '狗', savedAt: 1, reviews: 0 }, { simp: '猫', savedAt: 9, reviews: 0 }]);
  const before = JSON.stringify(l);
  recordReview(l, '狗'); addLearned(l, ['爱'], 10); pruneReview(l, known, 1e12);
  assert.equal(JSON.stringify(l), before);                                 // không sửa mảng đầu vào
  assert.deepEqual(pruneReview([null, { simp: 1, savedAt: 1, reviews: 0 }, { simp: '猫' }, { simp: '猫', savedAt: 1, reviews: 2 },
    { simp: '猫', savedAt: 1, reviews: 0.5 }, { simp: '猫', savedAt: 'x', reviews: 0 }, { simp: '鼠', savedAt: 1, reviews: 0 }], known, 2), []);
  assert.deepEqual(reviewBatch([{ simp: 'a', savedAt: 3, reviews: 0 }, { simp: 'b', savedAt: 1, reviews: 1 }, { simp: 'c', savedAt: 2, reviews: 0 }], 2), ['b', 'c']);
  assert.equal(reviewBatch(Array.from({ length: 12 }, (_, i) => ({ simp: String(i), savedAt: i, reviews: 0 }))).length, 10);
  assert.deepEqual(reviewBatch([]), []);
});

test('reviewStore', () => {
  const fake = (over = {}) => {
    const m = new Map();
    return { getItem: k => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: k => m.delete(k), ...over };
  };
  const err = name => () => { throw Object.assign(new Error(name), { name }); };
  const list = [{ simp: '爱', savedAt: 1, reviews: 0 }];
  const s = fake();
  const st = reviewStore(s);
  assert.deepEqual(st.load(), []);
  assert.equal(st.save(list), 'ok');
  assert.equal(s.getItem('vitr.review'), JSON.stringify(list));
  assert.deepEqual(st.load(), list);
  assert.equal(st.clear(), 'ok');
  assert.deepEqual(st.load(), []);
  s.setItem('vitr.review', '{oops');
  assert.deepEqual(st.load(), []);
  s.setItem('vitr.review', '{"a":1}');
  assert.deepEqual(st.load(), []);
  assert.equal(reviewStore(fake({ setItem: err('QuotaExceededError') })).save(list), 'full');
  assert.equal(reviewStore(fake({ setItem: err('NS_ERROR_DOM_QUOTA_REACHED') })).save(list), 'full');
  assert.equal(reviewStore(fake({ setItem: err('SecurityError') })).save(list), 'blocked');
  assert.equal(reviewStore(fake({ setItem: err('QuotaExceededError') })).clear(), 'full');
  assert.deepEqual(reviewStore(fake({ getItem: err('SecurityError') })).load(), []);
  const none = reviewStore(null);
  assert.deepEqual(none.load(), []);
  assert.equal(none.save(list), 'blocked');
  assert.equal(none.clear(), 'blocked');
});
