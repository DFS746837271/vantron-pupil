// Repackage bundled UI resources and configure the single Windows loopback bridge.
// The executable code, loader, capabilities and all native decoders stay unchanged.
const fs=require('fs'),path=require('path'),crypto=require('crypto'),z=require('zlib');
const src='base/万创·图瞳-0.4.8',target='万创·图瞳-0.5.29-测试版',key='万创·图瞳.exe',runtime=target+'/运行时';
const bin=fs.readFileSync(src+'/'+key),manifest=require('./manifest.json');
if(crypto.createHash('sha256').update(bin).digest('hex')!=='8e06e7e885e89af96987c9a9089070058627fd56d151c9799c058fce7de452c5')throw Error("Requires the supplied Windows 0.4.8 base");
fs.mkdirSync(target,{recursive:true});
fs.mkdirSync(runtime,{recursive:true});
// Keep only the launcher at the root. The native viewer must stay beside its
// WebView2Loader.dll and render folder, so a user cannot launch it alone from
// the top level and hit the loader error.
for(const f of fs.readdirSync(src)){
 if(f===key||f==='WebView2Loader.dll'||f==='render')continue;
 fs.cpSync(src+'/'+f,target+'/'+f,{recursive:true});
}
fs.cpSync(src+'/WebView2Loader.dll',runtime+'/WebView2Loader.dll');
fs.cpSync(src+'/render',runtime+'/render',{recursive:true});
for(const [p,[i,n]] of Object.entries(manifest)){
 const file=path.join('src048',p)
 fs.mkdirSync(path.dirname(file),{recursive:true})
 const bytes=z.brotliDecompressSync(bin.subarray(i,i+n))
 if(fs.existsSync(file)&&!fs.readFileSync(file).equals(bytes))throw Error('Unexpected local change in '+p)
 if(!fs.existsSync(file))fs.writeFileSync(file,bytes)
}
fs.cpSync('src048','web',{recursive:true});
function write(name,content){
 const p='assets/'+name+'.js',[i,n]=manifest[p];
 if(!z.brotliDecompressSync(bin.subarray(i,i+n)).equals(fs.readFileSync('src048/'+p))) throw Error(p);
 const raw=Buffer.from(content);
 let packed;
 for(let q of [6,9,11]){packed=z.brotliCompressSync(raw,{params:{[z.constants.BROTLI_PARAM_QUALITY]:q}});if(packed.length<=n)break}
 if(packed.length>n)throw Error(name+' '+packed.length+' exceeds '+n);
 bin.fill(0,i,i+n);packed.copy(bin,i);
 if(!z.brotliDecompressSync(bin.subarray(i,i+n)).equals(raw))throw Error(name);
 fs.writeFileSync('web/'+p,raw)
}
const read=p=>fs.readFileSync(p,'utf8'),original=n=>read('src048/assets/'+n+'.js');
function sub(s,a,b){if(s.split(a).length!==2)throw Error('Not unique '+a);return s.replace(a,()=>b)}
// Obsolete 0.4.7 bundles in this distribution provide space for the 0.5 UI modules.
let main=original('index-Fr7RvpRS'),viewer=original('Viewer-P_ytLPZz'),scene=original('scene-C_1xnoEq');
main=sub(main,'Pupil）0.4.8','Pupil）0.5.29 · 测试版');
main=sub(main,'f.jsxs("label",{children:["缩略图分辨率"', 'f.jsxs("label",{children:["默认打开方式",f.jsx("button",{className:"outline vp-defaults-open",onClick:defaultsDialog,children:"管理格式"})]}),f.jsxs("label",{children:["缩略图分辨率"')
main=sub(main,'lang:"en",children:"Vantron Pupil"})]})]})','lang:"en",children:"Vantron Pupil"})]}),studioToggle(f,L,"left")]})')
main=sub(main,'f.jsx(vv,{})]})]}),ot', 'f.jsx(vv,{})]}),E.total>0&&studioToggle(f,L,"right")]}),ot')
main=sub(main,'st&&f.jsxs("small",{className:"format-note"','st&&(W.layer||st.label!==c.kind||st.resolution)&&f.jsxs("small",{className:"format-note"')
// Studio layout. Keep the original navigation, search and open callbacks.
main=sub(main,'}),Q,f.jsx(Bt,{title:"设置"', '}),vpTools(f,Oe,vh,ns),f.jsx(Bt,{title:"设置"')
main=sub(main,'c.text&&f.jsx(Bt,{title:"清空搜索"', '!c.text&&f.jsx("kbd",{children:"Ctrl F"}),c.text&&f.jsx(Bt,{title:"清空搜索"')
main=sub(main,'const Q=f.jsxs(f.Fragment,{children:[f.jsx("button",{className:"outline",disabled:ut,onClick:()=>C("files"),children:"打开文件"}),f.jsx("button",{className:"primary",disabled:ut,onClick:()=>C("folder"),children:"打开文件夹"})]})','const Q=studioOpen(f,C,ut,c.scope==="videos")')
main=sub(main,'f.jsx("h2",{title:c.scope,children:X}),','f.jsx("h2",{title:c.scope,children:X},c.scope),E.total>0&&f.jsx("small",{className:"file-count",children:E.total}),f.jsx("span",{className:"tools-space"}),')
main=sub(main,'f.jsx(Bt,{icon:Kd,title:"网格视图"','f.jsxs("div",{className:"modes","data-list":A?"1":"0",children:[f.jsx(Bt,{icon:Kd,title:"网格视图"')
main=sub(main,'localStorage.mode="list"}})]})','localStorage.mode="list"}})]}),!!(E.total||it)&&f.jsx("div",{className:"open-inline",children:Q})]})')
main=sub(main,'Object.entries(Fo).map(([_,Y],xt)=>{','[1,0,12,2,3,4,5,6,7,8,9,10,11].map(xt=>{const [_,Y]=Object.entries(Fo)[xt];')
main=sub(main,'className:c.scope===_?"active":"",onClick:()=>K(_),children:[f.jsx(rl,{}),Y]},_)})','"data-library":_,ref:c.scope===_?studioMark:null,"aria-current":c.scope===_?"page":void 0,className:c.scope===_?"active":"",onClick:()=>K(_),children:[f.jsx(rl,{}),Y]},_)}).flatMap((b,i)=>i===3?[f.jsx("h4",{className:"types",children:"文件类型"},"types"),b]:b)')
main=sub(main,'title:_,className:c.scope===_?', 'title:_,ref:c.scope===_?studioMark:null,className:c.scope===_?')
main=sub(main,'f.jsx(Bt,{title:"添加文件夹"', 'E.folders.length>0&&f.jsx(Bt,{title:"添加文件夹"')
main=sub(main,'f.jsx("p",{children:"暂无文件夹"})','f.jsx("button",{className:"folder-add",disabled:ut,onClick:()=>C("folder"),children:"添加文件夹"})')
main=sub(main,'children:typeof s=="string"?f.jsx("img",{src:s,draggable:!1,alt:""})','children:c==="all"?studioFolder(f):typeof s=="string"?f.jsx("img",{src:s,draggable:!1,alt:""})')
main=sub(main,'f.jsx("div",{children:Q})]})})]})','f.jsx("div",{children:Q})]},c.scope)})]})')
main=sub(main,'f.jsx("h3",{children:"文件信息"})','f.jsxs("h3",{children:["文件信息",c&&f.jsx("small",{children:c.kind})]})')
main=sub(main,'(c.note||c.error||U||O&&!ia(c))','vpPanel(f,c,null,D||me(c)||ia(c)),(c.note||c.error||U||O&&!ia(c))');
main=sub(main,'yl&&f.jsx(yg,','c.kind==="PDF"&&vpPanel(f,c,W.page,false,st),yl&&f.jsx(yg,');
main=sub(main,'const _=Xd("files-dropped",()=>{C("drop")})','const _=Xd("files-dropped",e=>{if(!toolDrop()&&!vpDrop(Oe,zl))movieImport(e,()=>C("drop"))})');
main=sub(main,'f.jsx("dl",{children:[["文件类型",c.kind]', 'fileActions(f,c,Oe,vh,ns,zl),f.jsx("dl",{children:[["文件类型",c.kind]');
main=sub(main,'f.jsx(Eh,{file:c,toggle:E})]}),f.jsxs("div",{className:"viewer-body"', 'previewActions(f,c,Oe,vh,ns),f.jsx(Eh,{file:c,toggle:E})]}),f.jsxs("div",{className:"viewer-body"')
main=sub(main,'f.jsx("h1",{children:S}),f.jsx("p",{children:E})','f.jsx("h1",{children:S}),c!=="all"&&f.jsx("p",{children:E})')
main=sub(main,'MP4　·　MOV　·　WebM　·　使用系统 WebView2 解码播放','常用视频 · 大疆 · Insta360 · GoPro · PR / AE 工程')
const settingsStart=main.indexOf('f.jsxs("small",{className:"hint",children:["开启后模型上限')
const settingsEnd=main.indexOf('f.jsxs("label",{children:["减少动效"',settingsStart)
if(settingsStart<0||settingsEnd<0)throw Error('settings location')
main=main.slice(0,settingsStart)+'f.jsx("small",{className:"hint",children:"模型上限 512 MB，FBX 上限 256 MB，工程上限 1 GB。仅打开可信文件。"}),'+main.slice(settingsEnd)
main='import {defaultsDialog,movieImport,movieDrag,studioToggle,studioOpen,studioMark,studioFolder,vpTools,toolDrop,fileActions,vpDrop,previewActions} from "./index-ookhzM_W.js";import {vpPanel} from "./index-B1rWGMDN.js";\n'+main;
viewer=sub(viewer,'j&&e.jsxs("div",{className:"metrics"','r&&vpPanel(e,n,null,true,null,r),j&&e.jsxs("div",{className:"metrics"');
viewer='import {vpPanel} from "./index-B1rWGMDN.js";\n'+viewer;
// Preserve loader metadata before Three.js flattens the FBX root or drops 3MF XML.
scene=sub(scene,'zt.children[0].animations=a,zt=zt.children[0]', 'zt.children[0].animations=a,zt.children[0].userData.unitScaleFactor=zt.userData.unitScaleFactor,zt=zt.children[0]')
scene=sub(scene,'return Ze(Ge,$e)}addExtension','const out=Ze(Ge,$e);out.userData.vpModels=Object.values($e.model).map(m=>m.xml.getAttribute("unit"));return out}addExtension')
scene=sub(scene,'dimensions:f,materials:n.size','dimensions:f,xyz:h.toArray(),vpUnits:{fbx:r.userData.unitScaleFactor,models:r.userData.vpModels},materials:n.size')
main+='\nXd("tauri://drag-drop",movieDrag).catch(()=>{});';
main=sub(main,'拖入视频或文件夹','视频与工程预览');
main=sub(main,'["模型尺寸",D.dimensions],','')
viewer=sub(viewer,'e.jsxs("div",{className:"extents",children:["尺寸 · X × Y × Z ",e.jsx("b",{children:j.dimensions})]}),','')
const start=scene.indexOf('function Av('),end=scene.lastIndexOf('export{');
const classes='dh,D,qt,Gf,Vf,Wf,Sf,sl,Ft,Xr,P0,Hn,jt,Jn,Hf,Mv,vv,yv,Br,gl,Et,rt,Se,qh,yt,bt,wn';
let mount=scene.slice(start,end).replace('function Av(', 'export function vpMount({'+classes+'},');
mount=sub(mount,'return{request:$e,fit:Ge','return{sizeTools:{scene:f,model:_,box:o,radius:a,fitBox:m,grid:A,helper:p,axes:y,rt,yt,bt,Hn,jt,D,wn},request:$e,fit:Ge');
scene='import {vpMount} from "./Viewer-BlQqe8_v.js";\n'+scene.slice(0,start)+'function Av(...args){return vpMount({'+classes+'},...args)}'+scene.slice(end);
mount=sub(mount,'u.render(f,F),','u.render(f,F),d.vpCover&&d.vpCover(d),')
viewer=sub(viewer,'Z.mark(n.id).catch','t.r.domElement.vpCover=canvas=>{delete canvas.vpCover;diskArt(n,canvas)},Z.mark(n.id).catch')
viewer='import {diskArt} from "./index-ookhzM_W.js";\n'+viewer
write('Viewer-BlQqe8_v',mount);
write('scene-C_1xnoEq',scene);
write('index-sEPZ4Tt-',viewer);
write('Viewer-Dg5N4APW','import {diskFont} from "./index-ookhzM_W.js";'+sub(original('Viewer-Dg5N4APW'),'f(w),A.mark(s.id)','f(w),diskFont(s,w,t.has_cjk),A.mark(s.id)'))
write('Viewer-P_ytLPZz','export {default} from "./index-sEPZ4Tt-.js"');
write('scene-DG553RNT',require('./desk-build.cjs')(main,sub));
write('index-Fr7RvpRS','export * from "./scene-DG553RNT.js"');
write('scene-B8Jzqwap',read('vendor/pdf-lib.esm.min.js').split('//# sourceMappingURL=')[0]);
const types=Array.from(read("modules/MediaTypes.cs").matchAll(/const string (?:Movies|Camera|Projects)="([^"]+)"/g),m=>m[1]).join(' ');
const extra=['identify.js','desktop.js','find.js','movies.js','defaults.js','theme.js','corel.js','desk.js','disk.js'].map(f=>read('modules/'+f)).join('\n').replace('__VIDEO_TYPES__',types).replace('__EXTRA_TYPES__',Array.from(read('modules/MediaTypes.cs').matchAll(/const string (?:ModelReaders|ModelContainers|More)="([^"]+)"/g),m=>m[1]).join(' '));
const player=original('Viewer-B6OZFW4x');
let enhanced=player.replace('e.jsx(g,{file:r,toggle:a})','e.jsx("button",{onClick:()=>{j.current?.pause();playMovie([r.path])},children:"增强播放"}),e.jsx(g,{file:r,toggle:a})').replace(/当前使用 WebView2 内置解码器。[^"]+/,'请点击右上角「增强播放」，使用内置视频解码组件。');
write('Viewer-B6OZFW4x','import {playMovie} from "./index-ookhzM_W.js";'+enhanced);
write('index-ookhzM_W',read('modules/scan.js').replace('// INCLUDE_TEXT_LINES',()=>read('modules/lines.js'))+'\n'+read('modules/tools.js').replace('// TOOL_STYLES',()=> 'const toolCSS='+JSON.stringify(read('modules/tools.css')+'\n'+read('modules/studio.css')+'\n'+read('modules/desktop.css')+'\n'+read('modules/find.css')+'\n'+read('modules/defaults.css')+'\n'+read('modules/desk.css')+'\n'+read('modules/theme.css')+'\n'+read('modules/disk.css'))+';\n'+read('modules/studio.js'))+'\n'+extra);
write('index-B1rWGMDN',read('modules/units.js')+'\n'+read('modules/size.js'));
// The Windows build uses the http://ipc.localhost and http://asset.localhost
// aliases. Omit alternate-platform schemes to fit the fixed-size config field.
// The scheme-less host-source inherits http from the app's tauri.localhost origin.
const cspStart=bin.indexOf("default-src 'self'; worker-src 'self' blob:; connect-src")
const cspEnd=bin.indexOf("**desktopcore:default",cspStart)
if(cspStart<0||cspEnd-cspStart!==246)throw Error('Unexpected Windows policy')
const csp=bin.toString('ascii',cspStart,cspEnd)
const nextPolicy=csp.replaceAll('; ',';').replace(' ipc: http://ipc.localhost',' 127.0.0.1:47868 http://ipc.localhost').replace(' asset: http://asset.localhost',' http://asset.localhost')
if(nextPolicy.length>csp.length||!nextPolicy.includes('127.0.0.1:47868'))throw Error('Unexpected policy size')
bin.write(nextPolicy.padEnd(csp.length),cspStart,'ascii')
fs.writeFileSync(runtime+'/图瞳内核.exe',bin);
const compiler=path.join(process.env.SystemRoot,'Microsoft.NET','Framework64','v4.0.30319','csc.exe');
const compile=require('child_process').spawnSync(compiler,['/nologo','/target:winexe','/platform:x64','/utf8output','/optimize+','/codepage:65001','/r:System.Xaml.dll','/r:System.IO.Compression.dll','/r:'+path.join(path.dirname(compiler),'WPF','PresentationCore.dll'),'/r:'+path.join(path.dirname(compiler),'WPF','WindowsBase.dll'),'/r:System.Web.Extensions.dll','/r:System.Windows.Forms.dll','/win32icon:modules\\app.ico','/out:'+path.join(target,key),'modules\\ScanCache.cs','modules\\ScanThumb.cs','modules\\CorelPreview.cs','modules\\Bridge.cs','modules\\Defaults.cs','modules\\MediaTypes.cs','modules\\Catalog.cs','modules\\Search.cs'],{windowsHide:true,encoding:'utf8'});
if(compile.status!==0)throw Error(compile.error||compile.stdout+compile.stderr);
fs.copyFileSync(target+'/'+key,runtime+'/图瞳预览.exe');
fs.copyFileSync('vendor/LICENSE.md',target+'/docs/pdf-lib-LICENSE.md');
fs.writeFileSync(target+'/README.md',read('说明.md')+'\n---\n\n以下为 0.4.8 基础版原始说明。\n\n'+read(src+'/README.md'));
require('./video-build.cjs')(runtime,target,compiler);
require('./modelkit/build.cjs')(runtime,target,compiler);
require('./offline.cjs')
console.log('Built',target);

