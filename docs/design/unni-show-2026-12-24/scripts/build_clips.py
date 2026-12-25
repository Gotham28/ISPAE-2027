"""Raw Google Flow clips -> the small clips the site plays. Run from the repo root.
Each output is an H.264 video: the picture (already multiplied by its transparency) on top, the transparency below.
The first and last frames ease into one fixed picture, so any clip can follow any other without a change on screen."""
import json, subprocess, sys, numpy as np
from concurrent.futures import ThreadPoolExecutor
from PIL import Image
D='docs/design/unni-show-2026-12-24/'; OUT='public/images/mascot/show/'
CRF=sys.argv[1] if len(sys.argv)>1 else '28'
# name: raw clip, first and last frame used, size of the raw picture, output size, feet in the raw picture, first and last still
# His feet in the resting picture, and in the smaller pictures boat_frames.py makes for the hop out.
REST=(1037.5/1.5,959/1.5); SMALL=((213+1037.5*.72)/1.5,(320+959*.72)/1.5); BOAT=480/560
CLIPS={
 'idle':('idle',0,95,1,.8,REST,'unni-rest','unni-rest'),
 'talk':('talk',2,81,1,.8,REST,'unni-rest','unni-rest'),
 'cheer':('cheer',4,66,1,.8,REST,'unni-rest','unni-rest'),
 'amazed':('amazed',4,70,1,.8,REST,'unni-rest','unni-rest'),
 'swipe-up':('up-eager',2,70,1,.8,REST,'unni-rest','unni-rest'),
 'swipe-up-laughing':('up-laugh',3,67,1,.8,REST,'unni-rest','unni-rest'),
 'swipe-side':('side',3,70,1,.8,REST,'unni-rest','unni-rest'),
 'walk':('walk-right',3,95,1,.8,REST,'unni-rest','unni-rest'),
 'out':('out-2',0,71,.72,.8,SMALL,'unni-out-start','unni-out-end'),
 'sit':('sit',0,71,1.9/1.5,BOAT,(428/1.5,110/1.5),'unni-sit-start','unni-sit-end'),
 'stand':('sit',0,71,1.9/1.5,BOAT,(428/1.5,110/1.5),'unni-sit-start','unni-sit-end'),   # the same, played backwards
}
def key(x):
    x=x.astype(np.float32); m=np.maximum(x[...,0],x[...,2]); a=1-np.clip((x[...,1]-m-25)/95,0,1)
    a[530:670,1120:]=0
    return np.dstack([x[...,0]*a,np.minimum(x[...,1],m)*a,x[...,2]*a,a*255])          # premultiplied
def load(p):
    raw=subprocess.run(['ffmpeg','-v','error','-i',p,'-f','rawvideo','-pix_fmt','rgb24','-'],capture_output=True).stdout
    return np.frombuffer(raw,np.uint8).reshape(-1,720,1280,3)
still=lambda n: key(np.asarray(Image.open(D+n+'.png').convert('RGB').resize((1280,720),Image.LANCZOS)))
def write(name,frames,fps):
    h,w=frames[0].shape[:2]
    p=subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s',f'{w}x{h*2}','-r',str(fps),'-i','-','-vf','scale=out_color_matrix=bt709:out_range=tv',
      '-c:v','libx264','-preset','slow','-tune','animation','-crf',CRF,'-pix_fmt','yuv420p','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709','-movflags','+faststart',OUT+name+'.m4v'],stdin=subprocess.PIPE)
    for f in frames:
        f=np.clip(f+.5,0,255).astype(np.uint8); p.stdin.write(np.vstack([f[...,:3],np.repeat(f[...,3:],3,2)]).tobytes())
    p.stdin.close(); assert p.wait()==0
def shrink(f,box,size):
    pad=80; f=np.pad(f,((pad,pad),(pad,pad),(0,0))); box=[v+pad for v in box]      # fractions of a pixel are kept
    return np.dstack([np.asarray(Image.fromarray(f[...,k]).resize(size,Image.LANCZOS,box=box)) for k in range(4)])
def build(name):
    raw,a,b,unit,scale,feet,s0,s1=CLIPS[name]
    f=[key(x) for x in load(D+f'clips/{raw}-raw.mp4')[a:b+1]]; first,last=still(s0),still(s1); n=len(f)
    for i in range(4): t=1-i/4; f[i]=f[i]*(1-t)+first*t
    for i in range(6): t=1-i/6; f[n-1-i]=f[n-1-i]*(1-t)+last*t
    if name=='stand': f=f[::-1]
    any_=np.max([x[...,3] for x in f],0)>20; ys,xs=np.where(any_.any(1))[0],np.where(any_.any(0))[0]
    # His feet (or the boat's corner) land on a whole pixel in every clip, so all of them line up exactly.
    k=scale/unit; x=int(np.ceil((feet[0]-xs[0]+5)*k)); y=int(np.ceil((feet[1]-ys[0]+5)*k)); size=[x+int((xs[-1]+6-feet[0])*k),y+int((ys[-1]+6-feet[1])*k)]
    size=tuple(v+v%2 for v in size); left,top=feet[0]-x/k,feet[1]-y/k; box=(left,top,left+size[0]/k,top+size[1]/k); write(name,[shrink(x,box,size) for x in f],24)
    return name,dict(w=size[0],h=size[1],x=x,y=y,unit=round(scale,5),frames=n,fps=24)
def row():
    """One stroke of the site's own rowing sprite, back to its first picture. The sprite itself is 3920 px wide and stalls the page."""
    sheet=Image.open('public/images/mascot/unni-boat-sprite.webp').convert('RGBA'); f=[]
    for i in [*range(27),0]:
        x=np.asarray(sheet.crop((i%7*560,i//7*478,i%7*560+560,i//7*478+478))).astype(np.float32)
        f.append(shrink(np.dstack([x[...,:3]*x[...,3:]/255,x[...,3]]),(0,0,560,410/BOAT),(480,410)))
    write('row',f,24); return 'row',dict(w=480,h=410,x=0,y=0,unit=round(BOAT,5),frames=len(f),fps=24)
only=sys.argv[2:]
with ThreadPoolExecutor(4) as e: res=dict([*e.map(build,[c for c in CLIPS if not only or c in only]),row()])
for n,s in (('boat-near',.857),('boat-empty-cut',.857)):
    im=Image.open(D+n+'.png'); im.save(OUT+n.replace('-cut','')+'.webp',quality=88,method=6)
for k,v in res.items(): print(f"  '{k}': {json.dumps(v)},".replace('"',''))
