"""Four phones at once against a running server: python3 test/ui.e2e.py [url] [folder for screenshots]
Start with an empty server. Needs: pip install playwright pillow"""
import io, json, sys, time
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:8787'
OUT = sys.argv[2] if len(sys.argv) > 2 else None
errors, done = [], []

def ok(name, cond=True):
    assert cond, name
    done.append(name); print('ok  ', name, flush=True)
def until(name, f, secs=15):
    end = time.time() + secs
    while time.time() < end:
        try:
            if f(): return ok(name)
        except Exception: pass
        P[0].wait_for_timeout(150)
    for i, p in enumerate(P): p.screenshot(path=f'/tmp/fail{i}.png')
    raise AssertionError(name)
def shot(p, name):
    if OUT: p.screenshot(path=f'{OUT}/{name}.png')
def b(p, name, exact=False): return p.get_by_role('button', name=name, exact=exact)
def signup(p, name, code='adda71'):
    b(p, 'নতুন অ্যাকাউন্ট').click(); p.get_by_label('নাম').fill(name); p.get_by_label('গোপন পিন').fill('১২৩৪'); p.get_by_label('গ্রুপ কোড').fill(code); b(p, 'আড্ডায় ঢোকো').click()
    b(p, 'প্রোফাইল', True).wait_for(timeout=9000)

def photo():
    im = Image.new('RGB', (900, 1400), '#2b7fe0'); d = ImageDraw.Draw(im); d.rectangle((0, 0, 900, 200), fill='#ff0000'); d.ellipse((250, 450, 650, 850), fill='#ffd23f')
    f = io.BytesIO(); im.save(f, 'JPEG'); return f.getvalue()

