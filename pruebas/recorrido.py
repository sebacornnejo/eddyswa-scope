"""Recorre la web compilada como lo haría una persona, en computadora y en teléfono. Uso: recorrido.py [DIRECCION] [CARPETA_CAPTURAS]"""
import asyncio, math, os, re, sys
from playwright.async_api import async_playwright
URL = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:5311/'; CAP = sys.argv[2] if len(sys.argv) > 2 else None
fallas = []
def ver(c, que, detalle=''):
    print(('  bien  ' if c else '  MAL   ')+que+('' if c else f'  [{detalle}]')); c or fallas.append(que)

async def abrir(p, w, h, movil=False, hash_='', idioma='es-AR'):
    b = await p.chromium.launch(); c = await b.new_context(viewport=dict(width=w, height=h), device_scale_factor=2 if movil else 1, has_touch=movil, is_mobile=movil, locale=idioma); q = await c.new_page(); q.err = []
    q.on('console', lambda e: e.type == 'error' and q.err.append(e.text)); q.on('pageerror', lambda e: q.err.append(str(e))); q.on('request', lambda r: r.url.startswith(('data:', 'blob:', URL.rstrip('/'))) or q.err.append('pide afuera: '+r.url))
    await q.goto(URL+hash_); await q.wait_for_selector('#player button', timeout=30000); await q.wait_for_timeout(700); return b, q
num = lambda s: int(re.sub(r'\D', '', s) or 0)
async def nacidos(q): return num(await q.locator('#reads b').first.evaluate('e => e.firstChild.textContent'))
async def salen(q): return num(await q.inner_text('#reads .opt b small'))
async def geo(q): return await q.evaluate("""() => { const e = document.querySelector('#stage'), r = e.getBoundingClientRect(), [x, y, l, i, o] = e.dataset.g.split(',').map(Number); return {x: r.left+x, y: r.top+y, l, i, o} }""")
async def menu(q):
    if not await q.locator('#dock').is_visible(): await q.click('#tab button'); await q.wait_for_timeout(250)
async def lleno(q):  # un punto sobre un arco: donde el cursor muestra el nombre de un remolino
    g = await geo(q)
    for k in range(300):
        x, y = en_anillo(g, (k*.0618) % .96+.02, g['i']+(g['o']-g['i'])*((k*.37) % 1)); await q.mouse.move(x, y); await q.wait_for_timeout(8)
        if not await q.locator('#tip').is_hidden() and re.match(r'[AC]\d{4}-', await q.inner_text('#tip')): return x, y
def en_anillo(g, f, r): a = -math.pi/2+math.radians(6.5)+f*math.radians(347); return g['x']+math.cos(a)*r, g['y']+math.sin(a)*r
async def limite(q):  # píxeles lima en el lienzo del mapa: el límite de la zona
    return await q.evaluate("""() => { const c = document.querySelectorAll('#stage canvas')[0], d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i+1] > 120 && d[i+1] > d[i+2]+90 && d[i+1] > d[i]+30) n++; return n }""")
async def foto(q, n):
    if CAP: os.makedirs(CAP, exist_ok=True); await q.screenshot(path=f'{CAP}/{n}.png')
async def desborde(q): return await q.evaluate("""() => { const w = innerWidth, m = []; for (const e of document.querySelectorAll('#bridge *, #tab *, #legend *, #range *, #dock *, #card *, #player *, #zoom *, #sheet *')) { const r = e.getBoundingClientRect(); if (r.width && !e.closest('.scroll') && !e.closest('svg') && (r.right > w+1 || r.left < -1)) m.push(e.tagName+'.'+e.className+' '+e.textContent.slice(0, 20)) } return m.slice(0, 4) }""")

