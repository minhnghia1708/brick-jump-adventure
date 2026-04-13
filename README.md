# Brick Jump Adventure

Game platformer retro chạy trên web bằng React + Vite.

## Sửa lỗi npm install
Bản này đã bỏ `package-lock.json` cũ và thêm `.npmrc` để dùng registry công khai của npm.

Nếu trước đó bạn đã chạy lỗi, hãy xóa thư mục `node_modules` cũ rồi cài lại:

```bash
npm install
npm run dev
```

## Chạy bản production bằng Node.js
Sau khi build xong, có thể chạy web server Node đơn giản:

```bash
npm run build
npm run start
```

Mở trình duyệt tại:

```text
http://localhost:4173
```
