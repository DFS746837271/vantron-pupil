; 万创·图瞳 0.5.29 测试版 Inno Setup 安装脚本
; 入口：万创·图瞳.exe（启动器）。运行时\ 内保存原生内核、WebView2Loader.dll 与 render。
; 编译：ISCC.exe pupil.iss（Inno Setup 6.7.4；简体中文语言文件见同目录）。

#define AppName "万创·图瞳"
#define AppVersion "0.5.29"
#define AppBuild "0.5.29 测试版"
#define SourceDir "..\万创·图瞳-0.5.29-测试版"

[Setup]
AppId={{3F4B975A-3A1C-4D86-9F1B-6C2FA2E7D9B4}
AppName={#AppName}
AppVersion={#AppVersion}
AppVerName={#AppName} {#AppBuild}
AppPublisher={#AppName}
VersionInfoVersion=0.5.29.0
VersionInfoCompany={#AppName}
VersionInfoDescription={#AppName} {#AppBuild} 安装程序
VersionInfoProductName={#AppName}
VersionInfoProductVersion={#AppVersion}
VersionInfoTextVersion={#AppBuild}
DefaultDirName={localappdata}\Programs\VantronPupil
DefaultGroupName={#AppName}
DisableProgramGroupPage=yes
DisableStartupPrompt=yes
PrivilegesRequired=lowest
PrivilegesRequiredOverridesAllowed=commandline
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0
OutputDir=..
#ifdef Light
OutputBaseFilename=万创·图瞳-0.5.29-测试版-轻量安装程序
#else
OutputBaseFilename=万创·图瞳-0.5.29-测试版-安装程序
#endif
SetupIconFile=..\modules\app.ico
UninstallDisplayIcon={app}\万创·图瞳.exe
UninstallDisplayName={#AppName} {#AppBuild}
Compression=lzma2/ultra64
LZMANumFastBytes=128
SolidCompression=yes
WizardStyle=modern
ShowLanguageDialog=no
CloseApplications=yes
RestartApplications=no
AllowNoIcons=yes
UsePreviousAppDir=yes
DisableDirPage=no
DisableReadyPage=no
AppendDefaultDirName=yes
UsePreviousTasks=yes
CloseApplicationsFilter=万创·图瞳.exe,图瞳预览.exe,图瞳内核.exe,视频预览.exe,模型预览.exe,*.dll

[Languages]
Name: "chinesesimplified"; MessagesFile: "ChineseSimplified.isl"

[Tasks]
Name: "compact"; Description: "节省磁盘空间（支持时压缩预览组件）"; Flags: checkedonce
Name: "desktopicon"; Description: "创建桌面快捷方式（推荐）"; GroupDescription: "附加任务："; Flags: checkedonce

#ifndef Light
[Types]
Name: "full"; Description: "完整安装（含机械 CAD、Revit 工程解析）"
Name: "slim"; Description: "轻量安装（省去工程解析组件）"
Name: "custom"; Description: "自定义安装"; Flags: iscustom

[Components]
Name: "core"; Description: "图瞳主程序和常用预览"; Types: full slim custom; Flags: fixed
Name: "engine"; Description: "工程解析组件（SolidWorks、CATIA、Revit 等）"; Types: full
#endif

[Files]
#ifndef Light
Source: "{#SourceDir}\运行时\三维扩展\*.tar.xz"; DestDir: "{app}\运行时\三维扩展"; Components: engine; Flags: ignoreversion nocompression
#endif
Source: "{#SourceDir}\*"; Excludes: "*.tar.xz,运行时\三维扩展\cad.zip,运行时\三维扩展\rvt-gltf.exe"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs
Source: "..\安装说明.txt"; DestDir: "{app}"; Flags: ignoreversion

[Icons]
Name: "{group}\{#AppName}"; Filename: "{app}\万创·图瞳.exe"; WorkingDir: "{app}"; IconFilename: "{app}\万创·图瞳.exe"; Comment: "{#AppName} {#AppBuild}"
Name: "{group}\使用说明"; Filename: "{app}\README.md"; WorkingDir: "{app}"; IconFilename: "{sys}\notepad.exe"; Comment: "阅读使用说明"
Name: "{group}\卸载 {#AppName}"; Filename: "{uninstallexe}"; Comment: "卸载 {#AppName}"
Name: "{autodesktop}\{#AppName}"; Filename: "{app}\万创·图瞳.exe"; WorkingDir: "{app}"; IconFilename: "{app}\万创·图瞳.exe"; Comment: "{#AppName} {#AppBuild}"; Tasks: desktopicon

[Run]
Filename: "{app}\万创·图瞳.exe"; Description: "立即启动 {#AppName}"; Flags: nowait postinstall skipifsilent

[UninstallRun]
Filename: "{app}\万创·图瞳.exe"; Parameters: "--remove-default-registration"; Flags: runhidden waituntilterminated skipifdoesntexist; RunOnceId: "VantronPupil.Defaults"

[Code]
function ExistingInstall: Boolean;
begin
  Result := FileExists(AddBackslash(WizardDirValue) + '万创·图瞳.exe') and
    FileExists(AddBackslash(WizardDirValue) + '运行时\WebView2Loader.dll');
end;

procedure CurPageChanged(CurPageID: Integer);
begin
  if CurPageID = wpSelectDir then begin
    if ExistingInstall then
      WizardForm.SelectDirLabel.Caption := '检测到已安装的图瞳。保留下方目录即可覆盖更新，资料库和个人设置将保留。'
    else
      WizardForm.SelectDirLabel.Caption := '点击“浏览”自定义安装目录。更新旧版时，请选择原来的图瞳安装目录。';
  end;
#ifdef Light
  if CurPageID = wpSelectDir then WizardForm.SelectDirLabel.Caption := '轻量版不含机械 CAD、Revit 工程解析组件。覆盖安装将移除原版对应组件，保留资料库和设置。';
#endif
  if CurPageID = wpReady then begin
    if ExistingInstall then WizardForm.NextButton.Caption := '覆盖更新(&U)'
    else WizardForm.NextButton.Caption := '安装(&I)';
  end;
end;

function FileAttrs(Path: String): LongWord;
  external 'GetFileAttributesW@kernel32.dll stdcall';

function RegularDir(Path: String): Boolean;
begin
  Result := DirExists(Path) and ((FileAttrs(Path) and $400) = 0);
end;

procedure Retire(Relative, Expected: String);
var
  Path: String;
begin
  Path := ExpandConstant('{app}\运行时\') + Relative;
  if not FileExists(Path) then Exit;
  if not RegularDir(ExtractFileDir(Path)) or ((FileAttrs(Path) and $400) <> 0) then Exit;
  try
    if CompareText(GetSHA256OfFile(Path), Expected) = 0 then
      if not DeleteFile(Path) then Log('旧版组件被占用 ' + Path);
  except
    Log('保留未能核对的旧版文件 ' + Path);
  end;
end;

procedure CurStepChanged(CurStep: TSetupStep);
var
  Runtime, Args: String;
  Status: Integer;
begin
  if CurStep <> ssPostInstall then Exit;
  Runtime := ExpandConstant('{app}\运行时');
  if not RegularDir(ExpandConstant('{app}')) or not RegularDir(Runtime) then Exit;
  if RegularDir(Runtime + '\plugins') then begin
    #include "retired.iss"
  end;
  if RegularDir(Runtime + '\三维扩展') then begin
    if RegularDir(Runtime + '\三维扩展\assets') then begin
      Retire('三维扩展\assets\office-P2VCSDCP.js','1641eb51f799b8c65944624b0af65d29f118bf13c156ce04ad7eaa9b9cac7be8');
      Retire('三维扩展\assets\pixel-5IQC2KCF.js','db671063d5b6cf23fbd99625191a258a5cf7ade77a68e6cf5f41ead0e566525e');
      Retire('三维扩展\assets\plot-76NPDTVI.js','e96b2d3fc034303a20645a319aca3f3b74c35acc0c188c652777fa6ccf6e61cb');
      Retire('三维扩展\assets\3MFLoader-4AN3V6JR.js','df675b528511bf0f42400479220bf7bf0e61fae28aa4a00f0fa5381087ea26b0');
      Retire('三维扩展\assets\capture-I652TUUM.js','d5bef5c86aa8cb3c0373568f7a8edc8f221cdd3f603a4fc17d54930658af3897');
      Retire('三维扩展\assets\chunk-3JOYBBJ2.js','3f8e290b623a707676db5014aab663006e6b3a926835accd340b74d957857c9d');
      Retire('三维扩展\assets\chunk-C3AGWUV2.js','822fb1f3e6d291cf6d599be56d8e99dcedb008004bce670224d5dfc031a6c63e');
      Retire('三维扩展\assets\chunk-T2JOSCPC.js','fc5844f027d1f801ee3be4c9ae6e092d3c32a1ffe100bec552c0223b72163e86');
      Retire('三维扩展\assets\codec-JKAUGFOV.js','635077a1fb5463227e9e4c20ff79e900f55e0ebb7e416b6e5d663638fbab62fa');
      Retire('三维扩展\assets\dist-2725HLE5.js','cd9bee9b99537a990456ca02bdd4746450c06c6d3ad3315d9c350fbc338d4820');
      Retire('三维扩展\assets\dist-ZBJYHSAV.js','37980711173ad8510e886600512e7d568d0ca818df0589b685657eb99e9008c4');
      Retire('三维扩展\assets\image-ktx2-DV335BXH.js','d939a18303fd19f728153fba4169c3e011bc931f0621650ae18767579eb967c7');
      Retire('三维扩展\assets\image-WZ2WXVE3.js','257d780f1298181f7f86a23618bfc3a459cbdba66e363c375d8f61416ed84705');
      Retire('三维扩展\assets\jpeg2000-RBV4OUG6.js','80824da78fb9cfa103fee5b37a881b778ee99c91f4bd5bbd403825d92584a41a');
    end;
    Retire('三维扩展\cad.zip','DCA7E72EBA347D8811254D971482A96752F6013729AB6923E57982C45F7AA7C6');
    Retire('三维扩展\rvt-gltf.exe','6F1180BCF1ABB9B2961851B32830F516B0A43F34D390BC3095B0E92B0F806568');
#ifndef Light
    if not WizardIsComponentSelected('engine') then
#endif
    begin
      Retire('三维扩展\cad.tar.xz','{#GetSHA256OfFile(SourceDir + "\运行时\三维扩展\cad.tar.xz")}');
      Retire('三维扩展\rvt.tar.xz','{#GetSHA256OfFile(SourceDir + "\运行时\三维扩展\rvt.tar.xz")}');
    end;
  end;
  if not WizardIsTaskSelected('compact') then Exit;
  WizardForm.StatusLabel.Caption := '正在压缩预览组件…';
  Args := '/C /Q /I /EXE:LZX ' +
    #include "compact-files.iss"
  if Exec(ExpandConstant('{sys}\compact.exe'), Args, Runtime, SW_HIDE, ewWaitUntilTerminated, Status) then
    Log(Format('compact exit %d', [Status]))
  else
    Log('透明压缩不可用，保留正常安装文件。');
end;
