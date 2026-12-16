# EduShare

Ứng dụng chia sẻ tài liệu sinh viên theo [prototype Figma](https://www.figma.com/design/1TBNsCoYyKMCeiEmglE1c8?node-id=15-11).

- **Android và web**: Expo SDK 58, React Native và React Native Web dùng chung giao diện qua Expo Router.
- **API**: Node.js, Express, TypeScript và Mongoose.
- **Dữ liệu dùng chung**: `packages/contracts` chứa kiểu và danh sách trường mẫu.

## Clone và mở bằng VS Code

Cài Git và Node.js 22.13+ trong nhánh 22 LTS hoặc Node.js 24.3+ trong nhánh 24 LTS, rồi mở Terminal:

```sh
git clone https://github.com/TanTai08/EduShare.git
cd EduShare
npm ci
code .
```

Nếu chưa bật lệnh `code`, dùng **File → Open Folder** trong VS Code để mở thư mục EduShare.

Nếu đã có thư mục dự án trên nhánh `main`, chạy `git pull --ff-only origin main` rồi `npm ci` trong terminal của VS Code.

## Cấu trúc mã nguồn

```text
EduShare/
├── apps/
│   ├── api/
│   │   ├── src/
│   │   │   ├── app.ts          # Express, middleware và đăng ký route
│   │   │   ├── server.ts       # Khởi động API và kết nối MongoDB
│   │   │   ├── config/
│   │   │   ├── middlewares/
│   │   │   ├── models.ts       # Schema Mongoose
│   │   │   ├── modules/       # Các nghiệp vụ API
│   │   │   └── seed.ts
│   │   └── test/
│   └── mobile/
│       ├── app/               # Điểm vào Expo Router
│       └── src/
│           ├── admin/
│           ├── components/    # Nút và ô nhập liệu dùng chung
│           ├── context/       # Phiên đăng nhập
│           ├── services/      # Gọi API và xử lý lỗi HTTP
│           └── student/
│               └── features/  # Các màn hình theo nghiệp vụ
├── packages/contracts/        # Kiểu dữ liệu và danh mục trường dùng chung
└── tsconfig.base.json
```

Trong API, các module gồm tài khoản, hồ sơ, tài liệu, giao dịch, tin nhắn, điểm, thông báo, đánh giá, báo cáo, quản trị, AI và danh mục trường. Đặt endpoint mới trong `routes.ts` của module tương ứng. Tách xử lý sang `service.ts` khi cần chia sẻ logic hoặc quản lý nhiều bước như giao dịch và điểm.

## Kết nối MongoDB Atlas

1. Tạo project và cluster trên [MongoDB Atlas](https://www.mongodb.com/atlas). Atlas chạy online nên bạn không cần cài MongoDB Server trên máy.
2. Tạo Database User riêng với quyền đọc/ghi của database `edushare`. Thêm IP máy đang chạy API trong Network Access.
3. Chọn **Connect → Drivers → Node.js** và sao chép URI. Tạo `apps/api/.env` từ `apps/api/.env.example`, rồi đặt URI vào đó:

   ```dotenv
   PORT=4000
   MONGODB_URI=mongodb+srv://DB_USER:DB_PASSWORD@CLUSTER_HOST/edushare
   ```

   Dùng giá trị từ Atlas và giữ tham số query Atlas cung cấp nếu có. Nếu mật khẩu chứa ký tự đặc biệt, mã hóa ký tự đó theo URL trước khi ghép URI. File `.env` được bỏ qua bởi Git. Chỉ backend đọc URI.

4. Mở hai terminal trong thư mục gốc:

   ```sh
   npm run api
   ```

   ```sh
   npm run mobile
   ```

   Mở `http://localhost:4000/health` để kiểm tra `database: "connected"`. Khi thiếu URI, API vẫn trả `not_configured` tại `/health`, còn các thao tác cần MongoDB trả 503.

5. Mở Expo Go trên điện thoại cùng Wi-Fi với máy tính và quét QR từ `npm run mobile`. Nếu Metro mở qua IP nội bộ, app thử API ở cùng IP trên cổng 4000. Trên điện thoại, mở `http://IP_LAN_CUA_MAY_TINH:4000/health` để kiểm tra. Nếu API chạy cổng khác hoặc Metro không nhận IP, đặt `EXPO_PUBLIC_API_URL=http://IP_LAN_CUA_MAY_TINH:4000` trong `apps/mobile/.env` rồi khởi động lại Expo. Trên iPhone, cấp quyền **Mạng cục bộ** cho Expo Go và kiểm tra tường lửa của máy tính nếu Safari chưa mở được URL đó. Nếu PowerShell từng đặt `EXPO_PUBLIC_API_URL` hoặc `EXPO_NO_DOTENV`, xóa các biến đó trong terminal Metro hoặc mở terminal mới để Expo đọc đúng file.
6. Với Pixel 7 Android Emulator, dùng [Expo Go dành cho SDK 58](https://expo.dev/go?sdkVersion=58&platform=android&device=false), chạy `npm run mobile` rồi bấm `a`. Khi Metro chạy qua localhost, Android Emulator có thể dùng `http://10.0.2.2:4000`. Nếu đã chạy `adb reverse tcp:4000 tcp:4000`, có thể đặt URL thành `http://127.0.0.1:4000` và chạy Metro với `--localhost`. Chạy `npm run web` để mở phiên bản trình duyệt.

### Điện thoại dùng 4G hoặc ở mạng khác

1. Triển khai API Express từ thư mục gốc repository lên máy chủ Node.js có URL HTTPS. Node.js 24 LTS dùng được với cấu hình hiện tại. Lệnh cài là `npm ci --include=dev` và lệnh khởi động là `npm run api`. API nghe trên cổng `PORT` do nhà cung cấp cấp.
2. Cấu hình `MONGODB_URI` bằng secret ở máy chủ và cho phép máy chủ truy cập Atlas. Mở `https://TEN_MIEN_API/health` từ điện thoại khi dùng 4G. Cần thấy `{"api":"ok","database":"connected"}`. Nếu dùng proxy theo tiền tố, chuyển tiếp cả HTTP và WebSocket cho Socket.io.
3. Đặt `EXPO_PUBLIC_API_URL=https://TEN_MIEN_API` trong `apps/mobile/.env` hoặc môi trường build. Biến này chỉ chứa địa chỉ API. Khởi động lại Expo với `npx expo start --tunnel --clear` từ `apps/mobile` nếu cần vào Expo Go từ mạng khác. Tunnel này chuyển tải bundle Expo. Các yêu cầu đăng ký, đăng nhập và tải trường vẫn đi đến URL HTTPS đã cấu hình.
4. Để dùng app mà máy phát triển có thể tắt, phân phối một bản cài có sẵn bundle, ví dụ bản Android hoặc bản iOS qua TestFlight. Build với cùng URL HTTPS. Expo Go vẫn cần Metro đang chạy để tải bundle trong lúc thử phát triển.

### Cập nhật database đang dùng

Đặt `MONGODB_URI` trong `apps/api/.env` với **tên database hiện tại** ở sau hostname và trước dấu `?`. Từ thư mục gốc, chạy:

```sh
npm run db:update
```

Lệnh dùng cùng cơ chế khởi tạo với API để tạo collection và chỉ mục còn thiếu cho Study Copilot, đổi sách và Cộng đồng, đồng thời bổ sung danh mục trường đi kèm. Có thể chạy lại lệnh trên cùng database. Tài khoản, tài liệu và giao dịch hiện có được giữ lại. Dùng `npm run seed:demo` riêng trên database thử nghiệm khi cần dữ liệu mẫu.

Các luồng giữ, hoàn và thưởng điểm dùng MongoDB transaction. Nếu chạy MongoDB tại máy thay cho Atlas, cấu hình replica set và thêm tên replica set vào URI. Có thể dùng Atlas Data Explorer hoặc Compass để xem các collection.

## Dùng thử nghiệp vụ

1. Đăng ký hai tài khoản thuộc các trường cùng khu vực để thử giao nhận. Có thể tạo tài khoản thứ ba thuộc Huế để thử giới hạn khu vực.
2. Đăng File miễn phí bằng tệp PDF, DOC hoặc DOCX tối đa 10 MB hoặc đăng sách in với ảnh bìa, tình trạng và giá hoặc số điểm. Bài mới ở trạng thái chờ duyệt.
3. Muốn thử duyệt, đặt trường `role` của một tài khoản thử nghiệm thành `admin` trong collection `users` bằng Atlas Data Explorer. Đăng nhập lại để mở **Quản trị EduShare**, rồi dùng mục **Duyệt bài**. Dùng tài khoản sinh viên riêng để đăng tài liệu và giao nhận.
4. Bên nhận đặt hẹn, bên giao chấp nhận, sau đó người giao tạo mã QR và người nhận quét mã khi gặp mặt. Tiền được trả trực tiếp. Với nhánh điểm, số điểm được giữ khi chốt lịch và hoàn nếu hủy trước khi quét QR. Hệ thống cộng điểm thưởng khi hoàn tất.
5. Thử thẻ người đăng, chat, lưu tài liệu, đánh giá sau giao dịch và báo cáo bằng ảnh.

## Study Copilot, giao nhận và vận hành

- **Đăng tài liệu.** File PDF, DOC và DOCX được tải miễn phí. PDF tải trực tiếp được thưởng một lần sau khi duyệt và kiểm tra trùng. Mức thưởng là +2 điểm cho 1–4 trang học liệu, +3 cho 5–14 trang, +5 từ 15 trang. Mỗi tài khoản được thưởng tối đa 2 PDF mỗi ngày theo giờ Việt Nam. Bài đăng mới có ba hình thức **File miễn phí**, **Đổi điểm (EduPoints)** và **Bán giá rẻ (VNĐ)**. Hai hình thức giao nhận nội vùng áp dụng cho sách giáo trình và tài liệu in. Sinh viên dùng EduPoints tích lũy để nhận tài liệu hoặc mua theo giá người đăng tự đặt. Bài Tặng và Đổi sách 1-1 cũ được giữ trong Bài đăng của tôi. Chủ bài có thể chọn hình thức mới nếu bài chưa giao nhận và chưa có giao dịch đang diễn ra. Gemini đọc ảnh bìa để gợi ý tên tài liệu, môn học, mô tả và loại học liệu.
- **Điểm thưởng giao nhận bản in.** Người nhận được +2 EduPoints một lần sau khi quét QR hợp lệ cho giao dịch Bán, Tặng hoặc Đổi điểm. Trong Đổi điểm, người giao nhận đầy đủ điểm quy đổi. Ba lượt Đổi điểm được thưởng đầu tiên nhận thêm +10, các lượt sau nhận +5. Người giao khi Bán hoặc Tặng nhận +5. Người giao nhận tối đa 2 lượt thưởng giao nhận mỗi ngày theo giờ Việt Nam, và mỗi cặp người dùng nhận tối đa 1 lượt thưởng Đổi điểm trong 7 ngày.
- **PDF toàn quốc và sách in nội vùng.** Danh mục có bộ lọc theo 63 vùng của đặc tả và cho nhập trường/ngành khi chưa có trong danh mục. Tỉnh/thành là dữ liệu nghiệp vụ của dự án theo danh sách trước sắp xếp hành chính, không đồng nghĩa với danh mục 34 đơn vị đang áp dụng. Giao dịch bản in kiểm tra vùng hồ sơ ở API.
- **Study Copilot.** PDF tải trực tiếp lên EduShare được lập chỉ mục theo trang sau khi duyệt hoặc khi mở lần đầu. Cấu hình `GEMINI_API_KEY` để sinh tóm tắt và lưu lại trong MongoDB. Khi thiếu khóa, app hiển thị trích đoạn. Hiện hỗ trợ PDF có lớp chữ, tối đa 10 MB và 150 trang cho Copilot. PDF cũ dùng liên kết ngoài vẫn có thể mở qua liên kết, không đưa vào chỉ mục.
- **Ảnh bìa và lưu trữ.** Cấu hình `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY` và `CLOUDINARY_API_SECRET` trong `apps/api/.env` để lưu tệp mới trên Cloudinary. Tài liệu số mới được lưu riêng tư. API đọc tệp bằng URL ký ngắn hạn để phục vụ kiểm duyệt và cho người dùng mở hoặc tải bài đã duyệt. Liên kết ngoài cũ vẫn mở được. API chuyển DOC và DOCX sang PDF khi đăng hoặc thay tệp. Với bài Word cũ, API chuyển sang PDF khi mở lần đầu. Bản PDF thay thế tệp trong MongoDB và bản xem trước cũ. Nếu Word gốc ở Cloudinary, API đánh dấu tệp để dọn sau khi lưu PDF thành công. Người đọc cuộn bản PDF và tải xuống chính bản đó. Các tab AI dùng văn bản trích xuất từ PDF. PDF đã tải trực tiếp và PDF chuyển từ Word được lưu trong MongoDB nếu Cloudinary không khả dụng. Dịch vụ in và thưởng đăng bài áp dụng cho PDF tải lên trực tiếp. Quét ảnh không cần khóa AI. Giá tham chiếu lấy từ bản in cùng tên đã duyệt ở cùng vùng.
- **Chat và giao nhận.** Socket.io gửi sự kiện cho hai người tham gia. Ứng dụng có tải lại định kỳ cho chat. Người tham gia có thể chụp ảnh, chọn ảnh JPG, PNG, WebP hoặc GIF và gửi tệp tối đa 5 MB. Tệp chỉ mở được bằng tài khoản của người gửi hoặc người nhận. Sau khi chốt lịch, người giao tạo mã QR dùng một lần trong 5 phút. Người nhận quét mã để hoàn tất trước khi đánh giá. Khi dùng reverse proxy, chuyển tiếp HTTP và WebSocket đến đường dẫn Socket.io dưới cùng tiền tố của API.
- **Điểm hẹn.** Hai bên tự thỏa thuận địa chỉ và giờ gặp. Quét QR khi trao tay để xác nhận giao nhận.
- **Đổi sách và cộng đồng.** Đề nghị đổi sách trước đây được giữ ở **Giao dịch** khi có đề nghị cũ đang xử lý. Các đề nghị còn mở vẫn có thể hoàn tất qua QR hoặc hủy. Bảng tin hỗ trợ bài ẩn danh, phản ứng, bình luận lồng nhau, học liệu đính kèm và +5 điểm cho câu trả lời được ghim.

Giữ các khóa ở backend. Đặt `MONGODB_URI` vào môi trường chạy API để chọn cluster Atlas và cơ sở dữ liệu. Dùng một database riêng khi seed hoặc chạy kiểm thử. MongoDB phải hỗ trợ transaction. `APP_ORIGINS` có thể chỉ định các origin Web được phép kết nối Socket.io, phân cách bằng dấu phẩy.

## Kiểm tra mã nguồn

```sh
npm run check
npm test
```

`npm run check` kiểm tra kiểu TypeScript cho các workspace. `npm test` khởi động Express trên cổng tạm để kiểm tra danh mục trường, trạng thái API và phản hồi khi thiếu MongoDB.

## Quét ảnh bìa bằng Gemini

Đặt `GEMINI_API_KEY` trong `apps/api/.env` rồi khởi động lại API. Quét bìa gửi ảnh JPG, PNG hoặc WebP sang Gemini và dùng model từ `GEMINI_MODEL`. Trường Gemini chưa đọc rõ được để trống để người đăng tự điền. Người đăng cũng có thể nhập tay khi Gemini gặp lỗi hoặc chưa được cấu hình.

## Danh mục trường và ngành học

Danh mục đi kèm có trường và ngành học cho cả 63 khu vực theo danh sách EduShare đang dùng. Dữ liệu gồm trường đại học, phân hiệu và trường cao đẳng. Mỗi mục ngành lưu liên kết nguồn và năm tuyển sinh nếu nguồn công bố. Danh sách tham khảo dữ liệu của các trường, Tuyển Sinh 247 và Tuyển Sinh Số. Dữ liệu ở một số địa phương đến từ các kỳ tuyển sinh trước.

API tự bổ sung danh mục vào MongoDB khi khởi động và dùng bản đi kèm khi chưa kết nối được MongoDB. Các mã trường từng dùng cho tài khoản được giữ nguyên. Khi đổi khu vực, danh sách trường cập nhật theo khu vực mới. Khi đổi trường, danh sách ngành cập nhật theo trường mới. Sinh viên có thể tự nhập trường hoặc ngành còn thiếu.

Để đọc nguồn mới và xem số mục tìm được, chạy ở thư mục gốc.

```sh
npm run catalog:sync
```

Chọn từng nguồn hoặc xuất JSON để xem trước khi cập nhật.

```sh
npm run catalog:sync -- --source donga --source vku --output catalog-preview.json
npm run catalog:sync -- --source donga --source vku --apply
```

Đặt `MONGODB_URI` trong `apps/api/.env` như khi chạy API. Sau khi nhập, khởi động lại API để tải các mục mới. Nguồn và quy tắc đọc nằm trong `apps/api/src/modules/academic/sources.ts`. Tệp xuất có đường dẫn nguồn cho từng mục. Khi một nguồn gặp lỗi, script báo tên nguồn, vẫn nhập những nguồn đọc được nếu dùng `--apply`, và giữ dữ liệu đã có. Có thể dùng `npm run catalog:sync -- --bundled --apply` để nhập bộ dữ liệu đi kèm.

Danh mục hiện phủ các cơ sở đã xác minh được dữ liệu. Một số nguồn chỉ công bố các ngành thuộc một chương trình hoặc có cấu trúc riêng. Có thể bổ sung nguồn cho các trường và chương trình còn thiếu mà không phải nhập tay từng dòng.

## Tạo dữ liệu mẫu trên MongoDB

Đặt `DEMO_PASSWORD` từ 8 ký tự trong `apps/api/.env` cùng với `MONGODB_URI`. Từ thư mục gốc chạy:

```sh
npm run seed:demo
```

Lệnh chuẩn bị 10 tài khoản sinh viên tại Đà Nẵng và Huế, mỗi tài khoản mới có 50 điểm ban đầu và một bài chờ duyệt. Ngoài 10 bài chờ duyệt, có 5 bài đã duyệt để thử Trang chủ. Chạy lại giữ nguyên tài khoản, số dư, mật khẩu và trạng thái các bài đã tạo.

| Email đăng nhập | Khu vực | Dùng để thử |
| --- | --- | --- |
| `demo.danang@edushare.example` | Đà Nẵng | Người đăng |
| `demo.buyer@edushare.example` | Đà Nẵng | Mua và đổi điểm |
| `demo.hue@edushare.example` | Huế | Danh sách Huế và giới hạn giao nhận |

Bảy tài khoản bổ sung dùng email từ `demo04@edushare.example` đến `demo10@edushare.example`. Dùng mật khẩu bạn đặt khi mỗi tài khoản được tạo lần đầu. Nếu đang đăng nhập tài khoản thật, đăng xuất để đổi sang tài khoản mẫu.


### Bộ dữ liệu cộng đồng gồm 150 sinh viên

Trên database dùng để trình diễn, đặt `MONGODB_URI` và `DEMO_PASSWORD` trong `apps/api/.env`, sau đó chạy từ thư mục gốc:

```sh
npm run seed:community
```

Lệnh tạo 50 sinh viên ở Đà Nẵng, 50 ở Huế, 25 ở Hà Nội và 25 ở TP. Hồ Chí Minh. Bộ mẫu có 162 bài học liệu, gồm ba bài đổi điểm đang mở ở mỗi khu vực. Bộ mẫu cũng có 76 giao dịch đã hoàn tất, 152 đánh giá sao, 150 bài cộng đồng, 300 bình luận và trả lời, cùng 150 lượt cảm xúc.

Đăng nhập bằng `demo100.001@edushare.example` đến `demo100.150@edushare.example`, dùng `DEMO_PASSWORD` của lần chạy đầu tiên cho từng tài khoản. Hà Nội dùng số `101–125`, TP. Hồ Chí Minh dùng số `126–150`. Chạy lại lệnh giữ nguyên tài khoản mẫu, mật khẩu, số điểm và nội dung đã có. Bài đăng, đánh giá và hội thoại tạo sẵn có nhãn mẫu để nhận biết khi trình diễn.

Các bài bán mẫu mới có ảnh bìa sách thật theo môn, kèm liên kết nguồn trong chi tiết bài đăng. Các bài đổi điểm mẫu có ảnh minh họa slide in, sách photo hoặc sách còn mới. Với dữ liệu mẫu đã tạo, chạy `npm run db:demo-covers` từ thư mục gốc để bổ sung ảnh cho các bài còn thiếu và tạo các bài đổi điểm đang mở cho tài khoản cộng đồng mẫu đã có. Lệnh dùng `MONGODB_URI` trong `apps/api/.env` và có thể chạy lại an toàn.

Chạy `npm run db:update` để bỏ tiền tố `[Mẫu]` và mã số cuối khỏi tiêu đề gốc, bỏ hậu tố `(Mẫu)` khỏi tên hiển thị và cập nhật ảnh cho dữ liệu demo. App hiển thị ảnh minh họa phù hợp cho bài đổi điểm cũ thiếu ảnh ngay cả trước khi chạy cập nhật MongoDB.

Ảnh bìa của PDF tải lên được tạo từ trang đầu, kể cả trang chỉ chứa hình. Tệp Word được chuyển sang PDF trước khi tạo ảnh bìa. Để bổ sung ảnh cho các PDF đã có trên EduShare, chạy `npm run db:update -w @edushare/api -- --pdf-covers-only`. Thêm `--source-docx` nếu chỉ muốn bổ sung ảnh cho các bài có nguồn là DOCX.


### Bộ chuyển đổi Word trên máy chạy API

Cài LibreOffice Writer trên Windows hoặc gói `libreoffice-writer` trên Linux. Nếu `soffice` không có trong PATH, đặt `LIBREOFFICE_PATH` trong `apps/api/.env` thành đường dẫn tới chương trình (`soffice.com` trên Windows). Khởi động lại API sau khi cài. Điện thoại và máy ảo Android dùng PDF đã dựng trên máy chủ.

Tệp tải lên tối đa 10 MB. Sau khi chuyển đổi, bản PDF Word tối đa 14 MiB và 150 trang. Cài các font mà tài liệu sử dụng trên máy chạy API để LibreOffice giữ bố cục sát bản Word hơn.

### Dọn tệp Word cũ khỏi Cloudinary

Chạy `npm run db:purge-word-originals -w @edushare/api` để xem số bài Word còn phải chuyển và số tệp Cloudinary có thể dọn. Sau khi kiểm tra số lượng, thêm `-- --apply` để chuyển các bài Word còn lại và xóa bản Word cũ trên Cloudinary. Lệnh chỉ xử lý tệp Word do EduShare quản lý, đã có PDF trong MongoDB và không còn được bài nào tham chiếu.

Có thể giới hạn lệnh ở một bài bằng `--id <ID bài>`. Nếu máy chạy API không tải được Word trên Cloudinary, dùng thêm `--word-file <đường dẫn Word gốc> --sha256 <SHA-256 của tệp gốc đã đối chiếu>` cùng `--apply`. EduShare kiểm tra tệp trùng khớp trước khi chuyển và dọn bản cũ.

## Dành cho bạn

Đăng nhập bằng tài khoản sinh viên, mở Trang chủ và bỏ lọc tìm kiếm. Hàng gợi ý nằm trước Tài liệu mới. Chế độ Nội vùng giới hạn theo khu vực của người đăng. Dấu × ẩn bài khỏi gợi ý. Khi hết ứng viên hoặc API gợi ý lỗi, danh mục vẫn hoạt động. Tính năng này không gọi Gemini và không cần Python khi chạy app.

### Thuật toán và dữ liệu

- `GET /recommendations` dùng phiên hiện tại, nhận tùy chọn `region`. API lấy tối đa 500 bài được duyệt gần nhất trong phạm vi chọn, bỏ bài của mình, tài khoản bị khóa, sách đã có giao dịch đang giữ hoặc hoàn tất, bài đã lưu, ẩn, đọc lâu, yêu cầu tải và bài vừa xem trong 24 giờ. Trả tối đa 10 kết quả.
- `POST /recommendations/events` ghi bài chọn từ tìm kiếm (+1, không lưu từ khóa), xem (+2), mở trình đọc 30 giây liên tục khi app hoạt động (+3, tín hiệu ước lượng), ẩn (−4). API lấy thêm bài đã lưu (+4), yêu cầu tải (+5), giao dịch mua hoàn tất (+6). Yêu cầu tải chưa xác nhận tệp đã ghi xuống máy.
- Dùng tín hiệu mạnh nhất mỗi bài sau khi giảm một nửa mỗi 30 ngày, ưu tiên ẩn. Bài lưu cũ chưa có thời điểm lưu được tính bằng nửa trọng số. Lấy 500 tương tác gần nhất, 150 lượt mở, 150 bài lưu và 100 giao dịch. Hai bộ sưu tập mới Interest và Suggestion có TTL 90 ngày theo lần cập nhật tương tác hoặc ngày tạo danh sách.
- `apps/api/src/modules/recommendations/rank.ts` chuẩn hóa tiếng Việt, tạo từ đơn và cặp từ từ tiêu đề, môn và 800 ký tự mô tả, tính TF-IDF trên tập ứng viên cùng lịch sử, chuẩn hóa L2. C là cosine với hồ sơ có trọng số, giảm ảnh hưởng khi lịch sử yếu. H là tanh của tổng tín hiệu cùng môn chia 3. M khớp ngành theo tên môn, tiêu đề hoặc ngành người đăng (ước lượng). U cùng trường. P là log(1 + lượt tải) chuẩn hóa theo giá trị lớn nhất.
- Điểm mặc định = 0,40 C + 0,25 H + 0,15 M + 0,10 U + 0,10 P. Tài khoản mới có C và H bằng 0. Hồ sơ được tính lại khi yêu cầu danh sách. Các trọng số ban đầu chưa được tối ưu thực nghiệm.

### Huấn luyện tùy chọn trên Windows

Từ thư mục gốc dự án, cần Python và MONGODB_URI của API trong apps/api/.env. Lệnh xuất lấy tối đa 20.000 danh sách đã qua cửa sổ 1 giờ, có ít nhất 5 bài và ít nhất một lần chọn trực tiếp từ hàng gợi ý. File cục bộ chỉ chứa thời điểm, đặc trưng và nhãn, được bỏ qua trong Git. Bảo vệ và xóa file mẫu khi dùng xong.

```powershell
npm run recommend:export -w @edushare/api
py -m pip install -r apps/api/ml/requirements.txt
py apps/api/ml/test_train.py
py apps/api/ml/train.py
```

Cần tối thiểu 50 danh sách đủ điều kiện. Dùng 20% cuối theo thời gian để kiểm thử, loại các danh sách huấn luyện chưa kết thúc cửa sổ ghi nhận trước mốc kiểm thử. Cần còn ít nhất 30 danh sách huấn luyện và cả hai nhãn. Nhãn 1 là chọn bài trong vòng một giờ, 0 là chưa chọn trong danh sách đã trả về. Bài chưa chọn có thể chưa được nhìn thấy. Đây là đánh giá xếp hạng lại trên danh sách đã phục vụ, chịu thiên lệch vị trí, chưa đo toàn bộ kho.

So sánh Precision@5, Recall@5 và NDCG@5 của baseline và logistic trong apps/api/ml/candidate.json. Ưu tiên NDCG@5 cao hơn, kiểm tra cả độ phủ và số mẫu. Nếu quyết định dùng mô hình, chạy lệnh sau và đặt `RECOMMENDER_MODEL=ml/active.json` trong apps/api/.env rồi khởi động lại API.

```powershell
Copy-Item apps/api/ml/candidate.json apps/api/ml/active.json
npm run api
```

Bỏ biến rồi khởi động lại để quay về trọng số ban đầu. API chỉ đọc hệ số và hệ số chặn khi khởi động, không huấn luyện theo từng yêu cầu. Huấn luyện lại bằng tay khi có dữ liệu mới. Không đưa dữ liệu mẫu hay mô hình thử nghiệm lên Git.

### Thực nghiệm mô phỏng độc lập

Xem [thiết kế và kết quả](docs/recommendations/README.md) và [báo cáo PDF](docs/recommendations/EduShare.pdf). Chạy từ thư mục gốc sau khi đã cài các gói npm của EduShare, với Node 24 và Python 3.11 trở lên.

```powershell
py -m pip install -r apps/api/ml/requirements.txt
py apps/api/ml/experiment.py
py -m unittest discover -s apps/api/ml
```

Lệnh thực nghiệm ghi lại các tệp mô phỏng trong `apps/api/ml/datasets/synthetic`, mô hình `apps/api/ml/models/synthetic.json` và kết quả `apps/api/ml/results/synthetic`. Mở `EduShare.pdf` để xem cả ba biểu đồ. Quy trình chạy ngoại tuyến, độc lập với MongoDB và không thay thế mô hình đang dùng. Không dùng mô hình mô phỏng để phục vụ sinh viên thật.

### Giao dịch và kiểm duyệt

- Sách đang chờ xác nhận hoặc đã hẹn được ẩn khỏi danh mục tìm kiếm. Chi tiết từ thư viện cho biết trạng thái giữ chỗ. Tài khoản bị khóa hoặc hạn chế không thể có bài được duyệt mới.
- API kiểm tra yêu cầu chưa chốt mỗi phút và khi người đăng chấp nhận lịch. Yêu cầu quá giờ bị hủy. Lịch đã chốt hiển thị lời nhắc trong màn hình thông báo và tiến trình khi còn tối đa 30 phút. Đề xuất đổi giờ chỉ có hiệu lực khi bên kia đồng ý. QR trước khi đổi giờ hết hiệu lực. Nếu không gặp được nhau, hai bên có thể hủy để hoàn điểm.
- Gỡ bài qua báo cáo sẽ hủy giao dịch chưa hoàn tất, vô hiệu QR và hoàn đúng khoản đã giữ trong cùng transaction. API đối soát giao dịch còn mở của các bài có trạng thái removed lúc khởi động. Giao dịch đã hoàn thành và lịch sử điểm cũ được giữ nguyên.
- GET /deals trả mọi giao dịch đang xử lý cùng 75 giao dịch đã đóng gần nhất. Dùng before với mã giao dịch đóng cuối trang để tải tiếp. GET /community/:id/comments trả nhóm bình luận gần nhất theo thứ tự tăng dần, dùng before với mã bình luận đầu nhóm để lấy các bình luận trước đó.

### Demo quản trị và kiểm duyệt (giai đoạn 1–5)

Chạy API bằng `npm run api` và mở web bằng `npm run web` ở terminal thứ hai. Dùng tài khoản admin và MongoDB hỗ trợ transaction. Nên demo trên cơ sở dữ liệu thử nghiệm.

1. Mở **Cấu hình AI**, bật **Quét AI** và tắt **Tự động duyệt** để admin duyệt thủ công. Chế độ này ghi đề xuất và vẫn gửi PDF hoặc ảnh bìa kèm thông tin bài tới Gemini khi có `GEMINI_API_KEY` trong `apps/api/.env`, có thể phát sinh chi phí. Tắt **Quét AI** để dừng nhận việc mới. Bấm **Lưu thay đổi** sau khi điều chỉnh. Thiếu khóa hoặc phân tích lỗi thì admin xử lý.
2. Đăng một PDF, một bản trùng và một tài liệu scan. Trong **Kiểm duyệt AI**, đối chiếu lý do, trang lặp, mức tương đồng và bài liên quan. Trang ít chữ có thể chứa hình hoặc slide, cần xem trực tiếp. SHA-256 phát hiện tệp giống hệt, TF-IDF và cosine đo độ giống văn bản.
3. Thử đăng trùng sách hoặc tài liệu photo cùng tài khoản, cùng loại và tiêu đề chuẩn hóa khi bài trước còn mở. Sau khi bán xong có thể đăng bản tiếp theo.
4. Để so khớp với PDF cũ đã duyệt, chạy `npm run db:index-moderation -w @edushare/api` từ thư mục gốc. Lệnh đọc tệp và ghi chỉ mục MongoDB, bỏ qua mục đã có, không phát điểm. Kiểm tra số lỗi trước khi cân nhắc bật **Tự duyệt**. Chế độ này có thể công khai bài và cấp thưởng theo quy định, không giữ lại ngẫu nhiên. Bài 0–19 điểm chỉ được tự duyệt khi không có cảnh báo và kết quả đầy đủ. Mức 20–49 cần admin kiểm tra, 50–79 ưu tiên xử lý, 80–100 tạm giữ.
5. Mở **Giao dịch**, tìm mã giao dịch, xem lịch hẹn, mở và đóng hồ sơ tranh chấp. Ghi chú nội bộ không tự hủy giao dịch hay thay đổi ví. Trong **EduPoints**, đối chiếu giữ, chuyển, hoàn, thưởng và kiểm tra cảnh báo trùng. Biến động cũ có thể thiếu số dư sau giao dịch. Xuất CSV theo bộ lọc trên web, các chỉ số đầu trang tính cho toàn hệ thống.

#### Kiểm tra rủi ro trên dữ liệu mẫu

- Bài cũ có trạng thái **Chưa quét**. Trong **Kiểm duyệt AI**, chọn **Quét … bài chưa quét trên trang này**. Chỉ bài chờ duyệt chưa có lượt quét trên trang hiện tại được thêm. Trong chế độ Tự duyệt, cả quét thủ công và đề xuất cũ đủ điều kiện có thể tự xuất bản. Hệ thống kiểm tra lại phiên bản bài, các tiêu chí nội bộ và quyền người đăng trước khi duyệt. Bài mẫu từ seed:moderation được giữ lại cho admin. Nếu lần trước gặp lỗi, mở chi tiết và quét lại.
- Để kiểm tra riêng bộ phân tích mà không ghi dữ liệu, chạy `npm run demo:moderation -w @edushare/api`. Lệnh đọc các PDF mẫu trong `docs/moderation`, so sánh tệp trong bộ nhớ và mô phỏng phản hồi Gemini. Điểm sai môn ở chế độ này được đặt trước.
- Để kiểm tra Gemini thật, đặt `GEMINI_API_KEY` trong `apps/api/.env` rồi chạy `npm run demo:moderation -w @edushare/api -- --live`. Tối đa 4 PDF mẫu được gửi tới Gemini và có thể tính phí theo hạn mức của dự án. Bản trùng được phát hiện bằng SHA-256 trước khi gọi API. Cả hai chế độ đều dùng trọng số mặc định, không kết nối MongoDB, không xuất bản bài và không cộng điểm. Kết quả của Gemini có thể thay đổi giữa các lần chạy.
- Xem [kết quả kiểm duyệt, lệnh thử hàng đợi và cách đọc báo cáo Hiệu quả AI](docs/moderation/phase-6.md).
- Trên database demo có sinh viên `demo.danang@edushare.example`, bật **Quét AI** và tắt **Tự động duyệt**, cấu hình khóa Gemini ở API rồi chạy `npm run seed:moderation -w @edushare/api`. Lệnh ghi 5 bài chờ duyệt kèm PDF mẫu vào MongoDB đang cấu hình. Các bài này được đưa thẳng vào hàng đợi. Không dùng database thật cho bước tạo mẫu. Chạy lại sẽ bỏ qua tệp mẫu đã có.
- Tìm `[Demo` để xem bài bình thường, bản trùng tệp, trang lặp, trang ít chữ và tài liệu sinh học gắn tiêu đề Java. Khi có khóa, Gemini nhận nội dung PDF và thông tin bài để đánh giá. Khi thiếu khóa, kiểm tra tệp trùng và thống kê trang vẫn chạy. Không phê duyệt các bài mẫu nếu muốn tránh phát điểm.

### Khôi phục mật khẩu sinh viên qua Gmail

Đăng ký và đăng nhập dùng email và mật khẩu EduShare. Đăng ký kiểm tra định dạng và tên miền nhận thư. Chỉ luồng **Quên mật khẩu?** gửi OTP. Hệ thống không yêu cầu người dùng nhập mật khẩu Gmail.

1. Bật xác minh hai bước cho tài khoản Google dùng để gửi thư. Tạo [mật khẩu ứng dụng](https://myaccount.google.com/apppasswords) cho EduShare nếu tài khoản hỗ trợ.
2. Đặt `GMAIL_USER` (địa chỉ gửi) và `GMAIL_APP_PASSWORD` (mật khẩu ứng dụng 16 ký tự) trong `apps/api/.env` hoặc biến môi trường riêng của máy chủ API. Không đưa các giá trị vào Git, ứng dụng di động hoặc biến EXPO_PUBLIC.
3. Chạy `npm ci` tại thư mục gốc rồi khởi động lại API bằng `npm run api`. Máy chủ cần truy cập SMTP Gmail qua TLS cổng 465 và MongoDB hỗ trợ giao dịch (Atlas hoặc replica set).
4. Dùng tài khoản sinh viên có hộp thư bạn kiểm soát, chọn **Đăng nhập → Quên mật khẩu? → Gửi mã OTP**. Nhập mã và mật khẩu mới, sau đó đăng nhập lại. Khi thiếu cấu hình Gmail, chỉ tính năng khôi phục bị tắt.

Mã có hiệu lực 5 phút, tối đa 5 lần thử. Gửi lại sau 60 giây, tối đa 5 yêu cầu mỗi địa chỉ và 30 mỗi IP trong một giờ theo đồng hồ máy chủ. Mã mới thay thế mã trước. API không tiết lộ tài khoản có tồn tại hay không. Nếu không nhận được thư, kiểm tra thư rác, nhật ký SMTP trên máy chủ và quyền sử dụng mật khẩu ứng dụng. Đổi mật khẩu sẽ kết thúc các phiên đăng nhập cũ.

### Đăng nhập và đăng ký sinh viên bằng Google

**Tiếp tục với Google** xuất hiện trên trang đăng nhập và bước đầu đăng ký. Tài khoản mới bổ sung tên, trường và ngành. Tài khoản đã đăng ký bằng email cần xác nhận mật khẩu EduShare lần đầu để liên kết. Những lần sau Google mở đúng hồ sơ và ví điểm cũ. Quản trị viên tiếp tục dùng mật khẩu. Đăng nhập bằng email và quên mật khẩu vẫn hoạt động theo cấu hình riêng.

1. Mở [Google Auth Platform](https://console.cloud.google.com/auth/clients), chọn dự án, cấu hình Branding và Audience. Chọn External nếu phục vụ cả tài khoản ngoài trường. Trong giai đoạn Testing, thêm các email cần thử trong Test users.
2. Tạo OAuth client loại **Web application**. Thêm **Authorized JavaScript origins** đúng địa chỉ web, ví dụ `http://localhost:8081` khi Expo web chạy cổng 8081, và tên miền HTTPS khi triển khai. Chỉ nhập giao thức, tên miền và cổng. Nút web dùng Google Identity Services với callback JavaScript.
3. API và ứng dụng mặc định dùng Web Client ID công khai của EduShare trong `packages/contracts/google-client.ts`. Khi dùng dự án Google khác, đặt cùng **Web Client ID** vào `GOOGLE_WEB_CLIENT_ID` trong `apps/api/.env` và `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` trong `apps/mobile/.env`. Ví dụ định dạng là `123456-abc.apps.googleusercontent.com`. Không dùng địa chỉ Gmail, mật khẩu ứng dụng hoặc OAuth client secret cho hai biến này.
4. Chạy `npm ci` từ thư mục gốc, khởi động lại API và Expo web. Kiểm tra bằng một tài khoản mới và một tài khoản sinh viên đã có mật khẩu. API xác thực Google ID token và Web Client ID trước khi tạo phiên.
5. **Bản cài EduShare trên iOS và Android** mặc định dùng trình duyệt hệ thống với Web Client ID bên trên. Tạo lại bản cài có expo-web-browser và scheme `edushare` để nhận kết quả tự động.
   - Triển khai API có HTTPS và kiểm tra `/health` trên điện thoại. Ví dụ nếu API ở `https://api.example.org`, thêm `https://api.example.org` vào **Authorized JavaScript origins** của Web client bên cạnh các địa chỉ web hiện có. Không thêm đường dẫn, không cần redirect URI.
   - Đặt `EXPO_PUBLIC_API_URL=https://api.example.org` trong `apps/mobile/.env` bằng địa chỉ thực. Từ `apps/mobile`, chạy `npx expo start --clear`. IP LAN qua HTTP và tunnel chỉ cho Metro không đáp ứng yêu cầu HTTPS của trang Google.
   - Bấm **Tiếp tục với Google**, chọn tài khoản trong trình duyệt. Trình duyệt mở lại EduShare. Nếu trình duyệt yêu cầu thao tác, bấm **Quay lại EduShare**. Ứng dụng tự xác nhận phiên bằng khóa ngẫu nhiên giữ trên thiết bị. Kết quả chỉ dùng được một lần trong tối đa 5 phút. EduShare chỉ yêu cầu OTP qua email khi quên mật khẩu.
   - [Expo Go không hỗ trợ đầy đủ OAuth redirect](https://docs.expo.dev/guides/authentication/). Android Expo Go không đăng ký được liên kết `edushare:///`. Trên iOS, ứng dụng thử nhận kết quả qua phiên xác thực hệ thống. Để kiểm thử ổn định hãy dùng development build. Có thể thử Google trên web bằng Safari hoặc Chrome.

#### Tùy chọn SDK Google cho bản cài riêng

Đặt `EXPO_PUBLIC_GOOGLE_MODE=native` để dùng SDK trong bản cài có hỗ trợ. SDK này cần bản cài riêng.

1. **Android** cần thêm OAuth client Android trong cùng dự án cho package `vn.edushare.student` và SHA-1 của chứng chỉ ký ứng dụng. Đăng ký riêng các chứng chỉ debug, release hoặc Play App Signing nếu có. Ứng dụng dùng Web Client ID ở bước 3 để xin ID token cho API.
2. **iOS** cần OAuth client iOS trong cùng dự án cho bundle ID `vn.edushare.student`. Đặt `EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID` trong `apps/mobile/.env`. Expo lấy URL scheme từ ID này khi build.
3. Sau khi cài SDK hoặc thay đổi cấu hình native, tạo lại bản cài với EAS hoặc chạy `npx expo run:android` hay `npx expo run:ios` trong `apps/mobile` trên máy hỗ trợ. Expo Go thiếu SDK Google Sign-In. Có thể dùng trình duyệt web để kiểm tra trước.

Ứng dụng hỗ trợ Gmail và Google Workspace có email được Google xác minh. OTP qua email chỉ dùng khi đặt lại mật khẩu EduShare. Tài khoản Gmail cấu hình gửi OTP độc lập với tài khoản Google sinh viên chọn.
