# Music made from nothing but numbers: dhol and big drums, strings, a dotara. Run by sounds.py.
bpm=lambda b,beats: 60/b*beats
def pluck(f,d,bright=.5):
    n=int(d*SR); N=int(SR/f); buf=rng.uniform(-1,1,N); buf=filt(buf,None,2500+6000*bright); y=np.empty(n); b=buf.copy(); k=.5
    for i in range(0,n,N): m=min(N,n-i); y[i:i+m]=b[:m]; b=.996*((1-k)*b+k*np.roll(b,1))
    return y*np.minimum(1,np.arange(n)/60)
def dotara(f,d): return filt(pluck(f,d,.7),120,6000)
def strings(fs,d,a=.4,r=.6,cut=1800,vib=5.2):
    n=int(d*SR); t=np.arange(n)/SR; y=np.zeros(n)
    for f in fs:
        for k,dt in enumerate((-.006,-.0025,.002,.0065)): ph=np.cumsum(f*(1+dt)*(1+.0025*np.sin(2*np.pi*(vib+k*.3)*t+k)))/SR; y+=2*((ph+k*.23)%1)-1
    e=np.minimum(1,t/a)*np.minimum(1,(d-t)/r); return filt(y/len(fs)/4*np.clip(e,0,1),60,cut,3)
def choir(fs,d,a=.8,r=1.0):
    x=strings(fs,d,a,r,6000,4.6); return filt(x,500,900,2)*2.2+filt(x,950,1300,2)*1.4+filt(x,2300,2900,2)*.5
def brass(f,d): n=int(d*SR); t=np.arange(n)/SR; e=np.minimum(1,t/.05)*np.exp(-t/(d*.55)); x=sum(np.sin(2*np.pi*f*k*t+.3*np.sin(2*np.pi*f*t))*(.9**k)/k**.7 for k in range(1,14)); return filt(sat(x*e,1.6),40,1400)
def taiko(g=1): return mix((0,thump(120,48,.9,.22)),(0,filt(noise(.12),60,900)*np.exp(-np.arange(int(.12*SR))/SR/.03)*.5),(0,filt(noise(.5),50,260)*np.exp(-np.arange(int(.5*SR))/SR/.14)*.5))*g
def dhol(lo=True,g=1): return (mix((0,thump(190,82,.35,.09)),(0,crack(.06,.012,300,2500)*.35)) if lo else mix((0,thump(420,310,.14,.035)*.8),(0,crack(.07,.014,1200,7000)*.5)))*g
def riser(d): n=int(d*SR); u=np.linspace(0,1,n); return filt(noise(d),300,7000)*u**2.4*.6+np.sin(2*np.pi*np.cumsum(180+900*u**2)/SR)*u**2*.22
N=lambda s: 440*2**((s-69)/12)   # note numbers; the mode has a low second and a low sixth, like an evening raga
def wide(l,r): n=max(len(l),len(r)); return np.stack([np.pad(l,(0,n-len(l))),np.pad(r,(0,n-len(r)))])
def master(x,peak=.9,k=1.25):
    x=x/np.abs(x).max(); return sat(x,k)*peak
def lay(d): return [np.zeros(int(d*SR)),np.zeros(int(d*SR))]
def add(o,t,x,pan=0,g=1):
    i=int(t*SR); 
    if i>=len(o[0]): return
    for c,v in ((0,np.cos((pan+1)*np.pi/4)),(1,np.sin((pan+1)*np.pi/4))): k=min(len(x),len(o[c])-i); o[c][i:i+k]+=x[:k]*v*g*1.3
def verb(o,secs=1.8,wet=.28):
    out=[]
    for c in o: y=room(c,secs,wet,4200); y2=y[:len(c)].copy(); tail=y[len(c):]; out.append((y2,tail))
    return out
def finish(o,looped,secs=1.8,wet=.25):
    out=[]
    for y,tail in verb(o,secs,wet):
        if looped: y[:len(tail)]+=tail[:len(y)]
        out.append(y if looped else np.concatenate([y,tail]))
    return np.stack(out)
