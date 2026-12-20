import { pickWords, shortMeaning, hanvietText, makeQuiz, downloadProgress, pickVoice, indexDict, searchVi, hvText,
  addLearned, recordReview, pruneReview, reviewBatch, reviewStore } from './lesson.js';

let words = [];    // toàn bộ words.json, nạp một lần ở màn loading
let voice = null;  // giọng zh chọn được, null nếu máy không có
let level = 1;     // cấp HSK đang chọn
let current = 'loading'; // id màn đang hiện

// Ôn tập: danh sách trong bộ nhớ là gốc, ghi xuống localStorage sau mỗi lần đổi (spec §6 "Ôn tập").
// Truy cập thuộc tính localStorage có thể ném SecurityError khi trình duyệt chặn.
const store = (() => { try { return reviewStore(window.localStorage); } catch { return reviewStore(null); } })();
let review = [];         // [{ simp, savedAt, reviews }]
let storeStatus = 'ok';  // kết quả lần ghi gần nhất: 'ok' | 'full' | 'blocked'
let known = new Set();   // simp có trong words.json
let wordBy = new Map();  // simp → word
let mode = 'lesson';     // trắc nghiệm của bài học hay của lượt ôn

const prune = () => (review = pruneReview(review, known, Date.now()));
function persist() {
  storeStatus = store.save(review);
  updateWarn();
}

// ⚠️ khi lần ghi gần nhất lỗi; ẩn ở loading và trắc nghiệm (như 🔍).
function updateWarn() {
  $('storage-warn').hidden = storeStatus === 'ok' || current === 'loading' || current === 'quiz';
}

function openStorage() {
  const canFree = storeStatus === 'full' && review.length > 0;
  $('storage-msg').textContent = storeStatus === 'blocked'
    ? 'Trình duyệt không cho lưu. Danh sách ôn chỉ giữ tới khi tải lại trang.'
    : canFree
      ? 'Bộ nhớ đầy, chưa lưu được các từ vừa học. Ôn tập để giải phóng bớt, hoặc xóa dữ liệu đã học.'
      : 'Dữ liệu khác trên trang này chiếm hết bộ nhớ. App đã xóa phần của mình nhưng vẫn không lưu được.';
  $('storage-review').textContent = `Ôn tập (${review.length} từ)`;
  $('storage-review').hidden = $('storage-clear').hidden = !canFree;
  if (!$('storage').open) $('storage').showModal();
}

const $ = id => document.getElementById(id);

function show(id) {
  current = id;
  for (const s of document.querySelectorAll('.screen')) s.hidden = s.id !== id;
  $('search-open').hidden = id === 'loading' || id === 'quiz'; // không tra được đáp án khi đang làm bài
  scrollTo(0, 0);
  window.speechSynthesis?.cancel(); // đổi màn thì dừng đọc; câu nghe tự đọc sau show()
  updateWarn();
}

async function loadWords(onProgress) {
  const res = await fetch('words.json');
  if (!res.ok) throw new Error(`words.json: HTTP ${res.status}`);
  // Có Content-Encoding thì Content-Length là cỡ đã nén, không khớp số byte đọc được.
  const total = res.headers.get('Content-Encoding') ? 0 : Number(res.headers.get('Content-Length')) || 0;
  const reader = res.body.getReader();
  const chunks = [];
  let received = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    received += value.length;
    onProgress(downloadProgress(received, total));
  }
  words = JSON.parse(await new Blob(chunks).text());
  return words;
}

function initVoice() {
  if (!('speechSynthesis' in window)) return Promise.resolve(null);
  const pick = () => pickVoice(speechSynthesis.getVoices());
  return new Promise(resolve => {
    const done = () => resolve(voice = pick());
    if (speechSynthesis.getVoices().length) return done();
    speechSynthesis.addEventListener('voiceschanged', done, { once: true });
    setTimeout(done, 1000);
  });
}

function speak(text, rate) {
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'zh-CN';
  if (voice) u.voice = voice;
  u.rate = rate;
  speechSynthesis.speak(u);
}

function showLevel() {
  prune();
  $('review-start').hidden = !review.length;
  $('review-start').textContent = `Ôn tập (${review.length} từ)`;
  show('level');
}

const esc = t => String(t).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const EN = '<span class="en">EN</span> ';
const NO_VOICE = '<p class="notice">Máy này chưa có giọng đọc tiếng Trung, đã tắt phần nghe.</p>';
const audioBtns = simp => voice
  ? `<button data-say="1" data-text="${esc(simp)}" aria-label="Nghe">🔊</button><button data-say="0.6" data-text="${esc(simp)}" aria-label="Nghe chậm">🐢</button>`
  : '';

