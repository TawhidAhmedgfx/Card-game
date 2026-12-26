"""Two phones in a fight of two teams put up ice walls, against an empty server: python3 test/walls.e2e.py [url] [folder for pictures]"""
import json, sys, time, urllib.request
from playwright.sync_api import sync_playwright
URL=sys.argv[1] if len(sys.argv)>1 else 'http://localhost:8787'; OUT=sys.argv[2] if len(sys.argv)>2 else '/tmp/wal36'; import os; os.makedirs(OUT, exist_ok=True); errs=[]
def b(p, name, exact=False): return p.get_by_role('button', name=name, exact=exact)
def until(name, f, secs=20):
    end=time.time()+secs
    while time.time()<end:
        try:
            if f(): print('ok', name, flush=True); return
        except Exception: pass
        P[0].wait_for_timeout(120)
    for i,p in enumerate(P): p.screenshot(path=f'/tmp/fail{i}.png')
    raise AssertionError(name)
def shot(p,n): p.screenshot(path=f'{OUT}/{n}.jpg', type='jpeg', quality=85)
def signup(p,name):
    b(p,'নতুন অ্যাকাউন্ট').click(); p.get_by_label('নাম').fill(name); p.get_by_label('গোপন পিন').fill('১২৩৪'); b(p,'অ্যাকাউন্ট খোলো').click(); p.locator('nav').wait_for(timeout=9000)