async def computadora(p):
    b, q = await abrir(p, 1440, 900); ini = await nacidos(q); ver(ini > 0, 'abre con remolinos', ini)
    a, c = [num(await q.locator('#reads button b').nth(i).inner_text()) for i in (1, 2)]; ver(a+c == ini, 'los dos tipos suman el total', (a, c, ini))
    ver(not await q.locator('#dock').is_visible(), 'el menú abre plegado'); T = q.locator('#reads button')
    g = await geo(q); ver(g['l']/g['o'] > .8 and '3 años' in await q.inner_text('#range'), 'abre con tres años y el mapa ocupa el círculo', (g['l']/g['o'], await q.inner_text('#range'))); ver(await limite(q) < 20, 'el mapa general no marca el límite de la CBM', await limite(q))
    k = await q.inner_text('#legend'); ver(all(s in k for s in ('CBM', 'FSA', 'FST', 'Confluencia Brasil-Malvinas', 'Frente Subantártico', 'Frente Subtropical')), 'las siglas están aclaradas', k)
    async def arcos():  # colores que hay de verdad en el lienzo de los anillos
        return await q.evaluate("""() => { const c = document.querySelectorAll('#stage canvas')[2], d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let a = 0, b = 0; for (let i = 0; i < d.length; i += 4) if (d[i+3] > 60) { if (d[i] > d[i+2]+90) a++; else if (d[i+2] > d[i]+90 && d[i+1] > 80) b++ } return [a, b] }""")
    x = await arcos(); ver(min(x) > 500, 'hay arcos de los dos tipos', x); await T.nth(1).click(); await q.wait_for_timeout(250); x = await arcos(); ver(x[0] > 500 and x[1] < 40 and await T.nth(1).get_attribute('aria-pressed') == 'true', 'solo anticiclónicos', x); await foto(q, 'anticiclonicos')
    await T.nth(2).click(); await q.wait_for_timeout(250); x = await arcos(); ver(x[1] > 500 and x[0] < 40 and await nacidos(q) == ini, 'solo ciclónicos, y los números no cambian', x); await T.nth(0).click()
    await menu(q); await foto(q, 'menu'); await q.mouse.move(150, 200); await q.wait_for_timeout(100); await q.mouse.move(720, 300); await q.wait_for_timeout(1400); ver(not await q.locator('#dock').is_visible(), 'el menú se pliega solo al salir'); await menu(q); await q.mouse.click(345, 840); await q.wait_for_timeout(250); ver(not await q.locator('#dock').is_visible(), 'y al tocar afuera'); await menu(q)
    g4 = q.locator('#dock .group').nth(0).locator('button'); await g4.nth(1).click(); await q.wait_for_timeout(200); n4 = await nacidos(q); await g4.nth(2).click(); await q.wait_for_timeout(200); n6 = await nacidos(q); ver(ini > n4 > n6, 'más duración mínima, menos remolinos', (ini, n4, n6)); await g4.nth(0).click()
    r = q.locator('#dock .group').nth(1).locator('button'); s = await salen(q); await r.nth(1).click(); await q.wait_for_timeout(200); l = await salen(q); ver(ini > s > l >= 0 and await nacidos(q) == ini, 'menos remolinos llegan lejos, y el total no cambia', (ini, s, l)); await r.nth(0).click()
    g = await geo(q); x, y = en_anillo(g, 1, g['o']+3); await q.mouse.move(x, y); await q.mouse.down(); x, y = en_anillo(g, .5, g['o']+3)
    for f in (.95, .85, .7, .6, .5): await q.mouse.move(*en_anillo(g, f, g['o']+3))
    await q.mouse.up(); await q.wait_for_timeout(250); v = await nacidos(q); ver(0 < v < ini, 'la ventana del año filtra', (v, ini)); await menu(q); ver(await q.locator('#dock .between').count() == 1, 'dice entre qué fechas'); await foto(q, 'ventana'); await q.click('#dock .between button'); await q.wait_for_timeout(200); ver(await nacidos(q) == ini, 'vuelve al año entero')
    await q.keyboard.press('Escape'); f0 = await q.inner_text('#player .date'); await q.mouse.click(*en_anillo(g, .2, (g['i']+g['o'])/2)); await q.wait_for_timeout(200); await q.keyboard.press('Escape'); await q.wait_for_timeout(200); f1 = await q.inner_text('#player .date'); ver(f0 != f1 and 'mar' in f1, 'tocar un anillo cambia la fecha', (f0, f1))
    await q.click('#player button.go'); await q.wait_for_timeout(1500); f2 = await q.inner_text('#player .date'); await foto(q, 'corre'); await q.click('#player button.go'); ver(f2 != f1, 'reproduce', (f1, f2)); await q.wait_for_timeout(200); f3 = await q.inner_text('#player .date'); await q.wait_for_timeout(300); ver(f3 == await q.inner_text('#player .date'), 'pausa')
    await q.keyboard.press('ArrowRight'); await q.keyboard.press('ArrowRight'); await q.wait_for_timeout(200); ver(f3 != await q.inner_text('#player .date'), 'las flechas mueven la fecha')
    h = None
    for k in range(400):
        an, rr = k*2.4, 6+k*g['l']*.75/400; await q.mouse.move(g['x']+math.cos(an)*rr-40, g['y']+math.sin(an)*rr)
        if k % 4 == 0 and not await q.locator('#tip').is_hidden(): h = (g['x']+math.cos(an)*rr-40, g['y']+math.sin(an)*rr); break
    ver(h is not None, 'hay remolinos bajo el cursor')
    if h: await q.mouse.click(*h); await q.wait_for_timeout(300); ver(await q.locator('#card').is_visible(), 'la ficha se abre'); ver(await limite(q) < 20, 'el mapa tampoco marca el límite con un remolino elegido', await limite(q)); ver(await q.locator('#card .life line[stroke="#a8ff00"]').count() == 1 and 'CBM' in await q.inner_text('#card .note.zone'), 'la gráfica marca el día en que sale, con su leyenda'); n = await q.inner_text('#card h2'); ver(re.fullmatch(r'[AC]\d{4}-\d{2,3}', n.strip()) is not None, 'la ficha tiene nombre', n); await foto(q, 'ficha')
    await q.wait_for_timeout(400); u = q.url; ver('e='+n.strip() in u, 'la dirección lo recuerda', u); await q.click('#card .act.solid'); await q.wait_for_timeout(700); ver('❚❚' in await q.inner_text('#player button.go'), 'repite su recorrido'); await q.keyboard.press(' '); await q.click('#card .act:not(.solid) >> nth=0'); await q.wait_for_timeout(300); await foto(q, 'centrado')
    await q.keyboard.press('Escape'); await q.wait_for_timeout(200); ver(not await q.locator('#card').is_visible(), 'Escape cierra la ficha'); await q.click('#zoom button:last-child')
    p1 = await lleno(q); ver(p1 is not None, 'el cursor sobre un arco dice qué remolino es')
    if p1: nom = (await q.inner_text('#tip')).split()[0]; await foto(q, 'arco'); await q.mouse.click(*p1); await q.wait_for_timeout(300); ver(await q.locator('#card').is_visible() and nom in await q.inner_text('#card h2'), 'tocar un arco abre ese remolino', nom); await foto(q, 'arco-elegido'); m = await desborde(q); ver(not m, 'ficha sin desbordes', m); await q.keyboard.press('Escape'); await q.wait_for_timeout(200)
    R = q.locator('#range button')
    async def per(): await q.wait_for_timeout(200); return (await q.inner_text('#reads small >> nth=0'))[-9:]
    v0 = await per(); await R.nth(0).click(); v1 = await per(); await R.nth(2).click(); v2 = await per(); ver(v0 == v2 != v1, 'un año antes y uno después', (v0, v1, v2)); largo = set()
    for _ in range(5): await R.nth(1).click(); await per(); largo.add(await R.nth(1).inner_text())
    ver(len(largo) == 5 and await per() == v0, 'de uno a cinco años', largo)
    y0 = await q.inner_text('#reads small >> nth=0'); bx = await q.locator('#years canvas').bounding_box(); await q.mouse.click(bx['x']+bx['width']*.6, bx['y']+bx['height']*.3); await q.wait_for_timeout(300); y1 = await q.inner_text('#reads small >> nth=0'); ver(y0 != y1, 'tocar los años cambia el período', (y0, y1))
    await q.click('#tools button:nth-child(2)'); await q.wait_for_timeout(400); ver(await q.locator('#sheet .chart').count() >= 5, 'historia con sus gráficos', await q.locator('#sheet .chart').count()); ver(await q.locator('#sheet tbody tr').count() >= 2, 'tabla por década'); await foto(q, 'historia'); m = await desborde(q); ver(not m, 'historia sin desbordes', m)
    c0 = await q.locator('#sheet .chart svg').first.bounding_box(); await q.mouse.click(c0['x']+c0['width']*.7, c0['y']+60); await q.wait_for_timeout(300); ver(not await q.locator('#sheet').is_visible(), 'tocar un año del gráfico lleva a los anillos')
    await q.click('#tools button:last-child'); await q.wait_for_timeout(300); ver('COSIMA' in await q.inner_text('#sheet'), 'créditos'); await foto(q, 'acerca'); await q.keyboard.press('Escape')
    tx = await q.evaluate('document.body.innerText'); ver(not re.search(r'\bnac(e|en|ió|idos?|imientos?)\b|fuera de lo elegido', tx, re.I), 'no quedan «nacimientos»'); await q.click('#tools button:nth-child(3)'); await q.wait_for_timeout(300); ver('Formed in the Confluence' in await q.inner_text('#reads') and await q.evaluate('document.documentElement.lang') == 'en', 'inglés'); await foto(q, 'ingles')
    ver(not q.err, 'sin errores ni pedidos a terceros', q.err[:3]); await b.close()
    if h: b, q = await abrir(p, 1440, 900, hash_='#'+u.split('#')[1]); ver(await q.inner_text('#card h2') == n, 'el enlace compartido abre lo mismo'); await b.close()

