# EduShare · Đánh giá xếp hạng tài liệu trên dữ liệu mô phỏng

[Báo cáo ba trang](EduShare.pdf) · [Bảng kết quả](metrics.csv) · [Hệ số và số liệu chi tiết](summary.json)

**Câu hỏi nghiên cứu.** Khi một sinh viên đã có lịch sử hoạt động, việc học các hệ số từ lượt lựa chọn có cải thiện thứ tự năm tài liệu đầu tiên so với trọng số đặt trước không?

![So sánh bốn phương pháp](comparison.png)

## Thiết kế

- Dùng Python sinh 500 hồ sơ giả định thuộc 10 ngành, 20 trường hư cấu và 1.000 học liệu gồm 50 môn. Mỗi người có 10 phiên cách nhau hai ngày. Mỗi phiên lấy ngẫu nhiên bốn bài cùng ngành và sáu bài khác ngành, tránh lặp tài liệu với cùng người. Tổng cộng 50.000 cặp ứng viên, trong đó có 20.000 lượt chọn. Đây là dữ liệu tổng hợp hoàn toàn.
- Mỗi phiên chọn 2–6 tài liệu theo độ hấp dẫn giả định, ngành, môn yêu thích, định dạng, trường, độ phổ biến ban đầu và nhiễu ngẫu nhiên. Điểm tạo nhãn độc lập với mã xếp hạng. Hành động sau khi chọn được lấy ngẫu nhiên từ năm loại. Không dùng thông tin về sở thích ẩn hay độ hấp dẫn ẩn làm đầu vào huấn luyện.
- Dùng hàm rank của API để trích xuất C, H, M, U, P trên ứng viên và lịch sử từng người. Các lựa chọn của một phiên chỉ cập nhật lịch sử sau khi tính đặc trưng. Tám phiên đầu dùng để huấn luyện (40.000 cặp, 16.000 nhãn dương). Hai phiên cuối dùng để kiểm thử (10.000 cặp, 4.000 nhãn dương). Phiên cuối được dùng lịch sử phiên liền trước, hệ số mô hình giữ nguyên.
- Mọi phương pháp dùng cùng ứng viên, cùng thứ tự ngẫu nhiên để phá hòa. Popularity dùng P. TF-IDF + Cosine dùng C, có điều chỉnh theo mức độ tin cậy của lịch sử. Weighted Scoring dùng 0,40 C + 0,25 H + 0,15 M + 0,10 U + 0,10 P. Logistic Regression dùng năm biến với tham số mặc định scikit-learn 1.8.0, max_iter bằng 500. Seed 20261212.
- Precision@5 là tỷ lệ tài liệu được chọn trong năm vị trí đầu. Recall@5 là tỷ lệ các tài liệu đã chọn được tìm thấy trong năm vị trí đầu. NDCG@5 ưu tiên các lựa chọn nằm ở vị trí cao và chuẩn hóa theo thứ tự lý tưởng. Lấy trung bình từng chỉ số trên 1.000 phiên kiểm thử.

## Kết quả có thể trình bày khi bảo vệ

Trong kịch bản mô phỏng, Logistic Regression đạt NDCG@5 bằng 0,7085, cao hơn 0,0087 so với Weighted Scoring. Precision@5 tăng từ 55,16% lên 55,86%, tương ứng thêm 35 lượt chọn nằm trong nhóm năm vị trí đầu trên 1.000 phiên. Khoảng bootstrap 95% của chênh lệch NDCG@5 là [0,0020, 0,0156], lấy mẫu lại 2.000 lần theo sinh viên, giữ hai phiên của mỗi người cùng nhau.

![Hệ số mô hình](feature_weights.png)

Yếu tố cùng ngành có hệ số lớn nhất. Bộ sinh đã ưu tiên ngành học nên kết quả này có thể phản ánh giả định mô phỏng. C và H có thể mang thông tin trùng lặp. Các hệ số không phải tỷ lệ đóng góp hay bằng chứng quan hệ nhân quả.

![Ma trận nhầm lẫn](confusion_matrix.png)

Ngưỡng 0,5 cho độ chính xác phân loại 69,62%. Đây là chỉ số phụ, khác với tỷ lệ tài liệu phù hợp trong năm gợi ý đầu.

## Giới hạn và bước xác minh thực tế

Thử nghiệm đo xếp hạng lại 10 ứng viên cho người đã có lịch sử, chưa đo truy xuất từ toàn bộ kho hay chất lượng cho người mới. Phân phối ứng viên, xác suất lựa chọn và độ phổ biến do bộ sinh quy định. Khoảng bootstrap chỉ phản ánh biến thiên giữa người dùng trong lần mô phỏng này. Cần thử với sinh viên đồng ý tham gia, tách theo thời gian và báo cáo riêng. Khi đánh giá dữ liệu app, lưu ý rằng một bài được trả về nhưng chưa được chọn có thể chưa xuất hiện trong vùng nhìn thấy.
