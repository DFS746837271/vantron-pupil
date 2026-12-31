using System;
using System.IO;
using System.Linq;
using System.Threading;
using System.Diagnostics;
using System.Collections.Generic;

static class Check058 {
 static void Must(bool ok,string what){if(!ok)throw new Exception("Failure: "+what);}
 static void Until(Func<bool> ready,string what){
  var sw=Stopwatch.StartNew();
  while(!ready()){Must(sw.ElapsedMilliseconds<15000,what);Thread.Sleep(60);}
 }
 static void Main(){
  string test=Path.Combine(Path.GetTempPath(),"Pupil058-"+Guid.NewGuid().ToString("N"));
  string a=test+@"\VolumeA\",b=test+@"\VolumeB\",project=a+@"设计 空间\",cache=test+@"\store";
  Directory.CreateDirectory(project);Directory.CreateDirectory(b);
  try {
   File.WriteAllText(project+"合同 样本.PDF","paper");
   File.WriteAllText(project+"合同002.psd","large-image");
   File.WriteAllText(b+"合同一.Pdf","pdf");
   File.WriteAllText(b+"会议记录","test");
   for(int i=0;i<131;i++)File.WriteAllText(b+"名片-"+i.ToString("000")+".svg"," ");
   var roots=new[]{a,b};
   using(var c=new Catalog(roots,cache)){
    c.Start();Until(()=>!c.Busy,"scan");
    var scan=c.Search(new Query{action="assets"});
    Must(scan.total==134&&scan.formats.Count==3&&scan.formats["pdf"]==2,"scan excludes directories and unsupported names");
    var svg=c.Search(new Query{action="assets",format="SVG",page=2,sort="name"});
    Must(svg.total==131&&svg.formats["PDF"]==2&&svg.rows.Length==11&&svg.rows.All(r=>r.preview),"scan facets and paging");
    Must(c.Search(new Query{action="assets",drive=a,q="合同",format="pDf"}).total==1,"combined scan filters");
    Must(c.Search(new Query{action="assets",format="exe"}).total==0,"reject unsupported filter");
    Console.WriteLine("PASS: scan filters, format counts and pagination");
    Must(c.Count==136,"all entries "+c.Count);
    var all=c.Search(new Query{q="合同"});
    Must(all.total==3,"two volumes");
    Must(c.Search(new Query{q="合同 ext:pdf"}).total==2,"extension");
    Must(c.MayUse(project,"合同 样本.PDF",false),"preview a valid result");
    Must(!c.MayUse(project,"missing.exe",false)&&!c.MayUse(test,"合同 样本.PDF",false),"reject unknown paths");
    Must(!Catalog.Previewable("合同.pdf.exe")&&Catalog.Previewable("合同.PDF"),"only preview supported files");
    Must(c.Search(new Query{q="\"合同 样本\""}).total==1,"quoted name");
    Must(c.Search(new Query{q=project+"合同"}).total==2,"qualified path");
    Must(c.Search(new Query{q="合同 *.pDf",drive=a}).total==1,"wildcard + drive");
    Must(c.Search(new Query{q="设计 合同",paths=true}).total==2,"parent + filename");
    Must(c.Search(new Query{q="设计",kind="folder"}).total==1,"folder filter");
    Must(c.Search(new Query{q="会议",kind="file"}).total==1,"no extension");
    Must(c.Search(new Query{q="名片-0?3.svg"}).total==10,"question mark");
    var page=c.Search(new Query{q="*.svg",page=2,sort="name"});
    Must(page.total==131&&page.rows.Length==11&&page.rows[0].name=="名片-120.svg","page 3");
    Must(c.Search(new Query{q="合同",sort="size",desc=true}).rows[0].name.EndsWith(".psd"),"size");
    Must(c.Search(new Query{q="找不到"}).total==0,"empty");
    File.WriteAllText(b+"新增.tif","update");
    Until(()=>c.Search(new Query{q="新增"}).total==1,"new file");
    File.Move(b+"新增.tif",a+"归档.tif");
    Until(()=>c.Search(new Query{q="新增"}).total==0&&c.Search(new Query{q="归档"}).total==1,"rename");
    File.Delete(a+"归档.tif");
    Until(()=>c.Search(new Query{q="归档"}).total==0,"delete");
    Directory.Move(project,a+"设计终稿");
    Until(()=>c.Search(new Query{q="终稿 合同",paths=true}).total==2&&c.Search(new Query{q="空间 合同",paths=true}).total==0,"move tree");
    Console.WriteLine("PASS: roots, filename, path, filters, glob, paging, sort, live updates");
   }
   Must(Directory.GetFiles(cache,"*.idx").Length>0,"cache");
   File.Delete(b+"合同一.Pdf");
   using(var c=new Catalog(roots,cache)){
    c.Start();Until(()=>!c.Busy,"reconcile");
    Must(c.Loaded>0&&c.Search(new Query{q="合同"}).total==2,"reconciled cache");
    Console.WriteLine("PASS: cache read and reconciliation");
   }
   string samples=test+@"\Supported\";
   Directory.CreateDirectory(samples);
   var types=(MediaTypes.Pictures+" "+MediaTypes.Documents+" "+MediaTypes.Models+" "+MediaTypes.Fonts+" "+MediaTypes.CAD+" "+MediaTypes.Movies+" "+MediaTypes.Camera+" "+MediaTypes.Projects).Split(' ');
   foreach(string ext in types)File.WriteAllText(samples+"sample."+ext.ToUpperInvariant(),"");
   File.WriteAllText(samples+"sample.png.exe","");
   Directory.CreateDirectory(samples+"folder.jpg");
   using(var isolated=new Catalog(new[]{samples},test+@"\test-cache")){
    isolated.Start();Until(()=>!isolated.Busy,"supported scan");
    var all=isolated.Search(new Query{action="assets"});
    Must(all.total==types.Length&&all.formats.Count==types.Length,"all formats");
    foreach(string ext in types)Must(isolated.Search(new Query{action="assets",format=ext}).total==1,"filter "+ext);
    Console.WriteLine("PASS: "+types.Length+" supported suffixes and individual filters");
   }
   using(var c=new Catalog(new[]{samples},test+@"\compact-cache",true)){
    c.Start();Until(()=>!c.Busy,"compact");
    Must(c.Count==types.Length,"compact excludes all other files");
    var dir=Path.Combine(samples,"test");
    Directory.CreateDirectory(dir);
    File.WriteAllText(Path.Combine(dir,"new.png"),"test");
    Until(()=>c.Count==types.Length+1,"compact directory added");
    Directory.Move(dir,dir+"2");
    Until(()=>c.Search(new Query{action="assets",q="new.png"}).rows.Any(x=>x.dir.EndsWith(@"test2\")),"compact move");
    Directory.Delete(dir+"2",true);
    Until(()=>c.Count==types.Length,"compact subtree removed");
    c.Refresh();Until(()=>!c.Busy,"compact refresh");
    Must(c.Loaded>0&&c.Count==types.Length,"compact reload");
    Console.WriteLine("PASS: compact asset watcher and refresh");
   }
   using(var c=new Catalog(new string[0],cache)){
    var names=Enumerable.Range(0,5041).Select(i=>new DiskEntry{name=i.ToString("D5")+".png",format=1,size=i,modified=(i*317)%5041}).ToArray();
    c.SeedForTest(names);
    foreach(var q in new[]{34,37,62,81,84}){
     var rows=c.Search(new Query{action="assets",sort="date",desc=true,page=q}).rows;
     Must(rows.Select(r=>r.name).SequenceEqual(names.OrderByDescending(n=>n.modified).ThenBy(n=>n.name).Skip(q*60).Take(60).Select(n=>n.name)),"deep page "+q);
    }
    Console.WriteLine("PASS: deep page ordering");
   }
   foreach(var f in Directory.GetFiles(cache,"*.idx"))File.WriteAllText(f,"bad data");
   using(var c=new Catalog(roots,cache)){
    c.Start();Until(()=>!c.Busy,"bad cache");
    Must(c.Search(new Query{q="合同"}).total==2,"recover");
    Console.WriteLine("PASS: cache recovery");
   }
  } finally {Directory.Delete(test,true);}
 }
}

internal sealed partial class Catalog {internal void SeedForTest(DiskEntry[] entries){Publish("test",entries);}}
