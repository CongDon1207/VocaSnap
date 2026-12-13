# VocaSnap — Tiện ích Chrome Tra Từ Điển, Dịch Câu & Lưu Từ Vựng

Tiện ích Google Chrome (Manifest V3) giúp bạn tra từ điển Anh - Việt, dịch câu hoặc đoạn văn dài và lưu lại từ vựng ngay khi đang đọc báo, tài liệu trên trình duyệt — **không cần API key**.

## Tính năng chính

- **Bôi đen 1 từ tiếng Anh**:
  - Tự động hiển thị nghĩa tiếng Việt chính xác theo từng loại từ (Danh từ, Động từ, Tính từ, Trạng từ...), hỗ trợ quy đổi về từ gốc (VD: `exposures` → `exposure`) và mở rộng thêm nghĩa.
  - Tự động trích và dịch **câu ngữ cảnh** chứa từ đang tra để đối chiếu nghĩa theo tình huống thực tế (có thể bật/tắt trong Cài đặt).
  - Hiển thị phiên âm IPA đầy đủ từ nhiều nguồn (kể cả từ chia thì/số nhiều hoặc từ hiếm), kèm 2 nút phát âm **UK** và **US**.
  - Hiển thị giải nghĩa bằng tiếng Việt theo từng loại từ, hộp ví dụ song ngữ (câu tiếng Anh + bản dịch tiếng Việt) và các từ đồng nghĩa có thể bấm để tra tiếp.
- **Bôi đen câu dài hoặc cả đoạn văn**:
  - Tự động chia nhỏ đoạn văn dài để dịch mượt mà sang tiếng Việt, giữ nguyên ngắt dòng.
  - Có nút **Sao chép**, nút **Đọc tiếng Anh**, và mục xem lại văn bản gốc.
- **Lưu & quản lý sổ từ vựng**:
  - Bấm **Lưu từ / Lưu câu** ngay trên khung nổi; có thể **sửa trực tiếp nghĩa tiếng Việt** (nút `✎ Sửa`) và tự động lưu kèm **câu ngữ cảnh**.
  - Tìm kiếm (bao gồm cả câu ngữ cảnh), lọc (`Tất cả`, `Chưa thuộc`, `Đã thuộc`), thêm ghi chú cá nhân, xuất file **CSV (Excel)** hoặc **TXT**.
- **Thư mục từ vựng**:
  - Tạo, đổi tên, xóa thư mục ngay ở tab **Từ vựng** (bấm `＋ Thư mục`). Xóa thư mục thì các từ bên trong được chuyển về `Chưa phân loại`, không bị mất.
  - Chọn thư mục ngay khi lưu (mục **📁 Lưu vào** trên khung tra từ, có cả tùy chọn tạo thư mục mới), hoặc chuyển từ đã lưu sang thư mục khác bằng menu 📁 trên mỗi thẻ.
  - Đặt **thư mục lưu mặc định** trong tab Cài đặt, ôn flashcard theo từng thư mục, xuất CSV/TXT theo thư mục đang xem.
- **Ôn tập bằng Flashcard**:
  - Lật thẻ để ôn từ vựng đã lưu (hiển thị kèm câu ngữ cảnh đã lưu ở mặt sau), trộn thẻ ngẫu nhiên và đánh dấu mức độ ghi nhớ.
- **Menu chuột phải & Cài đặt linh hoạt**:
  - Hỗ trợ bôi đen -> chuột phải -> **Tra từ / Dịch tiếng Việt** trên mọi đoạn văn bản.
  - Tuỳ chọn tự động hiện khung dịch hoặc hiện nút nhỏ để bấm, và tắt riêng theo từng trang web.

## VocaSnap 1.2.0

- Word cards follow the system color scheme. Choose full view (default) or compact view in Settings. Expand a compact card to see the context, definitions, examples and synonyms.
- Drag the top bar to move the card. Pin it to keep it open while selecting other words on the page.
- Click an English word in the context, a definition or an example to look it up. Use the arrows to return to the previous tab and scroll position. The card keeps up to 15 lookups until closed.
- Copy the word, meaning, context or an example, or listen to the English context. Saving a note on a new entry also saves the entry.
- While the card is open and you are outside an input, use Alt+S to save, Alt+P for US pronunciation, Alt+C to copy the translation, Alt+Left/Right to navigate and Escape to close.

## VocaSnap 1.1.2

- Word lookups combine definitions, examples and synonyms by part of speech. Verified base forms are shown separately from the selected word and its pronunciation.
- Dictionary data includes adapted [Wiktionary](https://en.wiktionary.org/) entries via [FreeDictionaryAPI.com](https://freedictionaryapi.com/) under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Lookup cards link to the original word.

## VocaSnap 1.1.1

- The worker saves the entry first, then fills missing details without delaying other vocabulary actions. Deleting or replacing the entry cancels these updates.
- Word translations are cached locally for up to 7 days and dictionary results for up to 30 days. Sentence and context lookups stay in session storage. Confirmed misses expire after 10 minutes.
- Requests share a four-request limit. Rate limits pause the affected service. UK and US playback use accent-specific recordings or speech synthesis.

## VocaSnap 1.1.0

- Click a Vietnamese term in the dictionary or Quick Lookup to save it as the main meaning. Choosing another term updates the saved entry.
- Search words, meanings, notes and context without Vietnamese accents.
- In Flashcards, press Space to flip, Left Arrow to mark a card as still learning, or Right Arrow to mark it as mastered.
- Click **Undo** within five seconds of removing a word or clearing the list. Keep the popup or lookup card open until you undo.
- Under Settings, **Backup JSON** exports the entire vocabulary, including source URLs, context, notes, progress and folders. Keep this file private. **Restore JSON** adds missing entries, matches folders by name and keeps existing entries and settings.

## Hướng dẫn cài đặt vào Google Chrome

1. Mở Google Chrome và truy cập địa chỉ: `chrome://extensions/`
2. Bật công tắc **Chế độ dành cho nhà phát triển (Developer mode)** ở góc trên bên phải.
3. Nhấn nút **Tải tiện ích đã giải nén (Load unpacked)** ở góc trên bên trái.
4. Chọn thư mục dự án (`VocaSnap` hoặc thư mục chứa file `manifest.json`).
5. Ghim biểu tượng **VocaSnap** lên thanh công cụ Chrome để dễ dàng mở sổ từ vựng và flashcard.

## Cấu trúc thư mục

- `manifest.json` — Cấu hình Manifest V3 của tiện ích
- `background.js` — Service worker xử lý tra từ điển, dịch thuật, cache và lưu trữ
- `background-network.js` — Shared request limits, timeouts and service cooldowns
- `background-ipa.js` — Module chuẩn hóa từ gốc và bổ sung phiên âm IPA (UK/US) từ nhiều nguồn
- `background-dict.js` — Module tra cứu từ điển, dịch giải nghĩa/ví dụ và tải audio phát âm UK/US
- `shared/speech.js` — Tiện ích phát âm UK/US, phân loại màu từ loại và xử lý hiển thị IPA dùng chung
- `content-styles.js` — Bộ CSS giao diện thẻ nổi Shadow DOM
- `content-panel.js` — Floating card controls, positioning, shortcuts and navigation history
- `content-details.js` — Dictionary tabs and on-demand translations
- `content.js` — Script hiển thị khung tra cứu bằng Shadow DOM trên trang web
- `popup.html`, `popup.css`, `popup.js` — Giao diện sổ từ vựng, tra nhanh, flashcard và cài đặt
- `icons/` — Bộ icon 16x16, 48x48, 128x128
