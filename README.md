# 📚 Hướng dẫn cài đặt & deploy App Nộp Bài Tập

## Cấu trúc project

```
homework-app/
├── server.js          # Entry point
├── database.js        # SQLite setup
├── sheets.js          # Google Sheets sync
├── package.json
├── .env.example       # Mẫu file cấu hình
├── middleware/
│   └── auth.js
├── routes/
│   ├── admin.js       # API cho admin
│   └── student.js     # API cho học viên
└── public/
    └── index.html     # Giao diện
```

---

## BƯỚC 1 — Tạo Google Service Account

### 1.1 Tạo project trên Google Cloud
1. Truy cập https://console.cloud.google.com
2. Nhấn **"Select a project"** → **"New Project"**
3. Đặt tên project (ví dụ: `homework-app`) → **Create**

### 1.2 Bật Google Sheets API
1. Vào **APIs & Services** → **Library**
2. Tìm **"Google Sheets API"** → nhấn **Enable**

### 1.3 Tạo Service Account
1. Vào **APIs & Services** → **Credentials**
2. Nhấn **"+ Create Credentials"** → **"Service Account"**
3. Đặt tên (ví dụ: `homework-bot`) → nhấn **Create and Continue** → **Done**

### 1.4 Tạo JSON Key
1. Click vào service account vừa tạo
2. Tab **Keys** → **Add Key** → **Create new key** → chọn **JSON** → **Create**
3. File JSON sẽ tự download — giữ file này cẩn thận!

### 1.5 Tạo Google Sheet & chia sẻ quyền
1. Tạo một Google Spreadsheet mới tại https://sheets.google.com
2. Copy **Spreadsheet ID** từ URL:
   ```
   https://docs.google.com/spreadsheets/d/[SPREADSHEET_ID_HERE]/edit
   ```
3. Nhấn **Share** → dán email của service account (dạng `...@...iam.gserviceaccount.com`) → chọn **Editor** → **Send**

---

## BƯỚC 2 — Cấu hình môi trường

Tạo file `.env` (copy từ `.env.example`):

```env
ADMIN_USERNAME=admin
ADMIN_PASSWORD=matkhau_manh_cua_ban

SESSION_SECRET=chuoi_ngau_nhien_rat_dai_va_phuc_tap_thay_ngay_cai_nay

GOOGLE_SHEET_ID=paste_spreadsheet_id_vao_day
GOOGLE_SERVICE_ACCOUNT_EMAIL=ten-service-account@ten-project.iam.gserviceaccount.com
GOOGLE_PRIVATE_KEY="-----BEGIN PRIVATE KEY-----\nNOI_DUNG_PRIVATE_KEY_TU_FILE_JSON\n-----END PRIVATE KEY-----\n"
```

> ⚠️ **Lấy private_key từ file JSON**: Mở file JSON đã download, copy giá trị của trường `"private_key"` (cả dòng `-----BEGIN...` đến `-----END...`).

---

## BƯỚC 3 — Deploy lên Render

### 3.1 Đẩy code lên GitHub
```bash
git init
git add .
git commit -m "Initial commit"
git branch -M main
git remote add origin https://github.com/username/homework-app.git
git push -u origin main
```

### 3.2 Tạo Web Service trên Render
1. Đăng ký/đăng nhập tại https://render.com
2. Nhấn **"New"** → **"Web Service"**
3. Kết nối với GitHub repo vừa tạo
4. Cấu hình:
   - **Name**: `homework-app`
   - **Runtime**: `Node`
   - **Build Command**: `npm install`
   - **Start Command**: `node server.js`
   - **Plan**: Free

### 3.3 Thêm Environment Variables trên Render
Vào tab **Environment** → thêm từng biến:

| Key | Value |
|-----|-------|
| `ADMIN_USERNAME` | `admin` |
| `ADMIN_PASSWORD` | mật khẩu của bạn |
| `SESSION_SECRET` | chuỗi ngẫu nhiên dài |
| `GOOGLE_SHEET_ID` | ID spreadsheet |
| `GOOGLE_SERVICE_ACCOUNT_EMAIL` | email service account |
| `GOOGLE_PRIVATE_KEY` | private key (cả `-----BEGIN...-----END...`) |

> 💡 Với `GOOGLE_PRIVATE_KEY`: dán nguyên chuỗi, **không cần escape** `\n` — Render tự xử lý.

### 3.4 Deploy
Nhấn **"Create Web Service"** → đợi build xong (~2-3 phút) → app live!

---

## BƯỚC 4 — Sử dụng app

### Admin (đăng nhập tại tab Admin):
1. Vào tab **Admin** → đăng nhập bằng username/password đã đặt
2. Thêm **học viên** (danh sách chọn cho học viên)
3. Thêm **nhiệm vụ** (N1, N2, N3... theo thứ tự)
4. Nhấn **"Sync Google Sheets"** để đồng bộ thủ công (tự động sync khi có bài nộp)
5. Xem toàn bộ bài nộp trong bảng phía dưới

### Học viên (không cần đăng nhập):
1. Vào tab **Nộp bài**
2. Chọn tên từ dropdown
3. Điền link bài làm vào các nhiệm vụ
4. Nhấn **"Gửi bài tập"** → tự động sync lên Google Sheets

### Báo cáo:
- Vào tab **Báo cáo** để xem tiến độ nộp bài của tất cả học viên

---

## Lưu ý

- **SQLite database** (`data.db`) lưu trên server — trên Render Free, disk không persistent giữa các deploy. Nếu cần giữ dữ liệu lâu dài, nâng cấp plan hoặc dùng Render Disk.
- **Google Sheets** là bản sao chính để admin theo dõi và không bị mất dữ liệu.
- Mỗi lần học viên nộp bài, Google Sheets tự động cập nhật.
