# Tra cứu và thay đổi code

Đọc [architecture.md](architecture.md) để hiểu hướng phụ thuộc. Bảng này chỉ ra điểm bắt đầu theo công việc; tên hàm và import trong source là nơi kiểm chứng cuối cùng.

## Điểm bắt đầu

| Cần thay đổi | Luồng cần đọc |
| --- | --- |
| Đăng nhập và role | `src/components/auth` → `src/client/auth.api.ts` → `src/app/api/auth` → `src/server/auth/auth.service.ts` → `persistence/doctors.repository.ts` |
| Danh sách ca, bộ lọc, tiến độ | `src/components/sidebar/CaseSidebar.tsx`, `CaseListItem.tsx` → `src/hooks/queries/useCasesQueries.ts` → `src/server/cases/cases.service.ts` → `persistence/reviewer-cases.repository.ts` hoặc `cases.repository.ts` |
| Vẽ, kéo, resize bbox | `src/components/canvas/XrayCanvas.tsx` → `src/hooks/canvas`, `src/hooks/workstation/useWorkstationBoxActions.ts` → `src/domain/annotations` |
| Tự cân sáng, độ sáng và tương phản | `ImageAdjustments.tsx`, `EnhancePopover.tsx` → `src/hooks/canvas/useImageLevels.ts` → `src/domain/images/levels.ts`; `XrayImage.tsx` dựng ảnh và SVG filter; đọc pixel qua `src/client/images.api.ts` → `/api/images/[imageId]?pixels=1` |
| Lưu finding | `src/hooks/queries/useFindingMutations.ts` → `src/client/findings.api.ts` → `src/app/api/findings/[id]/route.ts` → `src/server/findings/findings.service.ts` |
| Hoàn tất ca | `src/hooks/workstation/useWorkstationReviewActions.ts` → `src/app/api/cases/[imageId]/verify/route.ts` → `src/server/cases/case-verification.service.ts` |
| Preview và duyệt reviewer | `src/components/findings/AdjudicationPanel.tsx`, `ReviewOpinionCard.tsx` → `src/domain/findings/adjudication-preview.ts`, `review-comparison.ts`, `adjudication.ts` → `src/server/findings/adjudication.service.ts` |
| Đồng bộ sau khi ghi | `src/hooks/queries/finding-cache.ts`, `useFindingMutations.ts` → `src/server/cases/persistence/case-summaries.repository.ts` |
| Schema và chuyển đổi dữ liệu | `src/db/schema.ts`, `sql/schema.sql`, `sql/migrations` → `src/server/persistence/postgres/mappers.ts`; lệnh DB ở `package.json` |
| Import gợi ý model và ảnh đã chỉnh hướng | `scripts/sync-inference-sources.mjs` → `scripts/lib/inference-sync-options.mjs` (CLI), `inference-sources.mjs` (đọc file) → `inference-source-preparation.mjs`, `inference-results.mjs` (quy tắc dữ liệu) → `inference-import.repository.mjs` (SQL); test ở `tests/imports` |

## Quy tắc cần kiểm chứng khi thay đổi

- Reviewer nhìn thấy snapshot riêng của mình. Dữ liệu canonical là kết quả đồng thuận/chốt, không phải bản nháp của bác sĩ đang đăng nhập. Xem `src/domain/findings/consensus.ts`.
- “Không đồng ý” chỉ lưu quyết định rejected của reviewer. Không xóa finding, inference AI hay review người khác. API DELETE cũ được giữ để chuyển thành cùng quyết định này; không còn hàm xóa finding dùng chung trong luồng ứng dụng.
- Vẽ bbox lưu nháp. `approved` hoặc `rejected` mới là quyết định đã đánh giá. `resolved` là trạng thái chốt bởi adjudicator; khác với `approved` của một reviewer.
- Adjudicator chỉ đọc annotation, chấp nhận một snapshot đã lưu hoặc từ chối bản của reviewer. Ẩn nút không thay thế kiểm tra quyền ở service/API.
- Quyết định duyệt khác với quyết định của reviewer. `reviewDifferences` kiểm tra quyết định, phân loại, câu chữ và khung. `compareOpinions` nhóm các bản hoàn tất tương đương. `getGroupDisposition` xác định kết quả chung, `adjudicationRejections` lưu từ chối theo phiên bản từng bác sĩ. Từ chối nguồn đang được chấp nhận sẽ mở lại finding và tính lại đồng thuận, giữ nguyên `review.decision` của từng bác sĩ.
- `ModelVisibilityControls` dùng chung cho hai vai trò. `Workstation` giữ lựa chọn từng lớp, `XrayCanvas` áp dụng bộ lọc khung bác sĩ riêng với các lớp AI.
- Preview chỉ hiện một bộ khung đại diện cho nhóm được chọn trên finding hiện tại. Quy tắc chọn bản preview nằm trong domain, không lặp lại trong component.
- Sau khi ghi, chi tiết ca, thống kê và bộ lọc sidebar phải được đối chiếu lại với server. Dùng chung lifecycle mutation và helper cache.
- Reviewer tiếp tục lưu snapshot riêng sau khi adjudicator chốt. Các lệnh ghi reviewer kiểm tra trạng thái hiện tại trong SQL để giữ kết quả canonical đã `resolved`, kể cả khi service đọc dữ liệu trước thời điểm chốt.
- Local JSON và PostgreSQL phải dùng chung quy tắc domain. Local ghi tuần tự trong một process; PostgreSQL cần kiểm tra điều kiện ngay lúc ghi.

## Reuse component

- `Workstation` ghép màn hình. Hai tab adjudicator dùng chung `XrayCanvas`; tab xem dùng `FindingsPanel`/`FindingCard` với `readOnly`.
- Control chung nằm ở `src/components/ui`: `TextField`, `SelectField`, `IconButton`, `FilterBadge`, `Kbd`. Tiến độ dùng `src/components/workstation/ReviewProgress.tsx`. Phím tắt dùng chung `src/lib/canvas/shortcuts.ts` cho `ShortcutHintBar` và `ShortcutsModal`.
- Kiểu dữ liệu dùng `src/lib/types`; không khai báo lại role, bbox hoặc payload trong từng component.
- Không tách thêm interface, wrapper hoặc module nếu nó chỉ chuyển tiếp một lời gọi mà không có trách nhiệm riêng.

## Tìm có phạm vi và kiểm tra

```powershell
rg --files src tests docs
rg -n 'selectReviewerOpinion|adjudicateFinding' src tests
rg -n 'saveFindingState|saveCaseReviewState' src tests
```

Bắt đầu từ luồng liên quan, lần theo import và tìm nơi sử dụng trước khi đổi contract. Đọc test cùng chức năng ở `tests/findings`, `tests/cases`, `tests/auth`, `tests/client`; test ranh giới và vòng lặp import ở `tests/architecture/boundaries.test.mjs`.

Với TS/TSX, ưu tiên Serena để tra symbol và references trước khi đổi contract; quy tắc chọn công cụ, kiểm tra kết nối và fallback nằm ở [serena.md](serena.md).

Chọn kiểm tra phù hợp với thay đổi. Với phân quyền, review hoặc cache, cần kiểm tra cả request sai quyền, trạng thái sau ghi và các thao tác xen kẽ. `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm build` là các lệnh chuẩn của repo.

Giữ bản đồ này và [architecture.md](architecture.md) đồng bộ khi đổi đường dẫn hoặc trách nhiệm module. Không nạp toàn bộ `node_modules`, dữ liệu ảnh, `.artifacts` hoặc thư viện hướng dẫn trong `.agents/skills` vào ngữ cảnh để tìm một luồng ứng dụng.
