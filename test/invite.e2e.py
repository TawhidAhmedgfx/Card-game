"""Three phones call each other into a Dead Zone room, against an empty server: python3 test/invite.e2e.py [url] [folder for pictures]"""
import json, sys, time, urllib.request
from playwright.sync_api import sync_playwright
URL=sys.argv[1] if len(sys.argv)>1 else 'http://localhost:8787'; OUT=sys.argv[2] if len(sys.argv)>2 else '/tmp/inv36'; import os; os.makedirs(OUT, exist_ok=True); errs=[]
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
    for i,(w,h) in enumerate([(800,360),(390,844),(800,370)]):
        c=br.new_context(viewport={'width':w,'height':h},has_touch=True,device_scale_factor=2,permissions=['microphone']); p=c.new_page(); p.set_default_timeout(15000); p.on('pageerror',lambda e:errs.append(str(e))); p.on('console',lambda m:errs.append(m.text) if m.type=='error' else None)
        p.add_init_script('Element.prototype.requestFullscreen=async()=>{}'); p.add_init_script("if(!localStorage.getItem('prefs'))localStorage.setItem('prefs',JSON.stringify({music:false}))"); p.goto(URL); P.append(p)
    A,B,C=P
    for p,n in zip(P,['Tawhid','Rafi','Ayon']): signup(p,n)
    # friends straight over the line of each phone
    S=lambda p,m: p.evaluate('''async m=>{const w=new WebSocket(location.origin.replace('http','ws')+'/ws');await new Promise(o=>w.onopen=o);w.send(JSON.stringify({t:'auth',token:localStorage.getItem('token'),active:false,v:'9.9.9'}));return await new Promise(o=>{w.onmessage=e=>{const x=JSON.parse(e.data);if(x.t==='hello'){for(const q of m)w.send(JSON.stringify(q));setTimeout(()=>{w.close();o(x.me)},250)}}})}''',m)
    ids=[S(p,[]) for p in P]
    for i in (1,2): S(A,[{'t':'friend','uid':ids[i],'do':'add'}]); S(P[i],[{'t':'friend','uid':ids[0],'do':'accept'}])
    def zone(p): b(p,'ডেড জোন').first.click(); b(p,'নামানো শুরু').click(); b(p,'ডাকো').first.wait_for(timeout=120000)
    zone(A); zone(C); A.wait_for_timeout(500)
    b(A,'ডাকো').first.click(); until('Ayon is there, in the lobby', lambda: A.get_by_text('লবিতে আছে').count()==1); A.wait_for_timeout(300); shot(A,'1_now')
    A.get_by_role('radio',name='সব বন্ধু').click(); A.wait_for_timeout(200); shot(A,'2_all')
    A.get_by_label('নাম লিখে খোঁজো').fill('raf'); until('search finds one', lambda: A.get_by_role('listitem').count()==1); A.get_by_role('listitem').get_by_role('button').click(); until('sent', lambda: b(A,'পাঠানো হয়েছে').count()==1)
    until('Rafi sees the card', lambda: B.get_by_role('alert').get_by_text('তোমাকে ডেড জোনে ডাকছে').count()==1); B.wait_for_timeout(200); shot(B,'3_card'); assert not B.get_by_role('status').count(), 'no second message above it'
    b(B,'পরে',True).click(); until('Tawhid hears it', lambda: A.get_by_text('Rafi পরে আসবে').count()); shot(A,'4_later')
    A.get_by_label('নাম লিখে খোঁজো').fill(''); A.get_by_role('radio',name='এখন খেলছে').click(); A.get_by_role('listitem').get_by_role('button').click(); until('card in the lobby', lambda: C.get_by_role('alert').count()==1); C.wait_for_timeout(200); shot(C,'5_lobby'); b(C,'যোগ দাও').click(); until('Ayon has joined', lambda: A.get_by_text('Ayon যোগ দিয়েছে').count()); until('Ayon stands in the room', lambda: b(C,'রেডি হও').count())
    b(C,'রুম ছাড়ো').click() if b(C,'রুম ছাড়ো').count() else C.locator('[data-dz] button').filter(has=C.locator('svg.lucide-log-out')).first.click(); C.wait_for_timeout(500)
    # in a match alone: small
    C.locator('[data-dz]').get_by_role('button',name='একা').first.click() if C.locator('[data-dz]').get_by_role('button',name='একা').count() else b(C,'প্র্যাকটিস').first.click(); C.wait_for_timeout(500); shot(C,'6_alone'); C.get_by_role('dialog').get_by_role('button').last.click(); until('match runs', lambda: C.evaluate('!!globalThis.__dz && __dz.hud.phase==="play"'),90); C.wait_for_timeout(2500)
    A.evaluate('0'); A.wait_for_timeout(1000*max(0,1)); until('again after 30 seconds', lambda: A.get_by_role('listitem').get_by_role('button',name='ডাকো').count()>=1 and not A.get_by_role('listitem').get_by_role('button',name='পাঠানো হয়েছে').count(),50); A.get_by_role('listitem').get_by_role('button').first.click(); until('small card in the match', lambda: C.get_by_role('alert').count()==1,20); C.wait_for_timeout(300); shot(C,'7_match'); b(C,'যোগ দাও').click(); C.wait_for_timeout(1200); until('out of the practice into the room', lambda: b(C,'রেডি হও').count())
    # the team is gone
    A.keyboard.press('Escape'); B.wait_for_timeout(200); shot(A,'8_team'); b(B,'মেসেজ').first.click() if b(B,'মেসেজ').count() else None
    b(A.locator('[data-dz]'),'রুম ছাড়ো').first.click() if b(A.locator('[data-dz]'),'রুম ছাড়ো').count() else A.locator('[data-dz] button').filter(has=A.locator('svg.lucide-x')).first.click(); A.wait_for_timeout(300)
    for p in (A,C): p.evaluate('0')
    S(A,[{'t':'fight','do':'leave'}]); S(C,[{'t':'fight','do':'leave'}]); B.wait_for_timeout(500); code=S(B,[]);
    B.evaluate("0"); B.locator('nav').get_by_role('button',name='ইনবক্স').click(); B.wait_for_timeout(300); B.get_by_text('Tawhid').first.click(); B.wait_for_timeout(300); b(B,'রুমে ঢোকো').last.click(); until('kind word about a team that is gone', lambda: B.get_by_role('alert').get_by_text('দলটা এখন আর নেই').count()); B.wait_for_timeout(200); shot(B,'9_gone')
    b(B,'নতুন দল বানাও').click(); until('Tawhid is called into the new team', lambda: A.get_by_role('alert').get_by_text('Rafi').count(),20); A.wait_for_timeout(200); shot(A,'10_back')
    assert not errs, errs[:5]; print('ALL INVITE PICTURES TAKEN, NO ERRORS')
