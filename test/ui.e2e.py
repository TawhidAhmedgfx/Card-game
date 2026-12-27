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
def top(p): return p.locator('.page').last
def back(p): b(top(p), 'ফিরে যাও').first.click(); p.wait_for_timeout(260)
def tab(p, name): p.locator('nav').get_by_role('button', name=name).click(); p.wait_for_timeout(200)
# Anything that sticks out at the sides of the screen, or text cut off inside a button
WIDE = '''()=>{const W=innerWidth,out=[];for(const e of document.querySelectorAll('button,p,h1,h2,h3,b,input,textarea,nav,section,article,img,label,li')){const r=e.getBoundingClientRect(),c=getComputedStyle(e);if(!r.width||!r.height||r.bottom<0||r.top>innerHeight||c.visibility=='hidden'||e.closest('[aria-hidden=true]')||e.closest('[inert]')||e.closest('.overflow-x-auto')||e.closest('.rays'))continue;if(r.right>W+1||r.left<-1)out.push(e.tagName+' '+(e.textContent||'').slice(0,24)+' '+Math.round(r.left)+'..'+Math.round(r.right));if(e.tagName=='BUTTON'&&e.scrollWidth>e.clientWidth+3&&c.overflowX!='visible'&&!e.querySelector('.truncate,img'))out.push('cut '+e.textContent.slice(0,24));const g=e.children.length==1&&e.firstElementChild.tagName=='svg'&&e.firstElementChild.getBoundingClientRect();if(g&&!e.textContent.trim()&&Math.abs(g.x+g.width/2-r.x-r.width/2)>5)out.push('off centre '+e.ariaLabel)}return out}'''
def signup(p, name):
    b(p, 'নতুন অ্যাকাউন্ট').click(); p.get_by_label('নাম').fill(name); p.get_by_label('গোপন পিন').fill('১২৩৪'); b(p, 'অ্যাকাউন্ট খোলো').click()
    p.locator('nav').wait_for(timeout=9000)

def code_of(p): p.locator('[data-code]').wait_for(); return p.locator('[data-code]').inner_text()
def new_table(p, game, rounds=None):
    p.locator('nav').get_by_role('button', name='তাসঘর').click(); b(top(p), game, True).click(); b(top(p), 'টেবিল কোড বানাও').click(); d = p.get_by_role('dialog')
    if rounds: b(d, rounds, True).first.click()
    b(d, 'টেবিল কোড বানাও').click(); return code_of(p)
def send_code(p, *names):
    d = p.get_by_role('dialog', name='কোড পাঠাও'); d.wait_for()
    for n in names: d.get_by_role('checkbox', name=n).click()
    b(d, 'জনকে পাঠাও').click(); d.wait_for(state='detached')

def photo():
    im = Image.new('RGB', (900, 1400), '#2b7fe0'); d = ImageDraw.Draw(im); d.rectangle((0, 0, 900, 200), fill='#ff0000'); d.ellipse((250, 450, 650, 850), fill='#ffd23f')
    f = io.BytesIO(); im.save(f, 'JPEG'); return f.getvalue()

