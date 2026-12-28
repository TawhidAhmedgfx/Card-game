"""Tagging with @ on the screen, against an empty server: python3 test/tags.e2e.py [url] [folder for pictures]"""
import os, sys, time
from playwright.sync_api import sync_playwright
URL=sys.argv[1] if len(sys.argv)>1 else 'http://localhost:8787'; OUT=sys.argv[2] if len(sys.argv)>2 else '/tmp/tags'; os.makedirs(OUT, exist_ok=True); errs=[]; n=0; PAGES=[]
def b(p, name, exact=False): return p.get_by_role('button', name=name, exact=exact)
def ok(what, x=True):
    global n; assert x, what; n+=1; print('ok  ', what, flush=True)
def until(p, what, f, secs=20):
    end=time.time()+secs
    while time.time()<end:
        try:
            if f(): return ok(what)
        except Exception: pass
        p.wait_for_timeout(100)
    raise AssertionError(what)
def app(br, name, w=412, h=915, touch=True):
    c=br.new_context(viewport={'width':w,'height':h}, has_touch=touch, is_mobile=touch); p=c.new_page(); PAGES.append(p); p.set_default_timeout(20000); p.on('pageerror', lambda e: errs.append(f'{name}: {e}')); p.on('console', lambda m: errs.append(f'{name}: {m.text}') if m.type=='error' and 'favicon' not in m.text else None)
    c.route(lambda u: not u.startswith((URL, 'data:', 'blob:')), lambda r: r.abort())
    p.goto(URL); b(p,'নতুন অ্যাকাউন্ট').click(); p.get_by_label('নাম').fill(name); p.get_by_label('গোপন পিন').fill('4321'); p.locator('form button[type=submit], form button').last.click(); p.locator('nav').wait_for(); return p
def main(pw):
    assert 'localhost' in URL or '127.0.0.1' in URL, 'only against a server on this machine'
    br=pw.chromium.launch(); R=app(br,'Rafi Ahmed'); S=app(br,'Sumon',1280,800,False); M=app(br,'Mim Akter'); T=app(br,'Tawhid'); L=lambda p: p.get_by_role('listbox')
    # ---- a post ----
    b(T,'কী ভাবছ').first.click(); box=T.locator('.page textarea'); box.press_sequentially('Aj raate khela, @', delay=15); until(T,'an @ opens the list', lambda: L(T).get_by_role('option').count()==3); T.wait_for_timeout(250); T.screenshot(path=f'{OUT}/1_list.png')
    box.press_sequentially('raf', delay=15); until(T,'letters make it shorter', lambda: L(T).get_by_role('option').count()==1); L(T).get_by_text('Rafi Ahmed').tap(); until(T,'a tap puts the name in', lambda: box.input_value()=='Aj raate khela, @Rafi Ahmed '); ok('the list closes', L(T).count()==0); ok('the keyboard stays', T.evaluate("document.activeElement.tagName")=='TEXTAREA')
    box.press_sequentially('ar @mim', delay=15); L(T).get_by_text('Mim Akter').tap(); box.press_sequentially('thakis!\nKe ke asbi?', delay=5); T.wait_for_timeout(200); ok('both names light up', T.locator('.page [aria-hidden] > span').count()==2)
    a=box.bounding_box(); q=T.locator('.page [aria-hidden]:has(> span)').first.bounding_box(); ok('the light lies exactly behind the words', all(abs(a[k]-q[k])<1 for k in a)); T.screenshot(path=f'{OUT}/2_compose.png'); b(T,'পোস্ট করো').click()
    until(R,'the tagged one sees a note at once', lambda: R.get_by_text('তোমাকে একটা পোস্টে ট্যাগ করেছে').count()); R.wait_for_timeout(350); R.screenshot(path=f'{OUT}/4_toast.png')
    until(S,'names in the post are links', lambda: S.locator('article').first.get_by_role('link').count()==2); S.screenshot(path=f'{OUT}/3_feed_pc.png')
    R.locator('article').first.get_by_role('link',name='Mim Akter').tap(); until(R,'a tap on a name opens that person', lambda: R.get_by_role('dialog').get_by_text('Mim Akter').count()); R.wait_for_timeout(300); R.screenshot(path=f'{OUT}/5_person.png'); R.reload(); R.locator('nav').wait_for()
    # ---- the list of notes ----
    b(R,'নোটিফিকেশন').first.click(); row=R.locator('.page li').first; until(R,'it is in the list of notes', lambda: 'তোমাকে একটা পোস্টে ট্যাগ করেছে' in row.inner_text() and 'Tawhid' in row.inner_text()); R.wait_for_timeout(250); R.screenshot(path=f'{OUT}/6_notes.png'); row.locator('button').first.tap(); R.get_by_label('কমেন্ট লেখো').wait_for(); ok('a tap on the note opens the post')
    # ---- a comment, with the keyboard of a phone open ----
    R.set_viewport_size({'width':412,'height':520}); c=R.get_by_label('কমেন্ট লেখো'); c.press_sequentially('Ami achi @', delay=15); until(R,'the list opens over the comment box', lambda: L(R).get_by_role('option').count()==3); R.wait_for_timeout(200); R.screenshot(path=f'{OUT}/7_comment.png')
    x,y=L(R).bounding_box(),c.bounding_box(); ok('it does not cover the box', x['y']>=0 and x['y']+x['height']<=y['y']); L(R).get_by_text('Tawhid').tap(); until(R,'chosen', lambda: c.input_value()=='Ami achi @Tawhid '); R.get_by_label('পাঠাও').click(); R.set_viewport_size({'width':412,'height':915})
    until(R,'the name in the comment is a link', lambda: R.locator('.page ul').get_by_role('link',name='Tawhid').count()); R.wait_for_timeout(300); R.screenshot(path=f'{OUT}/8_post.png'); until(T,'he hears it', lambda: T.get_by_text('একটা কমেন্টে তোমাকে ট্যাগ করেছে').count())
    # ---- with the keys of a PC ----
    S.locator('article').first.get_by_role('button',name='কমেন্ট').first.click(); c=S.get_by_label('কমেন্ট লেখো'); c.click(); c.press_sequentially('@', delay=15); until(S,'the list on a PC', lambda: L(S).get_by_role('option').count()==3); second=L(S).get_by_role('option').nth(1).locator('b').inner_text(); c.press('ArrowDown'); S.wait_for_timeout(150); S.screenshot(path=f'{OUT}/9_pc.png'); c.press('Enter'); until(S,'arrows and Enter choose', lambda: c.input_value()==f'@{second} ')
    c.press_sequentially('@', delay=15); L(S).wait_for(); c.press('Escape'); until(S,'Escape closes the list only', lambda: L(S).count()==0 and c.is_visible()); c.press('Backspace'); c.press_sequentially('ki khobor'); c.press('Enter'); until(S,'Enter sends', lambda: c.input_value()=='' and S.locator('.page ul').get_by_text('ki khobor').count())
    c.fill('mail: me@home.com'); S.wait_for_timeout(400); ok('an address opens nothing', L(S).count()==0); ok('no errors on the pages', not errs)
    br.close()
def trouble(k, e, tb):
    for i,p in enumerate(PAGES):
        try: p.screenshot(path=f'{OUT}/fail{i}.png')
        except Exception: pass
    print(errs[:5]); sys.__excepthook__(k, e, tb)
with sync_playwright() as pw:
    try: main(pw)
    except BaseException as e: trouble(type(e), e, e.__traceback__); sys.exit(1)
print(f'ALL PASSED: {n}')
