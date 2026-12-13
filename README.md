# VocaSnap – Từ điển Anh–Việt cho Chrome

Bôi đen từ hoặc đoạn văn tiếng Anh để xem bản dịch ngay trên trang web. VocaSnap giúp bạn nghe phát âm, lưu từ kèm câu ngữ cảnh và ôn lại bằng flashcard.

## Cài đặt trên Google Chrome

1. [Tải VocaSnap (.zip)](https://github.com/CongDon1207/VocaSnap/archive/refs/heads/main.zip) và giải nén. Giữ lại thư mục đã giải nén trong suốt thời gian sử dụng.
2. Mở `chrome://extensions/` và bật **Chế độ dành cho nhà phát triển** (Developer mode).
3. Nhấn **Tải tiện ích đã giải nén** (Load unpacked), rồi chọn thư mục chứa tệp [`manifest.json`](manifest.json).
4. Mở menu **Tiện ích** (Extensions), ghim **VocaSnap** và tải lại các trang đang mở.

Bạn có thể dùng ngay, không cần khóa API.

## Cách sử dụng

| Bạn muốn | Cách làm |
| --- | --- |
| Tra từ hoặc dịch đoạn văn | Bôi đen nội dung trên trang web. Nhấn **UK** để nghe giọng Anh hoặc **US** để nghe giọng Mỹ. |
| Tra văn bản đã sao chép | Nhấn biểu tượng **VocaSnap** → **Tra nhanh**, dán văn bản rồi nhấn `Ctrl+Enter`. |
| Lưu từ hoặc câu | Nhấn **☆ Lưu từ**, **☆ Lưu câu** hoặc dùng `Alt+S`. Xem lại trong tab **Từ vựng**. |
| Lưu nhiều nghĩa của một từ | Chọn nghĩa khác rồi nhấn **Lưu nghĩa mới** để giữ cả hai thẻ. Chọn **Thay nghĩa cũ** để cập nhật thẻ hiện tại. |
| Ôn bằng flashcard | Mở **Ôn tập**. Nhấn `Phím cách` để lật thẻ, `←` nếu chưa thuộc hoặc `→` nếu đã thuộc. |
| Sao lưu và khôi phục | Trước khi gỡ tiện ích, vào **Cài đặt** → **Sao lưu JSON**. **Khôi phục JSON** chỉ thêm những mục còn thiếu. |

## Dữ liệu và quyền riêng tư

VocaSnap lưu sổ từ trên máy và gửi nội dung cần tra đến các dịch vụ trực tuyến. Nếu chỉ muốn gửi từ đã chọn, vào **Cài đặt** và tắt **Tự động dịch câu ngữ cảnh**.

Một phần nội dung từ điển được biên soạn lại từ [Wiktionary](https://en.wiktionary.org/) qua [FreeDictionaryAPI.com](https://freedictionaryapi.com/) theo giấy phép [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/).
