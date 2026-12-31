const fs=require('fs'),path=require('path'),cp=require('child_process')
const run=(program,args)=>cp.execFileSync(program,args,{stdio:'inherit',windowsHide:true})
module.exports=function(runtime,target,compiler,qa=false){
 const root=path.resolve(runtime,'三维扩展'),web=path.join(root,'assets'),docs=path.resolve(target,'docs/modelkit'),kit=__dirname
 for(const dir of [root,web,docs])fs.mkdirSync(dir,{recursive:true})
 function copy(name,dir,dest=path.basename(name)){fs.copyFileSync(path.join(kit,name),path.join(dir,dest))}
 run('tar.exe',['-xf',path.join(kit,'webview.nupkg'),'-C',root,'--strip-components','2','lib/net462/Microsoft.Web.WebView2.Core.dll','lib/net462/Microsoft.Web.WebView2.WinForms.dll'])
 run('tar.exe',['-xf',path.join(kit,'webview.nupkg'),'-C',root,'--strip-components','3','build/native/x64/WebView2Loader.dll'])
 run('tar.exe',['-xf',path.join(kit,'webview.nupkg'),'-C',docs,'LICENSE.txt'])
 const opts=qa?['/define:MODEL_QA','/target:exe']:['/target:winexe']
 run(compiler,['/nologo','/utf8output','/platform:x64','/codepage:65001','/optimize+',...opts,'/win32icon:modules\\app.ico','/r:System.Windows.Forms.dll','/r:System.Drawing.dll','/r:System.Web.Extensions.dll','/r:System.IO.Compression.dll','/r:System.IO.Compression.FileSystem.dll',...['Core','WinForms'].map(x=>'/r:'+path.join(root,'Microsoft.Web.WebView2.'+x+'.dll')),'/out:'+path.join(root,qa?'Check.exe':'模型预览.exe'),'modules\\MediaTypes.cs','modules\\ScanCache.cs','modelkit\\ModelWindow.cs','modelkit\\ConvertModel.cs','modelkit\\Bundle.cs'])
 copy('index.html',web)
 copy('more.html',web)
 copy('node_modules/zigzag-embroidery/zigzag.wasm',web)
 copy('node_modules/zigzag-embroidery/THIRD-PARTY-NOTICES.md',docs,'zigzag-notices.md')
 copy('node_modules/@jsquash/jxl/codec/dec/jxl_dec.wasm',web)
 run(path.join(kit,'node_modules/@esbuild/win32-x64/esbuild.exe'),[path.join(kit,'app.js'),path.join(kit,'more.js'),'--bundle','--format=esm','--outdir='+web,'--splitting','--minify-whitespace','--minify-syntax','--external:node:*','--log-level=error','--metafile='+path.join(kit,'out.json')])
 for(const rel of ['rhino3dm/rhino3dm.js','rhino3dm/rhino3dm.wasm','web-ifc/web-ifc.wasm','laz-perf/lib/web/laz-perf.js','laz-perf/lib/web/laz-perf.wasm','occt-import-js/dist/occt-import-js.js','occt-import-js/dist/occt-import-js.wasm'])copy('node_modules/'+rel,web)
 for(const f of ['rhino3dm-LICENSE.txt','laz-perf-LICENSE.txt','helpers/rvt-LICENSE','helpers/rvt-NOTICE','helpers/rvt-README.md','helpers/LICENSE','helpers/LICENSE-docs','helpers/README.md','node_modules/occt-import-js/dist/license.occt-import-js.txt','node_modules/occt-import-js/dist/license.occt.txt'])copy(f,docs)
 const used=new Set(Object.keys(JSON.parse(fs.readFileSync(path.join(kit,'out.json'))).outputs).map(f=>path.basename(f)))
 for(const file of fs.readdirSync(web))if(/^[\w.-]+-[A-Z0-9]{8}\.js$/.test(file)&&!used.has(file))fs.unlinkSync(path.join(web,file))
 const pkgs=new Set(['web-ifc','three','openskp','spz-js','fflate'])
 for(const f of Object.keys(JSON.parse(fs.readFileSync(path.join(kit,'out.json'))).inputs)){
  const m=f.match(/node_modules\/((?:@[^/]+\/)?[^/]+)/)
  if(m)pkgs.add(m[1])
 }
 const notes=[]
 for(const pkg of pkgs){
  const dir='node_modules/'+pkg
  const p=require(path.join(kit,dir,'package.json'))
  notes.push(pkg+' '+p.version+'  '+p.license+'  https://registry.npmjs.org/'+pkg+'/-/'+path.basename(pkg)+'-'+p.version+'.tgz')
  for(const file of fs.readdirSync(path.join(kit,dir)))if(/^(license|notice|copying)/i.test(file))copy(dir+'/'+file,docs,pkg.replace('/','-')+'-'+file)
 }
 fs.writeFileSync(path.join(docs,'sources.txt'),notes.join('\n')+'\nrhino3dm 8.17.0 https://github.com/mcneel/rhino3dm\nocct-import-js 0.0.23 https://github.com/kovacsv/occt-import-js\nlaz-perf 0.0.7 https://github.com/hobuinc/laz-perf\ncadmpeg v0.7.19 https://github.com/cadmpeg/cadmpeg\nrvt-rs v0.31.0 https://github.com/DrunkOnJava/rvt-rs\nMicrosoft.Web.WebView2 1.0.3405.78')
 copy('rvt.tar.xz',root)
 copy('cad.tar.xz',root)
}
if(require.main===module)module.exports('modelkit/test','modelkit/test',path.join(process.env.SystemRoot,'Microsoft.NET/Framework64/v4.0.30319/csc.exe'),true)
