using System;
using System.Collections.Generic;
using System.IO;
using System.IO.Compression;
using System.Text;
using System.Linq;
using System.Diagnostics;
using System.Threading;
using System.Windows.Forms;
using System.Web.Script.Serialization;

internal sealed class Bundle {
 public class Member {
  public int id;
  public string name;
  public long size;
  public bool preview;
 }
 public readonly string path;
 readonly List<Member> files=new List<Member>();
 readonly bool tar;
 bool listed,singleGzip;
 const int MB=1048576;
 public Bundle(string p){
  path=p;tar=MediaTypes.Has("rar 7z tar gz tgz bz2 xz cab zst lzh iso",MediaTypes.Ext(p));
 }
 static string Formats=MediaTypes.Extensions+" "+MediaTypes.NativeModels+" "+MediaTypes.Pictures+" "+MediaTypes.Documents+" "+MediaTypes.Fonts+" "+MediaTypes.CAD+" "+MediaTypes.Movies+" "+MediaTypes.Camera+" "+MediaTypes.Projects;
 static bool Safe(string n){
  return n.Length>0&&n.Length<512&&!n.StartsWith("/")&&!n.Contains(":")&&!n.Any(char.IsControl)&&!n.Split('/').Contains("..")&&!n.EndsWith("/")&&Path.GetFileName(n).IndexOfAny(Path.GetInvalidFileNameChars())<0;
 }
 void Add(int i,string name,long size){
  string n=name.Replace('\\','/');
  if(!Safe(n))return;
  files.Add(new Member{id=i,name=n,size=size,preview=MediaTypes.Has(Formats,MediaTypes.Ext(n))&&MediaTypes.Ext(n)!=""&&size<=256L*MB});
 }
 static void Copy(Stream source,Stream dest,int budget){
  var b=new byte[65536];int n;
  while((n=source.Read(b,0,b.Length))!=0){
   if((budget-=n)<0)throw new InvalidDataException("文件超过读取上限");
   dest.Write(b,0,n);
  }
 }
 void Tar(string name,Stream output,int limit){
  if(name!=null&&(name.IndexOfAny("*?[]\\\"".ToCharArray())>=0||name.StartsWith("-")))throw new InvalidDataException();
  string args=(name==null?"-tf ":"-xOf ")+"\""+path+"\""+(name==null?"":" -- \""+name+"\"");
  using(var proc=Process.Start(new ProcessStartInfo(Path.Combine(Environment.SystemDirectory,"tar.exe"),args){UseShellExecute=false,RedirectStandardInput=true,RedirectStandardOutput=true,CreateNoWindow=true}))
  using(var timer=new System.Threading.Timer(_=>{try{proc.Kill();}catch{}},null,45000,Timeout.Infinite)){
   proc.StandardInput.Close();
   try{
    Copy(proc.StandardOutput.BaseStream,output,limit);
    if(!proc.WaitForExit(2000)||proc.ExitCode!=0)throw new InvalidDataException("无法读取压缩包，可能已加密或缺少分卷");
   }finally{if(!proc.HasExited)proc.Kill();}
  }
 }
 ZipArchive Zip(){
  // Bound the central directory before the framework creates per-entry objects.
  using(var f=File.OpenRead(path)){
   int n=(int)Math.Min(65557,f.Length);
   f.Seek(-n,SeekOrigin.End);
   var data=new BinaryReader(f).ReadBytes(n);
   for(int i=n-22;i>=0;i--)if(BitConverter.ToUInt32(data,i)==0x06054b50&&i+22+BitConverter.ToUInt16(data,i+20)==n){
    if(BitConverter.ToUInt16(data,i+10)>20000||BitConverter.ToUInt32(data,i+12)>8*MB)throw new InvalidDataException("压缩包目录过大");
    return ZipFile.Open(path,ZipArchiveMode.Read,Encoding.GetEncoding(936));
   }
  }
  throw new InvalidDataException("不是常规 ZIP 文件");
 }
 public Stream List(){
  if(listed)throw new InvalidOperationException();listed=true;
  if(tar){
   using(var buf=new MemoryStream()){
    try{Tar(null,buf,2*MB);}
    catch(InvalidDataException){
     if(MediaTypes.Ext(path)!="gz"||path.EndsWith(".tar.gz",StringComparison.OrdinalIgnoreCase))throw;
     using(var f=File.OpenRead(path)){
      if(f.Length<18||f.ReadByte()!=31||f.ReadByte()!=139||f.ReadByte()!=8)throw;
     }
     singleGzip=true;buf.SetLength(0);
     Add(0,Path.GetFileNameWithoutExtension(path),-1);
    }
    string text;
    try{text=new UTF8Encoding(false,true).GetString(buf.GetBuffer(),0,(int)buf.Length);}
    catch(DecoderFallbackException){text=Encoding.Default.GetString(buf.GetBuffer(),0,(int)buf.Length);}
    var names=text.Split('\n');
    if(names.Length>20001)throw new InvalidDataException();
    for(int i=0;i<names.Length;i++)Add(i,names[i].TrimEnd('\r'),-1);
   }
  }else using(var z=Zip()){
   for(int i=0;i<z.Entries.Count;i++){
    var e=z.Entries[i];Add(i,e.FullName,e.Length);
   }
  }
  var json=new JavaScriptSerializer{MaxJsonLength=8*MB}.Serialize(files);
  return new MemoryStream(Encoding.UTF8.GetBytes(json),false);
 }
 public Stream Read(int id){
  var entry=files.First(f=>f.id==id);
  if(tar||entry.size>24*MB)throw new InvalidDataException();
  var m=new MemoryStream((int)entry.size);
  Write(entry,m,24*MB);m.Position=0;return m;
 }
 void Write(Member item,Stream output,int limit){
  if(singleGzip){using(var f=File.OpenRead(path))using(var g=new GZipStream(f,CompressionMode.Decompress))Copy(g,output,limit);return;}
  if(tar){
   if(files.Count(x=>x.name==item.name)!=1)throw new InvalidDataException("存在同名条目");
   Tar(item.name,output,limit);return;
  }
  using(var z=Zip()){
   var e=z.Entries[item.id];
   if(e.FullName.Replace('\\','/')!=item.name||e.Length!=item.size||e.Length>limit)throw new InvalidDataException("超出大小限制或文件发生变化");
   using(var source=e.Open())Copy(source,output,limit);
   if(output.Length!=item.size)throw new InvalidDataException("文件不完整");
  }
 }
 public async System.Threading.Tasks.Task Action(Form owner,int id,bool save){
  var item=files.First(f=>f.id==id);
  string leaf=Path.GetFileName(item.name);
  if(!item.preview&&!save)throw new InvalidDataException();
  if(leaf.TrimEnd(' ','.')!=leaf||leaf.Length>170||leaf.StartsWith("-")||System.Text.RegularExpressions.Regex.IsMatch(leaf,@"^(CON|PRN|AUX|NUL|COM\d|LPT\d)(\.|$)",System.Text.RegularExpressions.RegexOptions.IgnoreCase))throw new InvalidDataException("不支持此文件名");
  string dest=null;
  if(save){
   using(var dlg=new SaveFileDialog{FileName=leaf,Title="提取单个文件",OverwritePrompt=true}){
    if(dlg.ShowDialog(owner)!=DialogResult.OK)return;
    dest=dlg.FileName;
    if(string.Equals(path,dest,StringComparison.OrdinalIgnoreCase))throw new InvalidDataException("不能覆盖源文件");
   }
  }
  string tmp=save?Path.Combine(Path.GetDirectoryName(dest),".pupil-"+Guid.NewGuid().ToString("N")+".tmp"):Path.Combine(Path.GetTempPath(),"PupilRead-"+Guid.NewGuid().ToString("N"),leaf);
  if(!save)Directory.CreateDirectory(Path.GetDirectoryName(tmp));

  try{
   await System.Threading.Tasks.Task.Run(()=>{using(var o=new FileStream(tmp,FileMode.CreateNew,FileAccess.Write,FileShare.None))Write(item,o,save?1024*MB:256*MB);});
   if(save){
    if(File.Exists(dest))File.Replace(tmp,dest,null);else File.Move(tmp,dest);
    return;
   }
   string root=AppDomain.CurrentDomain.BaseDirectory;
   string exe=MediaTypes.Extra(tmp)?Application.ExecutablePath:Path.GetFullPath(Path.Combine(root,"..",MediaTypes.Accept(tmp)?"视频预览.exe":"图瞳内核.exe"));
   using(var child=Process.Start(new ProcessStartInfo(exe,"\""+tmp+"\""){WorkingDirectory=Path.GetDirectoryName(exe),UseShellExecute=false})){

    await System.Threading.Tasks.Task.Run(()=>child.WaitForExit());
   }
  }finally{
   try{if(File.Exists(tmp))File.Delete(tmp);if(!save)Directory.Delete(Path.GetDirectoryName(tmp));}catch{}
  }
 }
}
