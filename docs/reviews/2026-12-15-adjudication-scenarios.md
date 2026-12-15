# Kiểm tra tình huống adjudicator — 15/12/2026

> Cập nhật UI sau đợt kiểm tra này: nút preview đã bỏ, bấm nội dung thẻ để xem khung. Thẻ chỉ có Chấp nhận / Không đồng ý; một bản accepted thì các bản khác bị đánh dấu rejected bởi admin. Các quy tắc giữ review gốc và chỉ một nguồn cuối cùng vẫn áp dụng.

Phạm vi: hai reviewer, hàng đợi admin, xem annotation và chọn nguồn kết quả theo từng finding. Đợt này bổ sung test, giữ nguyên hành vi ứng dụng.

## Kết quả theo tình huống

| Reviewer A / B | Trạng thái trước admin duyệt | Hành vi hiện tại |
| --- | --- | --- |
| Cùng xác nhận, cùng mô tả, nhãn và danh sách bbox | `agreed` | Vẫn ở Cần duyệt; admin chọn một nguồn |
| Cùng xác nhận nhưng khác tọa độ hoặc số bbox | `conflict` | Admin xem từng bản rồi chọn một nguồn |
| Cùng xác nhận nhưng khác mô tả hoặc nhãn | `conflict` | Admin chọn bản phù hợp |
| Một xác nhận, một Không đồng ý | `conflict` | Có thể chọn một trong hai quyết định đã hoàn tất |
| Cả hai Không đồng ý với snapshot giống nhau | `agreed` | Admin chọn một bản; kết quả giữ quyết định rejected |
| Một hoàn tất, một nháp | `partial` | Hiện đã cho duyệt bản hoàn tất; không phải chờ đủ hai người |
| Cả hai nháp | `pending` | Không có nút chấp nhận khả dụng; không vào hàng đợi Cần duyệt |

Giao diện hiện hai thẻ reviewer cho các tình huống trên. Chọn thẻ để xem annotation tương ứng trên canvas; finding conflict có badge chọn RF mang màu cảnh báo. Trạng thái agreed chưa phải resolved bởi admin.

## Một nguồn cho mỗi finding

- Khi A được chọn, chỉ thẻ A có dấu Đã chấp nhận.
- Chấp nhận B sau đó thay nguồn A bằng B, kể cả hai snapshot giống hệt nhau. Không gộp bbox hai người.
- Bản review gốc của A/B được giữ nguyên. Finding khác có thể chọn reviewer khác.
- Chỉ sau khi mọi finding trong ca đều resolved, ca mới vào bộ lọc Đã duyệt. Một ca còn finding có review hoàn tất chưa chốt vẫn ở Cần duyệt.

## Giới hạn đã xác nhận của phép so sánh

`evaluateFindingConsensus` hiện so quyết định, mô tả và nhãn sau trim, cùng danh sách bbox theo thứ tự. Tọa độ có sai số cho phép 0.0002 trong hệ tọa độ chuẩn hóa.

- Cùng các bbox nhưng đổi thứ tự trong danh sách hiện bị đánh conflict. Đây là giới hạn của thuật toán hiện tại, không phải khác biệt annotation thực sự. Đợt kiểm tra này chưa đổi thuật toán hoặc trạng thái review đã lưu.
- Note khác nhau không làm đổi trạng thái đồng thuận. Khi admin duyệt, note của nguồn được chọn vẫn được sao chép.

## Xác minh

- `pnpm test`: 124 test đạt. Test mới: [adjudication-scenarios.test.mjs](../../tests/findings/adjudication-scenarios.test.mjs), bao gồm chuyển A → B, giữ finding khác trong cache và render đúng một thẻ accepted khi snapshot giống nhau.
- Lint và kiểm tra whitespace đạt. Không thay đổi code production trong đợt này.
- Playwright chạy giao diện thật với API annotation giả lập: cùng xác nhận, khác bbox, quyết định trái nhau, cùng từ chối, nháp, đổi A → B và số thẻ accepted. Năm thao tác duyệt được chặn/giả lập ở browser, không ghi annotation thật.
- SQL hàng đợi được thực thi trên bảng tạm PostgreSQL, dùng câu truy vấn sinh từ repository: `agreed`, `conflict`, `partial` vào Cần duyệt; `resolved` vào Đã duyệt; nháp và review của adjudicator không vào Cần duyệt. Bảng tạm tự xóa khi commit; không sửa bảng ứng dụng.

Chạy lại bộ hồi quy bằng `pnpm test` hoặc `node --test tests/findings/adjudication-scenarios.test.mjs`. Browser/SQL probes và ảnh kiểm tra nằm trong `.artifacts` trên máy kiểm tra, không được commit và không phải dữ liệu mẫu trong DB ứng dụng.
