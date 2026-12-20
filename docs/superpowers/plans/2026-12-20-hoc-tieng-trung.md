# Học tiếng Trung ngẫu nhiên theo HSK — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Web app tĩnh: mở app là màn loading (nền và icon minh họa Sài Gòn × Tử Cấm Thành, thanh tiến độ), tới 100% tự vào học; chọn một cấp HSK1…HSK5 (chuẩn mới 2021), tạo bài 10 thẻ từ + 10 câu trắc nghiệm, có pinyin, âm Hán Việt, nghĩa tiếng Việt và phát âm.

**Architecture:** Script Node chạy một lần ghép danh sách HSK + CVDICT + âm Hán Việt (Thiều Chửu, dự phòng Unihan) thành `words.json`. App là HTML/CSS/JS thuần: `lesson.js` chứa logic thuần (dùng chung cho trình duyệt và test), `app.js` điều khiển giao diện và giọng đọc `speechSynthesis`. Ảnh nền và icon là SVG tự vẽ trong `assets/`.

**Tech Stack:** HTML, CSS, JavaScript ES modules; Node ≥ 18 (chỉ thư viện chuẩn, `node:test`, `node:assert`); `python3 -m http.server` để chạy thử.

**Spec:** `docs/superpowers/specs/2026-12-20-hoc-tieng-trung-design.md`

Mọi đường dẫn bên dưới tính từ thư mục gốc dự án `hoc-tieng-trung/`.

## Global Constraints

- Không framework, không bundler, không dependency; Node ≥ 18, chỉ thư viện chuẩn.
- HSK chuẩn mới (2021), nhãn `new-1` … `new-5`; người học chọn **một** cấp; chỉ bốc từ mới của cấp đó.
- Một bài: 10 từ không trùng `simp`, 10 câu hỏi, mỗi câu 4 đáp án.
- Giọng đọc: `lang = "zh-CN"`, tốc độ 🔊 1.0 và 🐢 0.6; chờ `voiceschanged` tối đa 1 giây.
- `data/raw/` nằm trong `.gitignore`, không deploy.
- Giao diện tiếng Việt. Chữ trên nút: "Tạo bài", "Tiếp", "Làm kiểm tra", "Bài mới", "Đổi cấp", "Thử lại".
- Không lưu gì giữa các lần mở trang.
- Người dùng đã đồng ý: tải 4 file nguồn ở Task 1 Step 1 (complete.json 9,8 MB, CVDICT.u8 10,8 MB, Unihan.zip 8,3 MB, TudienThienChuu.tab 2,05 MB) và dùng git cục bộ (`git init` trong `hoc-tieng-trung/`, commit sau mỗi task, không push).

## Review Focus

- `complete.json` có thể có nhiều mục cùng `simp` trong một cấp → `pickWords` vẫn phải trả 10 `simp` khác nhau (test ở Task 2).
- Từ đồng nghĩa: nhiều từ cùng `shortMeaning` → câu `"meaning"` không được có hai lựa chọn hiển thị giống nhau (test ở Task 2).
- Bấm đáp án hai lần liên tiếp → chỉ lần đầu được tính điểm (kiểm tra bằng tay ở Task 4).
- Bấm 🔊 liên tục → câu đang đọc bị dừng, không đọc chồng hay xếp hàng (kiểm tra bằng tay ở Task 4).
- Chữ không có âm Hán Việt, nghĩa chỉ có tiếng Anh → hiện `?` và nhãn `EN`, không vỡ giao diện (test `hanvietText` ở Task 2, kiểm tra bằng tay ở Task 4).

---

### Task 1: Dựng dữ liệu `words.json`

**Files:**
- Create: `scripts/build-data.mjs`, `test.mjs`, `.gitignore`
- Generate: `words.json`

