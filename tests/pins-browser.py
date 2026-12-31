"""Run with external Python Playwright, system Chromium and npm run dev."""
from playwright.sync_api import sync_playwright


def check(browser, dpr):
    page = browser.new_page(viewport={'width': 1440, 'height': 960}, device_scale_factor=dpr)
    page.set_default_timeout(8000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))

    # Observe real Pixi instances only in the intercepted dev module.
    def inspect(route):
        response = route.fetch()
        source = response.text().replace('const app = new Application();', '''
          const app = window.app = new Application();
          window.nodes ??= [];
          window.frame = () => ({camera, accepted});
          window.pins = () => app.stage.children[1].children;
        ''').replace('keys.push(pin.styleKey);', 'keys.push(pin.styleKey); nodes.push(pin);')
        route.fulfill(response=response, body=source)

    def observe_editor(route):
        response = route.fetch()
        init = 'useState(() => createEditor(samples[0]));'
        route.fulfill(response=response, body=response.text().replace(init, init + ' window.state = editor.snapshot;'))

    page.route('**/src/App.tsx*', observe_editor)
    page.route('**/renderer-2d/src/browser.ts*', inspect)
    page.goto('http://localhost:5173/cp-web/')
    page.wait_for_function('window.app?.stage?.children.length === 2')
    run = page.evaluate
    canvas = page.locator('.host canvas')
    assert run('app.renderer.gl instanceof WebGL2RenderingContext && app.renderer.resolution === devicePixelRatio')
    toggle = page.get_by_label('Show Pin Numbers')
    icon = page.get_by_role('button', name='Filter', exact=True)

    def click_toggle():
        if not toggle.is_visible():
            icon.hover()
        toggle.click()
    assert toggle.is_checked()
    assert run('pins().length') == 16
    assert run('pins().every(p => p.style.fontSize===12 && p.resolution===devicePixelRatio && p.rotation===0 && p.anchor.x===0.5 && p.anchor.y===0.5)')
    assert run('pins().every(p => app.renderer.canvasText.getReferenceCount(p.styleKey)===2)')
    rect = canvas.bounding_box()
    scale = min((rect['width']-48)/12, (rect['height']-48)/9)
    x, y = rect['width']/2-3.4*scale, rect['height']/2-2.25*scale
    measure = '() => {const p=pins()[8]; return [p.x,p.y,p.height,p.width]}'
    initial = run(measure)
    assert abs(initial[0]-x) < .01 and abs(initial[1]-y) < .01
    assert initial[2] == 18
    run('window.firstKey=pins()[0].styleKey')
    icon.hover()
    icon.press('Tab')
    png = canvas.screenshot()
    toggle.press('Space')
    assert not toggle.is_checked() and canvas.screenshot() != png
    assert run('nodes.every(p=>p.destroyed) && !pins().length')
    assert run('app.renderer.canvasText.getReferenceCount(firstKey)') == 0
    toggle.press('Space')
    assert canvas.screenshot() == png
    page.mouse.click(rect['x']+x, rect['y']+y)
    pin = page.get_by_label('Pin Number', exact=True)
    assert pin.input_value() == '1'
    page.get_by_label('center left').click()
    click_toggle()
    assert page.get_by_label('center left').get_attribute('aria-pressed') == 'true'
    assert not page.locator('.dirty').count()
    long = '001-aA_+Z' + 'W'*26
    pin.fill(long)
    click_toggle()  # ordinary blur commits while hidden
    assert run('pins()[8].text') == long and page.locator('.dirty').count()
    assert run('pins()[8].width') > 1.8*scale
    # Overhanging letters are not targets.
    page.mouse.click(rect['x']+x+125, rect['y']+y)
    assert page.get_by_text('No selection').is_visible()
    page.mouse.click(rect['x']+x, rect['y']+y)
    pin.fill('8')
    pin.press('Enter')
    assert run('pins()[8].text') == long
    pin.fill('draft')
    pin.press('Escape')
    assert run('pins()[8].text') == long
    angle = page.get_by_label('Rotation (°)')
    angle.fill('30')
    angle.press('Enter')
    assert run('pins()[8].rotation') == 0
    before = run(measure)
    page.mouse.move(rect['x']+rect['width']/2, rect['y']+rect['height']/2)
    for delta in (100, -100, 100):
        page.mouse.wheel(0, delta)
        page.wait_for_function('x=>pins()[8].x!==x', arg=before[0])
        after = run(measure)
        assert after[2:] == before[2:]
        before = after
    page.mouse.down(button='middle')
    page.mouse.move(rect['x']+rect['width']/2+27, rect['y']+rect['height']/2+11, steps=5)
    page.mouse.up(button='middle')
    moved = run(measure)
    assert abs(moved[0]-before[0]-27)<.01 and abs(moved[1]-before[1]-11)<.01
    page.set_viewport_size({'width': 1440, 'height': 900})
    page.wait_for_function('y=>Math.abs(pins()[8].y-y+30)<.01', arg=moved[1])
    page.get_by_text('Zoom Fit', exact=False).click()
    assert abs(run(measure)[0]-x)<.01
    assert run('nodes.filter(p=>!p.destroyed).length') == 16
    previous = canvas.screenshot()
    pin.fill('W'*6000)
    pin.press('Enter')
    assert 'texture limit' in page.locator('main [role=alert]').inner_text()
    assert run('pins()[8].text') == long
    assert canvas.screenshot(style='main [role=alert] { visibility: hidden }') == previous
    assert run('pins().every(p=>app.renderer.canvasText.getReferenceCount(p.styleKey)===(p.text==="1" || p.text.length>1 ? 1 : 2))')
    assert run('nodes.filter(p=>!p.destroyed).length') == 16
    pin.fill('')
    pin.press('Enter')
    assert run('pins().length') == 15
    click_toggle()
    pin.fill('W'*6000)
    pin.press('Enter')
    click_toggle()
    assert not toggle.is_checked() and not run('pins().length')
    assert 'texture limit' in page.locator('main [role=alert]').inner_text()
    pin.fill('1')
    pin.press('Enter')
    click_toggle()
    field = page.get_by_label('X', exact=True)
    field.fill('-4.2')
    field.press('Enter')
    assert run('pins().length') == 15
    pin.fill('01')
    pin.press('Enter')
    assert run('pins().length===16 && pins()[0].x===pins()[8].x && pins()[0].y===pins()[8].y')
    assert run('pins()[0].text==="1" && pins()[8].text==="01"')
    for _ in range(3):
        click_toggle()
        click_toggle()
    click_toggle()
    page.once('dialog', lambda dialog: dialog.accept())
    sample = page.get_by_label('Sample')
    sample.select_option('Shape Gallery')
    page.wait_for_function('app.stage?.children.length===2 && !pins().length')
    assert not toggle.is_checked() and run('nodes.every(p=>p.destroyed)')
    sample.select_option('IC Package')
    page.wait_for_function('app.stage?.children.length===2 && !pins().length')
    click_toggle()
    assert run('pins().length') == 16
    # PNV AC07–09. Observe accepted state and actual Pixi labels across rejected edits.
    error = page.locator('.field-error')
    for kind, index in [('lead', 8), ('land', 0)]:
        page.locator('section.' + kind + ' button').first.click()
        anchor = page.get_by_label('center left')
        if kind == 'lead':
            anchor.click()
        for key, invalid in [('Enter', 'A Ω'), ('Tab', '全形')]:
            run("""() => {
                window.saved = state()
                window.oldFrame = frame()
                window.oldCamera = JSON.stringify(frame().camera)
                window.oldPins = pins().slice()
            }""")
            pin.select_text()
            page.keyboard.insert_text(invalid)
            assert pin.input_value() == invalid
            pin.evaluate("""n => n.dispatchEvent(new KeyboardEvent('keydown',
                {key:'Enter', isComposing:true, bubbles:true}))""")
            assert not error.count()
            pin.press(key)
            assert 'ASCII' in error.inner_text() and pin.input_value() == invalid
            assert run("""state().scene === saved.scene && state().selection === saved.selection
                && state().dirty === saved.dirty && frame().accepted === oldFrame.accepted
                && JSON.stringify(frame().camera) === oldCamera
                && pins().length === oldPins.length && pins().every((p,i) => p === oldPins[i])""")
            if kind == 'lead':
                assert anchor.get_attribute('aria-pressed') == 'true'
            if key == 'Enter':
                pin.press('Escape')
                assert pin.input_value() == '1' and not error.count()
        pin.fill('001+')
        pin.press('Enter')
        assert not error.count() and pin.input_value() == '001+' and run('state().dirty')
        assert run('i => pins()[i].text', index) == '001+'
        pin.fill('bad pin')
        pin.press('Enter')
        assert error.is_visible()
        page.locator('section.outline button').first.click()
        assert not error.count() and not pin.count()
        page.locator('section.' + kind + ' button').first.click()
        assert pin.input_value() == '001+'
    assert not errors, errors
    assert run('nodes.filter(p=>!p.destroyed).length===16')
    print(browser.version, 'DPR', dpr, 'initial x/y/h/w', initial, 'long', before,
          'pan', moved, 'created/live', run('[nodes.length,nodes.filter(p=>!p.destroyed).length]'))
    page.close()


with sync_playwright() as pw:
    chromium = pw.chromium.launch(executable_path='/usr/bin/chromium', args=['--enable-unsafe-swiftshader'])
    for ratio in (1, 2):
        check(chromium, ratio)
    chromium.close()
