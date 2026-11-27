<div align="center">
  <img src="public/vexa-logo.png" alt="Vexa Logo" width="88" />
  <h1>Vexa — Nền tảng Tạo đề & Thi trắc nghiệm Trực tuyến</h1>
  <p>
    Số hóa đề thi Word (<code>.docx</code>) &amp; PDF (<code>.pdf</code>) chuẩn cấu trúc THPT 2025–2026 trong 1 phút, hỗ trợ công thức Toán học (OMML/MathType/LaTeX), chấm điểm tự động, bảng xếp hạng thời gian thực và thống kê phổ điểm.
  </p>
</div>

---

## Tính năng nổi bật

### Dành cho Giáo viên (`/dashboard`)
- **Quét đề thi thông minh (100% xử lý nội bộ, không cần AI API)**:
  - Hỗ trợ tệp **Word (`.docx`)**: đọc OOXML, chuyển công thức **OMML → LaTeX (KaTeX)**, chuyển đối tượng **MathType WMF/EMF → PNG** giữ đúng kích thước inline, nhận diện đáp án tô đỏ / gạch chân / bảng đáp án.
  - Hỗ trợ tệp **PDF (`.pdf`)**: trích xuất văn bản bằng `pdfjs-dist`, nhận diện đáp án tô màu, xử lý nhiều mã đề và tự động ghép bảng **Hướng dẫn chấm**.
  - Tự động phân loại và sắp xếp chuẩn **3 phần THPT mới**:
    1. **Phần I**: Trắc nghiệm nhiều phương án lựa chọn (`A, B, C, D`)
    2. **Phần II**: Trắc nghiệm Đúng / Sai (`a, b, c, d`)
    3. **Phần III**: Trắc nghiệm trả lời ngắn
- **Trình soạn thảo 2 chiều**: Khung soạn cú pháp đánh số dòng (dùng ký tự `*` đánh dấu đáp án đúng) đồng bộ 2 chiều theo thời gian thực với khung xem trước.
- **Cấu hình đề thi & chia điểm thang 10**: Thiết lập thời gian làm bài, số lần làm, đảo câu hỏi, đảo đáp án, tự động chia điểm thang 10 theo từng phần và sinh mã đề duy nhất dạng `xxxx-xxxx`.
- **Quản lý đề thi**: Tìm kiếm theo tên/ID/môn học, chỉnh sửa lại đề sau khi đã xuất bản, theo dõi lượt nộp bài.

### Dành cho Học sinh (`/student` & `/exam/:examId`)
- **Tham gia thi bằng mã ID (`xxxx-xxxx`)**: Chỉ hiển thị danh sách các bài thi học sinh đã từng nhập mã hoặc đã từng làm.
- **Phòng chờ tích hợp & Phòng thi trực tuyến**:
  - Xem thông tin cấu hình, nhập Họ tên / Lớp / SBD trước khi bắt đầu đếm giờ.
  - Đồng hồ đếm ngược nằm ngang chạy theo thời gian thực, tự động nộp bài khi hết giờ, cảnh báo khi thoát bài thi chưa nộp.
  - **Tối ưu cho Mobile**: Thanh điều hướng cố định dưới đáy màn hình, nút chuyển câu trước/sau và ngăn kéo **Phiếu trả lời** trượt từ dưới lên.
- **Chấm điểm thực & Bảng xếp hạng**:
  - Tính điểm chính xác theo cấu hình từng phần (bao gồm điểm lũy tiến Phần II Đúng/Sai: 10% / 25% / 50% / 100%).
  - Hiệu ứng pháo giấy ăn mừng, xem lại chi tiết câu Đúng / Đúng 1 phần / Sai / Chưa làm và **Bảng xếp hạng** theo điểm cao nhất của từng thí sinh.
- **Thống kê điểm cá nhân**: Lịch sử làm bài kèm biểu đồ xu hướng điểm và phân bố mức điểm.

### Quản trị hệ thống (`/admin`)
- Tài khoản quản trị mặc định: **`admin`** / mật khẩu **`admin`** (đăng nhập được ở cả tab Học sinh và Giáo viên).
- Tổng quan tài nguyên máy chủ & cơ sở dữ liệu, quản lý người dùng (phân quyền/xóa), quản lý đề thi, lượt nộp bài, nhật ký đăng nhập, lịch sử ủng hộ nội bộ và **Trình duyệt Database SQLite** trực tiếp (xem schema, lọc dòng, xuất JSON).

