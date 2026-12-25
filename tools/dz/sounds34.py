# Sounds of 3.4: engines of cars, helicopter and plane, tyres, doors, horns, kits. Runs inside of sounds.py (same helpers).
def rise(x,a,b,d):
    """the same recording, starting slowly and getting faster"""
    t=np.arange(int(d*SR))/SR; v=a+(b-a)*(t/d)**1.4; return np.interp(np.cumsum(v)%(len(x)-2),np.arange(len(x)),x)*(.25+.75*(t/d))
put('engcar',loop(filt(S('401552',.12,2.95),55,5200),.35),.5,.12,56)
put('engdiesel',loop(filt(S('406194',12.2,14.9),45,4200),.4),.5,.13,56)
put('engheli',loop(filt(S('187681',.2,5.9),40,7000),.4),.7,.2,64)
put('engprop',loop(filt(S('425268',.4,4.4,1.1),60,6500),.4),.6,.16,64)
put('rotorstart',fade(rise(filt(S('187681',.2,5.9),40,6500),.12,.95,3.2),.05,.5),.6,.15,56)
put('skid',loop(filt(S('426021',.3,1.25),380,7000),.22),.5,.12,56)
put('horn1',fade(filt(S('433578',0,.42),180,7000),.004,.08),.7,.2); put('horn2',fade(filt(S('431841',5.15,5.95,.8),110,6000),.006,.12),.75,.22)
put('cardoor',fade(mix((0,filt(S('387983',.62,1.35),90)*.55),(.72,filt(S('387983',2.72,3.25),50))),.004,.12),.7,.13)
put('mended',fade(mix((0,filt(S('399012',22.4,23.5),300)*.8),(.95,filt(S('386203',0,.7),200)),(1.35,tone(1175,.5,.14)*.3)),.004,.2),.6,.12)
gl=np.concatenate([np.sin(2*np.pi*np.cumsum(np.linspace(180+40*np.sin(i*1.7),330+60*np.sin(i*2.3),int(.17*SR)))/SR)*np.hanning(int(.17*SR)) for i in range(9)])
put('fuelin',fade(mix((0,gl*.5),(0,filt(noise(1.5),500,3800)*.18),(1.5,clink('389685')*.25)),.05,.2),.5,.1)
put('lowfuel',fade(mix((0,tone(880,.22,.12)),(.26,tone(698,.4,.16))),.002,.1),.5,.12)
