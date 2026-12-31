# 构建与验证

请先下载并解压[扩展源码包](./vantron-pupil-0.5.29-source.zip)，以下路径均相对于解压后的源码根目录。

## 可独立运行

在仓库根目录使用 Node.js 24 运行以下命令。搜索测试另需 Windows x64、PowerShell 7 和 .NET Framework 4.x。

```powershell
node offline.cjs
node qa/units.mjs
./qa/test-search.ps1
```

第一个命令生成合同扫描离线页面。后两项分别验证模型单位和文件索引。

## Windows 桌面版

准备 Node.js 24、npm、Python 3.11 或更新版本、PowerShell 7、.NET Framework 4.x 编译器和系统 tar.exe。运行预览需要 WebView2 Runtime。

1. 自行准备有权使用的 0.4.8 Windows x64 原版，解压到 `base/万创·图瞳-0.4.8/`，保留原有目录结构。主程序应为该目录下的 `万创·图瞳.exe`。构建脚本会校验文件摘要，其他版本不能直接替换。
2. 在根目录运行下列命令恢复依赖并构建。首次恢复需要联网，请逐步检查每条命令的退出状态。

```powershell
Invoke-WebRequest 'https://api.nuget.org/v3-flatcontainer/videolan.libvlc.windows/3.0.24/videolan.libvlc.windows.3.0.24.nupkg' -OutFile 'vendor/videolan.libvlc.windows.3.0.24.nupkg'
./modelkit/restore.ps1
python modelkit/pack-tools.py
node build.cjs
```

输出位于 `万创·图瞳-0.5.29-测试版/`。脚本会提取与校验原版资源，编译本地扩展并组装目录。构建失败时请先检查原版摘要、网络和磁盘空间。不要提交提取的资源、生成目录或本机配置。

如需制作安装包，在 Inno Setup 6.5 或更新版本中编译 `installer/pupil.iss`。定义 `Light` 可生成轻量版。重新分发前请单独核实原版与每项依赖的授权。

## 第三方组件

- [pdf-lib](https://github.com/Hopding/pdf-lib) 的浏览器版本位于 vendor，附带 MIT 许可（源码包内的 `vendor/LICENSE.md`）。
- LibVLC 与插件（源码包内的 `vendor/VideoLAN.txt`） 按原许可提供，仓库只包含构建清单及许可说明。
- WebView2、cadmpeg 与 rvt-rs（源码包内的 `modelkit/restore.ps1`） 由恢复脚本获取并校验。JavaScript 和 WebAssembly 依赖见 package.json（源码包内的 `modelkit/package.json`） 与锁文件。
- [Inno Setup 简体中文翻译](https://github.com/kira-96/Inno-Setup-Chinese-Simplified-Translation) 由原作者维护。打包前请从该项目取得对应版本，并保存到 installer/ChineseSimplified.isl。