### Trải nghiệm chung
- **Light Mode & Dark Mode** đồng bộ trên toàn bộ các trang.
- **Hộp thông báo (Notification Bell)**: Tự động ghi nhận các thay đổi (tạo/sửa/xóa đề, nộp bài, cập nhật hồ sơ, đổi mật khẩu, cài đặt).
- **Ủng hộ (Donate) với VietQR API**: Tự động tạo mã QR theo mức chọn hoặc thanh kéo số tiền **Tùy tâm**, kèm ghi nhận nội bộ vào SQLite.

---

## Công nghệ sử dụng

- **Frontend**: React 18, TypeScript, Vite 6, Tailwind CSS, React Router v6, Lucide Icons, KaTeX
- **Backend**: Node.js HTTP server (`node:http`), SQLite tích hợp (`node:sqlite` — yêu cầu Node.js >= 22.5)
- **Xử lý tài liệu**: `jszip`, `fast-xml-parser`, `pdfjs-dist`

---

## Cài đặt & Chạy dự án

### 1. Yêu cầu môi trường
- **Node.js >= 22.5** (sử dụng module `node:sqlite` tích hợp sẵn)
- **npm**

### 2. Cài đặt thư viện
```bash
npm install
```

### 3. Cấu hình biến môi trường
Sao chép tệp mẫu `.env.example` thành `.env` và chỉnh sửa theo nhu cầu:
```bash
cp .env.example .env
```

Các biến môi trường chính:
- `AUTH_SECRET`: Khóa bí mật ký session token.
- `API_PORT` / `PORT`: Cổng chạy máy chủ API/Production (mặc định `3001`).
- `VITE_GOOGLE_CLIENT_ID` & `GOOGLE_CLIENT_ID`: (Tùy chọn) Client ID từ Google Cloud Console nếu bật đăng nhập Google OAuth.

### 4. Chạy chế độ phát triển (Development)
Chạy đồng thời API server (`3001`) và Vite dev server (`5173`):
```bash
npm run dev
```

Hoặc chạy riêng backend server:
```bash
npm run dev:server
```

### 5. Đóng gói & Chạy Production
```bash
npm run build
npm start
```
Lệnh `npm start` khởi chạy máy chủ Node.js phục vụ đồng thời toàn bộ API `/api/*`, cơ sở dữ liệu SQLite (`data/azota.db`) và gói giao diện tĩnh trong thư mục `dist/`.

### 6. Kiểm thử bộ tách đề Word & PDF
```bash
node scripts/test-docx-parser.mjs
```

---

## Tùy chỉnh nhanh

- **Thông tin tác giả & Email chân trang**: Chỉnh sửa trong [src/config/siteConfig.ts](src/config/siteConfig.ts).
- **Tài khoản ngân hàng VietQR (mục Ủng hộ)**: Chỉnh sửa `vietQrBankId`, `accountNumber`, `accountHolder` trong [src/config/donateConfig.ts](src/config/donateConfig.ts).

---

## Cấu trúc thư mục

```text
├── public/                 # Tài nguyên tĩnh (logo Vexa)
├── scripts/                # Script dev & kiểm thử parser DOCX/PDF
├── server/
│   ├── apiHandler.mjs      # Bộ định tuyến HTTP API (/api/auth, /api/exams, /api/admin, /api/donations...)
│   ├── auth.mjs            # Mã hóa mật khẩu scrypt, JWT HMAC-SHA256, Google OAuth
│   ├── db.mjs              # Khởi tạo & truy vấn SQLite (data/azota.db)
│   ├── docxParser.mjs      # Bộ tách đề Word OOXML + FSM
│   ├── pdfParser.mjs       # Bộ tách đề PDF (pdfjs-dist)
│   ├── ommlToLatex.mjs     # Chuyển công thức Word OMML sang LaTeX
│   ├── wmfConverter.mjs    # Chuyển ảnh MathType WMF/EMF sang PNG
│   └── index.mjs           # Entry point production server (API + dist/)
├── src/
│   ├── components/         # UI components (Editor, Leaderboard, Donate, Settings, Bell, Profile...)
│   ├── config/             # Cấu hình thương hiệu, email & VietQR
│   ├── context/            # AuthContext & ThemeContext (Light/Dark Mode)
│   ├── pages/              # Landing, Login, Dashboard, StudentPortal, AdminDashboard, ExamTake, ExamResult...
│   └── utils/              # Parser markup, chấm điểm, lưu trữ, thông báo
└── package.json
```

---

## Tác giả

**Nguyen Duc Duy** — `contact@vexa.edu.vn`
