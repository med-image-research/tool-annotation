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

Mở **[localhost:3000](http://localhost:3000)**. Dữ liệu gốc nằm trong `data/vix-ray_cleaned_5400.csv`; khi chưa có `DATABASE_URL`, thay đổi được lưu vào các file `data/*-store.json`.

Dữ liệu trong `data/` được giữ riêng trên máy và không nằm trong Git. Sau khi clone, tự cung cấp `data/vix-ray_cleaned_5400.csv` cùng các file staging/orientation nếu cần chạy local hoặc import. Bản triển khai dùng PostgreSQL cần cấu hình `DATABASE_URL` và nguồn ảnh. Test tích hợp dữ liệu thật chỉ chạy khi đủ file local; unit test vẫn chạy trên CI không có `data/`.

## Sử dụng

1. Nhập **tên hoặc biệt danh**. Nếu tên đã tồn tại, chọn **Tiếp tục** để mở lại đánh giá hoặc **Dùng tên khác** nếu trùng người.
2. Chọn finding, tick model trên thanh ảnh để xem khung gợi ý.
3. Bấm **Dùng khung** hoặc **Vẽ khung**, rồi chỉnh trực tiếp trên ảnh.
4. Thay đổi tự lưu nháp. Vẽ đủ các vùng tổn thương rồi bấm **Hoàn tất ca & Sang ca tiếp** hoặc **Ctrl+Enter** để xác nhận một lần cho cả ca. Vẽ một hay nhiều khung đều chưa tự xác nhận; sửa khung, nội dung hoặc nhãn sau khi đã xác nhận sẽ mở lại bản nháp. Nếu mô tả/nhãn sai, sửa trực tiếp tại finding hoặc chọn **Không đồng ý**. Quyết định này chỉ thuộc review cá nhân, giữ nguyên finding gốc và đánh giá của người khác.

Sidebar hiển thị tiến độ riêng của tên đang đăng nhập: **Chưa làm / Đang làm / Hoàn tất**, số finding đã đánh giá và số khung bác sĩ đã lưu. Quyết định **Không đồng ý** cũng tính là đã đánh giá. Số khung AI không được dùng để tính tiến độ. Danh sách cập nhật sau khi lưu, khi quay lại cửa sổ và mỗi 30 giây; có nút cập nhật thủ công.

Khung bác sĩ: **vàng cam, nét liền**. CURE: tím, nét đứt · MedGrounder: cyan, nét chấm · RadVLM: xanh lá, nét đôi.

Mở **Điều chỉnh ảnh** trên thanh công cụ: bấm **Tự cân sáng**, rồi tinh chỉnh bằng hai thanh **Độ sáng** và **Tương phản** (0–200%, mặc định 100%). Có nút **Âm bản** và **Đặt lại** để trở về hiển thị ban đầu. Tự cân sáng chọn mức trắng từ histogram ảnh 8-bit, bỏ qua 0,75% điểm sáng nhất. Các điều chỉnh chỉ dùng khi xem, không ghi đè ảnh hoặc khung vẽ.

> Đăng nhập bằng tên chỉ dùng để ghi nhận đóng góp, **không xác minh danh tính**. Tên giống nhau sau khi chuẩn hóa chữ hoa/thường và khoảng trắng dùng chung hồ sơ; hãy dùng biệt danh riêng nếu trùng người.

**Phím tắt:** `B` vẽ · `V` chọn · `↑/↓` đổi finding · `Ctrl+Z/Y` hoàn tác/làm lại · `Ctrl+Enter` xác nhận ca · `?` xem đầy đủ.

## Adjudicator

Chạy `pnpm db:setup-adjudicator` sau khi cấu hình PostgreSQL để thêm các cột lưu quyết định duyệt và tạo (hoặc cập nhật) tài khoản **admin** với role **adjudicator**. Lệnh chạy lại được, giữ nguyên annotation và các tài khoản khác.

Đăng nhập bằng tên **admin**, chọn **Tiếp tục**. Có hai tab:

- **Xem dữ liệu:** dùng chung canvas và thẻ finding với reviewer, chỉ đọc. Có thể chọn khung, bật model, phóng to và kéo ảnh; không có thao tác vẽ, sửa, nhận xét hay xác nhận.
- **Duyệt đánh giá:** mỗi thẻ reviewer có hai nút **Chấp nhận / Không đồng ý**. Bấm vào nội dung thẻ để xem bbox, hoặc chấp nhận ngay. Chấp nhận một bản tự đánh dấu các bản còn lại là Không đồng ý; chọn bản khác sẽ thay bản được chấp nhận trước đó. Có thể từ chối từng bản trước khi chọn, quyết định được lưu lại và không đổi ý kiến gốc của reviewer. Lọc ca **Cần duyệt / Đã duyệt / Tất cả**, chọn finding rồi xem annotation, nhãn và nhận xét của từng reviewer. Chỉ chấp nhận đánh giá đã hoàn tất; bản nháp chỉ được xem. Nếu reviewer thay đổi bản đang xem, cần xem lại trước khi duyệt. Kết quả chốt sao chép bản đã lưu và ghi nhận reviewer nguồn, giữ nguyên đánh giá riêng của mọi reviewer. Chấp nhận ý kiến **Không đồng ý** giữ nguyên quyết định đó.

Quyền ghi được kiểm tra ở service/API: adjudicator dùng endpoint duyệt riêng, không chỉnh annotation hay xác nhận cả ca qua API reviewer.

## Database & kiểm tra

Đặt `DATABASE_URL` trong `.env.local` hoặc môi trường triển khai để dùng PostgreSQL.

| Lệnh                       | Chức năng                                                                                  |
| -------------------------- | ------------------------------------------------------------------------------------------ |
| `pnpm db:sync`             | Nạp ca/finding còn thiếu từ CSV; giữ nguyên đánh giá đã có                                 |
| `pnpm db:setup-adjudicator`| Đảm bảo cột duyệt đánh giá tồn tại và tạo/cập nhật tài khoản **admin** (`adjudicator`)     |
| `pnpm db:sync-inferences`  | Đồng bộ dự đoán của CURE, MedGrounder, RadVLM từ `data/` (hỗ trợ `-- --model <ModelName>`) |

Import giữ nguyên các file `model_inferences_staging_*.json` gốc. Với mỗi model, ảnh có trong `model_inferences_staging_*_orientation.json` được lấy toàn bộ kết quả từ file orientation; các ảnh còn lại dùng staging gốc. Mỗi finding chỉ nhập một kết quả cho mỗi model. Import kiểm tra finding, batch và phiên bản trực tiếp từ dữ liệu staging, không cần file `inference_runs_*.jsonl`.

Chỉ nhập kết quả của các ca còn trong bảng `cases`; kết quả của ca đã xóa được bỏ qua và thống kê bằng `missingCaseRows`/`missingCaseImages`, không sửa staging hay tạo lại ca. Finding không khớp trong ca đang tồn tại vẫn làm import dừng trước khi ghi. Chạy `pnpm db:sync-inferences --dry-run` để kiểm tra với database hiện tại mà không ghi dữ liệu.

`pnpm db:reset-reviews` chỉ xem trước phạm vi xóa. Thêm `-- --apply` để sao lưu review/finding/ca bị ảnh hưởng vào `.artifacts/db-backups/`, xóa review và khôi phục annotation gốc trong một transaction; giữ nguyên tên bác sĩ, ảnh và dự đoán AI.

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

## Truy xuất code bằng MCP

Repo có cấu hình Serena TypeScript và hướng dẫn sử dụng tự động trong `AGENTS.md`. Xem [thiết lập và cách kiểm tra Serena](docs/serena.md), [bản đồ code](docs/code-navigation.md). Cấu hình MCP và hook trên máy cá nhân nằm ngoài Git; mở phiên Codex mới sau khi cài để nạp công cụ.
