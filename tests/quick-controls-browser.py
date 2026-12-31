"""TASK-013B. Run against npm run dev with external Playwright and Chromium."""
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium', args=['--enable-unsafe-swiftshader'])
    page = browser.new_page(viewport={'width': 1440, 'height': 960})
    page.set_default_timeout(8000)
    errors = []
    page.on('pageerror', lambda error: errors.append(error))
    page.goto('http://localhost:5173/cp-web/')
    page.wait_for_function("document.querySelector('footer span').textContent.includes('.')")
    assert not page.locator('button button').count()
    assert page.locator('.object-row').evaluate_all("""rows => rows.length === 35 && rows.every(r =>
        r.querySelectorAll(':scope > button').length === 3 &&
        r.querySelectorAll(':scope > [role=switch][aria-label][title] svg').length === 2)""")
    canvas = page.locator('.host canvas')
    assert canvas.evaluate('c => { window.original = c; return !!(c.getContext("webgl2") || c.getContext("webgl")) }')
    scale = page.locator('footer span').inner_text()
    selected = page.locator('.object-row [aria-pressed=true]')
    body = page.get_by_role('button', name='Package body', exact=True)
    body.click()
    anchor = page.get_by_label('top left')
    anchor.click()
    assert not page.locator('.properties input[type=checkbox]').count()

    def switch(name):
        return page.get_by_role('switch', name=name, exact=True)

    eye = switch('Pad 1 · Visible')
    lock = switch('Pad 1 · Locked')
    child = switch('Pad 1 / Top · Visible')
    child_lock = switch('Pad 1 / Top · Locked')
    width = page.get_by_label('Width', exact=True)
    width.fill('6')
    eye.click(modifiers=['Shift'])
    assert width.input_value() == '6' and not eye.is_checked()
    assert child.is_checked() and child.inner_text() == '↑on'
    assert 'Parent hidden · Own true · Effective false' in child.get_attribute('aria-description')
    page.keyboard.press('Tab')
    assert lock.evaluate("b => b.matches(':focus-visible')")
    open_shape = lock.locator('svg path').get_attribute('d')
    assert lock.locator('svg rect').evaluate("r => getComputedStyle(r).fill") == 'none'
    page.keyboard.press('Space')
    for control in (lock, child_lock):
        assert control.locator('svg rect').evaluate("r => getComputedStyle(r).fill") != 'none'
        assert control.locator('svg path').first.get_attribute('d') != open_shape
    assert lock.is_checked() and child_lock.is_disabled() and not child_lock.is_checked()
    assert 'Parent locked' in child_lock.get_attribute('title')
    assert child_lock.inner_text() == '↑off'
    child.focus()
    page.keyboard.press('Enter')
    assert not child.is_checked() and child.inner_text() == '↑off'
    assert 'Effective false' in child.get_attribute('title')
    eye.click()
    assert not child.is_checked() and not child.inner_text()
    assert selected.all_text_contents() == ['Package body']
    assert anchor.get_attribute('aria-pressed') == 'true'
    assert scale == page.locator('footer span').inner_text()
    primary = page.locator('.land button.child').first
    primary.click()
    assert primary.locator('em').count() == 1
    outputs = page.locator('.properties label:has(output)')
    assert outputs.filter(has_text='Effective Locked').locator('output').inner_text() == 'true'
    lock.click()
    assert outputs.filter(has_text='Effective Locked').locator('output').inner_text() == 'false'
    before = canvas.screenshot()
    child.click()
    assert outputs.filter(has_text='Effective Visible').locator('output').inner_text() == 'true'
    assert before != canvas.screenshot()
    body.click(modifiers=['Shift'])
    targets = selected.all_text_contents()
    assert len(targets) == 2
    switch('Lead 1 · Visible').click(modifiers=['Control'])
    assert selected.all_text_contents() == targets
    assert canvas.evaluate('c => c === original') and not errors, errors
    print(browser.version, 'WebGL PASS 35 rows, Blur, modifiers, Tab/Space/Enter, inheritance, focus, canvas')
    browser.close()
