// Local IPC for the bundled WebView2 front end. No externally bound sockets.
using System;
using System.IO;
using System.Net;
using System.Net.Sockets;
using System.Collections.Generic;
using System.Linq;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;

static class Bridge {
 const int Port=47868;
 const string Origin="http://tauri.localhost";
 static readonly string Base=AppDomain.CurrentDomain.BaseDirectory;
 // 0.5.14: native viewer, WebView2Loader.dll and render live inside 运行时.
 // Keep the old root layout working for older test folders / shortcuts.
 static readonly string Runtime=Directory.Exists(Path.Combine(Base,"运行时"))?Path.Combine(Base,"运行时"):Base;
 static readonly string Viewer=Path.Combine(Runtime,"图瞳内核.exe");
 static readonly SemaphoreSlim slots=new SemaphoreSlim(6);
 static readonly object sync=new object();
 static Catalog catalog;
 static bool done;

 // Restrict IPC to the local WebView2 process tree of this copy of Pupil.
 // Browser Origin is checked separately and cannot substitute for this check.
 [DllImport("iphlpapi.dll")] static extern uint GetExtendedTcpTable(IntPtr table,ref int bytes,bool sort,int family,int kind,uint reserved);
 [DllImport("ntdll.dll")] static extern int NtQueryInformationProcess(IntPtr process,int info,out Basic data,int bytes,IntPtr written);
 [StructLayout(LayoutKind.Sequential)] struct Basic {
  internal IntPtr status,peb,affinity,priority,pid,parent;
 }
 [DllImport("kernel32.dll")] static extern bool SetHandleInformation(IntPtr h,int mask,int flags);
 static int Peer(int remote){
  int bytes=0;
  GetExtendedTcpTable(IntPtr.Zero,ref bytes,false,2,5,0);
  for(int retry=0;retry<3&&bytes>0;retry++){
   var buf=Marshal.AllocHGlobal(bytes);
   try{
    uint error=GetExtendedTcpTable(buf,ref bytes,false,2,5,0);
    if(error==122)continue;
    if(error!=0)break;
    int n=Marshal.ReadInt32(buf);
    for(int i=0;i<n;i++){
     int p=i*24+4;
     if(Marshal.ReadInt32(buf,p+4)!=0x0100007f||Marshal.ReadInt32(buf,p+12)!=0x0100007f)continue;
     int local=(ushort)IPAddress.NetworkToHostOrder(Marshal.ReadInt16(buf,p+8));
     int server=(ushort)IPAddress.NetworkToHostOrder(Marshal.ReadInt16(buf,p+16));
     if(local==remote&&server==Port)return Marshal.ReadInt32(buf,p+20);
    }
   }finally{Marshal.FreeHGlobal(buf);}
  }
  return 0;
 }
 // The WebView2 network process can survive the window that started it.
 static readonly Dictionary<int,long> trustedPeers=new Dictionary<int,long>();
 static bool Allowed(TcpClient client){
  try{
   int pid=Peer(((IPEndPoint)client.Client.RemoteEndPoint).Port);
   int peer=pid;
   long start=0;
   using(var self=Process.GetCurrentProcess()){
    for(int i=0;i<6&&pid>0;i++){
     using(var p=Process.GetProcessById(pid)){
      if(p.SessionId!=self.SessionId)return false;
      if(i==0){
       start=p.StartTime.ToFileTimeUtc();
       long known;
       lock(trustedPeers)if(trustedPeers.TryGetValue(pid,out known)&&known==start)return true;
      }
      if(String.Equals(p.ProcessName,"图瞳内核",StringComparison.OrdinalIgnoreCase)){
       if(!String.Equals(p.MainModule.FileName,Viewer,StringComparison.OrdinalIgnoreCase))return false;
       lock(trustedPeers)trustedPeers[peer]=start;
       return true;
      }
      if(!String.Equals(p.ProcessName,"msedgewebview2",StringComparison.OrdinalIgnoreCase))return false;
      Basic data;
      if(NtQueryInformationProcess(p.Handle,0,out data,Marshal.SizeOf(typeof(Basic)),IntPtr.Zero)!=0)return false;
      pid=data.parent.ToInt32();
     }
    }
   }
  }catch{}
  return false;
 }
 static int catalogUsers;
#if SEARCH_QA
 const int IdleMs=8000;
#else
 const int IdleMs=120000;
#endif
 static readonly System.Threading.Timer idle=new System.Threading.Timer(ReleaseIndex,null,Timeout.Infinite,Timeout.Infinite);
 static readonly Stopwatch unused=new Stopwatch();
 static void ReleaseIndex(object _){
  lock(sync){
   if(done||catalog==null||catalogUsers!=0)return;
   if(catalog.Busy||unused.ElapsedMilliseconds<IdleMs){idle.Change(5000,Timeout.Infinite);return;}
   catalog.Dispose();
   catalog=null;
  }
  // Only after the last index user has left. The bridge is otherwise mostly idle.
  GC.Collect(GC.MaxGeneration,GCCollectionMode.Forced,false);
 }
 static Catalog GetCatalog(bool assets){
  lock(sync){
   if(done)throw new InvalidOperationException();
   if(catalog!=null&&catalog.AssetsOnly&&!assets){catalog.Dispose();catalog=null;}
   if(catalog==null){
#if SEARCH_QA
    var fixture=Path.Combine(Base,"fixture");
    catalog=new Catalog(new[]{fixture+@"\A\",fixture+@"\B\"},Path.Combine(Base,assets?"fixture-assets":"fixture-cache"),assets);
#else
    var cache=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"VantronPupil",assets?"Assets-v1":"Search-v1");
    catalog=new Catalog(null,cache,assets);
#endif
   }
   catalog.Start();
   return catalog;
  }
 }
 static object Handle(Query q){
  if(q==null||q.page<0||q.page>200000||(q.q??"").Length>220)throw new ArgumentException();
  if((q.action??"").StartsWith("defaults-",StringComparison.Ordinal))return Defaults.Handle(q.action);
  if(q.action=="theme"){PlayerTheme.Save(q.q);return new {ok=true};}
  if(q.action=="cdr-preview")return CorelPreview.Read(q);
  if(q.action=="check-drop"){
   if(q.media==null||q.media.Length>512)throw new ArgumentException();
   if(q.media.Length==1&&MediaTypes.ResolveProject(q.media[0])!=q.media[0])return new {project=true};
   return new {folder=q.media.Any(x=>x!=null&&!x.StartsWith(@"\\")&&Directory.Exists(x))};
  }
  if(q.action=="pick-any"||q.action=="model-drop"){
   var files=q.action=="pick-any"?PickAny():q.media;
   if(files!=null)files=files.Select(MediaTypes.ResolveProject).ToArray();
   if(files==null||files.Length==0)return new {ok=true};
   if(files.Length>128||files.Any(x=>!MediaTypes.Local(x)||(!Catalog.Previewable(x)&&!MediaTypes.Draft(x))))return new {error="请选择本地支持的文件，每次最多 128 个"};
   var extra=files.Where(MediaTypes.Extra).ToArray();
   var normal=files.Where(x=>!MediaTypes.Extra(x)&&!MediaTypes.Accept(x)).ToArray();
   var movies=files.Where(MediaTypes.Accept).ToArray();
   if(normal.Length>0)Raise(Launch(normal));
   if(movies.Length>0)Raise(OpenMovie(movies));
   if(extra.Length>0)Raise(OpenModel(extra));
   return new {ok=true};
  }
  if(q.action=="video"){
   string[] media=q.media??new string[0];
   if(media.Length>128||media.Any(f=>!MediaTypes.Accept(f)||!MediaTypes.Local(f)))return new {error="请使用本地视频或工程文件"};
   try{using(var p=OpenMovie(media))return new {ok=true};}
   catch{return new {error="未能启动视频预览，请完整解压图瞳"};}
  }
  if(q.action=="clear-art"){ScanCache.Trim(0);return new {ok=true};}
  if(q.action=="scan-art"){
   if(q.media!=null&&q.media.Length==2&&MediaTypes.Local(q.media[0])&&Catalog.Previewable(q.media[0]))
    ScanCache.Save(q.media[0],Convert.FromBase64String(q.media[1]));
   return new {ok=true};
  }
  lock(sync){catalogUsers++;idle.Change(Timeout.Infinite,Timeout.Infinite);}
  try{return HandleIndexed(q);}
  finally{
   lock(sync){
    if(--catalogUsers==0&&!done){unused.Restart();idle.Change(IdleMs,Timeout.Infinite);}
   }
  }
 }
 static object HandleIndexed(Query q){
  var c=GetCatalog(q.action!="find"&&q.action!="state"&&q.action!="refresh");
  switch(q.action){
   case "asset-state":case "state":return c.State;
   case "asset-refresh":case "refresh":c.Refresh();return c.State;
   case "assets":
   case "find":return c.Search(q);
   case "scan-thumbs":
    if(q.media==null||q.media.Length>16||q.media.Length%2!=0)throw new ArgumentException();
    var images=new string[q.media.Length/2];
    for(int i=0;i<images.Length;i++){
     string dir=q.media[2*i],name=q.media[2*i+1];
     if(!string.IsNullOrEmpty(dir)&&!string.IsNullOrEmpty(name)&&Catalog.Previewable(name)&&c.MayUse(dir,name,false))
      images[i]=ScanThumb.Fetch(dir+name);
    }
    return new {images};
   case "show":
   case "preview":
    if(string.IsNullOrEmpty(q.dir)||string.IsNullOrEmpty(q.name)||!c.MayUse(q.dir,q.name,q.folder))
     return new {error="文件已移动或不可访问，请刷新索引"};
    var path=q.dir+q.name;
    try{
     if(q.action=="preview"){
      if(!q.folder&&(Catalog.Previewable(q.name)||MediaTypes.Draft(q.name))){
       var source=GetForegroundWindow();
       var child=MediaTypes.Extra(path)?OpenModel(new[]{path}):MediaTypes.Accept(path)?OpenMovie(new[]{path}):Launch(new[]{path});
       ThreadPool.QueueUserWorkItem(_=>RaisePreview(child,source));
       return new {ok=true};
      }
      if(q.folder||Catalog.SystemDocument(q.name)){
       using(var p=Process.Start(new ProcessStartInfo(path){UseShellExecute=true,Verb="open",ErrorDialog=false}))return new {ok=true};
      }
     }
     // Explorer only selects the item. Do not execute arbitrary search hits.
     using(var p=Process.Start(new ProcessStartInfo(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Windows),"explorer.exe"),
       "/select,"+Quote(path)){UseShellExecute=false}))return new {ok=true};
    }catch(System.ComponentModel.Win32Exception e){
     return new {error=e.NativeErrorCode==1155?"未设置默认应用，请先在 Windows 中选择打开方式":"无法打开此项目，请点击定位查看"};
    }catch{return new {error="无法打开此项目，请复制路径后查看"};}
   default:throw new ArgumentException();
  }
 }
 static void Reply(NetworkStream s,int status,object data){
  var bytes=data==null?new byte[0]:Encoding.UTF8.GetBytes(new JavaScriptSerializer{MaxJsonLength=12582912}.Serialize(data));
  string headers="HTTP/1.1 "+status+(status==200?" OK":" Error")+"\r\nContent-Type: application/json; charset=utf-8\r\n"+
   "Connection: close\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff\r\n"+
   "Access-Control-Allow-Origin: "+Origin+"\r\nAccess-Control-Allow-Headers: Content-Type\r\n"+
   "Access-Control-Allow-Methods: POST, OPTIONS\r\nAccess-Control-Allow-Private-Network: true\r\nAccess-Control-Max-Age: 600\r\n"+
   "Content-Length: "+bytes.Length+"\r\n\r\n";
  var head=Encoding.ASCII.GetBytes(headers);
  s.Write(head,0,head.Length);s.Write(bytes,0,bytes.Length);
 }
 static void Serve(TcpClient client){
  client.SendTimeout=10000;client.ReceiveTimeout=4000;
  var stream=client.GetStream();
  var buf=new byte[16384];int n=0;
  while(n<buf.Length){
   int b=stream.ReadByte();if(b<0)return;
   buf[n++]=(byte)b;
   if(n>=4&&buf[n-4]==13&&buf[n-3]==10&&buf[n-2]==13&&b==10)break;
  }
  if(n==buf.Length)return;
  var lines=Encoding.ASCII.GetString(buf,0,n).Split(new[]{"\r\n"},StringSplitOptions.RemoveEmptyEntries);
  var headers=new Dictionary<string,string>(StringComparer.OrdinalIgnoreCase);
  for(int i=1;i<lines.Length;i++){
   int j=lines[i].IndexOf(':');if(j<=0)return;
   headers.Add(lines[i].Substring(0,j),lines[i].Substring(j+1).Trim());
  }
  string origin,host;
  if(!headers.TryGetValue("Host",out host)||host!="127.0.0.1:"+Port||
     !headers.TryGetValue("Origin",out origin)||origin!=Origin||!Allowed(client)){
   Reply(stream,403,new {error="当前索引属于其他图瞳实例，请关闭其他版本后重试"});return;
  }
  if(lines[0]=="OPTIONS /search HTTP/1.1"){Reply(stream,200,null);return;}
  int size;string length,type;
  if(lines[0]!="POST /search HTTP/1.1"||headers.ContainsKey("Transfer-Encoding")||
     !headers.TryGetValue("Content-Type",out type)||type!="application/json"||
     !headers.TryGetValue("Content-Length",out length)||!int.TryParse(length,out size)||size<2||size>131072){
   Reply(stream,400,null);return;
  }
  if(size>buf.Length)buf=new byte[size];
  int offset=0;
  while(offset<size){int got=stream.Read(buf,offset,size-offset);if(got<=0)return;offset+=got;}
  object result;
  try{result=Handle(new JavaScriptSerializer().Deserialize<Query>(Encoding.UTF8.GetString(buf,0,size)));}
  catch{Reply(stream,400,new {error="搜索失败，请刷新后重试"});return;}
  Reply(stream,200,result);
 }
 static void Accept(TcpListener listener){
  while(true){
   TcpClient client;
   try{client=listener.AcceptTcpClient();}catch{return;}
   SetHandleInformation(client.Client.Handle,1,0);
   if(!slots.Wait(0)){client.Close();continue;}
   ThreadPool.QueueUserWorkItem(delegate{
    try{Serve(client);}catch{}finally{client.Close();slots.Release();}
   });
  }
 }
 static string Quote(string arg){
  var s=new StringBuilder("\"");int n=0;
  foreach(char c in arg){
   if(c=='\\'){n++;continue;}
   s.Append('\\',c=='"'?2*n+1:n);n=0;s.Append(c);
  }
  return s.Append('\\',2*n).Append('"').ToString();
 }
 [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
 [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr window);
 [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr window,out int pid);
 [DllImport("kernel32.dll")] static extern uint GetCurrentThreadId();
 [DllImport("user32.dll")] static extern bool AttachThreadInput(uint from,uint to,bool attach);
 [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr window,IntPtr after,int x,int y,int width,int height,uint flags);
 [DllImport("user32.dll")] static extern bool IsIconic(IntPtr window);
 [DllImport("user32.dll")] static extern bool ShowWindowAsync(IntPtr window,int command);
 // Do not steal focus back if the user has already switched to another application.
 static void RaisePreview(Process child,IntPtr source){
  using(child)try{
   for(int i=0;i<160&&!child.HasExited;i++){
    child.Refresh();
    var window=child.MainWindowHandle;
    if(window!=IntPtr.Zero){
     var active=GetForegroundWindow();
     if(active!=IntPtr.Zero&&active!=source&&active!=window)return;
     if(IsIconic(window))ShowWindowAsync(window,9);
     if(active==window||SetForegroundWindow(window))return;
     int owner;
     uint ui=GetWindowThreadProcessId(source,out owner),current=GetCurrentThreadId();
     if(ui==0||GetForegroundWindow()!=source)return;
     using(var parent=Process.GetProcessById(owner))
      if(!String.Equals(parent.MainModule.FileName,Viewer,StringComparison.OrdinalIgnoreCase))return;
     // Temporarily share our own foreground viewer's input queue during activation.
     if(AttachThreadInput(current,ui,true)){
      try{
       if(GetForegroundWindow()!=source||SetForegroundWindow(window))return;
      }finally{AttachThreadInput(current,ui,false);}
     }
     if(GetForegroundWindow()!=source)return;
     // Windows can deny activation to a background launcher. Raise just this
     // preview above the search dialog, without leaving it always on top.
     const uint keepBounds=0x0001|0x0002|0x0010|0x0200;
     SetWindowPos(window,new IntPtr(-1),0,0,0,0,keepBounds);
     SetWindowPos(window,new IntPtr(-2),0,0,0,0,keepBounds);
     SetForegroundWindow(window);
     return;
    }
    Thread.Sleep(50);
   }
  }catch(InvalidOperationException){}catch(ArgumentException){}catch(System.ComponentModel.Win32Exception){}
 }
 static void Raise(Process p){
  IntPtr source=GetForegroundWindow();
  ThreadPool.QueueUserWorkItem(_=>RaisePreview(p,source));
 }
 sealed class Owner:IWin32Window {
  public IntPtr Handle {get;set;}
 }
 static string[] PickAny(){
  string[] files=null;
  var window=GetForegroundWindow();
  var t=new Thread(delegate(){
   try{
    using(var pick=new OpenFileDialog()){
     string types=MediaTypes.Pictures+" "+MediaTypes.Documents+" "+MediaTypes.CAD+" "+MediaTypes.Fonts+" "+MediaTypes.Models+" "+MediaTypes.Movies+" "+MediaTypes.Camera+" "+MediaTypes.Projects;
     pick.Title="打开文件";pick.Multiselect=true;pick.RestoreDirectory=true;
     pick.Filter="图瞳支持的文件|"+MediaTypes.Filters(types)+";*.json|动画与动图|*.json;*.svga;*.tgs;*.lottie;*.apng;*.pag;*.riv;*.swf|文档与表格|*.doc;*.docx;*.xls;*.xlsx;*.ppt;*.pptx;*.pdf;*.ofd;*.wps;*.et;*.dps;*.csv;*.txt;*.wpt;*.ett;*.dpt;*.dotx;*.xltx;*.potx;*.docm;*.xlsm;*.pptm;*.odt;*.ods;*.odp;*.epub;*.eml;*.msg;*.xps;*.oxps|压缩包|*.zip;*.7z;*.rar;*.tar;*.gz;*.tgz;*.bz2;*.xz;*.cab;*.zst;*.lzh;*.iso|三维模型与工程|"+MediaTypes.Filters(MediaTypes.NativeModels+" "+MediaTypes.ModelReaders)+"|图片与设计文件|"+MediaTypes.Filters(MediaTypes.Pictures+" "+MediaTypes.Documents)+"|所有文件|*.*";
     if(pick.ShowDialog(new Owner{Handle=window})==DialogResult.OK)files=pick.FileNames;
    }
   }catch(Exception){files=new[]{""};}
  });
  t.SetApartmentState(ApartmentState.STA);t.Start();t.Join();return files;
 }
 static Process OpenModel(string[] paths){
  string dir=Path.Combine(Runtime,"三维扩展");
  return Process.Start(new ProcessStartInfo(Path.Combine(dir,"模型预览.exe"),string.Join(" ",paths.Select(Quote))){WorkingDirectory=dir,UseShellExecute=false});
 }
 static Process OpenMovie(string[] args){
  return Process.Start(new ProcessStartInfo(Path.Combine(Runtime,"视频预览.exe"),string.Join(" ",args.Select(Quote))){UseShellExecute=false,WorkingDirectory=Runtime});
 }
 static bool ViewerRunning(){
  foreach(var p in Process.GetProcessesByName("图瞳内核")){
   using(p)try{
    if(String.Equals(p.MainModule.FileName,Viewer,StringComparison.OrdinalIgnoreCase))return true;
   }catch(InvalidOperationException){}catch(System.ComponentModel.Win32Exception){}
  }
  return false;
 }
 static Process Launch(string[] args){
  return Process.Start(new ProcessStartInfo(Viewer,string.Join(" ",args.Select(Quote))){UseShellExecute=false,WorkingDirectory=Runtime});
 }
 [STAThread] static void Main(string[] args){
  // Older pinned shortcuts may point into the runtime folder.
  if(String.Equals(Path.GetFileName(Application.ExecutablePath),"图瞳预览.exe",StringComparison.OrdinalIgnoreCase)){
   var root=Path.GetFullPath(Path.Combine(Base,@"..\万创·图瞳.exe"));
   if(!File.Exists(root)){MessageBox.Show("请完整解压图瞳后再启动。","万创·图瞳");return;}
   using(var redirected=Process.Start(new ProcessStartInfo(root,string.Join(" ",args.Select(Quote))){UseShellExecute=false,WorkingDirectory=Path.GetDirectoryName(root)})){}
   return;
  }
  args=args.Select(MediaTypes.ResolveProject).Where(a=>!Directory.Exists(a)).ToArray();
  if(args.Length==1&&args[0]=="--remove-default-registration"){Defaults.RemoveOnUninstall();return;}
  var listener=new TcpListener(IPAddress.Loopback,Port);
  try{
   if(!File.Exists(Viewer))
    throw new Exception("未找到运行时程序。\n请完整解压便携包，并直接运行根目录的「万创·图瞳.exe」，不要单独复制或移动「运行时」中的文件。");
   if(!File.Exists(Path.Combine(Runtime,"WebView2Loader.dll")))
    throw new Exception("运行时缺少 WebView2Loader.dll。\n请重新完整解压便携包后，运行根目录的「万创·图瞳.exe」；不要单独复制「图瞳预览.exe」，也不要在压缩包内直接双击程序。");
   var models=args.Where(MediaTypes.Extra).Select(Path.GetFullPath).Where(MediaTypes.Local).ToArray();
   if(models.Length>0){
    using(var p=OpenModel(models)){}
    args=args.Where(p=>!MediaTypes.Extra(p)).ToArray();if(args.Length==0)return;
   }
   var media=args.Where(MediaTypes.Accept).Where(x=>!x.StartsWith(@"\\")).Select(Path.GetFullPath).Where(MediaTypes.Local).ToArray();
   if(media.Length>0){
    using(var p=OpenMovie(media)){}
    args=args.Where(p=>!MediaTypes.Accept(p)).ToArray();if(args.Length==0)return;
   }
   using(var program=Launch(args)){
    // A second window shares the first index. Take over if that window exits.
    bool listening=false;
    do{
     try{
      listener.ExclusiveAddressUse=true;listener.Start(10);SetHandleInformation(listener.Server.Handle,1,0);
      new Thread(()=>Accept(listener)){IsBackground=true}.Start();listening=true;
     }catch(SocketException){listener.Stop();}
    }while(!listening&&!program.WaitForExit(450));
    program.WaitForExit();
    // A preview opened by a search has no second launcher of its own.
    while(listening&&ViewerRunning())Thread.Sleep(450);
   }
  }catch(Exception e){MessageBox.Show("请完整解压便携包后启动。\n\n"+e.Message,"万创·图瞳");}
  finally{
   listener.Stop();
   lock(sync){done=true;if(catalog!=null)catalog.Dispose();}
  }
 }
}
