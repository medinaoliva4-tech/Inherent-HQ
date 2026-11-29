import { api } from '../core.js';
import { h } from '../kit/dom.js';
import { RITMOS, SIN_DATOS } from './ritmos.js';

const RUTAS = Object.values(RITMOS);
const numero = (v) => v == null ? SIN_DATOS : new Intl.NumberFormat('es-GT').format(v);
const punto = (p) => {
  const article = h('article', { class: `pulso-punto${p.valor == null ? ' sin' : ''}` });
  const top = h('div', { class: 'pulso-punto-top' }, h('span', {}, p.titulo), h('b', {}, numero(p.valor)));
  article.append(top, h('small', {}, p.valor == null ? (p.nota || `${SIN_DATOS} · sale de ${p.fuente || 'una fuente'}`) : `Sale de ${p.fuente || 'la base del OS'}`));
  if (p.enlace) article.append(h('a', { class: 'pulso-fuente', href: p.enlace }, 'Abrir fuente →'));
  return article;
};

export async function pintarRitmos(box, { ritmo = 'lunes', onChange } = {}) {
  let actual = Object.hasOwn(RITMOS, ritmo) ? ritmo : 'lunes';
  let datos = null, error = null, cargando = false;
  const zona = h('div', { class: 'pulso-ui' });
  box.replaceChildren(zona);
  const cargar = async () => {
    cargando = true; error = null; pintar();
    try { datos = await api(`pulso/${actual}`); } catch (e) { error = e; datos = null; }
    cargando = false; pintar();
  };
  const elegir = (key) => { if (onChange) { onChange(key); return; } actual = key; cargar(); };
  const pintar = () => {
    const cfg = RITMOS[actual];
    const tabs = h('nav', { class: 'pulso-tabs', role: 'tablist', 'aria-label': 'Ritmos' }, ...RUTAS.map((x) => {
      const b = h('button', { type: 'button', role: 'tab', class: x.id === actual ? 'on' : '', 'aria-selected': String(x.id === actual) }, x.nombre);
      b.addEventListener('click', () => elegir(x.id)); return b;
    }));
    const body = error ? h('div', { class: 'pulso-empty' }, h('b', {}, error.status === 403 || error.status === 404 ? 'Este ritmo no está disponible para tu vista.' : 'No pude cargar este ritmo.'), h('p', {}, error.message || ''), h('button', { type: 'button', class: 'btn ghost', onClick: cargar }, 'Reintentar'))
      : cargando || !datos ? h('div', { class: 'pulso-loading', 'aria-busy': 'true' }, h('i', {}), h('i', {}), h('i', {}))
      : h('div', { class: 'pulso-body' }, h('header', { class: 'pulso-resumen' }, h('div', {}, h('small', {}, datos.periodo?.etiqueta || 'Periodo actual'), h('h2', {}, cfg.nombre), h('p', {}, cfg.objetivo)), cfg.duracion && h('span', { class: 'chip' }, cfg.duracion)), h('div', { class: 'pulso-secciones' }, ...(datos.secciones || []).map((s) => h('section', { class: 'pulso-sec' }, h('header', {}, h('h3', {}, s.titulo), h('small', {}, `${s.puntos.length} señales`)), ...s.puntos.map(punto)))));
    zona.replaceChildren(h('div', { class: 'pulso-head' }, h('div', {}, h('span', { class: 'lbl' }, 'Hoy'), h('h1', {}, 'Ritmos'), h('p', {}, 'Una lectura corta con datos reales y su fuente.')), h('a', { class: 'btn ghost sm', href: '#/home' }, '← Hoy')), tabs, body);
  };
  pintar(); await cargar();
}