**Interfaces:**
- Produces (`scripts/build-data.mjs`, ES module, `main()` chỉ chạy khi gọi trực tiếp `node scripts/build-data.mjs`):
  - `pinyinKey(numeric: string): string`: bỏ khoảng trắng, `u:` và `ü` → `v`, **giữ chữ hoa/thường**.
  - `parseCvdict(text: string): Map<string, Array<{trad, simp, key, vi: string[]}>>`: khóa là chữ giản thể, giữ thứ tự dòng, bỏ dòng `#` và dòng trống.
  - `parseUnihan(text: string): Map<string, string[]>`: chữ → các âm `kVietnamese` (tách theo khoảng trắng); chỉ xét dòng bắt đầu bằng `U+`.
  - `parseThieuChuu(text: string): Map<string, string[]>`: chữ → các âm, theo định dạng ở spec §4.4.
  - `buildWords(hsk: object[], cvdict, thieuChuu, unihan): Word[]`, với `Word = { simp, level, forms: [{ trad, pinyin, hanviet: string[][], vi: string[], en: boolean }] }`. Lọc, gán cấp, thứ tự ghép CVDICT, thứ tự tra âm Hán Việt (Thiều Chửu giản thể → Thiều Chửu phồn thể → Unihan phồn thể): đúng như spec §4.
  - `words.json`: mảng `Word`.

- [ ] **Step 1: Tải dữ liệu nguồn và kiểm tra định dạng**

```bash
mkdir -p data/raw/unihan
curl -L -o data/raw/complete.json https://raw.githubusercontent.com/drkameleon/complete-hsk-vocabulary/main/complete.json
curl -L -o data/raw/CVDICT.u8 https://github.com/ph0ngp/CVDICT/raw/refs/heads/main/CVDICT.u8
curl -L -o data/raw/Unihan.zip https://www.unicode.org/Public/UCD/latest/ucd/Unihan.zip
unzip -o data/raw/Unihan.zip -d data/raw/unihan
curl -L -o data/raw/TudienThienChuu.tab https://raw.githubusercontent.com/catusf/tudien/refs/heads/master/dict/TudienThienChuu.tab
head -c 800 data/raw/complete.json; echo
grep -v '^#' data/raw/CVDICT.u8 | head -3
grep -h 'kVietnamese' data/raw/unihan/*.txt | head -3
```

Mong đợi: mục `complete.json` có `simplified`, `level` (ví dụ `["new-1","old-1"]`), `forms[].traditional`, `forms[].transcriptions.pinyin|numeric`, `forms[].meanings`; dòng CVDICT dạng `Phồn Giản [pin1 yin1] /nghĩa/…/`; dòng Unihan dạng `U+XXXX<TAB>kVietnamese<TAB>âm`. Nếu khác: sửa fixture ở Step 2 và bộ đọc cho khớp dữ liệu thật, ghi lại khác biệt.

Chạy `git init` trong `hoc-tieng-trung/` (nếu chưa có `.git`). Tạo `.gitignore` gồm một dòng `data/raw/`.

- [ ] **Step 2: Viết test thất bại trong `test.mjs`**

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pinyinKey, parseCvdict, parseUnihan, parseThieuChuu, buildWords } from './scripts/build-data.mjs';

test('pinyinKey', () => {
  assert.equal(pinyinKey('nu:3 er2'), 'nv3er2');
  assert.equal(pinyinKey('lü4'), 'lv4');
  assert.equal(pinyinKey('Ai4'), 'Ai4');
});

test('parseCvdict', () => {
  const m = parseCvdict('# c\n\n愛 爱 [Ai4] /họ Ái/\n愛 爱 [ai4] /yêu/thích/\n');
  assert.equal(m.get('爱').length, 2);
  assert.deepEqual(m.get('爱')[1], { trad: '愛', simp: '爱', key: 'ai4', vi: ['yêu', 'thích'] });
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
  ];
  const cv = parseCvdict('愛 爱 [Ai4] /họ Ái/\n愛 爱 [ai4] /yêu/\n學習 学习 [xue2 xi2] /học tập/\n');
  const tc = parseThieuChuu('爱\tái<br>x\n習\ttập<br>x\n');
  const uh = parseUnihan('U+611B\tkVietnamese\tái\nU+5B78\tkVietnamese\thọc\nU+7FD2\tkVietnamese\tnôm\n');
  const w = buildWords(hsk, cv, tc, uh);
  assert.equal(w.length, 3);
  assert.deepEqual(w[0], { simp: '爱', level: 2, forms: [{ trad: '愛', pinyin: 'ài', hanviet: [['ái']], vi: ['yêu'], en: false }] });
  assert.deepEqual(w[1], { simp: '猫', level: 1, forms: [{ trad: '貓', pinyin: 'māo', hanviet: [[]], vi: ['cat'], en: true }] });
  assert.deepEqual(w[2].forms[0].hanviet, [['học'], ['tập']]);
});

