import { api } from '../core.js';
import { h } from '../kit/dom.js';

const dinero = (n) => n == null ? '⚠️ SIN DATOS' : `US$ ${Number(n).toFixed(2)}`;
const fila = (x) => h('div', { class: 'costo-fila' }, h('span', {}, x.clave || '⚠️ SIN DATOS'), h('b', {}, dinero(x.gastado)), h('small', {}, x.tope == null ? 'Sin tope' : `de ${dinero(x.tope)}`));

export async function pintarCosto(box, { me }) {
  let datos = null, error = null;
  const cargar = async () => { try { datos = await api('sistemas/costo'); error = null; } catch (e) { error = e; } pintar(); };
  const pintar = () => {
    if (error) { box.replaceChildren(h('section', { class: 'costo-ui' }, h('header', {}, h('h2', {}, 'Consumo del mes')), h('p', {}, error.message || 'No pude leer el consumo.'), h('button', { class: 'btn ghost sm', type: 'button', onClick: cargar }, 'Reintentar'))); return; }
    if (!datos) { box.replaceChildren(h('section', { class: 'costo-ui costo-load' }, h('i', {}), h('i', {}))); return; }
    const grupos = [['por_persona', 'Por persona'], ['por_cliente', 'Por cliente']];
    const listas = grupos.map(([k, t]) => {
      const filas = datos[k]?.length ? datos[k].map(fila) : [h('p', { class: 'costo-empty' }, '⚠️ SIN DATOS · todavía no hay consumo')];
      return h('section', { class: 'costo-grupo' }, h('header', {}, h('h3', {}, t), h('small', {}, `${(datos[k] || []).length} registros`)), filas);
    });
    const aviso = h('p', { class: 'costo-aviso' }, 'Sin tope no se autoriza un costo.');
    let ed = '';
    if (me.role === 'ceo') {
      ed = h('form', { class: 'costo-form' }, h('h3', {}, 'Topes del CEO'), h('p', {}, 'Define el límite mensual por persona y por cliente.'));
      const p = h('input', { class: 'in', name: 'persona', placeholder: 'correo@inherentglobal.com', 'aria-label': 'Persona' });
      const pv = h('input', { class: 'in', name: 'personaTope', type: 'number', min: '0', step: '0.01', placeholder: 'US$ por mes', 'aria-label': 'Tope de persona' });
      const c = h('input', { class: 'in', name: 'cliente', placeholder: 'slug del cliente', 'aria-label': 'Cliente' });
      const cv = h('input', { class: 'in', name: 'clienteTope', type: 'number', min: '0', step: '0.01', placeholder: 'US$ por mes', 'aria-label': 'Tope de cliente' });
      const msg = h('small', { 'aria-live': 'polite' });
      ed.append(h('div', { class: 'costo-form-row' }, p, pv, c, cv, h('button', { class: 'btn', type: 'submit' }, 'Guardar tope'), msg));
      ed.addEventListener('submit', async (e) => {
        e.preventDefault(); const nuevos = { persona: {}, cliente: {} };
        if (p.value && pv.value) nuevos.persona[p.value.trim().toLowerCase()] = Number(pv.value); if (c.value && cv.value) nuevos.cliente[c.value.trim().toLowerCase()] = Number(cv.value);
        if (!Object.keys(nuevos.persona).length && !Object.keys(nuevos.cliente).length) { msg.textContent = 'Escribe una persona o cliente y su tope.'; return; }
        // El servidor reemplaza los topes completos: se manda lo que ya había más lo nuevo.
        const topes = { persona: { ...datos.topes?.persona, ...nuevos.persona }, cliente: { ...datos.topes?.cliente, ...nuevos.cliente } };
        try { await api('sistemas/costo', { method: 'POST', body: { ...(datos.v == null ? {} : { v: datos.v }), topes } }); msg.textContent = 'Tope guardado'; await cargar(); } catch (x) { msg.textContent = x.message || 'No se pudo guardar. Reintentar'; }
      });
    }
    const total = (datos.por_persona || []).reduce((s, x) => s + (x.gastado || 0), 0);
    box.replaceChildren(h('section', { class: 'costo-ui' }, h('header', {}, h('div', {}, h('span', { class: 'lbl' }, 'Sistemas'), h('h2', {}, 'Consumo del mes'), h('p', {}, `${datos.mes || 'Mes actual'} · ${datos.topes_aprobados ? 'topes aprobados' : 'sin topes aprobados'}`)), h('span', { class: 'costo-total' }, dinero(total))), h('div', { class: 'costo-grid' }, listas), aviso, ed));
  };
  pintar(); await cargar();
}
