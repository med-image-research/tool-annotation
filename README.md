# ViX-Ray Verifier

Công cụ giúp bác sĩ rà soát finding, chỉnh bounding box và đánh giá gợi ý từ **CURE, MedGrounder, RadVLM** trên phim X-quang ngực.

## Chạy local

Dùng Node.js 24 và pnpm 10.

```bash
pnpm install
```

Tạo `.env.local`, cấu hình thư mục ảnh:

```env
LOCAL_IMAGES_DIR=D:/duong-dan/toi/images
```

```bash
pnpm dev
```

Mở **[localhost:3000](http://localhost:3000)**. Dữ liệu gốc nằm trong `data/ViX-Ray_Cleaned_5400.csv`; khi chưa có `DATABASE_URL`, thay đổi được lưu vào các file `data/*-store.json`.

## Sử dụng

1. Nhập **tên hoặc biệt danh**. Nếu tên đã tồn tại, chọn **Tiếp tục** để mở lại đánh giá hoặc **Dùng tên khác** nếu trùng người.
2. Chọn finding, tick model trên thanh ảnh để xem khung gợi ý.
3. Bấm **Dùng khung** hoặc **Vẽ khung**, rồi chỉnh trực tiếp trên ảnh.
4. Thay đổi tự lưu. Finding bất thường không cần xác nhận riêng; bấm **Xác nhận tất cả & Sang ca tiếp** khi xong ca. Nếu mô tả/nhãn sai, sửa trực tiếp tại finding.

Khung bác sĩ: **vàng cam, nét liền**. CURE: tím, nét đứt · MedGrounder: cyan, nét chấm · RadVLM: xanh lá, nét đôi.

> Đăng nhập bằng tên chỉ dùng để ghi nhận đóng góp, **không xác minh danh tính**. Tên giống nhau sau khi chuẩn hóa chữ hoa/thường và khoảng trắng dùng chung hồ sơ; hãy dùng biệt danh riêng nếu trùng người.

**Phím tắt:** `B` vẽ · `V` chọn · `↑/↓` đổi finding · `Ctrl+Z/Y` hoàn tác/làm lại · `Ctrl+Enter` xác nhận ca · `?` xem đầy đủ.

## Database & kiểm tra

Đặt `DATABASE_URL` trong `.env.local` hoặc môi trường triển khai để dùng PostgreSQL.

| Lệnh                              | Chức năng                                                                  |
| --------------------------------- | -------------------------------------------------------------------------- |
| `pnpm db:sync`                    | Nạp ca/finding còn thiếu từ CSV; giữ nguyên đánh giá đã có                 |
| `pnpm db:migrate-review-workflow` | Bỏ log inference, xóa tài khoản mẫu và review của chúng; giữ review thật   |
| `pnpm db:sync-inferences`         | Nạp bbox và confidence của ba model từ dữ liệu staging; không lưu log chạy |

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm build
```

## CI/CD

GitHub Actions chạy lint, typecheck, test và build trên PR/push `main`. Sau khi đạt, có thể tự triển khai Vercel:

- Thêm secrets `VERCEL_TOKEN`, `VERCEL_ORG_ID`, `VERCEL_PROJECT_ID`; đặt variable `VERCEL_DEPLOY_ENABLED=true`.
- Cấu hình `DATABASE_URL`, `AUTH_SECRET`, `IMAGE_CDN_BASE_URL` trên Vercel; tắt Git auto-deploy nếu dùng workflow để tránh deploy hai lần.

Thiếu cấu hình triển khai thì CI vẫn chạy, CD chưa bật. Xem [cấu trúc code](docs/architecture.md).
