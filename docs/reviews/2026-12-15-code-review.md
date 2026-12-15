# Rà soát code — 15/12/2026

> Ghi nhận ở thời điểm rà soát ban đầu. Cập nhật sau đó: luồng ứng dụng đã bỏ xóa finding dùng chung; DELETE cũ chỉ lưu Không đồng ý trong review cá nhân. Trạng thái kiến trúc hiện tại xem `docs/architecture.md` và `docs/code-navigation.md`.

## Đã sửa

- Tách snapshot review thành logic domain dùng chung. Dùng cùng chuyển trạng thái cho UI optimistic, JSON local và cập nhật reviewer trong PostgreSQL; bỏ tên `Optimistic` khỏi logic nghiệp vụ dùng ở server.
- Gom truy vấn review và mapping về `reviews.repository.ts`. Chuyển SQL tính lại thống kê ca sang `case-summaries.repository.ts`, bỏ phụ thuộc giữa service tìm finding và service đọc ca.
- Chuẩn hóa score và giữ một score cho mỗi bbox trong tất cả các cách cập nhật. Giữ score `null` khi không có confidence.
- Ghi annotation và review bằng một batch transaction ở nhánh adjudication; xóa finding và inference liên quan trong cùng batch.
- JSON không hợp lệ, `null`, array và trạng thái xác nhận không hợp lệ trả 400. Lỗi lấy session trong API xóa finding đi qua cùng nhánh xử lý lỗi.
- Quy tắc domain không cho reviewer tự bật final resolution bằng dữ liệu gửi lên.
- Bổ sung test repository không phụ thuộc service, shared không phụ thuộc framework/storage, không có vòng lặp import và các ca hồi quy nêu trên.

## Xác minh

- 56 test đạt, bao gồm kiểm tra lưu local và rollback cache.
- Lint, typecheck, production build và kiểm tra whitespace đều đạt.
- Playwright MCP: đọc ca qua repository mới, bộ lọc model, chuyển finding chỉ hiển thị khung tương ứng, dùng khung và xác nhận cuối ca, điều hướng toolbar bằng bàn phím.
- Bốn dạng đầu vào xác nhận ca không hợp lệ đều trả 400 qua API thật.
- Sidebar vẫn mặc định 395px; các lựa chọn UI trước đó được giữ nguyên.
- Annotate/xác nhận trong MCP dùng phản hồi giả lập; không ghi review thật và không chạy migration.

Phạm vi kiểm tra gồm source, test tự động và các luồng trình duyệt đã nêu. Chưa có load test nhiều bác sĩ ghi đồng thời trên PostgreSQL thật. JSON local chỉ dành cho một Node process; hai file JSON không tạo thành một transaction khi process dừng giữa lần ghi.
