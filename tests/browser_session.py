"""Shared Playwright lifecycle for the seven Vite cases and static smoke."""
from contextlib import contextmanager, suppress
import json
import os
from pathlib import Path

from playwright.sync_api import sync_playwright

OUTPUT = Path(os.environ['CASE_DIR'])
errors = []
observations = []


@contextmanager
def session():
    if not __debug__:
        raise RuntimeError('Assertions required')
    with sync_playwright() as pw:
        browser = pw.chromium.launch(args=['--enable-unsafe-swiftshader', '--use-angle=swiftshader'])
        try:
            assert browser.version == '141.0.7390.37', browser.version
            yield browser
            assert not errors, errors
            assert observations
            (OUTPUT/'gpu.json').write_text(json.dumps(observations))
        except BaseException:
            for context in browser.contexts:
                for page in context.pages:
                    with suppress(Exception):
                        page.screenshot(path=OUTPUT/'failure.png', timeout=3000)
            raise
        finally:
            browser.close()


def open_app(page, dpr):
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('requestfailed', lambda r: errors.append((r.url, r.failure)))
    page.on('response', lambda r: errors.append((r.url, r.status)) if r.status >= 400 else None)
    url = os.environ['APP_URL']
    response = page.goto(url)
    assert response.status == 200 and page.url == url
    page.wait_for_function("document.querySelector('footer span')?.textContent.includes('.')")
    observe_gpu(page, dpr)


def observe_gpu(page, dpr):
    info = page.locator('.host canvas').evaluate("""c => {
        const g = c.getContext('webgl2')
        if (!g || g.isContextLost() || !c.clientWidth || !c.clientHeight ||
            g.drawingBufferWidth !== c.clientWidth * devicePixelRatio ||
            g.drawingBufferHeight !== c.clientHeight * devicePixelRatio)
            throw Error('WebGL2 buffer unavailable or wrong resolution')
        return {dpr:devicePixelRatio, width:c.width, height:c.height,
            gpu:g.getParameter(g.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)}
    }""")
    info['chromium'] = page.context.browser.version
    print(info, flush=True)
    assert info['dpr'] == dpr and 'SwiftShader' in info['gpu']
    observations.append(info)


def fulfill(route, response, source):
    assert response.ok and source != response.text(), route.request.url
    route.fulfill(response=response, body=source)
