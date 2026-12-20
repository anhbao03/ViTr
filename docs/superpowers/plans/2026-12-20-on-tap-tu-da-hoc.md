# Ôn tập từ đã học — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Lưu 10 từ của mỗi bài đã học vào `localStorage`, cho ôn bằng trắc nghiệm; mỗi từ bị xóa sau 2 lần ôn hoặc 24 giờ, cái nào đến trước; báo ⚠️ khi không ghi được.

**Architecture:** Logic thuần (danh sách ôn, bọc storage) nằm trong `lesson.js`, test bằng `node:test` với storage giả. `app.js` giữ danh sách ôn trong bộ nhớ, ghi xuống `localStorage` sau mỗi thay đổi, thêm chế độ trắc nghiệm `review` dùng lại `makeQuiz` và màn kết quả.

**Tech Stack:** HTML/CSS/JS ES module thuần, Node ≥ 18 (`node test.mjs`), không dependency.

**Spec:** `docs/superpowers/specs/2026-12-20-hoc-tieng-trung-design.md` — §2, §5 `lesson.js` (mục "Ôn tập"), §6 "Ôn tập", §7, §8, §10.

## Global Constraints

- Không framework, không bundler, không dependency mới.
- Khóa `localStorage`: `vitr.review`. Mục: `{ simp, savedAt, reviews }`, `savedAt` là mili giây epoch, `reviews` là 0 hoặc 1.
- `REVIEW_TTL = 86400000`, `REVIEW_MAX = 2`.
- Hàm ôn tập trong `lesson.js` trả mảng mới, không sửa mảng đầu vào; không đụng DOM.
- `reviewStore` trả trạng thái đúng ba giá trị `'ok' | 'full' | 'blocked'`.
- Chữ trên giao diện lấy nguyên văn từ spec §6 "Ôn tập": "Ôn tập (N từ)", "Ôn tiếp (N từ)", "Về trang chính", "Xóa dữ liệu đã học", "Đóng", ba câu thông báo và câu `confirm`.
- Mọi chuỗi dữ liệu đưa vào `innerHTML` đi qua `esc()` sẵn có trong `app.js`.
- Không commit `.vscode/`. Không push.

## Review Focus

- Bấm đáp án hai lần trong lượt ôn: chỉ tính một lần ôn (Task 3, bước kiểm trên trình duyệt).
- Bấm "Ôn tập"/"Ôn tiếp" khi danh sách đã rỗng (hết hạn hoặc vừa xóa trong lúc màn còn mở): về màn chọn cấp, không lỗi (Task 3).
- Truy cập `window.localStorage` ném lỗi (Safari chặn cookie): app vẫn khởi động, học và ôn trong phiên chạy được, ⚠️ hiện "blocked" ở lần ghi đầu (Task 3 bước khởi tạo, Task 4 bước kiểm).
- Ghi lỗi đúng lúc xong bài: ⚠️ hiện ngay trên màn kết quả (Task 4).
- Bấm "Ôn tập" trong hộp ⚠️: hộp đóng rồi mới vào trắc nghiệm, không bị `<dialog>` modal che (Task 4).

---

### Task 1: Hàm danh sách ôn trong `lesson.js`

**Files:**
- Modify: `lesson.js` (thêm cuối file)
- Test: `test.mjs`

**Interfaces:**
- Produces: `REVIEW_TTL: number`, `REVIEW_MAX: number`, `addLearned(list, simps: string[], now: number) → Entry[]`, `recordReview(list, simp: string) → Entry[]`, `pruneReview(list, known: Set<string>, now: number) → Entry[]`, `reviewBatch(list, n = 10) → string[]`.

- [ ] **Step 1: Viết test hỏng** — thêm vào `test.mjs` (import mới từ `./lesson.js`):

```js
import { REVIEW_TTL, REVIEW_MAX, addLearned, recordReview, pruneReview, reviewBatch } from './lesson.js';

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
```

- [ ] **Step 2: Chạy, thấy hỏng** — `node test.mjs` → SyntaxError: `lesson.js` không export `REVIEW_TTL`.
- [ ] **Step 3: Cài đặt** trong `lesson.js` theo spec §5. `pruneReview` dùng `e?.simp` để chịu được `null`; kiểm `Number.isFinite(savedAt)`, `Number.isInteger(reviews)`. `reviewBatch` sắp bản sao theo `savedAt` tăng dần.
- [ ] **Step 4: Chạy, thấy qua** — `node test.mjs` → `# fail 0`.
- [ ] **Step 5: Commit** — `git add lesson.js test.mjs && git commit -m "feat: review list helpers (24h / 2 reviews)"`

