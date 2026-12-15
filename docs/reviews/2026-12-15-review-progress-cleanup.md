# Rà soát tiến độ review và workstation — 15/12/2026

## Phạm vi

Rà các thay đổi của luồng review cá nhân, sidebar, thống kê, component dùng chung, query cache và CLI làm sạch review trước khi commit.

## Các điểm đã xử lý

- Bỏ nhãn số lượng đã đánh giá cạnh thanh tiến độ; giữ số finding, bất thường, BBox bác sĩ và BBox AI căn giữa. Sidebar dùng bốn badge trạng thái, không tăng phần header để chứa thống kê.
- Dùng lại `TextField`, `IconButton`, `ReviewProgress`; dùng chung `FilterBadge` giữa hai sidebar. `SelectField` giữ phần chọn nhãn finding. Component nhận callback/props native và không truy cập persistence.
- Thống nhất tiến độ cá nhân qua `deriveViewerCaseSummary` cho đọc chi tiết, lưu local, phản hồi mutation và optimistic cache. Danh sách PostgreSQL lọc review theo user, gom thống kê và phân trang tại DB. BBox AI đếm dữ liệu dự đoán thật, áp dụng cùng điều kiện model với các truy vấn sẵn có.
- Thao tác vẽ/sửa lưu nháp; xác nhận ca mới hoàn tất. Bỏ nhánh dư và tham số không còn dùng trong chuyển trạng thái review. Dùng tên `completed` cho số finding đã đánh giá, bao gồm đồng ý và không đồng ý.
- Tái hiện và sửa lỗi phản hồi hoặc rollback của lần lưu trước ghi đè chỉnh sửa mới đang chờ. Các mutation dùng chung key, scope và lifecycle; giữ optimistic state mới nhất rồi đối chiếu lại ca/danh sách sau khi hàng đợi kết thúc. Hai test dùng `MutationObserver` thật bảo vệ cả phản hồi thành công và lỗi.
- Giữ SQL/thao tác file ở persistence hoặc CLI; domain không phụ thuộc React, HTTP hay DB. Giữ import trực tiếp, không thêm barrel, DI container hoặc tầng trung gian không cần thiết. Bỏ lọc finding lặp trong đường đọc local.
- CLI reset mặc định chỉ xem trước, yêu cầu `--apply` để ghi; sao lưu dữ liệu bị ảnh hưởng và dùng transaction. Backup, annotation local và biến môi trường nằm ngoài Git.

## Xác minh

- `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build`: đạt; 96 test bao gồm kiểm tra ranh giới kiến trúc và vòng lặp import.
- Trình duyệt: bốn badge, tìm kiếm/xóa tìm kiếm, chọn nhãn, đóng dialog bằng native form, popover/ref và các nút header.
- Layout ở 1024/1280/1600px không tràn ngang; nhóm số liệu căn giữa ở màn hình rộng, số finding có cùng cỡ chữ với các số khác.
- Các thao tác kiểm thử trình duyệt dùng phản hồi giả lập cho yêu cầu ghi; không ghi annotation vào DB trong đợt rà soát.