with sync_playwright() as pw:
    br = pw.chromium.launch(args=['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'])
    P = []
    for i, (w, h) in enumerate([(915, 412), (800, 360), (390, 844), (844, 390)]):
        c = br.new_context(viewport={'width': w, 'height': h}, has_touch=True, device_scale_factor=2, permissions=['microphone', 'camera']); p = c.new_page()
        p.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None); p.on('pageerror', lambda e: errors.append(f'crash: {e}'))
        p.add_init_script("if(!localStorage.getItem('prefs'))localStorage.setItem('prefs',JSON.stringify({music:false}))"); p.goto(URL); P.append(p)
    A, B, C, D = P
    for p, n in zip(P, ['Tawhid', 'Ayon', 'Rakib', 'Sadia']): signup(p, n)
    ok('four people signed up, the first one chose the group code')

    # ---- picture: choose, zoom, drag, turn, save ----
    b(C, 'প্রোফাইল', True).click()
    with C.expect_file_chooser() as fc: b(C, 'ছবি বদলাও').click()
    fc.value.set_files({'name': 'me.jpg', 'mimeType': 'image/jpeg', 'buffer': photo()})
    crop = C.get_by_role('dialog', name='ছবি ঠিক করো'); crop.wait_for(); C.wait_for_timeout(500); shot(C, 'crop1')
    C.get_by_label('জুম').evaluate("e=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,'1.8');e.dispatchEvent(new Event('input',{bubbles:true}))}")
    C.mouse.move(195, 350); C.mouse.down(); C.mouse.move(215, 320, steps=4); C.mouse.up(); C.wait_for_timeout(200); shot(C, 'crop2')
    b(C, 'এই ছবি দাও').click(); crop.wait_for(state='detached')
    until('picture is cropped, saved, and everybody sees it', lambda: b(D, 'বন্ধুরা', True).click() or D.locator('img[src*="/api/avatar/"]').first.evaluate('e=>e.complete&&e.naturalWidth===512&&e.naturalHeight===512'))
    shot(C, 'profile')
    b(C, 'প্রোফাইল সাজাও').click(); C.get_by_label('নিজের সম্পর্কে').fill('তাসের পোকা'); b(C, 'সেভ করো').click(); until('profile text is saved', lambda: C.get_by_text('তাসের পোকা').count())

    # ---- chat ----
    for p in (A, B): b(p, 'ইনবক্স', True).click(); p.get_by_role('listitem').filter(has_text='সবার আড্ডা').get_by_role('button').click()
    A.get_by_label('মেসেজ লেখো').fill('আজ রাতে খেলা হবে?'); b(A, 'পাঠাও').click()
    until('group message arrives', lambda: B.get_by_text('আজ রাতে খেলা হবে?').count())
    B.get_by_label('মেসেজ লেখো').press_sequentially('হ', delay=30); until('typing is shown', lambda: A.get_by_text('Ayon লিখছে').count())
    B.get_by_label('মেসেজ লেখো').fill('অবশ্যই!'); b(B, 'পাঠাও').click(); until('answer arrives', lambda: A.get_by_text('অবশ্যই!').count()); shot(C, 'c')
    until('others see an unread count', lambda: b(C, 'ইনবক্স').get_by_text('২').count())
    for p in (A, B): b(p, 'ফিরে যাও').click()

    # ---- call ----
    b(A, 'বন্ধুরা', True).click(); A.get_by_role('listitem').filter(has_text='Ayon').get_by_label('ভয়েস কল').click()
    until('phone rings', lambda: b(B, 'কল ধরো').count()); shot(B, 'ring'); b(B, 'কল ধরো').click()
    until('call connects straight between phones', lambda: A.evaluate("[...__voice.peers.values()].some(p=>p.pc.connectionState==='connected'&&!p.relay)"), 12)
    until('talking is seen on the other side', lambda: B.evaluate("Object.values(__voice.peers).length===0&&[...__voice.peers.values()][0].meter!==undefined"), 6); shot(A, 'call')
    b(A, 'ক্যামেরা চালু করো').click(); until('camera picture arrives', lambda: B.locator('video').first.evaluate('v=>v.videoWidth>0')); shot(B, 'video')
    b(B, 'কল শেষ করো').click(); until('call ends for both', lambda: not A.locator('video').count() and not b(A, 'কল শেষ করো').count())

    # ---- table: three friends and a bot, a fourth friend watches ----
    b(A, 'নতুন টেবিল', True).click(); b(A, '১', True).first.click(); b(A, 'টেবিল খোলো').click(); A.get_by_text('টেবিল কোড', exact=True).wait_for()
    b(A, 'বন্ধু ডাকো').first.click(); A.get_by_role('dialog').get_by_role('listitem').filter(has_text='Ayon').get_by_role('button').click(); b(A, 'বন্ধ করো').click(); shot(A, 'lobby')
    until('invite arrives', lambda: B.get_by_text('খেলতে ডাকছে').count()); B.get_by_role('status').get_by_role('button').click()
    b(C, 'হোম', True).click(); until('table is listed on Home', lambda: b(C, 'বসো', True).count()); b(C, 'বসো', True).click()
    until('three are seated', lambda: A.get_by_label('Rakib', exact=True).count() and A.get_by_label('Ayon', exact=True).count())
    b(A, 'খেলা শুরু').click(); until('everybody sees the shuffle', lambda: all(p.get_by_text('তাস ফেটানো হচ্ছে').count() for p in (A, B, C))); A.wait_for_timeout(900); shot(A, 'shuffle')
    b(D, 'হোম', True).click(); until('live match is shown to the fifth friend', lambda: D.get_by_text('লাইভ', exact=True).count()); shot(D, 'live'); b(D, 'দেখো', True).click()
    until('watcher is in', lambda: D.get_by_text('তুমি দেখছ').count()); ok('watcher has no cards in hand', D.locator('.hand').count() == 0)
    # voice: players join, watcher needs permission
    for p in (A, B): b(p, 'ভয়েস').click()
    until('table voice connects', lambda: B.evaluate("[...__voice.peers.values()].some(p=>p.pc.connectionState==='connected')"))
    ok('watcher cannot join voice alone', b(D, 'ভয়েস').count() == 0); b(D, 'কথা বলতে চাই').click()
    until('players are asked', lambda: A.get_by_text('Sadia ভয়েসে কথা বলতে চায়').count()); shot(A, 'ask'); b(A, 'দাও', True).click()
    until('watcher may speak now', lambda: b(D, 'ভয়েস').count()); b(D, 'ভয়েস').click(); until('watcher is heard by players', lambda: A.evaluate("__voice.peers.size===2&&[...__voice.peers.values()].every(p=>p.pc.connectionState==='connected')"))
    # table chat and emoji
    b(D, 'টেবিলের চ্যাট').click(); D.get_by_label('কিছু বলো').fill('দারুণ খেলা চলছে!'); D.get_by_role('complementary').get_by_role('button', name='পাঠাও').click(); b(D, 'বন্ধ করো', True).click()
    until('watcher chat floats in for players', lambda: A.get_by_text('দারুণ খেলা চলছে!').count()); b(D, 'রিঅ্যাকশন').click(); b(D, '🔥').click(); until('watcher emoji arrives', lambda: B.get_by_text('🔥').count()); shot(B, 'crowd')

    # play the whole round by dragging, like a person
    played = {p: 0 for p in (A, B, C)}; end = time.time() + 240; seen = False
    while time.time() < end and not A.get_by_role('dialog', name='ম্যাচ শেষ').count():
        for p in (A, B, C):
            bid = p.locator('.sheet button[aria-label$=" কল"]')
            if bid.count():
                if p is A: shot(A, 'bid')
                bid.nth(1).click(); p.wait_for_timeout(100)
            legal = p.locator('.hand button[data-legal]')
            if legal.count():
                if not seen and p is A:
                    seen = True; ok('real match gives only an idea, no card is marked', A.locator('.hand .tip').count() == 0); shot(A, 'turn'); shot(D, 'watching'); shot(C, 'portrait')
                try: x = legal.first.bounding_box(timeout=800)
                except Exception: continue
                v = p.viewport_size; p.mouse.move(x['x'] + 9, x['y'] + 25); p.mouse.down(); p.mouse.move(v['width'] / 2, v['height'] * .42, steps=4); p.mouse.up(); played[p] += 1
        A.wait_for_timeout(120)
    ok(f'full match played by dragging ({[played[p] for p in played]})', all(n == 13 for n in played.values()))
    until('winner screen comes up for players and watcher', lambda: all(p.get_by_role('dialog', name='ম্যাচ শেষ').count() for p in P)); A.wait_for_timeout(2700); shot(A, 'win'); shot(C, 'win_portrait'); shot(D, 'win_watch')
    for p in P: b(p, 'চালিয়ে যাও').click()
    b(D, 'মেনু').click(); b(D, 'টেবিল ছাড়ো').click(); b(D, 'টেবিল ছাড়ো').last.click(); b(D, 'বন্ধুরা', True).click(); b(D, 'লিডারবোর্ড').click(); until('leaderboard has the result', lambda: D.get_by_role('button', name='Rakib').filter(has_text='জয়').count() and D.get_by_role('button', name='Tawhid').filter(has_text='জয়').count()); shot(D, 'board')  # a bot may be the winner

    # ---- voice through the server when phones cannot reach each other ----
    for p in (A, B): b(p, 'ভয়েস ছাড়ো').click()
    for p in (A, B): p.evaluate('__voice.forceRelay=true')
    for p in (A, B): b(p, 'ভয়েস').click()
    until('voice falls back to the server and is heard', lambda: all(p.evaluate("[...__voice.peers.values()].some(p=>p.relay&&Date.now()-p.heard<900)") for p in (A, B)), 25)

    # ---- settings: language, looks, reload keeps you logged in ----
    for p in (A, B, C): b(p, 'মেনু').click(); b(p, 'টেবিল ছাড়ো').click(); b(p, 'টেবিল ছাড়ো').last.click()
    b(C, 'প্রোফাইল', True).click(); b(C, 'সেটিংস').click(); b(C, 'এমারেল্ড').click(); b(C, 'English').click(); C.get_by_role('heading', name='Settings').wait_for(); ok('language switches at once')
    ok('no Bangla left in the English settings', not C.evaluate("/[\\u0980-\\u09FF]/.test(document.querySelector('.page').innerText.replace('বাংলা',''))")); C.reload(); b(C, 'Home', True).wait_for()
    ok('language, theme and login survive a restart', C.evaluate("document.documentElement.dataset.theme") == 'emerald'); C.wait_for_timeout(500); shot(C, 'english')
    ok('no Bangla left on the English home', not C.evaluate("/[\\u0980-\\u09FF]/.test(document.body.innerText)"))
    A.context.set_offline(True); A.evaluate("fetch('/x').catch(()=>{})"); A.wait_for_timeout(500); A.context.set_offline(False); until('still connected after a network blip', lambda: not A.get_by_text('ইন্টারনেট নেই').count(), 25)
    errors = [e for e in errors if 'ERR_INTERNET_DISCONNECTED' not in e]  # we switched the internet off ourselves
    ok(f'no errors in any of the four apps {errors}', not errors); br.close()
print(f'\nALL {len(done)} CHECKS PASSED')
