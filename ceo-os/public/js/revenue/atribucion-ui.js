import { api } from '../core.js';
import { h } from '../kit/dom.js';
import { MODALIDADES, BASES, CRITERIOS, SIN_DATOS } from './atribucion.js';

const campo = (label, name, type = 'text', required = true) => h('label', { class: 'atr-campo' }, h('span', {}, label), h('input', { class: 'in', name, type, required, autocomplete: 'off' }));
const money = (x) => x == null || x.minor == null ? SIN_DATOS : `${x.currency || ''} ${(Number(x.minor) / 100).toLocaleString('es-GT', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const aCentavos = (v) => /^\d+(\.\d{1,2})?$/.test(String(v).trim()) ? String(Math.round(Number(v) * 100)) : '';

export async function pintarAtribucion(box, { me }) {
  let registros = [], reglas = [], error = null, cargando = true;
  const ceo = me.role === 'ceo';
  const zona = h('div', { class: 'atr-ui' }); box.replaceChildren(zona);
  let formulario = null;
  const cargar = async () => {
    cargando = true; pintar();
    try { const r = await api('revenue/atribucion'); registros = r.atribuciones || []; if (ceo) reglas = (await api('revenue/atribucion/fee-reglas')).reglas || []; error = null; }
    catch (e) { error = e; }
    cargando = false; pintar();
  };
  const mensaje = (text, bad = false) => h('p', { class: `atr-msg${bad ? ' bad' : ''}`, role: bad ? 'alert' : 'status' }, text);
  const formRegistro = () => {
    const form = h('form', { class: 'atr-form' }, h('header', {}, h('b', {}, 'Registrar atribución'), h('small', {}, 'Declara una modalidad; una corrección crea otra versión.')),
      campo('Cliente · slug', 'cliente_slug'), campo('Lead', 'lead_id'), campo('Venta', 'venta_id'), campo('Fecha de venta', 'fecha_venta', 'date'),
      h('label', { class: 'atr-campo' }, h('span', {}, 'Modalidad'), h('select', { class: 'in', name: 'modalidad' }, MODALIDADES.map((x) => h('option', { value: x }, x)))),
      ...(ceo ? [h('label', { class: 'atr-campo' }, h('span', {}, 'Importe'), h('input', { class: 'in', name: 'monto', type: 'number', min: '0', step: '0.01', required: true })), h('label', { class: 'atr-campo' }, h('span', {}, 'Moneda'), h('input', { class: 'in', name: 'currency', value: 'GTQ', maxlength: '3' })), h('label', { class: 'atr-campo' }, h('span', {}, 'Base'), h('select', { class: 'in', name: 'base' }, BASES.map((x) => h('option', { value: x }, x))))] : []),
      ...CRITERIOS.map((x) => campo(x.replaceAll('_', ' '), `criterio_${x}`)),
      h('div', { class: 'atr-actions' }, h('button', { type: 'submit', class: 'btn' }, 'Guardar'), h('span', { class: 'atr-form-msg', 'aria-live': 'polite' })));
    form.addEventListener('submit', async (e) => {
      e.preventDefault(); const d = Object.fromEntries(new FormData(form));
      const body = { cliente_slug: d.cliente_slug, lead_id: d.lead_id, venta_id: d.venta_id, fecha_venta: d.fecha_venta, modalidad: d.modalidad, criterios: Object.fromEntries(CRITERIOS.map((x) => [x, d[`criterio_${x}`] || ''])) };
      if (ceo) body.importe = { minor: aCentavos(d.monto), currency: String(d.currency || '').toUpperCase(), base: d.base };
      const msg = form.querySelector('.atr-form-msg'), button = form.querySelector('button[type=submit]'); button.disabled = true; msg.textContent = 'Guardando…';
      if (form.dataset.correccion) { body.correccion_de = form.dataset.correccion; body.v = Number(form.dataset.version); }
      try { await api('revenue/atribucion', { method: 'POST', body }); msg.textContent = 'Guardado'; form.reset(); delete form.dataset.correccion; delete form.dataset.version; await cargar(); }
      catch (err) { msg.textContent = err.message || 'No se pudo guardar. Reintentar'; }
      finally { button.disabled = false; }
    });
    formulario = form;
    return form;
  };
  const tabla = () => h('div', { class: 'atr-lista' }, registros.length ? registros.map((x) => {
    const corregir = h('button', { class: 'btn ghost sm', type: 'button' }, 'Corregir');
    corregir.addEventListener('click', () => {
      if (!formulario) return;
      for (const [name, value] of [['cliente_slug', x.cliente_slug], ['lead_id', x.lead_id], ['venta_id', x.venta_id], ['fecha_venta', x.fecha_venta], ['modalidad', x.modalidad], ['monto', x.importe?.minor == null ? '' : Number(x.importe.minor) / 100], ['currency', x.importe?.currency], ['base', x.importe?.base]]) if (formulario.elements[name]) formulario.elements[name].value = value || '';
      for (const key of CRITERIOS) if (formulario.elements[`criterio_${key}`]) formulario.elements[`criterio_${key}`].value = x.criterios?.[key] || '';
      formulario.dataset.correccion = x.id; formulario.dataset.version = x.v; formulario.querySelector('button[type=submit]').textContent = `Guardar v${Number(x.version || 1) + 1}`; formulario.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });
    return h('article', { class: 'atr-reg' }, h('div', { class: 'atr-reg-main' }, h('b', {}, x.modalidad || SIN_DATOS), h('span', {}, `${x.cliente_slug || SIN_DATOS} · ${x.venta_id || SIN_DATOS}`), h('small', {}, x.fecha_venta || SIN_DATOS)), ceo ? h('div', { class: 'atr-monto' }, h('b', {}, money(x.importe)), h('small', {}, x.fee ? money(x.fee) : `${SIN_DATOS} · sin regla vigente`), corregir) : h('div', { class: 'atr-monto' }, h('span', { class: 'chip' }, `v${x.version || 1}`)));
  }) : h('div', { class: 'atr-empty' }, h('b', {}, 'Aún no hay atribuciones'), h('p', {}, 'Registra la primera venta con su origen y evidencia.')));
  const reglasUI = () => {
    if (!ceo) return '';
    const rows = reglas.length ? reglas.map((r) => {
      const b = h('button', { type: 'button', class: 'btn ghost sm' }, r.aprobado ? 'Aprobada' : 'Aprobar');
      b.disabled = Boolean(r.aprobado);
      b.addEventListener('click', async () => { b.disabled = true; try { await api(`revenue/atribucion/fee-reglas/${encodeURIComponent(r.id)}/aprobar`, { method: 'POST', body: { v: r.v } }); await cargar(); } catch (e) { b.disabled = false; b.textContent = 'Reintentar'; } });
      return h('article', { class: 'atr-regla' }, h('div', {}, h('b', {}, r.nombre || SIN_DATOS), h('small', {}, `${r.base || SIN_DATOS} · ${r.moneda || SIN_DATOS} · ${r.numerador || '—'}/${r.denominador || '—'}`)), b);
    }) : [h('p', { class: 'atr-muted' }, 'Todavía no hay reglas. Crea una y apruébala.')];
    const form = h('form', { class: 'atr-rule-form' }, campo('Nombre', 'nombre'), h('input', { class: 'in', name: 'vigente_desde', type: 'date', required: true, 'aria-label': 'Vigente desde' }), h('select', { class: 'in', name: 'base', 'aria-label': 'Base' }, BASES.map((x) => h('option', { value: x }, x))), h('input', { class: 'in', name: 'moneda', value: 'GTQ', maxlength: '3', 'aria-label': 'Moneda' }), h('input', { class: 'in', name: 'numerador', type: 'number', placeholder: 'Numerador', required: true, 'aria-label': 'Numerador' }), h('input', { class: 'in', name: 'denominador', type: 'number', placeholder: 'Denominador', value: '100', required: true, 'aria-label': 'Denominador' }), h('button', { class: 'btn', type: 'submit' }, 'Crear regla'));
    return h('section', { class: 'atr-reglas' }, h('header', {}, h('div', {}, h('h2', {}, 'Reglas de success fee'), h('p', {}, 'Solo tú ves montos y puedes aprobar reglas.')), h('span', { class: 'chip' }, `${reglas.length} reglas`)), h('div', { class: 'atr-regla-lista' }, rows), form);
  };
  const pintar = () => {
    const body = error ? h('div', { class: 'atr-empty' }, h('b', {}, error.status === 403 || error.status === 404 ? 'Esta vista no está disponible para tu rol.' : 'No pude cargar Revenue.'), h('p', {}, error.message || ''), h('button', { class: 'btn ghost', type: 'button', onClick: cargar }, 'Reintentar')) : cargando ? h('div', { class: 'atr-loading' }, h('i', {}), h('i', {})) : h('div', { class: 'atr-grid' }, ceo ? h('section', { class: 'atr-panel' }, formRegistro()) : h('div', { class: 'atr-empty' }, h('b', {}, 'El CEO registra cada venta'), h('p', {}, 'Lleva monto y comisión. Aquí ves la modalidad de las ventas de tus marcas.')), h('section', { class: 'atr-panel' }, h('header', {}, h('h2', {}, 'Registro'), h('span', { class: 'chip' }, `${registros.length} ventas`)), tabla()), reglasUI());
    zona.replaceChildren(h('div', { class: 'atr-intro' }, h('div', {}, h('span', { class: 'lbl' }, 'Revenue'), h('h1', {}, 'Atribución'), h('p', {}, 'Sourced · Managed · Closed. La evidencia manda.')), h('a', { class: 'btn ghost sm', href: '#/revenue' }, '← Revenue')), body);
    if (!ceo) zona.querySelector('.atr-grid')?.classList.add('atr-sin-reglas');
    if (ceo) zona.querySelector('.atr-rule-form')?.addEventListener('submit', async (e) => { e.preventDefault(); const f = e.currentTarget, d = Object.fromEntries(new FormData(f)); let msg = f.querySelector('.atr-rule-msg'); if (!msg) { msg = h('small', { class: 'atr-rule-msg', 'aria-live': 'polite' }); f.append(msg); } try { await api('revenue/atribucion/fee-reglas', { method: 'POST', body: { ...d, aplica_a: 'Growth Partnership', redondeo: 'half-up', vigente_hasta: null } }); f.reset(); msg.textContent = 'Regla creada'; await cargar(); } catch (x) { msg.textContent = x.message || 'No se pudo crear. Reintentar'; } });
  };
  pintar(); await cargar();
}
