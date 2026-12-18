"""End-to-end test in mock mode with a fake microphone.

Run:  npm run dev:mock   (in another terminal, serves on :8787) then
      BASE=http://localhost:8787 python3 tests/e2e.py
Needs: pip install playwright, a Chrome/Chromium, and tests/fixtures/fake-mic.wav (see tests/make_fake_mic.py).
"""
import asyncio, os, sys
from playwright.async_api import async_playwright

BASE = os.environ.get('BASE', 'http://localhost:8787')
CHROME = os.environ.get('CHROME', '/usr/bin/google-chrome')
OUT = 'tests/out'; os.makedirs(OUT, exist_ok=True)
MIC = os.path.abspath('tests/fixtures/fake-mic.wav')

async def main():
    errs = []
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME, args=[
            '--no-sandbox', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream',
            f'--use-file-for-fake-audio-capture={MIC}', '--autoplay-policy=no-user-gesture-required'])
        ctx = await b.new_context(viewport={'width': 1100, 'height': 900}, permissions=['microphone'])
        pg = await ctx.new_page()
        pg.on('pageerror', lambda e: errs.append('pageerror: ' + str(e)))
        # Expected noise: Google Fonts unreachable offline, the deliberate wrong-passcode 401,
        # the deliberately broken photo (400) in the photo-retry check, and the pretend speech outage (503).
        pg.on('console', lambda m: m.type == 'error' and not any(x in m.text for x in ('ERR_TUNNEL', 'ERR_NAME_NOT_RESOLVED', '401', '400 (Bad Request)', '503')) and errs.append(m.text))
        async def nxt():
            # Next is greyed out while prompts play and ignores clicks for a moment after it turns on
            await pg.wait_for_function("!document.querySelector('#bNext').disabled", timeout=60000)
            await pg.wait_for_timeout(900); await pg.click('#bNext')
        await pg.goto(BASE); await pg.wait_for_timeout(800)

        # 1. passcode gate
        assert await pg.is_visible('#gate'), 'gate should show'
        await pg.fill('#gCode', 'wrong'); await pg.click('#gForm button'); await pg.wait_for_timeout(1500)
        assert 'not right' in await pg.inner_text('#gErr')
        await pg.fill('#gCode', 'test'); await pg.click('#gForm button'); await pg.wait_for_timeout(1000)
        assert await pg.is_hidden('#gate'), 'gate should close'
        await pg.screenshot(path=f'{OUT}/1-home.png', full_page=True)

        # 1b. light by default; the switch turns dark on, is remembered, and turns it off again
        theme = lambda: pg.evaluate('document.documentElement.dataset.theme')
        assert await theme() == 'light'
        await pg.click('#themeBtn'); assert await theme() == 'dark'
        assert 'Light mode' in await pg.inner_text('#themeBtn')
        await pg.reload(); await pg.wait_for_timeout(800); assert await theme() == 'dark', 'dark should be remembered'
        await pg.screenshot(path=f'{OUT}/1b-home-dark.png', full_page=True)
        await pg.click('#themeBtn'); assert await theme() == 'light'

        # 2. microphone check
        await pg.click('#micCheck'); await pg.wait_for_selector('#eqMic')
        await pg.click('#eqMic'); await pg.wait_for_selector('text=We heard', timeout=20000)
        await pg.screenshot(path=f'{OUT}/2-miccheck.png')
        await nxt(); await pg.wait_for_timeout(500)

        # 3. practice Repeat Sentence -> feedback
        await pg.click('[data-t=rs]')
        await pg.wait_for_selector('.fb .sc', timeout=40000)
        await pg.screenshot(path=f'{OUT}/3-practice-rs.png')
        await pg.click('#bQuit'); await pg.click('#dlgLeave'); await pg.wait_for_timeout(500)

        # 4. practice Retell Story -> submit early with Next -> feedback
        await pg.click('[data-t=rt]')
        await pg.wait_for_selector('.status.rec', timeout=40000); await pg.wait_for_timeout(4000)
        await pg.click('#bNext')
        await pg.wait_for_selector('.fb .sc', timeout=30000)
        await pg.screenshot(path=f'{OUT}/4-practice-rt.png', full_page=True)
        await pg.click('#bQuit'); await pg.click('#dlgLeave'); await pg.wait_for_timeout(500)

        # 4b. practice Describe Image with mixed questions: a photo must load
        await pg.select_option('#pMock', 'mix'); await pg.click('[data-t=di]')
        await pg.wait_for_selector('#dCard .pic img', timeout=15000)
        await pg.wait_for_function("document.querySelector('#dCard .pic img').naturalWidth > 0", timeout=15000)
        assert 'mixed questions' in await pg.inner_text('#dTitle')
        assert 'Recording begins in' in await pg.inner_text('#dCard'), 'countdown starts once the photo shows'
        await pg.screenshot(path=f'{OUT}/4b-practice-di.png')
        await pg.click('#bQuit'); await pg.click('#dlgLeave'); await pg.wait_for_timeout(500)
        # a photo that can't load: retried, then a clear message with Try again (never an empty box)
        await pg.evaluate("(() => { window.PHOTOS.__bad = { id: 'not-a-photo' }; const h = document.createElement('div'); h.id = 'picTest'; document.body.append(h); window.__b1.showPhoto(h, '__bad'); })()")
        await pg.wait_for_selector('#picTest .pic.failed', timeout=30000)
        assert "didn't load" in await pg.inner_text('#picTest')
        await pg.evaluate("document.querySelector('#picTest').remove()")
        # charts (mocks 22-25) are our own SVG files and must load in the same frame
        bad = await pg.evaluate("Promise.all(Object.entries(window.PHOTOS).filter(([k, v]) => v.src).map(([k, v]) => fetch(v.src).then(r => r.ok && (r.headers.get('content-type') || '').includes('svg') ? null : k)))")
        assert not [b for b in bad if b], bad
        assert await pg.evaluate("window.BANK.mocks.slice(21).every(m => m.di.filter(d => window.PHOTOS[d.photo].chart).length === 2)"), 'mocks 22-25 each have 2 charts'
        await pg.evaluate("(() => { const h = document.createElement('div'); h.id = 'chartTest'; document.body.append(h); window.__b1.showPhoto(h, 'travel'); })()")
        await pg.wait_for_function("document.querySelector('#chartTest .pic img').naturalWidth > 0 && !document.querySelector('#chartTest .pic').classList.contains('loading')", timeout=15000)
        await pg.evaluate("document.querySelector('#chartTest').remove()")
        assert len(await pg.query_selector_all('.mock')) == 25, 'expected 25 mock squares'
        assert 'Mock' in await pg.inner_text('#nextH')   # which one depends on past local attempts
        await pg.select_option('#pMock', '0')

        # 4c. mixed full mock: 36 items from across the mocks, then leave
        counts = await pg.evaluate("(() => { const L = window.__b1.buildItems('mix'); const c = {}; L.forEach(x => c[x.t] = (c[x.t] || 0) + 1); return c; })()")
        assert counts == {'rs': 17, 'di': 4, 'rt': 3, 'la': 12}, counts
        await pg.click('#startMix'); await pg.wait_for_selector('text=Before you begin')
        assert 'Mixed mock' in await pg.inner_text('#dTitle')
        await pg.click('#bQuit'); await pg.click('#dlgLeave'); await pg.wait_for_timeout(500)
        assert await pg.is_hidden('#drv'), 'driver should close after leaving'

        # 4c2. Life in the UK handbook: linked from the top bar, served as a static page with its pictures
        assert await pg.get_attribute('#navLitu', 'href') == '/life-in-the-uk/'
        hb = await ctx.new_page()
        await hb.goto(BASE + '/life-in-the-uk/')
        assert 'Life in the UK' in await hb.title(), await hb.title()
        broken = await hb.evaluate("Promise.all([...document.images].filter(i => i.getAttribute('src') && i.getAttribute('src').startsWith('img/')).map(i => fetch(i.src).then(r => r.ok ? null : i.getAttribute('src'))))")
        assert not [b for b in broken if b], broken
        await hb.close()

        # 4d. speech service down: explained before starting, and a pause with Try again mid-practice
        await pg.evaluate("window.__b1.failSpeech(true)")
        await pg.click('[data-t=rs]')
        await pg.wait_for_selector("text=Speech scoring isn't available right now", timeout=15000)
        await pg.screenshot(path=f'{OUT}/4d-speech-down.png')
        await pg.click('#dBtns button:not(#bNext)')   # Close
        await pg.wait_for_timeout(500); assert await pg.is_hidden('#drv'), 'Close should leave'
        await pg.evaluate("window.__b1.failSpeech(false)")
        await pg.click('[data-t=rs]')
        await pg.wait_for_selector('.status.rec', timeout=40000)
        await pg.evaluate("window.__b1.failSpeech(true)")   # the service fails while she answers
        await pg.wait_for_function("document.querySelector('.fb') && /not available/.test(document.querySelector('.fb').innerText)", timeout=40000)
        await nxt()
        await pg.wait_for_selector('text=Speech scoring has stopped working', timeout=15000)
        await pg.screenshot(path=f'{OUT}/4e-speech-paused.png')
        await pg.evaluate("window.__b1.failSpeech(false)")
        await nxt()                                         # Try again -> carries on with the next sentence
        await pg.wait_for_selector('.status.rec', timeout=40000)
        await pg.click('#bQuit'); await pg.click('#dlgLeave'); await pg.wait_for_timeout(500)
        lost = await pg.evaluate("(() => { const it = { t: 'di', as: { down: true, transcript: '' } }; window.__b1.combine(it); return it.score; })()")
        assert lost is None, 'an answer lost to an outage is not scored 0'

        # 5. full mock: answer the first Repeat Sentence for real, skip the rest
        await pg.click('[data-mock="0"]')
        await nxt()                                     # before you begin
        await pg.wait_for_selector('#eqMic'); await nxt()  # equipment check -> start
        await pg.wait_for_selector('text=in this part'); await nxt()  # section intro
        await pg.wait_for_selector('text=Beginning in')
        assert await pg.is_disabled('#bNext'), 'Next must be greyed out during the countdown'
        await pg.wait_for_selector('.status.rec', timeout=20000)
        assert await pg.is_enabled('#bNext'), 'Next must work while recording'
        await pg.screenshot(path=f'{OUT}/5-mock-recording.png')
        await pg.wait_for_selector('text=Completed', timeout=25000)   # stopped by the silence rule or time
        await pg.screenshot(path=f'{OUT}/6-mock-completed.png')
        # a double-click on Completed must move on one question only
        await pg.wait_for_timeout(900); await pg.dblclick('#bNext'); await pg.wait_for_timeout(1500)
        assert '2 of 17' in await pg.inner_text('#dItem'), await pg.inner_text('#dItem')
        assert await pg.is_disabled('#bNext'), 'Next must be greyed out while the next sentence plays'
        # finishing an answer with Next still shows Completed, the same as when it stops by itself
        await pg.wait_for_selector('.status.rec', timeout=20000); await pg.wait_for_timeout(1000)
        await pg.click('#bNext'); await pg.wait_for_selector('text=Completed', timeout=5000)
        loop = asyncio.get_event_loop(); t_end = loop.time() + 600   # the rest of the mock, clicking Next whenever it works
        while loop.time() < t_end:
            if await pg.is_visible('#res.on'): break
            if await pg.is_visible('#bNext') and await pg.is_enabled('#bNext'): await pg.click('#bNext')
            await pg.wait_for_timeout(300)
        await pg.wait_for_selector('#rHome', timeout=60000)
        await pg.screenshot(path=f'{OUT}/7-results.png', full_page=True)
        await pg.click('details.it summary'); await pg.wait_for_timeout(300)
        await pg.click('#rHome'); await pg.wait_for_timeout(1500)
        recent = await pg.inner_text('#recent')
        assert 'Mock 1' in recent, recent
        assert 'Mock' in await pg.inner_text('#startNext')
        assert 'How ready' in await pg.inner_text('#ready')
        await pg.click('#allBtn'); await pg.wait_for_timeout(400)
        assert 'Mock 1' in await pg.inner_text('#hist')
        # progress: four small charts once there are two mocks (local state may only have one)
        charts = len(await pg.query_selector_all('#prog .pchart'))
        assert charts == 4 or 'After two mocks' in await pg.inner_text('#prog'), charts
        # word practice: the mock flagged a word, so the list and the button appear
        await pg.wait_for_selector('#wordGo'); await pg.click('#wordGo')
        await pg.wait_for_selector('.bigword'); assert 'Word practice' in await pg.inner_text('#dTitle')
        await pg.wait_for_timeout(500); await pg.click('#wSay')
        await pg.wait_for_function("/Well said|Nearly|Keep practising|didn't hear/.test(document.querySelector('#wOut').innerText)", timeout=20000)
        await pg.screenshot(path=f'{OUT}/8b-word-practice.png')
        await pg.click('#bQuit'); await pg.click('#dlgLeave'); await pg.wait_for_timeout(800)
        assert await pg.is_hidden('#drv')
        await pg.click('#navAbout'); await pg.wait_for_timeout(400)
        assert await pg.evaluate("document.querySelector('#about').open")
        await pg.evaluate('window.scrollTo(0, 0)')
        await pg.screenshot(path=f'{OUT}/8-home-after.png', full_page=True)
        await pg.set_viewport_size({'width': 390, 'height': 844}); await pg.wait_for_timeout(300)
        await pg.screenshot(path=f'{OUT}/9-mobile.png', full_page=True)
        await b.close()
    print('ERRORS:', errs)
    sys.exit(1 if errs else 0)

asyncio.run(main())
