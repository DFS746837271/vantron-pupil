using System;
using System.IO;
using System.Windows.Media;
using System.Windows.Media.Imaging;

internal static class ScanThumb {
 static readonly object decode=new object();
 internal static string Fetch(string path){
  try{
   if(!MediaTypes.Local(path))return "";
   var data=ScanCache.Load(path);
   if(data!=null)return "data:image/jpeg;base64,"+Convert.ToBase64String(data);
   // Never open a model, design file, document or movie just for the list.
   string ext=MediaTypes.Ext(path);
   if(!MediaTypes.Has("png jpg jpeg bmp gif",ext))return "";
   lock(decode){
    using(var stream=new FileStream(path,FileMode.Open,FileAccess.Read,FileShare.ReadWrite|FileShare.Delete)){
     if(stream.Length==0||stream.Length>24*1024*1024)return "";
     var opts=BitmapCreateOptions.IgnoreColorProfile;
     var cache=BitmapCacheOption.None;
     BitmapDecoder decoder;
     switch(ext){
      case "png":decoder=new PngBitmapDecoder(stream,opts,cache);break;
      case "gif":decoder=new GifBitmapDecoder(stream,opts,cache);break;
      case "bmp":decoder=new BmpBitmapDecoder(stream,opts,cache);break;
      default:decoder=new JpegBitmapDecoder(stream,opts,cache);break;
     }
     BitmapSource src=decoder.Frames[0];
     int w=src.PixelWidth,h=src.PixelHeight;
     if(w<=0||h<=0||w>20000||h>20000||(long)w*h>32000000)return "";
     double ratio=Math.Min(1,192d/Math.Max(w,h));
     if(ratio<1)src=new TransformedBitmap(src,new ScaleTransform(ratio,ratio));
     var png=new PngBitmapEncoder();
     png.Frames.Add(BitmapFrame.Create(new WriteableBitmap(src)));
     using(var output=new MemoryStream()){
      png.Save(output);
      return "data:image/png;base64,"+Convert.ToBase64String(output.ToArray());
     }
    }
   }
  }catch{return "";}
 }
}
