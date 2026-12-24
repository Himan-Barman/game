"""Verify the private sticker picker against a local frontend and game server."""
import json
import os
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

base=os.environ.get('TEST_ORIGIN','http://localhost:3100')
shots=Path('data/screenshots')
shots.mkdir(parents=True,exist_ok=True)

with sync_playwright() as p:
    browser=p.chromium.launch(channel='chrome',headless=True)
    contexts=[browser.new_context(viewport={'width':width,'height':height},has_touch=index==1) for index,(width,height) in enumerate([(1440,900),(360,640),(834,1194),(390,844),(430,932),(390,844)])]
    pages=[context.new_page() for context in contexts]
    frames=[[] for _ in pages]
    for page,events in zip(pages,frames):
        page.on('websocket',lambda socket,events=events:socket.on('framereceived',lambda payload:events.append(json.loads(payload))))
        page.goto(base+'/play/ludo?mode=online')
        page.get_by_role('group',name='Number of players').get_by_role('button',name='6',exact=True).click()
        page.get_by_role('button',name='Find players',exact=True).click()
    for page in pages:
        expect(page.locator('.arena-seat')).to_have_count(6)
        expect(page.locator('.arena-seat__sticker')).to_have_count(5)
    recipient_id=next(event['id'] for event in frames[0] if event['type']=='welcome')
    sender_id=next(event['id'] for event in frames[1] if event['type']=='welcome')
    recipient,sender,observer=pages[:3]
    target=sender.locator(f'[data-player-id="{recipient_id}"] .arena-seat__sticker')
    target.tap()
    picker=sender.get_by_role('complementary',name='Stickers for',exact=False)
    expect(picker).to_be_visible()
    grid=picker.get_by_role('group',name='Animated stickers')
    options=grid.get_by_role('button')
    expect(options).to_have_count(64)
    assert not picker.inner_text().strip()
    for label in ['Angry','Annoyed','Sorry','Irritated','Enjoy','Cry','OK']:
        expect(picker.get_by_role('button',name=f'Send {label}',exact=True)).to_be_visible()
    sender.wait_for_function("document.querySelector('.sticker-picker img')?.naturalWidth===72")
    for control in (picker,picker.get_by_role('button',name='Close stickers'),sender.get_by_role('button',name='Open match chat')):
        bounds=control.bounding_box()
        assert bounds and bounds['x']>=0 and bounds['x']+bounds['width']<=360 and bounds['y']+bounds['height']<=640,bounds
    sender.screenshot(path=str(shots/'ludo-stickers-mobile.png'))
    assert sender.evaluate('document.documentElement.scrollHeight<=innerHeight && document.documentElement.scrollWidth<=innerWidth')
    sender.locator('.ludo-board').tap()
    expect(picker).to_be_hidden()
    target.tap()
    viewport=grid.bounding_box()
    assert viewport and grid.evaluate('element=>element.scrollHeight>element.clientHeight')
    touch=contexts[1].new_cdp_session(sender)
    x=round(viewport['x']+viewport['width']/2)
    y=round(viewport['y']+viewport['height']-12)
    for _ in range(2):
        touch.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'x':x,'y':y}]})
        for distance in range(20,181,20):
            touch.send('Input.dispatchTouchEvent',{'type':'touchMove','touchPoints':[{'x':x,'y':y-distance}]})
        touch.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
    sender.wait_for_function("document.querySelector('.sticker-picker__grid')?.scrollTop>0",timeout=3000)
    last=picker.get_by_role('button',name='Send Victory sign',exact=True)
    expect(last).to_be_in_viewport()
    assert sender.evaluate('scrollY===0 && scrollX===0 && document.documentElement.scrollHeight<=innerHeight')
    sender.wait_for_function("document.querySelector('.sticker-picker__grid button:last-child img')?.naturalWidth===72")
    last.tap()
    incoming=recipient.locator(f'[data-player-id="{sender_id}"] .arena-seat__incoming-sticker')
    expect(incoming).to_contain_text('sent Victory sign')
    expect(incoming.locator('img')).to_have_attribute('src','/stickers/noto/270c.webp')
    expect(sender.get_by_role('status').filter(has_text='Sticker sent to')).to_have_count(1)
    expect(picker).to_be_hidden()
    expect(observer.locator('.arena-seat__incoming-sticker')).to_have_count(0)
    expect(sender.locator('.arena-seat__incoming-sticker')).to_have_count(0)
    assert [index for index,events in enumerate(frames) if any(event['type']=='sticker' for event in events)]==[0]
    expect(incoming).to_have_css('opacity','1')
    recipient.screenshot(path=str(shots/'ludo-sticker-received.png'))
    expect(incoming).to_be_hidden(timeout=5000)
    sender.emulate_media(reduced_motion='reduce')
    target.tap()
    sender.wait_for_function("document.querySelector('.sticker-picker img')?.currentSrc.endsWith('-still.webp')")
    print('PASS: 64 animated stickers, touch scroll within the tray, fixed game screen, outside dismiss, reduced motion, and private delivery beside the sender’s card.')
    browser.close()
