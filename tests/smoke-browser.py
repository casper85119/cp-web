"""Black-box acceptance of one exact production or preview build."""
import os
from playwright.sync_api import expect
from browser_session import session, open_app, OUTPUT


def check(browser, dpr):
    page = browser.new_page(viewport={'width': 1440, 'height': 960}, device_scale_factor=dpr)
    page.set_default_timeout(15000)
    url, pr, sha = (os.environ[k] for k in ('APP_URL', 'CP_PR', 'CP_SHA'))
    assets = []
    page.on('response', lambda response: assets.append((response.url, response.status)))
    open_app(page, dpr)
    version = page.request.get(url+'version.json', max_redirects=0)
    assert version.status == 200 and version.json() == dict(pr=pr, sha=sha)
    badge = page.locator('header .preview')
    if pr == '0':
        expect(badge).to_have_count(0)
        expect(page.get_by_text('DEMO 0.1')).to_be_visible()
    else:
        expect(badge).to_be_visible()
        expect(badge).to_have_text(f'Preview #{pr} · {sha[:10]} · Compare SHA on PR')
        expect(badge).to_have_attribute('title', sha)
        expect(badge).to_have_attribute('href', 'https://github.com/casper85119/cp-web/pull/'+pr)
    expect(page.get_by_role('heading', name='Object List')).to_be_visible()
    rows = page.locator('.object-row')
    expect(rows).to_have_count(35)
    body = page.get_by_role('button', name='Package body', exact=True)
    body.click()
    expect(body).to_have_attribute('aria-pressed', 'true')
    add = page.get_by_role('button', name='Add Object', exact=True)
    modal = page.get_by_role('dialog', name='Add Object')
    add.click()
    modal.get_by_role('button', name='Cancel').click()
    expect(modal).to_have_count(0)
    expect(rows).to_have_count(35)
    expect(body).to_have_attribute('aria-pressed', 'true')
    add.click()
    modal.get_by_role('button', name='Create').click()
    expect(modal).to_have_count(0)
    expect(rows).to_have_count(36)
    selected = page.locator('.object-row [aria-pressed=true]')
    expect(selected).to_have_count(1)
    assert selected.inner_text() == page.get_by_label('Object Name', exact=True).input_value() != 'Package body'
    expect(page.locator('.dirty')).to_be_visible()
    scale = page.locator('footer span')
    initial = scale.inner_text()
    page.locator('.host canvas').hover()
    page.mouse.wheel(0, -120)
    expect(scale).not_to_have_text(initial)
    page.get_by_text('Zoom Fit', exact=False).click()
    expect(scale).to_have_text(initial)
    expect(page.get_by_role('alert')).to_have_count(0)
    page.screenshot(path=OUTPUT/f'dpr-{dpr}.png')
    assert all(path.startswith(url) and status == 200 for path, status in assets), assets
    for ext in ('.js', '.css'):
        assert any(path.startswith(url+'assets/') and path.endswith(ext) for path, _ in assets)
    print('PASS version, badge, assets, selection, cancel, create, zoom fit', dpr, assets)
    page.close()


with session() as chromium:
    for ratio in (1, 2):
        check(chromium, ratio)
