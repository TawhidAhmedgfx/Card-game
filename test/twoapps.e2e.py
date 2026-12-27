"""The four apps as the page sees them, against an empty server: python3 test/twoapps.e2e.py [url] [folder for pictures]
The frames are made up here (Shell). The real ones are tested by windows.mjs and android.mjs."""
import os, sys, time
from playwright.sync_api import sync_playwright
URL=sys.argv[1] if len(sys.argv)>1 else 'http://localhost:8787'; OUT=sys.argv[2] if len(sys.argv)>2 else '/tmp/two'; os.makedirs(OUT, exist_ok=True); errs=[]; n=0
def b(p, name, exact=False): return p.get_by_role('button', name=name, exact=exact)
def ok(what, x=True):
    global n; assert x, what; n+=1; print('ok  ', what, flush=True)
def until(p, f, secs=20):
    end=time.time()+secs
    while time.time()<end:
        try:
            if f(): return True
        except Exception: pass
        p.wait_for_timeout(120)
    p.screenshot(path=f'{OUT}/fail.png'); return False
SHELL="""(()=>{ const none=()=>{}, K='%s', pc=%s; globalThis.did=[]; const note=k=>(...a)=>{ did.push([k,...a]); };
 globalThis.Shell={ app:()=>K, ...(pc&&{pc:()=>true, show:note('show'), zone:t=>{ did.push(['zone',t]); return !!globalThis.haveZone; }, quit:note('quit'), full:note('full')}), version:()=>'3.9.2', refresh:none, restart:none, ready:none, share:note('share'), table:note('table'), minimize:note('minimize'), speak:none, buzz:none, bars:none, signIn:note('signIn'), signOut:none, language:none, background:none, isBackground:()=>false, battery:none, batteryOk:()=>true, callAudio:none, takeOpen:()=>{ const o=globalThis.toOpen??''; globalThis.toOpen=''; return o; }, clearNotices:none, rotate:none };
 localStorage.setItem('server','%s'); if(!localStorage.getItem('prefs')) localStorage.setItem('prefs',JSON.stringify({music:false})); if(!localStorage.getItem('dz-settings')) localStorage.setItem('dz-settings',JSON.stringify({picked:true,preset:'low',own:{dots:.4,view:150}})); globalThis.rang=[]; globalThis.Notification=class{ constructor(t,o){ rang.push([t,o.body,this]); } close(){} static permission='granted' }; Element.prototype.requestFullscreen=async()=>{} })()"""
PAGES=[]
def app(br, kind, pc, w, h, touch):
    c=br.new_context(viewport={'width':w,'height':h}, has_touch=touch, permissions=['microphone','camera']); p=c.new_page(); PAGES.append(p); p.set_default_timeout(20000); p.on('pageerror', lambda e: errs.append(f'{kind}: {e}')); p.on('console', lambda m: errs.append(f'{kind}: {m.text}') if m.type=='error' else None)
    c.route(lambda u: not u.startswith((URL, 'data:', 'blob:')), lambda r: r.abort())  # the address in app.json is that of the live server: never go there
    p.add_init_script(SHELL % (kind, 'true' if pc else 'false', URL)); p.goto(URL); return p
def sign(p, name, new):
    b(p,'নতুন অ্যাকাউন্ট' if new else 'লগইন').click(); p.get_by_label('নাম').fill(name); p.get_by_label('গোপন পিন').fill('4321'); p.locator('form button[type=submit], form button').last.click()
def trouble(k, e, tb):
    for i,p in enumerate(PAGES):
        try: p.screenshot(path=f'{OUT}/fail{i}.png')
        except Exception: pass
    sys.__excepthook__(k, e, tb)
