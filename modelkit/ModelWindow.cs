using System;
using System.IO;
using System.Linq;
using System.Drawing;
using System.Diagnostics;
using System.Windows.Forms;
using System.Web.Script.Serialization;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

class ModelWindow:Form {
 const string OriginUrl="https://model.pupil.invalid/";
 readonly WebView2 browser=new WebView2();
 readonly string[] paths;
 int index,pending;
 bool closing;
 Bundle bundle;
 bool More {get{return MediaTypes.Has(MediaTypes.More+" json avif",MediaTypes.Ext(FilePath));}}
 string Page {get{return OriginUrl+(More?"more.html":"index.html");}}
 void Navigate(CoreWebView2 w){
  bundle=More?new Bundle(FilePath):null;
  if(w.Source==Page)w.Reload();else w.Navigate(Page);
 }
 string FilePath {get{return paths[index];}}
 readonly JavaScriptSerializer json=new JavaScriptSerializer();
 [System.Runtime.InteropServices.DllImport("user32.dll")] static extern bool SetProcessDPIAware();
 [STAThread] static void Main(string[] args){
  SetProcessDPIAware();
#if MODEL_QA
  Console.OutputEncoding=System.Text.Encoding.UTF8;
#endif
  Application.EnableVisualStyles();
  var paths=args.Where(MediaTypes.Extra).Where(MediaTypes.Local).ToArray();
  if(paths.Length>0)Application.Run(new ModelWindow(paths));
 }
 ModelWindow(string[] src){
  paths=src;Text="万创·图瞳  /  三维预览";
  Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);
  StartPosition=FormStartPosition.CenterScreen;Width=1180;Height=780;MinimumSize=new Size(740,480);
  BackColor=browser.DefaultBackgroundColor=PlayerTheme.Light()?Color.White:Color.FromArgb(24,24,26);
  browser.Dock=DockStyle.Fill;Controls.Add(browser);
  FormClosing+=(s,e)=>{
   if(pending>0&&e.CloseReason==CloseReason.UserClosing){e.Cancel=true;closing=true;Hide();browser.Dispose();}
  };
  Shown+=async delegate{
   try{
    var storage=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"VantronPupil","ModelWeb");
    await browser.EnsureCoreWebView2Async(await CoreWebView2Environment.CreateAsync(null,storage));
    var w=browser.CoreWebView2;
    w.Settings.AreDevToolsEnabled=false;w.Settings.AreDefaultContextMenusEnabled=false;
    w.Settings.IsZoomControlEnabled=false;browser.AllowExternalDrop=false;
    w.SetVirtualHostNameToFolderMapping("model.pupil.invalid",Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"assets"),CoreWebView2HostResourceAccessKind.Deny);
    w.NavigationStarting+=(s,e)=>{e.Cancel=e.Uri!=Page;};
    w.NewWindowRequested+=(s,e)=>e.Handled=true;
    w.DownloadStarting+=(s,e)=>e.Cancel=true;
    w.AddWebResourceRequestedFilter("*",CoreWebView2WebResourceContext.All);
    w.WebResourceRequested+=async (s,e)=>{
     string url=e.Request.Uri;
     if(More&&(url=="https://input.pupil.invalid/list"||url.StartsWith("https://input.pupil.invalid/entry/"))){
      var wait=e.GetDeferral();
      var current=bundle;
      try{
       var stream=await System.Threading.Tasks.Task.Run(()=>url.EndsWith("/list")?current.List():current.Read(int.Parse(url.Substring(url.LastIndexOf('/')+1))));
       if(IsDisposed||bundle!=current){stream.Dispose();return;}
       e.Response=w.Environment.CreateWebResourceResponse(stream,200,"OK","Access-Control-Allow-Origin: https://model.pupil.invalid\r\nContent-Type: application/octet-stream\r\nCache-Control: no-store\r\nContent-Length: "+stream.Length);
      }catch{if(!IsDisposed)e.Response=w.Environment.CreateWebResourceResponse(null,422,"Unavailable","Access-Control-Allow-Origin: https://model.pupil.invalid");}
      finally{try{wait.Complete();}catch{}}
      return;
     }
     if(!More&&url=="https://input.pupil.invalid/converted"){
      var ext=MediaTypes.Ext(FilePath);
      var package=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,ext=="rvt"||ext=="rfa"?"rvt.tar.xz":"cad.tar.xz");
      if(!File.Exists(package)||!File.Exists(Path.Combine(Environment.SystemDirectory,"tar.exe"))){
       e.Response=w.Environment.CreateWebResourceResponse(null,424,"Missing reader","Access-Control-Allow-Origin: https://model.pupil.invalid");
       return;
      }
      var wait=e.GetDeferral();
      string original=FilePath;
      try{
       var converted=await System.Threading.Tasks.Task.Run(()=>ConvertModel.Read(original));
       if(IsDisposed||FilePath!=original){if(converted!=null)converted.Dispose();return;}
       e.Response=w.Environment.CreateWebResourceResponse(converted,converted==null?404:200,converted==null?"Not found":"OK","Access-Control-Allow-Origin: https://model.pupil.invalid\r\nContent-Type: application/octet-stream\r\nCache-Control: no-store");
      }catch{}finally{try{wait.Complete();}catch{}}
      return;
     }
     if(url=="https://input.pupil.invalid/source"){
      try{
       var stream=new FileStream(FilePath,FileMode.Open,FileAccess.Read,FileShare.ReadWrite|FileShare.Delete);
       e.Response=w.Environment.CreateWebResourceResponse(stream,200,"OK","Access-Control-Allow-Origin: https://model.pupil.invalid\r\nContent-Type: application/octet-stream\r\nCache-Control: no-store\r\nContent-Length: "+stream.Length);return;
      }catch{}
     }else if(url.StartsWith(OriginUrl,StringComparison.Ordinal)||url.StartsWith("blob:"+OriginUrl,StringComparison.Ordinal)||url.StartsWith("data:",StringComparison.Ordinal))return;
     e.Response=w.Environment.CreateWebResourceResponse(null,403,"Blocked","");
    };
    w.WebMessageReceived+=async (s,e)=>{
     if(e.Source!=Page)return;
     try{
      var msg=e.TryGetWebMessageAsString();
      if(More&&(msg.StartsWith("open:")||msg.StartsWith("save:"))){
       if(pending>=3){MessageBox.Show(this,"请先关闭部分压缩包预览窗口。","图瞳");return;}
       pending++;
       try{await bundle.Action(this,int.Parse(msg.Substring(5)),msg.StartsWith("save:"));}
       catch(Exception ex){if(!closing&&!IsDisposed)MessageBox.Show(this,"读取失败，请检查文件大小、加密状态或文件名。\n"+ex.Message,"图瞳");}
       finally{if(--pending==0&&closing)Close();}
       return;
      }
      if(msg=="ready"){
       Text=Path.GetFileName(FilePath)+"    ·    万创·图瞳";
       w.PostWebMessageAsJson(json.Serialize(new {name=Path.GetFileName(FilePath),ext=MediaTypes.Ext(FilePath),size=new FileInfo(FilePath).Length,light=PlayerTheme.Light(),index,total=paths.Length}));
      }else if(msg=="close")Close();
      else if(msg=="locate")Process.Start(new ProcessStartInfo(Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Windows),"explorer.exe"),"/select,\""+FilePath+"\""){UseShellExecute=false});
      else if(msg=="choose")System.Diagnostics.Process.Start(new ProcessStartInfo(Path.Combine(Environment.SystemDirectory,"rundll32.exe"),"shell32.dll,OpenAs_RunDLL \""+FilePath+"\""){UseShellExecute=false});
      else if(msg.StartsWith("art:")&&msg.Length<122000)ScanCache.Save(FilePath,Convert.FromBase64String(msg.Substring(4)));
      else if((msg=="next"&&index+1<paths.Length)||(msg=="prev"&&index>0)){index+=msg=="next"?1:-1;Navigate(w);}
#if MODEL_QA
      else if(msg.StartsWith("qa:")){
       Console.WriteLine(Path.GetExtension(FilePath)+" "+msg.Substring(3));
       if(index+1==paths.Length)Close();else{index++;Navigate(w);}
      }
#endif
     }catch(Exception){MessageBox.Show("文件已移动或无法读取。","图瞳");}
    };
    w.ProcessFailed+=(s,e)=>{if(e.ProcessFailedKind==CoreWebView2ProcessFailedKind.RenderProcessExited)Text="三维预览中断，请关闭后重新打开";};
    Navigate(w);
   }catch(Exception ex){MessageBox.Show(ex.Message,"无法启动三维预览");Close();}
  };
 }
}
