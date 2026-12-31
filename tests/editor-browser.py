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
        if 'main.tsx' in route.request.url:
            source = source.replace('createRoot(document.getElementById("root")).render',
                                    '(window.testRoot = createRoot(document.getElementById("root"))).render')
        elif 'App.tsx' in route.request.url:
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
        return page.locator('aside:first-of-type [aria-pressed=true]').all_text_contents()
    overlay = page.locator('.host > div')

    def begin(start, end):
        page.mouse.move(*start)
        page.mouse.down()
        page.mouse.move(*end)
        assert overlay.count() == 1
        assert canvas.evaluate('c => c.hasPointerCapture(1)')

    def finish(*mods):
        for key in mods:
            page.keyboard.down(key)
        page.mouse.up()
        for key in reversed(mods):
            page.keyboard.up(key)
        assert not overlay.count()

    def pixels():
        return canvas.screenshot()

    def boxes():
        overlap = point(-4, 2.25)
        click(overlap, 'Alt')
        assert selected() == ['Lead 1']
        left, right = point(-5.5, 3.1), point(-2.2, 1.55)
        cross = point(-3, 3.1)
        end = point(-4, 2.2)
        before = pixels()
        begin(left, right)
        assert overlay.evaluate("e => e.style.borderStyle === 'solid' && getComputedStyle(e).pointerEvents === 'none'")
        assert selected() == ['Lead 1'] and pixels() != before
        page.keyboard.press('Escape')
        finish()
        assert selected() == ['Lead 1']
        assert pixels() == before
        begin(left, right)
        finish()
        assert selected() == ['Lead 1', 'Pad 1']
        assert page.locator('dd').all_text_contents() == ['2', '1', '1']
        both = pixels()
        assert both != before
        begin(cross, right)
        page.mouse.move(*end)
        assert overlay.evaluate("e => e.style.borderStyle === 'dashed'")
        assert pixels() != both
        finish('Shift', 'Alt')
        assert selected() == ['Lead 1', 'Top★', 'Soldermask_Top'], selected()
        begin(cross, end)
        finish('Control', 'Alt')
        assert not selected()
        begin(cross, end)
        finish()
        assert selected() == ['Lead 1', 'Pad 1'] and pixels() == both
        for keys in [('Control', 'Shift'), ('Meta',)]:
            begin(left, point(-5.3, 3))
            finish(*keys)
            assert selected() == ['Lead 1', 'Pad 1']
        for cancel in ['blur', 'pointercancel', 'lostpointercapture', 'fit', 'origin', 'right', 'middle', 'sibling']:
            run('window.priorSelection = editor.snapshot().selection')
            # A stale release here would clear both selected targets.
            begin(left, point(-5.3, 3))
            if cancel == 'origin':
                canvas.evaluate("c => c.style.transform = 'translateX(1px)'")
            elif cancel == 'fit':
                run('editor.fit()')
            elif cancel == 'sibling':
                before_rect = canvas.bounding_box()
                run('''() => {
                    window.spacer = document.createElement('div')
                    spacer.style.height = '3px'
                    document.body.prepend(spacer)
                }''')
                assert canvas.bounding_box() == {**before_rect, 'y': before_rect['y'] + 3}
            elif cancel in ('right', 'middle'):
                page.mouse.down(button=cancel)
                page.mouse.up(button=cancel)
            elif cancel == 'lostpointercapture':
                canvas.evaluate('c => c.releasePointerCapture(1)')
                page.mouse.move(*point(-5.25, 3))
            elif cancel == 'blur':
                run("window.dispatchEvent(new Event('blur'))")
            else:
                canvas.evaluate("(c,t) => c.dispatchEvent(new PointerEvent(t,{pointerId:1}))", cancel)
            overlay.wait_for(state='detached', timeout=1500)
            if cancel == 'sibling':
                run('spacer.remove()')
            canvas.evaluate("c => c.style.transform = ''")
            assert run('editor.snapshot().selection === priorSelection'), cancel
            finish()
            assert run('editor.snapshot().selection === priorSelection'), cancel
            assert selected() == ['Lead 1', 'Pad 1']
        for pos in [left, (left[0], right[1]), (right[0], left[1])]:
            begin(left, right)
            page.mouse.move(*pos)
            finish()
            assert selected() == ['Lead 1', 'Pad 1']
        rect = canvas.bounding_box()
        begin(cross, (rect['x'] - 40, end[1]))
        assert abs(overlay.bounding_box()['x'] - rect['x']) < 1
        finish()
        assert selected() == ['Lead 1', 'Pad 1', 'Board perimeter'], selected()
        click(point(0, 0))
        assert not selected() and not run('editor.snapshot().dirty')
        print('PASS: Window, Crossing, overlay PNG, capture, cancellation, batch modifiers, DPR', run('devicePixelRatio'))

    boxes()
    # Synthetic samples supplement real capture for sequences not exposed by Playwright.
    origin = point(-5.5, 3.1)
    dest = point(-2.2, 1.55)
    page.mouse.move(*origin)
    page.mouse.down()
    canvas.evaluate("""(c, [x,y]) => c.dispatchEvent(new PointerEvent('pointerup',
        {clientX:x,clientY:y,pointerType:'mouse',pointerId:1,isPrimary:true,button:0}))""", dest)
    page.mouse.up()
    assert selected() == ['Lead 1', 'Pad 1']
    page.mouse.move(*origin)
    page.mouse.down()
    canvas.evaluate("""(c, [x,y]) => {
        const init = {clientX:x,clientY:y,pointerType:'mouse',pointerId:1,isPrimary:true,buttons:1}
        const event = new PointerEvent('pointermove', init)
        event.getCoalescedEvents = () => [new PointerEvent('pointermove', {...init,clientX:x+10})]
        c.dispatchEvent(event)
    }""", origin)
    assert overlay.count() == 1
    page.mouse.move(origin[0]+2, origin[1]+2)
    finish('Shift')
    assert selected() == ['Lead 1', 'Pad 1']
    begin(origin, dest)
    run('editor.select(editor.snapshot().scene.rows[0])')
    assert not overlay.count()
    finish()
    assert selected() == ['Board perimeter']
    # Pan, then zoom about the shifted world origin and box in the updated frame.
    center = point(0, 0)
    shifted = (center[0]+20, center[1]+10)
    page.mouse.move(*center)
    page.mouse.down(button='middle')
    page.mouse.move(*shifted)
    page.mouse.up(button='middle')
    run('window.preZoom = editor.snapshot().status.scale')
    page.mouse.wheel(0, -60)
    page.wait_for_function('editor.snapshot().status.scale > preZoom')
    scale = run('editor.snapshot().status.scale')
    begin((shifted[0]-5.5*scale, shifted[1]-3.1*scale),
          (shifted[0]-2.2*scale, shifted[1]-1.55*scale))
    finish()
    assert selected() == ['Lead 1', 'Pad 1']
    run('editor.fit()')

    pad, lead, blank = point(-4.7, 2.25), point(-2.9, 2.25), point(0, 0)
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
    assert run("activeWheels.size === 1 && document.querySelector('[aria-label=Width]').value === '3'")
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
    dropdown = page.locator('header select')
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
    hidden = page.locator('section.land .object-row').last
    hidden.locator('[aria-pressed]').click()
    assert len(selected()) == 1 and hidden.locator('[aria-pressed=true]').count() == 1
    assert 'Effective false' in hidden.get_by_role('switch', name='Visible').get_attribute('title')
    page.locator('section.outline button').first.click(modifiers=['Shift'])
    assert len(selected()) == 2 and page.locator('section.outline .object-row:has([aria-pressed=true])').get_by_role('switch', name='Locked').is_checked()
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
    pad = point(-4.7, 2.25)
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
    run('window.priorSelection = editor.snapshot().selection')
    begin(point(0, 0), point(1, 1))
    cdp.send('Emulation.setDeviceMetricsOverride', dict(width=1260, height=800, deviceScaleFactor=1, mobile=False))
    overlay.wait_for(state='detached')
    assert run('devicePixelRatio === 1 && editor.snapshot().selection === priorSelection')
    finish()
    assert run('editor.snapshot().selection === priorSelection')
    page.wait_for_function('document.querySelector(".host canvas").width === document.querySelector(".host").clientWidth')
    assert selected() == ['Pad 1']
    page.mouse.move(*point(0, 0))
    page.mouse.down()
    cdp.send('Emulation.setDeviceMetricsOverride', dict(width=1260, height=800, deviceScaleFactor=2, mobile=False))
    page.mouse.up()
    page.wait_for_function('document.querySelector(".host canvas").width === 2 * document.querySelector(".host").clientWidth')
    assert run('editor.snapshot().selection === priorSelection')
    # Context loss is handled by the renderer and must not escape as a page error.
    page.close()
    # Use a native DPR 2 browser context for PNG comparisons. A metrics override
    # alone can be reset by screenshot capture, which invalidates a gesture.
    page = browser.new_page(viewport={'width': 1280, 'height': 800}, device_scale_factor=2)
    page.on('pageerror', lambda error: page_errors.append(error))
    page.route('**/src/main.tsx*', instrument)
    page.route('**/src/App.tsx*', instrument)
    page.goto('http://localhost:5173/cp-web/')
    page.wait_for_function('window.editor?.snapshot().status')
    run = page.evaluate
    canvas = page.locator('.host canvas')
    overlay = page.locator('.host > div')
    assert canvas.evaluate('c => c.width === 2 * c.clientWidth')
    boxes()
    click(point(-4, 2.25))
    assert selected() == ['Lead 1']
    run('window.priorSelection = editor.snapshot().selection')
    begin(point(0, 0), point(1, 1))
    run('window.oldHost = document.querySelector(".host")')
    run('testRoot.unmount()')
    assert run('!oldHost.isConnected && !oldHost.childElementCount')
    assert not canvas.count() and not overlay.count()
    finish()
    assert run('editor.snapshot().selection === priorSelection')
    page.close()
    assert not page_errors, [error.stack or str(error) for error in page_errors]
    print('PASS: no uncaught page errors')
    print('PASS: Fit, empty, listener cleanup, resize, DPR 2')
    print('PASS: resize, camera, rejection, cancel/discard, context loss and recovery')
    browser.close()
