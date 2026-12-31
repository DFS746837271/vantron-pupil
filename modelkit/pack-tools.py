"""Build deterministic per-reader archives for offline use."""
import hashlib, lzma, tarfile, zipfile, shutil
from pathlib import Path
root=Path(__file__).resolve().parent
for label,name,sha in [
 ('rvt','rvt-gltf.exe','6F1180BCF1ABB9B2961851B32830F516B0A43F34D390BC3095B0E92B0F806568'),
 ('cad','cadmpeg.exe','6363DCDE92D91BA174DABD47ACB9DE19C7D8BA387B6B9E5BBADE890A0E34A0A0')]:
 src=root/'helpers'/name
 if not src.exists() and label=='cad':
  with zipfile.ZipFile(root/'cad.zip') as z, z.open(name) as r, src.open('xb') as f: shutil.copyfileobj(r,f)
 with src.open('rb') as f:
  if hashlib.file_digest(f,'sha256').hexdigest().upper()!=sha: raise ValueError(name)
 out=root/(label+'.tar.xz')
 temp=out.with_suffix('.tmp')
 with lzma.open(temp,'wb',filters=[{'id':lzma.FILTER_X86},{'id':lzma.FILTER_LZMA2,'preset':6,'dict_size':32*1024*1024}]) as stream:
  with tarfile.open(mode='w|',fileobj=stream,format=tarfile.USTAR_FORMAT) as tar, src.open('rb') as f:
   info=tarfile.TarInfo(name)
   info.size=src.stat().st_size
   tar.addfile(info,f)
 temp.replace(out)
 print(label,out.stat().st_size,flush=True)
