# Zotero SI Peek

**SI Peek 的新增功能使用 ChatGPT 开发，并通过 ChatGPT 发布到 GitHub。** 原版 PDF Figure 由 Polygon 开发。

The SI Peek enhancements were developed and published on GitHub using ChatGPT. The original PDF Figure plugin was created by Polygon.

Zotero 正文补充信息（Supporting Information, SI）图表快捷预览插件。

An unofficial enhancement of [PDF Figure](https://github.com/MuiseDestiny/zotero-figure) by Polygon. Based on upstream [v1.0.9](https://github.com/MuiseDestiny/zotero-figure/releases/tag/v1.0.9) (release commit `fbe5841`), not affiliated with or endorsed by the original author.

## 功能 / Features

- 在 Zotero PDF 阅读器内点击正文中的 Fig. S22、Figure S23a、Table S2 等引用，快捷预览补充材料中的对应图表。
- 自动检索同一文献条目下本地可用的 Word（DOCX）与 PDF 附件，不要求把 Word 转换成 PDF。
- 显示原始图注及表格；拖动「图后内容」滑块，逐段展开 DOCX 图注后文本，或查看 PDF 当前页图表下方的区域。
- 原 PDF Figure 的图、表、公式检测工作流保留；SI Peek 的新增功能在本地运行，不发送文献附件到网络服务。

Click SI figure/table references in the PDF reader to preview matching figures, captions and tables from locally available DOCX or PDF sibling attachments. A slider optionally reveals extra text after the caption or the PDF area below the crop.

## 安装

1. 从 [Releases](https://github.com/xumeng65/zotero-si-peek/releases) 下载对应的 `.xpi`。
2. Zotero → 工具（Tools）→ 插件（Plugins）→ 齿轮 → 从文件安装插件（Install Plugin From File）。
3. 保持正文 PDF 和 SI 附件在同一文献条目下；确保附件已下载到本机。

**注意：** 当前补丁沿用原插件 ID `zoterofigure@polygon.org` 与其缓存路径，因此会覆盖原版 PDF Figure，不能并行安装。建议先备份原安装包，关闭该插件的自动更新。此版保留上游更新地址，自动更新可能覆盖 SI Peek 功能。

## 兼容性与限制

- 上游清单声明 Zotero 9.0–11.*；本地 1.0.10.3 的 DOCX TIFF 和蓝色 SI 图号预览在 macOS Zotero 10.0.11 实测通过。
- 1.0.10.4 的新增滑块通过逻辑与模拟测试，尚未独立完成跨平台实际阅读器验证。
- Word 按编号图注和相邻图片、表格匹配。在不规则排版、浮动图片、非标准图注中可能匹配失败；不支持旧版 .doc、外链图片及所有复杂 Word 对象。
- macOS 内嵌 TIFF 转换使用系统 sips；其他系统的 TIFF 支持尚未验证。
- Word 图后说明按段落展开，遇到下一图表/图注即停止（最多 30 段）；不保证保留原始复杂排版。PDF 滑块仅支持当前页下方区域，可能包含其他正文。
- 上游可选公式 OCR 及其隐私设置仍属于原项目；请参阅上游说明。

## 源码与构建

本仓库收录新增功能的源码、构建脚本和合成测试。完整上游对应源码见 [v1.0.9 源码](https://github.com/MuiseDestiny/zotero-figure/tree/v1.0.9)；上游发行包见 [v1.0.9 Release](https://github.com/MuiseDestiny/zotero-figure/releases/tag/v1.0.9)。

将官方 1.0.9 XPI 下载到本地，并执行（Python 3）：

```sh
python3 build.py /path/to/original-1.0.9.xpi ./PDF-Figure-SI-Peek-1.0.10.4.xpi
```

构建脚本针对原版 1.0.9 的 JS bundle 进行确定性代码插入，并核验版本、插件 ID、插入锚点与 ZIP 完整性。源代码文件：`si-peek.js`、`si-docx.js`、`si-click.js`、`si-context.js`。运行测试（macOS JavaScriptCore）：

```sh
python3 test-docx-fixture.py
JSC=/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc
"$JSC" si-peek.js si-docx.js si-click.js si-context.js test.js test-docx.js test-click.js test-context.js fixture-test-generated.js
```

## 致谢与许可证 / Credits and license

- Original PDF Figure / Zotero Figure by Polygon (MuiseDestiny): https://github.com/MuiseDestiny/zotero-figure.
- SI Peek modifications are released under GNU AGPL-3.0-or-later; see [LICENSE](LICENSE).
- Third-party components retain their own licenses and attributions.
- This is an independent, experimental derivative, not an official upstream release.