// Thông tin đầy đủ của một từ: chữ giản thể, rồi mỗi form: phồn thể (nếu khác), pinyin, Hán Việt, nghĩa.
function wordInfo(w) {
  const forms = w.forms.map(f => `<div class="form">
    ${f.trad !== w.simp ? `<div class="trad">${esc(f.trad)}</div>` : ''}
    <div class="pinyin">${esc(f.pinyin)}</div>
    <div class="hanviet">${esc(hanvietText(f))}</div>
    <div class="meaning">${f.en ? EN : ''}${esc(f.vi.join('; '))}</div>
  </div>`).join('');
  return `<div class="hanzi">${esc(w.simp)}</div>${forms}`;
}

let lesson = [];
let quiz = [];
let step = 0;
let score = 0;
let wrong = [];

function newLesson() {
  lesson = pickWords(words, level);
  step = 0;
  showCard();
}

function showCard() {
  const w = lesson[step];
  const last = step === lesson.length - 1;
  $('card').innerHTML = `<p class="count">${step + 1}/${lesson.length}</p>
    ${wordInfo(w)}
    <div class="row">${audioBtns(w.simp)}</div>
    ${voice ? '' : NO_VOICE}
    <button id="card-next" class="primary">${last ? 'Làm kiểm tra' : 'Tiếp'}</button>`;
  $('card-next').onclick = () => (last ? startQuiz() : (step++, showCard()));
  show('card');
}

function startQuiz() {
  mode = 'lesson';
  quiz = makeQuiz(lesson, words.filter(w => w.level === level), { voice: !!voice });
  step = 0;
  score = 0;
  wrong = [];
  showQuestion();
}

function startReview() {
  prune();
  const batch = reviewBatch(review).map(s => wordBy.get(s));
  if (!batch.length) return showLevel(); // danh sách đã rỗng (hết hạn, vừa xóa) khi nút còn hiện
  mode = 'review';
  quiz = makeQuiz(batch, words, { voice: !!voice }); // từ ôn có thể thuộc nhiều cấp: nhiễu lấy từ mọi cấp
  step = 0;
  score = 0;
  wrong = [];
  showQuestion();
}

function showQuestion() {
  const q = quiz[step];
  const listen = q.type === 'listen';
  $('quiz').innerHTML = `<p class="count">${step + 1}/${quiz.length}</p>
    ${listen ? `<div class="row">${audioBtns(q.word.simp)}</div>` : `<div class="hanzi">${esc(q.word.simp)}</div>`}
    <div class="options">${q.options.map((o, i) =>
      `<button data-i="${i}">${listen ? esc(o.simp) : (o.forms[0].en ? EN : '') + esc(shortMeaning(o))}</button>`).join('')}</div>
    <div id="info"></div>
    ${voice ? '' : NO_VOICE}`;
  show('quiz');
  if (listen) speak(q.word.simp, 1);
}

function answer(i) {
  const q = quiz[step];
  const btns = [...$('quiz').querySelectorAll('.options button')];
  if (btns[0].disabled) return; // chỉ tính cú bấm đầu tiên
  btns.forEach(b => (b.disabled = true));
  if (mode === 'review') { review = recordReview(review, q.word.simp); persist(); }
  btns[q.answer].classList.add('correct');
  btns[q.answer].prepend('✓ ');
  if (i === q.answer) score++;
  else { btns[i].classList.add('wrong'); btns[i].prepend('✗ '); wrong.push(q.word); }
  const last = step === quiz.length - 1;
  $('info').innerHTML = `${wordInfo(q.word)}<button id="quiz-next" class="primary">Tiếp</button>`;
  $('quiz-next').onclick = () => (last ? showResult() : (step++, showQuestion()));
  $('quiz-next').focus();
}

function showResult() {
  if (mode === 'lesson') { review = addLearned(review, lesson.map(w => w.simp), Date.now()); persist(); }
  else prune();
  const buttons = mode === 'review'
    ? `${review.length ? `<button id="review-more" class="primary">Ôn tiếp (${review.length} từ)</button>` : ''}
    <button id="home">Về trang chính</button>`
    : `<button id="again" class="primary">Bài mới</button>
    <button id="change">Đổi cấp</button>`;
  $('result').innerHTML = `<h2>Kết quả</h2>
    <p class="score">${score}/${quiz.length}</p>
    ${wrong.length ? `<h3>Từ làm sai</h3><ul class="wrong-list">${wrong.map(w =>
      `<li><span class="hanzi-sm">${esc(w.simp)}</span> ${esc(w.forms[0].pinyin)} — ${esc(shortMeaning(w))}</li>`).join('')}</ul>` : '<p>Đúng hết!</p>'}
    ${buttons}`;
  if (mode === 'review') {
    if (review.length) $('review-more').onclick = startReview;
    $('home').onclick = showLevel;
  } else {
    $('again').onclick = newLesson;
    $('change').onclick = showLevel;
  }
  show('result');
}

