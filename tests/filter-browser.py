"""Run with npm run dev, external Playwright and system Chromium."""
from playwright.sync_api import sync_playwright, expect


def check(browser):
    page = browser.new_page(viewport={'width': 1280, 'height': 800}, has_touch=True)
    page.set_default_timeout(10000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))

    # Observe actual accepted state and captures without replacing renderer operations.
    def observe(route):
        response = route.fetch()
        source = response.text().replace('const app = new Application();', '''
            const app = new Application();
            window.view = () => ({camera, gesture, drag, accepted});
        ''').replace('useState(() => createEditor(samples[0]));', '''
            useState(() => createEditor(samples[0]));
            window.state = editor.snapshot;
            window.subscribe = editor.subscribe;
        ''')
        route.fulfill(response=response, body=source)

    page.route('**/src/App.tsx*', observe)
    page.route('**/renderer-2d/src/browser.ts*', observe)
    page.goto('http://localhost:5173/cp-web/')
    page.wait_for_function('window.state?.().status')
    run = page.evaluate
    run('''() => {
            window.commits = 0;
            let collection = state().scene.collection;
            subscribe(() => {
                if (collection !== state().scene.collection) {
                    collection = state().scene.collection;
                    commits++;
                }
            });
    }''')
    icon = page.get_by_role('button', name='Filter', exact=True)
    pins = page.get_by_label('Show Pin Numbers')
    canvas = page.locator('canvas')
    panel = page.locator('.filters > div')
    body = page.locator('section.outline button').first
    key = page.keyboard.press
    mouse = page.mouse

    def expanded(value):
        expect(icon).to_have_attribute('aria-expanded', str(value).lower())
        assert pins.is_visible() == value

    expanded(False)
    assert not page.locator('header input').count() and pins.is_checked()
    rect = canvas.bounding_box()
    button = icon.bounding_box()
    x, y = button['x']+22, button['y']+22
    assert abs(rect['x']+rect['width']-x-34) < 1
    assert abs(rect['y']+rect['height']-y-34) < 1
    icon.hover()
    expanded(True)
    assert panel.inner_text().splitlines() == ['FILTER', 'Show Pin Numbers']
    assert panel.locator('input').count() == 1
    mouse.move(x, y-45, steps=15)
    expanded(True)
    mouse.move(x, y, steps=10)
    expanded(True)
    mouse.move(10, 10)
    expanded(False)
    page.locator('.object-row button').last.focus()
    key('Tab')
    expect(icon).to_be_focused()
    expanded(False)
    key('Tab')
    assert not pins.evaluate('e => e === document.activeElement')
    icon.press('Enter')
    key('Tab')
    expect(pins).to_be_focused()
    key('Space')
    assert not pins.is_checked()
    icon.hover()
    key('Escape')
    expanded(False)
    expect(icon).to_be_focused()
    mouse.move(x+2, y)
    expanded(False)
    key('Space')
    expanded(True)
    mouse.move(10, 10)
    expanded(True)
    key('Tab')
    key('Tab')
    expanded(False)

    icon.tap()
    expanded(True)
    icon.tap()
    expanded(False)
    icon.tap()
    pins.tap()
    assert pins.is_checked()
    body.tap()
    expanded(False)
    expect(body).to_have_attribute('aria-pressed', 'true')
    width = page.get_by_label('Width', exact=True)
    width.fill('0')
    icon.hover()
    expect(width).to_be_focused()
    assert not page.locator('.field-error').count()
    pins.click()
    assert width.input_value() == '0' and page.locator('.field-error').is_visible()
    assert not run('state().dirty')
    width.fill('6')
    icon.hover()
    assert not run('state().dirty')
    pins.click()
    assert run('state().dirty && commits === 1') and width.input_value() == '6'
    run('window.saved = state(); window.before = view()')
    mouse.wheel(0, 120)
    mouse.down(button='middle')
    mouse.move(x, y-34)
    mouse.up(button='middle')
    pins.click()
    assert run('''state().scene.collection === saved.scene.collection &&
        state().selection === saved.selection && view().camera === before.camera &&
        !view().gesture && !view().drag && !state().showPins''')
    assert canvas.bounding_box() == rect

    # The hidden label can be committed on Blur even when showing it is rejected.
    page.locator('section.lead button').first.click()
    pin = page.get_by_label('Pin Number', exact=True)
    pin.fill('W'*6000)
    icon.hover()
    assert run('commits === 1')
    pins.click()
    assert run('''commits === 2 && !state().showPins && state().scene.collection.objects
        .some(o => o.kind === "lead" && o.pinNumber === "W".repeat(6000))''')
    assert not pins.is_checked()
    assert 'texture limit' in page.locator('main [role=alert]').inner_text()

    sample = page.get_by_label('Sample')
    page.once('dialog', lambda dialog: dialog.dismiss())
    sample.select_option('Shape Gallery')
    expanded(True)
    page.once('dialog', lambda dialog: dialog.accept())
    sample.select_option('Shape Gallery')
    page.wait_for_function('state().generation !== saved.generation && state().status')
    expanded(False)
    assert not pins.is_checked()
    mouse.move(x-150, y-5)
    mouse.down(button='middle')
    mouse.move(x, y, steps=5)
    assert run('!!view().drag')
    mouse.up(button='middle')
    assert run('!view().drag && !view().gesture')
    mouse.move(10, 10)
    page.reload()
    page.wait_for_function('window.state?.().status')
    assert pins.is_checked()
    page.set_viewport_size({'width': 700, 'height': 260})
    icon.hover()
    expect(pins).to_be_in_viewport()
    pins.click()
    assert not pins.is_checked()
    assert not errors, errors
    print(browser.version, 'PASS hover, focus, touch, Draft, camera, capture, sample, reload, small viewport')
    page.close()


with sync_playwright() as pw:
    chromium = pw.chromium.launch(executable_path='/usr/bin/chromium', args=['--enable-unsafe-swiftshader'])
    check(chromium)
    chromium.close()
