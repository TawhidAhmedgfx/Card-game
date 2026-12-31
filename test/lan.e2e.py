"""Playing by hotspot with real windows and no server at all: npx vite build && node test/lan/phones.mjs 8790 & python3 test/lan.e2e.py [folder for screenshots] [cards|zone|all]"""
import json, sys, time, urllib.request
from playwright.sync_api import sync_playwright
URL, OUT, WHAT = 'http://localhost:8790', sys.argv[1] if len(sys.argv) > 1 else None, sys.argv[2] if len(sys.argv) > 2 else 'all'
errors, done, P = [], [], []
def ok(name, cond=True): assert cond, name; done.append(name); print('ok  ', name, flush=True)
def until(name, f, secs=15):
    end = time.time() + secs
    while time.time() < end:
        try:
            if f(): return ok(name)
        except Exception: pass
        P[0].wait_for_timeout(150)
    for i, p in enumerate(P): p.screenshot(path=f'/tmp/fail{i}.png')
    print(errors[:6]); raise AssertionError(name)
def shot(p, name): OUT and (p.wait_for_timeout(420), p.screenshot(path=f'{OUT}/{name}.png'))
def b(p, name, exact=False): return p.get_by_role('button', name=name, exact=exact)
def phone(name, what, *a): return urllib.request.urlopen(urllib.request.Request(f'{URL}/shell/{name}/{what}', json.dumps(a).encode())).read().decode()
def away(p, on): p.evaluate(f"onShellActive({'false' if on else 'true'})")
PIC = """()=>{const c=document.createElement('canvas');c.width=c.height=112;const g=c.getContext('2d');g.fillStyle='#2b7fe0';g.fillRect(0,0,112,112);g.fillStyle='#ffd23f';g.beginPath();g.arc(56,60,30,0,7);g.fill();const m=document.createElement('canvas');m.width=m.height=56;m.getContext('2d').drawImage(c,0,0,56,56);localStorage.setItem('me-card',JSON.stringify({id:'u-tawhid',key:'k'.repeat(24),name:'Tawhid',color:1,pic:c.toDataURL('image/webp',.8),mini:m.toDataURL('image/webp',.6),av:1,style:null,lv:7}))}"""
def play(p):
    """one step of a person at the table: answers a question, or plays a card"""
    bid = p.locator('.sheet button[aria-label$=" কল"]:not(:disabled)')
    if bid.count(): bid.nth(1).click(); p.wait_for_timeout(80); return True
    q = p.locator('.hand button[data-legal]')
    if not q.count(): return False
    r = q.first.bounding_box()
    if not r: return False
    p.mouse.move(r['x'] + 14, r['y'] + 40); p.mouse.down(); p.mouse.move(r['x'] + 14, r['y'] - 60, steps=3); p.mouse.move(p.viewport_size['width'] / 2, p.viewport_size['height'] * .42, steps=4); p.mouse.up(); p.wait_for_timeout(120); return True

