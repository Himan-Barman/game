"""Run with the dev web + game servers and DEV_DATABASE_DIR configured.
Uses isolated test contexts, never an existing signed-in browser profile.
Requires: pip install playwright; Chrome installed.
"""
import json
import re
import os
import time
import urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

BASE=os.environ.get('TEST_ORIGIN','http://localhost:3000')
shots=Path('data/screenshots')
shots.mkdir(parents=True,exist_ok=True)
suffix=str(int(time.time()))
errors=[]
mailbox=Path(os.environ.get('DEV_MAILBOX_FILE','data/dev-email.jsonl'))
for attempt in range(30):
    try:
        if json.load(urllib.request.urlopen(BASE+'/api/config',timeout=2)).get('email'): break
    except Exception: pass
    time.sleep(.5)
else: raise RuntimeError('The game API and development mailbox must be ready before this test.')

def latest_mail(email,purpose):
    assert mailbox.exists(),f'Dev mailbox missing: {mailbox}'
    messages=[json.loads(line) for line in mailbox.read_text(encoding='utf-8').splitlines()]
    return next(item for item in reversed(messages) if item['email']==email and item['purpose']==purpose)

def register(page,number):
    page.goto(BASE+'/register')
    page.wait_for_load_state('networkidle')
    page.get_by_label('Username',exact=True).fill('qa_'+suffix+'_'+str(number))
    email='qa'+suffix+str(number)+'@example.com'
    page.get_by_label('Email',exact=True).fill(email)
    expect(page.get_by_label('Username',exact=True)).to_have_value('qa_'+suffix+'_'+str(number))
    page.get_by_role('button',name='Email me a code',exact=True).click()
    expect(page.get_by_label('Verification code',exact=True)).to_be_visible()
    page.reload()
    expect(page.get_by_label('Verification code',exact=True)).to_be_visible()
    page.get_by_label('Verification code',exact=True).fill(latest_mail(email,'signup')['token'])
    page.get_by_role('button',name='Verify email',exact=True).click()
    expect(page.get_by_label('Display name',exact=True)).to_be_visible()
    page.reload()
    expect(page.get_by_label('Display name',exact=True)).to_be_visible()
    page.get_by_label('Display name',exact=True).fill('Player '+str(number))
    page.get_by_label('Password',exact=True).fill('Test only password 2026!')
    page.get_by_label('Confirm password',exact=True).fill('Test only password 2026!')
    page.get_by_role('button',name='Create account',exact=True).click()
    page.wait_for_url('**/profile?setup=1')
    assert latest_mail(email,'welcome')
    page.get_by_label('About you',exact=True).fill('Always up for a good game.')
    page.get_by_role('button',name='Save details',exact=True).click()
    expect(page.get_by_text('Saved.',exact=True)).to_be_visible()
    page.get_by_role('tab',name='Avatar',exact=True).click()
    page.get_by_role('radio',name='crown',exact=True).check()
    page.get_by_role('button',name='Save avatar',exact=True).click()
    expect(page.get_by_text('Avatar updated.',exact=True)).to_be_visible()
    page.get_by_role('tab',name='Overview',exact=True).click()
    expect(page.get_by_role('heading',name='Player '+str(number),exact=True)).to_be_visible()
    expect(page.locator('.profile-detail-grid')).to_contain_text(email)
    expect(page.locator('.profile-detail-grid')).to_contain_text('Always up for a good game.')
    expect(page.locator('.profile-detail-grid')).to_contain_text(re.compile(r'\d{8}'))
    expect(page.locator('.account-top__section')).to_contain_text('@qa_'+suffix+'_'+str(number))
    expect(page.get_by_role('link',name='Open profile')).to_be_visible()
    cookies=page.context.cookies()
    assert next(cookie for cookie in cookies if cookie['name']=='broplay_session')['httpOnly']
    assert not any(cookie['name']=='broplay_signup' for cookie in cookies)

