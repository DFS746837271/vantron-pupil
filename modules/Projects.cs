using System;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;
using System.Collections.Generic;
using System.Xml;
using System.Xml.Linq;

internal sealed class Piece {
 internal string file,kind;
 internal long start,span;
 internal int series;
 internal Piece(string p,string k){file=p;kind=k;}
 internal bool Audio {get{return MediaTypes.Has("mp3 m4a wav flac",MediaTypes.Ext(file));}}
 internal bool Image {get{return MediaTypes.Still(file);}}
}
internal sealed partial class Playlist {
 internal readonly List<Piece> items=new List<Piece>();
 internal string title="",notice="";
 readonly StringComparer cmp=StringComparer.OrdinalIgnoreCase;
 readonly Dictionary<string,List<string>> pool=new Dictionary<string,List<string>>(StringComparer.OrdinalIgnoreCase);
 readonly HashSet<string> used=new HashSet<string>(StringComparer.OrdinalIgnoreCase);
 readonly HashSet<string> refs=new HashSet<string>(StringComparer.OrdinalIgnoreCase);
 readonly Dictionary<string,XElement> ids=new Dictionary<string,XElement>();
 string root;
 int series,missing;
 static readonly Regex output=new Regex(@"^(?:exports?|outputs?|renders?|preview|成片|导出|输出|预览|渲染)$",RegexOptions.IgnoreCase);
 static readonly Regex cache=new Regex(@"^(?:Adobe Premiere Pro Video Previews|Adobe Premiere Pro 视频预览|视频预览)(?:\.prv)?$",RegexOptions.IgnoreCase);
 static readonly Regex paired=new Regex(@"_(00|10|01|11)_(\d+)$",RegexOptions.IgnoreCase);
 static readonly Regex attr=new Regex(@"(?:fullpath|path|filepath)\s*=\s*[""']([^""'<>\0]{1,1500})[""']",RegexOptions.IgnoreCase);
 static readonly Regex leaf=new Regex(@"[^\\/:*?""<>|\x00-\x1f]{1,200}\.(?:mov|mp4|mxf|mkv|avi|webm|png|jpg|jpeg|m4v|insv|osv|mts|m2ts|mp3|m4a|flac|wav)(?!\w)",RegexOptions.IgnoreCase);
 static string Name(string p){return Path.GetFileNameWithoutExtension(p);}
 void Add(string file,string kind){
  if(items.Count<500&&used.Add(file))items.Add(new Piece(file,kind));
 }
 internal static Playlist Open(string[] files){
  var all=new Playlist();
  foreach(string input in files.Take(128)){
   if(!MediaTypes.Accept(input)||input.StartsWith(@"\\")||!Path.IsPathRooted(input))continue;
   var file=Path.GetFullPath(input);
   if(!MediaTypes.Local(file))continue;
   if(MediaTypes.Project(file)){
    var sub=new Playlist();sub.Project(file);
    all.title=Path.GetFileName(file);all.notice=sub.notice;
    foreach(var item in sub.items){if(item.series>0)item.series+=all.series;all.items.Add(item);}
    all.series+=sub.series;
   }else all.Camera(file);
  }
  if(all.items.Count==0&&all.notice=="")all.notice="没有可用的本地视频，请先把文件复制到本地磁盘。";
  return all;
 }
 void Camera(string file){
  string ext=MediaTypes.Ext(file),stem=Name(file);
  bool special=MediaTypes.Has(MediaTypes.Camera,ext);
  string label=ext=="osv"?"大疆全景原片":ext=="insv"?"Insta360 原片":ext=="360"?"GoPro 全景原片":
   MediaTypes.Has("mp3 m4a wav flac",ext)?"音频":ext=="lrf"||ext=="lrv"?"低码率代理":MediaTypes.Still(file)?"静帧":"视频";
  Add(file,label);
  if(!special&&!stem.StartsWith("DJI_",StringComparison.OrdinalIgnoreCase))return;
  string folder=Path.GetDirectoryName(file);
  try{
   foreach(var candidate in Directory.EnumerateFiles(folder).Take(5000)){
    var type=MediaTypes.Ext(candidate);
    if(!MediaTypes.Source(candidate)||cmp.Equals(candidate,file))continue;
    var s=Name(candidate);
    bool other=ext=="insv"&&type=="insv"&&paired.IsMatch(stem)&&!cmp.Equals(stem,s)&&cmp.Equals(paired.Replace(stem,"_$2"),paired.Replace(s,"_$2"));
    bool proxy=(type=="lrv"||ext=="lrv")&&paired.IsMatch(stem)&&paired.IsMatch(s)&&cmp.Equals(paired.Replace(stem.Replace("VID_","LRV_"),"_$2"),paired.Replace(s.Replace("VID_","LRV_"),"_$2"));
    bool related=proxy||cmp.Equals(stem,s)||cmp.Equals(stem.Replace("VID_","LRV_"),s)||cmp.Equals(stem,s.Replace("VID_","LRV_"));
    if((related||other)&&MediaTypes.Local(candidate))Add(candidate,other?"配对镜头":type=="lrf"||type=="lrv"?"低码率代理":"同名文件");
   }
  }catch(IOException){}catch(UnauthorizedAccessException){}
  if(special&&!MediaTypes.Still(file))notice="原片可能分镜头储存。可切换视频轨或配对镜头，未应用厂商拼接与防抖。";
 }
 // Resolve only inside the folder the user opened. Never follow a project path to a share.
 void Inventory(){
  var todo=new Queue<Tuple<string,int>>();todo.Enqueue(Tuple.Create(root,0));
  int budget=12000;
  while(todo.Count>0&&budget>0){
   var pair=todo.Dequeue();
   try{
    foreach(string p in Directory.EnumerateFileSystemEntries(pair.Item1)){
     if(--budget<=0)break;
     FileAttributes f;
     try{f=File.GetAttributes(p);}catch{continue;}
     if((f&FileAttributes.ReparsePoint)!=0)continue;
     if((f&FileAttributes.Directory)!=0){
      if(pair.Item2<4&&(f&(FileAttributes.System|FileAttributes.Hidden))==0)todo.Enqueue(Tuple.Create(p,pair.Item2+1));
     }else if(MediaTypes.Source(p)){
      string name=Path.GetFileName(p);
      if(!pool.ContainsKey(name))pool[name]=new List<string>();
      pool[name].Add(p);
     }
    }
   }catch(IOException){}catch(UnauthorizedAccessException){}
  }
 }
 string Link(string value){
  if(string.IsNullOrWhiteSpace(value)||value.Length>2048)return null;
  string path=Uri.UnescapeDataString(value.Trim()).Replace('/','\\');
  string name=path.Substring(path.LastIndexOf('\\')+1);
  if(name.Length==0||name.IndexOfAny(Path.GetInvalidFileNameChars())>=0||!MediaTypes.Source(name))return null;
  refs.Add(name);
  List<string> options;if(!pool.TryGetValue(name,out options))return null;
  if(options.Count==1)return options[0];
  var relative=path.TrimStart('.','\\');
  var found=options.Where(p=>cmp.Equals(p,path)||cmp.Equals(p.Substring(root.Length).TrimStart('\\'),relative)).ToArray();
  return found.Length==1?found[0]:null;
 }
 void FindNames(string s){
  if(s.Length<4)return;
  if(s.Length>65536){for(int i=0;i<s.Length;i+=64000)FindNames(s.Substring(i,Math.Min(s.Length-i,65536)));return;}
  foreach(Match m in attr.Matches(s))Link(System.Net.WebUtility.HtmlDecode(m.Groups[1].Value));
  foreach(Match m in leaf.Matches(s))Link(m.Value);
 }
 static string Tag(XElement e,string k){return (string)e.Attribute(k)??"";}
 XElement Ref(XElement e){
  XElement to;
  if(ids.TryGetValue("i"+Tag(e,"ObjectRef"),out to)||ids.TryGetValue("u"+Tag(e,"ObjectURef"),out to))return to;
  return null;
 }
 IEnumerable<XElement> Graph(XElement first,int limit){
  var seen=new HashSet<XElement>();var todo=new Queue<XElement>();todo.Enqueue(first);
  while(todo.Count>0&&seen.Count<limit){
   var e=todo.Dequeue();if(!seen.Add(e))continue;
   yield return e;
   foreach(var edge in e.Descendants()){
    var r=Ref(edge);
    if(r!=null&&!seen.Contains(r)&&todo.Count<limit)todo.Enqueue(r);
   }
  }
 }
 static long Time(XElement e,string name){
  var el=e.Descendants().FirstOrDefault(n=>n.Name.LocalName==name);
  long value;
  return el!=null&&long.TryParse(el.Value,out value)&&value>=0?value/254016000:0;
 }
 void Premiere(XDocument doc){
  foreach(var node in doc.Root.Elements()){
   if(node.Attribute("ObjectID")!=null)ids["i"+Tag(node,"ObjectID")]=node;
   if(node.Attribute("ObjectUID")!=null)ids["u"+Tag(node,"ObjectUID")]=node;
  }
  foreach(var n in doc.Descendants().Where(e=>!e.HasElements&&e.Name.LocalName.EndsWith("Path",StringComparison.OrdinalIgnoreCase)))Link(n.Value);
  var tracks=doc.Root.Elements().Where(e=>e.Name.LocalName=="VideoClipTrack").Take(32).ToList();
  if(tracks.Count==0)tracks.Add(doc.Root);
  foreach(var track in tracks){
   var timeline=new List<Tuple<long,Piece>>();
   var cuts=track==doc.Root?track.Elements():track.Descendants().Where(n=>n.Name.LocalName=="TrackItem").Select(n=>Ref(n)??n);
   foreach(var item in cuts.Where(n=>n.Name.LocalName=="VideoClipTrackItem").Take(600)){
    if(items.Count+timeline.Count>=500)break;
    long from=Time(item,"Start"),to=Time(item,"End");if(to<=from)continue;
    string path=null;long at=0;
    foreach(var part in Graph(item,28)){
     if(part.Name.LocalName=="VideoClip"||part==item)at=Math.Max(at,Time(part,"InPoint"));
     foreach(var n in part.Descendants().Where(n=>!n.HasElements&&(n.Name.LocalName=="FilePath"||n.Name.LocalName=="ActualMediaFilePath"||n.Name.LocalName=="RelativePath"))){
      path=Link(n.Value);if(path!=null)break;
     }
     if(path!=null)break;
    }
    if(path==null){missing++;continue;}
    timeline.Add(Tuple.Create(from,new Piece(path,"PR 粗剪 · 轨道 "+(series+1)){start=at,span=to-from,series=series+1}));
   }
   if(timeline.Count>0){series++;items.AddRange(timeline.OrderBy(x=>x.Item1).Select(x=>x.Item2));}
  }
 }
 void Parse(string file){
  using(var stream=File.OpenRead(file)){
   if(stream.Length>96*1024*1024)throw new InvalidDataException();
   if(MediaTypes.Draft(file)){
    using(var sr=new StreamReader(stream)){FindNames(sr.ReadToEnd().Replace(@"\/","/"));}return;
   }
   if(MediaTypes.Has("veg drp dra aup3",MediaTypes.Ext(file))){
    if(stream.Length<=12*1024*1024){
     var raw=new BinaryReader(stream).ReadBytes((int)stream.Length);
     FindNames(Encoding.UTF8.GetString(raw));FindNames(Encoding.Unicode.GetString(raw));
    }
    return;
   }
   int first=stream.ReadByte();stream.Position=0;
   if(first=='R'){
    var br=new BinaryReader(stream);byte[] data=br.ReadBytes((int)stream.Length);
    if(data.Length<12||Encoding.ASCII.GetString(data,0,4)!="RIFX"||Encoding.ASCII.GetString(data,8,4)!="Egg!")throw new InvalidDataException();
    var records=new List<AeItem>();
    ReadChunks(data,12,data.Length,null,records,0);AeCuts(records);
    // Read bounded path strings, including the Utf8 fileReference payload.
    for(int i=12;i<data.Length-8;i++){
     if(data[i]!=85||data[i+1]!=116||data[i+2]!=102||data[i+3]!=56)continue;
     int len=data[i+4]<<24|data[i+5]<<16|data[i+6]<<8|data[i+7];
     if(len<1||len>65536||len>data.Length-i-8)continue;
     FindNames(Encoding.UTF8.GetString(data,i+8,len));i+=7+len;
    }
    // Older Footage/File Alias records may store path strings outside Utf8 chunks.
    for(int i=12;i<data.Length-5;i++){
     if(data[i]!='.'||data[i+1]<32||data[i+2]<32)continue;
     int left=i,right=i+1;
     while(left>12&&i-left<248&&data[left-1]>=32&&data[left-1]!='\"'&&data[left-1]!='\\'&&data[left-1]!='/')left--;
     while(right<data.Length&&right-i<=6&&char.IsLetterOrDigit((char)data[right]))right++;
     if(right-i>=3)Link(Encoding.UTF8.GetString(data,left,right-left));
    }
    return;
   }
   var settings=new XmlReaderSettings{DtdProcessing=DtdProcessing.Prohibit,XmlResolver=null,MaxCharactersInDocument=36*1024*1024};
   using(var input=first==31?(Stream)new GZipStream(stream,CompressionMode.Decompress):stream)
   using(var reader=XmlReader.Create(input,settings)){
    var doc=XDocument.Load(reader);
    if(doc.Root==null)throw new InvalidDataException();
    if(MediaTypes.Has("pproj prproj",MediaTypes.Ext(file)))Premiere(doc);
    else {var records=new List<AeItem>();AeXml(doc,records);AeCuts(records);foreach(var n in doc.Descendants()){
     foreach(var a in n.Attributes())if(a.Value.Length<2048)Link(a.Value);
     if(!n.HasElements&&n.Value.Length<65536)FindNames(n.Value);}
    }
   }
  }
 }
 void Project(string file){
  root=Path.GetDirectoryName(file);
  string stem=MediaTypes.Draft(file)?Path.GetFileName(root):Name(file);
  if(cmp.Equals(root,Path.GetPathRoot(file))){notice="请将工程和素材放入同一个项目文件夹。";return;}
  Inventory();
  bool parsed=true;
  try{Parse(file);}catch(Exception ex){System.Diagnostics.Debug.WriteLine(ex.Message);parsed=false;}
  var candidates=new List<string>();
  var previews=new List<string>();
  foreach(var p in pool.Values.SelectMany(x=>x)){
   var folders=p.Substring(root.Length).Split('\\');
   if(folders.Any(cache.IsMatch)&&!MediaTypes.Still(p)){
    if(!folders.Any(x=>x.EndsWith(".prv",StringComparison.OrdinalIgnoreCase))||folders.Any(x=>cmp.Equals(x,stem+".prv")||cmp.Equals(x,Path.GetFileName(file)+".prv")))previews.Add(p);
    continue;
   }
   if(refs.Contains(Path.GetFileName(p)))continue;
   if((cmp.Equals(Name(p),stem)||folders.Any(output.IsMatch)&&Name(p).StartsWith(stem,StringComparison.OrdinalIgnoreCase))&&
     (cmp.Equals(Path.GetDirectoryName(p),root)||folders.Any(output.IsMatch)))candidates.Add(p);
  }
  var cuts=items.ToArray();items.Clear();
  foreach(var p in candidates.OrderBy(p=>MediaTypes.Still(p)))Add(p,"同名候选 · 请核对");
  items.AddRange(cuts);
  foreach(var p in previews.OrderBy(x=>x))Add(p,"缓存片段 · 非完整成片");
  foreach(var name in refs){
   List<string> paths;
   if(!pool.TryGetValue(name,out paths)||paths.Count!=1){missing++;continue;}
   Add(paths[0],"引用素材 · 非成片");
  }
  notice=items.Count==0?"未找到可播放画面。请向客户索取 MP4 样片，或将工程与素材放在同一项目目录。":
   cuts.Length>0?"按素材时序串播，省略空档、叠层、变速与特效。声音来自素材，并非成片。":"仅供核对。候选文件、缓存和原素材不代表最终合成效果。";
  if(missing>0)notice+=" 部分引用缺失或重名。";
  if(!parsed)notice="工程结构未识别，仅查找配套预览。 "+notice;
 }
}