test('words.json', () => {
  const words = JSON.parse(readFileSync(new URL('./words.json', import.meta.url), 'utf8'));
  for (const l of [1, 2, 3, 4, 5]) assert.ok(words.some(w => w.level === l), `thiếu HSK${l}`);
  assert.ok(words.every(w => w.level >= 1 && w.level <= 5));
  assert.ok(words.find(w => w.simp === '爱').forms[0].hanviet[0].includes('ái'));
  assert.equal(words.find(w => w.simp === '学习').forms[0].en, false);
  const pos = words.flatMap(w => w.forms.flatMap(f => f.hanviet));
  assert.ok(pos.filter(r => r.length === 0).length / pos.length < 0.01, 'thiếu âm Hán Việt quá 1%');
});
```

- [ ] **Step 3: Chạy test, xác nhận thất bại**

Run: `node test.mjs`
Expected: FAIL (không tìm thấy `./scripts/build-data.mjs`).

- [ ] **Step 4: Viết `scripts/build-data.mjs`**

Năm hàm theo Interfaces. `main()` đọc `data/raw/complete.json`, `data/raw/CVDICT.u8`, `data/raw/TudienThienChuu.tab`, mọi `data/raw/unihan/Unihan*.txt` (nối lại rồi đưa vào `parseUnihan`), ghi `words.json` (JSON không thụt lề), in số từ mỗi cấp, số form có `en: true`, số chữ không có âm Hán Việt. Kiểm tra chạy trực tiếp: `import.meta.url === pathToFileURL(process.argv[1]).href`.

- [ ] **Step 5: Sinh dữ liệu**

Run: `node scripts/build-data.mjs`
Expected: in 5 dòng số từ, gần HSK1 500, HSK2 772, HSK3 973, HSK4 1.000, HSK5 1.071. Lệch hơn 10% ở cấp nào thì kiểm tra lại cách lọc `level` trước khi đi tiếp.

- [ ] **Step 6: Chạy test, xác nhận đạt**

Run: `node test.mjs`
Expected: 6 test PASS.

- [ ] **Step 7: Commit**

```bash
git add .gitignore docs scripts/build-data.mjs test.mjs words.json
git commit -m "feat: build words.json from HSK, CVDICT, Thieu Chuu and Unihan"
```

---

### Task 2: Logic bài học `lesson.js`

**Files:**
- Create: `lesson.js`
- Modify: `test.mjs` (thêm test cuối file)

**Interfaces:**
- Consumes: kiểu `Word` từ Task 1.
- Produces (`lesson.js`, ES module, không đụng DOM):
  - `pickWords(words: Word[], level: number, n = 10): Word[]`: n từ ngẫu nhiên đúng cấp, `simp` không trùng.
  - `shortMeaning(word: Word): string`: hai nghĩa đầu của `forms[0].vi`, nối bằng `"; "`.
  - `hanvietText(form): string`: mỗi chữ nối các âm bằng `/`, các chữ cách nhau bằng dấu cách, chữ không có âm → `?`.
  - `makeQuiz(lessonWords: Word[], pool: Word[], { voice }: { voice: boolean }): Question[]`, với `Question = { word: Word, type: "meaning" | "listen", options: Word[], answer: number }`. Quy tắc giống spec §5. Distractor lấy từ `pool` (người gọi truyền vào các từ cùng cấp).

- [ ] **Step 1: Thêm test thất bại vào cuối `test.mjs`**

```js
import { pickWords, shortMeaning, hanvietText, makeQuiz } from './lesson.js';