### Task 2: `reviewStore` trong `lesson.js`

**Files:**
- Modify: `lesson.js`
- Test: `test.mjs`

**Interfaces:**
- Consumes: không.
- Produces: `reviewStore(storage: Storage | null, key = 'vitr.review') → { load(): Entry[], save(list): 'ok'|'full'|'blocked', clear(): 'ok'|'full'|'blocked' }`.

- [ ] **Step 1: Viết test hỏng** — thêm `reviewStore` vào import và:

```js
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
```

- [ ] **Step 2: Chạy, thấy hỏng** — `node test.mjs` → không export `reviewStore`.
- [ ] **Step 3: Cài đặt** theo spec §5: `save` = `setItem(key, JSON.stringify(list))` trong try/catch; lỗi tên `QuotaExceededError` hoặc `NS_ERROR_DOM_QUOTA_REACHED` → `'full'`, lỗi khác hoặc `storage === null` → `'blocked'`. `clear` = `removeItem(key)` rồi `save([])`. `load` trả `[]` nếu không phải mảng hoặc ném lỗi.
- [ ] **Step 4: Chạy, thấy qua** — `node test.mjs` → `# fail 0`.
- [ ] **Step 5: Commit** — `git add lesson.js test.mjs && git commit -m "feat: reviewStore wraps localStorage with ok/full/blocked status"`

### Task 3: Nối ôn tập vào app

**Files:**
- Modify: `index.html` (trong `#level`, sau `#make`), `app.js`, `style.css`

**Interfaces:**
- Consumes: Task 1, Task 2.
- Produces (trong `app.js`, Task 4 dùng): `let review` (Entry[]), `let storeStatus` (`'ok'|'full'|'blocked'`), `let current` (id màn đang hiện, gán trong `show()`; không đặt tên `screen` vì trùng `window.screen`), `function persist()` (ghi `review`, gán `storeStatus`), `function startReview()`, `function showLevel()` (đã có, cập nhật nút ôn).

- [ ] **Step 1: HTML/CSS** — thêm `<button id="review-start" hidden></button>` ngay sau `#make`; CSS `#review-start { width: 100%; margin-top: 8px; }`.
- [ ] **Step 2: Khởi tạo** — `const store = (() => { try { return reviewStore(window.localStorage); } catch { return reviewStore(null); } })();` (truy cập thuộc tính `localStorage` có thể ném `SecurityError`). Trong `boot()` sau `loadWords`: `known = new Set(words.map(w => w.simp))`, `wordBy = new Map(words.map(w => [w.simp, w]))`, `review = pruneReview(store.load(), known, Date.now())`. `persist()`: `storeStatus = store.save(review)`. `show(id)` gán `current = id`.
- [ ] **Step 3: Màn chọn cấp** — `showLevel()` prune lại với `Date.now()`, đặt chữ `Ôn tập (${review.length} từ)`, ẩn nút khi `review.length === 0`, rồi `show('level')`. `$('review-start').onclick = startReview`.
- [ ] **Step 4: Lượt ôn** — biến `mode` (`'lesson' | 'review'`); `startQuiz()` đặt `mode = 'lesson'`. `startReview()`: prune, `batch = reviewBatch(review).map(s => wordBy.get(s))`; batch rỗng → `showLevel()` và dừng; nếu không: `mode = 'review'`, `quiz = makeQuiz(batch, words, { voice: !!voice })`, đặt lại `step/score/wrong`, `showQuestion()`.
- [ ] **Step 5: Ghi lần ôn** — trong `answer(i)`, **sau** dòng chặn bấm hai lần: nếu `mode === 'review'` thì `review = recordReview(review, q.word.simp); persist();`.
- [ ] **Step 6: Màn kết quả** — `showResult()`: nếu `mode === 'lesson'` thì `review = addLearned(review, lesson.map(w => w.simp), Date.now()); persist();` và giữ nút "Bài mới"/"Đổi cấp" như cũ. Nếu `mode === 'review'`: prune, nút `id="review-more"` "Ôn tiếp (N từ)" khi N > 0 (gọi `startReview`) và `id="home"` "Về trang chính" (gọi `showLevel`). `#result button` đã có CSS full-width.
- [ ] **Step 7: Chạy test** — `node test.mjs` → `# fail 0`; `node --check app.js`.
- [ ] **Step 8: Kiểm trên trình duyệt** — preview "hoc-tieng-trung" (port 8000), tải lại CSS nếu bị cache. Trong console:
  - Xong một bài (bấm qua 10 thẻ, 10 câu): `JSON.parse(localStorage['vitr.review']).length === 10`; về màn chọn cấp thấy "Ôn tập (10 từ)".
  - Tải lại trang: vẫn "Ôn tập (10 từ)".
  - Bấm "Ôn tập", bấm đáp án đầu tiên **hai lần**: mục của từ đó có `reviews === 1` (không phải 2).
  - Ôn xong 2 lượt: nút ẩn, `localStorage['vitr.review'] === '[]'`.
  - Danh sách rỗng mà gọi `$('review-start').click()` (bỏ `hidden` bằng tay): về màn chọn cấp, console không lỗi.
