"""Run with external Python Playwright and system Chromium after npm run dev."""
from playwright.sync_api import sync_playwright

with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium',
                                 args=['--enable-unsafe-swiftshader'])
    page = browser.new_page(viewport={'width': 1440, 'height': 900})
    page.set_default_timeout(10000)
    page_errors = []
    page.on('pageerror', lambda error: page_errors.append(error))
    # Instrument only this test page's Vite responses.
    def instrument(route):
        response = route.fetch()
        source = response.text()
        if 'App.tsx' in route.request.url:
            source = source.replace('useState(() => createEditor(samples[0]));',
                                    'useState(() => createEditor(samples[0])); window.editor = editor;')
        else:
            source += '\nwindow.decimal = d;'
        route.fulfill(response=response, body=source)

    page.route('**/src/App.tsx*', instrument)
    page.route('**/src/samples.ts*', instrument)
    page.add_init_script("""{
      window.activeWheels = new Set()
      const add = HTMLCanvasElement.prototype.addEventListener
      HTMLCanvasElement.prototype.addEventListener = function(type, fn, options) {
        if (type === 'wheel' && options?.signal) {
          activeWheels.add(fn)
          options.signal.addEventListener('abort', () => activeWheels.delete(fn))
        }
        return add.call(this, type, fn, options)
      }
    }""")
    page.goto('http://localhost:5173/cp-web/')
    page.wait_for_function('window.editor?.snapshot().status')
    run = page.evaluate
    print(browser.version, run('editor.snapshot().status'))
    page.get_by_text('Package body', exact=True).first.click()
    canvas = page.locator('.host canvas')
    def point(x, y):
        rect = canvas.bounding_box()
        scale = run('editor.snapshot().status.scale')
        return (rect['x'] + rect['width']/2 + x*scale, rect['y'] + rect['height']/2 - y*scale)

    def click(pos, *mods):
        page.mouse.move(*pos)
        page.mouse.down()
        for key in mods:
            page.keyboard.down(key)
        page.mouse.up()
        for key in reversed(mods):
            page.keyboard.up(key)

    def selected():
        return page.locator('aside [aria-pressed=true]').all_text_contents()

    pad, lead, blank = point(-4, 2.25), point(-2.9, 2.25), point(0, 0)
    click(pad)
    assert selected() == ['Pad 1']
    single = canvas.screenshot()
    click(lead, 'Shift', 'Alt')
    assert selected() == ['Lead 1', 'Pad 1']
    assert run("!editor.snapshot().dirty")
    assert canvas.screenshot() != single
    assert page.locator('dd').all_text_contents() == ['2', '1', '1']
    click(pad, 'Shift', 'Alt')
    assert selected() == ['Lead 1', 'Soldermask_Top']
    for keys in [('Control',), ('Control', 'Shift'), ('Meta',)]:
        click(pad, *keys)
        assert selected() == ['Lead 1', 'Soldermask_Top']
    click(pad, 'Control', 'Alt')
    assert selected() == ['Lead 1']
    click(blank, 'Shift')
    click(blank, 'Control')
    assert selected() == ['Lead 1']
    click(blank, 'Alt')
    assert not selected()
    for dx in [5, 4]:
        page.mouse.move(*pad)
        page.mouse.down()
        page.mouse.move(pad[0]+dx, pad[1])
        page.mouse.move(*pad)
        page.mouse.up()
        assert selected() == ([] if dx == 5 else ['Pad 1'])
    for event in ['pointercancel', 'lostpointercapture', 'blur']:
        page.mouse.move(*blank)
        page.mouse.down()
        run("""event => event === 'blur' ? window.dispatchEvent(new Event(event)) :
          document.querySelector('canvas').dispatchEvent(new PointerEvent(event,{pointerId:1}))""", event)
        page.mouse.up()
        assert selected() == ['Pad 1']
    page.mouse.click(*blank, button='right')
    assert selected() == ['Pad 1']
    body = page.locator('section.outline button').first
    body.click(modifiers=['Shift'])
    assert selected() == ['Package body', 'Pad 1']
    body.click(modifiers=['Control'])
    assert selected() == ['Pad 1']
    body.press('Shift+Enter')
    assert selected() == ['Package body', 'Pad 1']
    body.press('Enter')
    assert selected() == ['Package body']
    print('PASS: real pointer overlap, release modifiers, gesture cancellation, PNG and list keyboard')
    rect = canvas.bounding_box()
    page.mouse.move(rect['x']+1, blank[1])
    page.mouse.down()
    page.mouse.move(rect['x']-1, blank[1])
    page.mouse.up()
    assert selected() == ['Package body']
    page.mouse.move(*blank)
    page.mouse.down()
    page.mouse.wheel(0, -100)
    page.wait_for_function('editor.snapshot().status.scale > 71')
    page.mouse.up()
    assert selected() == ['Package body']
    run('editor.fit()')
    canvas.hover()
    page.mouse.down(button='middle')
    page.mouse.move(760, 470)
    page.mouse.up(button='middle')
    run('window.initialScale = editor.snapshot().status.scale')
    page.mouse.wheel(0, -200)
    page.wait_for_function('editor.snapshot().status.scale > initialScale')
    run("""() => {
      window.old = document.querySelector('.host canvas')
      window.gl = old.getContext('webgl2') || old.getContext('webgl')
      window.update = (i, operation) => editor.dispatch({kind:'update',
        id:editor.snapshot().scene.collection.objects[i].common.id, operation})
      window.view = editor.snapshot().status
    }""")
    assert run("activeWheels.size === 1")
    before = canvas.screenshot()
    assert run("update(1,{kind:'resizeObject',parameters:{width:decimal('3'),height:decimal('6')}}).ok")
    assert canvas.screenshot() != before
    assert run("old === document.querySelector('.host canvas') && gl.canvas === old && editor.snapshot().status.scale === view.scale")
    assert run("activeWheels.size === 1 && Array.from(document.querySelectorAll('dt')).some(dt => dt.textContent === 'width' && dt.nextElementSibling.textContent === '3')")
    assert run("""() => {
      old.dispatchEvent(new PointerEvent('pointermove', {clientX:760,clientY:470}))
      return JSON.stringify(view) === JSON.stringify(editor.snapshot().status)
    }""")
    # Exclude only the DOM alert overlay from the two canvas captures.
    capture_style = '[role="alert"] { visibility: hidden !important }'
    page.locator('section.land button').first.click(modifiers=['Shift'])
    assert selected() == ['Package body', 'Pad 1']
    page.mouse.move(760, 470)
    accepted_pixels = canvas.screenshot(style=capture_style)
    run('window.accepted = editor.snapshot()')
    reject = run("update(2,{kind:'resizeObject',parameters:{radius:decimal('1000000')}})")
    assert not reject['ok'] and 'budget' in reject['error']
    page.get_by_role('alert').wait_for()
    assert canvas.screenshot(style=capture_style) == accepted_pixels
    assert run("""() => {
      const current = editor.snapshot()
      if (old !== document.querySelector('.host canvas') || accepted.selection.length !== 2 ||
          !accepted.dirty || current.scene !== accepted.scene ||
          current.selection !== accepted.selection || current.dirty !== accepted.dirty ||
          !current.rejection?.includes('budget')) return false
      // Recompute the world point at the same CSS position to detect pan as well as zoom.
      old.dispatchEvent(new PointerEvent('pointermove', {clientX:760,clientY:470}))
      const status = editor.snapshot().status
      return !!status?.cursor && JSON.stringify(status) === JSON.stringify(accepted.status)
    }""")
    print('PASS: rejected edit preserved canvas PNG, scene, selection, camera and dirty flag')
    print(run('view'), reject)
    dropdown = page.locator('select')
    page.once('dialog', lambda dialog: dialog.dismiss())
    dropdown.select_option('Shape Gallery')
    assert dropdown.input_value() == 'IC Package' and run('old.isConnected')
    assert page.get_by_role('alert').is_visible()
    assert run('editor.snapshot().rejection && editor.snapshot().scene === accepted.scene')
    assert run("update(0,{kind:'resizeObject',parameters:{width:decimal('40'),height:decimal('9')}}).ok")
    run('editor.fit()')
    assert run('editor.snapshot().status.scale < 30')
    assert run("""() => {
      for (const o of editor.snapshot().scene.collection.objects) {
        if (!editor.dispatch({kind:'remove', id:o.common.id}).ok) return false
      }
      editor.fit()
      return editor.snapshot().status.scale === 40 && old.isConnected
    }""")
    page.once('dialog', lambda dialog: dialog.accept())
    dropdown.select_option('Shape Gallery')
    page.wait_for_function('!old.isConnected && editor.snapshot().status && !editor.snapshot().dirty')
    assert canvas.count() == 1 and run('activeWheels.size === 1')
    page.locator('section.land button').last.click()
    assert 'Hidden' in selected()[0]
    page.locator('section.outline button').first.click(modifiers=['Shift'])
    assert len(selected()) == 2 and 'Locked' in selected()[0]
    run("""() => {
      const c = document.querySelector('.host canvas')
      const ctx = c.getContext('webgl2') || c.getContext('webgl')
      ctx.getExtension('WEBGL_lose_context').loseContext()
    }""")
    page.wait_for_function('editor.snapshot().fatal && !editor.snapshot().status')
    assert canvas.count() == 0 and run('activeWheels.size === 0')
    dropdown.select_option('IC Package')
    page.wait_for_function('editor.snapshot().status')
    assert canvas.count() == 1 and run('activeWheels.size === 1')
    page.set_viewport_size({'width': 1280, 'height': 800})
    page.wait_for_function('document.querySelector(".host canvas").width === document.querySelector(".host").clientWidth')
    cdp = page.context.new_cdp_session(page)
    cdp.send('Emulation.setDeviceMetricsOverride', dict(width=1280, height=800, deviceScaleFactor=2, mobile=False))
    page.mouse.move(620, 420)
    page.wait_for_function('document.querySelector(".host canvas").width === 2 * document.querySelector(".host").clientWidth')
    assert not selected()
    pad = point(-4, 2.25)
    click(pad, 'Alt')
    assert selected() == ['Soldermask_Top']
    for offset in [4, 6]:
        edge = point(2.5, 0)
        click((edge[0]+offset, edge[1]))
        assert selected() == (['Package body'] if offset == 4 else [])
    click(pad)
    page.mouse.move(*point(0, 0))
    page.mouse.down()
    assert run("update(1,{kind:'renameObject',name:'Changed'}).ok")
    page.mouse.up()
    assert selected() == ['Pad 1']
    page.mouse.down()
    cdp.send('Emulation.setDeviceMetricsOverride', dict(width=1260, height=800, deviceScaleFactor=2, mobile=False))
    page.wait_for_function('innerWidth === 1260')
    page.wait_for_function('document.querySelector(".host canvas").width === 2 * document.querySelector(".host").clientWidth')
    page.mouse.up()
    assert selected() == ['Pad 1']
    page.mouse.down()
    cdp.send('Emulation.setDeviceMetricsOverride', dict(width=1260, height=800, deviceScaleFactor=1, mobile=False))
    page.mouse.up()
    page.wait_for_function('document.querySelector(".host canvas").width === document.querySelector(".host").clientWidth')
    assert selected() == ['Pad 1']
    # Context loss is handled by the renderer and must not escape as a page error.
    page.close()
    assert not page_errors, [error.stack or str(error) for error in page_errors]
    print('PASS: no uncaught page errors')
    print('PASS: Fit, empty, listener cleanup, resize, DPR 2')
    print('PASS: resize, camera, rejection, cancel/discard, context loss and recovery')
    browser.close()
