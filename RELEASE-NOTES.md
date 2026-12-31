# v1.0.10.7 — SI Peek preview

**SI Peek 的新增功能使用 ChatGPT 开发，并通过 ChatGPT 发布到 GitHub。** 原版 PDF Figure 由 Polygon 开发。

The SI Peek enhancements were developed and published on GitHub using ChatGPT. The original PDF Figure plugin was created by Polygon.

## 更新内容

- Windows 支持直接预览 Word（DOCX）补充材料中常见的 TIFF 图片，无需额外安装软件。
- 多图预览按正文引用顺序排列。点击 Supplementary Figs. 9 and 10a 时，先显示 S9，再显示 S10。
- PDF「图后内容」滑块在同页下一张已识别图表前停止。完整匹配到已显示的图注时，跳过重复文字。

## Changes

- Preview common TIFF images embedded in DOCX files on Windows without additional software.
- Show numbered preview cards in citation order.
- Stop before the next detected figure or table on the same PDF page and skip duplicate captions when fully matched.

## 安装 / Installation

下载下方的 **PDF-Figure-SI-Peek-1.0.10.7.xpi**，在 Zotero 的「工具 → 插件 → 齿轮 → 从文件安装插件」中选择该文件。与原版 PDF Figure 共用插件 ID，安装会替换原版或旧版。

Install the XPI via Tools → Plugins → gear → Install Plugin From File. This replaces PDF Figure or a previous SI Peek version using the same plugin ID.
