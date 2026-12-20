# Học tiếng Trung ngẫu nhiên theo HSK — Thiết kế (phase 1)

Ngày: 2026-12-20 · Trạng thái: chờ duyệt

## 1. Mục tiêu

Web app tĩnh cho người Việt học từ vựng tiếng Trung. Người học chọn một trong 5 cấp HSK1, HSK2, HSK3, HSK4, HSK5, app tạo ngẫu nhiên một bài gồm thẻ từ và trắc nghiệm. Mỗi từ có chữ Hán, pinyin, âm Hán Việt, nghĩa tiếng Việt và phát âm.

Thành công khi: trên điện thoại và máy tính, người học chọn cấp, tạo bài, học 10 thẻ, nghe phát âm (khi máy có giọng tiếng Trung), làm 10 câu trắc nghiệm, xem điểm, tạo bài mới. Không cần server, không cần đăng nhập.

## 2. Phạm vi

Trong phase 1:
- 5 cấp HSK1, HSK2, HSK3, HSK4, HSK5 theo **chuẩn HSK mới (2021)**. Dữ liệu dùng nhãn `new-1` … `new-5`, tổng khoảng 4.316 từ: HSK1 500, HSK2 772, HSK3 973, HSK4 1.000, HSK5 1.071 từ.
- Trước khi tạo bài, người học chọn **một** cấp. App chỉ bốc từ **mới của cấp đó** (danh sách exclusive), không gồm cấp dưới.
- Bài học: 10 thẻ, sau đó 10 câu trắc nghiệm về chính 10 từ đó.
- Phát âm bằng giọng có sẵn của trình duyệt.
- Tra từ Việt → Trung trên toàn bộ CVDICT (thêm sau, xem §6 "Tra từ").
- Ôn tập từ đã học (thêm sau, xem §6 "Ôn tập"): lưu trong `localStorage` của trình duyệt, không gửi đi đâu. Mỗi từ bị xóa khi đã ôn 2 lần hoặc đã lưu 24 giờ, cái nào đến trước.

Ngoài phạm vi (để sau):
- Lưu tiến độ lâu dài, đồng bộ giữa các máy, thống kê học tập.
- HSK6 đến HSK9 của chuẩn mới; danh sách từ theo chuẩn HSK cũ.
- Chụp ảnh và dịch (add-on: thêm một hàm `/api/analyze` gọi Claude, không đụng phần học).
- Chạy offline (service worker), flashcard lặp lại ngắt quãng (SRS), giọng đọc cloud.

## 3. Nguồn dữ liệu

