# Hướng dẫn Visual Markdown Mindmap Editor (MM-EDITOR)

Trạng thái: Direct Interaction đã triển khai trong source, CI tự động đã qua. Người dùng đã thử CRUD đời trước và yêu cầu giảm thao tác; **chưa phát hành và chưa nghiệm thu tương tác bản mới trên DSH thực tế**.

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

## Chỉnh sửa trực tiếp — Direct Interaction

1. Mở file .mindmap.md. Reading mode mặc định, zoom/pan/fold/link như trước. Bấm **Chỉnh sửa node** trên desktop hoặc **Sửa node** trên mobile.
2. Double click node để mở ô nhập ngay trên node; hoặc chọn node, bấm ✎. Enter hoặc click ra ngoài với nội dung hợp lệ để áp dụng vào bản nháp. Esc hoặc × hủy. Nếu nội dung lỗi, giữ ô nhập để sửa. Ghi chú dài ở menu ⋯ có xác nhận riêng.
3. Chọn node, bấm + hoặc Tab để mở ô node con mới ngay cạnh node; Enter khi canvas có focus để thêm cùng cấp. Nhập và Enter để áp dụng, sau đó focus trở lại canvas. Node mới chỉ là ô nhập tạm, hủy không sinh node rỗng. Enter trên root tạo con.
4. Delete hoặc nút − xóa node lá ngay, Undo có thể khôi phục. Nếu xóa cả nhánh hoặc giữ con, vẫn xác nhận. Nút ⋯ chứa ghi chú, nhân bản, nâng/hạ cấp, Lên/Xuống, cắt/sao chép/dán con/cùng cấp và mở link được chọn. Cắt chỉ đánh dấu, đến khi dán hợp lệ mới chuyển nhánh; clipboard nội bộ theo panel.
5. Kéo tay nắm ⠿ ở thanh công cụ tới node đích: 1/4 trên = trước, giữa = con, 1/4 dưới = sau. Người dùng bàn phím focus tay nắm rồi nhấn Enter/Space; có thể tìm theo tên hoặc breadcrumb cha để phân biệt node trùng tên, sau đó chọn vị trí. Cả hai cách dùng cùng kiểm tra nguồn; thao tác hợp lệ là một bước Undo. Esc hủy; kéo thân node/canvas vẫn là pan/zoom, không phải drag/drop.
6. Thanh nhỏ trên canvas có Undo, Redo, Lưu/Xuất và danh sách node có tìm kiếm theo tên hoặc nhánh cha (không phân biệt hoa thường hay dấu tiếng Việt). Trên mobile chạm node để hiện công cụ, ô nhập được giới hạn theo visual viewport khi bàn phím mở; không còn panel thường trực chiếm đáy.
7. Better Sidebar có mtime hợp lệ: Lưu ghi bản nháp bằng API có kiểm tra phiên bản. Native/Studio: Xuất MD tải bản sao, không ghi file gốc. Nếu xung đột, giữ bản nháp và xuất trước khi nạp lại.

## Phím tắt khi focus canvas

| Phím | Lệnh |
| --- | --- |
| F2 / double click | Sửa trực tiếp |
| Enter | Thêm cùng cấp (root: thêm con); trong ô nhập: áp dụng |
| Tab / Insert | Thêm con |
| Shift+Tab | Nâng cấp |
| Mũi tên | Chọn node theo hướng trên sơ đồ |
| Delete | Xóa lá; xác nhận nếu cả nhánh |
| Alt+Up/Down | Di chuyển cùng cấp |
| Alt+Left/Right | Nâng/hạ cấp |
| Ctrl/Cmd+D | Nhân bản |
| Ctrl/Cmd+C/X/V | Sao chép/cắt/dán con bằng clipboard nội bộ |
| Ctrl/Cmd+Z / Ctrl/Cmd+Shift+Z / Ctrl+Y | Hoàn tác/làm lại |
| Ctrl/Cmd+S | Lưu/xuất |
| Esc | Hủy ô nhập/kéo/menu hoặc bỏ chọn |

