# Cấu trúc ứng dụng

ViX-Ray là một modular monolith trong một context: rà soát và annotate phim X-quang. Login, ca chụp, đánh giá và gợi ý model cùng triển khai trong một ứng dụng Next.js.

| Phần             | Trách nhiệm                                                                                                   |
| ---------------- | ------------------------------------------------------------------------------------------------------------- |
| `src/domain`     | Quy tắc bbox, chuyển trạng thái review, snapshot, consensus và thống kê; không phụ thuộc UI hoặc database     |
| `src/shared`     | Chuẩn hóa dữ liệu dùng chung giữa ứng dụng và script import                                                   |
| `src/server`     | Các module theo chức năng; service điều phối nghiệp vụ, repository thực hiện truy vấn, adapter JSON cho local |
| `src/app/api`    | Xác thực phiên, kiểm tra đầu vào và chuyển yêu cầu đến service                                                |
| `src/client`     | Gọi HTTP API, mã hóa tham số và chuẩn hóa lỗi; không phụ thuộc React hoặc persistence                         |
| `src/hooks`      | Tương tác, query cache, optimistic update và rollback                                                         |
| `src/components` | Server Component ghép trang/nạp dữ liệu; Client Component hiển thị và xử lý tương tác                         |

## Domain, tiện ích và test

```text
src/domain/
├── auth/           # Chuẩn hóa tên và định danh bác sĩ
├── annotations/    # Hình học bbox, kéo/resize, lịch sử khung
├── cases/          # Thống kê và điều kiện xác nhận ca
├── findings/       # Nhãn, patch, review, snapshot và consensus
├── images/         # Histogram 8-bit, mức đen/trắng và LUT gamma
└── inferences/     # Lọc model và quy tắc hiển thị gợi ý

src/lib/
├── types/          # Kiểu dữ liệu auth, geometry, findings, cases, inferences, API
├── canvas/         # Kiểu chọn khung, công cụ và theme màu
├── browser/        # Ranh giới phím tắt và control bàn phím
├── csv/            # Xuất finding ra CSV
├── images/         # URL ảnh/CDN
└── format/         # Định dạng số và confidence

tests/
├── architecture/   # Cấu trúc thư mục, hướng phụ thuộc, vòng lặp import
├── annotations/    # Bbox và lịch sử khung
├── auth/           # Định danh, đăng nhập, phiên và storage bác sĩ
├── cases/          # Danh sách, thống kê và xác nhận ca
├── findings/       # Review, snapshot, service và persistence finding
├── client/         # HTTP client, cache và prefetch
├── images/         # Phục vụ ảnh
├── imports/        # Seed CSV, import model và đồng bộ ảnh
├── persistence/    # Local store và mapper
├── shared/         # Parser dùng chung
├── fixtures/       # Dữ liệu test
└── helpers/        # Công cụ nạp source
```

Import trực tiếp module cần dùng, không có barrel gom toàn bộ domain hay kiểu dữ liệu. `lib/types` chỉ phụ thuộc các module kiểu dữ liệu khác. Kiểu hình học, model và payload API có nơi riêng; không lặp lại khai báo trong component/service.

`pnpm test` dùng glob `tests/**/*.test.mjs` để chạy toàn bộ test trong thư mục con. Test kiến trúc bảo vệ cấu trúc này và kiểm tra CSS trong domain theo đệ quy. Fixture và helper dùng chung được tách khỏi các test chức năng.

## UI và client

```text
src/components/
├── auth/           # Login và nền trang đăng nhập
├── workstation/    # Ghép màn hình, header, tiến độ, phím tắt
├── canvas/         # Ảnh, overlay, công cụ vẽ, model
├── findings/       # Finding, nhận xét, chỉnh sửa
├── sidebar/        # Danh sách ca
├── ui/             # Control dùng chung, TextField, resize divider
└── providers/      # QueryClient và hỗ trợ trình duyệt

src/hooks/
├── canvas/         # Viewport, preview khi kéo, lịch sử bbox
├── queries/        # Query options, cache, optimistic update, rollback
├── workstation/    # Điều hướng và thao tác nghiệp vụ trên màn hình
└── ui/             # Theme, toolbar, hỗ trợ native overlay
```

