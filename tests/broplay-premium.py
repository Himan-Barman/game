"""Check the homepage, board sizes, and online chat dock against a local build."""
import json
import os
import re
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

base=os.environ.get('TEST_ORIGIN','http://localhost:3100')
shots=Path('data/screenshots')
shots.mkdir(parents=True,exist_ok=True)
sizes=[(360,640),(390,844),(430,932),(834,1194),(1440,900),(844,390)]

def viewport_fits(page):
    assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')

def game_does_not_scroll(page):
    page.wait_for_function('''() => {
      const shell=document.querySelector('.play-shell');
      return shell && Math.abs(shell.getBoundingClientRect().height-(visualViewport?.height ?? innerHeight))<1;
    }''')
    assert page.evaluate('''() => {
      window.scrollTo(500,500);
      const root=document.documentElement;
      return scrollX===0 && scrollY===0 && root.scrollHeight<=innerHeight && root.scrollWidth<=innerWidth;
    }''')
    expect(page.locator('.play-shell')).to_have_css('position','fixed')

def start_local(page,mode,count):
    page.goto(base+'/play/ludo?mode='+mode)
    page.evaluate("sessionStorage.removeItem('broplay-match:local');sessionStorage.removeItem('broplay-match:computer')")
    page.reload()
    page.get_by_role('group',name='Number of players').get_by_role('button',name=str(count),exact=True).click()
    page.get_by_role('button',name='Start game',exact=True).click()
    expect(page.locator('.arena-seat')).to_have_count(count)

