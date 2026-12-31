"""TASK-014A. Run with npm run dev, external Playwright and system Chromium."""
from playwright.sync_api import sync_playwright


def check(browser, dpr):
    page = browser.new_page(viewport={'width': 1440, 'height': 960}, device_scale_factor=dpr)
    page.set_default_timeout(10000)
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))

    def observe(route):
        response = route.fetch()
        source = response.text()
        if 'App.tsx' in route.request.url:
            init = 'useState(() => createEditor(samples[0]));'
            source = source.replace(init, init + ' window.editor = editor;')
        else:
            source = source.replace('const app = new Application();', '''
                const app = window.app = new Application();
                window.count = 0;
                window.snap = () => ({camera, accepted, count, ...editor.snapshot()});
                window.last = () => snap().scene.collection.objects.at(-1);
                window.save = () => { window.old = snap() };
                window.unchanged = () => ['camera','accepted','count','scene','selection','dirty','showPins']
                  .every(k => snap()[k] === old[k]);
                window.selected = () => {
                  const s = snap(), id = last().common.id;
                  const paths = s.accepted.paths.filter(p => p.highlight);
                  return s.dirty && s.camera === old.camera && s.count === old.count+1 &&
                    s.scene.collection.objects.length === old.scene.collection.objects.length+1 &&
                    s.selection.length === 1 && s.selection[0].id === id && !s.selection[0].layerId &&
                    paths.length === 1 && paths[0].item.id === id;
                };
            ''').replace('accepted = frame;', 'accepted = frame; window.count++;')
        route.fulfill(response=response, body=source)

    page.route('**/src/App.tsx*', observe)
    page.route('**/renderer-2d/src/browser.ts*', observe)
    page.goto('http://localhost:5173/cp-web/')
    page.wait_for_function('window.editor?.snapshot().status && window.snap')
    run = page.evaluate
    run('new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))))')
    assert run('app.renderer.gl instanceof WebGL2RenderingContext && app.renderer.resolution===devicePixelRatio')
    print(browser.version, 'DPR', dpr, run('''() => {
      const gl=app.renderer.gl
      return gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info').UNMASKED_RENDERER_WEBGL)
    }'''))
    add = page.get_by_role('button', name='Add Object', exact=True)
    modal = page.get_by_role('dialog', name='Add Object')
    create = modal.get_by_role('button', name='Create')
    cancel = modal.get_by_role('button', name='Cancel')
    field = modal.get_by_label
    kind, shape = field('Object Type'), field('Shape Type')
    x, y, rotation = field('Position X'), field('Position Y'), field('Rotation')
    pin = field('Pin Number')
    width = field('Width')

    # AC01,03,20,21. Use actual pointer input over the inert background.
    run('save()')
    add.click()
    assert kind.evaluate('n=>n===document.activeElement')
    assert [n.input_value() for n in [kind, shape, width, field('Height'), x, y, rotation]] == [
        'outline', 'rectangle', '2', '1', '0', '0', '0']
    width.fill('7')
    page.mouse.move(355, 200)
    page.mouse.wheel(0, -100)
    for button in ['left', 'middle']:
        page.mouse.down(button=button)
        page.mouse.move(425, 290)
        page.mouse.up(button=button)
    page.mouse.click(90, 160)
    assert modal.is_visible() and run('unchanged()')
    width.focus()
    page.keyboard.press('Escape')
    modal.wait_for(state='detached')
    assert add.evaluate('n=>n===document.activeElement') and run('unchanged()')
    add.press('Enter')
    assert width.input_value() == '2'

    def reject():
        create.click()
        assert modal.get_by_role('alert').is_visible() and run('unchanged()')

    # AC06/18. Factory, projection and renderer preparation rejections.
    for text in ['', '0', '-1', '1.00001', 'NaN']:
        width.fill(text)
        reject()
        assert width.input_value() == text
    width.fill('2')
    x.fill('100000000000000000000')
    reject()
    x.fill('0')
    shape.select_option('circle')
    field('Radius').fill('100000000')
    reject()
    assert 'budget' in modal.inner_text()
    shape.select_option('dShape')
    assert field('Direction').input_value() == 'right'
    shape.select_option('rectangle')
    kind.select_option('lead')
    # AC11–13. Preserve raw invalid paste, composition and repeat Enter.
    pin.evaluate("""n => {
      const data = new DataTransfer()
      data.setData('text/plain','A\\n')
      n.dispatchEvent(new ClipboardEvent('paste',{clipboardData:data,bubbles:true,cancelable:true}))
    }""")
    assert pin.input_value() == 'A\n'
    reject()
    assert 'ASCII' in modal.inner_text()
    pin.fill('全形')
    reject()
    pin.fill('1')
    reject()
    assert 'Duplicate' in modal.inner_text()
    pin.fill('001aA!')
    for flags in [{'isComposing': True}, {'repeat': True}]:
        pin.dispatch_event('keydown', {'key': 'Enter', **flags})
    assert run('unchanged()')
    pin.press('Enter')
    assert run("selected() && last().pinNumber==='001aA!'") and not modal.count()

    # AC22. Accepted Property edit survives cancel. Rejected input stays editable.
    name = page.get_by_label('Object Name', exact=True)
    name.fill('Created lead')
    add.click()
    cancel.click()
    assert run("last().common.name==='Created lead'")
    name.fill(' bad')
    add.click()
    cancel.click()
    assert page.locator('.field-error').is_visible() and name.input_value() == ' bad'
    name.press('Escape')

    # AC04/09/15–17/21/23. Single Land, double click, off-screen, pins off.
    def toggle():
        page.get_by_role('button', name='Filter', exact=True).hover()
        page.get_by_label('Show Pin Numbers').click()

    toggle()
    run('save()')
    add.click()
    kind.select_option('land')
    layer = field('Primary Layer Type')
    assert layer.input_value() == 'Top'
    layer.select_option('Drill')
    pin.fill('001aA!')
    width.fill('bad')
    shape.select_option('circle')
    assert field('Radius').input_value() == '1'
    x.fill('100')
    y.fill('-2.125')
    rotation.fill('-90')
    create.dblclick()
    assert run("""selected() && !snap().showPins && !snap().accepted.labels.length &&
      last().layers.length===1 && last().layers[0].type==='Drill' &&
      last().transform.rotation.toString()==='270' && last().transform.position.y.toString()==='-2.125' &&
      snap().accepted.paths.at(-1).path.every(p=>p.x>app.canvas.clientWidth)""")
    assert name.input_value() == 'Circle_1'
    assert page.locator('section.land button[aria-pressed=true]').inner_text() == 'Circle_1'
    name.fill('New pad')
    name.press('Enter')
    page.get_by_text('Zoom Fit', exact=False).click()
    assert run('snap().accepted.paths.at(-1).path.every(p=>p.x>0 && p.x<app.canvas.clientWidth)')
    toggle()
    assert run("""app.stage.children[1].children.filter(p=>p.text==='001aA!').length===2 &&
      snap().accepted.labels.filter(l=>l.text==='001aA!' && l.position.x > snap().camera.x+50*snap().camera.scale).length===1""")

    # AC01. Use the existing coordinator to exercise an empty sample and fatal loss.
    run("""() => {for (const o of snap().scene.collection.objects)
      if (!editor.dispatch({kind:'remove',id:o.common.id}).ok) throw Error('remove failed')}""")
    assert run('!snap().scene.collection.objects.length')
    add.click()
    kind.select_option('lead')
    pin.fill('invalid pin')
    kind.select_option('board')
    create.click()
    assert run("last().kind==='board' && !('pinNumber' in last())")
    run("app.canvas.dispatchEvent(new Event('webglcontextlost', {cancelable:true}))")
    page.wait_for_function('!!editor.snapshot().fatal')
    assert add.is_disabled()
    assert not errors, errors
    print('Create, rejection, selection, controls, recovery passed', dpr)
    page.close()


with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path='/usr/bin/chromium', args=['--enable-unsafe-swiftshader'])
    for factor in [1, 2]:
        check(browser, factor)
    browser.close()
