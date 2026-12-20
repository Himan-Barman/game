"""Focused Ludo UX regression. Run against a local web build, without real accounts.
TEST_ORIGIN defaults to http://localhost:3100. Requires Playwright + Chrome.
Only the isolated local game's dice sequence is fixed; production is never modified.
"""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

BASE = os.environ.get('TEST_ORIGIN', 'http://localhost:3100')
shots = Path('data/screenshots')
shots.mkdir(parents=True, exist_ok=True)

with sync_playwright() as p:
    browser = p.chromium.launch(channel='chrome', headless=True)
    context = browser.new_context(viewport={'width': 1440, 'height': 900})
    context.add_init_script("""(() => {
      const original = crypto.getRandomValues.bind(crypto);
      window.testRolls = [];
      window.diceSounds = [];
      const makeSource = AudioContext.prototype.createBufferSource;
      AudioContext.prototype.createBufferSource = function() {
        const source = makeSource.call(this), start = source.start.bind(source), context = this;
        source.start = (...args) => {window.diceSounds.push({time:performance.now(),state:context.state}); return start(...args);};
        return source;
      };
      crypto.getRandomValues = array => {
        if (array instanceof Uint32Array && array.length === 1 && window.testRolls.length) {
          array[0] = window.testRolls.shift() - 1; return array;
        }
        return original(array);
      };
      window.stepHistory = [];
      new MutationObserver(records => records.forEach(record => {
        if (record.attributeName === 'data-step') window.stepHistory.push({
          player: record.target.dataset.playerId,
          token: record.target.dataset.token,
          step: Number(record.target.dataset.step)
        });
      })).observe(document, {subtree:true, attributes:true, attributeFilter:['data-step']});
    })();""")
    page = context.new_page()
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(BASE + '/play/ludo?mode=local')
    page.get_by_role('group', name='Number of players').get_by_role('button', name='2', exact=True).click()
    page.get_by_role('button', name='Start game', exact=True).click()
    expect(page.locator('.arena-seats--bottom .arena-seat').first).to_have_attribute('data-player-id', 'local-0')

    def roll(value, player, destination, manual=False, capture=False):
        page.evaluate('(value) => window.testRolls.push(value)', value)
        button = page.get_by_role('button', name='Roll dice', exact=True)
        expect(button).to_be_visible(timeout=10000)
        button.click()
        expect(page.locator('.arena-seat__dice[data-roll=rolling]')).to_be_visible()
        if value == 6 and destination == 0 and player == 'local-0':
            page.wait_for_timeout(230)
            page.screenshot(path=str(shots / 'ludo-dice-tumble.png'))
        resting = page.locator('.arena-seat__dice .die-resting')
        # The settled face is held briefly before an automatic move/turn change.
        page.wait_for_function("value => document.querySelector('.arena-seat__dice .die-resting')?.getAttribute('aria-label') === `Dice shows ${value}`", arg=value, timeout=4000)
        assert page.locator('.arena-seat__dice .die-side').count() == 0, 'Only one face should remain at rest'
        if manual:
            pawn = page.locator(f'.legal-token[data-player-id="{player}"][data-token="0"]')
            expect(pawn).to_be_visible(timeout=5000)
            if destination == 0 and player == 'local-0':
                page.screenshot(path=str(shots / 'ludo-highlighted-pieces.png'))
            pawn.click()
        target = page.locator(f'.game-token[data-player-id="{player}"][data-token="0"]')
        expect(target).to_have_attribute('data-step', str(destination), timeout=6000)
        if capture:
            victim = page.locator('.game-token[data-player-id="local-1"][data-token="0"]')
            expect(victim).to_have_attribute('data-step', '-1', timeout=6000)
        expect(page.get_by_role('button', name='Roll dice', exact=True)).to_be_visible(timeout=6000)

    roll(6, 'local-0', 0, manual=True)
    sounds = page.evaluate('window.diceSounds')
    assert len(sounds) >= 7 and all(sound['state'] == 'running' for sound in sounds), sounds
    roll(5, 'local-0', 5)  # The single legal move happens without a pawn click.
    roll(6, 'local-1', 0, manual=True)
    roll(1, 'local-1', 1)
    roll(6, 'local-0', 11, manual=True)
    roll(6, 'local-0', 17, manual=True)
    roll(5, 'local-0', 22)
    roll(1, 'local-1', 2)
    page.evaluate('window.stepHistory = []')
    roll(6, 'local-0', 28, manual=True, capture=True)
    history = page.evaluate('window.stepHistory')
    assert [entry['step'] for entry in history if entry['player'] == 'local-0' and entry['token'] == '0'] == [23,24,25,26,27,28]
    assert [entry['step'] for entry in history if entry['player'] == 'local-1' and entry['token'] == '0'] == [1,0,-1]
    sound_count = page.evaluate("() => {localStorage.setItem('broplay-sound','false'); return window.diceSounds.length;}")
    roll(1, 'local-0', 29)
    assert page.evaluate('window.diceSounds.length') == sound_count, 'Muted game must not play roll sounds'

    for label, width, height in [('desktop',1440,900),('phone',390,844),('small-phone',320,568),('ipad-portrait',834,1194),('ipad-landscape',1194,834),('phone-landscape',844,390)]:
        page.set_viewport_size({'width': width, 'height': height})
        page.wait_for_timeout(150)
        layout = page.evaluate("""() => {
          const board = document.querySelector('.ludo-board').getBoundingClientRect();
          const player = document.querySelector('.arena-seats--bottom .arena-seat').getBoundingClientRect();
          const footer = document.querySelector('.arena-footer').getBoundingClientRect();
          return {overflow:document.documentElement.scrollHeight > innerHeight + 1 || document.documentElement.scrollWidth > innerWidth + 1,
            playerBottom:player.bottom, playerTop:player.top, boardBottom:board.bottom, footerBottom:footer.bottom,
            playerCenter:(player.left+player.right)/2, boardCenter:(board.left+board.right)/2, height:innerHeight};
        }""")
        assert not layout['overflow'], (label, layout)
        assert layout['playerTop'] >= layout['boardBottom'] - 1, (label, layout)
        assert layout['playerCenter'] < layout['boardCenter'], (label, layout)
        assert layout['footerBottom'] <= height + 1, (label, layout)
        page.screenshot(path=str(shots / f'ludo-upgrade-{label}.png'))
        print(label, 'fits; player at bottom left', flush=True)

    saved = page.evaluate("JSON.parse(sessionStorage.getItem('broplay-match:local'))")
    page.reload()
    expect(page.locator('.play-arena')).to_be_visible()
    restored = page.evaluate("JSON.parse(sessionStorage.getItem('broplay-match:local'))")
    assert restored['state'] == saved['state'], 'Refresh must restore the same local state'
    assert restored['deadline'] == saved['deadline'], 'Refresh must not reset the turn timer'
    print('Local refresh restores state and remaining turn time', flush=True)
    page.evaluate("sessionStorage.removeItem('broplay-match:local')")
    page.set_viewport_size({'width':390,'height':844})
    page.goto(BASE + '/play/ludo?mode=local')
    page.get_by_role('group', name='Number of players').get_by_role('button', name='6', exact=True).click()
    page.get_by_role('button', name='Continue', exact=True).click()
    page.get_by_role('button', name='Start game', exact=True).click()
    expect(page.locator('.arena-seats--bottom .arena-seat').first).to_have_attribute('data-player-id','local-0')
    page.screenshot(path=str(shots / 'ludo-upgrade-six-player.png'))
    page.emulate_media(reduced_motion='reduce')
    page.evaluate('window.testRolls.push(6)')
    page.get_by_role('button', name='Roll dice', exact=True).click()
    expect(page.locator('.arena-seat__dice .die-resting')).to_have_attribute('aria-label', 'Dice shows 6')
    expect(page.locator('.legal-token')).to_have_count(4)
    page.locator('.legal-token[data-token="0"]').click()
    expect(page.locator('.game-token[data-player-id="local-0"][data-token="0"]')).to_have_attribute('data-step','0')
    page.set_viewport_size({'width':1440,'height':900})
    page.goto(BASE + '/play/ludo?mode=computer')
    page.get_by_role('group', name='Number of players').get_by_role('button', name='2', exact=True).click()
    page.get_by_label('COMPUTER LEVEL', exact=True).select_option('hard')
    page.get_by_role('button', name='Start game', exact=True).click()
    page.evaluate('window.testRolls = [1,6]')
    page.get_by_role('button', name='Roll dice', exact=True).click()
    page.wait_for_function("() => JSON.parse(sessionStorage.getItem('broplay-match:computer')).state.tokens['local-1'].some(step => step >= 0)", timeout=12000)
    print('Computer mode rolls and selects a legal move with hard difficulty', flush=True)
    assert not errors, errors
    browser.close()
    print('PASS: one resting face, synchronized sound and mute, automatic moves, step-by-step advance/capture, responsive layouts, six-player orientation, reduced motion, no page errors.')