with sync_playwright() as p:
    browser=p.chromium.launch(channel='chrome',headless=True,args=[
        '--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream',
        '--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader',
    ])
    contexts=[browser.new_context(viewport={'width':1440,'height':900},permissions=['microphone']) for _ in range(2)]
    pages=[context.new_page() for context in contexts]
    frames=[[],[]]
    for index,page in enumerate(pages):
        page.on('pageerror',lambda error:errors.append(str(error)))
        def socket_open(socket,index=index):
            def received(payload):
                try: frames[index].append(json.loads(payload))
                except (ValueError,TypeError): pass
            socket.on('framereceived',received)
        page.on('websocket',socket_open)
        register(page,index+1)
    a,b=pages
    friend_id=b.locator('.profile-detail-grid strong').nth(1).inner_text()
    a.goto(BASE+'/friends')
    a.get_by_label('Search by username or player ID',exact=True).fill(friend_id)
    a.get_by_role('button',name='Search',exact=True).click()
    expect(a.locator('.friends-person')).to_contain_text('Player 2')
    expect(a.locator('.friends-person__online')).to_have_text('Online')
    b.goto(BASE+'/friends')
    expect(b.locator('.friends-person')).to_have_count(0)
    a.get_by_role('button',name='Options for Player 2').click()
    a.get_by_role('button',name='Add friend',exact=True).click()
    expect(a.get_by_text('Friend request sent.',exact=True)).to_be_visible()
    expect(b.locator('.friends-person')).to_contain_text('Player 1')
    b.get_by_role('button',name='Options for Player 1').click()
    b.get_by_role('button',name='Accept request',exact=True).click()
    a.get_by_role('button',name='Options for Player 2').click()
    expect(a.get_by_role('button',name='Remove friend',exact=True)).to_be_visible()
    a.get_by_role('button',name='Options for Player 2').click()
    a.get_by_role('link',name='Open chat with Player 2').click()
    a.wait_for_url('**/chats/*')
    expect(a.get_by_role('link',name='Back to chats')).to_be_visible()
    expect(a.get_by_role('button',name='Conversation options')).to_be_visible()
    a.get_by_label('Message',exact=True).fill('Direct browser hello')
    a.get_by_role('button',name='Send message',exact=True).click()
    b.get_by_role('link',name='Open chat with Player 1').click()
    b.wait_for_url('**/chats/*')
    expect(b.locator('.direct-chats__bubble',has_text='Direct browser hello')).to_be_visible()
    b.get_by_label('Message',exact=True).fill('Hey there!')
    b.get_by_role('button',name='Send message',exact=True).click()
    expect(a.locator('.direct-chats__bubble',has_text='Hey there!')).to_be_visible()
    a.get_by_role('link',name='Back to chats').click()
    a.wait_for_url('**/chats')
    expect(a.get_by_role('link',name='Open chat with Player 2')).to_be_visible()
    expect(a.locator('.direct-chats__thread')).to_have_count(0)
    a.goto(BASE+'/home')
    b.goto(BASE+'/friends')
    expect(b.locator('.friends-person__online')).to_have_text('Online')
    a.locator('.account-nav').get_by_role('button',name='Sign out').click()
    a.wait_for_url(BASE+'/')
    expect(b.locator('.friends-person__online')).to_have_count(0)
    a.goto(BASE+'/login')
    a.get_by_label('Email',exact=True).fill('qa'+suffix+'1@example.com')
    a.get_by_label('Password',exact=True).fill('Test only password 2026!')
    a.get_by_role('button',name='Sign in',exact=False).click()
    a.wait_for_url('**/home')
    expect(a.locator('.account-top__brand')).to_contain_text('@qa_'+suffix+'_1')
    expect(b.locator('.friends-person__online')).to_have_text('Online')
    a.set_viewport_size({'width':320,'height':568})
    a.goto(BASE+'/home')
    expect(a.get_by_label('Six-digit room ID',exact=True)).to_be_visible()
    expect(a.get_by_role('heading',name='Home',exact=True)).to_have_count(0)
    expect(a.locator('.account-bottom-nav a[aria-current="page"]')).to_have_css('border-radius','999px')
    assert not a.evaluate('document.documentElement.scrollHeight>innerHeight || document.documentElement.scrollWidth>innerWidth')
    a.set_viewport_size({'width':1440,'height':900})
    a.screenshot(path=str(shots/'home.png'))
    a.locator('.player-home__mode[href$="mode=private"]').click()
    expect(a.get_by_role('heading',name='Private room',exact=True)).to_be_visible()
    expect(a.locator('.setup-profile')).to_contain_text('Player 1')
    expect(a.get_by_label('Guest name',exact=True)).to_have_count(0)
    a.get_by_role('button',name='3',exact=True).click()
    a.get_by_role('button',name='Create room',exact=True).click()
    code=a.locator('.room-invite strong').inner_text()
    assert re.fullmatch(r'\d{6}',code)
    expect(a.get_by_text('Your table is ready.',exact=True)).to_have_count(0)
    b.goto(BASE+'/home')
    b.get_by_label('Six-digit room ID',exact=True).fill(code)
    b.get_by_role('button',name='Join match',exact=True).click()
    b.get_by_role('button',name='ready',exact=False).click()
    guest_context=browser.new_context(viewport={'width':390,'height':844})
    guest_page=guest_context.new_page()
    guest_page.on('pageerror',lambda error:errors.append(str(error)))
    guest_page.goto(BASE+'/play/ludo?mode=private&room='+code)
    guest_page.get_by_role('button',name='ready',exact=False).click()
    a.get_by_role('button',name='Start match',exact=False).click()
    for page in [*pages,guest_page]: page.wait_for_selector('.board-stage')
    assert a.locator('.play-header').count()==0
    for page in [*pages,guest_page]: page.get_by_role('button',name='Open match chat').click()
    a.get_by_label('Chat message',exact=True).fill('Browser integration hello')
    a.get_by_role('button',name='Send message',exact=True).click()
    expect(b.get_by_text('Browser integration hello',exact=True)).to_be_visible()
    expect(guest_page.get_by_text('Browser integration hello',exact=True)).to_be_visible()
    a.wait_for_timeout(1600)
    a.locator('.match-chat-recipient summary').click()
    a.locator('.match-room-panel .audience-picker').get_by_role('button',name='Player 2').click()
    a.get_by_label('Chat message',exact=True).fill('Only Player 2')
    a.get_by_role('button',name='Send message',exact=True).click()
    expect(b.get_by_text('Only Player 2',exact=True)).to_be_visible()
    expect(guest_page.get_by_text('Only Player 2',exact=True)).to_have_count(0)
    a.wait_for_timeout(1600)
    a.locator('.match-chat-recipient summary').click()
    a.locator('.match-room-panel .audience-picker button').last.click()
    a.get_by_label('Chat message',exact=True).fill('To both players')
    a.get_by_role('button',name='Send message',exact=True).click()
    expect(b.get_by_text('To both players',exact=True)).to_be_visible()
    expect(guest_page.get_by_text('To both players',exact=True)).to_be_visible()
    a.get_by_role('button',name='Nice move').click()
    expect(b.locator('.arena-seat__reaction')).to_have_text('👏')
    a.get_by_role('button',name='Roll dice',exact=False).click()
    a.wait_for_selector('.arena-seat__dice .die-stage[data-rolling="true"]')
    a.screenshot(path=str(shots/'dice.png'))
    a.wait_for_selector('.arena-seat__dice .die-stage[data-rolling="true"]',state='hidden')
    state_a=[frame['state'] for frame in frames[0] if frame.get('state')][-1]
    state_b=[frame['state'] for frame in frames[1] if frame.get('state')][-1]
    assert state_a==state_b,'Independent clients diverged'
    assert state_a['lastRoll']['value'] in range(1,7)
    for page in pages:
        page.get_by_role('button',name='Close panel').click()
    a.get_by_role('button',name='Microphone controls',exact=True).click()
    b.get_by_role('button',name='Speaker controls',exact=True).click()
    for page in pages:
        expect(page.locator('.arena-voice__player button[data-enabled="false"]')).to_have_count(2)
    a.get_by_role('button',name='Speak to Player 2',exact=True).click()
    expect(a.get_by_text('Waiting for player',exact=True)).to_be_visible()
    b.get_by_role('button',name='Hear Player 1',exact=True).click()
    for page in pages:
        expect(page.locator('.arena-voice__panel').get_by_text('Connected',exact=True)).to_be_visible(timeout=20000)
    a.get_by_role('button',name='Stop speaking to Player 2',exact=True).click()
    expect(a.get_by_role('button',name='Speak to Player 2',exact=True)).to_be_visible()
    expect(b.get_by_text('Waiting for player',exact=True)).to_be_visible()
    b.reload()
    b.wait_for_selector('.board-stage')
    b.get_by_role('button',name='Speaker controls',exact=True).click()
    expect(b.get_by_role('button',name='Hear Player 1',exact=True)).to_be_visible()
    assert [frame for frame in frames[1] if frame.get('type')=='welcome'][-1]['name']=='Player 2'
    expect(a.locator('.arena-footer').get_by_role('button',name='Leave match')).to_have_count(0)
    a.keyboard.press('Escape')
    a.get_by_role('button',name='Leave match',exact=True).click()
    confirm=a.get_by_role('dialog',name='Leave this match?')
    expect(confirm).to_be_visible()
    a.mouse.click(3,3)
    expect(confirm).to_be_hidden()
    expect(a.locator('.board-stage')).to_be_visible()
    a.get_by_role('button',name='Leave match',exact=True).click()
    confirm.get_by_role('button',name='Leave match',exact=True).click()
    a.wait_for_url('**/home')
    expect(b.locator('.arena-seat',has_text='Player 1')).to_contain_text('Left match')
    expect(b.locator('.board-stage')).to_be_visible()
    guest_page.get_by_role('button',name='Leave match',exact=True).click()
    guest_page.get_by_role('dialog',name='Leave this match?').get_by_role('button',name='Leave match',exact=True).click()
    guest_page.wait_for_url(BASE+'/')
    expect(b.get_by_role('dialog',name='Match results')).to_contain_text('Player 2')
    a.goto(BASE+'/history')
    a.get_by_role('button',name=re.compile('Player 2 won')).click()
    result=a.get_by_role('dialog',name='Match result')
    expect(result.get_by_role('listitem')).to_have_count(3)
    expect(result.locator('.history-result__hero')).to_contain_text('Player 2')
    a.mouse.click(3,3)
    expect(result).to_be_hidden()
    a.goto(BASE+'/settings')
    expect(a.get_by_role('heading',name='Settings',exact=True)).to_be_visible()
    a.get_by_role('tab',name='Password',exact=True).click()
    a.get_by_label('Current password',exact=True).first.fill('Test only password 2026!')
    a.get_by_label('New password',exact=True).fill('Changed test password 2026!')
    a.get_by_label('Confirm new password',exact=True).fill('Changed test password 2026!')
    a.get_by_role('button',name='Update password',exact=True).click()
    expect(a.get_by_text('Password changed. Other sessions have been signed out.',exact=True)).to_be_visible()
    for width,height in [(1440,900),(390,844),(360,640),(844,390)]:
        a.set_viewport_size({'width':width,'height':height})
        a.evaluate("sessionStorage.removeItem('broplay-match:local')")
        a.goto(BASE+'/play/ludo?mode=local')
        assert not a.evaluate('document.documentElement.scrollHeight>innerHeight || document.documentElement.scrollWidth>innerWidth')
        a.get_by_role('button',name='Start game',exact=False).click()
        a.wait_for_selector('.board-stage')
        assert not a.evaluate('document.documentElement.scrollHeight>innerHeight || document.documentElement.scrollWidth>innerWidth')
        a.screenshot(path=str(shots/f'game-{width}.png'))
        if width == 390:
            a.evaluate("""() => {
                const rolls = [5, 2];
                const random = crypto.getRandomValues.bind(crypto);
                crypto.getRandomValues = buffer => {
                    if (!(buffer instanceof Uint32Array && buffer.length === 1 && rolls.length)) return random(buffer);
                    buffer[0] = rolls.shift();
                    return buffer;
                };
            }""")
            a.get_by_role('button',name='Roll dice',exact=True).click()
            pieces = a.locator('.ludo-board .legal-token')
            expect(pieces).to_have_count(4)
            expect(a.locator('.arena-footer button',has_text='Piece')).to_have_count(0)
            a.get_by_role('button',name='Move Player 1 token 1',exact=True).click()
            expect(a.locator('.ludo-board .game-token[data-step="0"]')).to_have_count(1)
            a.get_by_role('button',name='Roll dice',exact=True).click()
            expect(pieces).to_have_count(1)
            a.evaluate("""() => {
                window.pawnSteps = [];
                new MutationObserver(records => {
                    for (const record of records) window.pawnSteps.push(Number(record.target.dataset.step));
                }).observe(document.querySelector('.ludo-board'), {subtree: true, attributes: true, attributeFilter: ['data-step']});
            }""")
            expect(a.locator('.ludo-board .game-token[data-step="3"]')).to_have_count(1)
            assert a.evaluate('window.pawnSteps') == [1, 2, 3]
    a.goto(BASE+'/settings')
    expect(a.locator('.account-top__section')).to_contain_text('@qa_'+suffix+'_1')
    assert not errors,errors
    browser.close()
    print(json.dumps({'passed':True,'checks':['verified registration and welcome email','profile details and avatar','player ID friend search','live friend presence','direct chat between accounts','six-digit private room joined from Home','HttpOnly sessions','independent clients','public, private and multi-recipient room chat','quick reactions','dice while chat is open','highlighted pieces and square-by-square movement','independent microphone and speaker opt-in','per-player mute','reconnect','individual forfeit and winner in History','password change','desktop and mobile overflow'],'consoleErrors':errors}))