- [ ] **Step 9: Commit** — `git add index.html app.js style.css && git commit -m "feat: save finished lessons and review them by quiz"`

### Task 4: Nút ⚠️ và hộp thông báo lỗi ghi

**Files:**
- Modify: `index.html` (cạnh `#search-open`), `app.js`, `style.css`

**Interfaces:**
- Consumes: Task 3 (`review`, `storeStatus`, `current`, `persist`, `startReview`, `showLevel`, `store`).
- Produces: `function updateWarn()`, `function openStorage()`.

- [ ] **Step 1: HTML/CSS** — `<button id="storage-warn" class="search-fab warn-fab" aria-label="Lỗi lưu dữ liệu" hidden>⚠️</button>`; `<dialog id="storage">` chứa `<p id="storage-msg"></p>`, `<button id="storage-review" class="primary">`, `<button id="storage-clear">Xóa dữ liệu đã học</button>`, `<form method="dialog"><button>Đóng</button></form>`. CSS `.warn-fab { right: 68px; }`.
- [ ] **Step 2: Hiện/ẩn ⚠️** — `updateWarn()`: `$('storage-warn').hidden = storeStatus === 'ok' || current === 'loading' || current === 'quiz'`. Gọi ở cuối `show()` và cuối `persist()`.
- [ ] **Step 3: Nội dung hộp** — `openStorage()` chọn đúng một trong ba câu của spec §6 theo (`storeStatus`, `review.length`); `#storage-review` (chữ "Ôn tập (N từ)") và `#storage-clear` chỉ hiện khi `'full'` và danh sách có từ; `showModal()` nếu chưa mở.
- [ ] **Step 4: Hai nút** — `#storage-review`: `$('storage').close(); startReview();`. `#storage-clear`: `confirm(\`Xóa ${review.length} từ đã lưu? Không hoàn tác được.\`)`; đồng ý → `review = []; storeStatus = store.clear(); updateWarn();`, nếu `current === 'level'` thì `showLevel()`; còn lỗi thì `openStorage()` (hiện câu "Dữ liệu khác…"), hết lỗi thì đóng hộp.
- [ ] **Step 5: Chạy test** — `node test.mjs` → `# fail 0`; `node --check app.js`.
- [ ] **Step 6: Kiểm trên trình duyệt** — trong console, đặt `window.confirm = () => true` trước khi bấm "Xóa" (tránh hộp thoại thật chặn trình duyệt tự động):
  - `const real = Storage.prototype.setItem; Storage.prototype.setItem = () => { throw new DOMException('x', 'QuotaExceededError'); };` → xong một bài: ⚠️ hiện ngay ở màn kết quả; bấm ⚠️ thấy câu "Bộ nhớ đầy…" và "Ôn tập (10 từ)".
  - Bấm "Ôn tập" trong hộp: hộp đóng, hiện câu 1/10; ⚠️ ẩn trong lúc trắc nghiệm.
  - Về màn kết quả, mở ⚠️, bấm "Xóa dữ liệu đã học": hộp đổi sang câu "Dữ liệu khác…", chỉ còn "Đóng".
  - `Storage.prototype.setItem = real;` → xong một bài: ⚠️ ẩn.
  - Ném `new DOMException('x', 'SecurityError')`: ⚠️ hiện câu "Trình duyệt không cho lưu…", chỉ có "Đóng"; vẫn ôn được trong phiên.
  - Console không có lỗi.
- [ ] **Step 7: Commit** — `git add index.html app.js style.css && git commit -m "feat: warn when learned words cannot be saved, offer review or clear"`
