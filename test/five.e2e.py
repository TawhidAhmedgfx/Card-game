"""Five against five on the small grounds, played by two real windows: python3 test/five.e2e.py http://localhost:8787 <folder for pictures>. Only against a server on this computer."""
import sys, json, time
from playwright.sync_api import sync_playwright
URL, OUT = sys.argv[1], sys.argv[2]; assert 'localhost' in URL; errors = []; T = str(int(time.time()))[-5:]
def ok(name, x=True): assert x, name; print('ok', name, flush=True)
def b(p, name, exact=False): return p.get_by_role('button', name=name, exact=exact)
shot = lambda p, n: p.screenshot(path=f'{OUT}/{n}.png'); side = lambda p: p.locator('[data-dz] [role=dialog]').last
WIDE = '''()=>[...document.querySelectorAll('[data-dz] button,[data-dz] p,[data-dz] b')].filter(e=>{const r=e.getBoundingClientRect(),c=getComputedStyle(e);return r.width&&r.height&&c.visibility!='hidden'&&r.bottom>0&&r.top<innerHeight&&!e.closest('[aria-hidden=true]')&&(r.right>innerWidth+1||r.left<-1||e.tagName=='BUTTON'&&e.scrollWidth>e.clientWidth+2)}).map(e=>e.textContent.slice(0,30))'''
with sync_playwright() as pw:
    br = pw.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required']); P = []
    for n in ('Tawhid', 'Rakib'):
        p = br.new_context(viewport={'width': 740, 'height': 360}, has_touch=True).new_page(); p.set_default_timeout(120000); p.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None); p.on('pageerror', lambda e: errors.append(f'crash: {e}'))
        p.add_init_script('Element.prototype.requestFullscreen=async()=>{}'); p.goto(URL); p.evaluate("localStorage.setItem('dz-settings',JSON.stringify({picked:true,preset:'low'})),localStorage.setItem('prefs',JSON.stringify({music:false}))"); p.reload()
        b(p, 'নতুন অ্যাকাউন্ট').click(); p.get_by_label('নাম').fill(n + T); p.get_by_label('গোপন পিন').fill('১২৩৪'); b(p, 'অ্যাকাউন্ট খোলো').click(); p.locator('nav').first.wait_for(); b(p, 'ডেড জোন').first.click(); b(p, 'নামানো শুরু').click(); b(p, 'একা খেলো', True).wait_for(); P.append(p)
    A, B = P; A.wait_for_timeout(1500)
    for w, h in ((640, 320), (740, 360), (915, 412)):
        A.set_viewport_size({'width': w, 'height': h}); A.get_by_role('radio', name='বড় শহর').click(); A.wait_for_timeout(500); shot(A, f'town_{w}'); ok(f'the town fits at {w}', not A.evaluate(WIDE)); A.get_by_role('radio', name='৫ বনাম ৫').click(); A.wait_for_timeout(400); shot(A, f'five_{w}'); ok(f'the square fits at {w}', not A.evaluate(WIDE))
        b(A, 'ভুট্টর স্কুল মাঠ').first.click(); A.wait_for_timeout(700); shot(A, f'pick_{w}'); ok(f'the choice of grounds fits at {w}', not A.evaluate(WIDE)); b(side(A), 'শুধু বন্ধুদের').click(); A.wait_for_timeout(500); shot(A, f'room_{w}'); ok(f'the room begins with this ground at {w}', b(side(A), 'ভুট্টর স্কুল মাঠ').get_attribute('aria-pressed') == 'true'); b(side(A), 'ফিরে যাও').first.click(); b(A, 'একা খেলো', True).click(); A.wait_for_timeout(400); shot(A, f'alone_{w}'); ok(f'practice fits at {w}', not A.evaluate(WIDE)); b(side(A), 'ফিরে যাও').first.click()
    A.set_viewport_size({'width': 740, 'height': 360}); phase = lambda p, *l: p.wait_for_function('l=>l.includes(window.__dz?.hud.phase)', arg=list(l), polling=300)
    b(A, 'ভুট্টর স্কুল মাঠ').first.click(); b(side(A), 'বড় পালান').click(); b(side(A), 'ফিরে যাও').first.click(); B.get_by_role('radio', name='৫ বনাম ৫').click(); B.wait_for_timeout(300)
    for p in P: b(p, 'শুরু করো', True).last.click()
    A.wait_for_timeout(2500); shot(A, 'finding')
    for p in P: phase(p, 'wait', 'ship', 'play', 'ready')
    ok('both are in one match, on the ground of who came first', all(p.evaluate('__dz.set.rules.place') == 'palan' for p in P) and A.evaluate('__dz.set.id') == B.evaluate('__dz.set.id')); ok('five against five', A.evaluate("[0,1].map(t=>__dz.set.seats.filter(s=>s.team===t).length).join()") == '5,5')
    A.wait_for_function("__dz.hud.duel?.ph==='fight'", polling=200); A.wait_for_timeout(1500); shot(A, 'match'); ok('seen through his own eyes', A.evaluate('__dz.eyes')); before = A.evaluate("(()=>{const a=__dz.link;return a.quick&&a.buffer})()"); ok(f'places come twenty times a second, others are shown {before:.0f} ms late', before)
    ids = A.evaluate("[...__dz.men.values()].filter(m=>m!==__dz.me&&!m.mind&&m.buf.length>3).map(m=>m.id)"); ok(f'others are heard of ({len(ids)})', len(ids) > 0)
    # from the ground to the town and back in one sitting: each has its own look
    def out(p): p.evaluate('onShellBack()'); b(p, 'বের হও').last.click(); p.wait_for_function('!window.__dz||!document.querySelector("[data-dz] canvas")||!__dz.hud||__dz.stop', polling=300); b(p, 'একা খেলো', True).wait_for()
    out(A); b(A, 'একা খেলো', True).click(); side(A).get_by_role('radio', name='বড় শহর').click(); b(side(A), 'শুটিং রেঞ্জ').click(); A.evaluate('window.__dz=null'); b(side(A), 'শুরু করো').click(); phase(A, 'play'); A.wait_for_timeout(2500); shot(A, 'range'); ok('the town again, over the shoulder', not A.evaluate('__dz.eyes') and A.evaluate('__dz.w.head.n') > 5000)
    out(A); b(A, 'একা খেলো', True).click(); side(A).get_by_role('radio', name='৫ বনাম ৫').click(); b(side(A), 'ফিলটার').click(); A.evaluate('window.__dz=null'); b(side(A), 'শুরু করো').click(); A.wait_for_function("window.__dz?.hud?.duel?.ph==='fight'", polling=300); A.wait_for_timeout(1500); shot(A, 'filter'); ok('alone with nine bots', A.evaluate("__dz.link.offline&&__dz.set.seats.map(s=>s.name).slice(1,4).join()") == 'সিয়াম,আলফাত,তাওহীদ')
    bad = [e for e in dict.fromkeys(errors) if 'favicon' not in e and '404' not in e]; print('\n'.join(bad)[:3000]); ok('no errors', not bad); br.close()
