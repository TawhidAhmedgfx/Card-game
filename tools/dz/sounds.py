"""All sounds of Dead Zone in one file: [u32 header length][{name:[offset,size]}][mp3, mp3, ...]
Raw material: public-domain (CC0) recordings of FSD50K / Freesound, Tawhid's own collection (never the ES_ files), a free Bangla voice (Piper), and what is made here.
usage: sounds.py <folder with raw/*.wav and tts/> <out.sfx>"""
import sys,os,glob,json,struct,subprocess,numpy as np,soundfile as sf
from scipy.signal import butter,sosfilt,resample_poly,resample
from math import gcd
R=sys.argv[1]; OUT=sys.argv[2]; SR=44100; rng=np.random.default_rng(11)
MINE={os.path.basename(f).rsplit('.',1)[0]:f for f in glob.glob('/mnt/user-data/uploads/1k SFX/**/*',recursive=True) if os.path.isfile(f) and not os.path.basename(f).startswith('ES_')}
C={}; USED=set()
def raw(k):
    if k in C: return C[k]
    if k in MINE: x=np.frombuffer(subprocess.run(['ffmpeg','-v','quiet','-i',MINE[k],'-ac','1','-ar',str(SR),'-f','f32le','-'],capture_output=True).stdout,np.float32).copy()
    else:
        x,sr=sf.read(f'{R}/raw/{k}.wav'); x=x.mean(1) if x.ndim>1 else x; USED.add(k)
        if sr!=SR: g=gcd(sr,SR); x=resample_poly(x,SR//g,sr//g)
    C[k]=x; return x
def S(k,a=0,b=None,rate=1,g=1):
    x=raw(k)[int(a*SR):int(b*SR) if b else None].astype(np.float64); x=x/(np.abs(x).max()+1e-9)
    return (resample(x,int(len(x)/rate)) if rate!=1 else x.copy())*g
def fade(x,i=.002,o=.05):
    x=x.copy(); a,b=int(i*SR),min(len(x),int(o*SR))
    if a: x[:a]*=np.linspace(0,1,a)
    if b: x[-b:]*=np.linspace(1,0,b)**1.5
    return x
dec=lambda x,t: x*np.exp(-np.arange(len(x))/SR/t)
def filt(x,lo=None,hi=None,o=2):
    if lo: x=sosfilt(butter(o,lo,'hp',fs=SR,output='sos'),x)
    if hi: x=sosfilt(butter(o,hi,'lp',fs=SR,output='sos'),x)
    return x
def mix(*parts,dur=None):
    n=int(max(t*SR+len(x) for t,x in parts))+1 if not dur else int(dur*SR); y=np.zeros(n)
    for t,x in parts: i=int(t*SR); k=min(len(x),n-i); y[i:i+k]+=x[:k] if k>0 else 0
    return y
noise=lambda d: rng.standard_normal(int(d*SR))
def crack(d,t,lo,hi): x=dec(filt(noise(d),lo,hi),t); return x/np.abs(x).max()
def thump(f0,f1,d,t): n=int(d*SR); f=f1+(f0-f1)*np.exp(-np.arange(n)/SR/.03); return dec(np.sin(2*np.pi*np.cumsum(f)/SR),t)
sat=lambda x,k: np.tanh(x*k)/np.tanh(k)
def room(x,secs=.9,wet=.3,hi=3500):
    n=int(secs*SR); h=filt(rng.standard_normal(n),180,hi)*np.exp(-np.arange(n)/SR*6/secs); h/=np.sqrt((h*h).sum()); L=len(x)+n; y=np.fft.irfft(np.fft.rfft(x,L)*np.fft.rfft(h,L),L); return np.concatenate([x,np.zeros(n)])+y*wet
def loop(x,cf):
    n=int(cf*SR); a=x[:-n].copy(); w=np.linspace(0,1,n); a[:n]=x[:n]*np.sqrt(w)+x[-n:]*np.sqrt(1-w); return a
tone=lambda f,d,t=9: dec(np.sin(2*np.pi*f*np.arange(int(d*SR))/SR),t)
P={}; RATE={}
def put(n,x,peak=.8,rms=None,kb=72):
    x=np.asarray(x,float); x=x/(np.abs(x).max()+1e-9)*peak
    if rms:
        w=int(.05*SR); r=np.sqrt(np.convolve(x*x,np.ones(w)/w,'same')).max(); x=x*rms/r
        if np.abs(x).max()>.97: x=sat(x,1.2)/max(1,np.abs(sat(x,1.2)).max()/.97)
    P[n]=x; RATE[n]=kb
# ---- weapons: a real shot, a hard edge in front, weight below ----
def gun(rec,edge=(.02,900,9000),low=(170,55,.22,.055),k=1.8,cut=.6,lv=(1,.7,.7),tail=.12): return fade(sat(mix((0,fade(rec[:int(cut*SR)],0,tail)*lv[0]),(0,crack(.2,edge[0],edge[1],edge[2])*lv[1]),(0,thump(*low)*lv[2])),k),0,tail)
G={'ak':gun(S('404561',.045,.75),(.026,600,8500),(150,50,.26,.065),2.0,.62),'m4':gun(S('432366',.2,.8,1.06),(.018,1200,11000),(185,62,.2,.045),1.8,.5),'smg':gun(S('257875',.1,.6,1.08),(.013,1300,11000),(210,85,.12,.03),1.7,.34,(1,.6,.5),.08),
 'shotgun':gun(S('159706',.215,1.7),(.06,250,7000),(125,38,.45,.11),2.1,1.35,(1,.8,1),.5),'dmr':gun(S('386842',0,1.4),(.03,700,10000),(150,48,.3,.08),1.9,1.1,(1,.7,.8),.4),'sniper':gun(S('431831',1.255,3.4),(.045,450,12000),(140,38,.5,.13),2.1,2.0,(1,.95,1.1),.9),
 'lmg':gun(S('404562',.045,.8,.93),(.03,450,8000),(140,46,.28,.07),2.1,.6),'pistol':gun(S('427592',.115,.9),(.016,900,10000),(200,75,.15,.035),1.6,.5,(1,.6,.55)),'p45':gun(S('49512',.085,1.1),(.03,500,9000),(165,55,.25,.06),1.9,.85,(1,.7,.8),.3)}
for n,x in G.items():
    put(f'gun_{n}',x,.92,{'shotgun':.34,'sniper':.34,'dmr':.3,'pistol':.23,'smg':.21}.get(n,.27),88)
    big=n in('sniper','shotgun','dmr'); f=filt(x,90,1500 if big else 1900,2); f=np.concatenate([f[:int(.45*SR)],np.zeros(1)]); f=room(fade(f,.004,.2),1.5 if big else 1.0,.75,1300); put(f'far_{n}',fade(f,.002,.5),.7,.16 if big else .12,56)
put('silenced',fade(mix((0,S('431837',.06,.45)),(0,S('381569',0,.3)*.6),(0,thump(170,90,.1,.025)*.4)),0,.1),.6,.11)
mc=lambda i,a=.05,b=.35: S(f'Mechanical, Click ({i})',a,b)
put('magout',fade(mix((0,S('149177',.7,1.02)),(.02,filt(mc(2),1200)*.3)),.002,.06),.6,.11); put('magin',fade(mix((0,S('149177',1.05,1.46)),(.0,filt(mc(3),900)*.35)),.002,.06),.65,.13); put('bolt',fade(S('253734',.95,1.72),.004,.1),.65,.12); put('click',fade(mc(1,.04,.2),.001,.04),.4,.07); put('empty',fade(filt(mc(5,.04,.2),900),.001,.04),.5,.09)
put('shell',fade(mix(*[(t,(tone(f,.12,.03)+tone(f*1.71,.12,.02)*.6+tone(f*2.6,.12,.012)*.4)*v) for t,f,v in ((0,3300,1),(.09,3650,.6),(.15,3500,.4),(.19,3800,.25))]),.0005,.04),.4,.05)
# ---- hits ----
put('hit_stone',fade(mix((0,S('389692',1.49,1.75)),(0,crack(.2,.03,900,8000)*.8),(.03,filt(S('394859',1.04,1.35),900)*.35)),0,.08),.7,.14); put('hit_wood',fade(mix((0,S('406276',0,.35)),(0,crack(.1,.012,700,6000)*.6)),0,.08),.7,.15); put('hit_metal',fade(mix((0,S('386114',0,.7)*.7),(0,S('14060',0,.35)),(0,crack(.05,.006,2000,12000)*.5)),0,.2),.65,.12); put('hit_soil',fade(mix((0,S('207824',.11,.4)),(0,crack(.2,.04,200,2600)*.6),(.02,S('394859',.03,.3)*.4)),0,.08),.7,.14)
put('hit_glass',fade(S('389793',.13,.6),.001,.1),.6,.12); put('hit_water',fade(S('386440',.62,1.2),.002,.15),.6,.12); put('glass',fade(mix((0,S('389793',.75,2.2)),(0,S('173608',.01,1.6)*.7)),.001,.4),.8,.18)
for i,(a,b) in enumerate(((2600,900),(3400,1300),(2000,800))): n=int(.2*SR); t=np.arange(n)/SR; f=b+(a-b)*np.exp(-t/.04); x=filt(noise(.2),900,7000)*np.exp(-((t-.05)/.035)**2); put(f'whiz{i+1}',fade(x*.8+np.sin(2*np.pi*np.cumsum(f)/SR)*np.exp(-((t-.05)/.03)**2)*.35,.002,.03),.6,.11)
hits=[('395361',.11,.5),('395357',.07,.4),('395356',.02,.35)]
for i,(k,a,b) in enumerate(hits): put(f'flesh{i+1}',fade(mix((0,filt(S(k,a,b),None,2600)),(0,S('402402',.02,.35)*.5),(0,thump(150,60,.1,.03)*.6)),.001,.08),.7,.15)
put('stabhit',fade(mix((0,S('402402',.02,.5)),(0,filt(S('395361',.11,.5),None,3000)*.8),(0,filt(S('395264',0,.3),2500)*.4)),.001,.1),.7,.16)
put('hitmark',fade(mix((0,filt(mc(1,.05,.12),1800)),(0,tone(1900,.05,.01)*.5)),.0005,.02),.45,.08); put('headhit',fade(mix((0,tone(2500,.16,.035)),(0,tone(3750,.12,.02)*.6),(0,crack(.04,.006,2500,12000)*.5)),.0005,.05),.55,.1); put('killmark',fade(mix((0,thump(120,50,.25,.07)),(0,S('Hit, Impact, Granular (6)',0,.4)*.6),(.06,tone(880,.35,.08)*.35),(.13,tone(1320,.4,.1)*.3)),.001,.12),.75,.16)
for i,(k,a,b) in enumerate((('218894',.0,.55),('218894',2.34,2.9),('218895',2.62,3.15),('218895',5.77,6.3))): put(f'hurt{i+1}',fade(filt(S(k,a,b),120,6000),.005,.1),.7,.13)
for i,(k,a,b) in enumerate((('396799',.1,1.9),('399626',.5,1.7),('256603',3.6,5.0))): put(f'die{i+1}',fade(filt(S(k,a,b),110,6500),.01,.3),.7,.14)
put('youdie',fade(mix((0,filt(S('256603',.25,1.5),100,4500)*.8),(.1,thump(90,32,1.2,.4)),(.1,S('Impact, Sub, Drop',0,1.6)*.6)),.005,.5),.8,.2)
# ---- steps ----
def steps(name,k,at,d,rms,**f):
    for i,t in enumerate(at): put(f'step_{name}{i+1}',fade(filt(S(k,max(0,t-.02),t+d),**f),.004,.07),.6,rms,56)
steps('soil','394859',(.03,.54,1.05,3.23,5.11),.24,.1,lo=90,hi=6500); steps('stone','431902',(1.15,1.71,2.79,3.37),.2,.1,lo=80,hi=7000); steps('wood','389658',(.35,1.59,2.59,2.85,4.19),.2,.11,lo=60,hi=6000); steps('tin','389659',(.78,1.63,2.78,4.03,4.35),.24,.11,lo=120,hi=8000); steps('grass','395564',(1.77,3.58,2.11,4.43),.28,.09,lo=250,hi=8000); steps('water','386440',(.67,5.58,8.87),.42,.12,lo=150)
# ---- hands and things ----
bag=S('388478',1.75,2.35); cloth=filt(S('388478',3.9,4.5),600)
put('swap',fade(mix((0,cloth*.7),(.12,filt(mc(2),1000)*.6)),.01,.08),.5,.08); put('get',fade(mix((0,cloth),(.05,filt(mc(4) if 'Mechanical, Click (4)' in MINE else mc(3),900)*.35)),.005,.08),.5,.09); put('getgun',fade(mix((0,S('149177',1.05,1.4)*.8),(0,cloth*.5),(.1,S('421134',0,.3)*.25)),.003,.08),.6,.12); put('getammo',fade(mix((0,S('398407',.22,.7)),(0,cloth*.4)),.004,.1),.5,.09)
put('dooropen',fade(mix((0,filt(mc(3),500)*.7),(.12,S('389695',1.2,2.1)*.8)),.003,.2),.6,.11); put('doorclose',fade(mix((0,S('413272',.5,1.3)*.7),(.04,S('413274',.56,1.2)*.6)),.003,.2),.7,.14); put('fridge',fade(mix((0,S('427089',1.3,2.3)),(.05,S('401619',.76,1.1)*.25)),.004,.2),.6,.11)
put('eat',fade(mix((0,S('400504',.95,2.3)),(1.3,S('400504',2.5,3.4)*.8)),.01,.2),.55,.1); put('drink',fade(mix((0,filt(mc(5,.04,.3),700)*.5),(.15,filt(S('428938',2.78,3.9),None,2600)),*[(.45+i*.42,fade(filt(thump(240+i*20,120,.16,.05)+.35*filt(noise(.16),200,900)[:int(.16*SR)],80,1200),.02,.05)) for i in range(4)]),.004,.2),.5,.1); put('pills',fade(S('394784',8.2,9.75),.01,.2),.5,.09); put('bandage',fade(mix((0,cloth),(.2,S('430710',.1,.6)*.8),(.9,S('428569',1.3,2.4)),(2.0,S('430710',1.36,2.0)*.8)),.01,.2),.55,.1)
put('swing1',fade(S('395264'),.004,.1),.55,.09); put('swing2',fade(S('59992'),.004,.1),.55,.09); put('swing3',fade(S('395265'),.004,.1),.55,.09); put('throw',fade(S('395368',0,None,.8),.002,.06),.55,.09); put('pin',fade(S('259553',.14,.8),.002,.1),.5,.09); put('bounce',fade(mix((0,S('14060',0,.35)*.6),(0,thump(300,140,.08,.02))),0,.08),.55,.1); put('bottle',fade(S('401619',1.36,2.4),0,.3),.8,.18)
put('jump',fade(mix((0,cloth*.7),(.0,filt(S('218895',4.17,4.5),200,3500)*.35)),.005,.1),.4,.07); put('land',fade(mix((0,S('422751')),(0,S('422419',.2,.6)*.7)),.002,.1),.7,.14); put('landhard',fade(mix((0,S('267920',.04,.7)),(0,thump(110,45,.2,.06)),(.05,filt(S('218894',2.34,2.9),120,4500)*.6)),.002,.15),.8,.19); put('climb',fade(mix((0,S('430599',.08,1.0)),(.1,cloth*.4)),.005,.15),.55,.1)
put('chute',fade(mix((0,S('244978')),(.05,S('244976')),(.0,filt(noise(1.0),150,2200)*np.exp(-((np.arange(int(1.0*SR))/SR-.18)/.16)**2)*.5),(.35,S('244976',0,None,.8)*.4)),.004,.3),.8,.2); put('splash',fade(S('195876',11.95,13.4),.01,.4),.75,.17); put('dive',fade(filt(noise(1.6),120,1900)*np.sin(np.pi*np.linspace(0,1,int(1.6*SR)))**2,.05,.3),.5,.12)
# ---- bombs ----
boom=mix((0,S('388329',0,3.2)),(0,S('434430',0,2.6)*.8),(0,S('182431',0,2.6)*.7),(0,thump(95,26,1.6,.4)*1.3),(0,crack(.4,.03,300,9000)*.8),(.5,filt(S('394859',.03,2.2),500)*.12)); put('boom',fade(sat(boom,2.2),0,1.2),.97,.42,96); put('boomfar',fade(room(filt(sat(boom,1.6)[:int(1.6*SR)],None,520),2.2,.7,500),.01,1.4),.8,.2,56)
put('smoke',fade(mix((0,S('386379')*.4),(.05,filt(S('371839',.7,3.6),500)),(.05,filt(noise(3.2),1500,7000)*np.exp(-np.arange(int(3.2*SR))/SR/1.4)*.12)),.004,.8),.5,.1); fire=filt(S('394754',2,11),90); put('firestart',fade(mix((0,S('386379',0,None,.7)),(.0,filt(noise(1.2),90,1100)*np.exp(-np.arange(int(1.2*SR))/SR/.35)*.7),(.1,fire[:int(1.6*SR)]*.5)),.002,.5),.8,.2); put('fire',fade(mix((0,fire[:int(5*SR)]),(0,filt(noise(5),60,500)*.18)),.1,.8),.6,.11)
t=np.arange(int(3.2*SR))/SR; put('flashbang',fade(mix((0,sat(S('186951',0,1.2),2)*1.1),(0,crack(.25,.02,800,12000)),(.02,(np.sin(2*np.pi*3400*t)+.5*np.sin(2*np.pi*5130*t))*np.exp(-t/1.1)*.22)),0,.8),.95,.33)
# ---- guards, zombies, warnings ----
put('alarm',fade(S('423929',0,1.8),.004,.15),.7,.15); put('siren',fade(filt(S('262278',.9,6.4),150,4200)*np.minimum(1,np.linspace(0,3,int(5.5*SR)))[:len(filt(S('262278',.9,6.4),150,4200))],.3,1.4),.7,.15)
for i,(k,a,b,r) in enumerate((('193759',.1,1.6,.92),('157890',.18,1.3,.95),('157890',2.4,3.3,.88),('196723',.25,2.6,1))): put(f'zgrowl{i+1}',fade(room(filt(S(k,a,b,r),70,5000),.4,.12),.02,.3),.7,.14)
for i,(k,a,b,r) in enumerate((('426229',1.5,3.4,.95),('196718',.35,1.9,1),('377337',1.6,3.3,.95),('426229',7.9,9.6,1))): put(f'zidle{i+1}',fade(filt(S(k,a,b,r),60,4200),.05,.3),.6,.1)
for i,(k,a,b,r) in enumerate((('157890',4.08,5.0,1.08),('320345',2.95,4.1,1.1),('196720',.25,1.3,1.05))): put(f'zattack{i+1}',fade(mix((0,filt(S(k,a,b,r),90,6000)),(.05,S('395265')*.35)),.01,.2),.8,.17)
for i,(k,a,b,r) in enumerate((('196721',.3,2.2,.95),('377337',7.1,8.6,.9))): put(f'zdie{i+1}',fade(filt(S(k,a,b,r),70,5000)*np.linspace(1,.3,len(S(k,a,b,r))),.01,.4),.75,.15)
put('horde',fade(room(mix(*[(.1+i*.23,filt(S(k,a,b,r),80,2600)*g) for i,(k,a,b,r,g) in enumerate((('193759',.1,1.6,.9,.8),('196723',.25,2.6,.95,.7),('157890',2.4,3.3,.8,.6),('377337',1.6,3.3,.9,.7),('196721',.3,2.2,1,.6),('320345',2.95,4.3,.9,.5),('196718',.35,1.9,.9,.6)))],(0,thump(60,38,2.4,1.0)*.5)),1.8,.6,1600),.1,1.2),.85,.2)
put('zap',fade(filt(sat(noise(.35)*np.sign(np.sin(2*np.pi*95*np.arange(int(.35*SR))/SR)),1.5),500,7000)*np.exp(-np.arange(int(.35*SR))/SR/.12),.002,.1),.5,.09); put('alert',fade(mix((0,tone(740,.16,.08)),(.13,tone(988,.3,.1)),(0,tone(1480,.1,.03)*.3)),.002,.1),.5,.1); put('ping',fade(mix((0,tone(1046,.12,.05)),(.09,tone(1568,.3,.09)),(.09,tone(3136,.15,.03)*.2)),.002,.1),.5,.09); put('msg',fade(S('message buble'),.002,.04),.5,.1)
put('steal',fade(mix((0,S('Collect Magical Item',0,1.6)*.7),(0,tone(523,1.2,.35)*.3),(.12,tone(784,1.2,.35)*.3),(.24,tone(1175,1.4,.4)*.3),(0,thump(80,40,.5,.15)*.6)),.003,.5),.75,.15); put('ability',fade(mix((0,S('Sparkle Whoosh (6)',.1,1.3)*.7),(.05,tone(660,.5,.18)*.3),(.15,tone(990,.6,.2)*.3)),.005,.3),.6,.12)
door=filt(S('234303',.1,3.3,.62),50,4500); put('shipdoor',fade(mix((0,S('232442',1.15,2.4,.7)*.7),(.3,door),(.2,filt(noise(4.2),50,320)*np.hanning(int(4.2*SR))*.5),(4.4,S('Hit Impact (No FX) (5)',.2,1.4)*.7)),.02,.8),.8,.19); put('rush',fade(mix((0,filt(S('237974',1.2,5.2),None,3000)*np.linspace(.3,1,int(4*SR))),(0,filt(noise(4),200,1500)*np.linspace(0,.5,int(4*SR)))),.3,1.0),.8,.2); put('jumpgo',fade(mix((0,tone(880,.12,.2)),(.0,tone(1760,.12,.2)*.4),(.18,tone(1175,.5,.2)),(.18,tone(2350,.4,.12)*.4),(.18,S('Deep, Mini, Whoosh (13)',.03,.6)*.6)),.002,.2),.7,.15)
# ---- shouts of the guards, and quick words ----
VO=f'{R}/tts/out'
def talk(n,f,rate=1.06):
    x,sr=sf.read(f); g=gcd(sr,SR); x=resample_poly(x,SR//g,sr//g); a=np.where(np.abs(x)>.02*np.abs(x).max())[0]; x=x[max(0,a[0]-400):a[-1]+1500]; x=resample(x,int(len(x)/rate)); x=filt(x,220,5200); e=np.sqrt(np.convolve(x*x,np.ones(1200)/1200,'same')); x=x/(e+.25*e.max()); put(n,fade(room(sat(x/np.abs(x).max(),2.6),.5,.16,2600),.005,.25),.85,.2,56)
for f in sorted(glob.glob(f'{VO}/*.wav')): talk(os.path.basename(f)[:-4],f,1.0 if os.path.basename(f).startswith('q') else 1.07)
# ---- loops ----
def bed(x,d): 
    k=int(np.ceil(d*SR/len(x)))+1; o=int(.6*SR); y=np.zeros(int((d+2)*SR)); p=0; w=np.sqrt(np.clip(np.minimum(np.arange(len(x)),np.arange(len(x))[::-1])/o,0,1))
    while p+len(x)<len(y): y[p:p+len(x)]+=x*w; p+=len(x)-o
    return y[:int(d*SR)] if p>d*SR else np.resize(x,int(d*SR))
t=np.arange(int(11*SR))/SR; w=filt(noise(11),70,650); put('wind',loop(w/np.abs(w).max()*(.45+.3*np.sin(2*np.pi*t/11*2+1)+.2*np.sin(2*np.pi*t/11*5))+.25*S('422859',.3,11.3)[:len(t)],1.0),.6,.09,48)
put('rain',loop(filt(S('398739',.2,12.2),180)*.7+filt(S('398737',2,14),400)[:int(12*SR)]*.3+filt(noise(12),900,9000)*.05,1.2),.6,.12,64); put('crickets',loop(filt(S('395207',.2,13.2),900)*.8+filt(noise(13),2500,6000)*.02,1.2),.45,.05,56)
b=np.zeros(int(22*SR)); 
for at,k,a,z,g in ((0,'414710',.2,7,.7),(5.5,'427085',2,12,.55),(14.5,'414710',.2,7,.5),(3.2,'398080',.1,4.3,.35),(17.0,'418337',0,1.7,.3),(9.5,'391841',2.2,5,.16),(12.8,'391841',12.6,14.5,.12)): x=fade(filt(S(k,a,z),350,9000),.3,.5)*g; i=int(at*SR); x=x[:len(b)-i]; b[i:i+len(x)]+=x
put('birds',loop(b+filt(noise(22),300,1500)*.006,1.0),.5,.06,56); t=np.arange(int(4*SR))/SR; put('zone',loop(sat(np.sin(2*np.pi*55*t)+.6*np.sin(2*np.pi*110.5*t)+.3*np.sin(2*np.pi*221*t)*(1+np.sin(2*np.pi*7*t)),1.6)+filt(noise(4),900,4200)*.12*(1+.6*np.sin(2*np.pi*3*t)),.5),.5,.12,48)
put('engine',loop(filt(sat(S('378339',1.0,6.6),2.2),45,5200),.5),.7,.2,72); put('engine2',loop(filt(sat(S('378347',5.2,9.2,.86),2.4),55,4600),.5),.7,.2,72); put('enginestart',fade(mix((0,filt(sat(S('378341',1.4,4.6),2.0),50,6000))),.01,.8),.75,.18)
put('dog1',fade(filt(S('54545',.55,9.9),220,3800),.2,.6),.6,.09,48); put('dog2',fade(filt(S('196127',2.7,13.2),200,3600),.2,.6),.6,.09,48); put('campfire',loop(mix((0,filt(S('400407',.2,10.9),120,9000)*.9),(0,filt(noise(10.5),70,420)*.03)),1.0),.7,.1,56)
h=lambda g: mix((0,thump(75,42,.22,.06)*g),(.0,filt(noise(.1),40,160)*g*.4)); put('heart',mix((0.02,h(1)),(.3,h(.7)),dur=1.0),.8,.2,48)
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'music.py')).read())
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'sounds33.py')).read())
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'sounds34.py')).read())
exec(open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'sounds35.py')).read())
# ---- pack ----  ONLY=a,b: only these are made (again) and put into the pack that is there
ONLY=[x for x in os.environ.get('ONLY','').split(',') if x]
if ONLY:
    P={n:P[n] for n in ONLY}