$('make').addEventListener('click', newLesson);
$('review-start').addEventListener('click', startReview);
$('storage-warn').addEventListener('click', openStorage);
$('storage-review').addEventListener('click', () => { $('storage').close(); startReview(); });
$('storage-clear').addEventListener('click', () => {
  if (!confirm(`Xóa ${review.length} từ đã lưu? Không hoàn tác được.`)) return;
  review = [];
  storeStatus = store.clear();
  updateWarn();
  if (current === 'level') showLevel();
  if (storeStatus === 'ok') $('storage').close();
  else openStorage(); // vẫn lỗi: đổi sang câu "Dữ liệu khác…"
});
for (const id of ['card', 'quiz']) {
  $(id).addEventListener('click', e => {
    const say = e.target.closest('[data-say]');
    if (say) return speak(say.dataset.text, Number(say.dataset.say));
    const opt = e.target.closest('[data-i]');
    if (opt && id === 'quiz') answer(Number(opt.dataset.i));
  });
}

$('levels').addEventListener('click', e => {
  const b = e.target.closest('[data-level]');
  if (!b) return;
  level = Number(b.dataset.level);
  for (const x of $('levels').children) x.setAttribute('aria-pressed', x === b);
});

// Tra từ Việt → Trung: dict.json (toàn bộ CVDICT) chỉ tải khi mở 🔍 lần đầu.
let dict = null; // Promise<{ index, hv }>
let dictReady = false;
function loadDict() {
  dict ??= fetch('dict.json')
    .then(r => { if (!r.ok) throw new Error(`dict.json: HTTP ${r.status}`); return r.json(); })
    .then(d => { dictReady = true; return { index: indexDict(d.rows), hv: d.hv }; })
    .catch(err => { dict = null; throw err; });
  return dict;
}

let hsk = null; // simp → cấp HSK, để gắn nhãn kết quả
async function runSearch() {
  const q = $('q').value;
  if (!q.trim()) { $('results').innerHTML = ''; $('search-status').textContent = ''; return; }
  let d;
  try {
    if (!dictReady) $('search-status').textContent = 'Đang tải từ điển…';
    d = await loadDict();
  } catch (err) {
    console.error(err);
    $('search-status').textContent = 'Không tải được từ điển, thử gõ lại.';
    return;
  }
  if (q !== $('q').value) return; // người dùng đã gõ tiếp
  hsk ??= new Map(words.map(w => [w.simp, w.level]));
  const found = searchVi(d.index, q, hsk);
  $('search-status').textContent = found.length ? '' : 'Không tìm thấy.';
  $('results').innerHTML = found.map(r => `<li>
    <div class="word">
      <span class="hanzi-sm">${esc(r.simp)}</span>${r.trad ? ` <span class="trad-sm">${esc(r.trad)}</span>` : ''}
      ${hsk.has(r.simp) ? `<span class="hsk">HSK${hsk.get(r.simp)}</span>` : ''}
      <div><span class="pinyin">${esc(r.pinyin)}</span> · <span class="hanviet">${esc(hvText(r, d.hv))}</span></div>
      <div class="meaning">${esc(r.vi.split('/').slice(0, 3).join('; '))}</div>
    </div>
    <div class="row">${audioBtns(r.simp)}</div>
  </li>`).join('');
}

let typing;
$('q').addEventListener('input', () => { clearTimeout(typing); typing = setTimeout(runSearch, 150); });
$('search-open').addEventListener('click', () => { $('search').showModal(); $('q').focus(); loadDict().catch(() => {}); });
$('search').addEventListener('close', () => window.speechSynthesis?.cancel());
$('results').addEventListener('click', e => {
  const say = e.target.closest('[data-say]');
  if (say) speak(say.dataset.text, Number(say.dataset.say));
});

function setProgress(p) {
  $('bar').value = p;
  $('status').textContent = `Đang tải… ${Math.floor(p)}%`;
}

const wait = ms => new Promise(r => setTimeout(r, ms));

async function boot() {
  $('retry').hidden = true;
  setProgress(0);
  try {
    await loadWords(setProgress);
    known = new Set(words.map(w => w.simp));
    wordBy = new Map(words.map(w => [w.simp, w]));
    review = pruneReview(store.load(), known, Date.now());
  } catch (err) {
    console.error(err);
    $('status').textContent = 'Không tải được dữ liệu';
    $('retry').hidden = false;
    return;
  }
  setProgress(90);
  await initVoice();
  setProgress(100);
  await wait(1000 - performance.now()); // loading hiện ít nhất 1 giây tính từ lúc mở trang
  $('loading').classList.add('fade');
  await wait(300);
  showLevel();
}

$('retry').addEventListener('click', boot);
boot();