Luồng trình duyệt: **component → hook/client API → HTTP**. `src/client` tập trung request/response và lỗi API. Component không gọi `fetch` trực tiếp; hooks không phụ thuộc component hoặc persistence. `lib` chứa kiểu dữ liệu và tiện ích nhỏ dùng chung.

Preview di chuyển/resize bbox nằm trong state của canvas; query cache chỉ cập nhật khi thả chuột. Undo/Redo lưu cả tọa độ và confidence, không làm lệch điểm số khi xóa hoặc dùng khung AI. Các ô nhập dùng chung `TextField` (có density compact cho tìm kiếm); textarea có nhiều dòng, cuộn và cỡ chữ phù hợp màn hình. `SelectField` dùng cho chọn nhãn finding; `FilterBadge` dùng chung cho bốn trạng thái ca ở sidebar trái và các bộ lọc finding bên phải. Các nút chỉ có biểu tượng dùng `IconButton`, hỗ trợ kích thước, tone và dạng ghost; giữ nguyên thuộc tính native, ref và tên truy cập. Tiến độ ở header và từng ca dùng `ReviewProgress` với dạng summary/bar. Sidebar ghép các control này cùng `CaseListItem`, không tự viết lại control và thanh tiến độ.

## Server

```text
src/server/
├── auth/
│   ├── auth.service.ts
│   └── persistence/doctors.repository.ts
├── cases/
│   ├── cases.service.ts
│   ├── case-verification.service.ts
│   ├── dataset-stats.cache.ts
│   └── persistence/
│       ├── cases.repository.ts
│       ├── cases.filters.ts
│       ├── case-summaries.repository.ts
│       └── dataset-stats.repository.ts
├── findings/
│   ├── findings.service.ts
│   ├── adjudication.service.ts
│   └── persistence/
│       ├── findings.repository.ts
│       └── reviews.repository.ts
├── images/
│   ├── images.service.ts
│   └── persistence/image-files.repository.ts
└── persistence/
    ├── storage.ts
    ├── postgres/mappers.ts
    └── local/
        ├── local-store.ts
        └── local-store.persistence.ts
```

`auth` quản lý danh tính và phiên; `cases` đọc danh sách/chi tiết, thống kê và điều phối xác nhận ca; `findings` cập nhật finding và lưu snapshot review. Repository nằm cạnh chức năng sử dụng nó. Phần persistence chung chỉ chứa lựa chọn storage, ánh xạ PostgreSQL và adapter JSON local. Schema và kết nối Drizzle ở `src/db`.

Luồng gọi: **API hoặc Server Component → service → domain/repository**. Service không viết SQL hoặc thao tác file. Repository chuyển dữ liệu giữa PostgreSQL và kiểu dữ liệu ứng dụng; không phụ thuộc HTTP, service hay cache Next.js. `dataset-stats.cache.ts` quản lý chính sách cache và invalidation cho API.

Các chức năng cùng một context review X-quang nên được phép dùng chung repository bằng import tường minh: xác nhận ca dùng finding/review, cập nhật finding tính lại thống kê ca. Không thêm DI container, interface cho từng hàm hoặc barrel gom mọi export.

Client chỉ gọi API; không import database hoặc server service. Domain và shared không gọi HTTP, React hoặc SQL. `tests/architecture/boundaries.test.mjs` bảo vệ các ranh giới trên và phát hiện vòng lặp import trong CI.

`WorkstationPage` là Server Component dùng chung cho `/` và `/case/[imageId]`, có `Suspense` và kiểm tra session. Khi biết mã ca, danh sách và chi tiết được tải song song. Test ranh giới client lần theo import từ các entry có `'use client'`, phù hợp với cách Next.js phân chia Server/Client Components.