import tempfile; tmp=tempfile.mkdtemp(); head={}; body=b''
if ONLY: old=open(OUT,'rb').read(); n0=struct.unpack('<I',old[:4])[0]; was=json.loads(old[4:4+n0]); had=json.load(open(f'{R}/used.json')); USED|=set(had)
if ONLY:
    for n,(a,l) in was.items():
        if n not in P: head[n]=[len(body),l]; body+=old[4+n0+a:4+n0+a+l]
def enc(n):
    f=f'{tmp}/{n}.wav'; x=P[n]; sf.write(f,np.clip(x if x.ndim==1 else x.T,-1,1),SR); o=f'{tmp}/{n}.mp3'; subprocess.run(['ffmpeg','-v','error','-y','-i',f,'-c:a','libmp3lame','-b:a',f'{RATE[n]}k','-ar','44100' if RATE[n]>48 else '32000',o],check=True); return n,open(o,'rb').read()
from concurrent.futures import ThreadPoolExecutor
with ThreadPoolExecutor(2) as p:
    for n,d in p.map(enc,P): head[n]=[len(body),len(d)]; body+=d
j=json.dumps(head,separators=(',',':')).encode(); open(OUT,'wb').write(struct.pack('<I',len(j))+j+body); print(len(head),'sounds',(4+len(j)+len(body))//1024,'KB'); json.dump(sorted(USED),open(f'{R}/used.json','w'))
