<div align="center">
  <img src="./src/assets/icon.svg" width="76" alt="DSH Mindmap" />
  <h1>DSH Mindmap</h1>
  <p><strong>Biến Markdown thành sơ đồ tư duy tương tác ngay trong DeepSeek Harness.</strong></p>
  <p>Ưu tiên DSH thuần · Markdown là nguồn chính · Better Sidebar tùy chọn</p>
  <p><a href="#cài-đặt">Cài đặt</a> · <a href="#tính-năng">Tính năng</a> · <a href="#tích-hợp-better-sidebar">Better Sidebar</a> · <a href="./README.md">English</a></p>
  <p><img src="https://img.shields.io/badge/version-0.2.2-777777" alt="Phiên bản 0.2.2" /> <img src="https://img.shields.io/badge/status-experimental-444444" alt="Thử nghiệm" /> <a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-555555" alt="MIT" /></a></p>
</div>

![Mindmap Topic Taxonomy thực tế](./assets/topic-taxonomy-mindmap.webp)

*Ảnh kết quả sơ đồ thực tế từ Markdown, không phải ảnh toàn bộ giao diện DSH.*

## Cài đặt

**Không cần Better Sidebar.** Yêu cầu DSH Web có `documentPreviews`, Node.js 24.9+ và pnpm. Người dùng đã xác nhận mở Mindmap trên DSH 0.2.2-rc.5 với plugin v0.2.1.

```bash
git clone https://github.com/sonhoang23/dsh-mindmap.git
cd dsh-mindmap
pnpm install
pnpm run check
dsh plugin --profile web add .
dsh plugin --profile web install
```

Chỉ cài khi check thành công. Khởi động lại DSH Web và hard refresh. Mở **Files** mặc định rồi chọn file `example.mindmap.md`:

```markdown
---
markmap: true
---

# Kho kiến thức
## AI Systems
- Model
- Harness
## Learning
- Ghi chú
- Thực hành
```

Mindmap tự hiển thị. Có thể chuyển về Markdown bằng menu viewer của DSH. File .md thông thường vẫn giữ viewer mặc định. Native nhận diện qua đuôi file, không chỉ qua frontmatter.

## Tính năng

| Tính năng | DSH thuần | Better Sidebar (tùy chọn) |
| --- | --- | --- |
| Mở file đuôi .mindmap.md | Có | Với frontmatter hoặc mở thủ công |
| Zoom, Fit, Level, bố cục, xuống dòng | Có | Có |
| Theme, màu, khoảng cách, level khi mở, preset Fit và cảnh báo | Có | Có |
| Chỉnh sửa bản nháp và xuất MD/SVG/PNG | Có | Có |
| CRUD node trực tiếp, Undo/Redo và sắp xếp nhánh (chưa phát hành) | Bản nháp + xuất bản sao | Bản nháp + lưu có kiểm tra xung đột |
| Liên kết Markdown tương đối | Điều hướng native | Điều hướng Sidebar |
| Tự nhận diện .md thường có markmap: true | Chưa | Có |
| Lưu trực tiếp file gốc | Chưa | Có, kiểm tra xung đột |

Native đọc nội dung qua trình xem tài liệu đã xác thực của DSH, giới hạn 2 MB văn bản UTF-8. Chỉnh sửa là bản nháp; xuất Markdown tải bản sao, không ghi đè file. Không mở thêm API ghi filesystem. Giao diện mobile dùng chung bộ hiển thị. Panel nhỏ ưu tiên canvas, có Focus Mode, Level/Fit, tự ẩn điều khiển tùy chọn và ghi nhớ Overview/Reading; chỉnh sửa và xuất file trong ⋯. Focus chỉ phủ ứng dụng web, không ẩn thanh trình duyệt.

### Tùy chỉnh hiển thị

