// Sistemas › Workflows (#/sistemas/workflows): las corridas con su estado y un lienzo simple para armar un BORRADOR de definición.
// Un paso es una aprobación (espera a una persona, sobre el contenido exacto) o una acción con su adaptador; lo que envía, publica o
// gasta (adaptador «externo») no se guarda sin una aprobación antes. Guardar crea una versión nueva de la definición (POST /api/workflows,
// solo CEO/COO) y no ejecuta nada; «Iniciar corrida» la pone a andar hasta la primera aprobación. Desde la corrida se aprueba (viendo el
// contenido exacto), se avanza o se cancela. Las corridas de otra pantalla (lotes de Revenue) solo se miran y se abren allá.
import { api, toast } from './core.js';
import { h } from './kit/dom.js';

const EST_RUN = { en_cola: ['En cola', 'off'], corriendo: ['Corriendo', 'info'], esperando_aprobacion: ['Espera aprobación', 'amb'], completado: ['Completado', 'ok'], fallido: ['Falló', 'bad'], cancelado: ['Cancelado', 'off'] };
const EST_PASO = { pendiente: 'off', corriendo: 'info', esperando: 'amb', hecho: 'ok', fallido: 'bad', omitido: 'off' };
const MAX_PASOS = 40;
const slug = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 50);
const LIMITES = [['◌', 'Guardar no ejecuta', 'Solo corre lo que tú inicias'], ['🔒', 'Lo de afuera pide OK antes', 'Enviar, publicar o gastar: aprobación primero, ni el CEO se la salta'],
  ['↻', 'Reintentos solo en pasos seguros', 'Máximo 5, con espera creciente'], ['#', 'Aprueba el contenido exacto', 'Si algo cambia, la aprobación ya no vale'], ['≤', `Hasta ${MAX_PASOS} pasos`, 'Sin ciclos: cada paso depende del anterior']];

// La misma regla del servidor (api/_lib/workflow.js · validarDefinicion), para avisar antes de guardar.
export function revisar(pasos, ads) {
  const errs = [], ext = (p) => p.tipo === 'accion' && ads[p.adaptador]?.externo;
  if (!pasos.length) errs.push('Agrega al menos un paso');
  if (pasos.length > MAX_PASOS) errs.push(`Máximo ${MAX_PASOS} pasos`);
  pasos.forEach((p, i) => { if (ext(p) && !pasos.slice(0, i).some((x) => x.tipo === 'aprobacion')) errs.push(`«${p.nombre}» envía, publica o gasta y no tiene una aprobación antes`); if (p.tipo === 'accion' && !ads[p.adaptador]) errs.push(`«${p.nombre}» no tiene adaptador`); });
  return errs;
}

