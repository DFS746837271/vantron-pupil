const fs=require('fs'),path=require('path'),crypto=require('crypto'),cp=require('child_process')
module.exports=(runtime,target,compiler)=>{
 const packageName='vendor/videolan.libvlc.windows.3.0.24.nupkg'
 if(crypto.createHash('sha256').update(fs.readFileSync(packageName)).digest('hex')!=='3da3f37ee2b2b10e5c788d830a3b513658c36521ea1b0f966ed86eb69f41ef3c')throw Error('Unexpected LibVLC package')
 const run=(exe,args)=>{
  const r=cp.spawnSync(exe,args,{windowsHide:true,encoding:'utf8'})
  if(r.status!==0)throw Error(r.error||r.stdout+r.stderr)
 }
 const selected=fs.readFileSync('installer/preview-plugins.txt','utf8').trim().split(/\r?\n/)
 if(selected.some(f=>!/^\w+\/lib\w+_plugin\.dll$/.test(f)))throw Error("Invalid plugin path")
 // Only local media input plugins. No network access, playlist, Lua or remote control modules.
 run('powershell.exe',['-NoProfile','-NonInteractive','-Command',"$ErrorActionPreference='Stop'; Add-Type -AssemblyName System.IO.Compression.FileSystem; "+
 "$allow=@{};Get-Content -LiteralPath 'installer/preview-plugins.txt' | ForEach-Object {$allow['plugins/'+$_]=$true};"+
 "$root=[IO.Path]::GetFullPath('"+runtime+"');$zip=[IO.Compression.ZipFile]::OpenRead((Resolve-Path '"+packageName+"').Path);"+
 "try{foreach($e in $zip.Entries){if(!$e.FullName.StartsWith('build/x64/')){continue};$p=$e.FullName.Substring(10);"+
 "if($p -notin 'libvlccore.dll','libvlc.dll' -and !$allow.ContainsKey($p)){continue};"+
 "$dest=Join-Path $root $p;[void][IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($dest));[IO.Compression.ZipFileExtensions]::ExtractToFile($e,$dest,$true)}}finally{$zip.Dispose()}"])
 const actual=fs.readdirSync(runtime+'/plugins',{recursive:true}).filter(n=>n.endsWith('.dll')).map(n=>n.replaceAll('\\','/')).sort()
 if(actual.join()!==selected.join())throw Error("Check the VLC plugin set in "+runtime)
 for(const f of ['LGPL-2.1.txt','GPL-2.0.txt','VideoLAN.txt'])fs.copyFileSync('vendor/'+f,target+'/docs/'+f)
 run(compiler,['/nologo','/target:winexe','/platform:x64','/optimize+','/codepage:65001','/utf8output','/r:System.Xml.Linq.dll','/r:System.Drawing.dll','/r:System.Windows.Forms.dll','/win32icon:modules\\app.ico','/out:'+path.join(runtime,'视频预览.exe'),...['ScanCache','Player','Decoder','Projects','AeCuts','MediaTypes'].map(f=>'modules\\'+f+'.cs')])
}