const mk = (simp, level, vi) => ({ simp, level, forms: [{ trad: simp, pinyin: 'x', hanviet: [], vi, en: false }] });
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
});
```

- [ ] **Step 2: Chạy test, xác nhận thất bại**

Run: `node test.mjs`
Expected: FAIL (không tìm thấy `./lesson.js`). Import lỗi làm cả file dừng, nên chưa test nào chạy.

- [ ] **Step 3: Viết `lesson.js`** theo Interfaces. Xáo trộn bằng Fisher–Yates với `Math.random`. `pickWords` loại trùng `simp` trước khi bốc.

- [ ] **Step 4: Chạy test, xác nhận đạt**

Run: `node test.mjs`
Expected: 10 test PASS.

- [ ] **Step 5: Commit**

```bash
git add lesson.js test.mjs
git commit -m "feat: lesson and quiz generation"
```

---

### Task 3: Màn hình loading, ảnh SVG và nạp dữ liệu

**Files:**
- Create: `index.html`, `style.css`, `app.js`, `assets/bg.svg`, `assets/icon.svg`
- Modify: `lesson.js` (thêm `downloadProgress`), `test.mjs` (thêm test cuối file)

**Interfaces:**
- Consumes: `words.json` (Task 1).
- Produces:
  - `lesson.js`: `downloadProgress(received: number, total: number): number`, phần trăm 0–90. Khi `total > 0`: `90 * min(received / total, 1)`. Khi `total = 0`: `90 * received / (received + 300000)`.
  - `app.js` (không export):
    - `loadWords(onProgress: (percent: number) => void): Promise<Word[]>`: đọc `words.json` theo luồng (`res.body.getReader()`), báo tiến độ bằng `downloadProgress`. `total` = `Content-Length` nếu có và không có `Content-Encoding`, ngược lại là 0. Trả mảng `Word` và giữ trong bộ nhớ.
    - `initVoice(): Promise<SpeechSynthesisVoice | null>`: ưu tiên giọng `zh-CN`, sau đó bất kỳ giọng `zh*`, chờ `voiceschanged` tối đa 1 giây.
    - `speak(text: string, rate: number): void`: gọi `speechSynthesis.cancel()` rồi mới đọc với `lang = "zh-CN"`.
    - `showLevel(): void`: hiện màn chọn cấp. Ở task này chỉ cần màn hiện ra với 5 nút HSK1…HSK5; Task 4 làm phần còn lại.

- [ ] **Step 1: Thêm test thất bại vào cuối `test.mjs`**

```js
import { downloadProgress } from './lesson.js';

test('downloadProgress', () => {
  assert.equal(downloadProgress(0, 100), 0);
  assert.equal(downloadProgress(50, 100), 45);
  assert.equal(downloadProgress(200, 100), 90);
  assert.equal(downloadProgress(0, 0), 0);
  assert.equal(downloadProgress(300000, 0), 45);
  assert.ok(downloadProgress(1e9, 0) < 90);
});
```

- [ ] **Step 2: Chạy test, xác nhận thất bại**

Run: `node test.mjs`
Expected: FAIL (`downloadProgress` không được export).

- [ ] **Step 3: Thêm `downloadProgress` vào `lesson.js`.** Chạy `node test.mjs`, mong đợi 11 test PASS.

- [ ] **Step 4: Vẽ `assets/bg.svg` và `assets/icon.svg`** theo mục "Màn hình loading" của spec: bố cục, màu, `viewBox`, `preserveAspectRatio`. SVG viết tay: hình khối phẳng, gradient, không nhúng ảnh raster, không dùng font ngoài. Kiểm tra: `wc -c assets/bg.svg` dưới 30000; mở từng file trên trình duyệt, nhận ra được ba công trình Sài Gòn và mái Ngọ Môn; icon thu về 32px vẫn nhận ra.

- [ ] **Step 5: Viết `index.html`, `style.css` và phần loading của `app.js`**
  - `index.html`: `lang="vi"`, `<meta name="viewport" content="width=device-width, initial-scale=1">`, `<link rel="icon" href="assets/icon.svg" type="image/svg+xml">`, `<script type="module" src="app.js">`. Các vùng màn hình: loading, chọn cấp, thẻ, trắc nghiệm, kết quả. Chân trang đúng câu: `Dữ liệu: CVDICT (CC BY-SA 4.0), CC-CEDICT (CC BY-SA 4.0), complete-hsk-vocabulary (MIT), Từ điển Thiều Chửu (CC0), Unicode Unihan (Unicode License v3).`
  - Màn loading: theo spec, với `<progress max="100">` và chữ `Đang tải… N%`.
  - Khi mở trang: chạy `loadWords` (0–90%) rồi `initVoice` (90–100%). Đợi đủ ít nhất 1 giây tính từ lúc mở, mờ dần 300 ms, rồi gọi `showLevel()`.
  - Lỗi tải: dừng thanh tiến độ, hiện `Không tải được dữ liệu` kèm nút `Thử lại`; bấm thì tải lại từ 0%.
  - `style.css`: mobile-first, một cột; màn loading phủ toàn màn hình với `background: url(assets/bg.svg) center / cover`; chữ trên nền có bóng hoặc nền mờ để đọc được.

- [ ] **Step 6: Kiểm tra trên trình duyệt**

Run: `python3 -m http.server 8000` trong `hoc-tieng-trung/`, mở `http://localhost:8000`.
Đạt khi:
- Màn loading có nền, icon, thanh tiến độ chạy tới 100%, rồi tự sang màn chọn cấp.
- Tải lại trang khi dữ liệu đã có trong cache: màn loading vẫn hiện khoảng 1 giây, không chớp tắt.
- Tab trình duyệt hiện icon.
- Tạm đổi tên `words.json` → thấy thông báo lỗi và nút "Thử lại". Đổi lại tên → bấm "Thử lại" → vào được màn chọn cấp.

