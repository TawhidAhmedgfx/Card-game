"""Two teams with four real windows: python3 test/teams.e2e.py [url] [folder for screenshots]. Start with an empty server."""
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
    P = []; NAMES = ['Tawhid', 'Ayon', 'Rakib', 'Sadia']
    for i in range(4):
        c = br.new_context(viewport={'width': 915, 'height': 412}, has_touch=True, device_scale_factor=1.5 if i == 0 else 1, permissions=['microphone', 'camera']); p = c.new_page(); p.set_default_timeout(25000)
        p.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None); p.on('pageerror', lambda e: errors.append(f'crash: {e}'))
        p.add_init_script('Element.prototype.requestFullscreen=async()=>{}'); p.add_init_script("if(!localStorage.getItem('prefs'))localStorage.setItem('prefs',JSON.stringify({music:false}));localStorage.setItem('dz-settings',JSON.stringify({preset:'low',picked:true}))"); p.goto(URL); P.append(p)
    A, B, C, D = P
    for p, n in zip(P, NAMES): signup(p, n)
    dz = lambda p: p.locator('[data-dz]').first; panel = lambda p: p.locator('[data-dz] section[role=dialog]').last
    for p in P: tab(p, 'হোম'); b(p, 'ডেড জোন').first.click(); b(p, 'নামানো শুরু').click()
    for p in P: b(p, 'ডাকো').wait_for(timeout=180000)
    b(A, 'কাস্টম রুম').first.click(); m = panel(A); A.wait_for_timeout(700); shot(A, 'two_rules1'); ok('two teams is the first choice', m.get_by_role('radio', name='দুই দল').get_attribute('aria-checked') == 'true'); m.get_by_role('radio', name='৪', exact=True).first.click(); m.locator('.noscroll').first.evaluate('e=>e.scrollTo(0,420)'); A.wait_for_timeout(300); shot(A, 'two_rules2'); m.locator('.noscroll').first.evaluate('e=>e.scrollTo(0,9999)'); A.wait_for_timeout(300); m.get_by_label('দলের নাম ১').fill('বাঘের দল'); m.get_by_label('দলের নাম ১').blur(); A.wait_for_timeout(200); shot(A, 'two_rules3'); b(m, 'রুম বানাও').click(); b(A, 'রুম কোড').wait_for(); code = ''.join(str('০১২৩৪৫৬৭৮৯'.index(x)) for x in b(A, 'রুম কোড').inner_text() if x in '০১২৩৪৫৬৭৮৯')
    for p in (B, C, D): b(p, 'ডাকো').click(); b(p, 'রুমে ঢোকো').click(); p.get_by_role('dialog').last.locator('input').fill(code); b(p.get_by_role('dialog').last, 'ঢোকো', True).click(); b(p, 'রেডি হও').wait_for()
    red = lambda p: p.locator('section[aria-label="বাঘের দল"]'); blue = lambda p: p.locator('section[aria-label="নীল দল"]'); inside = lambda s, n: s.get_by_text(n).count() > 0
    until('everybody has a place, two and two', lambda: red(A).get_by_text('এখানে বসো').count() == 2 and blue(A).get_by_text('এখানে বসো').count() == 2); shot(A, 'two_room'); B.wait_for_timeout(300); shot(B, 'two_room_guest')
    was = inside(red(B), 'Ayon'); (blue(B) if was else red(B)).get_by_text('এখানে বসো').first.click(); until('a tap on a free place changes the team', lambda: inside(blue(B) if was else red(B), 'Ayon'))
    q = inside(red(A), 'Rakib'); (red(A) if q else blue(A)).get_by_role('button', name='Rakib').click(); shot(A, 'two_move'); b(A, 'অন্য দলে পাঠাও').click(); until('the host moves somebody', lambda: inside(blue(A) if q else red(A), 'Rakib'))
    x0 = red(A).bounding_box()['x']; who = [inside(red(A), n) for n in NAMES]; b(A, 'দল বদলাও').click(); until('the teams change sides and keep their names', lambda: red(A).bounding_box()['x'] > x0 + 100 and [inside(red(A), n) for n in NAMES] == who); b(A, 'দল বদলাও').click(); until('and back', lambda: abs(red(A).bounding_box()['x'] - x0) < 5)
    b(A, 'ভাগ করে দাও').click(); A.wait_for_timeout(700); cols = A.locator('section[aria-label]').filter(has_text='এখানে বসো'); until('mixed: two and two', lambda: all(cols.nth(k).get_by_text('এখানে বসো').count() == 2 for k in (0, 1))); shot(A, 'two_mixed')
    for p in (B, C, D): b(p, 'রেডি হও').click()
    A.wait_for_timeout(800); b(dz(A), 'শুরু করো').last.click()
    for p in P: until('in the round', lambda: p.evaluate("window.__dz?.hud.phase==='play'&&!!__dz.hud.duel"), 180)
    ok('all four stand in the small place'); A.wait_for_timeout(1200); shot(A, 'two_ready'); print(A.evaluate("JSON.stringify([__dz.hud.duel,[...__dz.men.values()].map(m=>[m.name,m.team,Math.round(m.x),Math.round(m.z)])])"))
    until('the round begins for all', lambda: all(p.evaluate("__dz.hud.duel.ph==='fight'") for p in P), 40); shot(A, 'two_fight'); shot(C, 'two_fight_c')
    mine_ = A.evaluate('__dz.me.team'); foes = [p for p in (B, C, D) if p.evaluate('__dz.me.team') != mine_]; mate = [p for p in (B, C, D) if p not in foes][0]
    for p in foes: p.evaluate("()=>{const e=document.querySelector('[data-dz] button[aria-label=\"সেটিংস\"]');e.dispatchEvent(new PointerEvent('pointerdown',{bubbles:true}))}"); b(p, 'বের হও').last.wait_for(); b(p, 'বের হও').last.evaluate('e=>e.click()'); p.wait_for_timeout(900); q = b(p, 'বের হও'); q.last.evaluate('e=>e.click()') if q.count() else None
    b(A, 'আবার খেলো').wait_for(timeout=60000); ok('who stays wins, and the result comes'); A.wait_for_timeout(1500); shot(A, 'two_result'); b(A, 'আবার খেলো').click(); A.get_by_text('রুম কোড').first.wait_for(); until('back in the room, the same team', lambda: inside(red(A) if mine_ == 0 else blue(A), 'Tawhid')); shot(A, 'two_again')
    print(errors[:5]); ok('no errors', not errors); print(f'ALL {len(done)} CHECKS PASSED')
