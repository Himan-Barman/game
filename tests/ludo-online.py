"""Private-room engine smoke check with isolated guest contexts.
Uses TEST_ORIGIN (default http://localhost:3000); closes its own match afterward.
"""
import json
import os
from playwright.sync_api import sync_playwright, expect

BASE=os.environ.get('TEST_ORIGIN','http://localhost:3000')
with sync_playwright() as p:
    browser=p.chromium.launch(channel='chrome',headless=True)
    contexts=[browser.new_context(viewport={'width':390,'height':844}),browser.new_context(viewport={'width':834,'height':1194})]
    for context in contexts:
        context.add_init_script("""(() => {
          const Original=window.WebSocket;window.testSockets=[];
          const override=TEST_SOCKET_PLACEHOLDER;
          window.WebSocket=class extends Original {constructor(...args){const game=!String(args[0]).includes('/_next/');if(override&&game)args[0]=override;super(...args);if(game)window.testSockets.push(this);}};
        })();""".replace('TEST_SOCKET_PLACEHOLDER',json.dumps(os.environ.get('TEST_SOCKET_URL'))))
    pages=[context.new_page() for context in contexts]
    messages=[[],[]];sent=[[],[]];errors=[]
    for index,page in enumerate(pages):
        page.on('pageerror',lambda error:errors.append(str(error)))
        def opened(socket,index=index):
            def record(payload,target):
                try: target.append(json.loads(payload))
                except (ValueError,TypeError): pass
            socket.on('framereceived',lambda payload:record(payload,messages[index]))
            socket.on('framesent',lambda payload:record(payload,sent[index]))
        page.on('websocket',opened)
    a,b=pages
    def latest(index=0): return next(message for message in reversed(messages[index]) if message['type']=='room' and message.get('state'))
    try:
        a.goto(BASE+'/play/ludo?mode=private')
        expect(a.locator('.connection-pill')).to_contain_text('Connected',timeout=10000)
        a.get_by_role('group',name='Number of players').get_by_role('button',name='2',exact=True).click()
        a.get_by_label('Guest name',exact=True).fill('QA Engine Host')
        a.get_by_role('button',name='Create room',exact=True).click()
        code=a.locator('.room-invite>span>strong').inner_text(timeout=10000)
        b.goto(BASE+'/play/ludo?mode=private&room='+code)
        expect(b.locator('.lobby-members')).to_be_visible(timeout=10000)
        for page in [b,a]:
            ready=page.get_by_role('button',name='I’m ready',exact=True)
            if ready.count(): ready.click()
        a.get_by_role('button',name='Start match',exact=True).click()
        for index,page in enumerate(pages):
            expect(page.locator('.play-arena')).to_be_visible(timeout=10000)
            own=next(message['id'] for message in messages[index] if message['type']=='welcome')
            expect(page.locator('.arena-seats--bottom .arena-seat').first).to_have_attribute('data-player-id',own)
        snapshot=latest()
        assert snapshot['state']['engineVersion']==2 and snapshot['state']['ruleset']=='broplay-classic-v1'
        b.reload();expect(b.locator('.play-arena')).to_be_visible(timeout=10000)
        assert latest(1)['state']==snapshot['state'] and latest(1)['deadline']==snapshot['deadline']
        print('Private room reconnect restores versioned state and original deadline',flush=True)
        success=False
        for attempt in range(45):
            state=latest()['state'];actor=state['players'][state['turn']]
            actor_index=next(index for index,stream in enumerate(messages) if any(message['type']=='welcome' and message['id']==actor['id'] for message in stream))
            page=pages[actor_index]
            if state['phase']=='roll':
                page.get_by_role('button',name='Roll dice',exact=True).click(timeout=10000)
            else:
                choices=[i for i,step in enumerate(state['tokens'][actor['id']]) if step<56 and ((step==-1 and state['dice']==6) or (step>=0 and step+state['dice']<=56))]
                if len(choices)==1:
                    for _ in range(100):
                        a.wait_for_timeout(50)
                        if latest()['state']['version']>state['version']: break
                    after=latest()['state']
                    assert after['version']==state['version']+1 and after['lastEvent']['kind']=='move'
                    assert after['tokens'][actor['id']]!=state['tokens'][actor['id']]
                    assert latest(1)['state']==after
                    success=True
                    print('Server automatic movement synchronized both clients with one version increment',flush=True)
                    break
                page.locator(f'.legal-token[data-player-id="{actor["id"]}"]').first.click(timeout=5000)
            for _ in range(100):
                a.wait_for_timeout(30)
                if latest()['state']['version']>state['version']: break
            assert latest()['state']['version']>state['version']
        assert success,'Did not reach a single-piece move'
        original=next(command for command in sent[0] if command['type']=='roll')
        old_acks=len([message for message in messages[0] if message['type']=='ack' and message['actionId']==original['actionId']])
        a.evaluate('command => window.testSockets.find(socket=>socket.readyState===1).send(JSON.stringify(command))',original)
        for _ in range(50):
            a.wait_for_timeout(50)
            acks=[message for message in messages[0] if message['type']=='ack' and message['actionId']==original['actionId']]
            if len(acks)>old_acks: break
        assert len(acks)>old_acks and acks[-1]['version']==original['version']+1
        print('Replayed request acknowledged its original committed version',flush=True)
        assert not errors,errors
    finally:
        if a.locator('.play-arena').count():
            a.get_by_role('button',name='Leave match',exact=True).click()
            a.locator('dialog').get_by_role('button',name='Leave match',exact=True).click()
            expect(a.locator('.play-arena')).to_have_count(0,timeout=10000)
            expect(b.get_by_role('dialog',name='Match results')).to_be_visible(timeout=10000)
            b.get_by_role('button',name='Close results',exact=True).click()
            b.get_by_role('button',name='Leave match',exact=True).click()
            b.get_by_role('dialog',name='Leave this match?').get_by_role('button',name='Leave match',exact=True).click()
            print('Leaving forfeits the seat and the opponent sees the result',flush=True)
        browser.close()
