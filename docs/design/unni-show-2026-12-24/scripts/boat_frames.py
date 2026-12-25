"""Pictures for getting into the boat, all in the 560x478 frame of the site's rowing sprite.
Writes the boat's two layers (the near side goes over Unni), finds where his resting pose best meets the rower,
and makes the Start and End pictures for the sitting-down clip. Run from the repo root."""
import json, numpy as np
from PIL import Image
D='docs/design/unni-show-2026-12-24/'; W,H=1920,1080
def key(im):
    x=np.asarray(im.convert('RGB')).astype(np.int16); m=np.maximum(x[...,0],x[...,2]); ex=x[...,1]-m
    a=1-np.clip((ex-25)/95,0,1); o=np.dstack([x[...,0],np.minimum(x[...,1],m),x[...,2],a*255]).astype(np.uint8)
    o[a==0]=0; return Image.fromarray(o)
def scaled(im,s): return im.convert('RGBa').resize((round(im.width*s),round(im.height*s)),Image.LANCZOS).convert('RGBA')
rest=key(Image.open(D+'unni-rest.png')).crop((400,60,1520,980))          # 1920-wide picture
sprite=Image.open('public/images/mascot/unni-boat-sprite.webp').convert('RGBA').crop((0,0,560,478))
boat=Image.open(D+'boat-empty-cut.png').convert('RGBA')
b=np.asarray(boat).copy(); r,g,bl,al=[b[...,k].astype(int) for k in range(4)]
yellow=(r>200)&(g>140)&(bl<90)&(al>200)
near=np.zeros((478,560),bool); edge=[]
for x in range(560):
    if x>=372: near[max(0,int(318-(x-372)*2.1)) if x<400 else 0:,x]=True; continue
    ys=np.where(yellow[230:,x])[0]+230
    if len(ys)==0: near[300:,x]=True; continue
    y=ys[-1]                                   # bottom of the near rim, then up through it and its outline
    while y>200 and yellow[y,x]: y-=1
    y-=6                                       # its dark outline
    near[y:,x]=True; edge.append((x,int(y)))
back=b.copy(); front=b.copy(); front[~near]=0
Image.fromarray(front).save(D+'boat-near.png')
# best fit of the resting pose to the rower, above the rim
S=np.asarray(sprite)[...,3]>128; S[250:]=False; best=(0,)
for s in np.arange(.30,.46,.01):
    q=np.asarray(scaled(rest,s))[...,3]>128
    for dx in range(-90,40,5):
        for dy in range(-20,60,5):
            m=np.zeros((478,560),bool); y0,x0=max(0,dy),max(0,dx); p=q[y0-dy:,x0-dx:][:478-y0,:560-x0]; m[y0:y0+p.shape[0],x0:x0+p.shape[1]]=p; m[250:]=False
            v=(m&S).sum()/(m|S).sum()
            if v>best[0]: best=(float(v),float(round(s,3)),dx,dy)
v,s,dx,dy=best; q=scaled(rest,s); qa=np.asarray(q)[...,3]>200; bot=np.where(qa.any(1))[0][-1]; top=np.where(qa.any(1))[0][0]
print('fit',best,'height/560',round((bot-top)/560,3),'feet y/560',round((dy+bot)/560,3),'feet x/560',round((dx+(1037.5-400)*s)/560,3),'rim',edge[::40])
stand=Image.new('RGBA',(560,560)); stand.paste(boat,(0,0)); t=Image.new('RGBA',(560,560)); t.paste(q,(dx,dy)); stand.alpha_composite(t); stand.alpha_composite(Image.fromarray(front))
def scene(im,f):
    k=1.9; c=Image.new('RGBA',(W,H),(38,233,38,255)); c.alpha_composite(scaled(im,k),(428,110)); c.convert('RGB').save(D+f)
scene(stand.crop((0,0,560,478)),'unni-sit-start.png'); scene(sprite,'unni-sit-end.png')
# The step out of the countdown, drawn smaller so the leap stays inside the picture.
for f,g in (('unni-countdown-pose.png','unni-out-start.png'),('unni-rest.png','unni-out-end.png')):
    c=Image.new('RGBA',(W,H),(38,233,38,255)); q=scaled(key(Image.open(D+f)),.72); c.alpha_composite(q,(round(960-1037.5*.72),round(1010-959*.72))); c.convert('RGB').save(D+g)
o=Image.new('RGB',(1680,478),(200,220,230))
for i,z in enumerate((stand,sprite,Image.fromarray(front))): o.paste(z,(i*560,0),z)
import sys; o.save(sys.argv[1])
