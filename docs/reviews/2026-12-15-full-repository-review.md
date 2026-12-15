# Rà soát toàn repo — 15/12/2026

Đọc source local qua MCP Filesystem; kiểm tra ứng dụng production qua Playwright MCP; xác minh commit CI qua GitHub MCP. Phạm vi gồm `src/app`, `components`, `hooks`, `client`, `domain`, `lib`, `shared`, `server`, `db`, script import/upload, SQL và workflow. Rà toàn bộ quan hệ import bằng AST và đọc kỹ các luồng tương tác/lưu dữ liệu. Đối chiếu UI với Modern Web Guidance và tài liệu Next.js cài trong repo.

## Đã sửa

- Chia component thành `auth`, `workstation`, `canvas`, `findings`, `sidebar`, `ui`, `providers`; hooks thành `canvas`, `queries`, `workstation`, `ui`. Cập nhật import, route và test.
- Tổ chức tiếp `domain` theo nghiệp vụ, `lib` theo nhóm tiện ích và `tests` theo chức năng. Tách 21 kiểu dữ liệu thành 6 module; cập nhật cả import JSDoc và lệnh test đệ quy, thêm kiểm tra cấu trúc thư mục/ranh giới kiểu dữ liệu.
- Tập trung HTTP trình duyệt vào `src/client`; giữ mã trạng thái và thông báo lỗi API, xử lý được response lỗi không phải JSON. Component không gọi `fetch` trực tiếp.
- Chuyển CSS badge khỏi domain sang UI. Dùng chung parser CSV/chuẩn hóa nhãn giữa ứng dụng và CLI; dùng chung `TextField` cho tên, nhận xét và chỉnh sửa finding.
- API danh sách ca, chi tiết ca và export kiểm tra session trước khi đọc dữ liệu. Không trả review khi thiếu phiên.
- Tách đọc file ảnh khỏi route. Chỉ bỏ qua lỗi không tìm thấy file; lỗi I/O khác được báo đúng, không biến thành 404.
- Preview kéo/resize bbox chỉ cập nhật canvas; thả chuột mới cập nhật cache/lưu. Hủy kéo không gửi PATCH. Undo/Redo lưu cả tọa độ và confidence. Dọn listener resize khi component unmount.
- Seed database chỉ thêm ca/finding chưa có; bỏ nhánh drop bảng và upsert ghi đè nhãn/thống kê. Schema cũ bị từ chối trước khi thay đổi. Không chạy script này lên database trong đợt rà soát.
- Sidebar vẫn mặc định 395px; ba tab nằm cùng hàng. Nhận xét desktop 14px, viền 1px, bốn dòng và cuộn. Tăng vùng bấm nút xóa khung lên tối thiểu 24px, đặt tên rõ từng khung.
- Sửa SHA không tồn tại của `pnpm/action-setup` thành [commit v6 đã xác minh](https://github.com/pnpm/action-setup/commit/73e46992e05b19abd31f2f3c20e0e7370d762115). Bật kiểm tra biến và tham số không dùng trong TypeScript.

## Kết quả kiểm tra

- Lint, typecheck, 87 test, production build và `git diff --check` đạt.
- Test ranh giới bảo vệ domain/shared, client API, hooks, utilities, service/repository, API transport và vòng lặp import.
- Parser đọc đủ 5.400 ca; ID finding không trùng và tổng finding khớp thống kê ca. Script seed được kiểm thử bằng SQL stub, không thực thi lên database thật.
- MCP xác nhận API riêng tư trả 401 khi thiếu phiên; đăng nhập, ảnh, chi tiết ca và export có phiên hoạt động. Ảnh ID không hợp lệ trả 400, không tìm thấy trả 404.
- MCP xác nhận model opt-in, chỉ hiện khung của finding đang chọn; lưu nhận xét nhiều dòng; thử lại sau lỗi mạng; preview/hủy kéo; một PATCH khi thả chuột; Undo/Redo giữ confidence; dialog phím tắt và Back hoạt động.
- Prefetch được tái sử dụng, không gửi lại request chi tiết khi chuyển sang ca đã prefetch trong lần kiểm tra. Ảnh vẫn vừa khung sau resize; kiểm tra layout ở 1440, 1280 và 1024px.
- Axe trên giao diện sáng và tối không có vi phạm WCAG A/AA được công cụ phát hiện trong các trạng thái đã kiểm tra. Không thấy page error trong các luồng MCP trên.

PATCH tương tác được mock để không ghi review thật; tài khoản audit được dọn riêng. Kết quả lint/typecheck/test/build ở đây được kiểm tra local; trạng thái workflow sau khi push được báo riêng. Các kiểm tra này không thay thế việc dùng thử với bác sĩ; JSON local vẫn chỉ phù hợp một Node process.
