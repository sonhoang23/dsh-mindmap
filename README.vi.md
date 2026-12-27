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

Mở **Tùy chỉnh** trên máy tính hoặc **⋯** trên panel nhỏ để đổi width, layout, theme, chế độ màu, bảng màu nhánh, khoảng cách và Fit/Zoom. Đổi bố cục tự căn vừa màn hình, giữ nguyên các nhánh đang gập và bỏ viewport cũ không còn phù hợp. Các lựa chọn được khôi phục từ JSON đi kèm (hoặc frontmatter inline cũ); chọn mặc định sẽ bỏ trường được quản lý tương ứng. Level khi mở áp dụng lần mở/nạp tiếp theo (gốc depth 0), trừ khi có trạng thái đóng/mở nhánh đã lưu; nút Level vẫn gập ngay. SVG và PNG dùng cùng chế độ sáng/tối tại thời điểm xuất. PNG lớn tự giảm độ phân giải để phù hợp với canvas và thử lại khi gặp lỗi canvas đã biết; dùng SVG để phóng to không mất nét. Xem [kiểm thử nghiệm thu](./docs/development.md#viewer-options-acceptance).

### Ghi nhớ trạng thái đọc (chưa phát hành)

Với file Better Sidebar có quyền ghi, Mindmap lưu cấu hình hiển thị, zoom/vị trí đọc và nhánh đóng/mở vào JSON đi kèm; vẫn hỗ trợ định dạng inline cũ. Native Document và Studio local chỉ đọc file gốc; xuất cặp Markdown + JSON, nhập cấu hình tương ứng khi mở lại. Tạm dừng tự lưu khi có bản nháp chưa lưu, từ chối ghi khi phiên bản thay đổi.

```yaml
---
markmap: {wrapWidth: 400, layout: tree}
dsh-mindmap: {viewport: [1.8, 420, 310], collapsed: []}
---
```

Xem [tài liệu quyết định thiết kế](./docs/persistent-mindmap-state.md) và [kiểm thử nghiệm thu](./docs/development.md#persistent-reading-state-acceptance). Cần build lại source trước khi cập nhật plugin DSH đang chạy.

### Chỉnh sửa node trực tiếp — Direct Interaction (chưa phát hành)

Bấm **Chỉnh sửa node** (desktop, tự focus canvas để dùng phím tắt ngay) hoặc **Sửa node** (mobile). Ở chế độ Đọc, nút **Tìm node** (thanh công cụ, phím `/` hoặc menu gọn) cho phép tìm và nhảy tới node bất kỳ (tự mở nhánh đang gập mà không sửa Markdown). Double click node để sửa ngay tại vị trí node, với ô nhập rộng, tự xuống dòng hiển thị và tăng chiều cao theo nội dung; Enter hoặc click ra ngoài với nội dung hợp lệ để áp dụng, Esc để hủy. Chọn node để hiện thanh công cụ nổi: **+** thêm con, thêm cùng cấp, sửa, xóa, **⋯** và tay nắm di chuyển. Dùng bàn phím để mở tay nắm, tìm node đích theo tên hoặc đường dẫn nhánh (hỗ trợ nhiều từ khóa cách nhau bởi dấu cách) rồi đặt nhánh trước, làm con hoặc sau node đó; tìm kiếm không phân biệt hoa thường hay dấu tiếng Việt, nhưng tên hiển thị giữ nguyên; breadcrumb giúp phân biệt node trùng tên. Người dùng chuột vẫn có thể kéo. Node mới chỉ tồn tại tạm đến khi nhập hợp lệ; hủy không tạo node rỗng. Xóa node lá ngay và có thể Undo; xóa cả nhánh vẫn xác nhận. Thanh Undo/Redo/Lưu nhỏ trên canvas thay cho panel lớn; danh sách node vẫn có để chọn bằng bàn phím và hỗ trợ tìm kiếm theo tên hoặc nhánh cha (không phân biệt hoa thường hay dấu tiếng Việt).

Kéo tay nắm đến mép trên, giữa hoặc mép dưới node đích để đặt trước, làm con hoặc đặt sau. Chỉ đích hợp lệ mới được ghi vào bản nháp, trong một bước Undo. Esc hủy kéo. Từ chối cấu trúc không tương thích, vòng lặp và phiên bản bản nháp cũ. Menu ⋯ giữ ghi chú, di chuyển, nâng/hạ cấp, nhân bản, clipboard nội bộ và xóa giữ con. Cắt chỉ đánh dấu cho đến khi dán hợp lệ.

Phím tắt khi focus canvas: F2 sửa, Enter thêm cùng cấp (root: thêm con), Tab/Insert thêm con, Shift+Tab nâng cấp, Space gập/mở nhánh đang chọn, mũi tên điều hướng trực quan, Delete xóa, Alt+mũi tên di chuyển/nâng/hạ cấp, Ctrl/Cmd+Z/Shift+Z hoàn tác/làm lại, Ctrl/Cmd+D nhân bản, Ctrl/Cmd+C/X/V clipboard nội bộ, Ctrl/Cmd+S lưu/xuất (hỗ trợ cả chế độ Đọc và Markdown), Esc hủy/bỏ chọn. Tab chỉ thao tác node khi canvas có node đang chọn; Esc bỏ chọn để Tab di chuyển focus bình thường. Ô nhập giữ IME và Tab native. Ghi chú xác nhận riêng.

Mọi thao tác dùng chung bản nháp Markdown; Better Sidebar có quyền ghi dùng **Lưu**, Native và Studio dùng **Xuất MD** (bản sao). Tự lưu cấu hình dừng trong Editing mode. Cấu trúc phức tạp không ánh xạ được an toàn cần chỉnh bằng Markdown Editor. [Hướng dẫn](./docs/visual-editor.md) · [Kế hoạch redesign](./docs/projects/visual-mindmap-editor/DIRECT-INTERACTION.md). CI đã qua; chưa nghiệm thu tương tác DSH thực tế và chưa phát hành. Build lại source trước khi cài.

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

### Connected Mindmap (chưa phát hành)
Trong chế độ Sửa node, chọn node nguồn rồi mở **⛓ Liên kết node**. Chọn node đích trên sơ đồ hoặc danh sách, chọn kiểu nét, mũi tên, màu và nhãn rồi tạo. Chọn đường nối hoặc chọn trong danh sách để sửa/xóa. Nhiều nguồn cùng dẫn tới một đích và có thể tạo vòng lặp. Ẩn/hiện trong Tùy chỉnh; ảnh xuất theo trạng thái hiển thị và bỏ liên kết có đầu mút bị gập. Dữ liệu lưu trong Markdown, hỗ trợ Undo/Redo; sửa cấu trúc thô sẽ tạm ẩn liên kết cũ, hoàn tác hoặc xác nhận xóa và tạo lại. Chọn **Connected graph (thử nghiệm)** để xếp cột theo liên kết một chiều; bỏ ràng buộc vòng lặp khi xếp vị trí, sơ đồ quá lớn/sâu dùng Tree. Giữ cấu trúc Markdown và ba layout cũ. Native xuất bản sao, Better Sidebar lưu có kiểm tra xung đột.

#### Cú pháp Markdown ngắn cho người dùng và AI (P07)
Dùng `relations` và ID duy nhất `{#id}` cuối heading ATX hoặc dòng list. ID được ẩn khi xem sơ đồ. `from` nhận một ID hoặc danh sách, `to` nhận một ID. Mặc định nét đứt, mũi tên một chiều, màu `#d58a37`, nhãn rỗng. ID phân biệt hoa thường, bắt đầu bằng chữ cái ASCII, tối đa 64 ký tự chữ/số/gạch dưới/gạch nối. Ví dụ:
```markdown
---
markmap: true
dsh-mindmap:
  graphLayout: true
relations:
  - from: [knowledge, skill, tools]
    to: product
    style: solid
  - from: product
    to: knowledge
    style: dashed
    label: Phản hồi
---

# Modern Freedom

## Kiến thức {#knowledge}

## Kỹ năng {#skill}

## Công cụ {#tools}

## Sản phẩm số {#product}
```

[Xem file mẫu](./examples/connected-mindmap.mindmap.md). File `dshRelations` cũ vẫn hoạt động; không trộn hai định dạng. Đổi tên/di chuyển giữ ID; sao chép bỏ ID của bản sao; xóa node loại đường nối liên quan. Nếu ID trùng hoặc không tồn tại, plugin tạm ẩn liên kết thay vì đoán. `relations: []` giữ cú pháp ID khi xóa hết liên kết.

## Lưu trữ Markdown thuần + JSON (P08–P13)

File mới `*.mindmap.md` không cần frontmatter hoặc ID. Trong Better Sidebar, plugin đọc/tạo `*.mindmap.json` cùng thư mục khi lưu cấu hình hoặc quan hệ; UUID được sinh cho đầu mút liên kết. Các thao tác sửa/di chuyển node trên GUI giữ ID qua remap đã kiểm chứng. Sửa cấu trúc thô có thể làm quan hệ tạm ẩn để tránh nối nhầm. Frontmatter không thuộc Mindmap được giữ lại.

- `Tùy chỉnh → Tách cấu hình sang JSON`: chuyển đổi file inline cũ có xác nhận và yêu cầu tải sao lưu; không tự chuyển đổi. Nếu file thường `foo.md`, JSON là `foo.md.mindmap.json`; dùng View as Mindmap để mở lại (không chiếm trình đọc MD thông thường).
- Native/Studio chỉ đọc file gốc: nhập JSON được người dùng chọn và xuất cặp MD + JSON; không có ghi trực tiếp hoặc tự dò file qua API riêng.
- Better Sidebar: menu thư mục Tạo Mindmap tạo đủ cặp MD + JSON; MD thuần đã tồn tại có thể tạo JSON khi lưu lần đầu. Menu Sao chép cặp Mindmap giữ nguyên bản nguồn; không có API đồng bộ atomic rename/move/delete hoặc hook lifecycle công khai. Hãy thao tác cả hai file bằng công cụ host; không tự ẩn hoặc xóa file.
- Hai lần ghi không nguyên tử. JSON có thể giữ `current` và `pending` để khôi phục theo fingerprint của MD; không tự ghi đè khi không khớp hoặc mất quyền. Không xóa JSON dang dở nếu chưa sao lưu. Cần nghiệm thu host desktop/mobile thực tế.

### Nối node trực tiếp (P14)
Bật Sửa node, chọn node và kéo cổng xanh tới node đích. Thả vùng trống rồi nhập tên để tạo node kết quả dưới gốc tài liệu. Ctrl/Command/Shift + click để thêm/bỏ nguồn; trên mobile nhấn giữ hoặc bật nút chọn nhiều rồi chạm các node. Kéo cổng của nhóm để tạo tất cả đường nối trong một lần Undo. Chạm đường nối để đổi nét/mũi tên/màu/nhãn/xóa; kéo cổng cam để đổi đầu mút. Khi zoom nhỏ chỉ hiện một hoặc hai cổng để tránh vùng chạm chồng nhau. Nút xuất trong thanh sửa node Native xuất cặp MD + JSON ở chế độ sidecar. Tay nắm di chuyển nhánh vẫn riêng biệt; menu ⛓ là phương án bổ trợ. Lưu/xuất theo cơ chế MD + JSON hiện có hoặc định dạng cũ. Chưa nghiệm thu trực tiếp desktop/mobile.

### P15 — Thao tác và độ ổn định

Kéo cổng xanh ra vùng trống, nhập tên kết quả. Một nguồn tạo node con; nhiều nguồn tự tìm nhánh chung gần nhất và vị trí chèn Markdown hợp lệ, kể cả gốc ảo, nhiều H1 và danh sách. Layout tự bố trí node, chưa đặt tọa độ tự do. Ctrl/Shift + click hoặc Shift + kéo vùng trống để thêm nguồn; nút `▧` bật kéo vùng chọn trên desktop/mobile. Toolbar nhóm cho phép nối, chuyển vào cha mới, nhân bản hoặc xóa các nhánh đã chọn trong một bước Undo; nhánh con nằm trong nhánh cha được tính một lần. Nếu không thể chỉnh sửa an toàn, không áp dụng bất kỳ phần nào của nhóm. Kéo sát mép để tự pan; Connected graph giữ camera, cải thiện xếp cột và tách đầu mút đường nối bằng heuristic, chưa định tuyến tránh mọi vật cản. Tùy chỉnh bật/tắt riêng đường phân cấp và quan hệ logic; lưu vào JSON nếu dùng sidecar. Chọn đường nối, Enter/✓ để lưu nhãn. Khi sửa MD bên ngoài làm mất ánh xạ UUID, dùng Khôi phục liên kết và xác nhận các đầu mút, không tự đoán hoặc xóa. Không thêm file thứ ba, không tự chuyển đổi file cũ. [File mẫu P15](./examples/p15-reliability.mindmap.md). Chưa nghiệm thu trực tiếp DSH desktop/mobile.

### Vòng đời cặp tệp
Better Sidebar tạo đủ cặp tệp, kiểm tra tệp đi kèm và cho phép khôi phục JSON rỗng có xác nhận. Không tự xóa file mồ côi hoặc ghi đè cấu hình có dữ liệu. Đổi tên, di chuyển và xóa cả hai tệp thủ công cho tới khi API host hỗ trợ.

Fit tính cả đường nối và nhãn đang hiển thị; xếp hạng graph dùng thứ tự topo ban đầu và kiểm tra chu trình bằng chỉ số. Định tuyến theo heuristic; chưa nghiệm thu thiết bị thực tế.

- Chọn **Quét cặp Mindmap trong thư mục** để kiểm tra tên cặp tệp trong thư mục và thư mục con (giới hạn lượt quét, chỉ đọc tên, bỏ qua liên kết mềm, báo kết quả không đầy đủ). **Khôi phục JSON từ bản sao** chỉ khôi phục bản sao khớp MD vào JSON thiếu/rỗng, không ghi đè dữ liệu.

- Sao chép sang thư mục khác: chọn **Chọn cặp Mindmap để sao chép** tại file nguồn, rồi **Dán cặp Mindmap** tại thư mục đích. Giữ nguyên cặp nguồn; từ chối cặp không khớp phiên bản. Không tự di chuyển/xóa hoặc thêm file cấu hình thứ ba.

### Hội tụ thông minh (P20)

Trong Tree, node kết quả của nhiều nguồn tự bố trí ở tầng tiếp theo; cấu trúc Markdown không đổi. Các đường cùng kiểu dùng chung trục vuông góc khi không vướng node; đường khác kiểu hoặc bị cản vẫn vẽ riêng. Two-sided và Org chart giữ bố cục riêng. Xem [P20](docs/projects/connected-mindmap/P20.md) về giới hạn và nghiệm thu.

### Chuyển đổi hàng loạt Mindmap cũ (P21)

Trong Better Sidebar, lưu và đóng tab đang chỉnh sửa, mở menu thư mục rồi chọn **Chuyển đổi Mindmap cũ sang MD + JSON**. Xem trước tối đa 40 file mỗi lượt (gồm thư mục con), tải và kiểm tra bản sao JSON chứa nguyên văn Markdown gốc, sau đó xác nhận. Bỏ qua file đã có JSON, tên cặp không rõ, Mindmap đang mở, liên kết lỗi và symlink; dừng ở lỗi ghi đầu tiên. Phần xem trước liệt kê tối đa năm ví dụ bị bỏ qua và ghi rõ số mục chưa hiển thị; quét thư mục con hẹp hơn để xem chi tiết. Không chuyển Markdown thông thường không có dấu nhận diện. File `.md` đã tách cấu hình mở lại dưới dạng Mindmap nếu JSON hợp lệ và khớp nội dung. Native Files vẫn chỉ đọc.
