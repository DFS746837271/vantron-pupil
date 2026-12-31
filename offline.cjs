const fs=require("fs")
const read=f=>fs.readFileSync(f,'utf8')
const lib=Buffer.from(read('vendor/pdf-lib.esm.min.js').split('//# sourceMappingURL=')[0]).toString('base64')
const code=read("modules/scan.js").replace('// INCLUDE_TEXT_LINES',()=>read('modules/lines.js')).replace("import('./scene-B8Jzqwap.js')","import('data:text/javascript;base64,"+lib+"')")
const html='<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>万创·图瞳 | 合同扫描</title><style>body{margin:0;background:#131315;color:white;font:15px Microsoft YaHei}main{height:100vh;display:grid;place-items:center}main button{font:inherit;padding:12px 24px;border:none;border-radius:7px;cursor:pointer}</style><main><button id="enter">打开合同扫描</button></main><!-- pdf-lib\n'+read('vendor/LICENSE.md')+'--><script type="module">'+code+'\ndocument.getElementById("enter").onclick=openScan;openScan()</script></html>'
fs.writeFileSync('合同扫描-离线版.html',html)