async def navegacion(p):
    """Lo que hace una persona apurada: arrastrar bordes, cambiar de período con una ficha abierta, compartir a mitad de camino."""
    b, q = await abrir(p, 1440, 900); R = q.locator('#range button'); N = q.locator('#reads small >> nth=0')
    async def per(): await q.wait_for_timeout(200); return [int(x) for x in re.findall(r'(?:19|20)\d\d', await N.inner_text())]
    for _ in range(2): await R.nth(1).click(); await q.wait_for_timeout(100)
    bx = await q.locator('#years canvas').bounding_box(); paso = (bx['height']-20)/66; mid = bx['x']+(38+bx['width'])/2; lado = bx['x']+bx['width']*.4; fila = lambda y: bx['y']+10+paso*(y-1958)
    async def tira(x, a, z): await q.mouse.move(x, a); await q.mouse.down(); [await q.mouse.move(x, a+(z-a)*k/6) for k in range(1, 7)]; await q.mouse.up()
    a = await per(); await tira(mid, fila(a[1]+1), fila(a[1]-1)); z = await per(); ver(a[1]-a[0] == 4 and z == [a[0], a[1]-2], 'arrastrar un borde cambia el largo y no rebota', (a, z))
    await q.mouse.click(lado, fila(a[0]-1)+paso/2); z2 = await per(); ver(z2 != z and z2[1]-z2[0] == 2 and z2[0] <= a[0]-1 <= z2[1], 'tocar el año pegado al marco lo mueve', (z, z2))
    await tira(lado, fila(z2[0]+1)+paso/2, fila(z2[0]-9)+paso/2); z3 = await per(); ver(z3 == [z2[0]-10, z2[1]-10], 'arrastrar el marco lo corre entero', (z2, z3))
    await b.close(); b, q = await abrir(p, 1440, 900); N = q.locator('#reads small >> nth=0'); R = q.locator('#range button')
    e = await lleno(q); await q.mouse.click(*e); await q.wait_for_timeout(300); n = (await q.inner_text('#card h2')).strip(); ver(await q.locator('#card .act.solid').is_visible() and (await q.locator('#card .act >> nth=2').bounding_box())['y'] < 800, 'los botones de la ficha están a la vista')
    await q.evaluate("() => { navigator.clipboard.writeText = async (t) => { window.copiado = t } }"); await q.click('#card .act.solid'); await q.wait_for_timeout(300); await q.click('#card .act >> nth=2'); c = await q.evaluate('window.copiado'); ver('e='+n in c, 'copiar el enlace mientras corre lleva el remolino', c); await q.click('#player button.go')
    for _ in range(80): await q.keyboard.press('Shift+ArrowRight')
    f = await q.inner_text('#player .date'); await q.keyboard.press('ArrowRight'); ver(f == await q.inner_text('#player .date'), 'las flechas se quedan en la vida del elegido', f)
    g = await geo(q); await q.mouse.click(g['x']+g['o']+40, 860); await q.wait_for_timeout(250); ver(not await q.locator('#card').is_visible(), 'tocar el fondo suelta el elegido')
    e = await lleno(q); await q.mouse.click(*e); await q.wait_for_timeout(300); await q.mouse.click(lado, fila(1981)); await q.wait_for_timeout(700); x = (await q.locator('#card').is_visible(), await limite(q), q.url, await q.inner_text('#reads small >> nth=0')); ver(not x[0] and x[1] < 20 and 'e=' not in x[2] and '1980' in x[3], 'cambiar de período cierra la ficha', x)
    await q.click('#zoom button:first-child'); await q.keyboard.press(' '); await q.wait_for_timeout(300); ver('❚❚' in await q.inner_text('#player button.go'), 'la barra espaciadora reproduce después de tocar otro botón'); await q.keyboard.press(' ')
    await q.click('#tools button:nth-child(2)'); await q.wait_for_timeout(300); await q.keyboard.press(' '); await q.wait_for_timeout(200); ver('❚❚' not in await q.inner_text('#player button.go'), 'con Historia abierta no corre nada por detrás'); await q.keyboard.press('Escape')
    # la fecha cruza de un año al otro por el corte
    g = await geo(q); y0 = [int(x) for x in re.findall(r'(?:19|20)\d\d', await N.inner_text())][0]; paso2 = (g['o']-g['i'])/3; await q.mouse.click(*en_anillo(g, .97, g['i']+paso2*.5)); await q.keyboard.press('Escape'); await q.wait_for_timeout(200)
    d0 = await q.inner_text('#player .date'); await q.mouse.move(*en_anillo(g, .97, g['o']+5)); await q.mouse.down()
    for k in (.98, .99, .999, .01, .03, .05): await q.mouse.move(*en_anillo(g, k, g['o']+5))
    await q.mouse.up(); await q.wait_for_timeout(200); d1 = await q.inner_text('#player .date'); ver(d0.endswith(str(y0)) and d1.endswith(str(y0+1)), 'la fecha pasa de un año al siguiente', (d0, d1))
    ini = await nacidos(q)
    for a, z in ((.0, .3), (.3, .0)):
        await q.mouse.move(*en_anillo(g, a, g['o']+3)); await q.mouse.down(); [await q.mouse.move(*en_anillo(g, a+(z-a)*k/8, g['o']+3)) for k in range(1, 9)]
        if z == 0: await q.mouse.move(*en_anillo(g, .97, g['o']+3))
        await q.mouse.up(); await q.wait_for_timeout(500)
        if z: m = await nacidos(q); u = q.url; ver(m < ini and 'w=' in u, 'la época del año va en el enlace', (m, ini, u))
    ver(await nacidos(q) == ini, 'pasarse del borde vuelve al año entero', (await nacidos(q), ini)); await b.close()
    b, q = await abrir(p, 1440, 900, hash_='#'+u.split('#')[1]); ver(await nacidos(q) == m, 'y al abrirlo se ve lo mismo', (await nacidos(q), m))
    await q.evaluate("location.hash = '#y=2005-2007&s=satelite'"); await q.wait_for_timeout(1500); t1 = await q.inner_text('#credit'); await q.evaluate("location.hash = '#y=1970-1972'"); await q.wait_for_timeout(1500); ver('DUACS' in t1 and 'ACCESS' in await q.inner_text('#credit') and '1970–1972' in await q.inner_text('#reads small >> nth=0'), 'un enlace del modelo vuelve al modelo'); ver(not q.err, 'navegación sin errores', q.err[:3]); await b.close()

