"""Contact sheet of a raw clip, and how far each frame's shape is from the resting pose. look.py clip.mp4 out.png"""
import sys,subprocess,numpy as np
from PIL import Image
D='docs/design/unni-show-2026-12-24/'
def load(p):
    raw=subprocess.run(['ffmpeg','-v','error','-i',p,'-f','rawvideo','-pix_fmt','rgb24','-'],capture_output=True).stdout
    return np.frombuffer(raw,np.uint8).reshape(-1,720,1280,3)
def mask(x):
    x=x.astype(np.int16); m=(x[...,1]-np.maximum(x[...,0],x[...,2]))<70; m[540:660,1120:]=False; return m
def box(m):
    y=np.where(m.any(1))[0]; f=np.where(m[y[-1]-18:y[-1]+1].any(0))[0]; return y[0],y[-1],(f[0]+f[-1])/2
if __name__=='__main__':
    f=load(sys.argv[1]); r=mask(np.asarray(Image.open(sys.argv[3] if len(sys.argv)>3 else D+'unni-rest.png').convert('RGB').resize((1280,720),Image.LANCZOS)))
    iou=[(lambda m:(m&r).sum()/(m|r).sum())(mask(x)) for x in f]
    print(len(f),'frames; rest',box(r),'first',box(mask(f[0])),'last',box(mask(f[-1])))
    print('IoU first 6',np.round(iou[:6],3),'last 10',np.round(iou[-10:],3)); print('every 6th',np.round(iou[::6],2))
    n=24; c=Image.new('RGB',(8*240,3*200))
    for k in range(n):
        i=round(k*(len(f)-1)/(n-1)); c.paste(Image.fromarray(f[i][:,210:1074]).resize((240,200)),(k%8*240,k//8*200))
    c.save(sys.argv[2])
