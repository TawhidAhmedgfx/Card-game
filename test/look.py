# Screens of the serverless build at phone size, with real drags. usage: look.py file.html outdir
import sys, os, time
from playwright.sync_api import sync_playwright
U='file://'+sys.argv[1]; O=sys.argv[2]; os.makedirs(O, exist_ok=True); errs=[]
def drag(g, el, dy=None):
  b=el.bounding_box(); vp=g.viewport_size; x,y=b['x']+12,b['y']+b['height']*.45
  g.mouse.move(x,y); g.mouse.down(); g.mouse.move(x,y-20,steps=3)
  if dy is None: g.mouse.move(vp['width']/2,vp['height']*.45,steps=6)
  else: g.mouse.move(x,y+dy,steps=4)
with sync_playwright() as p:
  b=p.chromium.launch()
  g=b.new_context(viewport={'width':360,'height':800},device_scale_factor=2).new_page(); g.on('pageerror',lambda e:errs.append(str(e)))
  g.goto(U); g.wait_for_timeout(600); g.screenshot(path=O+'/p1.png'); g.click('text=পুরো অ্যাপ ঘুরে দেখো'); g.wait_for_timeout(500); g.screenshot(path=O+'/p2.png')
  g.click('nav >> text=বন্ধুরা'); g.wait_for_timeout(200); g.screenshot(path=O+'/p3.png'); g.click('nav >> text=ইনবক্স'); g.wait_for_timeout(200); g.screenshot(path=O+'/p4.png')
  g.click('main li button >> nth=1'); g.fill('textarea','হবে, টেবিল খোল!'); g.click('[aria-label=পাঠাও]'); g.wait_for_timeout(500); g.screenshot(path=O+'/p5.png'); g.click('[aria-label="ফিরে যাও"]'); g.click('nav >> text=প্রোফাইল'); g.wait_for_timeout(200); g.screenshot(path=O+'/p6.png')
  g.click('nav >> text=খেলা'); g.click('text=কল ব্রিজ'); g.wait_for_timeout(300); g.screenshot(path=O+'/p7.png'); g.click('[role=dialog] >> text=বটের সাথে প্র্যাকটিস')
  g.wait_for_selector('[aria-label="১৩ কল"]',timeout=12000); g.click('[aria-label="৩ কল"]'); g.wait_for_selector('[data-legal]',timeout=12000); g.wait_for_timeout(400); g.screenshot(path=O+'/p8.png')
  for (w,h) in ((800,360),(915,412),(640,320)):
    g=b.new_context(viewport={'width':w,'height':h},device_scale_factor=2).new_page(); g.on('pageerror',lambda e:errs.append(str(e))); n=f'{O}/w{w}'
    g.goto(U); g.click('button:has-text("কল ব্রিজ")'); g.wait_for_timeout(1300); g.wait_for_selector('[aria-label="১৩ কল"]',timeout=12000); g.screenshot(path=n+'_1bid.png')
    x=g.locator('[aria-label="তুমি"]').bounding_box(); g.mouse.move(x['x']+20,x['y']+20); g.mouse.down(); g.wait_for_timeout(800); g.mouse.up(); g.wait_for_timeout(300); g.screenshot(path=n+'_2tutor.png'); g.click('[aria-label="২ কল"]')
    if w!=800: 
      g.wait_for_selector('[data-legal]',timeout=12000); g.wait_for_timeout(300); g.screenshot(path=n+'_3.png'); continue
    played=0; t=time.time()
    while played<13 and time.time()-t<150:
      L=g.locator('.hand [data-legal]')
      if not L.count(): g.wait_for_timeout(60); continue
      left=g.locator('.hand > button').count()
      if played==0:
        g.wait_for_timeout(3800); drag(g,L.first,-25); g.mouse.up(); g.wait_for_timeout(300); print('short drag returns card:', g.locator('.hand > button').count()==left)
        bad=g.locator('.hand > button.no')
        if bad.count(): drag(g,bad.first); g.mouse.up(); g.wait_for_timeout(400); print('illegal card refused:', g.locator('.hand > button').count()==left)
      tip=g.locator('.hand > button.tip'); c=tip.first if tip.count() else L.first
      drag(g,c)
      if played==1: g.wait_for_timeout(120); g.screenshot(path=n+'_3drag.png')
      g.mouse.up()
      if played==1: g.wait_for_timeout(60); g.screenshot(path=n+'_4land.png')
      g.wait_for_timeout(120)
      if g.locator('.hand > button').count()==left-1: played+=1
    print('cards played by drag', played); g.wait_for_timeout(2200); g.screenshot(path=n+'_5round.png'); g.wait_for_selector('text=/জিতেছে?!/',timeout=15000); g.wait_for_timeout(300); g.screenshot(path=n+'_6result.png')
    g=b.new_context(viewport={'width':w,'height':h},device_scale_factor=2).new_page(); g.goto(U); g.click('text=পুরো অ্যাপ ঘুরে দেখো'); g.click('b:has-text("তিন পাত্তি")'); g.click('[role=dialog] button:text-is("৯")'); g.click('[role=dialog] >> text=বটের সাথে প্র্যাকটিস'); g.wait_for_timeout(900); g.screenshot(path=n+'_7tp.png')
    g.click('text=তাস দেখো'); g.wait_for_selector('button:has-text("প্যাক")',timeout=30000); g.wait_for_timeout(300); g.screenshot(path=n+'_8tp.png')
    t=time.time()
    while time.time()-t<60 and not g.locator('text=/জিতেছে?$/').count():
      for q in ('button:has-text("চাল ")','button:has-text("সব দাও")','button:has-text("না") >> nth=0'):
        if g.locator(q).count(): 
          try: g.locator(q).first.click(timeout=300)
          except Exception: pass
      g.wait_for_timeout(100)
    g.screenshot(path=n+'_9show.png')
  print('ERRORS',errs); b.close()