| Nguồn | Dùng cho | Giấy phép | Tải về |
|---|---|---|---|
| [complete-hsk-vocabulary](https://github.com/drkameleon/complete-hsk-vocabulary) `complete.json` | Danh sách từ, cấp, phồn thể, pinyin, nghĩa tiếng Anh dự phòng | MIT | `data/raw/complete.json` |
| [CVDICT](https://github.com/ph0ngp/CVDICT) `CVDICT.u8` | Nghĩa tiếng Việt | CC BY-SA 4.0 | `data/raw/CVDICT.u8` |
| [Từ điển Thiều Chửu](https://github.com/catusf/tudien) `dict/TudienThienChuu.tab` | Âm Hán Việt (nguồn chính) | CC0 | `data/raw/TudienThienChuu.tab` |
| [Unicode Unihan](https://www.unicode.org/Public/UCD/latest/ucd/Unihan.zip) | Âm Hán Việt dự phòng (`kVietnamese`) | Unicode License v3 | giải nén vào `data/raw/unihan/` |

`data/raw/` nằm trong `.gitignore` và không deploy.

## 4. Script dựng dữ liệu: `scripts/build-data.mjs`

Chạy: `node scripts/build-data.mjs`. Chỉ dùng thư viện chuẩn của Node (≥ 18). Đọc `data/raw/`, ghi `words.json`.

1. **Lọc từ HSK.** Từ `complete.json`, giữ mục có `level` chứa một trong `new-1` … `new-5`. Gán `level` = số N nhỏ nhất trong các nhãn `new-N` của mục đó.
2. **Mỗi cách đọc (`forms[]`)** lấy: `traditional`, `transcriptions.pinyin` (có dấu), `transcriptions.numeric` (để ghép), `meanings` (tiếng Anh).
   - Sắp xếp ổn định các form: form có pinyin bắt đầu bằng chữ thường lên trước; form có `meanings[0]` tiếng Anh khớp `/variant of|^surname /i` xuống cuối. Nhờ vậy `forms[0]` là nghĩa thường dùng, không phải họ, tên riêng hay biến thể.
3. **Ghép nghĩa tiếng Việt từ CVDICT.**
   - Giả định CVDICT giữ định dạng dòng của CC-CEDICT: `Phồn Giản [pin1 yin1] /nghĩa 1/nghĩa 2/`; dòng bắt đầu bằng `#` là chú thích. **Kiểm tra lại khi tải file; nếu khác thì sửa bộ đọc, không đổi thiết kế.**
   - Chuẩn hóa pinyin số để so khớp: bỏ khoảng trắng, `u:` và `ü` → `v`. **Giữ phân biệt chữ hoa/thường**, để mục tên riêng (`Ai4`) không lẫn với từ thường (`ai4`).
   - Thứ tự khớp: (a) giản thể + phồn thể + pinyin; (b) giản thể + pinyin; (c) chỉ giản thể, lấy mục đầu tiên có pinyin viết thường.
   - Không khớp: dùng nghĩa tiếng Anh, đặt `en: true`.
   - Làm sạch mọi chuỗi `vi`: `phồn|giản[pin1]` và `X[pin1]` → chữ giản thể / `X`; bỏ ngoặc pinyin còn lại cùng dấu cách đứng trước (`họ [An1]` → `họ`); bỏ ghi chú trong ngoặc có chữ "biến thể"; `LT:`/`Lượng từ:` ở đầu chuỗi → `lượng từ: ` và chuyển các chuỗi này xuống cuối `vi` của form; bỏ chuỗi rỗng, bỏ trùng. Bỏ chuỗi bắt đầu bằng "biến thể" nếu form còn nghĩa khác; bỏ form chỉ toàn chuỗi "biến thể" nếu từ còn form khác; từ chỉ có một form toàn "biến thể của X" (vd. 一点儿) thì mượn nghĩa của X trong CVDICT. Sau khi làm sạch, không chuỗi nào còn `[` hoặc `|` hay bắt đầu bằng "biến thể".
4. **Âm Hán Việt.** Lý do có hai nguồn: Unihan 18.0 chỉ có `kVietnamese` cho 8.306 chữ, thiếu 444/1.713 chữ của HSK1–HSK5 (kể cả 愛, 爸, 北), và lẫn âm Nôm.
   - **Thiều Chửu** (`data/raw/TudienThienChuu.tab`): mỗi dòng `chữ<TAB>âm1|âm2<br>giải nghĩa…`. Lấy phần trước `<br>` đầu tiên, tách theo `|`. Chỉ giữ dòng có khóa đúng một chữ. Khóa có thể là giản thể hoặc phồn thể.
   - **Unihan** (dự phòng): đọc mọi file `data/raw/unihan/Unihan*.txt`, chỉ xét dòng bắt đầu bằng `U+`, lấy `U+XXXX<TAB>kVietnamese<TAB>âm1 âm2…`.
   - Với chữ thứ i của form: Thiều Chửu theo chữ phồn thể thứ i → Thiều Chửu theo chữ giản thể thứ i → Unihan theo chữ phồn thể thứ i → `[]`. Lấy nguồn đầu tiên có âm, không gộp. Phồn thể đi trước vì nhiều chữ giản thể trùng với một chữ phồn thể khác nghĩa (儿 → nhân thay vì 兒 → nhi).
   - Đo trên dữ liệu thật: còn 28/8.594 vị trí chữ (0,33%, 11 chữ) không có âm.
5. **In thống kê:** số từ mỗi cấp, số form dùng nghĩa tiếng Anh, số chữ không có âm Hán Việt.

### Định dạng `words.json`

```json
[
  {
    "simp": "学习",
    "level": 1,
    "forms": [
      {
        "trad": "學習",
        "pinyin": "xué xí",
        "hanviet": [["học"], ["tập"]],
        "vi": ["học tập"],
        "en": false
      }
    ]
  }
]
```

- `hanviet`: mỗi phần tử ứng với một chữ phồn thể, chứa mọi âm Hán Việt của chữ đó theo thứ tự nguồn ở §4.
- `vi`: nghĩa tiếng Việt; nếu `en: true` thì đây là nghĩa tiếng Anh.

## 5. Cấu trúc app

```
hoc-tieng-trung/
  index.html      giao diện, chân trang ghi nguồn và giấy phép
  NOTICE          nguồn dữ liệu, giấy phép, toàn văn MIT và Unicode License v3
  assets/bg.svg   ảnh nền màn hình loading
  assets/icon.svg icon app (cũng dùng làm favicon)
  style.css       mobile-first, một cột, chữ Hán cỡ lớn
  app.js          điều khiển giao diện và màn hình
  lesson.js       logic thuần (ES module), dùng chung cho trình duyệt và test
  words.json      sinh bởi build-data.mjs
  dict.json       toàn bộ CVDICT cho tra từ, sinh bởi build-data.mjs, chỉ tải khi mở 🔍
  scripts/build-data.mjs
  test.mjs
  .gitignore      data/raw/
```

Không framework, không bundler, không dependency. Chạy thử: `python3 -m http.server` trong thư mục app (vì `fetch` không chạy qua `file://`). Deploy: GitHub Pages hoặc Vercel dạng site tĩnh.

### `lesson.js`

- `pickWords(words, level, n = 10)`: n từ ngẫu nhiên, không trùng, cùng `level`.
- `shortMeaning(word)`: hai nghĩa đầu của `forms[0].vi`, nối bằng `; `.
- `hanvietText(form)`: mỗi chữ nối các âm bằng `/`, các chữ cách nhau bằng dấu cách, chữ không có âm → `?`. Ví dụ `học tập`.
- `makeQuiz(lessonWords, pool, { voice })`: một câu hỏi cho mỗi từ, thứ tự xáo trộn. Mỗi câu:
  - `type`: `"meaning"` (nhìn chữ → chọn nghĩa) hoặc `"listen"` (nghe → chọn chữ), chọn ngẫu nhiên 50/50 khi `voice` là true; nếu không, luôn là `"meaning"`.
  - `options`: 4 từ có `simp` đôi một khác nhau, gồm từ đúng và 3 từ sai lấy ngẫu nhiên từ `pool` (cùng cấp). Với `"meaning"`, 3 từ sai phải có `shortMeaning` khác từ đúng và khác nhau.
  - `answer`: vị trí đáp án đúng trong `options`.
- `downloadProgress(received, total)`: phần trăm 0–90 cho thanh loading theo quy tắc ở mục "Màn hình loading" (`total = 0` nghĩa là không biết tổng).
- Ôn tập (§6 "Ôn tập"), mọi hàm trả mảng mới, không sửa mảng đầu vào. Một mục là `{ simp, savedAt, reviews }` (`savedAt`: mili giây kể từ epoch; `reviews`: 0 hoặc 1).
  - `REVIEW_TTL = 86400000` (24 giờ), `REVIEW_MAX = 2`.
  - `addLearned(list, simps, now)`: mỗi `simp` bỏ mục cũ (nếu có) rồi thêm `{ simp, savedAt: now, reviews: 0 }` ở cuối.
  - `recordReview(list, simp)`: tăng `reviews` của từ đó thêm 1; mục đạt `REVIEW_MAX` bị bỏ.
  - `pruneReview(list, known, now)`: chỉ giữ mục đúng dạng (`simp` là chuỗi có trong Set `known`, `savedAt` là số hữu hạn, `reviews` là số nguyên 0 ≤ `reviews` < `REVIEW_MAX`) và `now - savedAt < REVIEW_TTL`.
  - `reviewBatch(list, n = 10)`: `simp` của n mục có `savedAt` nhỏ nhất (sắp hết hạn trước).
  - `reviewStore(storage, key = 'vitr.review')`: bọc một đối tượng kiểu `localStorage` (hoặc `null`). Trả `{ load(), save(list), clear() }`:
    - `load()`: đọc và `JSON.parse`; không phải mảng, JSON hỏng hoặc `getItem` ném lỗi → `[]`. Chưa lọc: app gọi `pruneReview` sau đó.
    - `save(list)` và `clear()` trả trạng thái: `'ok'`, `'full'` (lỗi `QuotaExceededError` hoặc `NS_ERROR_DOM_QUOTA_REACHED`) hoặc `'blocked'` (`storage` là `null` hoặc lỗi khác). `clear()` xóa khóa rồi ghi `[]` để biết bộ nhớ còn đầy không.

## 6. Luồng màn hình (`app.js`)

0. **Loading** (mở app là vào màn này): xem mục "Màn hình loading" bên dưới. Đạt 100% thì tự chuyển sang màn chọn cấp.
1. **Chọn cấp**: 5 nút HSK1, HSK2, HSK3, HSK4, HSK5 (chọn một), nút "Tạo bài". Dữ liệu đã nằm sẵn trong bộ nhớ từ màn loading. Nếu danh sách ôn có từ: thêm nút "Ôn tập (N từ)" dưới "Tạo bài".
2. **Thẻ từ** (1/10 … 10/10): chữ giản thể (kèm phồn thể nếu khác), rồi với mỗi form: pinyin, âm Hán Việt, nghĩa (nhãn `EN` nếu `en: true`). Có nút 🔊 (tốc độ 1.0), 🐢 (0.6) và "Tiếp". Sau thẻ 10 là nút "Làm kiểm tra".
3. **Trắc nghiệm** (1/10 … 10/10):
   - Câu `"meaning"`: hiện chữ Hán, 4 lựa chọn là nghĩa.
   - Câu `"listen"`: tự đọc khi mở câu, có nút 🔊 nghe lại; 4 lựa chọn là chữ Hán.
   - Bấm chọn: tô xanh đáp án đúng, tô đỏ nếu chọn sai, hiện đầy đủ thông tin từ, nút "Tiếp".
4. **Kết quả**: điểm x/10, danh sách từ làm sai, nút "Bài mới" (cùng cấp) và "Đổi cấp". Vào màn này sau một bài học thì lưu cả 10 từ của bài vào danh sách ôn (bỏ bài giữa chừng thì không lưu).

Ngoài danh sách ôn, app không lưu gì; tải lại trang là về màn chọn cấp.

### Tra từ

- Nút 🔍 cố định góc trên bên phải, hiện ở mọi màn trừ loading và trắc nghiệm. Bấm mở `<dialog>` phủ màn hiện tại; ✕ hoặc Esc đóng, quay lại đúng chỗ đang học.
- `dict.json` = `{ hv: {chữ: "âm/âm"}, rows: [[giản, phồn hoặc "", pinyin có dấu, "nghĩa/nghĩa"]] }`: mọi mục CVDICT (122.596), nghĩa làm sạch như §4 (`cleanVi`, bỏ chuỗi "biến thể" khi còn nghĩa khác), khoảng 11 MB, nén khoảng 3,8 MB. Tải lần đầu mở 🔍, hiện "Đang tải từ điển…"; lỗi thì báo và cho gõ lại để thử lại.
- `searchVi(index, query, hsk, limit = 30)` trong `lesson.js`: so khớp bỏ dấu (NFD, bỏ dấu, đ → d) trên từng nghĩa. Hạng: trùng cả nghĩa > đầu nghĩa > một từ trong nghĩa > đầu từ (đang gõ dở). Gõ có dấu thì khớp đúng dấu xếp trên khớp bỏ dấu. Ngang hạng: tên riêng/họ/biến thể sau, nghĩa đứng trước trên, cấp HSK thấp trên, từ ngắn trên.
- Mỗi kết quả: chữ giản thể (kèm phồn thể nếu khác), nhãn HSK nếu có, pinyin, âm Hán Việt (`hvText`, chữ không có âm hiện "?"), 3 nghĩa đầu, nút 🔊 và 🐢.

### Ôn tập

- **Danh sách ôn** nằm trong bộ nhớ của app (biến trong `app.js`) và được ghi vào `localStorage` khóa `vitr.review` mỗi khi đổi. Lúc khởi động: `load()` rồi `pruneReview` với Set `simp` của `words.json` (từ không còn trong dữ liệu bị bỏ). Mỗi lần hiện màn chọn cấp hoặc bắt đầu ôn: `pruneReview` lại với `Date.now()`.
- **Lưu**: xong bài học (vào màn kết quả) → `addLearned` với 10 từ của bài. Học lại một từ đang có trong danh sách thì đặt lại hạn 24 giờ và số lần ôn về 0.
- **Một lượt ôn**: bấm "Ôn tập (N từ)" → trắc nghiệm `makeQuiz` trên `reviewBatch(list, 10)`; đáp án nhiễu lấy từ toàn bộ `words.json` (từ ôn có thể thuộc nhiều cấp). Trả lời một câu, đúng hay sai, là `recordReview` cho từ đó và ghi ngay, nên bỏ giữa chừng vẫn tính các câu đã trả lời. Không có khoảng nghỉ tối thiểu giữa hai lần ôn.
- **Kết quả lượt ôn**: dùng màn kết quả, điểm x/N, nút "Ôn tiếp (N từ)" nếu còn từ và "Về trang chính" (màn chọn cấp). Không có "Bài mới"/"Đổi cấp".
- **Lỗi ghi** (`save`/`clear` trả khác `'ok'`): nút ⚠️ cố định góc trên bên phải, bên trái nút 🔍, hiện ở mọi màn trừ loading và trắc nghiệm. Lần ghi sau trả `'ok'` thì ⚠️ ẩn. Bấm ⚠️ mở `<dialog>`:
  - `'full'`, danh sách có từ: "Bộ nhớ đầy, chưa lưu được các từ vừa học. Ôn tập để giải phóng bớt, hoặc xóa dữ liệu đã học." Nút "Ôn tập (N từ)" (đóng hộp, vào lượt ôn), "Xóa dữ liệu đã học" (hỏi `confirm("Xóa N từ đã lưu? Không hoàn tác được.")`, đồng ý thì danh sách = `[]` và `clear()`), "Đóng".
  - `'full'`, danh sách rỗng (thường là sau khi xóa): "Dữ liệu khác trên trang này chiếm hết bộ nhớ. App đã xóa phần của mình nhưng vẫn không lưu được." Chỉ có "Đóng".
  - `'blocked'`: "Trình duyệt không cho lưu. Danh sách ôn chỉ giữ tới khi tải lại trang." Chỉ có "Đóng".
- Khi ghi lỗi, danh sách trong bộ nhớ vẫn dùng được: học, ôn và tra từ chạy bình thường cho tới khi tải lại trang.

### Màn hình loading

- **Bố cục**: toàn màn hình, nền là `assets/bg.svg` phủ kín (`background-size: cover`). Giữa màn hình: `assets/icon.svg` (cỡ khoảng 120px), tên app "Học tiếng Trung", thanh `<progress max="100">` và dòng chữ `Đang tải… N%`.
- **Ảnh nền** `assets/bg.svg` (minh họa phẳng tự vẽ, không dùng ảnh chụp): bên trái là đường chân trời Sài Gòn (tòa Bitexco, Landmark 81, tháp đồng hồ chợ Bến Thành); bên phải là mái hai tầng của Ngọ Môn (Tử Cấm Thành), tường đỏ, mái vàng, đầu mái cong; trời hoàng hôn chuyển đỏ–cam–vàng; dải sông phía dưới. Cắt vừa mọi khung hình (`preserveAspectRatio="xMidYMid slice"`). File dưới 30 KB.
- **Icon** `assets/icon.svg` (vuông, `viewBox="0 0 512 512"`): nền tròn đỏ, mái Ngọ Môn màu vàng phía trên, bóng tòa Bitexco ở giữa. Vẫn nhận ra được ở cỡ 32px. Đồng thời là favicon.
- **Tiến độ**: tải `words.json` chiếm 0–90%, chuẩn bị giọng đọc (`initVoice`) chiếm 90–100%.
  - Đọc `words.json` theo luồng. Nếu phản hồi có `Content-Length` và không có `Content-Encoding`, tiến độ = số byte đã nhận / `Content-Length`.
  - Nếu không biết tổng (ví dụ host nén gzip), tiến độ = `received / (received + 300000)`: luôn tăng nhưng không chạm 90% trước khi tải xong.
- **Hết loading**: màn loading hiện **ít nhất 1 giây** để không chớp tắt khi dữ liệu đã có trong cache. Đạt 100% → mờ dần 300 ms → tự sang màn chọn cấp.

### Phát âm

`speechSynthesis` với `lang = "zh-CN"`. Chọn giọng (`pickVoice` trong `lesson.js`): `zh-CN` trước `zh-TW` trước `zh-HK`; trong cùng vùng ưu tiên bản Enhanced/Premium, giọng mạng (Google, Microsoft Natural), rồi Tingting, Yu-shu, Li-Mu, Lili; nhóm giọng Eloquence của Apple (Eddy, Flo, Grandma, Grandpa, Reed, Rocko, Sandy, Shelley) nghe rè nên xếp cuối. Danh sách giọng có thể chưa có ngay: chờ sự kiện `voiceschanged` tối đa 1 giây. Mọi lần đọc đều do người dùng bấm (yêu cầu của iOS); câu `"listen"` tự đọc khi mở, và câu nào cũng được mở bằng một cú bấm ("Làm kiểm tra" hoặc "Tiếp").

## 7. Xử lý lỗi

| Tình huống | Cách xử lý |
|---|---|
| Không tải được `words.json` | Ngay trên màn loading: dừng thanh tiến độ, hiện "Không tải được dữ liệu" kèm nút Thử lại (tải lại từ 0%) |
| Máy không có giọng tiếng Trung | Ẩn nút 🔊/🐢, `makeQuiz` nhận `voice: false`, hiện một dòng thông báo |
| Chữ không có âm Hán Việt | Hiện `?` ở chữ đó |
| Không có nghĩa tiếng Việt | Hiện nghĩa tiếng Anh, có nhãn `EN` |
| `vitr.review` hỏng hoặc sai dạng | `load()` ra `[]` hoặc `pruneReview` bỏ mục sai; không báo lỗi |
| `localStorage` đầy hoặc bị chặn | Nút ⚠️ và hộp thông báo theo §6 "Ôn tập"; app vẫn chạy |

## 8. Kiểm thử

`node test.mjs` (dùng `node:assert`, không framework):
- `words.json`: có đủ 5 cấp HSK1…HSK5, mỗi cấp > 0 từ; `爱` có âm `ái`; `学习` có nghĩa tiếng Việt (`en: false`).
- `pickWords`: chạy 100 lần, luôn ra 10 từ khác nhau, đúng cấp.
- `makeQuiz`: mỗi câu có 4 lựa chọn khác nhau, đáp án đúng nằm ở `answer`; với `voice: false` không có câu `"listen"`.
- Ôn tập: `pruneReview` giữ mục lưu được 24 giờ trừ 1 ms, bỏ mục đúng 24 giờ; `recordReview` hai lần thì từ bị bỏ; `addLearned` một từ đã có thì đặt lại `savedAt` và `reviews = 0`, không nhân đôi; `pruneReview` bỏ mục sai dạng và từ không có trong `known`; `reviewBatch` trả từ cũ nhất trước.
- `reviewStore` với storage giả: JSON hỏng → `load()` ra `[]`; `setItem` ném lỗi tên `QuotaExceededError` → `save` ra `'full'`; ném `SecurityError` → `'blocked'`; `storage = null` → `'blocked'`; `clear()` xong thì `load()` ra `[]`.

Kiểm tra bằng tay: mở trên Chrome máy tính và Safari iPhone, làm hết một bài mỗi cấp. Ôn tập: học xong một bài thấy "Ôn tập (10 từ)"; ôn 2 lượt thì nút biến mất; tải lại trang giữa hai lượt vẫn còn danh sách; giả lập `setItem` ném `QuotaExceededError` thì thấy ⚠️ và hộp thông báo.

## 9. Giấy phép và ghi nguồn

`words.json` có dữ liệu từ CVDICT nên theo **CC BY-SA 4.0**. Chân trang ghi: CVDICT (CC BY-SA 4.0), CC-CEDICT (CC BY-SA 4.0), complete-hsk-vocabulary (MIT), Từ điển Thiều Chửu (CC0), Unicode Unihan (Unicode License v3). words.json, dict.json: CC BY-SA 4.0, ghép và chỉnh sửa từ các nguồn trên. Mỗi tên nguồn và tên giấy phép là liên kết tới nguồn và giấy phép đó. Mã nguồn app không bị ràng buộc bởi CC BY-SA.

File `NOTICE` ở gốc repo ghi từng nguồn và giấy phép, nói rõ `words.json` và `dict.json` là tác phẩm phái sinh phát hành theo CC BY-SA 4.0, và chứa nguyên văn giấy phép MIT (complete-hsk-vocabulary) và Unicode License v3 (Unihan).

## 10. Rủi ro đã biết

- Bản số hóa Thiều Chửu thiếu một số mục từ (一, 你, 部, 步…). Các chữ này lấy âm từ Unihan, có thể ra âm Nôm (ví dụ 你 → nể, 吧 → và). Unihan còn có khoảng 166 giá trị đã được báo sai (Unicode L2/23-251). Phase 1 hiện mọi âm, không tự chọn.
- Nghĩa CVDICT được dịch máy (GPT-4o) từ CC-CEDICT rồi sửa tay một phần, có thể còn lỗi.
- Chất lượng giọng đọc trình duyệt khác nhau tùy máy.
- `localStorage` dùng chung cho mọi trang trên cùng origin (`anhbao03.github.io`): trang khác có thể chiếm hết bộ nhớ, và đọc được khóa `vitr.review`. Danh sách ôn chỉ chứa chữ Hán và thời điểm học.
- Đổi đồng hồ máy làm hạn 24 giờ dài hoặc ngắn theo.
