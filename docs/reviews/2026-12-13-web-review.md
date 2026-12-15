# Rà soát code và UI/UX — 13/12/2026

Áp dụng [Modern Web Guidance](../../.agents/skills/modern-web-guidance/SKILL.md), gồm các hướng dẫn về dialog, accessibility, forms, performance và xử lý IME.

## Đã sửa

- Modal phím tắt dùng `<dialog>`: focus ban đầu, đóng bằng Escape, trả focus về nút mở; phím tắt không tác động lên ca bên dưới.
- Popup chỉnh ảnh dùng native popover/command; chỉ tải polyfill khi trình duyệt thiếu hỗ trợ.
- Chặn Enter kết thúc ghi chú trong lúc bộ gõ IME đang ghép ký tự, có kiểm tra `keyCode === 229` cho trường hợp Safari.
- Bổ sung nhãn cho ô nhập và nút icon, trạng thái bộ lọc, landmarks; tăng tương phản chữ ở chế độ sáng/tối.
- Cho phép thay đổi độ rộng sidebar bằng bàn phím và tự cuộn đến finding đang chọn.
- Báo lỗi tải ca/danh sách và cho thử lại; hủy request tìm kiếm đã lỗi thời.
- Ưu tiên ảnh đang đọc; tải ảnh ca tiếp ở mức thấp và bỏ prefetch khi bật tiết kiệm dữ liệu hoặc mạng 2G.
- Hủy thao tác kéo/vẽ khi mất pointer capture; khôi phục khung trước khi kéo, không ghi nhầm dữ liệu.
- Đổi bác sĩ tạo phiên giao diện mới và xóa cache đánh giá trước đó.
- Trang đăng nhập cuộn được trên màn hình nhỏ; giữ background và border focus theo yêu cầu.

## Xác minh

- `pnpm lint`, `pnpm typecheck`, `pnpm test` (43 test), `pnpm build`: đạt.
- Modern Web Guidance scan: 91 file, 0 phát hiện. Scan chỉ kiểm tra 52 quy tắc xác định thuộc 38 guide, khoảng 20% bộ hướng dẫn; không phải chứng nhận toàn bộ code.
- Axe WCAG A/AA trên bản production: 0 vi phạm tự động ở màn hình đọc phim sáng/tối, modal, popup chỉnh ảnh và login có tên trùng.
- Playwright MCP: kiểm tra IME, phím tắt không ghi dữ liệu khi mở modal, mở popup bằng Space, resize bằng phím, khôi phục khi pointer cancel, thử lại sau lỗi 503, hủy tìm kiếm cũ và đổi bác sĩ không giữ bbox từ cache trước.
- Login 390×568: không tràn ngang, cuộn được đến nút tiếp tục/đổi tên.
- Các thao tác annotate trong audit dùng phản hồi giả lập trên trình duyệt; không ghi vào review thật. Các hồ sơ thử không có review đã được xóa; không xóa hoặc khôi phục đè lên review trong database.

Chưa đo Core Web Vitals thực địa hoặc thực hiện nghiên cứu usability với bác sĩ; kết quả trên là kiểm tra mã và các luồng trình duyệt đã nêu.
