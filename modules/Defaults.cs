using System;
using System.IO;
using System.Collections.Generic;
using System.Linq;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Text;
using Microsoft.Win32;
using System.Web.Script.Serialization;

// Register available handlers only. Windows retains the user's final choice.
internal sealed class Defaults {
 const string Brand="万创·图瞳", Prefix="VantronPupil.File.";
 const string Caps=@"Software\VantronPupil\Capabilities", Store=@"Software\VantronPupil\OpenDefaults";
 const string Classes=@"Software\Classes\", Registered=@"Software\RegisteredApplications";
 static readonly object gate=new object();
 readonly RegistryKey root;
 readonly string exe;
 readonly Func<string,App> query;
 readonly Action launch,notify;
 internal sealed class App {
  public string id {get;set;}
  public string label {get;set;}
  public bool mine {get{return IsOurs(id);}}
 }
 internal sealed class Item {
  public string group,ext;
  public App current,previous;
  public bool pending;
 }
 internal sealed class Report {
  public List<Item> rows=new List<Item>();
  public bool registered,restoring,elsewhere,opened,removed,owner;
  public string error;
 }
 static bool Same(string a,string b){return string.Equals(a,b,StringComparison.OrdinalIgnoreCase);}
 static bool IsOurs(string id){
  return !string.IsNullOrEmpty(id)&&(id.StartsWith(Prefix,StringComparison.OrdinalIgnoreCase)||Same(id,@"Applications\万创·图瞳.exe"));
 }
 internal static IEnumerable<KeyValuePair<string,string>> Types(){
  string[][] groups={
   new[]{"图片",MediaTypes.Pictures},
   new[]{"设计与文档",MediaTypes.Documents},
   new[]{"CAD 图纸",MediaTypes.CAD},
   new[]{"三维模型",MediaTypes.NativeModels+" "+MediaTypes.ModelReaders},
   new[]{"字体",MediaTypes.Fonts},new[]{"扩展预览",MediaTypes.More},
   new[]{"视频",MediaTypes.Movies},new[]{"相机原片",MediaTypes.Camera},new[]{"视频工程",MediaTypes.Projects}
  };
  foreach(var group in groups)foreach(string ext in group[1].Split(' '))
   yield return new KeyValuePair<string,string>("."+ext,group[0]);
 }
 [ComImport,Guid("4e530b0a-e611-4c77-a3ac-9031d022281b"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
 interface IDefaults {
  [PreserveSig] int QueryCurrentDefault([MarshalAs(UnmanagedType.LPWStr)]string ext,int type,int level,
   [MarshalAs(UnmanagedType.LPWStr)]out string progId);
 }
 [DllImport("shlwapi.dll",CharSet=CharSet.Unicode)]
 static extern int AssocQueryString(uint flags,uint which,string ext,string verb,StringBuilder buf,ref uint count);
 [DllImport("shell32.dll")] static extern void SHChangeNotify(uint what,uint flags,IntPtr p1,IntPtr p2);
 static string Assoc(string ext,uint which){
  var buf=new StringBuilder(1024);uint count=(uint)buf.Capacity;
  return AssocQueryString(0,which,ext,null,buf,ref count)==0?buf.ToString():"";
 }
 static App Read(IDefaults api,string ext){
  string id=null;
  int hr=api.QueryCurrentDefault(ext,0,1,out id); // AT_FILEEXTENSION, AL_EFFECTIVE
  if(hr!=0||string.IsNullOrEmpty(id))id=Assoc(ext,20);
  if(Same(id,"Unknown"))return new App{id="",label="未设置"};
  string label=IsOurs(id)?Brand:Assoc(ext,4);
  if(string.IsNullOrEmpty(id)&&label!="")id=label;
  if(string.IsNullOrEmpty(label))label=string.IsNullOrEmpty(id)?"未设置":id;
  return new App{id=id??"",label=label};
 }
 static void ShowWindows(){
#if !DEFAULTS_QA
  string url="ms-settings:defaultapps";
  using(var key=Registry.LocalMachine.OpenSubKey(@"Software\Microsoft\Windows NT\CurrentVersion")){
   int build;
   if(key!=null&&int.TryParse(key.GetValue("CurrentBuildNumber") as string,out build)&&build>=22000)
    url+="?registeredAppUser="+Uri.EscapeDataString(Brand);
  }
  using(var p=Process.Start(new ProcessStartInfo(url){UseShellExecute=true})){}
#endif
 }
 static void Notify(){
#if !DEFAULTS_QA
  SHChangeNotify(0x08000000,0,IntPtr.Zero,IntPtr.Zero);
#endif
 }
 internal Defaults(RegistryKey registry,string launcher,Func<string,App> reader,Action settings,Action refresh){
  root=registry;exe=launcher;query=reader;launch=settings;notify=refresh;
 }
 string Get(string path,string name){
  using(var k=root.OpenSubKey(path))return k==null?null:k.GetValue(name,null,RegistryValueOptions.DoNotExpandEnvironmentNames) as string;
 }
 void Set(string path,string name,string value){
  using(var k=root.CreateSubKey(path))k.SetValue(name,value,RegistryValueKind.String);
 }
 void Remove(string path,string name,string expected){
  if(!Same(Get(path,name),expected))return;
  using(var k=root.OpenSubKey(path,true))if(k!=null)k.DeleteValue(name,false);
 }
 internal static string Id(string ext){return Prefix+ext.Substring(1);}
 static string With(string ext){return Classes+ext+@"\OpenWithProgids";}
 string Command {get{return "\""+exe+"\" \"%1\"";}}
 void Register(Report state){
  // Save first, before making this executable available as an option.
  var backup=state.rows.ToDictionary(r=>r.ext,r=>r.previous??r.current);
  Set(Store,"Previous",new JavaScriptSerializer().Serialize(backup));
  Set(Store,"Owner",exe);
  Set(Store,"Restoring","0");
  string icon="\""+exe+"\",0";
  Set(Caps,"ApplicationName",Brand);Set(Caps,"ApplicationIcon",icon);
  Set(Caps,"ApplicationDescription","预览图片、设计稿、PDF、三维模型和视频");
  foreach(var item in state.rows){
   string id=Id(item.ext),path=Classes+id;
   Set(path,"",item.ext.Substring(1).ToUpperInvariant()+" 文件");
   Set(path+@"\DefaultIcon","",icon);
   Set(path+@"\Application","ApplicationName",Brand);
   Set(path+@"\Application","ApplicationIcon",icon);
   Set(path+@"\shell\open\command","",Command);
   Set(Caps+@"\FileAssociations",item.ext,id);
   using(var existing=root.OpenSubKey(Classes+item.ext)){
    if(existing==null)Set(Store,"Created"+item.ext,"2");
    else using(var with=existing.OpenSubKey("OpenWithProgids")){
     if(with==null)Set(Store,"Created"+item.ext,"1");
    }
   }
   Set(With(item.ext),id,"");
  }
  Set(Registered,Brand,Caps);
  notify();
 }
 void Prune(string path){
  using(var key=root.OpenSubKey(path)){
   if(key==null||key.ValueCount!=0||key.SubKeyCount!=0)return;
  }
  root.DeleteSubKey(path,false);
 }
 internal void Unregister(){
  if(!Same(Get(Store,"Owner"),exe))return;
  Remove(Registered,Brand,Caps);
  foreach(var pair in Types()){
   string id=Id(pair.Key),path=Classes+id;
   string cmd=Get(path+@"\shell\open\command","");
   if(cmd!=null&&!Same(cmd,Command))continue;
   Remove(With(pair.Key),id,"");
   string created=Get(Store,"Created"+pair.Key);
   if(created=="1"||created=="2")Prune(With(pair.Key));
   if(created=="2")Prune(Classes+pair.Key);
   root.DeleteSubKeyTree(path,false);
  }
  root.DeleteSubKeyTree(Caps,false);
  root.DeleteSubKeyTree(Store,false);
  notify();
 }
 Report Status(){
  var state=new Report();
  var owner=Get(Store,"Owner");
  state.elsewhere=!string.IsNullOrEmpty(owner)&&!Same(owner,exe);
  state.owner=Same(owner,exe);
  state.registered=state.owner&&Same(Get(Registered,Brand),Caps);
  state.restoring=Same(owner,exe)&&Get(Store,"Restoring")=="1";
  var backup=new JavaScriptSerializer().Deserialize<Dictionary<string,App>>(Get(Store,"Previous")??"{}");
  foreach(var pair in Types()){
   App old;backup.TryGetValue(pair.Key,out old);
   var now=query(pair.Key);
   state.rows.Add(new Item{group=pair.Value,ext=pair.Key,current=now,previous=old,
    pending=now.mine&&old!=null&&!old.mine&&!string.IsNullOrEmpty(old.id)});
  }
  return state;
 }
 internal Report Run(string action){
  var state=Status();
  if(action=="defaults-status")return state;
  if(action=="defaults-set"){
   Register(state);state=Status();
  }else if(action=="defaults-restore"||action=="defaults-check"){
   if(!Same(Get(Store,"Owner"),exe)||action=="defaults-check"&&!state.restoring)return state;
   if(!state.rows.Any(r=>r.pending)){
    Unregister();state=Status();state.removed=true;return state;
   }
   if(action=="defaults-check")return state;
   Set(Store,"Restoring","1");state.restoring=true;
  }else if(action!="defaults-open"||!state.registered)throw new ArgumentException();
  try{launch();state.opened=true;}
  catch{state.error="请手动打开 Windows 设置 → 应用 → 默认应用，搜索万创·图瞳。";}
  return state;
 }
 internal static object Handle(string action){
  lock(gate){
   try{
    var api=(IDefaults)Activator.CreateInstance(Type.GetTypeFromCLSID(new Guid("591209C7-767B-42B2-9FBA-44EE4615F2C7"),true));
    try{
#if DEFAULTS_QA
     using(var test=Registry.CurrentUser.CreateSubKey(@"Software\VantronPupilTests\"+Process.GetCurrentProcess().Id)){
      return new Defaults(test,ApplicationPath,e=>Read(api,e),ShowWindows,Notify).Run(action);
     }
#else
     return new Defaults(Registry.CurrentUser,ApplicationPath,e=>Read(api,e),ShowWindows,Notify).Run(action);
#endif
    }finally{Marshal.ReleaseComObject(api);}
   }catch(Exception){return new {error="未能读取或更新打开方式，请检查当前用户的权限后重试。"};}
  }
 }
 static string ApplicationPath {get{return System.Reflection.Assembly.GetExecutingAssembly().Location;}}
 internal static void RemoveOnUninstall(){
  try{new Defaults(Registry.CurrentUser,ApplicationPath,null,null,Notify).Unregister();}catch{}
 }
}
