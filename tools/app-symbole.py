"""Erzeugt assets/icons/symbole/ aus dem goldenen Original (icon-512-maskable.png).

Aufruf: python3 tools/app-symbole.py   (braucht numpy und Pillow)
Die Schleife wird freigestellt und nach ihrer Helligkeit neu eingefärbt. Die Farben in C sind
ACCENT_COLORS aus js/02-state-theme.js; kommt dort eine dazu, hier ergänzen und neu erzeugen.
"""
import os,colorsys
import numpy as np
from PIL import Image,ImageFilter,ImageDraw
R=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','assets','icons','')
O=R+'symbole'; os.makedirs(O,exist_ok=True)
src=np.asarray(Image.open(R+'icon-512-maskable.png').convert('RGB')).astype(np.float32)
rb=src[...,0]-src[...,2]
a=np.clip((rb-5)/70,0,1)
yy,xx=np.mgrid[:512,:512]; a[(yy<115)|(yy>395)|(xx<60)|(xx>450)]=0
lum=(src@np.array([.299,.587,.114],np.float32))/255
# Randpixel: Helligkeit aus dem Inneren übernehmen, damit kein dunkler Saum entsteht
core=(a>.98).astype(np.float32)
def bl(x,r):
    n=int(r*3)+1; k=np.exp(-.5*(np.arange(-n,n+1)/r)**2); k/=k.sum()
    p=np.pad(x,n,mode='edge')
    p=np.apply_along_axis(np.convolve,0,p,k,'valid'); return np.apply_along_axis(np.convolve,1,p,k,'valid').astype(np.float32)
fill=bl(lum*core,2)/np.maximum(bl(core,2),1e-3)
lum=np.where(a>.98,lum,np.where(bl(core,2)>.01,fill,lum))
lo,hi=np.percentile(lum[a>.98],[1,99.5]); t=np.clip((lum-lo)/(hi-lo),0,1)
rgb=lambda h:np.array([int(h[i:i+2],16) for i in(1,3,5)],np.float32)
def shade(h,dl,sm=1):
    r,g,b=rgb(h)/255; H,L,S=colorsys.rgb_to_hls(r,g,b)
    return np.array(colorsys.hls_to_rgb(H,min(max(dl(L),0),1),min(S*sm,1)),np.float32)*255
def ramp(stops):
    p=[s[0] for s in stops]; c=np.stack([s[1] for s in stops])
    return np.stack([np.interp(t,p,c[:,k]) for k in range(3)],-1)
def shadow(dx,dy,r): 
    return np.roll(bl(a.astype(np.float32),r),(dy,dx),(0,1))
def lin(c0,c1):
    g=((xx*.5+yy)/(511*1.5))[...,None]; return rgb(c0)*(1-g)+rgb(c1)*g
def over(bg,col,al): return bg*(1-al[...,None])+np.asarray(col,np.float32)*al[...,None]
def comp(bg,st): return over(bg,ramp(st),a)
def save(img,id):
    m=Image.fromarray(np.clip(img+.5,0,255).astype(np.uint8))
    m.save(f'{O}/{id}-maskable-512.png')
    k=Image.new('L',(2048,2048),0); ImageDraw.Draw(k).rounded_rectangle((0,0,2047,2047),460,fill=255)
    n=m.convert('RGBA'); n.putalpha(k.resize((512,512),Image.LANCZOS))
    n.resize((192,192),Image.LANCZOS).save(f'{O}/{id}-192.png'); n.save(f'{O}/{id}-512.png')
    m.resize((180,180),Image.LANCZOS).save(f'{O}/{id}-touch-180.png')
hot=lambda d:[(0,rgb('#8E2A06' if d else '#A83408')),(.3,rgb('#D24710')),(.62,rgb('#F2632B')),(.88,rgb('#FF9259')),(1,rgb('#FFD2B8'))]
b=lin('#E9EDE9','#D3D9D4'); b=over(b,(255,255,255),shadow(-9,-10,11)*.85); b=over(b,rgb('#66776D'),shadow(14,18,16)*.55); save(comp(b,hot(0)),'weich-hell')
b=lin('#303339','#1D1F23'); b=over(b,rgb('#5A606C'),shadow(-8,-9,12)*.32); b=over(b,(0,0,0),shadow(14,18,16)*.6); save(comp(b,hot(1)),'weich-dunkel')
C=dict(mustard='#c9982e',orange='#e08a3e',rust='#b0603f',red='#d9534f',maroon='#8c3b4a',pink='#d9678c',purple='#9b7fd4',navy='#3d5a8a',blue='#5b9bd5',cyan='#4bb8c4',teal='#4fb3a9',mint='#5fbf8f',green='#6bb35c',khaki='#57662D',beige='#FFE4C4')
for id,h in C.items():
    r,g,bb=rgb(h)/255; H,L,S=colorsys.rgb_to_hls(r,g,bb)
    mid=max(min(L,.80),.44); s=.42 if L>.8 else min(S,.8)
    f=lambda l,k=1: np.array(colorsys.hls_to_rgb(H,l,min(s*k,1)),np.float32)*255
    st=[(0,f(mid*.36)),(.3,f(mid*.68)),(.62,f(mid)),(.88,f(mid+(1-mid)*.38)),(1,f(mid+(1-mid)*.74))]
    f2=lambda l: np.array(colorsys.hls_to_rgb(H,l,min(S,.6)*.42),np.float32)
    hx=lambda v:'#%02x%02x%02x'%tuple(int(q*255) for q in v)
    b=lin(hx(f2(.17)),hx(f2(.105))); b=over(b,(0,0,0),shadow(12,16,15)*.55)
    save(comp(b,st),id)