- [ ] **Step 7: Commit**

```bash
git add index.html style.css app.js assets lesson.js test.mjs
git commit -m "feat: loading screen with Saigon x Forbidden City art"
```

---

### Task 4: Màn học thẻ, trắc nghiệm, kết quả

**Files:**
- Modify: `app.js`, `style.css`, `index.html` (nếu cần thêm phần tử)

**Interfaces:**
- Consumes: `pickWords`, `shortMeaning`, `hanvietText`, `makeQuiz` (Task 2); `loadWords` (từ bộ nhớ), `initVoice`, `speak`, `showLevel` (Task 3).
- Produces: luồng màn hình 1–4 của spec §6, xử lý lỗi theo spec §7.

- [ ] **Step 1: Viết các màn chọn cấp, thẻ, trắc nghiệm, kết quả trong `app.js`** theo spec §6.
  - Không có giọng: ẩn 🔊/🐢, dùng `voice: false`, hiện dòng `Máy này chưa có giọng đọc tiếng Trung, đã tắt phần nghe.`
  - Trắc nghiệm: gọi `makeQuiz(lesson, words.filter(w => w.level === level), { voice })`.
  - Sau cú bấm đáp án đầu tiên, khóa cả 4 nút, để bấm lần hai không cộng điểm.
  - Câu `"listen"` gọi `speak(word.simp, 1)` ngay khi hiện câu.
  - Nghĩa có `en: true` hiện nhãn `EN`; âm Hán Việt hiển thị bằng `hanvietText`.

- [ ] **Step 2: Bổ sung `style.css`**: chữ Hán cỡ lớn; nút đáp án cho phép xuống dòng với nghĩa dài; lớp `.correct` tô xanh, `.wrong` tô đỏ.

- [ ] **Step 3: Kiểm tra trên trình duyệt máy tính**

Run: `python3 -m http.server 8000` trong `hoc-tieng-trung/`, mở `http://localhost:8000`.
Đạt khi:
- Sau màn loading: chọn HSK1 → "Tạo bài" → 10 thẻ có chữ Hán, pinyin, âm Hán Việt, nghĩa. 🔊 và 🐢 đọc được; bấm 🔊 liên tục không bị đọc chồng.
- "Làm kiểm tra" → 10 câu có cả hai kiểu. Bấm đáp án hai lần chỉ được tính một lần.
- Màn kết quả có điểm x/10 và danh sách từ sai. "Bài mới" ra bài khác cùng cấp; "Đổi cấp" về màn chọn cấp.
- Lặp lại với HSK5.

- [ ] **Step 4: Kiểm tra trên iPhone (Safari)**: chạy `python3 -m http.server 8000 --bind 0.0.0.0`, mở `http://<IP máy Mac>:8000` trong cùng mạng Wi-Fi. Đạt khi màn loading phủ kín, làm hết được một bài, chữ không tràn khung và 🔊 đọc được sau khi bấm.

- [ ] **Step 5: Chạy lại toàn bộ test**

Run: `node test.mjs`
Expected: 11 test PASS.

- [ ] **Step 6: Commit**

```bash
git add app.js style.css index.html
git commit -m "feat: lesson cards, quiz and results"
```