with sync_playwright() as pw:
    br = pw.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'])
    NAMES = ['Tawhid', 'Ayon', 'Rakib', 'Sadia']
    def window(name, w, h):
        c = br.new_context(viewport={'width': w, 'height': h}, has_touch=True, device_scale_factor=2 if name == 'Tawhid' and OUT else 1); p = c.new_page(); p.set_default_timeout(25000); p.asked = []
        def net(r):   # the internet is off. Only the phone of the host has fetched the game before
            u = r.request.url
            if 'localhost' in u: return r.continue_()
            if name == 'Tawhid' and '/dz/' in u: return r.fulfill(path='dist' + u.split('.dev')[1].split('?')[0], headers={'access-control-allow-origin': '*'})
            p.asked.append(u); r.abort()
        c.route('**/*', net)
        p.on('console', lambda m: errors.append(f'{name}: {m.text}') if m.type == 'error' and 'ERR_FAILED' not in m.text and '404' not in m.text and 'k=0000' not in m.text else None); p.on('pageerror', lambda e: errors.append(f'crash {name}: {e}'))
        p.add_init_script('Element.prototype.requestFullscreen=async()=>{}'); p.add_init_script(f"{{const r=new XMLHttpRequest();r.open('GET','{URL}/js/{name}',false);r.send();(0,eval)(r.responseText)}}"); p.add_init_script("if(!localStorage.getItem('prefs'))localStorage.setItem('prefs',JSON.stringify({music:false}));localStorage.setItem('dz-settings',JSON.stringify({preset:'low',picked:true,own:{dots:.3,view:120,fps:15}}))")
        if name == 'Tawhid': p.add_init_script(f"if(!localStorage.getItem('me-card'))({PIC})()")
        p.goto(URL); P.append(p); return p
    try:
        size = (412, 915) if WHAT != 'zone' else (915, 412)
        if WHAT == 'zone': NAMES = ['Tawhid', 'Ayon']   # two towns are enough for one processor: with three each picture takes seconds. Four phones: test/lan/steps.mjs
        A, B, *CD = [window(n, *size) for n in NAMES]; C, D = CD or (B, B)
        b(A, 'হটস্পটে খেলো').wait_for(); shot(A, 'lan_login'); ok('the button is there without internet and without an account')
        for p, n in list(zip(P, NAMES))[1:]: b(p, 'হটস্পটে খেলো').click(); p.get_by_label('তোমার নাম').fill(n); p == B and shot(B, 'lan_name'); b(p, 'ঢোকো').click(); b(p, 'আমি রুম বানাবো').wait_for()
        b(A, 'হটস্পটে খেলো').click(); b(A, 'আমি রুম বানাবো').wait_for(); shot(A, 'lan_start')
        ok('no name is asked when the phone knows me', A.get_by_text('Tawhid').count() > 0)
        def host(game):
            phone('Tawhid', 'net', False); b(A, 'আমি রুম বানাবো').click(); A.get_by_role('radio', name=game, exact=True).click(); until('without a hotspot no room', lambda: b(A, 'রুম খোলো').is_disabled(), 8); shot(A, 'lan_host0'); b(A, 'হটস্পট সেটিংস').click(); ok('the settings of the hotspot open', json.loads(phone('Tawhid', 'state'))['asked'] == 'hotspot'); phone('Tawhid', 'net', True); until('it sees the hotspot', lambda: not b(A, 'রুম খোলো').is_disabled(), 8); shot(A, 'lan_host1'); b(A, 'রুম খোলো').click(); b(A, 'কে কে আছে').or_(b(A, 'নামানো শুরু')).first.wait_for()
        def code(): b(A, 'কে কে আছে').first.click(); d = A.get_by_role('dialog', name='কে কে আছে'); d.wait_for(); shot(A, 'lan_sheet'); t = d.locator('p.text-5xl').inner_text(); b(d, 'বন্ধ করো', True).first.click(); d.wait_for(state='detached'); return t
        def enter(p, c, hand=False):
            b(p, 'রুম খোঁজো').click(); l = p.locator('li button', has_text='Tawhid'); l.wait_for(); p is B and shot(B, 'lan_seek')
            if hand: b(p, 'ঠিকানা লিখে').click(); d = p.get_by_role('dialog', name='ঠিকানা লিখে'); port = p.evaluate("rooms=>0", 0); d.get_by_label('হোস্টের ঠিকানা').fill('192.168.43.1:' + door[0])
            else: l.click(); d = p.get_by_role('dialog', name='৪ সংখ্যার কোড')
            d.get_by_label('৪ সংখ্যার কোড').fill(c); p is B and shot(B, 'lan_code'); b(d, 'ঢোকো').click()
        door = ['']
        if WHAT in ('all', 'cards'):
            host('কল ব্রিজ'); shot(A, 'lan_table0'); k = code(); b(A, 'কে কে আছে').first.click(); door[0] = A.get_by_role('dialog').locator('p.tabular-nums').inner_text().split(':')[-1].strip(); b(A.get_by_role('dialog'), 'বন্ধ করো', True).first.click()
            enter(B, '0000'); until('a wrong code is refused', lambda: B.get_by_text('কোড মিলছে না').count()); d = B.get_by_role('dialog', name='৪ সংখ্যার কোড'); (d.get_by_label('৪ সংখ্যার কোড').fill(k), b(d, 'ঢোকো').click()) if d.count() else enter(B, k)
            until('in by name', lambda: b(B, 'কে কে আছে').count()); enter(C, k, True); until('in by address', lambda: b(C, 'কে কে আছে').count()); enter(D, k); until('all four sit at the table', lambda: A.get_by_text('Sadia').count() and D.get_by_text('Tawhid').count()); shot(A, 'lan_table1'); shot(D, 'lan_table1g')
            b(B, 'কে কে আছে').first.click(); until('everybody sees who is there and how good the lines are', lambda: B.get_by_role('dialog').get_by_text('মি.সে.').count() == 3); shot(B, 'lan_sheet_g'); b(B.get_by_role('dialog'), 'বন্ধ করো', True).first.click(); B.get_by_role('dialog').wait_for(state='detached')
            ok('no voice, no calls, no invitation by internet', B.get_by_role('button', name='ভয়েস').count() == 0)
            b(A, 'মেনু').click(); shot(A, 'lan_menu'); b(A.get_by_role('dialog', name='মেনু'), 'বন্ধ করো', True).first.click(); A.get_by_role('dialog', name='মেনু').wait_for(state='detached')
            b(A, 'খেলা শুরু').click(); until('cards for all', lambda: all(p.locator('.hand button').count() == 13 for p in P), 30); shot(B, 'lan_play')
            hand = lambda p: p.locator('.hand button').evaluate_all('l=>l.map(e=>e.ariaLabel).sort()')
            # the host goes away and comes back
            away(A, True); until('the others see who is away, with a clock', lambda: all(p.get_by_role('alertdialog').get_by_text('Tawhid').count() for p in (B, C, D))); B.wait_for_timeout(1500); shot(B, 'lan_hold'); away(A, False); until('and it goes on', lambda: all(p.get_by_role('alertdialog').count() == 0 for p in (B, C, D)))
            # somebody loses the line and is back with the same cards
            was = hand(C); phone('Rakib', 'cut', 14000); until('his phone says that it looks for the host', lambda: C.get_by_text('হোস্টের সাথে লাইন খুঁজছি').count(), 14); shot(C, 'lan_wait'); until('the line comes back', lambda: C.get_by_text('হোস্টের সাথে লাইন খুঁজছি').count() == 0, 30); until('with the same cards', lambda: len(hand(C)) and set(hand(C)) <= set(was)); 
            D.reload(); b(D, 'হটস্পটে খেলো').click(); enter(D, k); until('a phone that was started again gets its place back', lambda: D.locator('.hand button').count() > 0); 
            end = time.time() + 900; n = 0
            while time.time() < end and not A.get_by_role('dialog', name='ম্যাচ শেষ').count():
                for p in P: n += bool(play(p))
                A.wait_for_timeout(60)
            until('the whole match ends for all', lambda: all(p.get_by_role('dialog', name='ম্যাচ শেষ').count() for p in P), 20); print('steps', n); shot(A, 'lan_win'); shot(B, 'lan_win_g'); kept = [json.loads(p.evaluate("localStorage.getItem('lan-done')")) for p in P]; ok('the result lies in every phone', all(len(x) == 1 and x[0]['key'] == kept[0][0]['key'] and len(x[0]['rows']) == 4 for x in kept))
            b(A, 'চালিয়ে যাও').click(); b(A, 'কে কে আছে').first.click(); b(A.get_by_role('dialog'), 'রুম বন্ধ করো').click(); shot(A, 'lan_close'); b(A.get_by_role('dialog'), 'রুম বন্ধ করো').last.click(); until('the room is closed for all, nobody hangs', lambda: all(p.get_by_role('button', name='কে কে আছে').count() == 0 for p in P)); until('the door is shut', lambda: not json.loads(phone('Tawhid', 'state'))['hosting'])
        if WHAT in ('all', 'zone'):
            for p in P: p.set_viewport_size({'width': 915, 'height': 412}); p.wait_for_timeout(200)
            dz = lambda p: p.locator('[data-dz]').first; panel = lambda p: p.locator('[data-dz] section[role=dialog]').last
            host('ডেড জোন') if WHAT == 'zone' else (b(A, 'হটস্পটে খেলো').first.click() if not b(A, 'আমি রুম বানাবো').count() else None, host('ডেড জোন'))
            if b(A, 'নামানো শুরু').count(): b(A, 'নামানো শুরু').click()
            b(A, 'কে কে আছে').first.wait_for(timeout=180000); A.wait_for_timeout(2500); shot(A, 'lanz_room'); k = code(); shot(A, 'lanz_sheet')
            others = P[1:]
            for p in others:
                if not b(p, 'রুম খোঁজো').count(): b(p, 'হটস্পটে খেলো').first.click()
                enter(p, k)
            until('the files that are missing come from the host by themselves', lambda: B.get_by_text('হোস্টের ফোন থেকে আসছে').count(), 60); shot(B, 'lanz_load'); t = time.time()
            for p in others: b(p, 'রেডি হও').wait_for(timeout=240000)
            ok(f'they came from the host, {time.time() - t:.0f} s'); until('all are in the room', lambda: all(dz(A).get_by_text(n).count() for n in NAMES[1:])); shot(A, 'lanz_room4'); shot(B, 'lanz_room4g')
            m = dz(A); b(m, 'নিয়মকানুন').last.click(); q = panel(A); (q.get_by_role('radio', name='দুই দল').click(), A.wait_for_timeout(300)); b(q, 'ভুট্টর স্কুল মাঠ').click(); A.wait_for_timeout(500); shot(A, 'lanz_ground'); b(q, 'ফিরে যাও').first.click()
            for p in others: b(p, 'রেডি হও').click()
            A.wait_for_timeout(700); b(m, 'শুরু করো').last.click()
            for p in P: until('in the match', lambda: p.evaluate("!!window.__dz&&['ship','sky','play'].includes(__dz.hud.phase)"), 240)
            until('the referee runs in the phone of the host', lambda: C.evaluate('__dz.link.now()>0')); A.wait_for_timeout(3000); shot(A, 'lanz_match'); shot(C, 'lanz_match_c'); ok('by hotspot on the small ground, seen through his own eyes', all(p.evaluate("__dz.set.rules.place==='bhutto'&&__dz.eyes&&__dz.w.head.n<5000") for p in P)); print(A.evaluate("JSON.stringify([__dz.hud.phase,__dz.men.size,!!__dz.hud.duel,__dz.hud.fps])"))
            away(A, True); until('the others see that the host is away', lambda: all(p.get_by_text('Tawhid একটু বাইরে').count() for p in others), 12); t0 = C.evaluate('__dz.link.now()'); C.wait_for_timeout(3000); shot(C, 'lanz_hold'); t1 = C.evaluate('__dz.link.now()'); print('clock while waiting', t0, t1); away(A, False); until('and it goes on', lambda: all(p.get_by_text('Tawhid একটু বাইরে').count() == 0 for p in others), 12)
            x = D.evaluate('[__dz.me.x,__dz.me.z]') if D.evaluate('__dz.me.x!==undefined') else None; D.reload(); b(D, 'হটস্পটে খেলো').click(); enter(D, k); until('a phone that was started again is back in the match', lambda: D.evaluate("!!window.__dz&&!!__dz.me"), 120); shot(D, 'lanz_back')
            phone('Ayon', 'cut', 9000); C.wait_for_timeout(8000); shot(C, 'lanz_cut'); until('a phone that lost the line comes back into the match', lambda: C.evaluate("(()=>{const a=__dz.link.now();return a>0&&!__dz.hud.hold})()") and C.get_by_text('হোস্টের সাথে').count() == 0, 30)
            # the host ends the match for all: everybody gets the result
            b(A, 'কে কে আছে').first.evaluate('e=>e.click()'); d = A.get_by_role('dialog', name='কে কে আছে'); d.wait_for(); shot(A, 'lanz_menu'); ok('the way back in was not lost by restarting', D.evaluate("!!window.__dz&&!!__dz.me"))
            b(d, 'চলমান ম্যাচ শেষ করো').evaluate('e=>e.click()'); ok('the host can end the match for all')
            until('everybody has the result', lambda: all(p.evaluate("JSON.parse(localStorage.getItem('lan-done')||'[]').some(m=>m.game==='jhor')") for p in P), 30); A.wait_for_timeout(2500); shot(A, 'lanz_result'); shot(B, 'lanz_result_g')
        asked = [u for p in P for u in p.asked if not u.startswith(('data:', 'blob:'))]; print('asked the internet for:', sorted(set(u.split('?')[0] for u in asked))); print(errors[:8]); ok('no errors', not errors); print(f'ALL {len(done)} CHECKS PASSED')
    except Exception:
        for i, p in enumerate(P): p.screenshot(path=f'/tmp/fail{i}.png')
        print(errors[:12]); raise
