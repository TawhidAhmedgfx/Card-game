"""Call Off Bera, played by two real windows: python3 test/cob.e2e.py http://localhost:8787 <folder for pictures>. Only against a server on this computer."""
import sys, time
from playwright.sync_api import sync_playwright
URL, OUT = sys.argv[1], sys.argv[2]; assert 'localhost' in URL; errors = []; T = str(int(time.time()))[-5:]; FAST = len(sys.argv) > 3
def ok(name, x=True): assert x, name; print('ok', name, flush=True)
def b(p, name, exact=False): return p.get_by_role('button', name=name, exact=exact)
shot = lambda p, n: p.screenshot(path=f'{OUT}/{n}.png'); side = lambda p: p.locator('[data-cob] [role=dialog]').last; phase = lambda p, *l: p.wait_for_function('l=>l.includes(window.__dz?.hud.phase)', arg=list(l), polling=300)
WIDE = '''()=>[...document.querySelectorAll('[data-dz] button,[data-dz] p,[data-dz] b')].filter(e=>{const r=e.getBoundingClientRect(),c=getComputedStyle(e);return r.width&&r.height&&c.visibility!='hidden'&&r.bottom>0&&r.top<innerHeight&&!e.closest('[aria-hidden=true]')&&(r.right>innerWidth+1||r.left<-1||r.bottom>innerHeight+1&&!e.closest('[role=dialog]')||e.tagName=='BUTTON'&&e.scrollWidth>e.clientWidth+2)}).map(e=>e.textContent.slice(0,30))'''
with sync_playwright() as pw:
    br = pw.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required']); P = []
    for n in ('Tawhid', 'Rakib'):
        p = br.new_context(viewport={'width': 740, 'height': 360}, has_touch=True).new_page(); p.set_default_timeout(120000); p.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None); p.on('pageerror', lambda e: errors.append(f'crash: {e}'))
        p.add_init_script('Element.prototype.requestFullscreen=async()=>{}'); p.goto(URL); p.evaluate("localStorage.setItem('dz-settings',JSON.stringify({picked:true,preset:'low'})),localStorage.setItem('prefs',JSON.stringify({music:false}))"); p.reload()
        b(p, 'নতুন অ্যাকাউন্ট').click(); p.get_by_label('নাম').fill(n + T); p.get_by_label('গোপন পিন').fill('১২৩৪'); b(p, 'অ্যাকাউন্ট খোলো').click(); p.locator('nav').first.wait_for()
        if n == 'Tawhid': p.set_viewport_size({'width': 390, 'height': 800}); p.wait_for_timeout(700); shot(p, 'home'); p.set_viewport_size({'width': 740, 'height': 360})
        b(p, 'কল অফ বেড়া').first.click(); go = b(p, 'নামানো শুরু'); go.wait_for(); shot(p, 'door'); go.click(); b(p, 'বটের সাথে').wait_for(); P.append(p)
    A, B = P; A.wait_for_timeout(1500)
    for w, h in ((640, 320), (740, 360), (915, 412), (1366, 768)):
        A.set_viewport_size({'width': w, 'height': h}); A.wait_for_timeout(500); shot(A, f'lobby_{w}'); bad = A.evaluate(WIDE); ok(f'the menu fits at {w} {bad}', not bad)
        for k, name in (('gun', 'আমার বন্দুক'), ('room', 'রুম খোলো'), ('bots', 'বটের সাথে')): b(A, name).first.click(); A.wait_for_timeout(350); shot(A, f'{k}_{w}'); bad = A.evaluate(WIDE); ok(f'{k} fits at {w} {bad}', not bad); b(side(A), 'ফিরে যাও').first.click()
    A.set_viewport_size({'width': 740, 'height': 360})
    b(A, 'আমার বন্দুক').first.click(); b(side(A), 'AK-74').first.click(); b(side(A), 'ফিরে যাও').first.click()
    # alone, without any server
    b(A, 'বটের সাথে').click(); b(side(A), 'খেলা শুরু').click(); phase(A, 'play'); A.wait_for_function("__dz.hud.duel?.ph==='ready'", polling=200); A.wait_for_timeout(1500); shot(A, 'ready'); ok('the weapon chosen in the menu is in my hands', bool(A.wait_for_function("__dz.hud.me.guns[0]?.k==='ak'", polling=200, timeout=9000))); ok('its own ground, its own hands', A.evaluate('!!__dz.bera&&!!__dz.rig&&__dz.eyes&&__dz.set.rules.goal===7&&__dz.set.seats.length===10'))
    A.wait_for_function("__dz.hud.duel?.ph==='fight'", polling=200); A.wait_for_timeout(2500); shot(A, 'fight')
    # every round on another ground: the referee of the practice is in this window, its clock is put forward
    for i, (k, name) in enumerate((('school', 'ভুট্টর স্কুল মাঠ'), ('filter', 'ফিলটার'), ('palan', 'বড় পালান'), ('bazar', 'বেড়া বাজার'))):
        A.wait_for_function("__dz.hud.duel?.ph==='fight'", polling=200); A.evaluate("()=>{const m=__dz.link.match; m.duel.s.end=0; m.at(0).hp=100}"); A.wait_for_function("__dz.hud.duel?.ph==='pause'", polling=100); A.wait_for_timeout(900); ok(f'the next ground is named: {name}', name in A.locator('[data-dz]').first.inner_text()); i or shot(A, 'pause')
        A.wait_for_function(f"__dz.hud.duel?.ph==='ready'&&__dz.hud.duel.round==={i + 2}", polling=100); A.wait_for_timeout(300); i or shot(A, 'change'); A.wait_for_function(f"__dz.bera.now==='{k}'&&__dz.here", polling=100, timeout=15000); A.wait_for_timeout(300 if i else 1600); shot(A, f'round{i + 2}'); ok(f'round {i + 2} is played on {k}', (i or name in A.locator('[data-dz]').first.inner_text()) and A.evaluate("Math.hypot(__dz.me.x-__dz.zone[0].x,__dz.me.z-__dz.zone[0].z)<47&&[...__dz.men.values()].filter(m=>m.kind==='man').every(m=>Math.hypot(m.x-__dz.zone[0].x,m.z-__dz.zone[0].z)<47)"))
        if i == 2: A.evaluate("()=>{const d=__dz.link.match.duel.s; d.a=Math.min(d.a,2); d.b=Math.min(d.b,2)}")
    ok('nothing pulls my view', A.evaluate("__dz.help.target===null"))
    def out(p): p.evaluate('onShellBack()'); b(p, 'বের হও').last.click(); b(p, 'বটের সাথে').wait_for()
    out(A)
    # a room with a code
    b(A, 'রুম খোলো').click(); b(side(A), 'রুম তৈরি করো').click(); A.wait_for_function("document.querySelector('[data-cob]').textContent.includes('কোড')"); A.wait_for_timeout(500); shot(A, 'custom'); code = A.evaluate("[...document.querySelectorAll('[data-cob] header button')].map(e=>e.textContent).join(' ')"); code = ''.join(c for c in code if c in '০১২৩৪৫৬৭৮৯'); ok(f'the room has a code of five figures', len(code) == 5)
    b(B, 'কোড দিয়ে ঢোকো').click(); B.wait_for_timeout(400); shot(B, 'code'); box = B.locator('input').last; box.fill(code) if B.locator('input').count() else [B.get_by_role('button', name=c, exact=True).click() for c in code]
    go = b(B, 'ঢোকো', True)
    if go.count(): go.last.click()
    b(B, 'রেডি হও').first.wait_for(); bad = A.evaluate(WIDE); ok(f'the room fits {bad}', not bad); b(B, 'রেডি হও').last.click(); A.wait_for_timeout(900); shot(A, 'custom2'); b(A, 'খেলা শুরু').last.click()
    for p in P: phase(p, 'play')
    ok('both are in one match in Bera', all(p.evaluate('__dz.set.rules.place') == 'bera' for p in P) and A.evaluate('__dz.set.id') == B.evaluate('__dz.set.id')); ok('five against five', A.evaluate("[0,1].map(t=>__dz.set.seats.filter(s=>s.team===t).length).join()") == '5,5')
    A.wait_for_function("__dz.hud.duel?.ph==='fight'", polling=200); A.wait_for_timeout(2500); shot(A, 'match'); shot(B, 'matchB')
    for p in P: out(p)
    # searching: those who look for Call Off Bera find each other
    for p in P: b(p, 'খেলা শুরু').last.click()
    A.wait_for_timeout(2500); shot(A, 'finding')
    for p in P: phase(p, 'play', 'wait', 'ready')
    ok('two strangers who search meet', A.evaluate('__dz.set.id') == B.evaluate('__dz.set.id') and A.evaluate('__dz.set.rules.place') == 'bera')
    bad = [e for e in dict.fromkeys(errors) if 'favicon' not in e and '404' not in e]; print('\\n'.join(bad)[:3000]); ok('no errors', not bad); br.close()
