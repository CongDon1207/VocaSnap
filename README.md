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

## Hướng dẫn cài đặt vào Google Chrome

1. Mở Google Chrome và truy cập địa chỉ: `chrome://extensions/`
2. Bật công tắc **Chế độ dành cho nhà phát triển (Developer mode)** ở góc trên bên phải.
3. Nhấn nút **Tải tiện ích đã giải nén (Load unpacked)** ở góc trên bên trái.
4. Chọn thư mục dự án (`VocaSnap` hoặc thư mục chứa file `manifest.json`).
5. Ghim biểu tượng **VocaSnap** lên thanh công cụ Chrome để dễ dàng mở sổ từ vựng và flashcard.

## Cấu trúc thư mục

- `manifest.json` — Cấu hình Manifest V3 của tiện ích
- `background.js` — Service worker xử lý tra từ điển, dịch thuật, cache và lưu trữ
- `background-ipa.js` — Module chuẩn hóa từ gốc và bổ sung phiên âm IPA (UK/US) từ nhiều nguồn
- `background-dict.js` — Module tra cứu từ điển, dịch giải nghĩa/ví dụ và tải audio phát âm UK/US
- `shared/speech.js` — Tiện ích phát âm UK/US, phân loại màu từ loại và xử lý hiển thị IPA dùng chung
- `content-styles.js` — Bộ CSS giao diện thẻ nổi Shadow DOM
- `content.js` — Script hiển thị khung tra cứu bằng Shadow DOM trên trang web
- `popup.html`, `popup.css`, `popup.js` — Giao diện sổ từ vựng, tra nhanh, flashcard và cài đặt
- `icons/` — Bộ icon 16x16, 48x48, 128x128
