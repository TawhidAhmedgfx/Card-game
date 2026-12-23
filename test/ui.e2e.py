# Plays through the whole app as three people in real browsers. Needs the local server on (npm run server).
import os, time
from playwright.sync_api import sync_playwright
from PIL import Image
O = '/tmp/shots'; os.makedirs(O, exist_ok=True)
U = 'http://localhost:8787'
T = str(int(time.time()))[-4:]
errs = []
with sync_playwright() as p:
  b = p.chromium.launch(args=['--use-fake-ui-for-media-stream','--use-fake-device-for-media-stream','--autoplay-policy=no-user-gesture-required','--disable-features=WebRtcHideLocalIpsWithMdns'])
  def user(name):
    c = b.new_context(viewport={'width':800,'height':360} if name=='Rakib' else {'width':390,'height':844}, device_scale_factor=2, permissions=['microphone','camera'], has_touch=True, is_mobile=True)
    g = c.new_page(); g.on('pageerror', lambda e: errs.append((name, str(e)))); g.on('console', lambda m: errs.append((name, m.text)) if m.type == 'error' else None)
    g.goto(U); g.wait_for_selector('text=নতুন অ্যাকাউন্ট')
    if name == 'Tawhid': time.sleep(.3); g.screenshot(path=O+'/01login.png')
    g.fill('input[autocomplete=username]', name + T); g.fill('input[type=password]', '1234'); g.fill('input[autocapitalize=none]', 'testcode'); g.click('text=আড্ডায় ঢোকো'); g.wait_for_selector('nav >> text=খেলা')
    return g
  A, B, C = user('Tawhid'), user('Rakib'), user('সুমন')
  time.sleep(.5); A.screenshot(path=O+'/02home.png')
  B.click('nav >> text=বন্ধুরা'); B.screenshot(path=O+'/03people.png')
  B.click(f'[aria-label="Tawhid{T}-কে মেসেজ দাও"]'); B.fill('textarea', 'কিরে, আজ রাতে কল ব্রিজ হবে?'); B.click('[aria-label=পাঠাও]')
  A.wait_for_selector('[role=status]'); time.sleep(.3); A.screenshot(path=O+'/04toast.png')
  A.click('[role=status] button'); A.wait_for_selector('textarea'); A.fill('textarea', 'হবে, টেবিল খুলছি। সুমনকেও ডাক!'); A.click('[aria-label=পাঠাও]')
  A.wait_for_selector('[aria-label=দেখেছে]'); time.sleep(.4); A.screenshot(path=O+'/05chat.png'); print('chat ok')
  st = lambda g: g.evaluate("[...window.__voice.peers.values()].map(p => p.pc.connectionState)")
  A.click('[aria-label="ভয়েস কল"]'); B.wait_for_selector('[aria-label="কল ধরো"]'); time.sleep(.3); B.screenshot(path=O+'/06ring.png'); B.click('[aria-label="কল ধরো"]')
  time.sleep(4); print('call', st(A), st(B)); print('A hears B', A.evaluate("Object.values(window.__voice.peers.values().next().value.stream.getAudioTracks()).length"))
  A.click('[aria-label="ক্যামেরা চালু করো"]'); time.sleep(3); B.screenshot(path=O+'/07video.png')
  print('B sees video', B.evaluate("[...document.querySelectorAll('video')].map(v => [v.videoWidth, v.currentTime > 0])"))
  B.click('[aria-label="কল শেষ করো"]'); A.wait_for_selector('text=সেকেন্ড'); A.click('[aria-label="ফিরে যাও"]'); B.click('[aria-label="ফিরে যাও"]'); print('call ended ok')
  A.click('b:has-text("কল ব্রিজ")'); time.sleep(.3); A.screenshot(path=O+'/08setup.png'); A.click('[role=dialog] button:text-is("১")'); A.click('text=বন্ধুদের সাথে টেবিল খোলো')
  A.wait_for_selector('text=টেবিল কোড'); A.click('text=বন্ধু ডাকো')
  for n in ('Rakib', 'সুমন'): A.locator(f'[role=dialog] li:has-text("{n}{T}") button').click()
  A.click('[aria-label="বন্ধ করো"]')
  for g in (B, C): g.wait_for_selector('[role=status]'); g.click('[role=status] button'); g.wait_for_selector('text=বন্ধু ডাকো')
  time.sleep(.5); A.screenshot(path=O+'/09lobby.png')
  for g in (A, B, C): g.click('.room button:has-text("ভয়েস")')
  time.sleep(4); print('table voice', st(A), st(B), st(C))
  A.click('text=খেলা শুরু করো'); A.wait_for_selector('.hand .pc')
  shot = set()
  def step(g, name):
    if g.locator('[aria-label="১৩ কল"]').count():
      if name == 'A' and 'bid' not in shot:
        shot.add('bid'); x = g.locator('[aria-label="তুমি"]').bounding_box(); g.mouse.move(x['x']+25, x['y']+25); g.mouse.down(); time.sleep(.9); g.mouse.up(); time.sleep(.5); g.screenshot(path=O+'/10bid.png')
      g.locator('[aria-label="২ কল"]').click(timeout=1500); return
    if g.locator('.hand [data-legal]').count():
      if name == 'A' and 'play' not in shot and g.locator('.thrown').count() >= 2: shot.add('play'); time.sleep(.5); g.screenshot(path=O+'/11play.png')
      tip = g.locator('.hand > button.tip'); c = tip.first if tip.count() else g.locator('.hand [data-legal]').first
      x = c.bounding_box(timeout=800); vp = g.viewport_size
      g.mouse.move(x['x']+8, x['y']+40); g.mouse.down(); g.mouse.move(x['x']+8, x['y'], steps=2); g.mouse.move(vp['width']/2, vp['height']*.42, steps=4); g.mouse.up(); time.sleep(.25)
  t = time.time()
  while time.time()-t < 170 and not A.locator('text=/জিতেছে?!/').count():
    for g, nm in ((A,'A'),(B,'B'),(C,'C')):
      try: step(g, nm)
      except Exception as e: pass
    if 'play' in shot and 're' not in shot: shot.add('re'); B.click('[aria-label=রিঅ্যাকশন]'); B.click('text=😂'); time.sleep(.5); C.screenshot(path=O+'/12react.png')
    if 'end' not in shot and A.locator('h3:has-text("শেষ")').count(): shot.add('end'); A.screenshot(path=O+'/13round.png')
    time.sleep(.05)
  print('game finished', A.locator('text=/জিতেছে?!/').count(), round(time.time()-t), 's'); A.screenshot(path=O+'/14result.png')
  for g in (A, B, C): g.click('[aria-label="মেনু"]'); g.locator('[role=dialog] button:has-text("টেবিল ছাড়ো")').click(); time.sleep(.1); g.locator('[role=dialog] button:has-text("টেবিল ছাড়ো")').last.click(); time.sleep(.2)
  time.sleep(.5); print('voice closed on leave', st(A), st(B)); A.click('nav >> text=বন্ধুরা'); A.click('text=স্কোরবোর্ড'); time.sleep(.3); A.screenshot(path=O+'/15score.png')
  A.click('nav >> text=প্রোফাইল')
  Image.effect_noise((900,700), 80).convert('RGB').save('/tmp/av.jpg'); A.set_input_files('input[type=file]', '/tmp/av.jpg'); A.wait_for_selector('text=ছবি বদলানো হয়েছে'); time.sleep(.6); A.screenshot(path=O+'/16me.png')
  C.click('nav >> text=বন্ধুরা'); B.context.close(); time.sleep(1); C.screenshot(path=O+'/20offline.png')
  print('ERRORS', errs); b.close()