MUS={}
# lobby: evening in the town, a dotara over slow strings, drums far away
B=60/84; bars=16; o=lay(bars*4*B); ch=[(50,57,62,65),(46,53,58,62),(48,55,60,63),(45,52,57,61)]
for b in range(bars):
    c=ch[(b//2)%4]; T0=b*4*B
    if b%2==0: add(o,T0,strings([N(c[0]-12),N(c[0]),N(c[1])],8*B+.5,.9,.9,900),-.25,.55); add(o,T0,strings([N(c[2]),N(c[3])],8*B+.5,1.2,1.0,1500),.3,.32); add(o,T0,choir([N(c[2]),N(c[3])],8*B+.4,1.4,1.2),0,.18 if b>=8 else .08)
    pat=[0,2,3,5,6,7] if b%4!=3 else [0,1,2,3,4,5,6,7]; sc=[62,63,65,67,69,70,72,74]; mel=[4,5,4,2,1,0,1,2,4,6,5,4,2,1,0,0]
    for j,e in enumerate(pat): add(o,T0+e*B/2,dotara(N(sc[(mel[(b*3+j)%16])%8]+(0 if j%3 else -12)),1.5),.2*(-1)**j,.42)
    if b>=4:
        for e,lo,g in ((0,1,.8),(1.5,0,.35),(2,1,.45),(2.5,0,.4),(3,0,.35),(3.5,1,.35)): add(o,T0+e*B,dhol(lo,g),-.1,.34 if b<8 else .5)
    if b%4==0: add(o,T0,taiko(),0,.55)
MUS['m_lobby']=(finish(o,True),True,.8)
# the ship, the door, the jump: 26 seconds that grow
o=lay(26); B=.5
for i in range(0,10): add(o,i*1.5,taiko(.6+.05*i),-.2+.04*i,.7)
add(o,0,strings([N(38),N(45),N(50)],15.5,3,.5,700),-.2,.55); add(o,3,strings([N(57),N(58)],12.5,4,.4,1700),.3,.3); add(o,6,choir([N(50),N(57),N(62)],9.2,3,.5),0,.32); add(o,9.5,riser(5.4),0,.45)
for i in range(16,30): add(o,i*.5,dhol(i%2==0,.5),.2,.4)
for i in range(4): add(o,14+i*.25,dhol(True,.8),-.2,.6)
add(o,15,taiko(1.4),0,1.1); add(o,15,brass(N(38),3.2),0,.75); add(o,15,crack(1.4,.5,300,9000),0,.25)
for k,(n1,at) in enumerate(((50,15),(53,16.5),(55,18),(57,19.5),(58,21),(57,22))): add(o,at,strings([N(n1),N(n1+7),N(n1+12)],1.7 if k<4 else 1.4,.05,.3,2600),-.1,.5); add(o,at,brass(N(n1-12),1.5),.15,.5); add(o,at,choir([N(n1+12),N(n1+7)],1.7,.15,.4),0,.3)
for i in range(28): add(o,15+i*.25,dhol(i%4 in(0,3),.9 if i%4==0 else .5),.15*(-1)**i,.5); 
for i in range(5): add(o,15+i*1.5,taiko(1.1),0,.8)
add(o,22.5,riser(.9),0,.4); add(o,23.4,taiko(1.5),0,1.0); add(o,23.4,brass(N(38),2.4),0,.6); MUS['m_drop']=(finish(o,False,2.4,.3)[:,:int(28*SR)],False,.9)
# the last fight: a loop that does not let go
B=60/138; bars=12; o=lay(bars*4*B); roots=[38,38,41,36,38,38,43,37,46,45,41,37]
for b in range(bars):
    T0=b*4*B; r=roots[b]
    for e in range(8): add(o,T0+e*B/2,strings([N(r),N(r+12)],B/2*.92,.012,.05,1500),-.3 if e%2 else .3,.55 if e%2==0 else .4)
    for e in range(16): add(o,T0+e*B/4,dhol(e in(0,3,6,10,12),.9 if e in(0,6,12) else .4),.25*(-1)**e,.42)
    add(o,T0,taiko(1),0,.8); add(o,T0+2.5*B,taiko(.8),0,.6)
    if b%2==0: add(o,T0,brass(N(r),4*B),0,.5)
    if b>=4: add(o,T0,choir([N(r+24),N(r+27 if b%4 else r+31)],4*B+.2,.1,.4),0,.3)
    if b>=6: add(o,T0,strings([N(r+36),N(r+31)],4*B,.05,.3,3200),.2,.28)
MUS['m_last']=(finish(o,True,1.2,.2),True,.85)
# victory
o=lay(11); 
for at,c,d in ((0,(50,57,62,66),1.1),(1.0,(55,62,67,71),1.0),(2.0,(57,64,69,73),1.0),(3.0,(62,66,69,74),5.0)): add(o,at,brass(N(c[0]-12),d+.6),0,.6); add(o,at,strings([N(x) for x in c],d+.3,.04,.6,3000),-.15,.6); add(o,at,choir([N(c[2]),N(c[3])],d+.4,.1,.9),.1,.45); add(o,at,taiko(1.2),0,.9)
for i,e in enumerate((74,76,78,81,78,81,86)): add(o,3.0+i*.18,dotara(N(e),1.6),.3*(-1)**i,.5)
for i in range(20): add(o,3.0+i*.25,dhol(i%4 in(0,3),.9 if i%4==0 else .5),.2*(-1)**i,.5*(1-i/26))
add(o,3.0,S('Sparkle Whoosh (6)',.1,2.6),0,.25); MUS['m_win']=(finish(o,False,2.4,.3)[:,:int(11*SR)],False,.9)
for n,(x,l,pk) in MUS.items():
    x=master(x,pk); 
    if not l: f=int(1.2*SR); x[:,-f:]*=np.linspace(1,0,f)**1.4
    P[n]=x; RATE[n]=112