async def circulo(p):
    """Quieto, el mapa no lleva círculos. Al señalar o elegir un remolino aparece el suyo, donde estaba y del tamaño que tenía ese día."""
    b, q = await abrir(p, 1440, 900, hash_='#y=2021-2025&s=satelite&d=2025-05-20'); g = await geo(q); await q.mouse.move(30, 450); await q.wait_for_timeout(200); rad = math.radians
    async def color():  # píxeles de color en el lienzo de lo que se mueve, dentro del mapa
        return await q.evaluate("""([cx, cy, r]) => { const c = document.querySelector('#stage canvas:last-child'), e = c.getBoundingClientRect(), d = c.getContext('2d').getImageData(cx-e.left-r, cy-e.top-r, 2*r, 2*r).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i+3] > 30 && Math.abs(d[i]-d[i+2]) > 60) n++; return n }""", [g['x'], g['y'], g['l']*.98])
    async def donde():  # lo que dice la etiqueta, llevado a la pantalla
        n, _, m, s = [r.strip() for r in (await q.inner_text('#tip')).split('\n') if r.strip()]; la, lo = [-rad(float(v.replace(',', '.'))) for v in re.findall(r'[\d,]+', s)]; a0, o0 = rad(-42), rad(-50); k = 6371*g['l']/860*math.sqrt(2/(1+math.sin(a0)*math.sin(la)+math.cos(a0)*math.cos(la)*math.cos(lo-o0)))
        return n, g['x']+k*math.cos(la)*math.sin(lo-o0), g['y']-k*(math.cos(a0)*math.sin(la)-math.sin(a0)*math.cos(la)*math.cos(lo-o0)), num(m.split('·')[1])*g['l']/860
    async def borde(cx, cy, r, blanco):  # parte del contorno esperado que está dibujada
        return await q.evaluate("""([cx, cy, r, w]) => { const c = document.querySelector('#stage canvas:last-child'), e = c.getBoundingClientRect(), x = c.getContext('2d'); let n = 0; for (let i = 0; i < 72; i++) { const a = i*Math.PI/36; for (let d = r-6; d <= r+6; d++) { const p = x.getImageData(cx-e.left+Math.cos(a)*d, cy-e.top+Math.sin(a)*d, 1, 1).data; if (p[3] > 200 && (w ? Math.min(p[0], p[1], p[2]) > 225 : Math.abs(p[0]-p[2]) > 100)) { n++; break } } } return n/72 }""", [cx, cy, r, blanco])
    n0 = await color(); ver(n0 == 0, 'quieto, el mapa no lleva círculos', n0); x, y = await lleno(q); await q.wait_for_timeout(200); n, *c = await donde(); v = await borde(*c, True); ver(v > .85, f'pasar por el aro muestra el círculo de ese día ({n})', v); await foto(q, 'circulo-desde-el-aro')
    vistos = set()
    for k in range(400):  # y sobre las trayectorias, en dos lugares de la misma: el círculo acompaña al cursor
        an, rr = k*2.4, 10+k*g['l']*.8/400; await q.mouse.move(g['x']+math.cos(an)*rr, g['y']+math.sin(an)*rr)
        if not await q.locator('#tip').is_hidden():
            await q.wait_for_timeout(40); m, *c = await donde()
            if math.hypot(c[0]-g['x'], c[1]-g['y'])+c[2] < g['l']-8: w = await borde(*c, True); vistos.add((m, round(c[0]), w > .85))
        if len(vistos) > 5: break
    ver(len(vistos) > 3 and all(o[2] for o in vistos), 'pasar por una trayectoria muestra su círculo en ese punto', vistos); await foto(q, 'circulo'); await q.mouse.move(30, 450); await q.wait_for_timeout(200); ver(await color() == 0, 'y al irse desaparece', await color())
    await q.mouse.move(x, y); await q.wait_for_timeout(200); n, *c = await donde(); await q.mouse.click(x, y); await q.wait_for_timeout(300); g2 = await geo(q); g.update(g2); await q.mouse.move(30, 450); await q.wait_for_timeout(200); ver((await q.inner_text('#card h2')).strip().startswith(n) and await color() > 100, 'elegirlo en el aro deja su círculo', await color()); await foto(q, 'circulo-elegido')
    await q.keyboard.press('Escape'); await q.wait_for_timeout(250); ver(await color() == 0, 'soltarlo lo quita', await color()); await q.click('#player button.go'); m = 0
    for _ in range(12): await q.wait_for_timeout(250); m = max(m, await color())
    ver(m > 200, 'mientras corre la fecha sí se mueven todos', m); await q.click('#player button.go'); await q.wait_for_timeout(200); ver(await color() == 0, 'y en pausa vuelve a quedar limpio', await color()); ver(not q.err, 'círculos sin errores', q.err[:3]); await b.close()

