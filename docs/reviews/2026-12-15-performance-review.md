# Hiệu năng và framework — 15/12/2026

Áp dụng hướng dẫn Next.js đi kèm phiên bản đang cài và [Modern Web Guidance](../../.agents/skills/modern-web-guidance/SKILL.md) về hiệu năng và ưu tiên request nền.

## Thay đổi

- Dùng chung `WorkstationPage` cho hai route; tải danh sách/chi tiết song song khi đã biết mã ca. Ca không tồn tại dùng `notFound()` của Next.js.
- Gộp số bbox và finding cần vẽ vào truy vấn danh sách, bỏ lượt truy vấn phụ thuộc sau khi lấy page IDs. Thống kê tổng dùng native `'use cache'`, có TTL và tag invalidation sau thao tác ghi. Khi cache hit, danh sách cần 2 truy vấn DB thay vì 7; cache miss cần 5.
- Chi tiết cho reviewer chỉ đọc review của chính họ; các luồng ghi/consensus vẫn đọc đủ review cần thiết. Không đưa review cá nhân vào shared cache.
- Dùng chung query options cho đọc và prefetch, giữ cùng key để không tải lại ca đã prefetch. Request nền có `priority: low`; thay đổi annotation không khởi động lại prefetch khi hai mã ca tiếp theo không đổi.
- Không cập nhật tọa độ chuột/render canvas khi chỉ rê chuột ở chế độ chọn. Panning bỏ qua phép đo tọa độ không cần thiết; thao tác vẽ/kéo khung vẫn xử lý như trước.
- Tái sử dụng `CanvasBoxLabel` cho khung bác sĩ, khung model và preview vẽ. Nhãn nguồn/finding/kích thước dùng các phần badge riêng thay cho dấu `·`; nhãn finding đang chọn cũng bỏ chấm màu thừa.

## Kết quả kiểm tra

- Đối chiếu API trước/sau ở 5 tổ hợp filter/model, mỗi tổ hợp 120 ca: danh sách, số đếm, tổng số ca, thống kê và phân trang khớp.
- 59 test, lint, typecheck và production build đạt. Có test SQL bảo toàn tham chiếu đến ca bên ngoài và test foreground dùng lại request/cache của prefetch.
- Playwright MCP trên production local: header chuyển sang mã ca đã prefetch trong mẫu đo 77ms, không gửi lại API chi tiết ca đó; Back hoạt động.
- Vẽ, kéo và undo đã chạy qua MCP với phản hồi giả lập. Tag không còn dấu `·`; sidebar vẫn 395px. Không có page error hoặc vi phạm Axe tự động ở màn hình được kiểm tra.

Đo HTTP trên dev local, bỏ request warm-up và lấy trung vị của 4 request tiếp theo:

| API                |   Trước |   Sau |
| ------------------ | ------: | ----: |
| Danh sách 120 ca   |   342ms | 183ms |
| Chi tiết VX-000001 | 208,5ms | 251ms |

Đây là mẫu đo ngắn với độ trễ mạng/DB dao động, không phải p95 hoặc Core Web Vitals thực địa. API danh sách cải thiện trong mẫu; chưa có bằng chứng API chi tiết nhanh hơn. Không ghi review thật hoặc chạy migration trong audit; hồ sơ audit được dọn sau kiểm tra.
