# v1.0.10.5 — SI Peek preview

**SI Peek 的新增功能使用 ChatGPT 开发，并通过 ChatGPT 发布到 GitHub。** 原版 PDF Figure 由 Polygon 开发。

The SI Peek enhancements were developed and published on GitHub using ChatGPT. The original PDF Figure plugin was created by Polygon.

本版为非官方衍生版本，基于 PDF Figure 1.0.9。

## 截图与笔记 / Screenshots and notes

1. 点击正文的 SI 图号，在预览图上方点「框选截图」，拖动选择区域。
2. 点「复制截图」可直接粘贴到其他应用。点「保存到正文左栏」可在正文引用附近创建带有 SI Peek 标签的便签批注。
3. 打开右侧笔记，将左栏缩略图拖到笔记编辑区，或点「插入当前笔记」。截图与引注会插入当前光标处。引注页码指向正文引用页。

左栏缩略图依赖本机 Zotero 数据目录下的 `si-peek-shots` 文件夹和 SI Peek 标签。PNG 不随批注同步，删除批注后可能仍保留在本机。插入笔记的图片由 Zotero 管理。框选针对预览图片，暂不支持 Word 原生表格和图后文字。

Select a region in a preview image to copy it or save it as a note annotation in the main PDF. Drag the sidebar thumbnail into the open note or use the insert button. Sidebar PNG files are local to this device. The citation points to the page in the main article.

1.0.10.5 通过 75 项逻辑与模拟测试。已在 macOS 的 Zotero 10.0.11 实测 Word SI 框选、复制、左栏显示、重开恢复和插入笔记。PDF SI 截图及其他平台尚未实机验证。

安装：工具 → 插件 → 从文件安装插件。沿用原插件 ID，会覆盖原版或先前的 SI Peek。更新地址仍指向上游，建议关闭该插件自动更新。

[上游对应源码 v1.0.9](https://github.com/MuiseDestiny/zotero-figure/tree/v1.0.9) · [SI Peek 补丁源码与构建脚本](https://github.com/xumeng65/zotero-si-peek/tree/v1.0.10.5)
