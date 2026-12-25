"""Contact sheet of a filmed run. sheet.py <folder> <out.jpg> <columns> <rows> [width] [from-to, shares of the film]"""
import sys, os
from PIL import Image
d,out,c,r=sys.argv[1],sys.argv[2],int(sys.argv[3]),int(sys.argv[4]); w=int(sys.argv[5]) if len(sys.argv)>5 else 480
a,b=map(float,(sys.argv[6] if len(sys.argv)>6 else '0-1').split('-'))
f=sorted(x for x in os.listdir(d) if x.endswith('.jpg')); n=len(f); f=f[int(a*(n-1)):int(b*(n-1))+1]; n=len(f); im=None
for k in range(c*r):
    p=Image.open(os.path.join(d,f[round(k*(n-1)/(c*r-1))])); h=round(w*p.height/p.width); p=p.resize((w,h))
    if im is None: im=Image.new('RGB',(c*w,r*h))
    im.paste(p,(k%c*w,k//c*h))
im.save(out,quality=85); print(n,'frames')
