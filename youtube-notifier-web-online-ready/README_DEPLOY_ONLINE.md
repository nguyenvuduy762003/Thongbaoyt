# Deploy thành web online

## Cách dễ nhất: Render

### Bước 1: Đưa source lên GitHub

1. Tạo tài khoản GitHub nếu chưa có.
2. Tạo repository mới, ví dụ: `youtube-telegram-notifier`.
3. Upload toàn bộ source trong thư mục này lên repository.

Không upload file `.env` nếu có token thật.

### Bước 2: Tạo Web Service trên Render

1. Vào Render Dashboard.
2. Chọn **New**.
3. Chọn **Web Service**.
4. Connect repository GitHub vừa upload.
5. Cấu hình:

```text
Build Command: npm install
Start Command: npm start
```

Render sẽ tự cung cấp biến `PORT`, code đã đọc `process.env.PORT` nên chạy được.

### Bước 3: Thêm Environment Variables

Trong phần Environment của Render, thêm:

```text
ADMIN_KEY=ma-quan-tri-cua-ban
CHECK_INTERVAL_CRON=*/1 * * * *
```

`ADMIN_KEY` nên dài và khó đoán.

### Bước 4: Deploy

Bấm **Deploy Web Service**.

Sau khi deploy xong, Render sẽ cấp link dạng:

```text
https://ten-app.onrender.com
```

Mở link đó là thấy giao diện web.

## Sau khi web online

1. Mở link web.
2. Nhập `ADMIN_KEY`.
3. Nhập Telegram Bot Token.
4. Nhập Telegram Chat ID.
5. Thêm kênh YouTube.
6. Bấm **Lưu cấu hình**.
7. Bấm **Gửi test**.

## Gắn domain riêng

Trong Render, vào phần **Settings** hoặc **Custom Domains**, thêm domain của bạn.

Sau đó vào nơi mua domain, thêm DNS theo hướng dẫn Render.

Ví dụ bạn có domain:

```text
thongbaoyoutube.tenmiencuaban.com
```

Bạn có thể trỏ về web đã deploy.

## Lưu ý quan trọng

Bản hiện tại lưu cấu hình vào file `data/config.json`.
Trên một số hosting, dữ liệu file có thể mất khi redeploy hoặc restart.

Nếu muốn chạy lâu dài nghiêm túc, nên nâng cấp sang database như:

- PostgreSQL
- MongoDB
- Redis
- SQLite gắn persistent disk

Bản này phù hợp để chạy demo hoặc chạy trên VPS/hosting có ổ lưu bền.
