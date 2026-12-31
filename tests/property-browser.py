"""Run against npm run dev with external Playwright and system Chromium."""
from playwright.sync_api import sync_playwright


def check(browser, dpr):
    page = browser.new_page(viewport={'width': 1440, 'height': 960}, device_scale_factor=dpr)
    page.set_default_timeout(8000)
    errors = []
    page.on('pageerror', lambda exc: errors.append(str(exc)))
    page.goto('http://localhost:5173/cp-web/')
    page.wait_for_function("document.querySelector('footer span').textContent.includes('.')")

    def field(name):
        if name in ('Visible', 'Locked'):
            return page.locator('.object-row:has([aria-pressed=true])').get_by_role('switch', name=name)
        return page.get_by_label(name, exact=True)

    def edit(name, value, key='Enter'):
        control = field(name)
        control.fill(value)
        control.press(key)

    canvas = page.locator('.host canvas')
    assert canvas.evaluate("""c => {
        window.original = c
        return c.width === devicePixelRatio*c.clientWidth && !!(c.getContext('webgl2') || c.getContext('webgl'))
    }""")
    body = page.locator('section.outline button').first
    body.click()
    dirty = page.locator('.dirty')
    name = field('Object Name')
    width = field('Width')
    error = page.locator('.field-error')
    # Review 013-02. Escape after correcting a Core rejection must clear both diagnostics.
    diagnostic = page.locator('main [role=alert]')
    edit('Width', '0')
    assert diagnostic.is_visible() and error.is_visible()
    width.fill('7')
    width.press('Escape')
    width.press('Tab')
    assert width.input_value() == '5' and not diagnostic.count() and not error.count()
    assert not dirty.count()
    for y in ['top', 'center', 'bottom']:
        for x in ['left', 'center', 'right']:
            anchor = field(y+' '+x)
            anchor.click()
            assert anchor.get_attribute('aria-pressed') == 'true'
    field('center left').click()
    edit('X', '-0.0000')
    assert not dirty.count()
    name.fill('001 測試')
    name.evaluate("""n => n.dispatchEvent(new KeyboardEvent('keydown',
        {key:'Enter', isComposing:true, bubbles:true}))""")
    assert body.inner_text() == 'Package body' and not dirty.count()
    name.press('Enter')
    assert body.inner_text() == '001 測試' and dirty.is_visible()
    edit('Object Name', 'Package body', 'Tab')
    assert dirty.is_visible() and body.inner_text() == 'Package body'
    # Review 013-01. Blur, toggles, correction of a different field and target change.
    edit('Width', '0', 'Tab')
    reason = error.inner_text()
    for flag in ['Visible', 'Locked', 'Visible', 'Locked']:
        control = field(flag)
        before_flag = control.is_checked()
        control.click()
        assert control.is_checked() != before_flag
        assert width.is_disabled() == field('Locked').is_checked()
        assert width.input_value() == '0' and error.inner_text() == reason
        assert not diagnostic.count()
    edit('Height', '7')
    assert field('Height').input_value() == '7' and width.input_value() == '0'
    edit('Height', '0')
    assert error.count() == 2
    field('Height').press('Escape')
    assert field('Height').input_value() == '7' and not diagnostic.count()
    assert error.inner_text() == reason and width.input_value() == '0'
    edit('Height', '6', 'Tab')
    body.click()
    assert width.input_value() == '0' and error.is_visible()
    page.locator('section.lead button').first.click()
    assert not error.count() and not diagnostic.count()
    body.click()
    assert width.input_value() == '5' and not error.count()
    print('DPR', dpr, 'PASS 013-01/02 Blur, flags, independent errors, Escape, selection')
    # A real Window gesture must commit before capturing the frame.
    name.fill('Box draft')
    box = canvas.bounding_box()
    scale = float(page.locator('footer span').inner_text().split()[0])
    def point(x, y):
        return (box['x'] + box['width']/2 + x*scale, box['y'] + box['height']/2 - y*scale)
    page.mouse.move(*point(-5.5, 3.1))
    page.mouse.down()
    page.mouse.move(*point(-2.2, 1.55))
    page.mouse.up()
    assert page.locator('dd').all_text_contents() == ['2', '1', '1']
    assert body.inner_text() == 'Box draft'
    body.click()
    edit('Object Name', 'Package body')
    edit('Object Name', '   ')
    assert error.is_visible()
    name.press('Escape')
    name.press('Tab')
    assert not error.count() and name.input_value() == 'Package body'
    edit('X', '1.23456')
    body.click()
    assert error.is_visible() and field('X').input_value() == '1.23456'
    edit('X', '+0.0000')
    assert not error.count()
    assert field('center center').get_attribute('aria-pressed') == 'true'
    field('center left').click()
    before = canvas.screenshot()
    width.fill('7')
    field('center right').click()
    assert field('X').input_value() == '1' and width.input_value() == '7'
    assert before != canvas.screenshot()
    edit('Width', '5', 'Tab')
    assert field('X').input_value() == '2'
    edit('Rotation (°)', '30')
    edit('Width', '6')
    precise = field('X').input_value()
    assert len(precise) > 10
    field('X').press('Enter')
    edit('Y', '1')
    assert field('X').input_value() == precise
    edit('Width', '0')
    assert error.is_visible() and width.input_value() == '0'
    sample = field('Sample')
    page.once('dialog', lambda dialog: dialog.dismiss())
    sample.select_option('Shape Gallery')
    assert width.input_value() == '0' and error.is_visible()
    page.locator('section.lead button').first.click()
    assert not error.count() and field('center center').get_attribute('aria-pressed') == 'true'
    edit('Pin Number', '8')
    assert error.is_visible()
    edit('Pin Number', '')
    assert not error.count()
    field('Visible').click()
    assert not page.locator('section.lead .object-row').first.get_by_role('switch', name='Visible').is_checked()
    edit('Object Name', 'Hidden lead')
    field('Locked').click()
    assert name.is_disabled() and width.is_disabled() and field('Visible').is_enabled()
    field('Locked').click()
    layers = page.locator('section.land button.child')
    layers.nth(1).click()
    field('Locked').click()
    parent = page.locator('section.land button').first
    parent.click()
    edit('X', '2')
    assert error.is_visible()
    field('X').press('Escape')
    assert field('X').input_value() == '-4.2'
    field('Locked').click()
    layers.first.click()
    assert field('Locked').is_disabled() and not field('Locked').is_checked()
    assert field('Visible').is_enabled() and field('Layer Type').is_disabled()
    parent.click()
    field('Locked').click()
    layers.nth(1).click()
    assert field('Locked').is_checked()
    field('Locked').click()
    edit('X', '0.1234')
    field('Layer Type').select_option('Bottom')
    assert field('X').input_value() == '0.1234'
    layers.first.click()
    assert not page.locator('input[aria-label=X]').count()
    assert 'Bottom' not in field('Layer Type').locator('option').all_text_contents()
    width.fill('2')
    page.mouse.click(*point(3.4, 2.25))
    assert name.input_value() == 'Lead 8'
    layers.first.click()
    assert width.input_value() == '2'
    assert canvas.evaluate('c => c === original')
    page.once('dialog', lambda dialog: dialog.accept())
    sample.select_option('Shape Gallery')
    page.get_by_text('No selection').wait_for()
    assert not dirty.count() and not errors, errors
    print(browser.version, 'DPR', dpr, 'PASS WebGL, DOM, flags, anchors, selection, sample, X', precise)
    page.close()


with sync_playwright() as pw:
    chromium = pw.chromium.launch(executable_path='/usr/bin/chromium', args=['--enable-unsafe-swiftshader'])
    for ratio in (1, 2):
        check(chromium, ratio)
    chromium.close()