Mở **Tùy chỉnh** trên máy tính hoặc **⋯** trên panel nhỏ để đổi width, layout, theme, chế độ màu, bảng màu nhánh, khoảng cách và Fit/Zoom. Các lựa chọn được khôi phục từ frontmatter; chọn mặc định sẽ bỏ trường được quản lý tương ứng. Level khi mở áp dụng lần mở/nạp tiếp theo (gốc depth 0), trừ khi có trạng thái đóng/mở nhánh đã lưu; nút Level vẫn gập ngay. SVG và PNG dùng cùng chế độ sáng/tối tại thời điểm xuất. PNG lớn tự giảm độ phân giải để phù hợp với canvas và thử lại khi gặp lỗi canvas đã biết; dùng SVG để phóng to không mất nét. Xem [kiểm thử nghiệm thu](./docs/development.md#viewer-options-acceptance).

### Ghi nhớ trạng thái đọc (chưa phát hành)

Với file Better Sidebar có quyền ghi, Mindmap tự lưu cấu hình hiển thị, zoom/vị trí đọc và các nhánh đóng/mở trực tiếp vào YAML frontmatter. Khi mở lại, khôi phục trạng thái **đã ghi thành công gần nhất**. Native Document và Studio local hiện chỉ đọc file gốc; dùng **MD ↓ / Xuất Markdown** để tải bản có cấu hình rồi thay thế file nếu muốn. Tạm dừng tự lưu khi có bản nháp chưa lưu, từ chối ghi nếu phiên bản file đã thay đổi. Không tạo file phụ hay lưu trạng thái riêng từng file trên trình duyệt.

```yaml
---
markmap: {wrapWidth: 400, layout: tree}
dsh-mindmap: {viewport: [1.8, 420, 310], collapsed: []}
---
```

Xem [tài liệu quyết định thiết kế](./docs/persistent-mindmap-state.md) và [kiểm thử nghiệm thu](./docs/development.md#persistent-reading-state-acceptance). Cần build lại source trước khi cập nhật plugin DSH đang chạy.

### Chỉnh sửa node trực tiếp (chưa phát hành)

Bấm **Chỉnh sửa node** trên desktop hoặc **Sửa node** trên panel nhỏ, rồi click/chạm node hoặc chọn bằng danh sách node. Panel thao tác hỗ trợ sửa tên, thêm con/cùng cấp, ghi chú dạng đoạn văn, xóa nhánh và xóa giữ con trong cấu trúc được hỗ trợ. Mở **Sắp xếp và sao chép nhánh** để di chuyển, nâng/hạ cấp, nhân bản, cắt/sao chép/dán nhánh. Cắt chỉ đánh dấu, đến khi dán hợp lệ mới thực sự chuyển nhánh. Undo/Redo dùng chung bản nháp với Markdown Editor. Tự lưu cấu hình tạm dừng trong chế độ sửa; nội dung chỉ ghi khi bấm Lưu. Better Sidebar có quyền ghi dùng **Lưu MD**; Native và Studio dùng **Xuất MD** (bản sao, không ghi file gốc).

Phím tắt khi focus canvas: F2 sửa, Enter thêm cùng cấp, Insert thêm con, Delete xóa nhánh, Alt+mũi tên di chuyển/nâng/hạ cấp, Ctrl/Cmd+Z/Shift+Z hoàn tác/làm lại, Ctrl/Cmd+D nhân bản, Ctrl/Cmd+C/X/V clipboard nội bộ (dán con), Ctrl/Cmd+S lưu/xuất, Esc hủy. Tab vẫn dùng để di chuyển focus. Cấu trúc Markdown phức tạp hoặc node tổng hợp có thể chỉ đọc; chuyển sang Markdown Editor để sửa trực tiếp.

[Hướng dẫn sử dụng](./docs/visual-editor.md) · [Checkpoint dự án](./docs/projects/visual-mindmap-editor/CHECKPOINT.md). Kiểm thử tự động đã qua; chưa nghiệm thu DSH desktop/mobile thực tế và chưa phát hành. Cần build lại từ source trước khi cài.

### Mindmap Studio

Nếu danh sách tab native có Mindmap Studio, có thể tạo hoặc import Markdown cục bộ rồi xuất bản nháp. Với workspace, nên sử dụng Files mặc định.

## Tích hợp Better Sidebar

Better Sidebar 0.32.x (`^0.32.1`) là tích hợp tùy chọn: nhận diện frontmatter, menu View as Mindmap, thao tác editor và lưu file có kiểm tra thời gian chỉnh sửa. Adapter chỉ hoạt động khi dịch vụ này có mặt.

## Kiến trúc Native First

```mermaid
flowchart TD
  DSH[DSH thuần] --> Native[Native adapter]
  DSH --> Studio[Local Studio]
  Native --> Core[Mindmap Core]
  Studio --> Core
  Better[Better Sidebar tùy chọn] --> Adapter[Adapter bổ sung]
  Adapter --> Core
  Core --> Markmap[Markmap]
```

Tính năng cốt lõi không được phụ thuộc plugin bên thứ ba. Xem [AGENTS.md](./AGENTS.md) và [hướng dẫn phát triển](./docs/development.md).

## Tương thích và trạng thái

DSH `>=0.2.2-0 <0.3.0` có document registry; Node.js `>=24.9.0`; Better Sidebar `^0.32.1` nếu sử dụng. Plugin thử nghiệm, cài từ source (chưa phát hành npm). Mở file native đã được người dùng xác nhận trên v0.2.1; v0.2.2 cần nghiệm thu lại.

## Tài liệu

[Cài đặt](./docs/installation.md) · [Phát triển](./docs/development.md) · [Mobile](./docs/mobile-testing.md) · [Xử lý lỗi](./docs/troubleshooting.md) · [Changelog](./CHANGELOG.md)

Hoan nghênh issue và pull request. Sử dụng [Markmap](https://markmap.js.org/) · giấy phép [MIT](./LICENSE).

## Bản đóng gói trên GitHub Releases

File `.tgz` thử nghiệm theo phiên bản được tạo tại [GitHub Releases](https://github.com/sonhoang23/dsh-mindmap/releases) sau khi các bước kiểm tra thành công. Có thể cài file đã phát hành bằng `dsh plugin --profile web add <tarball-url>` rồi chạy `dsh plugin --profile web install`. Vẫn có thể cài từ source như hướng dẫn trên. Cần kiểm thử cài đặt tarball trên profile sạch riêng.
