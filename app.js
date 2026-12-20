import { downloadProgress } from './lesson.js';

// Trạng thái dùng chung cho các màn sau (Task 4).
let words = [];    // toàn bộ words.json, nạp một lần ở màn loading
let voice = null;  // giọng zh chọn được, null nếu máy không có
let level = 1;     // cấp HSK đang chọn

const $ = id => document.getElementById(id);

function show(id) {
  for (const s of document.querySelectorAll('.screen')) s.hidden = s.id !== id;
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
  const pick = () => {
    const vs = speechSynthesis.getVoices();
    const lang = v => v.lang.replace('_', '-');
    return vs.find(v => lang(v) === 'zh-CN') || vs.find(v => lang(v).startsWith('zh')) || null;
  };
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
  show('level');
}

$('levels').addEventListener('click', e => {
  const b = e.target.closest('[data-level]');
  if (!b) return;
  level = Number(b.dataset.level);
  for (const x of $('levels').children) x.setAttribute('aria-pressed', x === b);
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
