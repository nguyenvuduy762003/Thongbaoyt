# YouTube → Telegram Notifier

Web này dùng để nhận thông báo Telegram khi một kênh YouTube public ra video mới.

## Chức năng

- Thêm 1 hoặc nhiều kênh YouTube
- Nhận link kênh, @handle, URL `/channel/UC...`, hoặc Channel ID
- Kiểm tra video mới theo lịch cron
- Gửi thông báo về Telegram bằng Bot API
- Có giao diện web để cấu hình, test Telegram, kiểm tra ngay

## Lưu ý an toàn

- Không yêu cầu đăng nhập YouTube
- Không lưu mật khẩu YouTube
- Telegram Bot Token là thông tin nhạy cảm, không chia sẻ public
- Nếu đưa web lên mạng, hãy đổi `ADMIN_KEY` thật dài và dùng HTTPS

## Cài đặt

Yêu cầu: Node.js 18+

```bash
npm install
cp .env.example .env
npm start
```

Mở:

```text
http://localhost:3000
```

## Tạo Telegram Bot Token

1. Mở Telegram
2. Tìm `@BotFather`
3. Gửi `/newbot`
4. Đặt tên bot
5. Copy token

## Lấy Telegram Chat ID

Cách đơn giản:

1. Nhắn một tin bất kỳ cho bot của bạn
2. Mở URL sau trên trình duyệt, thay `BOT_TOKEN` bằng token thật:

```text
https://api.telegram.org/botBOT_TOKEN/getUpdates
```

3. Tìm `"chat":{"id":...}` rồi copy số `id`

Nếu gửi vào group/channel, cần thêm bot vào group/channel trước.

## Thêm kênh YouTube

Bạn có thể dán:

```text
https://www.youtube.com/@tenkenh
```

hoặc:

```text
https://www.youtube.com/channel/UCxxxxxxxx
```

hoặc Channel ID bắt đầu bằng:

```text
UC...
```

Nếu link dạng `@handle` không resolve được, vào kênh YouTube > Share channel > Copy channel ID rồi dán ID.

## Deploy nhanh

Có thể chạy trên VPS, Render, Railway hoặc server Node.js bất kỳ.

Trên VPS:

```bash
npm install
cp .env.example .env
nano .env
npm start
```

Khuyến nghị dùng PM2:

```bash
npm install -g pm2
pm2 start server.js --name yt-telegram-notifier
pm2 save
```

## Cấu hình kiểm tra

Trong `.env`:

```text
CHECK_INTERVAL_CRON=*/1 * * * *
```

Nghĩa là kiểm tra mỗi 1 phút. Có thể đổi thành mỗi 5 phút:

```text
CHECK_INTERVAL_CRON=*/5 * * * *
```

## Cách hoạt động

- Server lấy RSS feed public của kênh YouTube
- Lấy video mới nhất
- So với video đã lưu lần trước
- Nếu khác, gửi tin nhắn Telegram
- Nếu lần đầu theo dõi kênh, chỉ lưu video mới nhất để tránh spam