Tab/Shift+Tab chỉ thao tác node khi canvas focus và có node đang chọn; Esc bỏ chọn để Tab chuyển focus. Ô nhập giữ phím native/IME; ghi chú multiline áp dụng bằng nút hoặc Ctrl/Cmd+Enter. Menu và các nút có nhãn accessibility. Double click và kéo dùng public Markmap hit/geometry, không sửa DOM của renderer.

## Lưu trữ và giới hạn

Markdown là nguồn duy nhất; không thêm node ID, sidecar hay dữ liệu cây riêng. Lịch sử session 80 bước / 12 MiB ước tính; khi reload bên ngoài có thể reset để tránh ghi sai nguồn. Tự lưu cấu hình dừng khi Editing mode hoặc draft dirty; lưu nội dung tường minh có thể gộp trạng thái pending khi bật autosave, YAML người dùng tự sửa được ưu tiên. Lưu hoặc xuất draft gốc vẫn khả dụng khi merge metadata lỗi. Zoom/pan/fold được khôi phục theo correspondence đã kiểm chứng; chọn node ngoài viewport có thể đưa node vào vùng nhìn.

Chỉ chỉnh node với source span được chứng minh: ATX heading và list label một dòng, ghi chú paragraph liên tiếp, thao tác cây tương thích. Setext, HTML/fold directive trong label, synthetic root, opaque/disjoint notes, global definitions/comments hoặc cấu trúc ambiguous bị chặn khi thao tác có nguy cơ ảnh hưởng nguồn. Chuyển sang raw Markdown để tự sửa. Drag/drop hỗ trợ các nhánh/đích có phạm vi nguồn xác minh được; không chuyển tự do vị trí node theo pixel và không hỗ trợ multi-select hoặc bookmark.

## Nghiệm thu trước phát hành

- Native trước, Better Sidebar tắt: CRUD, Undo/Redo, copy export, raw/visual, links, pan/fold, không ghi file gốc.
- Better Sidebar: explicit save/reopen, state restore, external edit conflict giữ draft; test missing mtime.
- Mobile Android Chrome và iOS Safari: tap vs pan/pinch, input/IME, keyboard, xoay màn hình, inline overlay, target thả và kích thước nút, focus, export.
- Large maps: quan sát UI, layout và latency. Benchmark engine CI không chứng minh UI latency.

Ghi kết quả vào [ACCEPTANCE](projects/visual-mindmap-editor/ACCEPTANCE.md) và [CHECKPOINT](projects/visual-mindmap-editor/CHECKPOINT.md) với version DSH, browser/device/profile, commit, case và evidence. Không phát hành trước khi nghiệm thu.

Kiểm thử riêng bản redesign: double click/F2, Enter/blur/Esc, tạo node liên tục bằng Tab/Enter, xóa lá/Undo, toolbar bám khi zoom/pan, menu ⋯, drag trước/con/sau, drag hủy/cycle, kiểm tra bố cục khi bàn phím mobile mở và bảo toàn bản nháp khi lưu sau blur. Xem DI-A01–DI-A08 trong ACCEPTANCE.

### Tinh chỉnh ô nhập (DI6)

Ô nhập tên/thêm node có chiều rộng ưu tiên từ 360px trên desktop, gần toàn bộ chiều rộng khả dụng trên mobile, chữ 16px và khoảng ba dòng hiển thị trở lên khi đủ không gian. Nội dung dài tự xuống dòng hiển thị, tăng chiều cao có giới hạn và cuộn bên trong; không tạo dòng mới trong nhãn Markdown. Nút Áp dụng/Hủy đặt ở chân ô nhập, không chiếm chiều ngang vùng chữ. Kích thước bị giới hạn theo visual viewport, đặc biệt khi bàn phím mở.
