# Zotero SI Peek

**SI Peek 的新增功能使用 ChatGPT 开发，并通过 ChatGPT 发布到 GitHub。** 原版 PDF Figure 由 Polygon 开发。

The SI Peek enhancements were developed and published on GitHub using ChatGPT. The original PDF Figure plugin was created by Polygon.

Zotero 正文补充信息（Supporting Information, SI）图表快捷预览插件。

An unofficial enhancement of [PDF Figure](https://github.com/MuiseDestiny/zotero-figure) by Polygon. Based on upstream [v1.0.9](https://github.com/MuiseDestiny/zotero-figure/releases/tag/v1.0.9) (release commit `fbe5841`), not affiliated with or endorsed by the original author.

## 功能 / Features

- 同时引用多张图表时，预览卡片按正文引用顺序排列，并在标题中显示图表编号。

- 在 Zotero PDF 阅读器内点击正文中的 Fig. S22、Figure S23a、Table S2 等引用，快捷预览补充材料中的对应图表。
- 自动检索同一文献条目下本地可用的 Word（DOCX）与 PDF 附件，不要求把 Word 转换成 PDF。
- 显示原始图注及表格；拖动「图后内容」滑块，逐段展开 DOCX 图注后文本，或查看 PDF 当前页图表下方的区域。
- 原 PDF Figure 的图、表、公式检测工作流保留；SI Peek 的新增功能在本地运行，不发送文献附件到网络服务。

Windows now previews common embedded TIFF images in DOCX files without extra software. Results follow citation order, and the PDF slider stops before the next detected figure or table on the same page.

Click SI figure/table references in the PDF reader to preview matching figures, captions and tables from locally available DOCX or PDF sibling attachments. A slider optionally reveals extra text after the caption or the PDF area below the crop.

## 截图与笔记 / Screenshots and notes

1. 点击正文的 SI 图号，在预览图上方点「框选截图」，拖动选择区域。
2. 点「复制截图」可直接粘贴到其他应用。点「保存到正文左栏」可在正文引用附近创建带有 SI Peek 标签的便签批注。
3. 打开右侧笔记，将左栏缩略图拖到笔记编辑区，或点「插入当前笔记」。截图与引注会插入当前光标处。引注页码指向正文引用页。

左栏缩略图依赖本机 Zotero 数据目录下的 `si-peek-shots` 文件夹和 SI Peek 标签。PNG 不随批注同步，删除批注后可能仍保留在本机。插入笔记的图片由 Zotero 管理。框选针对预览图片，暂不支持 Word 原生表格和图后文字。

Select a region in a preview image to copy it or save it as a note annotation in the main PDF. Drag the sidebar thumbnail into the open note or use the insert button. Sidebar PNG files are local to this device. The citation points to the page in the main article.

## 安装

1. 从 [Releases](https://github.com/xumeng65/zotero-si-peek/releases) 下载对应的 `.xpi`。
2. Zotero → 工具（Tools）→ 插件（Plugins）→ 齿轮 → 从文件安装插件（Install Plugin From File）。
3. 保持正文 PDF 和 SI 附件在同一文献条目下；确保附件已下载到本机。

**注意：** 当前补丁沿用原插件 ID `zoterofigure@polygon.org` 与其缓存路径，因此会覆盖原版 PDF Figure，不能并行安装。建议先备份原安装包，关闭该插件的自动更新。此版保留上游更新地址，自动更新可能覆盖 SI Peek 功能。

## 兼容性与限制

- 上游清单声明 Zotero 9.0–11.*；本地 1.0.10.3 的 DOCX TIFF 和蓝色 SI 图号预览在 macOS Zotero 10.0.11 实测通过。
- 1.0.10.7 通过 90 项逻辑与模拟测试。已在 macOS 的 Zotero 10.0.11 实测 Word SI 框选、复制、左栏显示、重开恢复和插入笔记。
- Word 按编号图注和相邻图片、表格匹配。在不规则排版、浮动图片、非标准图注中可能匹配失败；不支持旧版 .doc、外链图片及所有复杂 Word 对象。
- Windows 可直接预览 DOCX 中常见的 8 位灰度和 RGB/RGBA TIFF，无需另装软件。支持未压缩、LZW 和 PackBits 等编码，仅读取第一页。macOS 继续使用系统 sips。
- Word 图后说明按段落展开，遇到下一图表/图注即停止（最多 30 段）；不保证保留原始复杂排版。PDF 滑块最多展开至同页下方下一张已识别图表的上边缘。若未识别到下一张图表，则最多展开至页底。
- 上游可选公式 OCR 及其隐私设置仍属于原项目；请参阅上游说明。

## 源码与构建

本仓库收录新增功能的源码、构建脚本和合成测试。完整上游对应源码见 [v1.0.9 源码](https://github.com/MuiseDestiny/zotero-figure/tree/v1.0.9)；上游发行包见 [v1.0.9 Release](https://github.com/MuiseDestiny/zotero-figure/releases/tag/v1.0.9)。

将官方 1.0.9 XPI 下载到本地，并执行（Python 3）：

```sh
python3 build.py /path/to/original-1.0.9.xpi ./PDF-Figure-SI-Peek-1.0.10.7.xpi
```

构建脚本针对原版 1.0.9 的 JS bundle 进行确定性代码插入，并核验版本、插件 ID、插入锚点与 ZIP 完整性。源代码文件：`si-peek.js`、`si-docx.js`、`si-click.js`、`si-context.js`、`si-capture.js`、`si-tiff.js`。运行测试（macOS JavaScriptCore）：

```sh
python3 test-docx-fixture.py
python3 test-tiff.py
JSC=/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc
"$JSC" si-peek.js si-docx.js si-click.js si-context.js si-capture.js si-tiff.js test.js test-docx.js test-click.js test-context.js test-capture.js fixture-test-generated.js
```

## 致谢与许可证 / Credits and license

- Original PDF Figure / Zotero Figure by Polygon (MuiseDestiny): https://github.com/MuiseDestiny/zotero-figure.
- SI Peek modifications are released under GNU AGPL-3.0-or-later; see [LICENSE](LICENSE).
- Third-party components retain their own licenses and attributions.
- This is an independent, experimental derivative, not an official upstream release.
