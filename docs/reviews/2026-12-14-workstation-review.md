# Rà soát workstation — 14/12/2026

Áp dụng [Modern Web Guidance](../../.agents/skills/modern-web-guidance/SKILL.md) cho toolbar, điều hướng bàn phím và giảm chi tiết thừa.

## Thay đổi

- Xóa `user1/user2` và 3 review mẫu; tính lại trạng thái ca bị ảnh hưởng. Giữ 5.400 ca, 42.602 finding, review thật và dự đoán của ba model.
- Bỏ “Đã lưu”; giữ báo đang lưu/lỗi lưu. Thanh tiến độ trở lại header trên màn hình laptop.
- Thanh công cụ ảnh còn 74px, giảm từ khoảng 104px; nút vẽ 36px nằm bên phải. Bỏ chữ “Khung AI” và số khung trên bộ chọn model.
- Bên phải chỉ hiển thị confidence ở dòng model; bỏ tổng bbox trên tiêu đề. Finding bất thường không còn nút xác nhận/không đồng ý riêng, xác nhận chung cuối ca.
- Tách `ReviewProgress` và điều hướng toolbar. Giữ domain độc lập với UI/database; thêm test ranh giới import.
- Xác nhận ca kiểm tra khung của chính bác sĩ ở server, dùng cùng quy tắc cho PostgreSQL và JSON local. Review và trạng thái finding được ghi trong một database batch transaction.
- Thêm CI lint/typecheck/test/build và CD Vercel sau CI. Typecheck tự sinh route types, không cần chạy dev/build trước.

## Kiểm tra

- 49 test đạt, gồm lưu local không đổi khi xác nhận thiếu khung và kiểm tra ranh giới kiến trúc.
- Lint, typecheck và production build đạt. Typecheck/build cũng đạt trong thư mục sạch, không có `.env` hoặc generated types/build cache cũ; `actionlint` không báo lỗi workflow. Git diff không có lỗi whitespace.
- Playwright MCP kiểm tra 1024×768, 1280×720, 1366×768, 1440×1000: tiến độ hiển thị, không tràn ngang.
- MCP kiểm tra tick model, đổi finding chỉ còn khung tương ứng, dùng khung rồi xác nhận cuối ca, thiếu khung không chuyển ca, Home/End trong toolbar và Space/Escape ở popup chỉnh ảnh.
- Axe WCAG A/AA: không phát hiện vi phạm tự động ở workstation sáng/tối được kiểm tra.
- API xác nhận thiếu bbox trả 422 kèm finding cần sửa; không tạo review. Các thao tác annotate trong MCP dùng phản hồi giả lập; hồ sơ audit không có review đã được xóa.

CD chưa được kích hoạt trên GitHub/Vercel: cần cấu hình secrets và variable theo README. Kiểm tra trình duyệt và test tự động không thay thế đánh giá usability trực tiếp với bác sĩ.
