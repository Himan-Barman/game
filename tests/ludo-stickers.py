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
    recipient,sender,observer=pages[:3]
    target=sender.locator(f'[data-player-id="{recipient_id}"] .arena-seat__sticker')
    target.tap()
    picker=sender.get_by_role('complementary',name='Sticker picker')
    expect(picker).to_be_visible()
    for pack in ['Cheers','Ludo','Faces','Friends']:
        picker.get_by_role('button',name=pack,exact=True).tap()
        expect(picker.get_by_role('group',name=pack+' stickers').get_by_role('button')).to_have_count(6)
    for control in (picker,picker.get_by_role('button',name='Close stickers'),picker.get_by_role('button',name='Send Salute'),sender.get_by_role('button',name='Open match chat')):
        bounds=control.bounding_box()
        assert bounds and bounds['x']>=0 and bounds['x']+bounds['width']<=360 and bounds['y']+bounds['height']<=640,bounds
    sender.screenshot(path=str(shots/'ludo-stickers-mobile.png'))
    assert sender.evaluate('document.documentElement.scrollHeight<=innerHeight && document.documentElement.scrollWidth<=innerWidth')
    sender.locator('.ludo-board').tap()
    expect(picker).to_be_hidden()
    target.tap()
    picker.get_by_role('button',name='Ludo',exact=True).tap()
    picker.get_by_role('button',name='Send Lucky dice',exact=True).tap()
    expect(recipient.locator('.sticker-notice')).to_contain_text('Lucky dice')
    expect(sender.get_by_role('status').filter(has_text='Sticker sent to')).to_have_count(1)
    expect(picker).to_be_hidden()
    expect(observer.locator('.sticker-notice')).to_have_count(0)
    expect(sender.locator('.sticker-notice')).to_have_count(0)
    assert [index for index,events in enumerate(frames) if any(event['type']=='sticker' for event in events)]==[0]
    expect(recipient.locator('.sticker-notice')).to_have_css('opacity','1')
    recipient.screenshot(path=str(shots/'ludo-sticker-received.png'))
    expect(recipient.locator('.sticker-notice')).to_be_hidden(timeout=5000)
    print('PASS: 24 stickers, six-player phone layout, outside dismiss, receipt confirmation, and delivery only to the selected opponent.')
    browser.close()
