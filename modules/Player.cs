using System;
using System.Linq;
using System.IO;
using System.Windows.Forms;
using System.Drawing;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;
using System.Threading.Tasks;
using System.Diagnostics;
using System.Collections.Generic;

internal sealed class DisplaySurface : PictureBox {
 internal Size Original;
 protected override void OnPaint(PaintEventArgs e){
  if(Image==null||Original.Width<=0||Original.Height<=0){base.OnPaint(e);return;}
  double fit=Math.Min(Width/(double)Original.Width,Height/(double)Original.Height);
  int w=Math.Max(1,(int)Math.Round(Original.Width*fit)),h=Math.Max(1,(int)Math.Round(Original.Height*fit));
  e.Graphics.DrawImage(Image,new Rectangle((Width-w)/2,(Height-h)/2,w,h));
 }
}
internal sealed class Player : Form {
 [DllImport("user32.dll")] static extern bool SetProcessDPIAware();
 bool? light;
 Color ink=Color.FromArgb(245,245,248),muted=Color.FromArgb(179,179,191),
  bg=Color.FromArgb(24,24,27),soft=Color.FromArgb(42,42,48);
 readonly Decoder decoder;
 readonly Projection sphere=new Projection();
 readonly Timer pulse=new Timer{Interval=28};
 readonly Panel side=new Panel(),top=new Panel(),foot=new Panel(),seek=new Panel();
 readonly DisplaySurface view=new DisplaySurface{BackColor=Color.FromArgb(10,10,12),SizeMode=PictureBoxSizeMode.Zoom};
 readonly ListBox list=new ListBox();
 readonly Label title=new Label(),message=new Label(),info=new Label(),elapsed=new Label(),tip=new Label(),heading=new Label();
 readonly Button open=new Button(),toggle=new Button(),play=new Button(),mute=new Button(),lens=new Button(),full=new Button(),prev=new Button(),next=new Button();
 readonly Button mode=new Button();
 readonly string[] projections={"原始画面","全景 360°","单鱼眼展开","双鱼眼展开","小行星展开"};
 readonly ContextMenuStrip projectionMenu=new ContextMenuStrip{ShowImageMargin=false,BackColor=Color.FromArgb(36,36,42),ForeColor=Color.White,RenderMode=ToolStripRenderMode.System};
 readonly ToolTip tips=new ToolTip();
 Playlist data=new Playlist();
 Piece item;
 int active=-1,serial,gen,sourceW,sourceH;
 bool dragging,paused,finished,mutedSound,fullScreen,hideList,changing,loading,updating,failed;
 int[] frame;
 Bitmap bitmap;
 long pos,duration;
 Point last;
 DateTime since;
 readonly Stopwatch stillClock=new Stopwatch();
 Rectangle saved;
 FormWindowState oldState;
 readonly float scale;
 int D(int n){return (int)Math.Round(n*scale);}
 void Rect(Control c,int x,int y,int w,int h){c.SetBounds(D(x),D(y),Math.Max(1,D(w)),D(h));}
 void LabelIn(Control parent,Label label,string text,bool dim=false){
  parent.Controls.Add(label);label.Text=text;label.TextAlign=ContentAlignment.MiddleLeft;
  label.ForeColor=dim?muted:ink;label.AutoEllipsis=true;
 }
 void Action(Control parent,Button b,string name,Action f,string hint=""){
  parent.Controls.Add(b);b.Text=name;b.FlatStyle=FlatStyle.Flat;b.FlatAppearance.BorderSize=0;
  b.BackColor=soft;b.ForeColor=ink;b.Cursor=Cursors.Hand;b.TabStop=false;
  b.Click+=(s,e)=>f();if(hint!="")tips.SetToolTip(b,hint);
 }
 void SyncPalette(){
  bool white=PlayerTheme.Light();
  if(light==white)return;
  light=white;
  ink=white?Color.FromArgb(30,30,30):Color.FromArgb(245,245,248);
  muted=white?Color.FromArgb(95,95,95):Color.FromArgb(179,179,191);
  bg=white?Color.FromArgb(255,255,255):Color.FromArgb(24,24,27);
  soft=white?Color.FromArgb(240,240,240):Color.FromArgb(42,42,48);
  BackColor=bg;ForeColor=ink;
  side.BackColor=white?Color.FromArgb(255,255,255):Color.FromArgb(29,29,33);
  list.BackColor=side.BackColor;list.ForeColor=ink;
  foreach(var b in new[]{toggle,play,mute,lens,full,prev,next,mode}){
   b.BackColor=soft;b.ForeColor=ink;
  }
  open.BackColor=ink;open.ForeColor=bg;
  title.ForeColor=heading.ForeColor=elapsed.ForeColor=ink;
  info.ForeColor=tip.ForeColor=muted;message.ForeColor=Color.White;
  projectionMenu.BackColor=soft;projectionMenu.ForeColor=ink;
  foreach(ToolStripItem item in projectionMenu.Items){item.BackColor=soft;item.ForeColor=ink;}
  list.Invalidate();seek.Invalidate();
 }
 internal Player(string[] files){
  Text="万创·图瞳   /   视频预览";BackColor=bg;ForeColor=ink;AutoScaleMode=AutoScaleMode.None;
  Font=new Font("Microsoft YaHei UI",9.4f);
  using(var g=CreateGraphics())scale=g.DpiX/96f;
  Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);
  StartPosition=FormStartPosition.CenterScreen;
  MinimumSize=new Size(D(730),D(440));
  var bounds=Screen.FromControl(this).WorkingArea;
  ClientSize=new Size(Math.Min(D(1150),bounds.Width-40),Math.Min(D(730),bounds.Height-80));
  KeyPreview=true;AllowDrop=true;
  decoder=new Decoder();
  Controls.AddRange(new Control[]{top,foot,side,view});
  LabelIn(top,title,"视频预览");title.Font=new Font(Font.FontFamily,11,FontStyle.Bold);
  Action(top,open,"＋  打开文件",()=>Pick(false),"Ctrl + O");
  Action(top,toggle,"播放列表",()=>{hideList=!hideList;LayoutAll();});
  open.BackColor=ink;open.ForeColor=bg;
  LabelIn(view,message,"打开视频或 PR / AE 工程");message.TextAlign=ContentAlignment.MiddleCenter;
  message.BackColor=view.BackColor;message.Font=new Font(Font.FontFamily,11);
  side.BackColor=Color.FromArgb(29,29,33);
  LabelIn(side,heading,"播放列表");heading.Font=new Font(Font,FontStyle.Bold);
  LabelIn(side,tip,"",true);
  list.BackColor=side.BackColor;list.ForeColor=ink;list.BorderStyle=BorderStyle.None;
  list.IntegralHeight=false;list.DrawMode=DrawMode.OwnerDrawFixed;list.ItemHeight=D(62);
  side.Controls.Add(list);
  list.DrawItem+=(s,e)=>{
   if(e.Index<0||e.Index>=data.items.Count)return;
   var p=data.items[e.Index];bool chosen=e.Index==active;
   using(var b=new SolidBrush(chosen?(light==true?Color.FromArgb(213,200,240):Color.FromArgb(55,55,62)):side.BackColor))e.Graphics.FillRectangle(b,e.Bounds);
   if(chosen)e.Graphics.FillRectangle(light==true?Brushes.Black:Brushes.White,0,e.Bounds.Top,D(3),e.Bounds.Height);
   var r=new Rectangle(D(15),e.Bounds.Top+D(8),e.Bounds.Width-D(22),D(22));
   const TextFormatFlags fmt=TextFormatFlags.VerticalCenter|TextFormatFlags.SingleLine|TextFormatFlags.EndEllipsis|TextFormatFlags.NoPrefix;
   TextRenderer.DrawText(e.Graphics,Path.GetFileName(p.file),Font,r,ink,fmt);
   r.Y+=D(24);TextRenderer.DrawText(e.Graphics,(e.Index+1).ToString("D2")+"   "+p.kind+(p.span>0?"   "+Time(p.span):""),Font,r,muted,fmt);
  };
  list.SelectedIndexChanged+=(s,e)=>{if(!changing&&list.SelectedIndex>=0&&list.SelectedIndex!=active)SelectItem(list.SelectedIndex);};
  Action(foot,prev,"‹",()=>SelectItem(active-1),"上一个");
  Action(foot,play,"播放",Pause,"空格");
  Action(foot,next,"›",()=>SelectItem(active+1),"下一个");
  Action(foot,mute,"静音",()=>{mutedSound=!mutedSound;mute.Text=mutedSound?"开声音":"静音";decoder.Volume(mutedSound?0:85);});
  Action(foot,lens,"换镜头",()=>{var ids=decoder.Tracks();if(ids.Count>1){decoder.Track=ids[(ids.IndexOf(decoder.Track)+1)%ids.Count];sphere.Reset();}},"切换视频轨");
  lens.Visible=false;
  Action(foot,full,"全屏",Fullscreen,"双击画面或按 F");
  LabelIn(foot,elapsed,"00:00 / 00:00");LabelIn(foot,info,"",true);
  Action(foot,mode,"原始画面  ▾",()=>projectionMenu.Show(mode,new Point(0,-projectionMenu.GetPreferredSize(Size.Empty).Height)));
  var auto360=projectionMenu.Items.Add("全景 360°  ·  自动选择");
  auto360.ForeColor=ink;auto360.BackColor=soft;
  auto360.Click+=(s,e)=>SetMode(AutomaticMode());
  projectionMenu.Opening+=(s,e)=>{
   auto360.Text=AutomaticMode()==Projection.Planet?"全景 360°  ·  小行星":"全景 360°  ·  标准";
   auto360.Enabled=frame!=null;
  };
  foreach(int i in new[]{0,Projection.Planet,1,2,3}){
   int pick=i;var option=projectionMenu.Items.Add(i==1?"等距柱状  ·  2:1":projections[i]);option.ForeColor=ink;option.BackColor=soft;
   option.Click+=(s,e)=>SetMode(pick);
  }
  foot.Controls.Add(seek);
  seek.Cursor=Cursors.Hand;
  seek.Paint+=(s,e)=>{
   int w=seek.Width,y=seek.Height/2;
   int n=(int)Math.Min(w,Math.Max(0,w*(double)pos/Math.Max(1,duration)));
   e.Graphics.FillRectangle(light==true?Brushes.LightGray:Brushes.DimGray,0,y-D(2),w,D(4));
   e.Graphics.FillRectangle(light==true?Brushes.Black:Brushes.White,0,y-D(2),n,D(4));
   e.Graphics.FillEllipse(light==true?Brushes.Black:Brushes.White,Math.Max(0,Math.Min(w-D(10),n-D(5))),y-D(5),D(10),D(10));
  };
  seek.MouseDown+=(s,e)=>{dragging=true;seek.Capture=true;SeekPoint(e.X);};
  seek.MouseMove+=(s,e)=>{if(dragging)SeekPoint(e.X);};
  seek.MouseUp+=(s,e)=>{if(!dragging)return;dragging=false;seek.Capture=false;Jump(pos);};
  view.DoubleClick+=(s,e)=>Fullscreen();
  view.MouseDown+=(s,e)=>{last=e.Location;view.Capture=true;};
  view.MouseMove+=(s,e)=>{
   if(e.Button!=MouseButtons.Left||sphere.mode==0)return;
   sphere.Rotate((last.X-e.X)*sphere.angle/view.Width,(e.Y-last.Y)*sphere.angle/view.Width,0);
   last=e.Location;serial=-1;
  };
  view.MouseWheel+=(s,e)=>{if(sphere.mode>0){sphere.Rotate(0,0,-e.Delta/20.0);serial=-1;}};
  DragEnter+=(s,e)=>e.Effect=e.Data.GetDataPresent(DataFormats.FileDrop)?DragDropEffects.Copy:DragDropEffects.None;
  DragDrop+=(s,e)=>{var paths=e.Data.GetData(DataFormats.FileDrop) as string[];if(paths!=null)LoadFiles(paths);};
  Resize+=(s,e)=>LayoutAll();
  Shown+=(s,e)=>{LayoutAll();if(files.Length>0)LoadFiles(files);else Pick(true);};
  SyncPalette();Activated+=(s,e)=>SyncPalette();
  pulse.Tick+=(s,e)=>Tick();pulse.Start();
  FormClosed+=(s,e)=>{pulse.Stop();gen++;decoder.Dispose();ReleaseImage();tips.Dispose();projectionMenu.Dispose();};
 }
 int AutomaticMode(){
  return Projection.LooksLikePlanet(frame,sourceW,sourceH)?Projection.Planet:1;
 }
 void SetMode(int pick){
  sphere.mode=pick;sphere.Reset();mode.Text=projections[pick]+"  ▾";serial=-1;
  tips.SetToolTip(mode,pick==Projection.Planet?"小行星近似展开，已限制缺失区域。拖动转向，滚轮缩放，按 R 复位。":"圆形地面选「小行星展开」，标准全景选「等距柱状」。拖动转向，滚轮缩放，按 R 复位。");
  view.Cursor=pick>0?Cursors.Hand:Cursors.Default;
 }
 void LayoutAll(){
  int w=(int)(ClientSize.Width/scale),h=(int)(ClientSize.Height/scale);
  bool sidebar=!fullScreen&&!hideList&&(data.items.Count>1||data.notice!=""||data.title!="");
  side.Visible=sidebar;top.Visible=!fullScreen;toggle.Enabled=(data.items.Count>1||data.notice!=""||data.title!="");
  int t=fullScreen?0:57,sb=sidebar?(w>=865?260:210):0;
  Rect(top,0,0,w,t);Rect(title,18,0,w-246,57);Rect(open,w-211,12,108,33);Rect(toggle,w-94,12,80,33);
  Rect(side,w-sb,t,sb,h-t-86);Rect(heading,15,2,230,44);
  int note=data.notice==""?0:112;
  Rect(list,0,46,sb,h-t-132-note);Rect(tip,15,h-t-86-note,sb-30,note);
  Rect(view,0,t,w-sb,h-t-86);Rect(message,25,5,w-sb-50,h-t-96);
  Rect(foot,0,h-86,w,86);Rect(seek,16,1,w-32,23);
  Rect(prev,16,32,32,33);Rect(play,53,32,59,33);Rect(next,117,32,32,33);Rect(elapsed,161,31,156,35);
  Rect(info,315,31,w-695,35);info.Visible=w>=818;
  Rect(lens,w-356,32,73,33);Rect(mode,w-273,32,114,33);
  Rect(mute,w-151,32,69,33);Rect(full,w-75,32,59,33);
 }
 void Pick(bool initial){
  using(var dlg=new OpenFileDialog{Title="选择视频、音频或工程",Multiselect=true,Filter="视频与工程|"+MediaTypes.Filters(string.Join(" ",MediaTypes.All))+"|视频与音频工程|"+MediaTypes.Filters(MediaTypes.Projects)+"|大疆、Insta360 与 GoPro|"+MediaTypes.Filters(MediaTypes.Camera+" mov mp4")+"|所有文件|*.*"}){
   if(dlg.ShowDialog(this)==DialogResult.OK)LoadFiles(dlg.FileNames);else if(initial)Close();
  }
 }
 async void LoadFiles(string[] files){
  int run=++gen;loading=true;item=null;decoder.Stop();ReleaseImage();
  data=new Playlist();list.Items.Clear();active=-1;tip.Text="";title.Text="读取文件";Info("正在查找可预览的画面…");
  try{
   var batch=await Task.Run(()=>Playlist.Open(files));
   if(IsDisposed||run!=gen)return;
   projectCover=files.Length==1&&MediaTypes.Project(files[0])?files[0]:null;
   data=batch;title.Text=batch.title;tip.Text=batch.notice;heading.Text="播放列表    "+data.items.Count;
   list.BeginUpdate();foreach(var x in data.items)list.Items.Add(x.file);list.EndUpdate();
   loading=false;hideList=false;LayoutAll();
   if(data.items.Count==0){Info(batch.notice);return;}
   SelectItem(0);
  }catch(Exception){if(!IsDisposed&&run==gen){loading=false;Info("无法读取文件，请检查文件完整性。");}}
 }
 void ReleaseImage(){
  view.Image=null;if(bitmap!=null){bitmap.Dispose();bitmap=null;}
  sourceW=sourceH=0;frame=null;serial=0;
 }
 void SelectItem(int i){
  if(i<0||i>=data.items.Count||loading)return;
  active=i;item=data.items[i];savedCover=false;
  changing=true;list.SelectedIndex=i;changing=false;list.Invalidate();
  decoder.Stop();ReleaseImage();paused=failed=finished=false;SetMode(0);stillClock.Reset();
  lens.Visible=false;duration=item.span;pos=0;elapsed.Text=Time(0)+" / "+Time(duration);seek.Invalidate();
  prev.Enabled=i>0;next.Enabled=i<data.items.Count-1;
  title.Text=(data.title!=""?data.title+"    /    ":"")+item.kind+"    ·    "+Path.GetFileName(item.file);
  tips.SetToolTip(title,item.file);info.Text=MediaTypes.Ext(item.file).ToUpperInvariant();
  play.Enabled=!item.Image||item.span>0;play.Text="暂停";mode.Enabled=!item.Audio;Info(item.Audio?"♫    "+Path.GetFileName(item.file):"正在解码…");since=DateTime.UtcNow;
  try{
   if(item.Image){
    using(var src=Image.FromFile(item.file)){
     if(src.Width*(long)src.Height>150000000)throw new InvalidDataException();
     double k=Math.Min(1,2048.0/Math.Max(src.Width,src.Height));sourceW=Math.Max(1,(int)(src.Width*k));sourceH=Math.Max(1,(int)(src.Height*k));
     using(var thumb=new Bitmap(src,sourceW,sourceH)){
      var data1=thumb.LockBits(new Rectangle(0,0,sourceW,sourceH),ImageLockMode.ReadOnly,PixelFormat.Format32bppArgb);
      frame=new int[sourceW*sourceH];Marshal.Copy(data1.Scan0,frame,0,frame.Length);thumb.UnlockBits(data1);
     }
    }
    stillClock.Start();serial=-1;if(item.span==0)play.Text="静帧";
   }else{
    decoder.Play(item.file,mutedSound?0:85);
    if(item.start>0)decoder.Clock=item.start;
   }
  }catch{Fail();}
 }
 void Info(string text){message.Text=text;message.Visible=text!="";}
 void Fail(){
  failed=true;decoder.Stop();play.Text="重试";
  Info("此文件没有解出可播放的画面。\n\n如为相机原片，可选择配套代理文件，或请客户提供厂商软件导出的 MP4。");
 }
 static string Time(long ms){long n=Math.Max(0,ms)/1000;return (n>=3600?(n/3600)+":":"")+(n/60%60).ToString("00")+":"+(n%60).ToString("00");}
 void SeekPoint(int x){pos=(long)(duration*Math.Min(1,Math.Max(0,x/(double)seek.Width)));seek.Invalidate();}
 void Jump(long to){
  if(item==null||item.Image||duration<=0||failed)return;
  if(finished)Replay();
  decoder.Clock=item.start+Math.Min(duration-1,Math.Max(0,to));
 }
 void Replay(){
  int pick=sphere.mode;
  SelectItem(active);
  if(pick>0)SetMode(pick);
 }
 void Pause(){
  if(item==null||!play.Enabled)return;
  if(finished||failed){Replay();return;}
  paused=!paused;play.Text=paused?"播放":"暂停";
  if(item.Image){if(paused)stillClock.Stop();else stillClock.Start();}
  else decoder.Pause(paused);
 }
 bool savedCover;
 string projectCover;
 void SaveCover(){
  if(savedCover||item==null||projectCover==null&&!MediaTypes.Accept(item.file))return;
  savedCover=true;
  try{
   string source=projectCover??item.file;
   double scale=Math.Min(1,192d/Math.Max(bitmap.Width,bitmap.Height));
   var copy=new Bitmap(bitmap,Math.Max(1,(int)(bitmap.Width*scale)),Math.Max(1,(int)(bitmap.Height*scale)));
   Task.Run(()=>{using(copy)try{
    using(var output=new MemoryStream()){copy.Save(output,ImageFormat.Jpeg);ScanCache.Save(source,output.ToArray());}
   }catch{}});
  }catch{}
 }
 void Draw(){
  var pixels=sphere.Apply(frame,sourceW,sourceH);
  int w=sphere.mode==0?sourceW:Projection.W,h=sphere.mode==0?sourceH:Projection.H;
  if(bitmap==null||bitmap.Width!=w||bitmap.Height!=h){
   if(bitmap!=null){view.Image=null;bitmap.Dispose();}
   bitmap=new Bitmap(w,h,PixelFormat.Format32bppRgb);view.Image=bitmap;
  }
  var bits=bitmap.LockBits(new Rectangle(0,0,w,h),ImageLockMode.WriteOnly,PixelFormat.Format32bppRgb);
  Marshal.Copy(pixels,0,bits.Scan0,pixels.Length);bitmap.UnlockBits(bits);
  view.Original=sphere.mode==0&&!item.Image?decoder.Original:new Size(w,h);
  view.Invalidate();message.Visible=false;
  SaveCover();
 }
 int tick;
 void Tick(){
  if(loading||item==null||failed||updating)return;
  updating=true;
  try{
   if(!item.Image&&serial!=decoder.serial){
    if(decoder.Copy(ref frame,out sourceW,out sourceH,out serial))Draw();
   }else if(frame!=null&&serial<0){Draw();serial=0;}
   if(finished)return;
   int state=decoder.State;
   if(!item.Image&&(state==7||!item.Audio&&frame==null&&(state==6||!paused&&(DateTime.UtcNow-since).TotalSeconds>20))){Fail();return;}
   if(!dragging){
    pos=item.Image?stillClock.ElapsedMilliseconds:Math.Max(0,decoder.Clock-item.start);
    if(item.span==0)duration=decoder.Length;
   }
   if(++tick%5==0){
    elapsed.Text=Time(item.Image&&duration==0?0:pos)+" / "+Time(duration);
    seek.Invalidate();
    if(!item.Image&&frame!=null){
     var tracks=decoder.Tracks();lens.Visible=tracks.Count>1;
     var res=decoder.Original;info.Text=res.Width+" × "+res.Height+(tracks.Count>1?"   镜头 "+(tracks.IndexOf(decoder.Track)+1)+"/"+tracks.Count:"");
    }
   }
   if(!dragging&&!paused&&(state==6||item.span>0&&pos>=item.span)){
    if(item.series>0&&active+1<data.items.Count&&data.items[active+1].series==item.series){SelectItem(active+1);return;}
    finished=true;play.Text="重播";decoder.Pause(true);
   }
  }catch{Fail();}finally{updating=false;}
 }
 void Fullscreen(){
  fullScreen=!fullScreen;
  if(fullScreen){
   oldState=WindowState;saved=WindowState==FormWindowState.Normal?Bounds:RestoreBounds;
   WindowState=FormWindowState.Normal;FormBorderStyle=FormBorderStyle.None;Bounds=Screen.FromControl(this).Bounds;full.Text="退出";
  }else{FormBorderStyle=FormBorderStyle.Sizable;Bounds=saved;WindowState=oldState;full.Text="全屏";}
  LayoutAll();
 }
 protected override bool ProcessCmdKey(ref Message msg,Keys key){
  if(projectionMenu.Visible)return base.ProcessCmdKey(ref msg,key);
  switch(key){
   case Keys.R:SetMode(sphere.mode);return true;
   case Keys.Space:Pause();return true;
   case Keys.F:case Keys.F11:Fullscreen();return true;
   case Keys.Escape:if(fullScreen)Fullscreen();else Close();return true;
   case Keys.Left:Jump(pos-5000);return true;
   case Keys.Right:Jump(pos+5000);return true;
   case Keys.Control|Keys.O:Pick(false);return true;
  }
  return base.ProcessCmdKey(ref msg,key);
 }
 [STAThread] static void Main(string[] files){
  SetProcessDPIAware();Application.EnableVisualStyles();Application.SetCompatibleTextRenderingDefault(false);
  try{using(var player=new Player(files))Application.Run(player);}
  catch(Exception e){MessageBox.Show("无法启动视频预览，请检查运行时组件。\n"+e.Message,"万创·图瞳");}
 }
}
