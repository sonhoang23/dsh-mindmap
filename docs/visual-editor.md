# Hướng dẫn Visual Markdown Mindmap Editor (MM-EDITOR)

Trạng thái: tính năng P0/P1 đã triển khai trong source, CI tự động đã qua, **chưa phát hành và chưa nghiệm thu DSH thực tế**.

## Bắt đầu

Cài/cập nhật từ clone sạch theo [installation](installation.md), build trước khi cài:

```bash
git pull --ff-only origin main
pnpm install --frozen-lockfile
pnpm run check
dsh plugin --profile web add .
dsh plugin --profile web install
```

Điều chỉnh profile nếu khác web. Khởi động lại hoàn toàn DSH Web và hard refresh. Không ghi đè local worktree đang có thay đổi; không dùng bundle cũ trong Git để đánh giá tính năng mới.

## Chỉnh sửa

1. Mở file .mindmap.md. Reading mode là mặc định, zoom/pan/fold/link như trước.
2. Bấm **Chỉnh sửa node** (desktop) hoặc **Sửa node** (mobile). Click/tap một node; nếu khó chọn, dùng danh sách Node.
3. Sửa tên, thêm node con/cùng cấp, chỉnh ghi chú dạng đoạn văn, xóa nhánh. Xóa giữ con hỗ trợ danh sách lồng nhau đã xác minh. Các thao tác xóa có xác nhận.
4. Mở nhóm **Sắp xếp và sao chép nhánh**: Lên/Xuống, Nâng/Hạ cấp, Nhân bản, Sao chép, Cắt, Dán con/cùng cấp. Cắt chỉ đánh dấu; bản gốc chưa mất cho tới khi dán thành công. Cắt trở nên stale khi bản nháp đổi; cắt lại nếu cần. Clipboard nội bộ từng panel, không đọc clipboard hệ thống.
5. Hoàn tác/Làm lại dùng chung bản nháp. Chuyển Markdown Editor nếu cần chỉnh cấu trúc không hỗ trợ. Chọn node khác/thoát khi đang nhập có xác nhận bỏ nội dung chưa áp dụng.
6. Với Better Sidebar có mtime hợp lệ: Lưu MD ghi bản nháp bằng API có kiểm tra phiên bản. Với Native/Studio: Xuất MD tải bản sao; không tự ghi file gốc. Nếu có xung đột, giữ bản nháp và xuất bản sao trước khi reload.

## Phím tắt khi focus canvas

| Phím | Lệnh |
| --- | --- |
| F2 / double click | Sửa tên |
| Enter | Thêm cùng cấp |
| Insert | Thêm con |
| Delete | Xóa nhánh (xác nhận) |
| Alt+Up/Down | Di chuyển cùng cấp |
| Alt+Left/Right | Nâng/hạ cấp |
| Ctrl/Cmd+D | Nhân bản |
| Ctrl/Cmd+C/X/V | Sao chép/cắt/dán con trong clipboard nội bộ |
| Ctrl/Cmd+Z / Ctrl/Cmd+Shift+Z / Ctrl+Y | Hoàn tác / làm lại |
| Ctrl/Cmd+S | Lưu/xuất |
| Esc | Hủy hoặc bỏ chọn |

Tab/Shift+Tab dành cho focus accessibility. Input giữ native text/IME shortcuts. Ghi chú multiline xác nhận bằng nút hoặc Ctrl/Cmd+Enter.

## Lưu trữ và giới hạn

Markdown là nguồn duy nhất; không thêm node ID, sidecar hay dữ liệu cây riêng. Lịch sử session 80 bước / 12 MiB ước tính; khi reload bên ngoài có thể reset để tránh ghi sai nguồn. Tự lưu cấu hình dừng khi Editing mode hoặc draft dirty; lưu nội dung tường minh có thể gộp trạng thái pending khi bật autosave, YAML người dùng tự sửa được ưu tiên. Lưu hoặc xuất draft gốc vẫn khả dụng khi merge metadata lỗi. Zoom/pan/fold được khôi phục theo correspondence đã kiểm chứng; chọn node ngoài viewport có thể đưa node vào vùng nhìn.

Chỉ chỉnh node với source span được chứng minh: ATX heading và list label một dòng, ghi chú paragraph liên tiếp, thao tác cây tương thích. Setext, HTML/fold directive trong label, synthetic root, opaque/disjoint notes, global definitions/comments hoặc cấu trúc ambiguous bị chặn khi thao tác có nguy cơ ảnh hưởng nguồn. Chuyển sang raw Markdown để tự sửa. Không hỗ trợ drag/drop, multi-select hoặc bookmark trong phạm vi này.

## Nghiệm thu trước phát hành

- Native trước, Better Sidebar tắt: CRUD, Undo/Redo, copy export, raw/visual, links, pan/fold, không ghi file gốc.
- Better Sidebar: explicit save/reopen, state restore, external edit conflict giữ draft; test missing mtime.
- Mobile Android Chrome và iOS Safari: tap vs pan/pinch, input/IME, keyboard, xoay màn hình, sheet/action targets, focus, export.
- Large maps: quan sát UI, layout và latency. Benchmark engine CI không chứng minh UI latency.

Ghi kết quả vào [ACCEPTANCE](projects/visual-mindmap-editor/ACCEPTANCE.md) và [CHECKPOINT](projects/visual-mindmap-editor/CHECKPOINT.md) với version DSH, browser/device/profile, commit, case và evidence. Không phát hành trước khi nghiệm thu.
