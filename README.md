# Facebook Funnel V2

Bản mới hoàn toàn, không dùng code cũ.

## Tính năng

- Không cần mã mời
- Login/register bằng Supabase database
- Thêm nhiều Facebook Page trong dashboard
- Facebook cá nhân chỉ copy nội dung thủ công, không auto post
- Chọn nhiều ảnh cùng lúc
- 3 comment đầu tiên
- Ảnh lưu Supabase Storage, không mất khi Render restart
- Đăng ngay
- Hẹn giờ đăng

## Cài local

```bash
npm install
cp .env.example .env
npm run dev
```

Mở:

```txt
http://localhost:3000/register
```

## SQL Supabase

Mở `supabase.sql`, copy toàn bộ vào Supabase → SQL Editor → Run.

## Render

Build command:

```bash
npm install
```

Start command:

```bash
npm start
```

Environment Variables copy từ `.env.example`, nhưng thay `SUPABASE_SERVICE_ROLE_KEY` bằng key thật.

## Token Facebook dùng lâu

Trong dashboard, thêm Page bằng Page ID + Page Access Token lấy từ `/me/accounts`. Nên dùng long-lived Page token.