async def dedo(p):
    b, q = await abrir(p, 390, 844, True); k = await q.inner_text('#short'); ver(all(s in k for s in ('CBM', 'FSA', 'FST', 'Subantártico')) and await q.locator('#short').is_visible(), 'teléfono: siglas aclaradas a la vista', k); s = await q.context.new_cdp_session(q); N = q.locator('#reads small >> nth=0'); bx = await q.locator('#years canvas').bounding_box(); a = await N.inner_text(); x, y = bx['x']+bx['width']-26, bx['y']+40
    async def toca(t, x, y): await s.send('Input.dispatchTouchEvent', dict(type=t, touchPoints=[dict(x=x, y=y)] if t != 'touchEnd' else []))
    await toca('touchStart', x, y); [await toca('touchMove', x-100*i/8, y) for i in range(1, 9)]; await toca('touchEnd', 0, 0); await q.wait_for_timeout(300); z = await N.inner_text(); A, Z = [[int(v) for v in r.split('–')] for r in (a, z)]; ver(Z[1]-Z[0] == 2 and Z[0] < A[0]-10, 'teléfono: el dedo corre el marco sin cambiar el largo', (a, z))
    await b.close(); b, q = await abrir(p, 390, 844, True, hash_='#y=2020-2022&e=A2020-04'); g = await geo(q); c = await q.locator('#card').bounding_box(); ver(g['y']+g['o'] < c['y'] and '3 años' in await q.inner_text('#range'), 'teléfono: la ficha no tapa el mapa', (g, c)); await foto(q, 'telefono-ficha'); await b.close()
    b, q = await abrir(p, 360, 640, True, hash_='#y=2020-2022&e=A2020-04'); ver('2020–2022' in await q.inner_text('#reads small >> nth=0'), '360x640: abrir la ficha no cambia los años', await q.inner_text('#reads small >> nth=0')); await foto(q, 'telefono-chico-ficha'); await b.close()