Điều chỉnh ảnh chỉ áp dụng khi xem. UI có hai thanh độ sáng/tương phản 0–200% (mặc định 100%), cùng các nút Tự cân sáng, Âm bản và Đặt lại. Mức đen, mức trắng và gamma không có control riêng trên giao diện. `domain/images/levels.ts` tính histogram và LUT; `useImageLevels` quản lý mức ảnh và hủy tự cân sáng khi đổi ca, đặt lại hoặc chỉnh tay. Control dùng callback hủy riêng, không thay đổi mức ảnh để hủy request. Tự cân sáng chọn mức trắng ở ngưỡng 99,25% với quy tắc searchsorted phải, giữ mức đen 0 và gamma 1. `XrayImage.tsx` chịu trách nhiệm dựng ảnh và SVG filter sRGB; `XrayCanvas` ghép ảnh, toolbar và overlay. LUT áp dụng riêng lên ảnh, giữ nguyên overlay và file gốc. Chế độ `/api/images/[imageId]?pixels=1` trả byte ảnh qua repository để trình duyệt đọc histogram khi CDN không bật CORS; tải ảnh thông thường vẫn có thể redirect sang CDN.

API danh sách ca, chi tiết ca và export yêu cầu session trước khi đọc dữ liệu. Ảnh được phục vụ qua service/repository riêng; lỗi file thật trả 500, chỉ file không tồn tại mới trả 404.

`finding-updates.ts` dùng chung cho cập nhật optimistic, lưu local và cập nhật của reviewer trong PostgreSQL. `review-snapshots.ts` tạo snapshot cho cả đánh giá từng finding và xác nhận cả ca. Service dùng cùng quy tắc này trước khi ghi, để các cách lưu không tự triển khai nghiệp vụ khác nhau.

`viewer-summary.ts` tính tiến độ cá nhân từ snapshot của bác sĩ: vẽ/sửa là nháp, quyết định approved hoặc rejected mới tính đã đánh giá. Sửa khung, mô tả hoặc nhãn sau khi chốt sẽ mở lại nháp; ghi thêm nhận xét giữ quyết định hiện có. Một hay nhiều bbox không đủ để suy ra bác sĩ đã vẽ xong, nên bác sĩ hoàn tất cả ca bằng một thao tác.

Danh sách reviewer dùng `reviewer-cases.repository.ts`: gom review theo user trong PostgreSQL, lọc và phân trang tại database, trả một trang cùng thống kê cá nhân trong cùng câu truy vấn. Chi tiết ca và response sau ghi dùng cùng phạm vi cá nhân; dữ liệu đồng thuận vẫn lưu riêng để đối soát. Các mutation dùng chung scope và lifecycle ghi: phản hồi hoặc lỗi của lần lưu trước giữ nguyên chỉnh sửa optimistic mới đang chờ, sau hàng đợi tải lại ca hiện tại và danh sách để đối chiếu dữ liệu server. Danh sách còn tải lại khi focus cửa sổ và mỗi 30 giây.

`WorkstationModeTabs` nằm trong header của adjudicator. `ReviewProgress` hiển thị số finding đã đánh giá trên tổng số, thanh tiến độ và tỷ lệ ở hàng đầu. Hàng dưới hiển thị tổng số ảnh, số finding bất thường (gồm nghi ngờ), BBox bác sĩ và BBox AI. BBox bác sĩ thuộc reviewer đang đăng nhập; với adjudicator đây là số khung canonical; BBox AI đếm phần tử `predicted_boxes` của các model theo bộ lọc, dùng chung điều kiện model với thống kê database. Sidebar trái của reviewer và tab Xem dữ liệu có ô tìm kiếm và bốn badge Tất cả / Chưa làm / Đang làm / Hoàn tất; số ca và phân trang nằm ở chân danh sách. `ShortcutHintBar` dưới đáy canvas dùng `src/lib/canvas/shortcuts.ts` và `src/components/ui/Kbd.tsx` (tự ẩn phím ghi khi `readOnly`); `ShortcutsModal` giữ dạng danh sách cũ.

Thống kê tổng dùng `'use cache'` của Next.js: revalidate sau 10 giây, expire sau 60 giây; API ghi thành công làm hết hạn tag thống kê. Chi tiết ca và review riêng của bác sĩ không nằm trong shared server cache. Client dùng chung query options cho đọc/prefetch, prefetch ở mức ưu tiên thấp và tái sử dụng cache trong phiên.

