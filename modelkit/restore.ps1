$ErrorActionPreference='Stop'
Push-Location $PSScriptRoot
try{
 function Get-ModelComponent($file,$hash,$url){
  if(!(Test-Path -LiteralPath $file)){Invoke-WebRequest -Uri $url -OutFile $file}
  if((Get-FileHash -LiteralPath $file).Hash -ne $hash){throw "checksum mismatch: $file"}
 }
 Get-ModelComponent 'cad.zip' 'DCA7E72EBA347D8811254D971482A96752F6013729AB6923E57982C45F7AA7C6' 'https://github.com/cadmpeg/cadmpeg/releases/download/v0.7.19/cadmpeg-x86_64-pc-windows-msvc.zip'
 Get-ModelComponent 'rvt.zip' '71EA92A9C0A05708E8346C8ECDF8D0FBB0AA15348E72C2C74C24BFA0F7F1AF38' 'https://github.com/DrunkOnJava/rvt-rs/releases/download/v0.31.0/rvt-rs-v0.31.0-x86_64-pc-windows-msvc.zip'
 Get-ModelComponent 'webview.nupkg' 'D035807B2AABA871E8C014759626F566E96934E6CE6F0587056EE81D5228C373' 'https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/1.0.3405.78/microsoft.web.webview2.1.0.3405.78.nupkg'
 $null=New-Item -ItemType Directory -Path helpers -Force
 Add-Type -AssemblyName System.IO.Compression.FileSystem
 foreach($zip in 'cad.zip','rvt.zip'){
  $archive=[IO.Compression.ZipFile]::OpenRead((Join-Path $PWD $zip))
  try{
   foreach($entry in $archive.Entries){
    $name=$entry.Name
    if($name -notin 'rvt-gltf.exe','LICENSE','LICENSE-docs','NOTICE','README.md'){continue}
    if($zip -eq 'rvt.zip' -and $name -ne 'rvt-gltf.exe'){$name='rvt-'+$name}
    [IO.Compression.ZipFileExtensions]::ExtractToFile($entry,(Join-Path $PWD "helpers/$name"),$true)
   }
  }finally{$archive.Dispose()}
 }
 npm.cmd ci --ignore-scripts --no-audit --no-fund
 if($LASTEXITCODE){throw 'npm ci'}
}finally{Pop-Location}