async def fuentes(p):
    b, q = await abrir(p, 1440, 900); await menu(q); s = q.locator('#dock .group').nth(2).locator('button'); await s.nth(1).click(); await q.wait_for_timeout(1500); ver('19' in await q.inner_text('#reads small >> nth=0') or '20' in await q.inner_text('#reads small >> nth=0'), 'cambia a satélite'); ver(await nacidos(q) > 0, 'satélite con remolinos'); await foto(q, 'satelite'); ver(not q.err, 'satélite sin errores', q.err[:3])
    await q.context.route('**/data/*.bin', lambda r: r.abort()); await q.goto('about:blank'); await q.goto(URL); await q.wait_for_timeout(800); ver(await q.locator('#wait button').is_visible(), 'sin conexión, avisa y ofrece reintentar'); await q.context.unroute('**/data/*.bin'); await q.click('#wait button'); await q.wait_for_selector('#player button'); ver(await nacidos(q) > 0, 'reintentar funciona'); await b.close()

async def tamano(p, w, h, movil):
    b, q = await abrir(p, w, h, movil); m = await desborde(q); ver(not m, f'{w}x{h}: nada se sale', m); g = await geo(q); ver(g['o'] > 110, f'{w}x{h}: los anillos entran', g)
    await foto(q, f't{w}')
    if movil:
        await q.tap('#tools button:nth-child(1)'); await q.wait_for_timeout(300); ver(await q.locator('#dock').is_visible(), f'{w}x{h}: filtros'); m = await desborde(q); ver(not m, f'{w}x{h}: filtros sin desbordes', m); await foto(q, f't{w}-filtros'); await q.tap('#dock .phead button'); await q.wait_for_timeout(200)
        t = await q.evaluate("() => [...document.querySelectorAll('button')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.height < 38 || r.width < 40) }).map(e => e.textContent)"); ver(not t, f'{w}x{h}: botones al alcance del dedo', t)
        f0 = await q.inner_text('#player .date'); await q.touchscreen.tap(*en_anillo(g, .3, (g['i']+g['o'])/2)); await q.wait_for_timeout(250); ver(f0 != await q.inner_text('#player .date'), f'{w}x{h}: tocar un anillo'); await q.tap('#tools button:nth-child(2)'); await q.wait_for_timeout(300); m = await desborde(q); ver(not m, f'{w}x{h}: historia sin desbordes', m); await foto(q, f't{w}-historia')
    ver(not q.err, f'{w}x{h}: sin errores', q.err[:3]); await b.close()

async def main():
    async with async_playwright() as p:
        r = await asyncio.gather(computadora(p), navegacion(p), circulo(p), dedo(p), fuentes(p), tamano(p, 1366, 768, False), tamano(p, 1024, 600, False), tamano(p, 390, 844, True), tamano(p, 360, 640, True), return_exceptions=True)
        for x in r:
            if isinstance(x, Exception): print('  MAL   se cortó:', repr(x)[:400]); fallas.append('cortado')
    print('\nTODO BIEN' if not fallas else f'\n{len(fallas)} FALLAS: {fallas}'); sys.exit(bool(fallas))
asyncio.run(main())