export async function pintarWorkflows(box, { me }) {
  const puede = ['ceo', 'coo'].includes(me.role);
  let cat = null, runs = null, errorCat = null, errorRuns = null, sel = null, pasos = [], nombre = 'Nuevo workflow', idDef = '', elegido = -1, modo = 'nuevo', sucio = false, detalle = null;
  const zona = h('div', { class: 'wf' }); box.replaceChildren(zona);
  const ads = () => Object.fromEntries((cat?.adaptadores || []).map((a) => [a.id, a]));
  const nodoTipo = (p) => (p.tipo === 'aprobacion' ? 'apr' : ads()[p.adaptador]?.externo ? 'ext' : 'int');

  async function cargar() {
    try { cat = await api('workflows'); errorCat = null; } catch (e) { errorCat = e; }
    try { runs = (await api('workflow-runs')).corridas || []; errorRuns = null; } catch (e) { runs = []; errorRuns = e; }
    pintar();
  }
  async function leerRun(id) {
    try { const d = await api(`workflow-runs/${id}`); if (sel?.id === id) detalle = d; } catch (e) { toast(e.message || 'No pude abrir la corrida', true); }
    pintar();
  }
  // Toda acción sobre una corrida: la hace el servidor (que vuelve a revisar rol, versión y contenido) y se relee lo que quedó.
  async function accion(boton, fn, hecho) {
    boton.disabled = true;
    try { const r = await fn(); toast(hecho(r)); if (r?.id) { sel = { tipo: 'run', id: r.id }; modo = 'run'; detalle = null; } }
    catch (e) { toast(e.message || 'No se pudo completar', true); }
    await cargar(); if (modo === 'run') await leerRun(sel.id);
  }

  // ---- El lienzo: los pasos en fila, unidos por flechas; el elegido se edita en el inspector ----
  function lienzo(lista, { estados = null } = {}) {
    if (!lista.length) return h('div', { class: 'wf-vacio' }, h('b', {}, 'El lienzo está vacío'), h('p', {}, 'Empieza con una aprobación o una acción.'));
    return h('ol', { class: 'wf-lienzo', 'aria-label': 'Pasos' }, lista.map((p, i) => {
      const t = nodoTipo(p), est = estados?.[p.id]?.estado, a = ads()[p.adaptador];
      const nodo = h('button', { type: 'button', class: `wf-n wf-n-${t}${i === elegido && !estados ? ' on' : ''}${est ? ` wf-e-${EST_PASO[est] || 'off'}` : ''}`, 'aria-label': `Paso ${i + 1}: ${p.nombre || p.id}` },
        h('span', { class: 'wf-n-ic', 'aria-hidden': 'true' }, t === 'apr' ? '✋' : t === 'ext' ? '↗' : '⚙'),
        h('b', {}, p.nombre || p.id), h('small', {}, t === 'apr' ? `Aprueba ${(p.aprueba || 'coo').toUpperCase()}` : a?.descripcion || p.adaptador),
        h('span', { class: 'wf-n-tags' }, t === 'ext' ? h('i', { class: 'wf-tag wf-tag-ext' }, a?.estado === 'disconnected' ? 'Sin conectar' : 'Externo') : '', p.reintentos?.max ? h('i', { class: 'wf-tag' }, `↻ ${p.reintentos.max}`) : '', est ? h('i', { class: `wf-tag wf-tag-${EST_PASO[est]}` }, est) : ''));
      if (!estados) nodo.addEventListener('click', () => { elegido = i; pintar(); });
      return h('li', {}, i ? h('i', { class: 'wf-fl', 'aria-hidden': 'true' }) : '', nodo);
    }));
  }

  // Al renombrar, mover o quitar pasos, las dependencias guardadas dejan de valer: vuelve a ser una fila en el orden que se ve.
  const libre = (base, propio) => { let id = base, k = 2; while (pasos.some((x) => x !== propio && x.id === id)) id = `${base}-${k++}`; return id; };
  const enFila = () => { sucio = true; for (const p of pasos) delete p.depende; };
  const depende = (p, i) => (p.depende?.every((d) => pasos.slice(0, i).some((x) => x.id === d)) ? p.depende : i ? [pasos[i - 1].id] : []);

  // ---- La corrida: qué se aprueba, qué falló y qué se puede hacer ahora ----
  const legible = (x) => (x == null || (typeof x === 'object' && !Object.keys(x).length) ? '' : JSON.stringify(x, null, 2));
  const dato = (titulo, x) => (legible(x) ? h('div', { class: 'wf-dato' }, h('small', {}, titulo), h('pre', {}, legible(x))) : '');
  const nombreDef = (id) => cat?.definiciones?.find((x) => x.def_id === id)?.nombre || id;
  function corrida(r) {
    const d = detalle?.id === r.id ? detalle : null, estado = (d || r).estado, [et, tono] = EST_RUN[estado] || [estado, 'off'], estados = (d || r).pasos || {};
    const plan = d?.plan?.length ? d.plan : Object.keys(estados).map((id) => ({ id, tipo: 'accion', adaptador: '' }));
    const abierta = d && !['completado', 'fallido', 'cancelado'].includes(d.estado);
    const boton = (txt, cls, fn) => { const x = h('button', { type: 'button', class: cls }, txt); x.addEventListener('click', () => fn(x)); return x; };
    const aprobaciones = (d?.por_aprobar || []).map((x) => {
      const quien = x.aprueba === 'ceo' ? ['ceo'] : ['ceo', 'coo'];
      return h('div', { class: 'wf-apr' }, h('b', {}, `Espera aprobación del ${x.aprueba.toUpperCase()}: ${x.id.replace(/-/g, ' ')}`),
        dato('Entrada', x.input), dato('Lo que dieron los pasos anteriores', x.antes),
        x.despues.map((s) => dato(`Después se ejecuta: ${ads()[s.adaptador]?.descripcion || s.adaptador || s.id}`, s.params)),
        quien.includes(me.role) ? boton('Aprobar este paso', 'btn', (b) => accion(b, () => api(`workflow-runs/${d.id}/pasos/${x.id}/aprobar`, { method: 'POST', body: { hash: d.pasos[x.id].hash, v: d.v } }), () => 'Aprobado'))
          : h('p', { class: 'wf-mut' }, x.aprueba === 'ceo' ? 'Solo el CEO aprueba esto.' : 'Solo el CEO o el COO aprueban esto.'));
    });
    const errores = Object.entries(estados).filter(([, p]) => p.error).map(([id, p]) => h('li', {}, `${id.replace(/-/g, ' ')}: ${p.error}`));
    const botones = [];
    if (abierta && d.aqui) {
      if (d.estado !== 'esperando_aprobacion') botones.push(boton('Avanzar', 'btn', (b) => accion(b, () => api(`workflow-runs/${d.id}/avanzar`, { method: 'POST', body: {} }), (x) => (EST_RUN[x.estado] || [x.estado])[0])));
      if (['ceo', 'coo'].includes(me.role) || d.owner === me.email) botones.push(boton('Cancelar corrida', 'btn ghost', (b) => { if (!b.dataset.seguro) { b.dataset.seguro = '1'; b.textContent = 'Toca otra vez para cancelar'; return; } accion(b, () => api(`workflow-runs/${d.id}/cancelar`, { method: 'POST', body: {} }), () => 'Corrida cancelada'); }));
    }
    return h('section', { class: 'wf-c' }, h('header', { class: 'wf-c-h' }, h('div', {}, h('small', {}, `Corrida · versión ${r.def_version}${r.client_slug ? ` · ${r.client_slug}` : ''}`), h('b', { class: 'wf-titulo-ro' }, nombreDef(r.def_id))), h('span', { class: `wf-pill wf-pill-${tono}` }, et)),
      lienzo(plan.map((p) => ({ ...p, nombre: p.id.replace(/-/g, ' ') })), { estados }),
      aprobaciones, errores.length ? h('ul', { class: 'wf-errs' }, errores) : '', botones.length ? h('div', { class: 'wf-c-acc' }, botones) : '',
      d ? h('ol', { class: 'wf-ev', 'aria-label': 'Bitácora' }, (d.eventos || []).slice(-6).reverse().map((e) => h('li', {}, h('small', {}, String(e.en || '').slice(5, 16).replace('T', ' ')), h('span', {}, e.texto)))) : h('div', { class: 'wf-esq' }),
      d && !d.aqui ? h('a', { class: 'btn ghost', href: d.lote_id ? `#/revenue/${d.lote_id}` : '#/revenue' }, 'Se decide en Revenue: abrir') : '');
  }

  function inspector() {
    const p = pasos[elegido]; if (!p) return h('div', { class: 'wf-ins wf-ins-vacio' }, h('p', {}, 'Toca un paso para editarlo.'));
    const a = ads(), t = nodoTipo(p);
    const nom = h('input', { class: 'wf-in', value: p.nombre, 'aria-label': 'Nombre del paso' }); nom.addEventListener('change', () => { p.auto = false; p.nombre = nom.value.trim() || p.nombre; p.id = slug(p.nombre) || p.id; enFila(); pintar(); });
    const filas = [h('label', {}, 'Nombre', nom)];
    if (p.tipo === 'aprobacion') { const s = h('select', { class: 'wf-in', 'aria-label': 'Quién aprueba' }, ['coo', 'ceo'].map((k) => h('option', { value: k, selected: p.aprueba === k }, k.toUpperCase()))); s.addEventListener('change', () => { p.aprueba = s.value; sucio = true; pintar(); }); filas.push(h('label', {}, 'Quién aprueba', s)); }
    else {
      const s = h('select', { class: 'wf-in', 'aria-label': 'Adaptador' }, (cat?.adaptadores || []).map((x) => h('option', { value: x.id, selected: p.adaptador === x.id }, `${x.externo ? '↗ ' : ''}${x.descripcion || x.id}${x.estado === 'disconnected' ? ' · sin conectar' : ''}`)));
      s.addEventListener('change', () => { p.adaptador = s.value; p.params = {}; sucio = true; if (!a[s.value]?.seguro) p.reintentos = { max: 0 }; if (p.auto) { p.nombre = (a[s.value]?.descripcion || s.value).split(' ').slice(0, 3).join(' '); p.id = libre(slug(p.nombre), p); enFila(); } pintar(); }); filas.push(h('label', {}, 'Qué hace', s));
      const campo = { 'crear-tarea': ['titulo', 'Título de la tarea'], nota: ['texto', 'Texto de la nota'] }[p.adaptador];
      if (campo) { const x = h('input', { class: 'wf-in', value: p.params?.[campo[0]] || '', maxLength: 300, 'aria-label': campo[1] }); x.addEventListener('change', () => { p.params = { ...p.params, [campo[0]]: x.value.trim() }; sucio = true; pintar(); }); filas.push(h('label', {}, campo[1], x)); }
      const seguro = a[p.adaptador]?.seguro, r = h('input', { class: 'wf-in', type: 'range', min: '0', max: '5', value: String(p.reintentos?.max || 0), disabled: !seguro, 'aria-label': 'Reintentos' });
      const rv = h('b', {}, String(p.reintentos?.max || 0)); r.addEventListener('input', () => { p.reintentos = { max: Number(r.value) }; rv.textContent = r.value; });
      r.addEventListener('change', () => { sucio = true; pintar(); });
      filas.push(h('label', {}, h('span', {}, 'Reintentos ', rv), r, h('small', {}, seguro ? 'Solo se reintenta lo que es seguro repetir.' : 'Este paso no es seguro de repetir: sin reintentos.')));
      if (a[p.adaptador]?.razon) filas.push(h('p', { class: 'wf-razon' }, a[p.adaptador].razon));
    }
    const mover = (d) => { const j = elegido + d; if (j < 0 || j >= pasos.length) return; [pasos[elegido], pasos[j]] = [pasos[j], pasos[elegido]]; elegido = j; enFila(); pintar(); };
    const b = (txt, fn, cls = 'ghost', dis = false) => { const x = h('button', { type: 'button', class: `btn ${cls}`, disabled: dis }, txt); x.addEventListener('click', fn); return x; };
    return h('div', { class: `wf-ins wf-ins-${t}` }, h('header', {}, h('b', {}, `Paso ${elegido + 1}`), h('small', {}, t === 'apr' ? 'Aprobación' : t === 'ext' ? 'Acción externa' : 'Acción interna')), ...filas,
      h('div', { class: 'wf-ins-acc' }, b('←', () => mover(-1), 'ghost', elegido === 0), b('→', () => mover(1), 'ghost', elegido === pasos.length - 1), b('Quitar', () => { pasos.splice(elegido, 1); elegido = Math.min(elegido, pasos.length - 1); enFila(); pintar(); }, 'ghost')));
  }

  function pintar() {
    const a = ads(), errs = cat ? revisar(pasos, a) : [];
    const nuevoPaso = (tipo) => { if (pasos.length >= MAX_PASOS) return; const ad = (cat?.adaptadores || []).find((x) => !x.externo)?.id || ''; const n = tipo === 'aprobacion' ? 'Aprobación' : a[ad]?.descripcion?.split(' ').slice(0, 3).join(' ') || 'Acción'; let id = slug(n), k = 2; while (pasos.some((x) => x.id === id)) id = `${slug(n)}-${k++}`; sucio = true; pasos.push({ id, nombre: n, auto: true, tipo, adaptador: tipo === 'accion' ? ad : '', aprueba: 'coo', reintentos: { max: 0 } }); elegido = pasos.length - 1; modo = modo === 'run' ? 'nuevo' : modo; pintar(); };
    const bt = (txt, fn, cls = 'btn ghost') => { const x = h('button', { type: 'button', class: cls, disabled: !puede }, txt); x.addEventListener('click', fn); return x; };
    const titulo = h('input', { class: 'wf-titulo', value: nombre, 'aria-label': 'Nombre del workflow', disabled: modo === 'run' }); titulo.addEventListener('change', () => { nombre = titulo.value.trim() || 'Nuevo workflow'; sucio = true; pintar(); });
    const guardar = h('button', { type: 'button', class: 'btn', disabled: !puede || !!errs.length || modo === 'run' }, idDef ? 'Guardar nueva versión' : 'Guardar borrador');
    guardar.addEventListener('click', async () => {
      guardar.disabled = true;
      try { const id = idDef || slug(nombre) || 'workflow'; const r = await api('workflows', { method: 'POST', body: { definicion: { id, nombre, pasos: pasos.map((p, i) => ({ id: p.id, tipo: p.tipo, adaptador: p.adaptador || undefined, aprueba: p.aprueba, reintentos: p.reintentos, params: p.params, proveedor: p.proveedor, depende: depende(p, i) })) } } }); toast(`Guardado · versión ${r.version}`); idDef = r.def_id; sel = { tipo: 'def', id: r.def_id }; modo = 'def'; sucio = false; await cargar(); }
      catch (e) { toast(e.message || 'No se pudo guardar', true); guardar.disabled = false; }
    });
    // ---- Columna: definiciones y corridas ----
    const defs = cat?.definiciones || [];
    const abrirDef = (d) => { sel = { tipo: 'def', id: d.def_id }; modo = 'def'; sucio = false; idDef = d.def_id; nombre = d.nombre; pasos = d.pasos.map((p) => ({ ...p, nombre: p.id.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase()) })); elegido = -1; pintar(); };
    const abrirRun = (r) => { sel = { tipo: 'run', id: r.id }; modo = 'run'; detalle = null; pintar(); leerRun(r.id); };
    // Se inicia lo GUARDADO (sin cambios pendientes). El botón se apaga al tocarlo: un doble toque no crea dos corridas.
    const guardada = defs.find((d) => d.def_id === idDef);
    const iniciar = modo === 'def' && guardada?.aqui && !sucio ? h('button', { type: 'button', class: 'btn ghost' }, '▶ Iniciar corrida') : '';
    if (iniciar) iniciar.addEventListener('click', () => accion(iniciar, () => api(`workflows/${idDef}/run`, { method: 'POST', body: { key: `ui-${crypto.randomUUID()}` } }), (x) => `Corrida iniciada · ${(EST_RUN[x.estado] || [x.estado])[0]}`));
    const run = modo === 'run' ? runs?.find((r) => r.id === sel?.id) : null;
    const col = h('aside', { class: 'wf-col' },
      h('header', {}, h('b', {}, 'Workflows'), bt('＋ Nuevo', () => { sel = null; modo = 'nuevo'; sucio = false; idDef = ''; nombre = 'Nuevo workflow'; pasos = []; elegido = -1; pintar(); }, 'btn sm')),
      h('small', { class: 'wf-k' }, 'Definiciones'),
      ...(errorCat ? [h('p', { class: 'wf-mut' }, errorCat.message || 'No pude leer los workflows')] : !cat ? [h('div', { class: 'wf-esq' })] : defs.length ? defs.map((d) => { const x = h('button', { type: 'button', class: `wf-it${sel?.id === d.def_id ? ' on' : ''}` }, h('span', {}, h('b', {}, d.nombre), h('small', {}, `v${d.version} · ${d.pasos.length} pasos`)), h('span', { class: 'wf-mini' }, d.pasos.slice(0, 8).map((p) => h('i', { class: `wf-mini-${p.tipo === 'aprobacion' ? 'apr' : a[p.adaptador]?.externo ? 'ext' : 'int'}` })))); x.addEventListener('click', () => abrirDef(d)); return x; }) : [h('p', { class: 'wf-mut' }, 'Sin definiciones todavía.')]),
      h('small', { class: 'wf-k' }, 'Corridas'),
      ...(runs == null ? [h('div', { class: 'wf-esq' })] : runs.length ? runs.map((r) => { const [et, tono] = EST_RUN[r.estado] || [r.estado, 'off'], ps = Object.values(r.pasos || {}), hechos = ps.filter((p) => p.estado === 'hecho').length;
        const x = h('button', { type: 'button', class: `wf-it${sel?.id === r.id ? ' on' : ''}` }, h('span', {}, h('b', {}, nombreDef(r.def_id)), h('small', {}, `${r.client_slug ? `${r.client_slug} · ` : ''}${hechos}/${ps.length} pasos`)), h('span', { class: `wf-pill wf-pill-${tono}` }, et)); x.addEventListener('click', () => abrirRun(r)); return x; })
        : [h('p', { class: 'wf-mut' }, errorRuns ? errorRuns.message || 'No pude leer las corridas' : 'Sin corridas todavía. Guarda un workflow e inícialo.')]));
    // ---- Centro: el lienzo (o la corrida, en solo lectura) ----
    const centro = run
      ? corrida(run)
      : h('section', { class: 'wf-c' }, h('header', { class: 'wf-c-h' }, titulo, h('div', { class: 'wf-c-acc' }, bt('＋ Aprobación', () => nuevoPaso('aprobacion')), bt('＋ Acción', () => nuevoPaso('accion')), guardar, iniciar)),
        lienzo(pasos), errs.length && pasos.length ? h('ul', { class: 'wf-errs' }, errs.map((x) => h('li', {}, x))) : pasos.length ? h('p', { class: 'wf-bien' }, '✓ Cumple los límites: se puede guardar como borrador') : '',
        !puede ? h('p', { class: 'wf-mut' }, 'Solo el CEO o el COO guardan workflows; tú los inicias y sigues tus corridas.') : '', puede ? inspector() : '');
    const lims = h('div', { class: 'wf-lims', role: 'list', 'aria-label': 'Límites (no se cambian)' }, LIMITES.map(([i, t, s]) => h('div', { role: 'listitem' }, h('i', { 'aria-hidden': 'true' }, i), h('span', {}, h('b', {}, t), h('small', {}, s)))));
    zona.replaceChildren(lims, h('div', { class: 'wf-cols' }, col, centro));
  }
  pintar(); await cargar();
}
