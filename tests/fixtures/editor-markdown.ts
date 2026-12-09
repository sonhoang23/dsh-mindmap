export const MIXED = [
  '---', 'markmap: {wrapWidth: 400}', '# preserve YAML comment', '---', '',
  '# Kho kiến thức 🌱', '', 'Ghi chú **gốc**.', '', '## Trùng tên', '',
  '- [x] Công việc [link](https://example.com)', '  - 子节点', '  - 子节点', '',
  '  Ghi chú của mục.', '', '1. Một', '2. Hai', '', '## Trùng tên', '',
  '| Cột | Giá trị |', '| --- | --- |', '| a | b |', '',
  '```md', '## Không phải heading', '- Không phải node', '```', '',
  '<!-- preserve hidden comment -->', '', '[ref]: https://example.com', '',
  '## Kết thúc', '- item', '',
].join('\n')
export const SIMPLE = '# Root\n\n## A\n- one\n  - inner\n- two\n\n## B\n- three\n'
export const TITLE_ROOT = '---\ntitle: Synthetic\n---\n# A\n# B\n'
export const SETEXT = 'Heading\n=======\n\n- list\n'
