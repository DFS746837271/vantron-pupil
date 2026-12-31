# 万创·图瞳 · Vantron Pupil

[下载扩展源码 · Download source ZIP](./vantron-pupil-0.5.29-source.zip) · [简体中文](#功能一览) · [English](#english)

**Windows 万能文件预览器 · Universal File Viewer for Windows**

一款软件查看图片、设计源文件、PDF、CAD 图纸、三维模型、视频和办公文档。拖入文件即可预览，也可以搜索本地磁盘，按文件格式筛选。

View images, design files, PDFs, CAD drawings, 3D models, videos and documents. Search local drives, check dimensions, scan pages and convert images.

Windows x64 · 0.5.29 测试版 · 扩展源码采用 [GPL-3.0-only](LICENSE)

[快速体验](#快速体验) · [格式支持与测试记录](0.5.29-格式等级与复核.md) · [桌面端说明](说明.md) · [构建指南](BUILD.md)

## 功能一览

- **多格式预览**　查看图片、设计稿和文档，播放视频，旋转三维模型，切换线框或实体视图。
- **尺寸测量**　读取 PDF 页面、成品框和出血框，查看三维模型的包围盒尺寸，与 A4 纸等常见物品对比。
- **全盘搜索**　按名称、路径、磁盘和格式筛选文件，双击预览或调用系统默认应用。
- **合同扫描**　粘贴照片，识别纸边、矫正透视、增强文字，拖动调整页序，导出图片或多页 PDF。
- **常用工具**　屏幕取色、常用图片格式转换、真实文件格式识别、压缩包目录浏览与单项提取。
- **界面与偏好**　支持明暗主题、最近打开、收藏和 Windows 文件关联管理。

## 支持的格式

| 类别 | 代表格式 | 预览内容 |
| --- | --- | --- |
| 图片与摄影 | JPG、PNG、GIF、WebP、TIFF、HEIC、AVIF、JXL、EXR、DNG、CR2、NEF | 原图、色调映射或相机内嵌图 |
| 设计与印刷 | PSD、PSB、AI、CDR、CMX、EPS、SVG、PDF、INDD、Sketch | 画面、页面尺寸或工程缩略图 |
| CAD 与三维 | DWG、DXF、STEP、IGES、3DM、SKP、OBJ、FBX、GLB、STL、3MF | 图纸、几何、线框和尺寸 |
| 三维工程与点云 | BLEND、MAX、C4D、IFC、RVT、LAS、LAZ、SPLAT | 可读模型、点云、内嵌图或文件信息 |
| 视频与音频 | MP4、MOV、MKV、AVI、WebM、MXF、MP3、WAV、FLAC | 本地播放，受编码和解码组件限制 |
| 视频工程与动画 | PRPROJ、AEP、Lottie、TGS、SVGA、PAG、RIV、SWF | 关联素材、部分动画或工程参数 |
| 办公与阅读 | DOCX、XLSX、PPTX、WPS、OFD、EPUB、EML、MSG | 可读文字、表格或邮件内容 |
| 压缩包与镜像 | ZIP、7Z、RAR、TAR、GZ、ISO | 目录、选中条目的预览或提取 |
| 刺绣与绘图 | DST、PES、JEF、PLT、HPGL、CF2、CFF2 | 针迹和基础路径 |

源码包中的 `modules/MediaTypes.cs` 列出全部登记后缀 · [查看格式限制](0.5.29-格式等级与复核.md)

## 快速体验

没有桌面内核也可以使用合同扫描模块。下载并解压上方源码包，在解压后的根目录用 Node.js 运行下面的命令。

```sh
node offline.cjs
```

用 Edge 或 Chrome 打开生成的 **合同扫描-离线版.html**，粘贴一张纸质文件照片，检查四角后导出。生成离线页无需安装 npm 依赖。

## 预览能力

全盘扫描可按 **402 个后缀** 筛选。选中文件能看到预计等级，扩展预览窗口会根据读取结果显示实际等级。

- **完整预览**　直接显示原图。
- **基础预览**　显示可读取的正文、路径、模型、动画或参数。
- **内嵌缩略图**　显示工程中保存的图片，可能只是局部素材。
- **仅识别格式**　列出文件，可选择其他应用打开。

专有工程的版本、外部引用和缓存都会影响结果。预览图不能替代生产校样。具体限制见[格式支持与测试记录](0.5.29-格式等级与复核.md)。

## 开源范围

本仓库提供 Windows 启动器、文件索引、预览扩展、扫描与测量工具、构建脚本和部分回归测试。桌面版基于指定的 0.4.8 Windows x64 发行包构建。**原版 Rust 内核源码、原版程序和安装包未包含在仓库中**，仅克隆本仓库无法从零编译完整桌面版。

| 源码包内目录 | 内容 |
| --- | --- |
| modules | C# 启动器、搜索索引、文件关联、播放器及前端功能 |
| modelkit | 三维模型、图片、文档、动画与压缩包预览 |
| installer | 自定义安装目录、组件选择与覆盖升级脚本 |
| qa | 单位换算、搜索与格式筛选测试 |

## 参与改进

欢迎提交兼容性问题。请写明文件后缀、生成软件及版本、文件大小、预期结果和实际显示的等级。请使用自制的最小示例，避免公开客户合同、联系方式、原始设计稿和本机路径。

## 许可

本项目原创扩展代码使用 [GNU GPL v3.0](LICENSE)（GPL-3.0-only）。第三方组件及其许可声明见[依赖说明](BUILD.md#第三方组件)。此授权不涵盖原版内核或第三方组件。

---

## English

**Vantron Pupil is a universal file viewer for Windows.** Open images, design files, PDFs, CAD drawings, 3D models, videos and documents in one place. Drag in a file or search local drives by name, path and file type.

### Features

- **Preview and inspect** images, documents and videos. Rotate 3D models, zoom in and switch between solid and wireframe views.
- **Check dimensions** using PDF page, trim and bleed boxes or a model’s bounding box. Compare sizes with an A4 sheet. Confirm the scale when a model has no reliable unit metadata.
- **Scan documents offline** from pasted photos. Detect page edges, correct perspective, enhance text and drag pages into order before exporting images or a multi-page PDF.
- **Find and organize files** with local indexing, format filters, favorites and recent files. Browse supported archives and extract individual entries.
- **Use built-in utilities** for color picking, image conversion and file type identification. Switch between light and dark themes.

### Supported formats

| Category | Examples | What you can see |
| --- | --- | --- |
| Images and RAW | JPG, PNG, GIF, TIFF, WebP, HEIC, AVIF, EXR, DNG, CR2, NEF | Decoded images, tone-mapped views or embedded previews |
| Design and print | PSD, PSB, AI, CDR, EPS, SVG, PDF, INDD, Sketch | Artwork, page dimensions or saved thumbnails |
| CAD and 3D | DWG, DXF, STEP, IGES, 3DM, SKP, OBJ, FBX, STL, GLB, 3MF | Drawings, geometry, wireframes and measurements |
| Scenes and point clouds | BLEND, MAX, C4D, IFC, RVT, LAS, LAZ, SPLAT | Available geometry, point clouds, thumbnails or metadata |
| Audio and video | MP4, MOV, MKV, AVI, WebM, MXF, MP3, WAV, FLAC | Playback depends on installed components and codecs |
| Projects and animation | PRPROJ, AEP, Lottie, TGS, SVGA, PAG, RIV, SWF | Linked media, supported animation features or metadata |
| Office and books | DOCX, XLSX, PPTX, WPS, OFD, EPUB, EML, MSG | Text, spreadsheet cells and email content |
| Archives | ZIP, 7Z, RAR, TAR, GZ, ISO | File lists and selected entries |
| Embroidery and plotting | DST, PES, JEF, PLT, HPGL, CF2, CFF2 | Stitch outlines and basic paths |

The index filters **402 file extensions**. Preview levels range from full rendering to partial content, embedded thumbnails or file identification only. Proprietary projects may require external assets or a saved preview.

### Try the standalone scanner

Download and extract the source ZIP above, then run `node offline.cjs` from the extracted directory and open `合同扫描-离线版.html` in Edge or Chrome. The scanner works without the desktop runtime or an npm install.

### Source and license

This repository contains the launcher, index, preview extensions, scanning and measurement tools, build scripts and selected tests. Building the desktop application requires the original Windows x64 0.4.8 distribution. The original Rust core, base binaries and installers are excluded. See the [build guide](BUILD.md) for prerequisites.

Original extension code is released under [GPL-3.0-only](LICENSE). Third-party components retain their own licenses.