PostgreSQL là nơi lưu dùng chung khi triển khai. JSON local phù hợp một Node process; không dùng làm storage trên Vercel. Toàn bộ `data/` là dữ liệu local, được bỏ qua bởi Git; người chạy local/import tự cung cấp file nguồn. Test tích hợp dữ liệu thật báo skip khi thiếu file, còn test dùng fixture vẫn chạy trong checkout không có `data/`. Migration database chạy riêng, không tự động chạy khi deploy.

`src/shared/cleaned-dataset.mjs` và `abnormality.mjs` là nguồn parser/chuẩn hóa nhãn dùng chung cho local storage và CLI. Script seed chỉ chèn bản ghi còn thiếu; không drop bảng hoặc ghi đè nhãn, bbox, nhận xét và thống kê đã lưu. Schema cũ cần migration riêng trước khi nạp.

Lệnh import model dùng `scripts/lib/inference-sync-options.mjs` để phân tích tham số CLI. `inference-sources.mjs` quản lý đường dẫn và đọc staging gốc cùng file `_orientation.json` riêng cho từng model. `inference-source-preparation.mjs` chọn nguồn orientation, lọc phạm vi ca và kiểm tra số lượng; `inference-results.mjs` chuẩn hóa và đối chiếu finding. Hai module chuẩn bị này là hàm thuần, không đọc file hoặc database. Ảnh có trong file orientation dùng toàn bộ kết quả orientation; những ảnh khác dùng staging gốc. Hai file nguồn không bị sửa khi import. Batch và phiên bản được kiểm tra trực tiếp từ bản ghi, không dùng file metadata `inference_runs`. Tất cả nguồn được kiểm tra trước khi `inference-import.repository.mjs` thay thế dự đoán của model trong PostgreSQL bằng transaction. Staging gốc giữ dữ liệu cũ; bảng database chỉ lưu kết quả được chọn để hiển thị.

Repository đọc `cases` và `reference_findings` trong cùng snapshot chỉ đọc. Loader nhận tập `caseImageIds` từ bảng `cases` để loại kết quả của ca không còn tồn tại, có thống kê riêng. Không suy ra ca bị xóa chỉ vì thiếu reference finding; ID/nội dung không khớp hoặc finding bình thường trong ca đang còn vẫn chặn import. `--dry-run` thực hiện đầy đủ bước chuẩn bị rồi in thống kê, bỏ qua cả cleanup lẫn ghi dự đoán. Test trong `tests/architecture/import-boundaries.test.mjs` bảo vệ ranh giới giữa CLI, quy tắc dữ liệu và IO.

Adjudicator dùng lại `XrayCanvas`, `FindingsPanel`, `FindingCard` và các control qua chế độ `readOnly`; thao tác xem, vẽ và duyệt không có canvas riêng. `ModelVisibilityControls` đặt các lớp khung ở bên phải. Bật/tắt khung bác sĩ độc lập với từng model. Ẩn toàn bộ vẫn giữ lựa chọn từng lớp. Đổi reviewer giữ nguyên lựa chọn, còn bắt đầu vẽ hoặc áp dụng gợi ý sẽ bật lại khung bác sĩ. `AdjudicationPanel` điều phối chọn reviewer và chấp nhận. Endpoint `/api/findings/[id]/adjudicate` nhận action accept/reject, reviewerId, reviewUpdatedAt và danh sách `peers` gồm định danh và phiên bản của các bác sĩ cùng ý kiến. Server tự nhóm lại các snapshot đã lưu, kiểm tra quyền và trả 409 nếu nhóm hoặc phiên bản đã thay đổi. Snapshot gốc của reviewer được giữ nguyên. Các service ghi annotation/xác nhận ca từ chối role adjudicator.