def main(pw):
    br=pw.chromium.launch(args=['--use-angle=swiftshader','--enable-unsafe-swiftshader','--ignore-gpu-blocklist','--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--autoplay-policy=no-user-gesture-required'])
    # Plaxo on a PC
    assert 'localhost' in URL or '127.0.0.1' in URL, 'only against a server on this machine'; P=app(br,'plaxo',True,1280,800,False); b(P,'নতুন অ্যাকাউন্ট').wait_for(); ok('Plaxo on a PC has the sign-in of Plaxo', b(P,'বটের সাথে').count()==1 and b(P,'হটস্পটে খেলো').count()==0); P.wait_for_timeout(2300); P.screenshot(path=f'{OUT}/pc_login.png'); sign(P,'Tawhid',True); P.locator('nav').wait_for(); ok('and its Home', b(P,'তাস').first.count()==1)
    for k,l in (('home','হোম'),('friends','বন্ধু'),('inbox','ইনবক্স'),('me','প্রোফাইল')): P.locator('nav').get_by_role('button',name=l).click(); P.wait_for_timeout(400); P.screenshot(path=f'{OUT}/pc_{k}.png')
    P.locator('nav').get_by_role('button',name='হোম').click(); b(P,'সেটিংস').first.click(); P.wait_for_timeout(500); P.screenshot(path=f'{OUT}/pc_settings.png'); ok('no switch for notifications while closed on a PC', P.get_by_text('অ্যাপ বন্ধ থাকলেও').count()==0); P.evaluate('onShellBack()')
    # Dead Zone on a phone
    D=app(br,'dz',False,412,915,True); b(D,'নতুন অ্যাকাউন্ট').wait_for(); ok('Dead Zone on a phone offers no cards, but the hotspot', b(D,'বটের সাথে').count()==0 and D.locator('#splash').is_hidden()); D.wait_for_timeout(500); D.screenshot(path=f'{OUT}/dz_login.png'); sign(D,'Tawhid',False); b(D,'নামানো শুরু').wait_for(); ok('after signing in only Dead Zone', D.locator('nav').count()==0 and D.evaluate("did.some(x=>x[0]==='table'&&x[1]===true)")); D.set_viewport_size({'width':915,'height':412}); b(D,'নামানো শুরু').click(); b(D,'একা খেলো').wait_for(timeout=120000); until(D, lambda: D.locator('[data-pic]').count()==0); D.wait_for_timeout(800); D.screenshot(path=f'{OUT}/dz_lobby.png'); ok('no way back to cards in the lobby', D.locator('header').get_by_role('button',name='ফিরে').count()==0)
    b(D,'সেটিংস').first.click(); D.get_by_role('tab',name='অ্যাপ',exact=True).click(); D.wait_for_timeout(300); D.screenshot(path=f'{OUT}/dz_app.png'); ok('its own settings: notifications, sign out', D.get_by_role('switch',name='অ্যাপ বন্ধ থাকলেও').count()==1 and b(D,'লগ আউট').count()==1); D.locator('[data-ui] header button').last.click()
    # a friend calls while the window of Plaxo lies behind others
    F=app(br,'plaxo',False,412,915,True); b(F,'নতুন অ্যাকাউন্ট').wait_for(); F.wait_for_timeout(2300); sign(F,'Rafi',True); F.locator('nav').wait_for()
    S='''async m=>{const w=new WebSocket(localStorage.getItem('server').replace('http','ws')+'/ws');await new Promise(o=>w.onopen=o);w.send(JSON.stringify({t:'auth',token:localStorage.getItem('token'),active:false,v:'9.9.9'}));return await new Promise(ok=>w.onmessage=e=>{const x=JSON.parse(e.data);if(x.t==='hello'){for(const y of m)w.send(JSON.stringify(y));setTimeout(()=>{w.close();ok(x.me)},400)}})}'''
    me,pal=P.evaluate(S,[]),F.evaluate(S,[]); P.evaluate(S,[{'t':'friend','uid':pal,'do':'add'}]); F.evaluate(S,[{'t':'friend','uid':me,'do':'accept'}]); conv=':'.join(sorted([me,pal]))
    P.evaluate("document.hasFocus=()=>false; rang.length=0"); F.evaluate(S,[{'t':'msg','conv':conv,'text':'ki khobor','cid':'x'}]); ok('Windows notification for a message', until(P, lambda: P.evaluate("rang.some(x=>x[0]==='Rafi'&&x[1]==='ki khobor')")))
    F.evaluate(S,[{'t':'fight','do':'make','kind':'squad','rules':{},'open':False},{'t':'fight','do':'invite','uid':me}]); ok('and for an invitation', until(P, lambda: P.evaluate("rang.some(x=>x[1].startsWith('তোমাকে ডেড জোনে ডাকছে'))"))); until(P, lambda: P.get_by_role('alert').count()==1); P.screenshot(path=f'{OUT}/pc_ask.png')
    P.evaluate('globalThis.haveZone=true'); b(P.get_by_role('alert'),'যোগ দাও').click(); P.wait_for_timeout(500); z=P.evaluate("did.filter(x=>x[0]==='zone').map(x=>x[1])"); ok(f'with Dead Zone on the PC the invitation goes there {z}', len(z)==1 and z[0].startswith('join:') and P.locator('[data-dz]').count()==0 and P.get_by_role('alert').count()==0)
    # what that app gets, here handed to the one on the phone
    D.evaluate("t=>{ globalThis.toOpen=t; onShellOpen(); }", z[0]); ok('Dead Zone walks into the room', until(D, lambda: D.get_by_text('Rafi').count()>=1)); P.wait_for_timeout(800); ok('and Plaxo stays where it is', P.locator('nav').is_visible() and P.locator('[data-dz]').count()==0); D.wait_for_timeout(500); D.screenshot(path=f'{OUT}/dz_team.png')
    # one match, two windows
    P.evaluate("document.hasFocus=()=>true"); D.evaluate(S,[{'t':'fight','do':'leave'}]); D.wait_for_timeout(400); D.evaluate(S,[{'t':'fight','do':'make','kind':'custom','rules':{'mission':'classic','bots':True},'open':False}]); D.wait_for_timeout(600)
    P.locator('nav').get_by_role('button',name='হোম').click(); b(D,'শুরু করো').last.click(); ok('the match opens where it was started', until(D, lambda: D.evaluate("!!globalThis.__dz"), 40)); P.wait_for_timeout(2500); ok('Plaxo says so in one sentence and goes on', P.evaluate("!globalThis.__dz")); P.screenshot(path=f'{OUT}/pc_elsewhere.png')
    until(D, lambda: D.evaluate("['ship','sky','play'].includes(__dz.hud.phase)"), 120); P.wait_for_timeout(1500); ok('it runs on without being thrown out', D.evaluate("!!__dz && !__dz.hud.over && __dz.hud.line!==false")); D.screenshot(path=f'{OUT}/dz_match.png')
    b(P,'তাস').first.click(); P.wait_for_timeout(300); P.evaluate(S,[{'t':'create','game':'rummy','opts':{}}]); D.wait_for_timeout(800); ok('a card table from the other app does not end it', D.evaluate("!!document.querySelector('[data-dz] canvas') && !__dz.hud.over")); P.evaluate('onShellBack()')
    # on a phone: the other app needs long to come to the front, and joins meanwhile. Plaxo must not open Dead Zone as well
    D.evaluate(S,[{'t':'fight','do':'leave'}]); F.evaluate(S,[{'t':'fight','do':'leave'}]); F.wait_for_timeout(500); G=app(br,'plaxo',False,412,915,True); b(G,'লগইন').wait_for(); G.wait_for_timeout(2300); sign(G,'Tawhid',False); G.locator('nav').wait_for(); until(G, lambda: G.evaluate("!!document.querySelector('nav')")); G.wait_for_timeout(600)
    bg="""()=>{ const w=globalThis.bgLine=new WebSocket(localStorage.getItem('server').replace('http','ws')+'/ws'); w.onopen=()=>w.send(JSON.stringify({t:'auth',token:localStorage.getItem('token'),active:false,bg:true,app:'dz',v:'9.9.9'})) }"""; G.evaluate(bg); G.wait_for_timeout(600)
    F.evaluate(S,[{'t':'fight','do':'make','kind':'squad','rules':{},'open':False},{'t':'fight','do':'invite','uid':me}]); G.get_by_role('alert').wait_for(); b(G.get_by_role('alert'),'যোগ দাও').click(); G.wait_for_timeout(1500); ok('nothing opens in Plaxo while the other app comes', G.locator('[data-dz]').count()==0)
    G.wait_for_timeout(5500); ok('and when it never comes, Plaxo opens the room itself', until(G, lambda: G.locator('[data-dz]').count()==1))
    real=[e for e in errs if 'WebSocket' not in e and 'net::' not in e]; ok('no errors on the pages', not real) if not real else print('ERRORS', real[:6]); print(f'ALL {n} PASSED' if not real else 'FAILED'); br.close(); sys.exit(1 if real else 0)
with sync_playwright() as pw:
    try: main(pw)
    except Exception as e: trouble(type(e), e, e.__traceback__); sys.exit(1)