with sync_playwright() as p:
    browser=p.chromium.launch(channel='chrome',headless=True)
    mobile=browser.new_context(has_touch=True,viewport={'width':390,'height':844})
    a=mobile.new_page()
    a.goto(base+'/')
    for width,height in sizes:
        a.set_viewport_size({'width':width,'height':height})
        expect(a.locator('.home-feature').get_by_role('link',name='Play with friends')).to_be_visible()
        expect(a.locator('.home-feature').get_by_role('link',name='Play online')).to_be_visible()
        expect(a.locator('.home-mode')).to_have_count(4)
        expect(a.locator('.home-feature__facts')).to_contain_text('Ad-free')
        viewport_fits(a)
        if width in (390,1440):
            a.screenshot(path=str(shots/f'broplay-home-{width}.png'),full_page=True)
    for count in (2,4,6):
        start_local(a,'local',count)
        for width,height in sizes:
            a.set_viewport_size({'width':width,'height':height})
            game_does_not_scroll(a)
            board=a.locator('.ludo-board').bounding_box()
            die=a.get_by_role('button',name='Roll dice',exact=True).bounding_box()
            assert board and board['width']>=110 and board['y']>=0 and board['y']+board['height']<=height,(width,height,count,board)
            assert die and die['width']>=44 and die['height']>=44,(width,height,count,die)
            if width in (390,834,1440) and count in (4,6):
                a.screenshot(path=str(shots/f'broplay-{count}-seat-{width}.png'))

    start_local(a,'computer',2)
    a.evaluate("""() => {
      const random=crypto.getRandomValues.bind(crypto);
      crypto.getRandomValues=buffer=>{
        if(buffer instanceof Uint32Array&&buffer.length===1){buffer[0]=4;return buffer;}
        return random(buffer);
      };
    }""")
    a.get_by_role('button',name='Roll dice',exact=True).press('Enter')
    expect(a.locator('.arena-footer__event')).to_have_text(re.compile(r'You rolled 5\. No legal move\. Turn passed\.'))

    desktop=browser.new_context(viewport={'width':1440,'height':900})
    b=desktop.new_page()
    frames=[]
    a.on('websocket',lambda ws:ws.on('framereceived',lambda payload:frames.append(json.loads(payload))))
    for page in (a,b):
        page.goto(base+'/play/ludo?mode=online')
        page.get_by_role('group',name='Number of players').get_by_role('button',name='2',exact=True).click()
        page.get_by_role('button',name='Find players',exact=True).click()
    for page in (a,b):
        expect(page.locator('.arena-table')).to_be_visible()
        page.get_by_role('button',name='Open match chat',exact=True).click()

    for width,height in sizes:
        a.set_viewport_size({'width':width,'height':height})
        game_does_not_scroll(a)
        board=a.locator('.ludo-board').bounding_box()
        dock=a.get_by_role('complementary',name='Match chat').bounding_box()
        assert board and dock
        assert board['x']+board['width']<=dock['x']+1 or board['y']+board['height']<=dock['y']+1,(width,height,board,dock)
        expect(a.get_by_label('Chat message')).to_be_visible()
        if width in (390,834,1440):
            a.screenshot(path=str(shots/f'broplay-chat-{width}.png'))

    a.set_viewport_size({'width':390,'height':844})
    touch=mobile.new_cdp_session(a)
    touch.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':200,'y':420}]})
    touch.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':200,'y':210}]})
    touch.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
    game_does_not_scroll(a)
    a.get_by_label('Chat message').focus()
    a.evaluate("""() => {
      Object.defineProperty(visualViewport,'height',{value:380,configurable:true});
      visualViewport.dispatchEvent(new Event('resize'));
    }""")
    game_does_not_scroll(a)
    viewport_bottom=380
    for locator in (a.locator('.ludo-board'),a.get_by_label('Chat message'),a.get_by_role('button',name='Roll dice',exact=True)):
        box=locator.bounding_box()
        assert box and box['y']>=0 and box['y']+box['height']<=viewport_bottom,box
    a.evaluate("delete visualViewport.height; visualViewport.dispatchEvent(new Event('resize'));")

    a.get_by_label('Chat message').fill('The board is still playable')
    a.get_by_role('button',name='Send message').click()
    expect(b.get_by_text('The board is still playable')).to_be_visible()
    a.get_by_role('button',name='Nice move').click()
    expect(b.locator('.arena-seat__reaction')).to_be_visible()
    version=next(frame['state']['version'] for frame in reversed(frames) if frame.get('state'))
    a.get_by_role('button',name='Roll dice',exact=True).click()
    expect(a.locator('.arena-seat__dice .die-stage[data-rolling=true]')).to_be_visible()
    expect(a.locator('.arena-seat__dice .die-stage[data-rolling=true]')).to_be_hidden()
    assert any(frame.get('state',{}).get('version',0)>version for frame in frames)
    expect(a.get_by_label('Chat message')).to_be_visible()

    mobile.set_offline(True)
    expect(a.locator('.arena-footer__event')).to_contain_text('Disconnected')
    expect(a.get_by_role('button',name='Send message')).to_be_disabled()
    assert not a.get_by_role('button',name='Roll dice',exact=True).count()
    mobile.set_offline(False)
    expect(a.locator('.arena-footer__event')).not_to_contain_text('paused on this device',timeout=10000)
    resumed=next(frame for frame in reversed(frames) if frame.get('state'))
    assert resumed['state']['version']>version
    assert resumed['state']['lastRoll']

    inviter=browser.new_context(viewport={'width':390,'height':844},permissions=['clipboard-read','clipboard-write'])
    inviter.add_init_script("navigator.share=async data=>{window.sharedInvite=data.url;};")
    invite_page=inviter.new_page()
    invite_page.goto(base+'/play/ludo?mode=private')
    invite_page.get_by_role('button',name='Create room',exact=True).click()
    code=invite_page.locator('.room-invite strong').inner_text()
    invite_page.get_by_role('button',name='Copy invitation link',exact=True).click()
    expect(invite_page.get_by_role('status').filter(has_text='Invitation link copied.')).to_have_count(1)
    invite_url=base+'/play/ludo?mode=private&room='+code
    assert invite_page.evaluate('navigator.clipboard.readText()')==invite_url
    invite_page.get_by_role('button',name='Share',exact=True).click()
    assert invite_page.evaluate('window.sharedInvite')==invite_url
    invite_page.get_by_role('button',name='Leave room',exact=True).click()
    invite_page.goto(base+'/')
    invite_page.evaluate('window.scrollTo(0,160)')
    invite_page.wait_for_function('scrollY>0')
    print('PASS: guest homepage, 2/4/6 seats at six sizes, fixed viewport during a swipe and keyboard resize, keyboard dice, docked chat, reactions, reconnect, and invite sharing.')
    browser.close()
