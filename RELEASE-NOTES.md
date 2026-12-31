# v1.0.10.7 — SI Peek preview

**SI Peek 的新增功能使用 ChatGPT 开发，并通过 ChatGPT 发布到 GitHub。** 原版 PDF Figure 由 Polygon 开发。

The SI Peek enhancements were developed and published on GitHub using ChatGPT. The original PDF Figure plugin was created by Polygon.

## 更新

- **Windows TIFF 预览**　现在可以直接预览 Word（DOCX）补充材料中常见的 TIFF 图片，无需额外安装软件。

## 修复

- **多图预览顺序错误**　此前，点击正文中的 “Supplementary Figs. 9 and 10a” 时，弹窗可能先显示 S10，再显示 S9。现在预览卡片按正文引用顺序排列，先显示 S9，再显示 S10。
- **PDF 图后内容混入下一张图表**　此前，将 S9 的「图后内容」滑块拉到 100% 会展开到页底，可能重复显示 S9 的图注，并带出同页的 S10 和它的图注。现在滑块会在同页下一张已识别图表前停止。若完整匹配到已显示的图注，也会跳过这段重复文字。

## Updates

- **TIFF previews on Windows** — Preview common TIFF images embedded in DOCX supplementary files without installing additional software.

## Fixes

- **Preview order** — Clicking “Supplementary Figs. 9 and 10a” could show S10 before S9. Cards now follow the citation order, showing S9 first in this example.
- **PDF preview boundaries** — Moving the slider to 100% used to reveal the rest of the page, sometimes repeating the S9 caption and including S10 and its caption. The slider now stops before the next detected figure or table on the same page and skips an already displayed caption when its text matches in full.

## 安装 / Installation

下载下方的 **PDF-Figure-SI-Peek-1.0.10.7.xpi**，在 Zotero 的「工具 → 插件 → 齿轮 → 从文件安装插件」中选择该文件。与原版 PDF Figure 共用插件 ID，安装会替换原版或旧版。

Install the XPI via Tools → Plugins → gear → Install Plugin From File. This replaces PDF Figure or a previous SI Peek version using the same plugin ID.
