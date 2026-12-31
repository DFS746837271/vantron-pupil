param([switch]$Benchmark)
$ErrorActionPreference='Stop'
$compiler=Join-Path $env:windir 'Microsoft.NET\Framework64\v4.0.30319\csc.exe'
$test=Join-Path ([IO.Path]::GetTempPath()) ('Pupil-check-'+[guid]::NewGuid().ToString('N')+'.exe')
Push-Location (Split-Path -Parent $PSScriptRoot)
try{
 $cases=@('qa\search058.cs')
 if($Benchmark){$cases+='qa\bench058.cs'}
 foreach($case in $cases){
  & $compiler /nologo /utf8output /platform:x64 /optimize+ /codepage:65001 "/out:$test" modules\MediaTypes.cs modules\Catalog.cs modules\Search.cs $case
  if($LASTEXITCODE){throw 'Test build failed'}
  & $test
  if($LASTEXITCODE){throw 'Search test failed'}
 }
}finally{
 if(Test-Path -LiteralPath $test){Remove-Item -LiteralPath $test}
 Pop-Location
}
