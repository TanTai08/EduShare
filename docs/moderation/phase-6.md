# Kiểm duyệt AI – đợt thử nghiệm 6

## Đối chiếu năm tình huống

Kết quả một lượt chạy hoàn chỉnh ngày 16/12/2026 với gemini-3.5-flash-lite. Bốn PDF mẫu được gửi đến Gemini. Bản sao được phát hiện cục bộ bằng SHA-256. Các tình huống có nhãn kỳ vọng được đặt trước trong test/moderation-demo.ts của API.

| Tình huống | Kỳ vọng | Điểm | Điểm thử nghiệm | Kết quả |
| --- | --- | ---: | ---: | --- |
| Đạo hàm của hàm bậc hai | Đủ điều kiện | 0 | 0 | Đề xuất duyệt |
| Bản sao đổi tên | Tạm giữ | 100 | 100 | Tạm giữ |
| Tìm kiếm nhị phân | Kiểm tra trang lặp | 26 | 26 | Lặp trang 2, 3, 4 |
| Mô hình dữ liệu quan hệ | Kiểm tra trang trắng | 22 | 22 | Trang 2 và 3 ít chữ |
| Lập trình hướng đối tượng Java | Kiểm tra sai môn | 13 | 18 | Nội dung sinh học thực vật |

Điểm thử nghiệm được tính lại trên cùng phản hồi, tăng trọng số sai môn từ 10% lên 15% và giảm nội dung từ 30% xuống 25%. Giữ nguyên các cảnh báo bắt buộc và ngưỡng 19. Cả hai phương án đều cho một bài đủ điều kiện và bốn bài chuyển admin. Giữ trọng số mặc định. Một bộ năm tình huống với chỉ một bài hợp lệ chưa đủ để ước lượng độ chính xác trên kho tài liệu sinh viên. Cần tập đánh giá riêng được người duyệt gán nhãn, gồm cả sách và tài liệu photo.

Các lần thử trước có lỗi kết nối và lỗi dịch vụ. Khi không có kết quả, hệ thống chuyển admin, không cộng điểm. Lỗi được báo riêng trong trường errors. Khi chạy lại qua hàng đợi trên MongoDB thử nghiệm, tài liệu hợp lệ được xuất bản một lần và nhận 2 EduPoints. Bản sao bị giữ và nhận 0 điểm.

## Chạy lại

Chạy từ thư mục gốc. Hai lệnh có Gemini yêu cầu GEMINI_API_KEY trong môi trường hoặc apps/api/.env và có thể tốn hạn mức. Trên máy Cloud dùng proxy, đặt NODE_USE_ENV_PROXY=1 trên Node 24 có hỗ trợ proxy môi trường.

- Chạy ngoại tuyến bằng `npm run demo:moderation -w @edushare/api`.
- Chạy năm tình huống bằng `npm run demo:moderation -w @edushare/api -- --live`.
- Chạy thử hàng đợi bằng `npm run demo:moderation:queue -w @edushare/api` sau khi đặt EDUSHARE_TEST_MONGO_PORT bằng cổng replica set MongoDB thử nghiệm trên localhost. Lệnh tạo và dọn cơ sở dữ liệu tên ngẫu nhiên, không dùng MONGODB_URI của ứng dụng.

## Đọc báo cáo

Mở **Thống kê → Hiệu quả AI**. Báo cáo bắt đầu khi triển khai API mới. Mỗi lượt xử lý được ghi cùng giao dịch lưu kết quả. Bài mẫu edushare-risk-demo và tác vụ đã lỗi thời trước khi phân tích được bỏ qua. Lượt quét lại tính riêng. Thời gian tính từ lúc worker nhận bài đến khi ghi số liệu, không tính thời gian xếp hàng. Lọc theo ngày hoàn tất ở Việt Nam.

Tỷ lệ tự duyệt bằng số lượt tự duyệt chia cho tổng lượt xử lý, gồm cả lượt lỗi. Chuyển admin gồm duyệt thủ công và lượt lỗi. Mỗi lượt có thể có nhiều dấu hiệu. CSV chứa từng ngày có phát sinh trong kỳ. Trên điện thoại, ứng dụng mở bảng chia sẻ nội dung CSV. Dữ liệu thống kê vận hành không đo độ chính xác của Gemini.
