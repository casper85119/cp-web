"""Run with npm run dev, external Python Playwright and system Chromium."""
from playwright.sync_api import sync_playwright


def check(browser):
    page = browser.new_page(viewport={'width': 1440, 'height': 960}, device_scale_factor=1)
    page.set_default_timeout(8000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))

    def observe(route):
        response = route.fetch()
        source = response.text()
        if 'App.tsx' in route.request.url:
            source = source.replace('useState(() => createEditor(samples[0]));',
                                    'useState(() => createEditor(samples[0])); window.editor = editor;')
        else:
            source = source.replace('const app = new Application();', '''
                const app = window.app = new Application();
                window.snapshot = () => ({camera, accepted, limited, size, layer, ...editor.snapshot()});
                window.prepared = [];
            ''').replace('keys.push(pin.styleKey);', '''
                keys.push(pin.styleKey);
                prepared.push([pin,pin.styleKey]);
            ''')
        route.fulfill(response=response, body=source)

    page.route('**/src/App.tsx*', observe)
    page.route('**/renderer-2d/src/browser.ts*', observe)
    page.goto('http://localhost:5173/cp-web/')
    page.wait_for_function('window.editor?.snapshot().status && window.snapshot')
    run = page.evaluate
    toggle = page.get_by_label('Show Pin Numbers')
    icon = page.get_by_role('button', name='Filter', exact=True)

    def click_toggle():
        if not toggle.is_visible():
            icon.hover()
        toggle.click()
    page.locator('section.lead button').first.click()
    pin = page.get_by_label('Pin Number', exact=True)
    limit = run('app.renderer.gl.getParameter(app.renderer.gl.MAX_TEXTURE_SIZE)')
    # A W is roughly 11 CSS px. This fits at DPR 1 but exceeds MAX_TEXTURE_SIZE at DPR 2.
    pin.fill('W' * (limit // 16))
    pin.press('Enter')
    page.mouse.move(700, 400)
    page.mouse.wheel(0, -150)
    page.wait_for_function('snapshot().camera.scale > 75')
    run('''() => {
      window.saved = snapshot()
      window.original = app.canvas
      window.gl = app.renderer.gl
      window.sameFrame = () => {
        const now = snapshot()
        return ['camera','limited','accepted','size','layer','scene','selection','dirty'].every(k=>saved[k]===now[k])
          && now.status.scale===saved.status.scale && now.status.limited===saved.limited
          && original===app.canvas && gl===app.renderer.gl && now.dirty
      }
      prepared.length=0
    }''')
    cdp = page.context.new_cdp_session(page)
    cdp.send('Emulation.setDeviceMetricsOverride', dict(width=1440, height=960, deviceScaleFactor=2, mobile=False))
    page.mouse.move(701, 400)
    page.wait_for_function('snapshot().status?.canHidePins')
    assert 'texture limit' in page.locator('main [role=alert]').inner_text()
    assert run('sameFrame() && devicePixelRatio===2 && app.renderer.resolution===1')
    assert run('prepared.length>=8 && prepared.every(([p,k])=>p.destroyed && !app.renderer.canvasText.getReferenceCount(k))')
    assert toggle.is_enabled() and pin.is_disabled()
    assert page.get_by_role("button", name="Add Object").is_disabled()

    def rejected(action):
        page.wait_for_function('prepared.length>=8')
        assert run('sameFrame() && prepared.every(([p,k])=>p.destroyed && !app.renderer.canvasText.getReferenceCount(k))')
        print(action, 'retained frame, camera, selection, dirty. Released', run('prepared.length'), 'temporary Text')
        run('prepared.length=0')

    rejected('DPR 1 -> 2')
    page.mouse.wheel(0, 160)
    rejected('wheel')
    page.mouse.down(button='middle')
    run('prepared.length=0')
    page.mouse.move(730, 420)
    rejected('pan')
    page.mouse.up(button='middle')
    run('prepared.length=0')
    page.get_by_text('Zoom Fit', exact=False).evaluate('button=>button.click()')
    rejected('fit')
    click_toggle()
    assert not toggle.is_checked() and pin.is_enabled()
    assert run('''() => {
      const now=snapshot()
      return now.camera===saved.camera && now.limited===saved.limited && now.accepted!==saved.accepted
        && now.scene.collection===saved.scene.collection && now.selection===saved.selection && now.dirty
        && !now.showPins && !now.layer.children.length && !now.status.unavailable && editor.canEdit()
        && original===app.canvas && gl===app.renderer.gl && app.renderer.resolution===2
    }''')
    run('window.saved=snapshot(); prepared.length=0')
    click_toggle()
    assert not toggle.is_checked() and run('sameFrame() && editor.canEdit()')
    rejected('re-enable')
    pin.fill('A01')
    pin.press('Enter')
    click_toggle()
    assert run('snapshot().layer.children[8].text==="A01" && snapshot().camera===saved.camera')
    print(browser.version, 'real WebGL, MAX_TEXTURE_SIZE', limit, 'recovery, edit, re-enable PASS')

    # Inject a draw exception separately from the real texture-size rejection.
    run('() => {window.saved=snapshot(); app.render=()=>{throw Error("injected render failure")}}')
    click_toggle()
    page.wait_for_function('snapshot().fatal?.includes("injected render failure")')
    assert toggle.is_disabled() and not page.locator('.host canvas').count()
    assert run('snapshot().scene===saved.scene && snapshot().showPins && !snapshot().status')
    assert not errors, errors
    print('Injected app.render failure: fatal, disposed, accepted scene retained')
    page.close()


with sync_playwright() as pw:
    chromium = pw.chromium.launch(executable_path='/usr/bin/chromium', args=['--enable-unsafe-swiftshader'])
    check(chromium)
    chromium.close()
