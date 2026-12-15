# Tests

Chạy `pnpm test` để chạy toàn bộ `tests/**/*.test.mjs`, kể cả trong thư mục con.

- `annotations`, `auth`, `cases`, `findings`, `images`: quy tắc và luồng của từng chức năng.
- `client`: HTTP client, query cache và prefetch.
- `imports`, `persistence`, `shared`: nạp dữ liệu, lưu trữ và parser dùng chung.
- `architecture`: ranh giới phụ thuộc, cấu trúc thư mục và vòng lặp import.
- `fixtures`, `helpers`: dữ liệu mẫu và công cụ nạp source cho test.

Test dùng dữ liệu trong repo, bộ nhớ, mock hoặc thư mục tạm; không cần database hay dịch vụ ngoài.
