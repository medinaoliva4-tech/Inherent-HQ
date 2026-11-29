import { api } from '../core.js';
import { h } from '../kit/dom.js';

export async function pintarPendientes(box, { alive = () => true } = {}) {
  let items = [], clientes = [], error = null;
  const zona = h('div', { class: 'ctx-pend-ui' }); box.append(zona);
  const cargar = async () => { try { const [p, c] = await Promise.all([api('contexto/pendientes'), api('repo/clients').catch(() => ({ clients: [] }))]); items = p.items || []; clientes = c.clients || []; error = null; } catch (e) { error = e; } if (alive()) pintar(); };
  const pintar = () => {
    if (error) { if (error.status === 403 || error.status === 404) { zona.replaceChildren(); return; } zona.replaceChildren(h('section', { class: 'ctx-pend-box' }, h('b', {}, 'No pude leer las transcripciones'), h('p', {}, error.message || ''), h('button', { class: 'btn ghost', type: 'button', onClick: cargar }, 'Reintentar'))); return; }
    if (!items.length) { zona.replaceChildren(); return; }
    const tarjetas = items.map((x) => { const msg = h('small', { class: 'ctx-pend-msg', 'aria-live': 'polite' }); const sel = h('select', { class: 'in', 'aria-label': `Marca para ${x.titulo || 'transcripción'}` }, [x.cliente, ...clientes.map((c) => c.slug)].filter(Boolean).filter((v, i, a) => a.indexOf(v) === i).map((v) => h('option', { value: v }, v))); sel.prepend(h('option', { value: '' }, 'Elige la marca')); sel.value = x.cliente && [...sel.options].some((o) => o.value === x.cliente) ? x.cliente : ''; const asignar = h('button', { class: 'btn sm', type: 'button' }, 'Asignar'); const desc = h('button', { class: 'btn ghost sm', type: 'button' }, 'Descartar'); const action = async (kind) => { if (kind === 'asignar' && !sel.value) { msg.textContent = 'Elige la marca primero.'; return; } asignar.disabled = desc.disabled = true; msg.textContent = 'Guardando…'; try { await api(`contexto/pendientes/${encodeURIComponent(x.id)}/${kind}`, { method: 'POST', body: kind === 'asignar' ? { slug: sel.value, v: x.v } : { v: x.v } }); await cargar(); } catch (e) { msg.textContent = e.message || 'No se pudo. Reintentar'; asignar.disabled = desc.disabled = false; } }; asignar.addEventListener('click', () => action('asignar')); desc.addEventListener('click', () => action('descartar')); return h('article', { class: 'ctx-pend', }, h('div', {}, h('b', {}, x.titulo || 'Transcripción sin título'), h('small', {}, [x.proveedor, x.fecha, (x.participantes || []).map((p) => p.nombre || p).join(', ')].filter(Boolean).join(' · '))), h('div', { class: 'ctx-pend-actions' }, sel, asignar, desc, msg)); });
    zona.replaceChildren(h('section', { class: 'ctx-pend-box' }, h('header', {}, h('div', {}, h('h2', {}, 'Transcripciones por asignar'), h('p', {}, 'No se adivina la marca: elige dónde entra o archívala.')), h('span', { class: 'chip' }, String(items.length))), ...tarjetas));
  };
  pintar(); await cargar();
}