with sync_playwright() as pw:
    br = pw.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'])
    P = []
    for i, (w, h) in enumerate([(915, 412), (800, 360), (390, 844), (844, 390)]):
        c = br.new_context(viewport={'width': w, 'height': h}, has_touch=True, device_scale_factor=2, permissions=['microphone', 'camera']); p = c.new_page(); p.set_default_timeout(12000)
        p.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None); p.on('pageerror', lambda e: errors.append(f'crash: {e}'))
        p.add_init_script('Element.prototype.requestFullscreen=async()=>{}'); p.add_init_script("if(!localStorage.getItem('prefs'))localStorage.setItem('prefs',JSON.stringify({music:false}))"); p.goto(URL); P.append(p)
    A, B, C, D = P
    for p, n in zip(P, ['Tawhid', 'Ayon', 'Rakib', 'Sadia']): signup(p, n)
    ok('four people signed up without any code')

    # ---- friends: search, ask, accept ----
    for p in (B, C, D): b(p, 'মানুষ খোঁজো').click(); p.get_by_label('নাম লিখে খোঁজো').fill('taw'); p.wait_for_timeout(600); ok('search finds only the right name', top(p).get_by_role('listitem').count() == 1) if p is B else None; b(top(p), 'বন্ধু বানাও').click(); p.wait_for_timeout(150); back(p)
    until('requests are counted on the tab', lambda: A.locator('nav').get_by_role('button', name='বন্ধুরা').get_by_text('৩').count()); tab(A, 'বন্ধুরা'); shot(A, 'requests')
    for _ in range(3): b(A, 'গ্রহণ করো').first.click(); A.wait_for_timeout(250)
    for x, y in ((B, C), (B, D), (C, D)):
        n = {C: 'Rakib', D: 'Sadia'}[y]; b(x, 'মানুষ খোঁজো').click(); x.get_by_label('নাম লিখে খোঁজো').fill(n); x.wait_for_timeout(600); b(top(x), 'বন্ধু বানাও').click(); x.wait_for_timeout(150); back(x); tab(y, 'বন্ধুরা'); b(y, 'গ্রহণ করো').click(); y.wait_for_timeout(200)
    until('everybody is friends', lambda: all(p.locator('nav').get_by_role('button', name='বন্ধুরা').click() is None and b(p, 'মেসেজ').count() == 3 for p in P))

    # ---- picture: choose, zoom, drag, turn, save ----
    tab(C, 'প্রোফাইল'); C.evaluate("(()=>{const f=createImageBitmap;let n=0;window.createImageBitmap=(...a)=>++n<3?Promise.reject(new Error('late')):f(...a)})()")  # a gallery that hands the photo over late
    with C.expect_file_chooser() as fc: b(C, 'ছবি বদলাও').click()
    fc.value.set_files({'name': 'me.jpg', 'mimeType': 'image/jpeg', 'buffer': photo()})
    crop = C.get_by_role('dialog', name='ছবি ঠিক করো'); crop.wait_for(); C.wait_for_timeout(1500); shot(C, 'crop1')
    C.get_by_label('জুম').evaluate("e=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,'1.8');e.dispatchEvent(new Event('input',{bubbles:true}))}")
    C.mouse.move(195, 350); C.mouse.down(); C.mouse.move(215, 320, steps=4); C.mouse.up(); C.wait_for_timeout(200); shot(C, 'crop2')
    b(C, 'এই ছবি দাও').click(); crop.wait_for(state='detached')
    until('picture is cropped, saved, and everybody sees it', lambda: D.locator('main,.body').locator('img[src*="/api/avatar/"]').first.evaluate('e=>e.complete&&e.naturalWidth===512&&e.naturalHeight===512'))
    shot(C, 'profile')
    b(C, 'প্রোফাইল সাজাও').click(); C.get_by_label('নিজের সম্পর্কে').fill('তাসের পোকা'); b(C, 'সেভ করো').click(); until('profile text is saved', lambda: C.get_by_text('তাসের পোকা').count())

    # ---- feed: words with a picture, reactions, comments, a challenge that opens a table ----
    tab(A, 'হোম'); b(A, 'কী ভাবছ').click(); top(A).get_by_role('textbox').fill('আজ রাতে খেলা হবে, কে কে আসবি?')
    with A.expect_file_chooser() as fc: b(top(A), 'ছবি', True).click()
    fc.value.set_files({'name': 'p.jpg', 'mimeType': 'image/jpeg', 'buffer': photo()}); A.locator('.page img[src^="blob:"]').wait_for(); shot(A, 'compose'); b(top(A), 'পোস্ট করো').click()
    for p in (B, C, D): tab(p, 'হোম')
    until('post with its picture reaches the others', lambda: all(p.locator('article img[src*="/api/file/"]').first.evaluate('e=>e.complete&&e.naturalWidth>300') for p in (B, C, D))); shot(C, 'feed')
    b(B.locator('article').first, 'লাইক').click(); until('a reaction is counted at once', lambda: A.locator('article').first.get_by_text('❤️').count())
    b(C.locator('article').first, 'কমেন্ট').click(); C.get_by_label('কমেন্ট লেখো').fill('আমি আছি!'); b(top(C), 'পাঠাও', True).click(); until('comment shows under the post', lambda: top(C).get_by_text('আমি আছি!').count()); ok('the keyboard stays open after a comment', C.evaluate("document.activeElement.id") == 'cm'); back(C)
    b(A.locator('article').first, 'কমেন্ট').last.click(); row = lambda p, x: top(p).get_by_role('listitem').filter(has_text=x).last
    b(row(A, 'আমি আছি!'), 'লাইক').first.click(); until('a like on a comment is counted', lambda: b(row(A, 'আমি আছি!'), 'লাইক').first.get_attribute('aria-pressed') == 'true' and top(A).get_by_label('১ লাইক').count())
    b(row(A, 'আমি আছি!'), 'রিপ্লাই').first.click(); until('answering says to whom', lambda: top(A).get_by_text('Rakib-কে রিপ্লাই').count() == 1 and A.evaluate("document.activeElement.id") == 'cm'); A.get_by_label('কমেন্ট লেখো').fill('রাত ১০টায় আসিস'); b(top(A), 'পাঠাও', True).click()
    until('the answer stands under its comment', lambda: top(A).locator('ul ul').get_by_text('রাত ১০টায় আসিস').count()); shot(A, 'post'); back(A)
    b(C, 'নোটিফিকেশন').click(); until('the writer hears about like and answer', lambda: top(C).get_by_text('তোমার কমেন্টের রিপ্লাই দিয়েছে').count() and top(C).get_by_text('তোমার কমেন্টে লাইক দিয়েছে').count()); b(top(C), 'রিপ্লাই দিয়েছে').click(); until('and the notice leads there', lambda: top(C).locator('ul ul').get_by_text('রাত ১০টায় আসিস').count()); b(row(C, 'রাত ১০টায়'), 'রিপ্লাই').click(); C.get_by_label('কমেন্ট লেখো').fill('ওকে বস'); b(top(C), 'পাঠাও', True).click(); until('answers to answers stay in the same place', lambda: top(C).locator('ul ul li').count() == 2); shot(C, 'post_portrait'); back(C); back(C)
    until('the writer hears about it', lambda: b(A, 'নোটিফিকেশন').get_by_text('৩').count()); b(A, 'নোটিফিকেশন').click(); A.wait_for_timeout(300); shot(A, 'notes'); b(top(A), 'কমেন্ট করেছে').click(); until('a notification opens the post', lambda: top(A).get_by_text('আমি আছি!').count()); back(A); back(A)
    b(D, 'চ্যালেঞ্জ').click(); b(top(D), 'রামি').click(); shot(D, 'challenge'); b(top(D), 'পোস্ট করো').click(); until('challenge arrives', lambda: b(B, 'চ্যালেঞ্জ নাও').count()); b(B, 'চ্যালেঞ্জ নাও').click(); B.get_by_text('টেবিল কোড', exact=True).wait_for()
    until('the challenger is called to the table', lambda: D.get_by_role('status').filter(has_text='টেবিল').count()); D.get_by_role('status').get_by_role('button').click(); until('both sit at one table', lambda: B.get_by_label('Sadia', exact=True).count())
    for p in (B, D): b(p, 'মেনু').click(); b(p, 'টেবিল ছাড়ো').click(); b(p, 'টেবিল ছাড়ো').last.click()

    # ---- group chat: words, picture, voice, nickname, ban ----
    tab(A, 'ইনবক্স'); b(A, 'নতুন গ্রুপ').click(); A.get_by_label('গ্রুপের নাম').fill('তাসের আড্ডা')
    for i in range(3): top(A).get_by_role('checkbox').nth(i).click()
    b(A, 'গ্রুপ বানাও').click(); A.get_by_label('মেসেজ লেখো').wait_for()
    tab(B, 'ইনবক্স'); B.locator('.body').get_by_role('button', name='তাসের আড্ডা').click()
    A.get_by_label('মেসেজ লেখো').click(); A.keyboard.type('আজ রাতে খেলা হবে?'); b(top(A), 'পাঠাও', True).click(); ok('the keyboard stays open after sending', A.evaluate("document.activeElement.tagName") == 'TEXTAREA')
    until('group message arrives', lambda: top(B).get_by_text('আজ রাতে খেলা হবে?').count())
    B.get_by_label('মেসেজ লেখো').press_sequentially('হ', delay=30); until('typing is shown', lambda: A.get_by_text('Ayon লিখছে').count())
    b(B, 'ইমোজি').click(); b(B, '🔥').click(); B.get_by_label('মেসেজ লেখো').fill('অবশ্যই!🔥'); b(top(B), 'পাঠাও', True).click(); until('answer with an emoji arrives', lambda: A.get_by_text('অবশ্যই!🔥').count())
    with B.expect_file_chooser() as fc: b(B, 'ছবি পাঠাও').click()
    fc.value.set_files({'name': 'p.jpg', 'mimeType': 'image/jpeg', 'buffer': photo()}); until('picture arrives in the chat', lambda: top(A).locator('img[src*="/api/file/"]').evaluate('e=>e.complete&&e.naturalWidth>300'))
    b(B, 'ভয়েস রেকর্ড').click(); B.wait_for_timeout(2200); shot(B, 'record'); b(top(B), 'পাঠাও', True).click(); until('voice note arrives', lambda: b(top(A), 'চালাও').count()); b(top(A), 'চালাও').click(); until('voice note plays', lambda: b(top(A), 'থামাও').count(), 5); shot(A, 'chat')
    until('others see an unread count', lambda: C.locator('nav').get_by_role('button', name='ইনবক্স').get_by_text('৪').count())
    b(top(A), 'গ্রুপ', True).click(); b(top(A), 'Ayon').click(); b(A, 'নিকনেম').click(); A.get_by_label('নিকনেম').last.fill('বস'); b(A, 'সেভ করো').click(); until('nickname shows for the group', lambda: top(A).get_by_text('বস', exact=True).count())
    b(top(A), 'Sadia').click(); b(A, 'ব্যান করো').click(); tab(D, 'ইনবক্স'); until('a banned member loses the group', lambda: D.locator('.body').get_by_role('button', name='তাসের আড্ডা').count() == 0); shot(A, 'group'); b(A, 'ব্যান তুলে নাও').click(); back(A); back(A); back(B)

    # ---- call ----
    tab(A, 'বন্ধুরা'); A.get_by_role('listitem').filter(has_text='Ayon').get_by_label('ভয়েস কল').click()
    until('phone rings', lambda: b(B, 'কল ধরো').count()); shot(B, 'ring'); b(B, 'কল ধরো').click()
    until('call connects straight between phones', lambda: A.evaluate("[...__voice.peers.values()].some(p=>p.pc.connectionState==='connected'&&!p.relay)"), 12)
    until('talking is seen on the other side', lambda: B.evaluate("Object.values(__voice.peers).length===0&&[...__voice.peers.values()][0].meter!==undefined"), 6); shot(A, 'call')
    b(A, 'ক্যামেরা চালু করো').click(); until('camera picture arrives', lambda: B.locator('video').first.evaluate('v=>v.videoWidth>0')); shot(B, 'video')
    b(B, 'কল শেষ করো').click(); until('call ends for both', lambda: not A.locator('video').count() and not b(A, 'কল শেষ করো').count())

    # ---- table: three friends and a bot, a fourth friend watches ----
    code = new_table(A, 'কল ব্রিজ', '১'); ok('a table has a four-digit code', len(code) == 4); shot(A, 'lobby')
    b(A, 'কোড পাঠাও').first.click(); b(A.get_by_role('dialog'), 'সবাইকে বাছো').click(); shot(A, 'share'); ok('everybody can be chosen at once', b(A.get_by_role('dialog'), '৪ জনকে পাঠাও').count() == 1); b(A.get_by_role('dialog'), 'বাছাই মুছো').click(); send_code(A, 'Ayon')
    until('invite arrives', lambda: B.get_by_role('status').get_by_text('খেলতে ডাকছে').count()); B.get_by_role('status').get_by_role('button').click()
    C.locator('nav').get_by_role('button', name='তাসঘর').click(); until('table is listed in the card room', lambda: b(C, 'দেখো', True).count()); shot(C, 'cards'); ok('but nobody sits down without the code', b(C, 'বসো', True).count() == 0); b(C, 'কোড', True).click(); C.get_by_role('textbox', name='টেবিল কোড').fill('1111' if code != '১১১১' else '2222'); b(C, 'ঢোকো', True).click(); until('a wrong code is refused', lambda: C.get_by_text('এই কোডের কোনো টেবিল নেই').count()); b(C, 'কোড', True).click(); C.get_by_role('textbox', name='টেবিল কোড').fill(code); shot(C, 'code'); b(C, 'ঢোকো', True).click()
    until('three are seated', lambda: A.get_by_label('Rakib', exact=True).count() and A.get_by_label('Ayon', exact=True).count())
    b(A, 'খেলা শুরু').click(); until('everybody sees the shuffle', lambda: all(p.get_by_text('তাস ফেটানো হচ্ছে').count() for p in (A, B, C))); A.wait_for_timeout(900); shot(A, 'shuffle')
    tab(D, 'হোম'); until('live match is marked on Home', lambda: D.get_by_text('লাইভ ১').count()); shot(D, 'home'); b(D, 'তাসঘর').first.click(); b(D, 'দেখো', True).click()
    until('watcher is in', lambda: D.get_by_text('তুমি দেখছ').count()); ok('watcher has no cards in hand', D.locator('.hand').count() == 0)
    # voice: players join, watcher needs permission
    for p in (A, B): b(p, 'ভয়েস').click()
    until('table voice connects', lambda: B.evaluate("[...__voice.peers.values()].some(p=>p.pc.connectionState==='connected')"))
    ok('watcher cannot join voice alone', b(D, 'ভয়েস').count() == 0); b(D, 'কথা বলতে চাই').click()
    until('players are asked', lambda: A.get_by_text('Sadia ভয়েসে কথা বলতে চায়').count()); shot(A, 'ask'); b(A, 'দাও', True).click()
    until('watcher may speak now', lambda: b(D, 'ভয়েস').count()); b(D, 'ভয়েস').click(); until('watcher is heard by players', lambda: A.evaluate("__voice.peers.size===2&&[...__voice.peers.values()].every(p=>p.pc.connectionState==='connected')"))
    # table chat and emoji
    b(D, 'টেবিলের চ্যাট').click(); D.get_by_label('কিছু বলো').fill('দারুণ খেলা চলছে!'); D.get_by_role('complementary').get_by_role('button', name='পাঠাও').click(); ok('the keyboard stays open in table chat', D.evaluate("document.activeElement.tagName") == 'INPUT'); b(D, 'বন্ধ করো', True).click()
    until('watcher chat floats in for players', lambda: A.get_by_text('দারুণ খেলা চলছে!').count()); b(D, 'রিঅ্যাকশন').click(); b(D, '🔥').click(); until('watcher emoji arrives', lambda: B.get_by_text('🔥').count()); shot(B, 'crowd')

    # play the whole round by dragging, like a person
    played = {p: 0 for p in (A, B, C)}; end = time.time() + 240; seen = False
    while time.time() < end and not A.get_by_role('dialog', name='ম্যাচ শেষ').count():
        for p in (A, B, C):
            bid = p.locator('.sheet button[aria-label$=" কল"]:not(:disabled)')
            if bid.count():
                if p is A: shot(A, 'bid')
                bid.nth(1).click(); p.wait_for_timeout(100)
            legal = p.locator('.hand button[data-legal]')
            if legal.count():
                if not seen and p is A:
                    seen = True; ok('real match gives only an idea, no card is marked', A.locator('.hand .tip').count() == 0); shot(A, 'turn'); shot(D, 'watching'); shot(C, 'portrait')
                try: x = legal.first.evaluate("(b)=>{const r=b.getBoundingClientRect();for(let d=6;d<r.width;d+=4)if(document.elementFromPoint(r.x+d,r.y+34)?.closest('button')===b)return [r.x+d+3,r.y+34]}", timeout=800)  # cards at the ends of the fan are tilted
                except Exception: continue
                if not x: continue
                v = p.viewport_size; p.mouse.move(*x); p.mouse.down(); p.mouse.move(v['width'] / 2, v['height'] * .42, steps=4); p.mouse.up(); played[p] += 1
        A.wait_for_timeout(120)
    ok(f'full match played by dragging ({[played[p] for p in played]})', all(n == 13 for n in played.values()))
    until('winner screen comes up for players and watcher', lambda: all(p.get_by_role('dialog', name='ম্যাচ শেষ').count() for p in P)); A.wait_for_timeout(2700); shot(A, 'win'); shot(C, 'win_portrait'); shot(D, 'win_watch')
    w = next((p for p in (A, B, C) if b(p, 'ফিডে দাও').count()), None)  # a bot may be the winner
    if w: b(w, 'ফিডে দাও').click(); w.wait_for_timeout(300); shot(w, 'sharewin'); b(top(w), 'পোস্ট করো').click(); w.wait_for_timeout(500); done.append('win shared'); print('ok   win is shared to the feed')
    for p in P:
        if p is not w: b(p, 'চালিয়ে যাও').click()
    b(D, 'মেনু').click(); b(D, 'টেবিল ছাড়ো').click(); b(D, 'টেবিল ছাড়ো').last.click(); back(D); tab(D, 'বন্ধুরা'); b(D, 'লিডারবোর্ড').click(); until('leaderboard has the result', lambda: D.get_by_role('button', name='Rakib').filter(has_text='জয়').count() and D.get_by_role('button', name='Tawhid').filter(has_text='জয়').count()); shot(D, 'board')  # a bot may be the winner

    # back to the table for everybody who shared or looked around
    for p in (A, B, C):
        for _ in range(6):
            if b(p, 'মেনু').count(): break
            if p.locator('.page').count(): back(p)
            else: b(p, 'টেবিলে ফিরে যাও').click()
            p.wait_for_timeout(250)

    # ---- voice through the server when phones cannot reach each other ----
    for p in (A, B): b(p, 'ভয়েস ছাড়ো').click()
    for p in (A, B): p.evaluate('__voice.forceRelay=true')
    for p in (A, B): b(p, 'ভয়েস').click()
    until('voice falls back to the server and is heard', lambda: all(p.evaluate("[...__voice.peers.values()].some(p=>p.relay&&Date.now()-p.heard<900)") for p in (A, B)), 25)

    # ---- 29: somebody leaves in the middle, the match waits, a new player goes on from there ----
    for p in (A, B, C): b(p, 'মেনু').click(); b(p, 'টেবিল ছাড়ো').click(); b(p, 'টেবিল ছাড়ো').last.click(); p.wait_for_timeout(200)
    while A.locator('.page').count(): back(A)
    code = new_table(A, '২৯'); b(A, 'বন্ধু ডাকো').first.click(); send_code(A, 'Ayon'); B.get_by_role('status').get_by_role('button').click(); until('Ayon sits down again', lambda: A.get_by_label('Ayon', exact=True).count())
    b(A, 'খেলা শুরু').click(); until('29 is dealt', lambda: B.locator('.hand button').count() == 4, 20); shot(B, '29'); hand = B.locator('.hand button').evaluate_all('l=>l.map(e=>e.ariaLabel).sort()')
    b(B, 'মেনু').click(); b(B, 'টেবিল ছাড়ো').click(); b(B, 'টেবিল ছাড়ো').last.click()
    until('match waits and says who left', lambda: A.get_by_role('dialog', name='Ayon চলে গেছে').count()); A.wait_for_timeout(400); shot(A, 'hold'); b(A.get_by_role('dialog', name='Ayon চলে গেছে'), 'বন্ধু ডাকো').click(); send_code(A, 'Rakib'); shot(C, 'called'); C.get_by_role('status').get_by_role('button').click()
    until('the new player holds the very same cards', lambda: C.locator('.hand button').evaluate_all('l=>l.map(e=>e.ariaLabel).sort()') == hand); until('and the match goes on', lambda: A.get_by_role('dialog', name='চলে গেছে').count() == 0); shot(C, '29_portrait')
    # somebody who watches asks to play, the host says yes: same cards, the other one watches
    while D.locator('.page').count(): back(D)
    D.locator('nav').get_by_role('button', name='তাসঘর').click(); b(D, 'দেখো', True).click(); until('watching again', lambda: D.get_by_text('তুমি দেখছ').count()); mine = C.locator('.hand button').evaluate_all('l=>l.map(e=>e.ariaLabel).sort()')
    b(D, 'খেলতে চাই').click(); shot(D, 'want'); b(D.get_by_role('dialog'), 'Rakib').click(); until('the request is on its way', lambda: b(D, 'রিকোয়েস্ট গেছে').count()); ask = A.get_by_role('alertdialog', name='Sadia খেলতে চায়'); until('the host is asked', lambda: ask.get_by_text('Rakib-এর জায়গায়').count()); shot(A, 'asked'); shot(D, 'waiting'); b(ask, 'নাও').click()
    until('the watcher plays now', lambda: D.locator('.hand button').count() == len(mine)); until('and the other one watches', lambda: C.get_by_text('তুমি দেখছ').count() and C.locator('.hand').count() == 0); shot(C, 'swapped')
    b(A, 'মেনু').click(); A.get_by_role('listitem').filter(has_text='Sadia').get_by_role('button').click(); shot(A, 'menu'); A.get_by_role('listitem').filter(has_text='Sadia').get_by_role('button').click(); until('the host can remove a player', lambda: D.get_by_text('তোমাকে টেবিল থেকে সরানো হয়েছে').count()); b(A, 'বট খেলুক').click(); until('or let the bot go on', lambda: A.get_by_role('dialog', name='চলে গেছে').count() == 0)
    # the owner of the app may switch a table off
    b(A, 'মেনু').click(); b(A, 'টেবিল ছাড়ো').click(); b(A, 'টেবিল ছাড়ো').last.click()
    while D.locator('.page').count(): back(D)
    new_table(D, 'রামি')
    while A.locator('.page').count(): back(A)
    tab(A, 'হোম'); b(A, 'সেটিংস').click(); b(A, 'অ্যাডমিন প্যানেল').click(); until('owner sees running tables', lambda: b(top(A), 'বন্ধ করো', True).count()); A.wait_for_timeout(400); shot(A, 'admin'); b(top(A), 'বন্ধ করো', True).click(); until('owner closes the table', lambda: D.get_by_text('টেবিলটা বন্ধ করা হয়েছে').count())
    # what the owner closes for everybody
    while B.locator('.page').count(): back(B)
    sw = lambda p, n: top(p).get_by_role('switch', name=n).first; sw(A, 'ভিডিও কল').click(); tab(B, 'বন্ধুরা'); B.get_by_role('listitem').filter(has_text='Tawhid').get_by_role('button').first.click()
    until('video calls say that they are closed', lambda: b(B, 'ভিডিও কল').get_by_text('সাময়িকভাবে বন্ধ').count() and not b(B, 'ভয়েস কল').get_by_text('সাময়িকভাবে বন্ধ').count()); shot(B, 'closed'); b(B, 'ভিডিও কল').click(force=True); until('and do not start', lambda: B.get_by_role('status').get_by_text('ভিডিও কল সাময়িকভাবে বন্ধ আছে').count()); b(B, 'মেসেজ', True).last.click()
    sw(A, 'চ্যাট আর মেসেজ').click(); until('chat closes at once', lambda: B.get_by_text('চ্যাট সাময়িকভাবে বন্ধ আছে').count() and B.get_by_label('মেসেজ লেখো').count() == 0); shot(B, 'chatoff'); shot(A, 'switches'); sw(A, 'চ্যাট আর মেসেজ').click(); sw(A, 'ভিডিও কল').click(); until('and opens again', lambda: B.get_by_label('মেসেজ লেখো').count()); back(A)
    # what people close for themselves, and sharing the app
    while B.locator('.page').count(): back(B)
    tab(B, 'হোম'); b(B, 'সেটিংস').click(); B.evaluate("()=>{navigator.share=async x=>{window.shared=x.text}}"); b(B, 'অ্যাপ শেয়ার করো').click(); until('the app can be shared', lambda: '/get' in B.evaluate('window.shared||""')); sw(B, 'ভয়েস কল নেব').click(); shot(B, 'settings'); tab_back = [back(A) for _ in range(A.locator('.page').count())]; tab(A, 'বন্ধুরা')
    until('friends see that calls are off', lambda: A.get_by_role('listitem').filter(has_text='Ayon').get_by_label('Ayon কল বন্ধ রেখেছে').count()); sw(B, 'ভয়েস কল নেব').click(); until('and on again', lambda: A.get_by_role('listitem').filter(has_text='Ayon').get_by_label('ভয়েস কল').count())
    while B.locator('.page').count(): back(B)
    tab(B, 'হোম'); b(B, 'সেটিংস').click(); ok('nobody else has the admin panel', b(B, 'অ্যাডমিন প্যানেল').count() == 0); back(B)

    # ---- every page on every size of phone, upright and on its side ----
    bad = []
    while C.locator('.page').count(): back(C)
    def look(name): C.wait_for_timeout(260); x = C.evaluate(WIDE); (bad.append((size, name, x)) if x else None)
    for size in ((320, 568), (360, 740), (393, 852), (412, 915), (480, 1040), (800, 1200), (640, 320), (740, 360), (915, 412)):
        C.set_viewport_size({'width': size[0], 'height': size[1]}); tab(C, 'হোম'); look('home'); shot(C, f'home_{size[0]}') if size[0] in (320, 740) else None
        for label, name in (('সেটিংস', 'settings'), ('নোটিফিকেশন', 'notes'), ('মানুষ খোঁজো', 'find'), ('চ্যালেঞ্জ', 'challenge'), ('জয়', 'win')): b(C, label, True).click(); C.wait_for_timeout(200); look(name); back(C)
        C.locator('nav').get_by_role('button', name='তাসঘর').click(); C.wait_for_timeout(150); look('cards'); shot(C, f'cards_{size[0]}') if size[0] in (320, 740) else None; b(top(C), 'টেবিল কোড বানাও').click(); C.wait_for_timeout(260); look('pick'); b(C, 'বন্ধ করো').click(); b(top(C), 'ম্যারেজ', True).click(); look('game'); b(top(C), 'টেবিল কোড বানাও').click(); look('new table'); b(C, 'বন্ধ করো').click(); b(top(C), 'বটের সাথে প্র্যাকটিস').click(); look('practice'); b(C, 'বন্ধ করো').click(); back(C); b(top(C), 'তাস খেলার সেটিংস').click(); look('card settings'); back(C); back(C)
        tab(C, 'বন্ধুরা'); look('friends'); b(C, 'লিডারবোর্ড').click(); C.wait_for_timeout(200); look('board'); C.get_by_role('button', name='বন্ধুরা', exact=True).first.click(); C.get_by_role('listitem').first.get_by_role('button').first.click(); C.wait_for_timeout(200); look('person'); b(C, 'বন্ধ করো').click()
        tab(C, 'ইনবক্স'); look('inbox'); C.locator('.body').get_by_role('button', name='তাসের আড্ডা').click(); look('chat'); shot(C, f'chat_{size[0]}') if size[0] in (320, 740) else None; b(top(C), 'গ্রুপ', True).click(); look('group'); back(C); back(C); tab(C, 'প্রোফাইল'); look('me')
    for x in bad: print('BAD', x)
    ok('nothing sticks out on nine screen sizes', not bad)

    # ---- Dead Zone: the files, the square with every panel on three screens, then two people in a room and a real match ----
    SIZES = ((640, 320), (740, 360), (915, 412)); wide = {'width': 740, 'height': 360}; dz = lambda p: p.locator('[data-dz]').first; phase = lambda p, *l: p.wait_for_function('l=>l.includes(window.__dz?.hud.phase)', arg=list(l), timeout=120000, polling=400)
    for p in (B, C): p.evaluate("localStorage.setItem('dz-settings',JSON.stringify({picked:true,preset:'low',own:{dots:.5,view:150}}))"); p.set_default_timeout(120000)
    C.set_viewport_size({'width': 390, 'height': 844}); tab(C, 'হোম'); b(C, 'ডেড জোন').first.click(); b(C, 'নামানো শুরু').wait_for(); C.locator('[data-spark]').first.wait_for(state='detached'); look('dz files'); shot(C, 'dz_files'); ok('the first poster is the cover, upright', C.locator('[data-pic=cover]').count() == 1); b(C, 'নামানো শুরু').click(); b(C, 'ঘুরিয়ে দাও').wait_for(timeout=120000); ok('the files of Dead Zone arrive'); more = []; C.route('**/dz/**', lambda r: r.fallback() if r.request.url.endswith('/list9.json') or '/songs/' in r.request.url else (more.append(r.request.url), r.abort())); shot(C, 'dz_turn')
    def arrange(p, wide, where=''):
        """The button editor: what is moved is a draft until Save is pressed; ends in the editor with everything saved."""
        aim = p.locator('div[role=button][aria-label="নিশানা"]'); saved = lambda: p.evaluate("(s=>s.layouts?.[s.slot??0]?.aim??null)(JSON.parse(localStorage.getItem('dz-settings')))"); place = lambda: (round(aim.bounding_box()['x']), round(aim.bounding_box()['y'])); panel = p.get_by_role('group', name='বোতাম সাজানো'); W, H = wide, p.viewport_size['height']
        def pull(q, x, y): r = q.bounding_box(); p.mouse.move(r['x'] + min(r['width'] / 2, 60), r['y'] + r['height'] / 2); p.mouse.down(); p.mouse.move(x, y, steps=5); d = float(panel.evaluate('e=>getComputedStyle(e).opacity')); p.wait_for_timeout(260); d = float(panel.evaluate('e=>getComputedStyle(e).opacity')); p.mouse.up(); p.wait_for_timeout(260); return d
        unfold = lambda: (b(panel, 'খোলো').click(), p.wait_for_timeout(260)) if b(panel, 'খোলো').count() else None  # on a small screen it folds by itself when there is no free place
        again = lambda: (p.get_by_role('tab', name='বোতাম সাজাও').click(), p.wait_for_timeout(200)); before, kept = place(), saved()
        clear = pull(aim, W * .5, H * .62); ok(f'the panel is nearly gone while a button is dragged ({wide}{where})', clear < .12); a, q = aim.bounding_box(), panel.bounding_box(); ok(f'the panel leaves the chosen button free ({wide}{where})', a['x'] + a['width'] <= q['x'] + 1 or q['x'] + q['width'] <= a['x'] + 1 or a['y'] + a['height'] <= q['y'] + 1 or q['y'] + q['height'] <= a['y'] + 1); moved = place(); ok(f'the button moved, and nothing is saved yet ({wide}{where})', abs(moved[0] - before[0]) > 40 and saved() == kept)
        p.evaluate('onShellBack()'); ask = p.get_by_role('dialog', name='সাজানোটা সেভ করোনি'); ask.wait_for(); shot(p, f'dz_ask_{wide}{where}'); p.evaluate('onShellBack()'); ok(f'the back key again: keep on editing ({wide}{where})', ask.count() == 0 and place() == moved); p.evaluate('onShellBack()'); b(ask, 'সেভ কোরো না').click(); ok(f'leaves without saving ({wide}{where})', p.get_by_role('tab').count() > 0 and saved() == kept); again(); ok(f'the button is at its old place ({wide}{where})', place() == before)
        pull(aim, W * .5, H * .62); b(panel, 'আগেরটা').click(); ok(f'undo works on the draft ({wide}{where})', place() == before); pull(aim, W * .5, H * .62); unfold(); p.get_by_role('radio', name='সাজানো ২').evaluate('e=>e.click()'); b(ask, 'সাজাতে থাকো').click(); ok(f'another layout asks first ({wide}{where})', place() == moved and not p.evaluate("JSON.parse(localStorage.getItem('dz-settings')).slot")); b(panel, 'সেভ করো').click(); ok(f'it says that it is saved ({wide}{where})', b(panel, 'সেভ হয়েছে').count() == 1 and saved() is not None and abs(saved()['x'] - .5) < .02); shot(p, f'dz_saved_{wide}{where}'); p.evaluate('onShellBack()'); p.wait_for_timeout(200); ok(f'leaves at once when all is saved ({wide}{where})', p.get_by_role('tab').count() > 0); again(); ok(f'the button is at its new place ({wide}{where})', place() == moved)
        unfold(); pull(b(panel, 'প্যানেল সরাও'), W * .8, H * .9); was = panel.bounding_box(); ok(f'the panel stays on the screen ({wide}{where})', was['x'] >= 0 and was['y'] >= 0 and was['x'] + was['width'] <= W and was['y'] + was['height'] <= H); unfold(); b(panel, 'ছোট করো').click(); p.wait_for_timeout(260); ok(f'a small bar with Save, Undo and Open ({wide}{where})', panel.bounding_box()['height'] < 110 and b(panel, 'সেভ করো').is_visible() and b(panel, 'আগেরটা').is_visible() and b(panel, 'খোলো').is_visible()); was = panel.bounding_box(); shot(p, f'dz_bar_{wide}{where}'); p.evaluate('onShellBack()'); again(); now = panel.bounding_box(); ok(f'the panel remembers its place ({wide}{where})', abs(now['x'] - was['x']) < 3 and abs(now['y'] - was['y']) < 3 and now['height'] < 110)
        unfold(); b(panel, 'নতুন করে').evaluate('e=>e.click()'); b(panel, 'সেভ করো').click(); ok(f'the first arrangement is back ({wide}{where})', place() == before); p.evaluate("localStorage.removeItem('dz-editor')")
    for size in SIZES:
        C.set_viewport_size({'width': size[0], 'height': size[1]}); C.wait_for_timeout(700); look('dz square'); shot(C, f'dz_{size[0]}')
        for name in ('চরিত্র', 'জামা', 'অস্ত্র', 'প্রোফাইল', 'একা খেলো', 'কাস্টম রুম'): b(C, name, True).first.click(); C.wait_for_timeout(350); look('dz ' + name); shot(C, f'dz_{size[0]}_{name}') if size[0] == 740 else None; C.locator('[data-dz] [role=dialog]').last.get_by_role('button', name='ফিরে যাও').first.click()
        b(C, 'সেটিংস').first.click()
        for name in ('কন্ট্রোল', 'সেন্সিটিভিটি', 'সাউন্ড'): C.get_by_role('tab', name=name).click(); C.wait_for_timeout(120); look('dz ' + name)
        C.get_by_role('tab', name='বোতাম সাজাও').click(); C.wait_for_timeout(250); shot(C, f'dz_edit_{size[0]}'); arrange(C, size[0]); C.evaluate('onShellBack()'); C.wait_for_timeout(250); ok('from the editor to the settings', C.get_by_role('tab').count() > 0); C.evaluate('onShellBack()'); C.wait_for_timeout(250); ok(f'the back button closes the panels at {size[0]}', C.get_by_role('tab').count() == 0 and dz(C).is_visible())
        b(C, 'লেভেলের রাস্তা').first.click(); C.wait_for_timeout(500); look('dz road'); shot(C, f'dz_{size[0]}_road'); C.locator('[data-dz] [role=dialog]').last.get_by_role('button', name='ফিরে যাও').first.click()
        b(C, 'ইমোট').first.click(); C.wait_for_timeout(400); look('dz wheel'); b(C, 'চাকা সাজাও').click(); C.wait_for_timeout(300); look('dz wheel, filling it'); shot(C, f'dz_{size[0]}_wheel'); b(C, 'ফিরে যাও').last.click(); C.wait_for_timeout(200)
    for x in bad: print('BAD', x)
    ok('nothing sticks out in Dead Zone', not bad)
    b(C, 'প্রোফাইল', True).first.click(); C.wait_for_timeout(400); b(C, 'প্রোফাইল সাজাও').click(); C.wait_for_timeout(300); C.locator('[data-dz] [role=dialog]').last.locator('input, textarea').last.fill('নদীপুরের পোলা'); C.locator('[data-dz] [role=dialog]').last.get_by_role('button', name='সেভ করো').click(); until('the profile he arranged is kept', lambda: C.evaluate("JSON.parse(localStorage.getItem('dz-me')||'null')?.face?.line") == 'নদীপুরের পোলা'); C.wait_for_timeout(300); shot(C, 'dz_face')
    while C.locator('[data-dz] [role=dialog]').count(): C.locator('[data-dz] [role=dialog]').last.get_by_role('button', name='ফিরে যাও').first.click(); C.wait_for_timeout(250)
    b(C, 'অস্ত্র', True).first.click(); C.wait_for_timeout(300); C.locator('[data-dz] [role=dialog]').last.get_by_role('button', name='ফিরে যাও').first.click(); b(C, 'জামা', True).first.click(); C.get_by_role('radio', name='নিচের জামা').click(); C.locator('[data-dz] [role=dialog]').last.get_by_role('button', name='লুঙ্গি').first.click(); C.wait_for_timeout(200); C.locator('[data-dz] [role=dialog]').last.get_by_role('button', name='সেভ করো').click()
    until('clothes are kept', lambda: C.evaluate("JSON.parse(localStorage.getItem('dz-me')||'null')?.style.low") == '#lungi')
    b(C, 'কাস্টম রুম').first.click(); m = C.locator('[data-dz] [role=dialog]').last; m.get_by_role('radio', name='সবাই মিলে').click(); b(m, 'ক্লাসিক').click(); m.get_by_role('switch').first.click(); b(m, 'রুম বানাও').click(); b(C, 'রুম কোড').wait_for(); code = ''.join(str('০১২৩৪৫৬৭৮৯'.index(x)) for x in b(C, 'রুম কোড').inner_text() if x in '০১২৩৪৫৬৭৮৯')
    B.set_viewport_size(wide); tab(B, 'হোম'); b(B, 'ডেড জোন').first.click(); b(B, 'নামানো শুরু').click(); b(B, 'ডাকো').wait_for(timeout=120000); b(B, 'ডাকো').click(); b(B, 'রুমে ঢোকো').click(); B.get_by_role('dialog').last.locator('input').fill(code); b(B.get_by_role('dialog').last, 'ঢোকো', True).click(); b(B, 'রেডি হও').wait_for(); b(B, 'রেডি হও').click(); C.wait_for_timeout(500); shot(C, 'dz_room'); b(dz(C), 'শুরু করো').last.click()
    for p in (C, B): phase(p, 'wait', 'ship', 'sky', 'play')
    ok('both are in the match')
    for p in (C, B): phase(p, 'ship', 'sky', 'play'); q = b(p, 'বাদ দাও'); q.dispatch_event('pointerdown') if q.count() else None
    for p in (C, B): phase(p, 'play')
    ok('both jump out of the ship'); C.wait_for_timeout(1500); shot(C, 'dz_fall'); b(B, 'চ্যাট').first.dispatch_event('pointerdown'); B.wait_for_timeout(300); b(B, 'চলো!').first.dispatch_event('pointerdown') if b(B, 'চলো!').count() else None
    seen = C.evaluate("(()=>{const g=__dz,c=g.gl.getContext();g.gl.setRenderTarget(null);g.gl.render(g.scene,g.cam);const W=c.drawingBufferWidth,H=c.drawingBufferHeight,p=new Uint8Array(W*H*4);c.readPixels(0,0,W,H,c.RGBA,c.UNSIGNED_BYTE,p);let k=0;for(let i=0;i<p.length;i+=4)if((p[i]===p[i+1]&&p[i+1]===p[i+2])||p[i]+p[i+1]+p[i+2]<18)k++;return k/(W*H)})()"); ok('the town is really painted', seen < .3)
    until('they see each other', lambda: C.evaluate("[...__dz.men.values()].some(m=>m!==__dz.me&&!m.bot&&m.kind==='man'&&m.buf.length>0&&!m.dead)"), 20)
    at = C.evaluate('[__dz.me.b.x,__dz.me.b.z]')
    for _ in range(30):  # B glides over to C, an emote is told to everybody within 120 metres
        if B.evaluate("([x,z])=>{const b=__dz.me.b,d=Math.hypot(x-b.x,z-b.z);if(d<12)return true;const k=Math.min(1,30/d);b.x+=(x-b.x)*k;b.z+=(z-b.z)*k;b.y=Math.max(b.y,__dz.w.floor(b.x,90,b.z,.3,.1).y+14);return false}", at): break
        B.wait_for_timeout(2500)
    for p in (B, C): p.evaluate("(()=>{const g=__dz,b=g.me.b;if(g.hud.fall||g.hud.chute)b.y=g.w.floor(b.x,b.y,b.z,.3,.1).y+.6})()")  # the last metres take minutes on a machine without graphics
    until('he stands on the ground', lambda: C.evaluate('!__dz.hud.fall&&!__dz.hud.chute&&__dz.me.b.ground'), 400); b(C, 'ইমোট').first.dispatch_event('pointerdown'); C.wait_for_timeout(400); shot(C, 'dz_wheel_match'); C.get_by_role('button', name='হাসি').first.click(); until('he laughs', lambda: C.evaluate("__dz.me.fig?.showing") == 'laugh', 60); until('the other phone is told at once', lambda: B.evaluate("[...__dz.men.values()].some(m=>m!==__dz.me&&!m.bot&&m.spoke>0)"), 60); shot(C, 'dz_laugh'); C.evaluate("__dz.input.held.add('KeyW');__dz.input.keys()"); until('a step ends it', lambda: C.evaluate("__dz.me.fig?.showing") == '', 60); C.evaluate("__dz.input.held.clear();__dz.input.keys()")
    tab(A, 'বন্ধুরা'); A.get_by_role('listitem').filter(has_text='Rakib').get_by_role('button', name='মেসেজ').first.click(); A.wait_for_timeout(500); b(top(A), 'ভয়েস কল').click(); bar = C.get_by_role('dialog', name='ভয়েস কল'); bar.wait_for(); C.wait_for_timeout(300); shot(C, 'dz_call'); ok('a call in the match is only a small bar', bar.locator('> div').bounding_box()['height'] < 70)
    b(bar, 'ধরো').click(); until('the call runs while the match goes on', lambda: b(bar, 'মাইক').count() and C.evaluate('__dz.hud.phase') == 'play'); b(bar, 'কল শেষ').click(); bar.wait_for(state='detached'); back(A)
    b(B, 'সেটিংস').first.dispatch_event('pointerdown'); B.get_by_role('tab', name='বোতাম সাজাও').click(); B.wait_for_timeout(300); arrange(B, 740, ' in a match'); B.evaluate('onShellBack()'); B.wait_for_timeout(200); b(B, 'বের হও').evaluate('e=>e.click()'); b(B, 'বের হও').last.evaluate('e=>setTimeout(()=>e.click())'); C.get_by_text('বিজয়!').wait_for(timeout=30000); C.wait_for_timeout(2500); shot(C, 'dz_won'); ok('the winner is shown with what he earned', '+' in C.locator('[data-dz]').first.inner_text()); b(C, 'লবিতে যাও').click()
    gift = lambda p: p.get_by_role('dialog', name='অভিনন্দন!'); gift(C).wait_for(); C.wait_for_timeout(2500); shot(C, 'dz_gift'); ok('a new level is congratulated after the match', gift(C).is_visible())
    for p in (C, B):
        for _ in range(9):
            if gift(p).count(): b(gift(p), 'ঠিক আছে').click(); p.wait_for_timeout(500)
    b(C, 'রুম কোড').wait_for()
    until('the server knows that he has seen it', lambda: C.evaluate("JSON.parse(localStorage.getItem('dz-me')).shown") > 1)
    b(C, 'প্রোফাইল', True).first.click(); C.wait_for_timeout(600); shot(C, 'dz_profile'); C.get_by_text('আগের ম্যাচ').click(); until('the win is in the profile', lambda: C.locator('[data-dz] [role=dialog]').last.get_by_text('ক্লাসিক').count()); C.locator('[data-dz] [role=dialog]').last.get_by_role('button', name='ফিরে যাও').first.click()
    for p in (C, B):
        if b(p, 'বের হও').count(): b(p, 'বের হও').first.click(); p.wait_for_timeout(300)
        b(dz(p), 'ফিরে যাও').first.click(); p.wait_for_timeout(300); p.set_viewport_size({'width': 390, 'height': 844})
    until('back on the home page', lambda: all(p.locator('nav').is_visible() for p in (B, C))); C.set_viewport_size(wide); C.wait_for_timeout(300); b(C, 'ডেড জোন').first.click(); b(C, 'ডাকো').wait_for(); C.wait_for_timeout(1500); ok('no present is shown twice', not gift(C).count()); b(dz(C), 'ফিরে যাও').first.click(); C.set_viewport_size({'width': 390, 'height': 844}); until('home again', lambda: C.locator('nav').is_visible()); C.unroute('**/dz/**'); more = [u for u in more if '/songs/' not in u]; ok(f'after the download the game needs no more files, the three songs come by themselves {more[:3]}', not more)  # it only looks whether the list of files has changed
    for p in (B, C): p.set_default_timeout(12000)

    # ---- settings: language, looks, reload keeps you logged in ----
    tab(C, 'প্রোফাইল'); b(C, 'সেটিংস').click(); b(C, 'এমারেল্ড').click(); b(C, 'English').click(); C.get_by_role('heading', name='Settings').wait_for(); ok('language switches at once')
    ok('no Bangla left in the English settings', not C.evaluate("/[\\u0980-\\u09FF]/.test(document.querySelector('.page').innerText.replace('বাংলা',''))")); C.reload(); C.locator('nav').wait_for()
    ok('language, theme and login survive a restart', C.evaluate("document.documentElement.dataset.theme") == 'emerald'); C.wait_for_timeout(500); shot(C, 'english')
    ok('no Bangla left on the English home', not C.evaluate("[...document.querySelectorAll('header,nav,section')].some(e=>/[\\u0980-\\u09FF]/.test(e.innerText))"))
    A.context.set_offline(True); A.evaluate("fetch('/x').catch(()=>{})"); A.wait_for_timeout(500); A.context.set_offline(False); until('still connected after a network blip', lambda: not A.get_by_text('ইন্টারনেট নেই').count(), 25)
    errors = [e for e in errors if 'ERR_INTERNET_DISCONNECTED' not in e]  # we switched the internet off ourselves
    ok(f'no errors in any of the four apps {errors}', not errors); br.close()
print(f'\nALL {len(done)} CHECKS PASSED')
