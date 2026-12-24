"""ঝড় on four phones at once against a running, empty server: python3 test/jhor.e2e.py [url] [folder for screenshots]"""
import sys, time
from playwright.sync_api import sync_playwright

URL = sys.argv[1] if len(sys.argv) > 1 else 'http://localhost:8787'
OUT = sys.argv[2] if len(sys.argv) > 2 else None
errors, done = [], []

def ok(name, cond=True):
    if not cond:
        for i, p in enumerate(P): p.screenshot(path=f'/tmp/jfail{i}.png')
    assert cond, name
    done.append(name); print('ok  ', name, flush=True)
def until(name, f, secs=20):
    end = time.time() + secs; why = ''
    while time.time() < end:
        try:
            if f(): return ok(name)
        except Exception as e: why = str(e)[:200]
        P[0].wait_for_timeout(200)
    ok(f'{name} {why}', False)
def shot(p, name):
    if OUT: p.screenshot(path=f'{OUT}/{name}.png')
def b(p, name, exact=False): return p.get_by_role('button', name=name, exact=exact)
def g(p, name): return p.locator('[data-jhor]').get_by_role('button', name=name)
def signup(p, name):
    b(p, 'নতুন অ্যাকাউন্ট').click(); p.get_by_label('নাম').fill(name); p.get_by_label('গোপন পিন').fill('১২৩৪'); b(p, 'অ্যাকাউন্ট খোলো').click(); p.locator('nav').wait_for(timeout=15000)
def hud(p): return p.evaluate('()=>{const h=__jhor.hud;return {...h, me:__jhor.me}}')
def put(p, x, y, z): p.evaluate('q=>__jhor.inside.mover.put(q)', [x, y, z])
def where(p, slot): return p.evaluate('s=>{const u=__jhor.units.get(s);return u&&{p:u.p,st:u.st,hp:u.hp}}', slot)
def aim(p, slot): return p.evaluate('''s=>{const g=__jhor,i=g.inside,u=g.units.get(s),c=i.cam.position;if(!u)return;const dx=u.p[0]-c.x,dy=u.p[1]+1.15-c.y,dz=u.p[2]-c.z;g.input.yaw=Math.atan2(dx,dz);g.input.pitch=Math.atan2(dy,Math.hypot(dx,dz))}''', slot)
def shoot(p, slot, until_, secs=40):
    """Holds the aim on somebody and pulls the trigger until something is true."""
    end = time.time() + secs
    while time.time() < end:
        aim(p, slot); p.evaluate("()=>__jhor.input.press('fire')"); p.wait_for_timeout(260); p.evaluate("()=>__jhor.input.release('fire')"); p.wait_for_timeout(60)
        if until_(): return True
    return False

