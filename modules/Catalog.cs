// Immutable directory batches keep search reads independent of disk access.
using System;
using System.IO;
using System.Linq;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Threading;

internal struct DiskEntry {
 internal string name;
 internal long size, modified;
 internal bool link;
 internal ushort format;
 internal bool Folder {get{return size<0;}}
}
internal sealed class Batch {
 internal string path;
 internal DiskEntry[] entries;
}

internal sealed partial class Catalog : IDisposable {
 static readonly StringComparer Paths=StringComparer.OrdinalIgnoreCase;
 static readonly char[] InvalidName=Path.GetInvalidFileNameChars();
 static readonly char[] InvalidPath={ '/', '\0', '"', ':' };
 internal readonly bool AssetsOnly;
 readonly HashSet<string> changedTrees=new HashSet<string>(Paths);
 int examined;
 readonly object gate=new object();
 readonly Dictionary<string,Batch> tree=new Dictionary<string,Batch>(Paths);
 readonly HashSet<string> pending=new HashSet<string>(Paths);
 readonly List<FileSystemWatcher> watchers=new List<FileSystemWatcher>();
 readonly string cache;
 readonly string[] fixedRoots;
 readonly AutoResetEvent wake=new AutoResetEvent(false);
 Thread worker;
 volatile bool stopped,rebuild,requested;
 volatile string[] volumes=new string[0];
 volatile int count,revision,loaded;
 int missed;
 volatile bool watching,writing;
 internal volatile bool Busy;
 internal int Count {get{return count;}}
 internal int Loaded {get{return loaded;}}
 internal object State {get{lock(gate)return new {drives=volumes,working=Busy,examined=examined,indexed=count,revision,missed,watching,writing,loaded};}}
 internal Catalog(string[] roots,string storage,bool assetsOnly=false){
  AssetsOnly=assetsOnly;
  fixedRoots=roots;cache=storage.TrimEnd('\\')+"\\";
 }
 internal void Start(){
  lock(gate){
   if(worker!=null)return;
   Busy=true;
   worker=new Thread(Loop){Name="Pupil file index",IsBackground=true,Priority=ThreadPriority.BelowNormal};
   worker.Start();
  }
 }
 internal void Refresh(){
  lock(gate){if(!Busy){Busy=true;requested=true;wake.Set();}}
 }
 public void Dispose(){
  stopped=true;wake.Set();
  if(worker==null||worker.Join(1500))wake.Dispose();
 }
 internal static string[] Drives(){
  var roots=new List<string>();
  foreach(var drive in DriveInfo.GetDrives()){
   try{
    if((drive.DriveType==DriveType.Fixed||drive.DriveType==DriveType.Removable)&&drive.IsReady)
     roots.Add(drive.Name);
   }catch(IOException){}catch(UnauthorizedAccessException){}
  }
  return roots.ToArray();
 }
 [DllImport("kernel32.dll",CharSet=CharSet.Unicode,SetLastError=true)]
 static extern bool GetVolumeInformation(string path,IntPtr name,int length,out uint id,out uint max,out uint flags,IntPtr fileSystem,int capacity);
 string Store(string root){
  if(fixedRoots!=null)return cache+Array.IndexOf(fixedRoots,root)+".idx";
  uint serial,max,flags;
  if(!GetVolumeInformation(root,IntPtr.Zero,0,out serial,out max,out flags,IntPtr.Zero,0))return null;
  return cache+root[0]+"-"+serial.ToString("X8")+".idx";
 }
 void ReadCache(string root,string file){
  if(file==null||!File.Exists(file))return;
  try{
   using(var input=new BinaryReader(new FileStream(file,FileMode.Open,FileAccess.Read,FileShare.Read|FileShare.Delete,65536,FileOptions.SequentialScan))){
    if(input.ReadInt32()!=(AssetsOnly?5802:5801)||input.ReadString()!=root)return;
    while(!stopped&&input.BaseStream.Position<input.BaseStream.Length){
     var p=input.ReadString();
     if(p.Length>32767||!p.StartsWith(root,StringComparison.OrdinalIgnoreCase)||!p.EndsWith("\\")||p.Contains(@"\..\")||p.IndexOfAny(InvalidPath,root.Length)>=0)return;
     int n=input.ReadInt32();
     if(n<0||n>2000000||n*18L>input.BaseStream.Length-input.BaseStream.Position)return;
     var entries=new DiskEntry[n];
     for(int i=0;i<n;i++){
      var name=input.ReadString();
      if(name.Length==0||name.Length>255||name=="."||name==".."||name.IndexOfAny(InvalidName)>=0)return;
      entries[i]=new DiskEntry{name=name,format=FormatCode(name),size=input.ReadInt64(),modified=input.ReadInt64(),link=input.ReadBoolean()};
     }
     Publish(p,entries);loaded+=n;
    }
   }
  }catch(IOException){}catch(ArgumentException){}catch(FormatException){}catch(UnauthorizedAccessException){}
 }
 void SaveCache(string root,string file){
  if(file==null){writing=false;return;}
  if(stopped)return;
  string temp=file+"."+Guid.NewGuid().ToString("N")+".tmp";
  try{
   Directory.CreateDirectory(cache);
   using(var output=new BinaryWriter(new FileStream(temp,FileMode.CreateNew,FileAccess.Write,FileShare.None,131072,FileOptions.SequentialScan))){
    output.Write(AssetsOnly?5802:5801);output.Write(root);
    foreach(var batch in Snapshot(root)){
     if(stopped)return;
     output.Write(batch.path);output.Write(batch.entries.Length);
     foreach(var item in batch.entries){
      output.Write(item.name);output.Write(item.size);output.Write(item.modified);output.Write(item.link);
     }
    }
   }
   if(File.Exists(file))File.Replace(temp,file,null);else File.Move(temp,file);
  }catch(IOException){writing=false;}catch(UnauthorizedAccessException){writing=false;}
  finally{try{File.Delete(temp);}catch{}}
 }
 Batch[] Snapshot(string root){
  lock(gate){
   if(string.IsNullOrEmpty(root))return tree.Values.ToArray();
   return tree.Values.Where(x=>x.path.StartsWith(root,StringComparison.OrdinalIgnoreCase)).ToArray();
  }
 }
 void Publish(string p,DiskEntry[] items){
  lock(gate){
   Batch old;
   if(tree.TryGetValue(p,out old))count-=old.entries.Length;
   if(items==null||items.Length==0)tree.Remove(p);
   else{tree[p]=new Batch{path=p,entries=items};count+=items.Length;}
   revision++;
  }
 }
 // Reuse a WIN32_FIND_DATAW buffer across directories. Only copy the long
 // name, attributes, modification time and size from the native record.
 sealed class FindBuffer:IDisposable{
  internal readonly IntPtr ptr=Marshal.AllocHGlobal(592);
  public void Dispose(){Marshal.FreeHGlobal(ptr);}
 }
 [DllImport("kernel32.dll",CharSet=CharSet.Unicode,SetLastError=true)]
 static extern IntPtr FindFirstFileEx(string filter,int level,IntPtr data,int search,IntPtr options,int flags);
 [DllImport("kernel32.dll",CharSet=CharSet.Unicode,SetLastError=true)]
 static extern bool FindNextFile(IntPtr h,IntPtr data);
 [DllImport("kernel32.dll")] static extern bool FindClose(IntPtr h);
 [DllImport("kernel32.dll",CharSet=CharSet.Unicode)] static extern uint GetFileAttributes(string path);
 // Check every parent on an action or watcher update, including stale cached paths.
 static bool IsLocal(string p,string root){
  if(p.Length>32767||!p.StartsWith(root,StringComparison.OrdinalIgnoreCase)||p.Contains(@"\..\")||p.Contains(@"\.\")||
    p.IndexOfAny(InvalidPath,root.Length)>=0)return false;
  for(int i=root.Length;i<p.Length;i++)if(p[i]=='\\'){
   uint attr=GetFileAttributes(@"\\?\"+p.Substring(0,i));
   if((attr&0x410)!=0x10)return false;
  }
  return true;
 }
 internal bool MayUse(string dir,string name,bool folder){
  string root=volumes.FirstOrDefault(v=>dir.StartsWith(v,StringComparison.OrdinalIgnoreCase));
  if(root==null||!IsLocal(dir,root))return false;
  lock(gate){
   Batch batch;
   if(!tree.TryGetValue(dir,out batch)||!batch.entries.Any(e=>e.name==name&&e.Folder==folder&&!e.link))return false;
  }
  uint attr=GetFileAttributes(@"\\?\"+dir+name);
  return attr!=uint.MaxValue&&(attr&0x400)==0&&((attr&16)!=0)==folder;
 }
 DiskEntry[] ReadDirectory(string p,IntPtr data,List<string> children=null){
  if(Paths.Equals(p,cache))return null;
  var namePtr=IntPtr.Add(data,44);
  var h=FindFirstFileEx(@"\\?\"+p+"*",1,data,0,IntPtr.Zero,2);
  if(h==new IntPtr(-1)){
   if(Marshal.GetLastWin32Error()!=2)Interlocked.Increment(ref missed);
   return null;
  }
  List<DiskEntry> items=null;int seen=0;
  try{
   do{
    if(stopped)return null;
    string name=Marshal.PtrToStringUni(namePtr);
    int attr=Marshal.ReadInt32(data);
    if(name=="."||name=="..")continue;
    seen++;
    bool folder=(attr&16)!=0,link=(attr&0x400)!=0;
    if(folder&&!link&&children!=null)children.Add(name);
    ushort format=folder||link?(ushort)0:FormatCode(name);
    if(AssetsOnly&&format==0)continue;
    if(items==null)items=new List<DiskEntry>();
    items.Add(new DiskEntry{name=name,link=link,format=format,
     size=folder?-1:((long)Marshal.ReadInt32(data,28)<<32)|(uint)Marshal.ReadInt32(data,32),modified=Marshal.ReadInt64(data,20)});
   }while(FindNextFile(h,data));
   if(Marshal.GetLastWin32Error()!=18)Interlocked.Increment(ref missed);
   if(children!=null)Interlocked.Add(ref examined,seen);
   return items==null?null:items.ToArray();
  }finally{FindClose(h);}
 }
 static bool LowPriority(string name){
  return Paths.Equals(name,"Windows")||Paths.Equals(name,"ProgramData")||Paths.Equals(name,"AppData")||
   Paths.Equals(name,"Program Files")||Paths.Equals(name,"Program Files (x86)")||Paths.Equals(name,"node_modules")||name.StartsWith("$");
 }
 // Walk depth-first on the background thread to limit pending paths and disk contention.
 void Walk(IEnumerable<string> start,HashSet<string> stale){
  var queue=new Stack<string>(start);
  var later=new Stack<string>();
  var children=new List<string>();
  using(var buffer=new FindBuffer()){
   while(!stopped&&queue.Count+later.Count>0){
    string p=(queue.Count==0?later:queue).Pop();
    children.Clear();
    var items=ReadDirectory(p,buffer.ptr,children);
    bool cached=stale!=null&&stale.Remove(p);
    if(cached||items!=null){
     Batch old;
     lock(gate)tree.TryGetValue(p,out old);
     if(old==null?items!=null:items==null||!SameEntries(items,old.entries))Publish(p,items);
    }
    foreach(var child in children)
     (LowPriority(child)?later:queue).Push(p+child+"\\");
   }
  }
 }
 static bool SameEntries(DiskEntry[] a,DiskEntry[] b){
  if(a.Length!=b.Length)return false;
  for(int i=0;i<a.Length;i++)
   if(a[i].size!=b[i].size||a[i].modified!=b[i].modified||a[i].link!=b[i].link||a[i].name!=b[i].name)return false;
  return true;
 }
 void Change(string path){
  if(stopped||path.StartsWith(cache,StringComparison.OrdinalIgnoreCase))return;
  if(AssetsOnly&&!Previewable(path))return;
  int idx=path.LastIndexOf('\\');if(idx<0)return;
  lock(gate){
   if(stopped)return;
   pending.Add(path.Substring(0,idx+1));
   if(pending.Count>10000){pending.Clear();rebuild=true;}
   wake.Set();
  }
 }
 void Update(string p){
  var root=volumes.FirstOrDefault(v=>p.StartsWith(v,StringComparison.OrdinalIgnoreCase));
  if(root==null||!IsLocal(p,root))return;
  Batch old;
  lock(gate)tree.TryGetValue(p,out old);
  DiskEntry[] now;
  using(var buffer=new FindBuffer())now=ReadDirectory(p,buffer.ptr)??new DiskEntry[0];
  if(old!=null&&SameEntries(old.entries,now))return;
  if(AssetsOnly){Publish(p,now);return;}
  var gone=new HashSet<string>(StringComparer.Ordinal);
  if(old!=null)foreach(var e in old.entries)if(e.Folder&&!e.link)gone.Add(e.name);
  var added=new List<string>();
  foreach(var e in now)if(e.Folder&&!e.link&&!gone.Remove(e.name))added.Add(p+e.name+"\\");
  Publish(p,now);
  foreach(var name in gone)foreach(var batch in Snapshot(p+name+"\\"))Publish(batch.path,null);
  if(added.Count>0)Walk(added,null);
 }
 void TreeChanged(string path){
  if(stopped||path.StartsWith(cache,StringComparison.OrdinalIgnoreCase))return;
  lock(gate){
   if(stopped)return;
   changedTrees.Add(path+"\\");
   if(changedTrees.Count>256){changedTrees.Clear();rebuild=true;}
   wake.Set();
  }
 }
 void UpdateTree(string path){
  var root=volumes.FirstOrDefault(v=>path.StartsWith(v,StringComparison.OrdinalIgnoreCase));
  if(root==null)return;
  var previous=new HashSet<string>(Snapshot(path).Select(b=>b.path),Paths);
  if(IsLocal(path,root))Walk(new[]{path},previous);
  foreach(var p in previous)Publish(p,null);
 }
 void Unwatch(){
  foreach(var watcher in watchers)watcher.Dispose();
  watchers.Clear();
 }
 void Watch(string root){
  try{
   var watcher=new FileSystemWatcher(root);
   watchers.Add(watcher);
   watcher.IncludeSubdirectories=true;watcher.InternalBufferSize=65536;
   watcher.NotifyFilter=NotifyFilters.FileName|NotifyFilters.Size|NotifyFilters.LastWrite;
   if(!AssetsOnly)watcher.NotifyFilter|=NotifyFilters.DirectoryName;
   else {
    // Directory events are separate so the compact index never stores empty trees.
    var dirs=new FileSystemWatcher(root){IncludeSubdirectories=true,InternalBufferSize=32768,NotifyFilter=NotifyFilters.DirectoryName};
    watchers.Add(dirs);
    dirs.Created+=(s,e)=>TreeChanged(e.FullPath);
    dirs.Deleted+=(s,e)=>TreeChanged(e.FullPath);
    dirs.Renamed+=(s,e)=>{TreeChanged(e.OldFullPath);TreeChanged(e.FullPath);};
    dirs.Error+=(s,e)=>{watching=false;rebuild=true;};
    dirs.EnableRaisingEvents=true;
   }
   watcher.Created+=(s,e)=>Change(e.FullPath);
   watcher.Deleted+=(s,e)=>Change(e.FullPath);
   watcher.Changed+=(s,e)=>Change(e.FullPath);
   watcher.Renamed+=(s,e)=>{Change(e.OldFullPath);Change(e.FullPath);};
   watcher.Error+=(s,e)=>{watching=false;rebuild=true;};
   watcher.EnableRaisingEvents=true;
  }catch(Exception){watching=false;}
 }
 void Scan(string[] roots){
  Unwatch();
  lock(gate){
   Busy=true;volumes=roots;pending.Clear();changedTrees.Clear();examined=0;missed=0;watching=true;writing=true;loaded=0;rebuild=false;requested=false;
   tree.Clear();count=0;revision++;
  }
  foreach(var root in roots)Watch(root);
  foreach(var root in roots)ReadCache(root,Store(root));
  var stale=new HashSet<string>(Snapshot(null).Select(x=>x.path),Paths);
  // Keep at most two volumes in flight. Do not compete for the same directory.
  if(roots.Length>1&&Environment.ProcessorCount>1){
   var first=roots[0];
   var separate=new HashSet<string>(stale.Where(p=>p.StartsWith(first,StringComparison.OrdinalIgnoreCase)),Paths);
   stale.ExceptWith(separate);
   Exception failure=null;
   var other=new Thread(delegate(){
    try{Walk(new[]{first},separate);}catch(Exception ex){failure=ex;}
   }){IsBackground=true,Priority=ThreadPriority.BelowNormal};
   other.Start();
   try{Walk(roots.Skip(1),stale);}finally{other.Join();}
   if(failure!=null)throw new IOException("目录读取失败",failure);
   stale.UnionWith(separate);
  }else Walk(roots,stale);
  foreach(var path in stale)Publish(path,null);
  foreach(var root in roots)SaveCache(root,Store(root));
  lock(gate){Busy=false;revision++;}
 }
 void Loop(){
  try{
   var check=DateTime.MinValue;var nextScan=DateTime.MinValue;
   while(!stopped){
    var now=DateTime.UtcNow;
    if(now>=check||rebuild||requested){
     var current=fixedRoots??Drives();
     if(requested||nextScan==DateTime.MinValue||!current.SequenceEqual(volumes,Paths)||rebuild&&now>=nextScan){
      Scan(current);nextScan=DateTime.UtcNow.AddSeconds(2);
     }
     check=DateTime.UtcNow.AddSeconds(5);
    }
    wake.WaitOne(400);
    if(stopped)break;
    string[] paths,changes;
    lock(gate){if(pending.Count==0&&changedTrees.Count==0)continue;}
    Thread.Sleep(160);
    lock(gate){paths=pending.ToArray();pending.Clear();changes=changedTrees.ToArray();changedTrees.Clear();}
    foreach(var path in changes){if(stopped)return;UpdateTree(path);}
    foreach(var path in paths){if(stopped)return;Update(path);}
   }
  }catch(Exception){watching=false;Interlocked.Increment(ref missed);lock(gate){Busy=false;revision++;worker=null;}}
  finally{Unwatch();}
 }
}