Preview adjudicator được chọn qua `domain/findings/adjudication-preview.ts`; component không tự cài lại thứ tự ưu tiên reviewer. `syncFindingMutationResult` đối chiếu detail/list cache cho cả lưu reviewer và chấp nhận của adjudicator. Ở PostgreSQL, lệnh lưu reviewer giữ nguyên các trường canonical khi bản ghi hiện tại đã `resolved`; xác nhận cả ca cũng không ghi đè trạng thái hoặc bbox đã chốt. Snapshot riêng của reviewer vẫn được lưu.

Xem [bản đồ tra cứu code](code-navigation.md) để tìm điểm bắt đầu, các contract trạng thái và component dùng chung.

Reviewer dùng cùng mutation cập nhật finding cho quyết định Không đồng ý; không có mutation xóa phần tử khỏi cache. DELETE từ client cũ được ánh xạ sang rejected của user hiện tại. Các repository không còn chức năng xóa finding dùng chung trong luồng ứng dụng. Cả JSON local và PostgreSQL giữ kết quả canonical đã resolved khi reviewer tiếp tục chỉnh/reject snapshot riêng.

Truy xuất symbol và references qua Serena theo [quy tắc công cụ](serena.md); project config và memory nằm ở `.serena`, cache bị bỏ qua. Thông tin nghiệp vụ trong tài liệu/source có ưu tiên hơn memory nếu chúng lệch nhau.

Nút Trái ý kiến ở header mở tab Duyệt đánh giá, đặt bộ lọc conflict, xóa tìm kiếm và mở finding bất đồng đầu tiên của ca đầu tiên. `review-comparison.ts` dùng chung tiêu chí cho tính đồng thuận và nhóm thẻ. Hai đánh giá đã hoàn tất phải khớp quyết định, nhãn đã chuẩn hóa, mô tả (bỏ khoảng trắng thừa, chuẩn hóa Unicode NFC) và các vùng vẽ. Thứ tự vẽ không quan trọng, mỗi khung chỉ được ghép một lần theo sai số tọa độ của `boxesEqual`. Finding bình thường không so sánh hoặc hiện số khung. IoU chỉ giúp đối chiếu trực quan khi hai bản mỗi bản có một khung khác nhau. Ghi chú riêng không làm tách nhóm và được lưu kèm tên nếu khác nhau.

`AdjudicationPanel` hiển thị một `ReviewOpinionCard` cho mỗi nhóm. Mỗi thẻ có một cặp nút duyệt chung cho các bác sĩ trong nhóm. Chọn thẻ chỉ thay đổi preview. Khi duyệt chung, `source_review_user_id` tham chiếu bản đại diện để sao chép nội dung. Các đánh giá trùng nội dung với bản chốt và không mới hơn thời điểm chốt được tính là cùng được chấp nhận. Từ chối nhóm ghi phiên bản của từng thành viên. Từ chối riêng khi chưa chốt lưu cặp reviewerId/reviewUpdatedAt trong `finding_reviews.adjudication_rejections` thuộc bản ghi của adjudicator. Khi reviewer cập nhật phiên bản mới, từ chối cũ không tự áp dụng cho phiên bản đó. Có thể chấp nhận nguồn khác hoặc chọn Không đồng ý trên nguồn đã chốt để mở lại finding. Quy tắc này áp dụng cho cả finding bình thường và bất thường đã xác nhận. Bản nháp không được duyệt. Bản approved bất thường phải có khung trước khi chấp nhận.

`adjudication.service.ts` dùng chung endpoint và lifecycle cache cho cả accept/reject. Accept ghi snapshot canonical cùng nguồn. Reject lưu từ chối theo phiên bản, giữ nội dung annotation. Khi rút quyết định đã chốt, bản ghi adjudicator trở thành draft kèm thông tin từ chối, thay thế cả quyết định cũ hơn của adjudicator khác. Trạng thái đồng thuận và xác minh được tính lại từ các reviewer, xóa finalReviewerId. Lệnh lưu reviewer không được khôi phục trạng thái resolved cũ. PostgreSQL và JSON local gọi chung các hàm domain. `pnpm db:setup-adjudicator` áp dụng cả migration nguồn review và migration metadata từ chối; không xóa review cũ.
