// R7 · verificación visual y de comportamiento. Playwright + servidor local + API falsa explícita.
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

let chromium;
try { ({ chromium } = await import('playwright')); } catch { try { ({ chromium } = createRequire(execSync('npm root -g').toString().trim() + '/')('playwright')); } catch { /* abajo se informa */ } }
if (!chromium) { console.log('R7: Playwright no está instalado; prueba escrita, no ejecutada.'); process.exit(0); }

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const fake = {
  '/api/pulso/lunes': { periodo: { etiqueta: '1 dic – 7 dic 2026' }, nombre: 'Lunes', objetivo: 'Ordena la semana', duracion: '30 min', secciones: [{ titulo: 'Objetivos', puntos: [{ titulo: 'Tareas', valor: 3, fuente: 'Tareas', enlace: '#/org/work' }, { titulo: 'Capacidad', valor: null, fuente: 'Capacidad' }] }] },
  '/api/revenue/atribucion': { atribuciones: [{ modalidad: 'Sourced', cliente_slug: 'alpha', venta_id: 'v1', fecha_venta: '2026-11-29', version: 1, importe: { minor: '10000', currency: 'GTQ' }, fee: null }] },
  '/api/revenue/atribucion/fee-reglas': { reglas: [] },
  '/api/propuesta/alpha': { slug: 'alpha', v: 1, alcance: [{ texto: 'Una estrategia', fuente: { titulo: 'Ficha de oferta', id: 'ficha.md' } }], precio: null, sinDatos: { precio: '⚠️ SIN DATOS' } },
  '/api/contexto/pendientes': { items: [{ id: 'p1', v: 1, proveedor: 'granola', titulo: 'Kickoff', fecha: '2026-11-29', cliente: null, participantes: [{ nombre: 'Ana' }] }] },
  '/api/repo/clients': { clients: [{ slug: 'alpha', name: 'Alpha' }] },
  '/api/sistemas/costo': { mes: '2026-11', topes_aprobados: true, por_persona: [{ clave: 'ceo@inherentglobal.com', gastado: 2, tope: 10 }], por_cliente: [], por_agente: [] },
  '/api/workflows': { definiciones: [{ def_id: 'demo', nombre: 'Demo', version: 1, aqui: true, pasos: [{ id: 'ok', tipo: 'aprobacion', aprueba: 'coo', depende: [] }] }], adaptadores: [{ id: 'nota', externo: false, seguro: true, descripcion: 'Deja una nota', estado: 'ready' }, { id: 'crear-tarea', externo: false, seguro: true, descripcion: 'Crea una tarea', estado: 'ready' }] },
  '/api/workflows/demo/run': { id: 'r1', estado: 'esperando_aprobacion' },
  '/api/workflow-runs': { corridas: [{ id: 'r1', def_id: 'demo', def_version: 1, estado: 'esperando_aprobacion', v: 3, aqui: true, pasos: { ok: { estado: 'esperando' } } }] },
  '/api/workflow-runs/r1': { id: 'r1', def_id: 'demo', def_version: 1, estado: 'esperando_aprobacion', v: 3, aqui: true, owner: 'x@y.co', pasos: { ok: { estado: 'esperando', hash: 'abc' } }, plan: [{ id: 'ok', tipo: 'aprobacion', aprueba: 'coo' }], por_aprobar: [{ id: 'ok', aprueba: 'coo', input: { nota: 'revisar esto' }, antes: {}, despues: [] }], eventos: [] },
  '/api/workflow-runs/r1/pasos/ok/aprobar': { id: 'r1', estado: 'completado' },
  '/api/canales': { canales: [{ id: 'telegram', estado: 'ready', vinculado: false }, { id: 'whatsapp', estado: 'disconnected', vinculado: false }, { id: 'imessage', estado: 'disconnected', vinculado: false }] },
};
const fixture = '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/app.css"></head><body><main id="root"><div id="ritmos"></div><div id="atribucion"></div><div id="atribucion-team"></div><div id="propuesta"></div><div id="pendientes"></div><div id="costo"></div><div id="canales"></div><div id="workflows"></div></main><script type="module" src="/fixture.js"></script></body></html>';
const script = "import { pintarRitmos } from '/js/pulso/ritmos-ui.js'; import { pintarAtribucion } from '/js/revenue/atribucion-ui.js'; import { pintarPropuesta } from '/js/propuesta-ui.js'; import { pintarPendientes } from '/js/contexto/pendientes-ui.js'; import { pintarCosto } from '/js/sistemas/costo-ui.js'; import { pintarCanales } from '/js/canales-ui.js'; import { pintarWorkflows } from '/js/workflows-ui.js'; const me={role:'ceo'}; pintarRitmos(document.querySelector('#ritmos'),{ritmo:'lunes'}); pintarAtribucion(document.querySelector('#atribucion'),{me}); pintarAtribucion(document.querySelector('#atribucion-team'),{me:{role:'team'}}); pintarPropuesta(document.querySelector('#propuesta'),{slug:'alpha'}); pintarPendientes(document.querySelector('#pendientes')); pintarCosto(document.querySelector('#costo'),{me}); pintarCanales(document.querySelector('#canales')); pintarWorkflows(document.querySelector('#workflows'),{me});";
const server = http.createServer((req, res) => {
  if (req.url === '/') { res.setHeader('content-type', 'text/html'); return res.end(fixture); }
  if (req.url === '/fixture.js') { res.setHeader('content-type', 'text/javascript'); return res.end(script); }
  if (req.url.startsWith('/api/')) { res.setHeader('content-type', 'application/json'); return res.end(JSON.stringify(fake[req.url] || { ok: true })); }
  const file = path.join(root, req.url.replace(/^\//, '')); if (!file.startsWith(root)) { res.statusCode = 403; return res.end(); }
  const tipo = { '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' }[path.extname(file)]; if (tipo) res.setHeader('content-type', tipo);
  try { res.end(fs.readFileSync(file)); } catch { res.statusCode = 404; res.end(); }
});
try { await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); }); } catch (e) { console.log(`R7: el sandbox no dejó abrir puerto (${e.message}); prueba escrita, no ejecutada.`); process.exit(0); }
const port = server.address().port, browser = await chromium.launch({ headless: true }).catch(() => chromium.launch({ headless: true, channel: 'chrome' }));
try {
  for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    const page = await browser.newPage({ viewport }); page.on('pageerror', (e) => console.log('error de página:', e.message)); page.on('console', (m) => { if (m.type() === 'error') console.log('consola:', m.text()); }); await page.goto(`http://127.0.0.1:${port}/`); await page.waitForSelector('.pulso-body');
    assert.equal(await page.locator('.pulso-tabs button').count(), 4); await page.locator('.pulso-tabs button').nth(1).click(); assert.equal(await page.locator('.pulso-tabs button').nth(1).getAttribute('aria-selected'), 'true');
    await page.waitForSelector('.atr-reg'); await page.waitForSelector('.prop-punto'); await page.waitForSelector('.ctx-pend-box'); await page.waitForSelector('.costo-ui'); await page.getByText('Telegram · conectar un grupo a una marca').waitFor();
    assert.equal(await page.locator('#atribucion-team input[name="minor"]').count(), 0);
    // Workflows: iniciar lo guardado, ver lo exacto que se aprueba y mandar el OK con su hash y versión.
    const enviados = []; page.on('request', (r) => { if (r.method() === 'POST' && r.url().includes('workflow')) enviados.push([new URL(r.url()).pathname, r.postDataJSON()]); });
    await page.locator('#workflows .wf-it').first().click(); await page.getByRole('button', { name: '▶ Iniciar corrida' }).click(); await page.waitForSelector('.wf-apr');
    assert.match(await page.locator('.wf-apr').innerText(), /revisar esto/); await page.getByRole('button', { name: 'Aprobar este paso' }).click(); await page.waitForTimeout(300);
    assert.deepEqual(enviados.map((x) => x[0]), ['/api/workflows/demo/run', '/api/workflow-runs/r1/pasos/ok/aprobar']); assert.ok(enviados[0][1].key); assert.deepEqual(enviados[1][1], { hash: 'abc', v: 3 });
    // El editor: elegir otra acción renombra el paso y su título viaja en la definición guardada.
    await page.getByRole('button', { name: '＋ Nuevo' }).click(); await page.getByRole('button', { name: '＋ Acción' }).click(); await page.getByLabel('Adaptador').selectOption('crear-tarea');
    await page.getByLabel('Título de la tarea').fill('Revisar demo'); await page.getByLabel('Título de la tarea').blur(); await page.locator('#workflows').getByRole('button', { name: 'Guardar borrador' }).click(); await page.waitForTimeout(300);
    const [paso] = enviados[2][1].definicion.pasos; assert.deepEqual([paso.id, paso.adaptador, paso.params, paso.depende], ['crea-una-tarea', 'crear-tarea', { titulo: 'Revisar demo' }, []]);
    assert.equal(await page.locator('body').evaluate((x) => x.scrollWidth <= document.documentElement.clientWidth + 1), true, `sin desborde en ${viewport.width}`);
    assert.equal(await page.locator('.pulso-tabs button,.atr-ui .btn,.prop-ui .btn,.ctx-pend-ui .btn,.costo-ui .btn,.wf-c .btn').evaluateAll((xs) => xs.every((x) => x.getBoundingClientRect().height >= 44)), true);
    await page.evaluate(() => { document.documentElement.dataset.theme = 'dark'; }); await page.waitForTimeout(50); assert.equal(await page.locator('.pulso-ui').count(), 1); await page.close();
  }
  console.log('R7: pantallas browser OK · 1440×900 y 390×844 · claro/oscuro');
} finally { await browser.close(); server.close(); }
