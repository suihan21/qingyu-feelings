import numpy as np,random,math,subprocess,wave,imageio_ffmpeg
from PIL import Image,ImageDraw,ImageFont
from functools import lru_cache
random.seed(5)
W,H=720,1280
y,x=np.mgrid[:H,:W]
a=np.exp(-((x-185)**2+(y-550)**2)/290000)
b=np.exp(-((x-670)**2+(y-1040)**2)/230000)
bg=Image.fromarray(np.clip(np.array([28,37,69])+a[:,:,None]*[65,76,108]+b[:,:,None]*[147,107,84]+np.random.default_rng(9).normal(0,2,(H,W,1)),0,255).astype('uint8'))
rain=[(random.randrange(800),random.randrange(H),random.randrange(180,470)) for _ in range(92)]
@lru_cache(None)
def font(s,bold):return ImageFont.truetype('C:/Windows/Fonts/msyh'+('bd' if bold else '')+'.ttc',s)
def txt(im,xy,s,z,c='#fffaf1',bold=False,anchor='mm'):
 ImageDraw.Draw(im).text(xy,s,font=font(z,bold),fill=c,anchor=anchor)
def frame(t):
 im=bg.copy();d=ImageDraw.Draw(im,'RGBA')
 for xx,yy,v in rain:
  h=(yy+v*t)%H;k=(xx-h*.11)%800
  d.line((k,h,k-2,h+v/21),(220,235,255,42),1)
 txt(im,(360,152),'晴 雨 间    /    情 绪 碎 纸 机',26)
 top,sub=('打了三百个字','最后只发了「没事」') if t<4 else ('没发出去的话','可以写在这里') if t<8 else ('按下碎纸键','看它慢慢落下') if t<11 else ('今晚，先到这里。','也可以让它融进雨里')
 txt(im,(360,318),top,62,bold=True);txt(im,(360,410),sub,42)
 sheet=Image.new('RGBA',(568,310));g=ImageDraw.Draw(sheet);g.rounded_rectangle((0,0,567,309),24,fill='#fff7e9')
 for j in range(3):g.line((36,118+j*68,532,118+j*68),'#dcd8d0',2)
 msg=['其实，今天我也想','听见有人问我一句，','“你过得好不好？”']
 for j,s in enumerate(msg):txt(sheet,(40,81+j*68),s[:max(0,int((t-0.4-j*1.1)*9))],35,'#364361',False,'lm')
 if t<8:im.paste(sheet,(76,532),sheet)
 else:
  for n in range(16):
   u=max(0,t-8-(n%5)*.087);p=sheet.crop((n*36,0,n*36+35,310)).rotate(math.sin(n*43)*u*46,expand=True,resample=Image.Resampling.BICUBIC)
   if u<2:im.paste(p,(int(94+n*36-p.width/2+u*48*math.cos(9*n)),int(687-p.height/2+u*u*(365+120*math.cos(n)))),p)
 if t<8:
  d.rounded_rectangle((190,902,530,992),45,fill='#ffe2bb' if t>7.4 else '#f9f5ec')
  txt(im,(360,946),'放进碎纸机',32,'#3b4561',True)
 elif t>=11:
  for r in (68,102,145):
   r+=int((t-11)*12);d.ellipse((360-r,676-r*.36,360+r,676+r*.36),outline=(255,252,230,140),width=2)
  d.ellipse((342,592,378,628),fill='#ffe5ba')
  txt(im,(360,872),'晴雨间',58,bold=True);txt(im,(360,957),'打开网页  ·  选择「碎纸机」',28)
 txt(im,(360,1100),'功能示意   /   独立开发作品',21,'#eee6eb')
 return im
frame(3.8).save('cover.jpg',quality=96)
sr=44100;T=np.arange(sr*15)/sr;audio=np.zeros_like(T)
for at,f in [(0,293.66),(.76,440),(1.5,554.37),(3,493.88),(4,392),(4.75,440),(6,329.63),(7.5,293.66),(9,220),(10.5,392),(11.25,440),(12,587.33),(13,440)]:
 u=np.maximum(0,T-at);audio+=.13*(np.sin(6.283*f*u)+.25*np.sin(12.566*f*u))*(1-np.exp(-u*55))*np.exp(-1.45*u)
audio+=np.random.default_rng(3).normal(size=len(T))*(.002+.022*np.exp(-((T-8.6)/.47)**2))
with wave.open('tone.wav','wb') as w:w.setparams((1,2,sr,0,'NONE',''));w.writeframes((audio*np.minimum(1,15-T)*32000).astype('<i2').tobytes())
p=subprocess.Popen([imageio_ffmpeg.get_ffmpeg_exe(),'-loglevel','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s','720x1280','-r','24','-i','-','-i','tone.wav','-c:v','libx264','-preset','veryfast','-crf','17','-pix_fmt','yuv420p','-c:a','aac','-movflags','+faststart','qingyu.mp4'],stdin=subprocess.PIPE)
for i in range(360):p.stdin.write(frame(i/24).tobytes())
p.stdin.close();assert p.wait()==0
print(imageio_ffmpeg.count_frames_and_secs('qingyu.mp4'))
