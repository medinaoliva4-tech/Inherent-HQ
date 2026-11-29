import { api } from './core.js';
import { h } from './kit/dom.js';

const SIN_DATOS = '⚠️ SIN DATOS';
const fuente = (x) => h('small', { class: 'prop-fuente' }, `${x?.titulo || x?.tipo || SIN_DATOS}${x?.id ? ` · ${x.id}` : ''}`);

export async function pintarPropuesta(box, { slug, alive = () => true }) {
  let datos = null, error = null, guardando = false;
  const zona = h('section', { class: 'prop-ui' }); box.append(zona);
  const cargar = async () => { try { datos = await api(`propuesta/${encodeURIComponent(slug)}`); error = null; } catch (e) { error = e; } if (alive()) pintar(); };
  const pintar = () => {
    if (error) { zona.replaceChildren(h('header', {}, h('h2', {}, 'Propuesta')), h('div', { class: 'prop-empty' }, h('b', {}, error.status === 403 || error.status === 404 ? 'Esta propuesta no está disponible para tu vista.' : 'No pude abrir la propuesta.'), h('p', {}, error.message || ''), h('button', { class: 'btn ghost', type: 'button', onClick: cargar }, 'Reintentar'))); return; }
    if (!datos) { zona.replaceChildren(h('div', { class: 'prop-loading', 'aria-busy': 'true' }, h('i', {}), h('i', {}))); return; }
    const checks = (Array.isArray(datos.alcance) ? datos.alcance : []).map((x, i) => h('label', { class: 'prop-punto' }, h('input', { type: 'checkbox', checked: true, 'data-prop': String(i) }), h('span', {}, h('b', {}, x.texto || SIN_DATOS), fuente(x.fuente))));
    const msg = h('p', { class: 'prop-msg', 'aria-live': 'polite' });
    const save = h('button', { class: 'btn', type: 'button' }, guardando ? 'Guardando…' : 'Guardar borrador');
    save.disabled = guardando || !checks.length; save.addEventListener('click', async () => { guardando = true; save.disabled = true; msg.textContent = 'Guardando…'; const alcance = checks.filter((x) => x.querySelector('input').checked).map((x) => datos.alcance[Number(x.querySelector('input').dataset.prop)]); try { const r = await api(`propuesta/${encodeURIComponent(slug)}/borrador`, { method: 'POST', body: { v: datos.v, propuesta: { alcance } } }); datos = r; msg.textContent = 'Borrador guardado'; } catch (e) { msg.textContent = e.message || 'No se pudo guardar. Reintentar'; } finally { guardando = false; save.disabled = false; } });
    const precio = datos.precio ? h('div', { class: 'prop-precio' }, h('small', {}, 'Precio · después del alcance'), h('b', {}, `${datos.precio.moneda || ''} ${datos.precio.valor}`), fuente(datos.precio.fuente)) : h('div', { class: 'prop-sin' }, datos.sinDatos?.precio || `${SIN_DATOS} · falta una cotización aprobada`);
    zona.replaceChildren(h('header', { class: 'prop-head' }, h('div', {}, h('span', { class: 'lbl' }, 'Borrador'), h('h2', {}, 'Propuesta'), h('p', {}, 'El alcance va primero. El precio aparece después, solo con una cotización aprobada.')), h('span', { class: 'chip' }, 'No se envía desde aquí')), h('div', { class: 'prop-grid' }, h('section', { class: 'prop-alcance' }, h('header', {}, h('h3', {}, 'Alcance'), h('small', {}, `${checks.length} puntos con fuente`)), checks.length ? checks : h('div', { class: 'prop-empty' }, h('b', {}, SIN_DATOS), h('p', {}, datos.sinDatos?.alcance || 'Falta la ficha de oferta.')), h('div', { class: 'prop-actions' }, save, msg)), h('section', { class: 'prop-price' }, h('h3', {}, 'Precio'), precio)));
  };
  pintar(); await cargar();
}