with sync_playwright() as pw:
    br=pw.chromium.launch(args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--autoplay-policy=no-user-gesture-required']); P=[]
    for i,(w,h) in enumerate([(800,360),(800,370)]):
        c=br.new_context(viewport={'width':w,'height':h},has_touch=True,device_scale_factor=2,permissions=['microphone']); p=c.new_page(); p.set_default_timeout(15000); p.on('pageerror',lambda e:errs.append(str(e))); p.on('console',lambda m:errs.append(m.text) if m.type=='error' else None)
        p.add_init_script('Element.prototype.requestFullscreen=async()=>{}'); p.add_init_script("if(!localStorage.getItem('prefs'))localStorage.setItem('prefs',JSON.stringify({music:false}))"); p.goto(URL); P.append(p)
    A,B=P
    for p,n in zip(P,['Tawhid','Rafi']): signup(p,n)
    # friends straight over the line of each phone
    S=lambda p,m: p.evaluate('''async m=>{const w=new WebSocket(location.origin.replace('http','ws')+'/ws');await new Promise(o=>w.onopen=o);w.send(JSON.stringify({t:'auth',token:localStorage.getItem('token'),active:false,v:'9.9.9'}));return await new Promise(o=>{w.onmessage=e=>{const x=JSON.parse(e.data);if(x.t==='hello'){for(const q of m)w.send(JSON.stringify(q));setTimeout(()=>{w.close();o(x.me)},250)}}})}''',m)
    ids=[S(p,[]) for p in P]
    for i in (1,): S(A,[{'t':'friend','uid':ids[i],'do':'add'}]); S(P[i],[{'t':'friend','uid':ids[0],'do':'accept'}])
    for p in P: p.evaluate("localStorage.setItem('dz-settings',JSON.stringify({picked:true,preset:'low',own:{res:.35,view:150}}))"); p.set_default_timeout(120000); b(p,'ডেড জোন').first.click(); b(p,'নামানো শুরু').click(); b(p,'ডাকো').first.wait_for()
    b(A,'কাস্টম রুম').first.click(); m=A.locator('[data-dz] [role=dialog]').last; m.get_by_text('বরফ দেয়াল, প্রতি রাউন্ডে').scroll_into_view_if_needed() if m.get_by_text('বরফ দেয়াল, প্রতি রাউন্ডে').count() else (m.get_by_role('radio',name='দুই দল').click(), A.wait_for_timeout(300)); A.wait_for_timeout(300); m.get_by_role('radio',name='লড়াই',exact=True).click(); m.get_by_text('বরফ দেয়াল, প্রতি রাউন্ডে').scroll_into_view_if_needed(); A.wait_for_timeout(200); shot(A,'1_rules'); m.get_by_text('বরফ দেয়াল, প্রতি রাউন্ডে').locator('..').get_by_role('radio',name='৪').click(); b(m,'রুম বানাও').click(); b(A,'রুম কোড').wait_for(); code=''.join(str('০১২৩৪৫৬৭৮৯'.index(x)) for x in b(A,'রুম কোড').inner_text() if x in '০১২৩৪৫৬৭৮৯')
    b(B,'ডাকো').first.click(); b(B,'রুমে ঢোকো').click(); B.get_by_role('dialog').last.locator('input').fill(code); b(B.get_by_role('dialog').last,'ঢোকো',True).click(); b(B,'রেডি হও').wait_for(); b(B,'রেডি হও').click(); A.wait_for_timeout(600); b(A.locator('[data-dz]').first,'শুরু করো').last.click()
    until('the fight has begun for both', lambda: all(p.evaluate("globalThis.__dz?.hud.duel?.ph==='fight'&&__dz.hud.phase==='play'") for p in P), 240)
    n=lambda p: p.evaluate('__dz.ice.walls.size'); ok_=lambda t,c: (print('ok',t,flush=True) if c else (_ for _ in ()).throw(AssertionError(t)))
    until('four walls each, as the host wished', lambda: A.evaluate('__dz.hud.me.items.wall')==4 and B.evaluate('__dz.hud.me.items.wall')==4)
    # out of his base first: the wall stands in front of him
    b(A,'বরফ দেয়াল').first.dispatch_event('pointerdown',{'pointerId':7,'pointerType':'touch','clientX':600,'clientY':170}); A.wait_for_timeout(250); b(A,'বরফ দেয়াল').first.dispatch_event('pointerup',{'pointerId':7,'pointerType':'touch','clientX':600,'clientY':170}); until('the wall is in his hand', lambda: A.evaluate('__dz.hud.wall')!='' , 30); shot(A,'2_hand')
    for k in range(40):  # turns until there is room
        if A.evaluate('__dz.hud.wall')=='ok': break
        A.evaluate('__dz.input.yaw+=.35'); A.wait_for_timeout(500)
    ammo=lambda p: p.evaluate('__dz.hud.me.guns[__dz.me.cur]?.ammo'); full=ammo(A); fire=b(A,'ফায়ার').first; fire.dispatch_event('pointerdown',{'pointerId':8,'pointerType':'touch','clientX':680,'clientY':230}); until('it stands at once on his phone', lambda: n(A)==1, 30); fire.dispatch_event('pointerup',{'pointerId':8,'pointerType':'touch','clientX':680,'clientY':230}); until('and on the other one', lambda: n(B)==1, 20); ok_('no shot was fired with it', ammo(A)==full); until('three are left, the referee agrees', lambda: A.evaluate('__dz.hud.me.items.wall')==3 and A.evaluate('[...__dz.ice.walls.keys()][0]>0'), 20)
    same=lambda p: p.evaluate('JSON.stringify([...__dz.ice.walls.values()][0].s)'); ok_('the same place on both', same(A)==same(B)); A.wait_for_timeout(1500); shot(A,'3_stands'); hp=lambda p: p.evaluate('[...__dz.ice.walls.values()][0]?.hp??0')
    fire.dispatch_event('pointerdown',{'pointerId':9,'pointerType':'touch','clientX':680,'clientY':230}); until('his own shots hurt it, and both see it', lambda: hp(A)<500 and hp(A)==hp(B), 60); A.wait_for_timeout(300); shot(A,'4_hit'); until('it breaks for both', lambda: n(A)==0 and n(B)==0, 120); fire.dispatch_event('pointerup',{'pointerId':9,'pointerType':'touch','clientX':680,'clientY':230})
    ok_('no solid is left', not A.evaluate('__dz.w.iced') and not B.evaluate('__dz.w.iced'))
    # quick use, from the other phone, and one tap
    B.evaluate("__dz.input.press('wall')"); B.wait_for_timeout(900); B.evaluate("__dz.input.release('wall')"); B.wait_for_timeout(1500); ok_('held, aimed, let go: it stands, or he is told that there is no room', n(B)==1 or 'বসে না' in B.evaluate('__dz.hud.info.map(x=>x.s).join()'))
    until('both know the same walls', lambda: n(A)==n(B), 20); assert not errs, errs[:5]; print('ALL WALL PICTURES TAKEN, NO ERRORS')
