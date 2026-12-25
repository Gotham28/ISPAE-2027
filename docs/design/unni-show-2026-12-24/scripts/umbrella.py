"""Draws his umbrella face on, for the end of the tour: public/images/mascot/show/umbrella.svg"""
from math import cos,sin,pi
N=24; INK='#3a160e'
def at(r,k): a=2*pi*k/N; return f'{r*cos(a):.1f} {r*sin(a):.1f}'
def ring(r,bow=1.004):                                        # a round, or a rim that swells between the ribs
    return f'M{at(r,0)}'+''.join(f'Q{at(r*bow,k+.5)} {at(r,k+1)}' for k in range(N))+'Z'
def zigzag(a,b,m): return 'M'+'L'.join(f'{(a if k%2 else b)*cos(pi*k/m):.1f} {(a if k%2 else b)*sin(pi*k/m):.1f}' for k in range(2*m))+'Z'
def petal(r0,r1,k,w): return f'M{at(r0,k)}Q{at((r0+r1)/2,k-w)} {at(r1,k)}Q{at((r0+r1)/2,k+w)} {at(r0,k)}Z'
o=['<svg xmlns="http://www.w3.org/2000/svg" viewBox="-108 -108 216 216">',f'<g stroke="{INK}" stroke-width=".9" stroke-linejoin="round" fill="none">']
for k in range(N): x,y=at(101,k).split(); o.append(f'<path fill="#e8541f" stroke-width=".7" d="M0-5Q3 1 0 5Q-3 1 0-5Z" transform="translate({x} {y}) rotate({360*k/N-90:.1f})"/>')
o.append(f'<path fill="#f2a92b" stroke-width="1.3" d="{ring(96,1.03)}"/><path fill="#d53a28" d="{ring(80)}"/>')
for k in range(0,N,2): o.append(f'<path fill="#c22e20" stroke="none" d="M0 0L{at(79.6,k)}L{at(79.6,k+1)}Z"/>')
o.append(f'<path fill="#c0392b" stroke-width=".4" d="{zigzag(84,92,48)}{ring(82.6)}" fill-rule="evenodd"/>')
for k in range(N): o.append(f'<path stroke="#f2a92b" stroke-width="1.1" d="M0 0L{at(80,k)}"/><path fill="#fbd06a" stroke-width=".5" d="{petal(72,54,k+.5,.32)}"/><circle fill="#fff1c9" stroke-width=".4" r="1.4" transform="translate({at(76,k+.5)})"/>')
o.append(f'<path fill="#f2a92b" d="{ring(48)}"/><path fill="#c0392b" stroke-width=".4" d="{zigzag(41,46,36)}"/><path fill="#fbd06a" stroke-width=".5" d="{ring(39)}"/><path fill="#d53a28" d="{ring(36)}"/>')
for k in range(0,N,2): o.append(f'<path fill="#f2a92b" stroke-width=".5" d="{petal(33,15,k,.75)}"/><path fill="#fff1c9" stroke-width=".3" d="{petal(29,20,k,.35)}"/>')
o.append('<circle r="14" fill="#f2a92b"/><circle r="10.5" fill="#c0392b" stroke-width=".5"/><circle r="6" fill="#fbd06a" stroke-width=".6"/><circle r="2.4" fill="#fff1c9" stroke="none"/></g></svg>')
open('public/images/mascot/show/umbrella.svg','w',newline='\n').write(''.join(o))