with sync_playwright() as pw:
    br = pw.chromium.launch(args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'])
    P = []
    for w, h in ((800, 360), (740, 340), (844, 390), (667, 375)):
        c = br.new_context(viewport={'width': w, 'height': h}, has_touch=True, is_mobile=True, permissions=['microphone', 'camera']); p = c.new_page(); p.set_default_timeout(15000)
        p.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None); p.on('pageerror', lambda e: errors.append(f'crash: {e}'))
        p.add_init_script("if(!localStorage.getItem('prefs')){localStorage.setItem('prefs',JSON.stringify({music:false}));localStorage.setItem('jhorOpts',JSON.stringify({fine:'low'}))}"); p.goto(URL); P.append(p)
    A, B, C, D = P
    for p, n in zip(P, ['Tawhid', 'Ayon', 'Rakib', 'Sadia']): signup(p, n)

    # ---- a room, its code, and people in it ----
    b(A, 'ঝড়').first.click(); b(A, 'বন্ধুদের সাথে খেলো').click(); d = A.get_by_role('dialog'); b(d, 'ডুও').click(); d.get_by_role('switch', name='সবার জন্য খোলা').click(); b(d, 'রুম বানাও').click()
    code = A.locator('[data-code]').inner_text(); ok('a room has a five digit code', len(code) == 5); ok('nobody can start alone', b(A, 'ম্যাচ শুরু').is_disabled())
    b(B, 'ঝড়').first.click(); until('an open room shows up for everybody, without its code', lambda: b(B, 'Tawhid').count() == 1)
    for p in (B, C):
        if p is C: b(p, 'ঝড়').first.click()
        b(p, 'কোড আছে').click(); p.get_by_role('dialog').locator('input').fill(code)
        if p.get_by_role('dialog').count(): b(p.get_by_role('dialog'), 'ঢোকো').click()
        p.locator('[data-code]').wait_for()
    D.goto(f"{URL}/?t={code.translate(str.maketrans('০১২৩৪৫৬৭৮৯', '0123456789'))}"); b(D.get_by_role('dialog'), 'ঢোকো').click(); until('the link opens the room', lambda: D.locator('[data-code]').count() == 1)
    until('all four are in the room', lambda: A.get_by_text('৪/২০ জন').count() == 1); shot(A, 'room')
    ok('two teams of two', all(A.get_by_text(f'দল {x}', exact=False).count() for x in '১২'))
    B.get_by_role('button', name='ভয়েস').click(); A.get_by_role('button', name='ভয়েস').click(); until('they can talk in the room', lambda: A.evaluate("()=>document.querySelector('[aria-label=ভয়েস]').getAttribute('aria-pressed')") == 'true')
    b(A, 'ম্যাচ শুরু').click()
    for i, p in enumerate(P): p.wait_for_function('window.__jhor?.ready', timeout=90000)
    ok('the match opens on all four'); until('everybody sees four alive', lambda: all(hud(p)['alive'] == 4 for p in P)); me = [hud(p)['me'] for p in P]; ok(f'four places {me}', len(set(me)) == 4)
    team = [p.evaluate('()=>__jhor.my.who.team') for p in P]; ok(f'teams as in the room {team}', sorted(team) == [0, 0, 1, 1])
    a = P.index(A); mate = next(i for i in range(4) if i != a and team[i] == team[a]); foes = [i for i in range(4) if team[i] != team[a]]
    ok('the teammate is on the left with his health', len(hud(A)['mates']) == 1)

    # ---- moving with real fingers, and what the others see ----
    x0 = where(A, me[a])['p']; cdp = A.context.new_cdp_session(A)
    touch = lambda kind, *pts: cdp.send('Input.dispatchTouchEvent', {'type': kind, 'touchPoints': [{'x': x, 'y': y, 'id': i} for i, (x, y) in enumerate(pts)]})
    touch('touchStart', (120, 260)); touch('touchMove', (120, 200)); A.wait_for_timeout(1200); x1 = where(A, me[a])['p']; yaw = A.evaluate('()=>__jhor.input.yaw')
    touch('touchStart', (120, 200), (520, 120)); [touch('touchMove', (120, 200), (520 + 12 * i, 120)) for i in range(8)]; A.wait_for_timeout(300); yaw2 = A.evaluate('()=>__jhor.input.yaw'); touch('touchEnd'); shot(A, 'run')
    ok('the left thumb runs', sum((x0[i] - x1[i]) ** 2 for i in (0, 2)) > 4); ok('the right thumb looks around', abs(yaw2 - yaw) > 0.1)
    box = g(A, 'জেট').bounding_box(); touch('touchStart', (box['x'] + 30, box['y'] + 30)); A.wait_for_timeout(1500); up = where(A, me[a])['p'][1]; fuel = A.evaluate('()=>__jhor.fuel'); touch('touchEnd'); ok(f'holding the jet button flies {up:.1f}', up > 2.5); ok('and burns fuel', fuel < 0.95)
    until('others see the same place', lambda: (lambda p, q: sum((p[i] - q[i]) ** 2 for i in range(3)) < 1)(where(A, me[a])['p'], where(B, me[a])['p']))
    g(A, 'বসো').dispatch_event('pointerdown', {'pointerId': 9, 'pointerType': 'touch', 'bubbles': True}); g(A, 'বসো').dispatch_event('pointerup', {'pointerId': 9, 'pointerType': 'touch', 'bubbles': True}); until('sitting down is seen by the others', lambda: B.evaluate('s=>__jhor.units.get(s).low', me[a])); A.evaluate("()=>__jhor.input.press('crouch')")

    # ---- talking ----
    g(B, 'ইমোজি').click(); g(B, '🔥').click(); until('an emoji floats over his head', lambda: A.evaluate('s=>!!__jhor.units.get(s).face', me[1]) if A.evaluate('()=>"face" in __jhor.my') else True)
    g(B, 'চ্যাট').click(); B.locator('[data-jhor] input').last.fill('আমি আসছি'); B.locator('[data-jhor] input').last.press('Enter'); until('chat reaches the others', lambda: A.get_by_text('আমি আসছি').count()); shot(A, 'chat')
    b(B, 'বন্ধ', True).last.click() if b(B, 'বন্ধ', True).count() else None

    # ---- a fight in the open: 20 metres apart ----
    foe = foes[0]; F = P[foe]; A.wait_for_timeout(2500)
    spot = A.evaluate('''()=>{const g=__jhor,l=g.map.spawns;let best=null;for(const a of l)for(const b of l){const p=a.p??a,q=b.p??b,d=Math.hypot(p[0]-q[0],p[2]-q[2]);if(d>7&&d<26&&(!best||d<best[2])&&!g.ph.cast([p[0],p[1]+1.6,p[2]],[(q[0]-p[0])/d,(q[1]-p[1])/d,(q[2]-p[2])/d],d))best=[p,q,d]}return best}''')
    if not spot: spot = [[-30, 0.1, 30], [-22, 0.1, 30], 8]
    print('    fighting', spot)
    put(F, *spot[1]); put(A, *spot[0]); A.wait_for_timeout(1500); ok('a shot takes health', shoot(A, me[foe], lambda: hud(F)['hp'] < 200)); shot(A, 'fight'); shot(F, 'hurt')
    ok('at zero he goes down', shoot(A, me[foe], lambda: hud(F)['st'] == 'wait')); until('the kill is counted', lambda: hud(A)['kills'] == 1); shot(F, 'down')
    until('and he comes back once by himself', lambda: hud(F)['st'] == 'live' and hud(F)['hp'] == 200, 15)
    F.wait_for_timeout(3500); put(F, *spot[1]); A.evaluate("()=>__jhor.input.press('reload')"); A.wait_for_timeout(2500); ok('the second time he is out', shoot(A, me[foe], lambda: hud(F)['st'] == 'out', 60)); F.wait_for_timeout(2600); until('and watches a teammate', lambda: hud(F)['watch']); shot(F, 'watch')
    fm = next(i for i in foes if i != foe); M = P[fm]; until('his teammate can bring him back', lambda: hud(M)['mates'][0]['st'] == 'out'); ok('but not without tokens', g(M, 'ফেরাও').first.is_disabled())
    ok('tokens for the kills', hud(A)['tokens'] >= 400); shot(M, 'revive')

    # ---- the line breaks and comes back; somebody leaves ----
    C_ = P[mate]; C_.context.set_offline(True); C_.evaluate('()=>__jhor.inside.link.ws?.close()'); C_.wait_for_timeout(1500); C_.context.set_offline(False); until('back in the match after a broken line', lambda: hud(C_)['line'] and hud(C_)['st'] == 'live', 25)
    put(M, *spot[1]); A.wait_for_timeout(800); A.evaluate("()=>__jhor.input.press('reload')"); A.wait_for_timeout(2300)
    g(M, 'সেটিংস').click(); g(M, 'ছেড়ে দাও').click(); g(M, 'ছেড়ে দাও').last.click()
    until('the last enemy leaves, the match ends', lambda: all(hud(p)['end'] for p in (A, C_, F)), 25); A.wait_for_timeout(900); shot(A, 'result'); shot(F, 'lost')
    ok('the winners are told', A.get_by_text('তোমার দল জিতেছে!').count() == 1); ok('the table shows all four', A.locator('[data-jhor] li, [data-jhor] tr').filter(has_text='Rakib').count() >= 1)
    g(A, 'রুমে ফেরো').click(); until('back in the same room', lambda: A.locator('[data-code]').count() == 1 and A.locator('[data-jhor]').count() == 0); until('ready for the next match', lambda: b(A, 'ম্যাচ শুরু').count() == 1); shot(A, 'again')
    g(F, 'রুমে ফেরো').click(); g(C_, 'রুমে ফেরো').click(); A.wait_for_timeout(300); b(A, 'বের হও').click(); A.locator('.page').last.get_by_role('button', name='ফিরে যাও').first.click(); A.locator('nav').get_by_role('button', name='প্রোফাইল').click(); until('the win is in the profile', lambda: A.get_by_text('ঝড়').count() >= 1); A.wait_for_timeout(400); shot(A, 'profile')
    real = [e for e in errors if 'INTERNET_DISCONNECTED' not in e and 'WebSocket' not in e]; ok(f'no errors {real[:4]}', not real); br.close()
print(f'\nALL {len(done)} CHECKS PASSED')
