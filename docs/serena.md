# Serena MCP

Serena cung cấp tra cứu symbol và nơi sử dụng bằng language server TypeScript. Quy trình dùng công cụ nằm trong [AGENTS.md](../AGENTS.md); bản đồ nghiệp vụ ở [code-navigation.md](code-navigation.md).

## Cấu hình

- Repo dùng `.serena/project.yml`, tôn trọng `.gitignore`, bỏ qua dữ liệu ảnh, dependency, build và `.env`.
- Codex đăng ký server `serena` ở cấu hình người dùng (`~/.codex/config.toml`), chạy stdio với context `codex`, giao diện `tools`, `--project-from-cwd`. Không mở dashboard hay cửa sổ GUI.
- Hook `SessionStart` trong `~/.codex/hooks.json` nhắc agent activate project và đọc hướng dẫn khi bắt đầu/khôi phục phiên. Đây là lời nhắc, không phải cơ chế cưỡng chế mọi lời gọi công cụ.
- Cấu hình máy cá nhân không đưa vào Git. Project config và memory ổn định được version control; cache không được commit.

Bản đã kiểm tra: Serena 2.1.0, commit `5e4f5cd173c7ff3eed37ee3f1de6c266b937c5dc`, môi trường Python 3.12 riêng do uv quản lý. Không cần đổi Python hệ thống.

Máy khác có thể cài bằng uv rồi đăng ký executable với Codex:

```powershell
uv tool install --python 3.12 git+https://github.com/oraios/serena@5e4f5cd173c7ff3eed37ee3f1de6c266b937c5dc
codex mcp add serena -- serena start-mcp-server --context codex --agent-interface tools --project-from-cwd --enable-web-dashboard false --enable-gui-log-window false --open-web-dashboard false
```

Nếu client không thấy executable trên PATH, dùng đường dẫn tuyệt đối từ `uv tool dir --bin`. Thiết lập `startup_timeout_sec = 90` trong section `[mcp_servers.serena]` cho lần khởi động đầu. Tham khảo [hướng dẫn Codex chính thức của Serena](https://oraios.github.io/serena/02-usage/030_clients.html#codex-cli-and-via-chatgpt-app) để thêm SessionStart hook, dùng đường dẫn executable phù hợp máy.

## Khi nào dùng

| Công việc | Công cụ ưu tiên |
| --- | --- |
| Khám phá luồng TS/TSX, phân quyền hoặc trạng thái | Serena: overview → symbol → references |
| Đổi function/prop/type dùng chung, rename hoặc xóa symbol | Serena references trước khi sửa; xem diff và chạy kiểm tra phù hợp sau thay đổi |
| Tìm chuỗi giao diện, SQL, cấu hình, tài liệu | `rg` có phạm vi |
| Chạy lint, test, build, Git | Terminal |
| MCP lỗi hoặc index không theo kịp file vừa sửa | Kiểm tra lại project; nếu vẫn lỗi, ghi rõ rồi dùng `rg` |

## Kiểm tra và khôi phục

1. Sau khi thêm server, mở phiên Codex mới hoặc khởi động lại client để nạp công cụ.
2. `codex mcp get serena --json` kiểm tra server được bật và command đúng. Lệnh này chỉ xác nhận cấu hình.
3. Trong phiên, gọi `activate_project` bằng đường dẫn repo đang xử lý, rồi `initial_instructions` và `get_current_config`; project phải là `vixray-verifier`, language server sẵn sàng.
4. Thử `find_symbol` cho `updateFinding` trong `src/server/findings/findings.service.ts`, rồi `find_referencing_symbols` để xác nhận server thực sự tra được code.
5. Nếu cần tạo lại index, chạy `serena project index .` từ repo; kiểm tra memory bằng `serena memories check`.

`AGENTS.md`, hook và memory giúp agent chọn đúng công cụ mà không cần người dùng nhắc ở mỗi yêu cầu. Chúng không thay thế test phân quyền, test trạng thái hoặc đối chiếu dữ liệu sau khi ghi. Khi đổi module, cập nhật tài liệu nguồn và memory liên quan để tránh lưu hai mô tả mâu thuẫn.
