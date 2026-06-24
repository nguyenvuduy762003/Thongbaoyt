
# Bản giao diện giống mẫu

Bản này giữ backend của công cụ YouTube → Telegram Notifier, nhưng thay giao diện theo phong cách landing page tối giản:

- Màn hình đầu có chữ “Đang kiểm tra...”
- Hero trung tâm: “Nhận thông báo Telegram ngay khi kênh YouTube ra video mới”
- Form cấu hình nằm trong card lớn
- Có trạng thái hệ thống và nhật ký
- Giao diện responsive cho điện thoại

## Chạy thử

```bash
npm install
cp .env.example .env
npm start
```

Mở:

```text
http://localhost:3000
```

Sau đó nhập `ADMIN_KEY` trong file `.env`.
