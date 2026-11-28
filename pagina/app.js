/* ─────────────────────────────────────────────────────────────
   FRAGANZA — la página
   Lee window.DATOS (lo arma actualizar.py en datos.js).
   Pantallas: Inicio (#/), Perfumes (#/perfumes), Descuentos (#/descuentos).
   Solo se muestran BOTELLAS con stock. Los sets aparecen únicamente
   como aviso cuando están más baratos que la botella del mismo tamaño.
   Mi lista y los filtros se guardan en este navegador.
   ───────────────────────────────────────────────────────────── */
(function () {
  'use strict';

  const DATOS = window.DATOS || { perfumes: [], tiendas: {} };
  const POR_PAGINA = 50;
  const EN_INICIO = 5;   // cuántas filas muestra cada sección del inicio
  const app = document.getElementById('app');

  /* ── Utilidades ───────────────────────────────────────── */
  const $ = (s) => document.querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const nf = new Intl.NumberFormat('es-AR', { maximumFractionDigits: 0 });
  const plata = (n) => '$ ' + nf.format(Math.round(n));
  const pct = (x) => Math.round(Math.abs(x) * 100) + '%';
  const sinAcentos = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const descuento = (p) => (p.lista > p.final + 1 ? (p.lista - p.final) / p.lista : 0);
  const dia = (iso) => new Date(iso.slice(0, 10) + 'T12:00:00');
  const fechaCorta = (iso) => dia(iso).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' });
  const restarDias = (iso, n) => new Date(dia(iso).getTime() - n * 864e5).toISOString().slice(0, 10);
  const abreviar = (c) => ({ 'Eau de Parfum': 'EDP', 'Eau de Parfum Intense': 'EDP Intense', 'Eau de Toilette': 'EDT', 'Eau de Toilette Intense': 'EDT Intense', 'Eau de Cologne': 'EDC', 'Extrait de Parfum': 'Extrait' }[c] || c);
  const nombreCorto = (perf) => (perf.concentracion ? perf.nombre.replace(perf.concentracion, abreviar(perf.concentracion)) : perf.nombre);
  const menor = (lst) => lst.reduce((a, b) => (b.final < a.final ? b : a));
  const mayor = (lst) => lst.reduce((a, b) => (b.final > a.final ? b : a));
  const memoria = {
    leer(k, def) { try { const v = localStorage.getItem('fraganza.' + k); return v ? JSON.parse(v) : def; } catch (e) { return def; } },
    escribir(k, v) { try { localStorage.setItem('fraganza.' + k, JSON.stringify(v)); } catch (e) { /* modo privado */ } },
  };
  const I = {
    estrella: (on) => `<svg width="16" height="16" viewBox="0 0 24 24" fill="${on ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.6l6.2-.9z"/></svg>`,
    externo: '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M7 17 17 7M8 7h9v9"/></svg>',
    x: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 6l12 12M18 6 6 18"/></svg>',
    flecha: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
    lupa: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>',
    abajo: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 5v14M6 13l6 6 6-6"/></svg>',
    arriba: '<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M12 19V5M6 11l6-6 6 6"/></svg>',
    sol: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg>',
    luna: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>',
    auto: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 0 1 0 16z" fill="currentColor"/></svg>',
  };

  /* ── Armar los datos ─────────────────────────────────── */
  const todasLasFechas = [...new Set(DATOS.perfumes.flatMap((p) => p.pubs.flatMap((x) => x.historia.map((h) => h[0]))))].sort();
  const HOY = DATOS.ultimaFecha || todasLasFechas[todasLasFechas.length - 1] || new Date().toISOString().slice(0, 10);

  function serieDe(pubs) {
    // Para cada día, el precio más barato con stock entre todas las tiendas.
    const s = {};
    pubs.forEach((x) => x.historia.forEach(([f, v]) => {
      if (v == null) { if (!(f in s)) s[f] = null; } else if (s[f] == null || v < s[f]) s[f] = v;
    }));
    return s;
  }

  // BOTELLA = un perfume en un tamaño (ej. Sauvage EDP 100 ml), con el mejor precio entre tiendas.
  const botellas = [];
  const perfumes = [];
  DATOS.perfumes.forEach((perf) => {
    const porMl = {};
    perf.pubs.filter((x) => x.presentacion === 'Botella').forEach((x) => (porMl[x.ml] ||= []).push(x));
    const setsDisp = perf.pubs.filter((x) => x.presentacion === 'Set' && x.disponible);
    const propias = [], agotados = [];
    Object.entries(porMl).forEach(([ml, pubs]) => {
      const disp = pubs.filter((x) => x.disponible);
      if (!disp.length) { agotados.push(Number(ml)); return; }   // solo lo que hay en stock
      const mejor = menor(disp);
      const serie = serieDe(pubs);
      const fechas = Object.keys(serie).sort();
      const anterior = fechas.length > 1 ? serie[fechas[fechas.length - 2]] : null;
      const conPrecio = fechas.map((f) => serie[f]).filter((v) => v != null);
      const ult30 = fechas.filter((f) => f >= restarDias(HOY, 30) && f < fechas[fechas.length - 1]).map((f) => serie[f]).filter((v) => v != null);
      const setsMismoTamano = setsDisp.filter((s) => String(s.ml) === ml && s.final < mejor.final);
      const tiendasDistintas = new Set(disp.map((x) => x.tienda)).size;
      const b = {
        clave: `${perf.clave}::${ml}|Botella`, perf, ml: Number(ml), pubs: disp, mejor, actual: mejor.final,
        desc: descuento(mejor), ahorro: mejor.lista - mejor.final, fechas, serie, anterior,
        cambio: anterior != null ? (mejor.final - anterior) / anterior : null,
        minHist: Math.min(...conPrecio), prom30: ult30.length ? ult30.reduce((a, c) => a + c, 0) / ult30.length : null,
        enMinimo: fechas.length >= 3 && mejor.final <= Math.min(...conPrecio),
        setBarato: setsMismoTamano.length ? menor(setsMismoTamano) : null,
        caro: tiendasDistintas > 1 ? mayor(disp) : null,
        imagen: mejor.imagen || perf.imagen,
      };
      botellas.push(b);
      propias.push(b);
    });
    if (!propias.length) return;
    propias.sort((a, b) => a.ml - b.ml);
    perfumes.push({
      perf, botellas: propias, agotados: agotados.sort((a, b) => a - b),
      desde: Math.min(...propias.map((b) => b.actual)),
      maxDesc: Math.max(...propias.map((b) => b.desc)),
      imagen: (propias.find((b) => b.imagen) || {}).imagen || perf.imagen,
      buscar: sinAcentos(`${perf.marca} ${perf.nombre} ${abreviar(perf.concentracion)}`),
    });
  });
  const porClave = new Map(botellas.map((b) => [b.clave, b]));
  const porPerfume = new Map(perfumes.map((p) => [p.perf.clave, p]));
  const marcas = [...new Set(perfumes.map((p) => p.perf.marca))].sort((a, b) => a.localeCompare(b));
  const tiendasConDatos = [...new Set(botellas.flatMap((b) => b.pubs.map((x) => x.tienda)))];
  const ofertas = botellas.filter((b) => b.desc > 0);
  const bajaron = botellas.filter((b) => b.cambio != null && b.cambio < -0.005).sort((a, b) => a.cambio - b.cambio);
  const subieron = botellas.filter((b) => b.cambio != null && b.cambio > 0.005).sort((a, b) => b.cambio - a.cambio);
  const dondeConviene = botellas.filter((b) => b.caro && b.caro.final > b.actual).sort((a, b) => (b.caro.final - b.actual) - (a.caro.final - a.actual));

  /* ── Estado ──────────────────────────────────────────── */
  // Por defecto se ven solo los perfumes de hombre (los de mujer, si marcás esa casilla).
  const GENEROS_POR_DEFECTO = ['Masculino'];
  const g = memoria.leer('filtros3', {});
  const est = {
    q: '',
    marcas: g.marcas || [],
    generos: g.generos || GENEROS_POR_DEFECTO.slice(),
    ordenPerfumes: g.ordenPerfumes || 'az',
    ordenOfertas: g.ordenOfertas || 'desc',
    cambios: 'bajaron',
    todos: {},        // secciones del inicio que desplegaste con "ver todos"
    limite: POR_PAGINA,
    abierta: null,    // qué fila está desplegada
    ml: null,         // tamaño elegido dentro del detalle
  };
  const guardarFiltros = () => memoria.escribir('filtros3', { marcas: est.marcas, generos: est.generos, ordenPerfumes: est.ordenPerfumes, ordenOfertas: est.ordenOfertas });

  // Mi lista: [{clave}] — clave = "perfume::ml|Botella"
  let lista = memoria.leer('lista', []);
  const enLista = (c) => lista.some((x) => x.clave === c);
  // Al quitar un perfume aparece "Deshacer" unos segundos (como en Gmail), en vez de preguntar antes.
  function alternarLista(c) {
    const i = lista.findIndex((x) => x.clave === c);
    if (i < 0) { lista = lista.concat({ clave: c }); memoria.escribir('lista', lista); return; }
    const quitado = lista[i];
    lista = lista.filter((_, j) => j !== i);
    memoria.escribir('lista', lista);
    avisar(`Quitaste <b>${esc(nombreDeClave(c))}</b> de Mi lista`, () => {
      if (enLista(c)) return;
      lista.splice(Math.min(i, lista.length), 0, quitado);
      memoria.escribir('lista', lista);
      dibujar();
    });
  }
  function nombreDeClave(c) {
    const perf = DATOS.perfumes.find((p) => c.startsWith(p.clave + '::'));
    const ml = (c.split('::')[1] || '').split('|')[0];
    return perf ? `${nombreCorto(perf)}${ml ? ` ${ml} ml` : ''}` : 'el perfume';
  }

  /* ── Aviso abajo de la pantalla, con botón Deshacer ── */
  let esperaAviso;
  function avisar(html, deshacer) {
    let el = document.getElementById('aviso');
    if (!el) {
      el = document.createElement('div');
      el.id = 'aviso'; el.className = 'aviso'; el.setAttribute('role', 'status');
      document.body.appendChild(el);
    }
    el.innerHTML = `<span>${html}</span><button type="button">Deshacer</button>`;
    el.querySelector('button').onclick = () => { deshacer(); el.classList.remove('visible'); };
    requestAnimationFrame(() => el.classList.add('visible'));
    clearTimeout(esperaAviso);
    esperaAviso = setTimeout(() => el.classList.remove('visible'), 5000);
  }

  /* ── Barra superior ──────────────────────────────────── */
  function cuando(iso) {
    const d = iso.slice(0, 10), h = iso.slice(11, 16), hoy = new Date().toISOString().slice(0, 10);
    const rel = d === hoy ? 'hoy' : d === restarDias(hoy, 1) ? 'ayer' : fechaCorta(d);
    return h ? `${rel} ${h}` : rel;
  }
  function dibujarEstado() {
    const ts = Object.entries(DATOS.tiendas || {});
    const ok = ts.filter(([, t]) => t.ok).length;
    $('#estado').innerHTML = `
      <summary><span class="punto ${ok < ts.length ? 'punto--mal' : ''}"></span><span class="largo">Actualizado ${DATOS.actualizado ? cuando(DATOS.actualizado) : '—'}</span></summary>
      <div class="estado__lista">${ts.map(([n, t]) => `
        <div><span class="punto ${t.ok ? '' : 'punto--mal'}"></span><span>${esc(n)}</span><span class="tenue num">${t.ok ? 'OK' : 'falló'}</span>
        <small>${t.ok ? 'Consultada ' + cuando(t.momento) : esc(t.error)}</small></div>`).join('') || '<div><small>Todavía no se consultó ninguna tienda.</small></div>'}</div>`;
  }
  // Dos modos: claro y oscuro. La primera vez arranca igual que la Mac.
  const temaActual = () => document.documentElement.dataset.theme || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  function dibujarTema() {
    const t = temaActual();
    $('#boton-tema').innerHTML = t === 'light' ? I.sol : I.luna;
    $('#boton-tema').title = t === 'light' ? 'Modo claro (tocá para oscuro)' : 'Modo oscuro (tocá para claro)';
  }
  $('#boton-tema').onclick = () => {
    const sig = temaActual() === 'light' ? 'dark' : 'light';
    document.documentElement.dataset.theme = sig;
    try { localStorage.setItem('fraganza.tema2', sig); } catch (e) { /* */ }
    dibujarTema();
    dibujar();
  };

  /* ── Piezas comunes ──────────────────────────────────── */
  /* ── Fotos ─────────────────────────────────────────────── */
  // Pide a la tienda la foto en alta resolución (VTEX: /ids/123-400-400/ ; Tiendanube: -480-0)
  const fotoGrande = (url) => (url || '').replace(/\/ids\/(\d+)-400-400\//, '/ids/$1-1000-1000/').replace('-480-0.', '-1024-1024.');
  const grandesListas = new Set();
  function foto(url, perezosa = true, grande = false, respaldo = '') {
    if (!url) url = respaldo;
    if (!url) return '';
    // La foto grande arranca con la chica (que ya está cargada) y se cambia cuando llega la de alta resolución.
    if (grande && grandesListas.has(fotoGrande(url))) url = fotoGrande(url);   // ya la bajamos antes: directo la grande
    const g = grande && fotoGrande(url) !== url ? ` data-grande="${esc(fotoGrande(url))}"` : '';
    const r = (respaldo && respaldo !== url ? `data-respaldo="${esc(respaldo)}"` : '') + g;
    if (g && est.fotoInicial) { url = est.fotoInicial; est.fotoInicial = null; }   // al abrir: la misma foto de la tarjeta, ya cargada
    // si la foto falla, prueba la foto principal del perfume; si también falla, no muestra nada
    return `<img src="${esc(url)}" ${r} alt="" ${perezosa ? 'loading="lazy"' : ''} onload="this.parentNode.classList.add('foto-ok')" onerror="if(this.dataset.respaldo){this.src=this.dataset.respaldo;delete this.dataset.respaldo}else{this.remove()}">`;
  }

  const miniatura = (url) => `<span class="miniatura foto-fondo">${foto(url)}</span>`;
  const nombreCelda = (perf, extra = '') => `<div class="fila__nombre">${miniatura(porPerfume.get(perf.clave)?.imagen)}<div class="fila__texto"><div class="fila__marca">${esc(perf.marca)}</div><div class="fila__perfume">${esc(nombreCorto(perf))}${extra}</div></div></div>`;
  const celdaCambio = (b) => (b.cambio == null || Math.abs(b.cambio) < 0.005 ? '<span class="tenue">—</span>'
    : `<span class="${b.cambio < 0 ? 'baja' : 'sube'}">${b.cambio < 0 ? '▼' : '▲'} ${pct(b.cambio)}</span>`);
  function sellos(b) {
    const s = [];
    if (b.enMinimo) s.push('<span class="sello sello--acento" title="El precio más bajo que registró Fraganza">mínimo</span>');
    if (b.setBarato) s.push(`<span class="sello sello--gris" title="Hay un set de ${b.ml} ml a ${plata(b.setBarato.final)} en ${esc(b.setBarato.tienda)}">set más barato</span>`);
    return s.length ? `<span class="senales">${s.join('')}</span>` : '';
  }
  // Los perfumes sin género informado se muestran siempre.
  const pasaGenero = (perf) => !est.generos.length || !perf.genero || est.generos.includes(perf.genero);
  const pasaFiltros = (perf, texto, conGenero = true) => {
    const q = sinAcentos(est.q).trim().split(/\s+/).filter(Boolean);
    return q.every((w) => texto.includes(w)) && (!est.marcas.length || est.marcas.includes(perf.marca)) && (!conGenero || pasaGenero(perf));
  };
  const textoDe = (perf) => porPerfume.get(perf.clave).buscar;
  const botonMas = (total) => (total > est.limite ? `<div class="mas"><button class="boton" data-mas>Mostrar más <span class="tenue num">${est.limite}/${total}</span></button></div>` : '');
  function filtros(ordenHTML) {
    const chip = (grupo, v, act) => `<button class="chip ${act ? 'activo' : ''}" data-grupo="${grupo}" data-valor="${esc(v)}">${esc(v)}</button>`;
    const algo = est.marcas.length || est.generos.join() !== GENEROS_POR_DEFECTO.join();
    return `<div class="filtros">
        <div class="grupo">${marcas.map((m) => chip('marcas', m, est.marcas.includes(m))).join('')}
          <span class="separador"></span>${['Masculino', 'Femenino', 'Unisex'].map((x) => chip('generos', x, est.generos.includes(x))).join('')}
          ${algo ? '<button class="limpiar" data-limpiar>Limpiar</button>' : ''}</div>
        ${ordenHTML || ''}
      </div>`;
  }
  const buscador = (placeholder, grande) => `<div class="buscador ${grande ? 'buscador--grande' : ''}">${I.lupa}<input id="buscar" type="search" placeholder="${placeholder}" autocomplete="off" aria-label="${placeholder}" value="${esc(est.q)}"><kbd>/</kbd></div>`;

  /* ── Tarjetas (cuadrados con foto grande) ────────────── */
  const SEP = '@@';   // separa perfume y tamaño en data-abrir
  function tarjeta({ perf, ml, imagen, insignia, insigniaClase, estrellaDe, detalleTxt, extra, precio, debajo }) {
    return `<article class="carta" data-abrir="${esc(perf.clave + SEP + (ml || ''))}" tabindex="0" role="button" aria-label="${esc(perf.marca + ' ' + perf.nombre)}">
      <div class="carta__foto foto-fondo">
        ${foto(imagen, true, false, porPerfume.get(perf.clave)?.imagen)}
        ${insignia ? `<span class="insignia ${insigniaClase || ''}">${insignia}</span>` : ''}
        ${estrellaDe ? `<button class="estrella carta__estrella ${enLista(estrellaDe) ? 'on' : ''}" data-estrella="${esc(estrellaDe)}" aria-label="${enLista(estrellaDe) ? 'Quitar de' : 'Agregar a'} Mi lista">${I.estrella(enLista(estrellaDe))}</button>` : ''}
      </div>
      <div class="carta__cuerpo">
        <div class="fila__marca">${esc(perf.marca)}</div>
        <h3 class="carta__nombre">${esc(nombreCorto(perf))}</h3>
        <div class="carta__detalle">${detalleTxt}</div>
        ${extra || ''}
        <div class="carta__precio"><b>${precio}</b>${debajo ? `<small>${debajo}</small>` : ''}</div>
      </div>
    </article>`;
  }
  const grilla = (cartas) => `<div class="grilla">${cartas.join('')}</div>`;
  const sinResultados = '<div class="vacio"><b>No encontramos ese perfume</b>Probá con otra palabra o sacá algún filtro.</div>';

  // Perfume (una tarjeta por perfume, con sus tamaños)
  const gridPerfumes = (lst) => (lst.length ? grilla(lst.map((p) => tarjeta({
    perf: p.perf, imagen: p.imagen,
    insignia: p.maxDesc ? `hasta −${pct(p.maxDesc)}` : '',
    detalleTxt: `${p.botellas.map((b) => b.ml).join(' · ')} ml`,
    precio: `<span class="tenue desde">Desde</span> ${plata(p.desde)}`,
  }))) : sinResultados);
  // Oferta (una tarjeta por botella con descuento)
  const gridOfertas = (lst) => grilla(lst.map((b) => tarjeta({
    perf: b.perf, ml: b.ml, imagen: b.imagen, estrellaDe: b.clave,
    insignia: `−${pct(b.desc)} <span>(${plata(b.ahorro)})</span>`,
    detalleTxt: `${b.ml} ml · ${esc(b.mejor.tienda)}`, extra: sellos(b),
    precio: plata(b.actual), debajo: `<s>${plata(b.mejor.lista)}</s>`,
  })));
  // Cambio desde la actualización anterior
  const gridCambios = (lst) => grilla(lst.map((b) => tarjeta({
    perf: b.perf, ml: b.ml, imagen: b.imagen, estrellaDe: b.clave,
    insignia: `${b.cambio < 0 ? '▼' : '▲'} ${pct(b.cambio)} <span>(${plata(Math.abs(b.actual - b.anterior))})</span>`,
    insigniaClase: b.cambio < 0 ? 'insignia--baja' : 'insignia--sube',
    detalleTxt: `${b.ml} ml · ${esc(b.mejor.tienda)}`,
    precio: plata(b.actual), debajo: `antes ${plata(b.anterior)}`,
  })));
  // Dónde conviene: el mismo frasco, la mayor diferencia entre tiendas
  const gridDonde = (lst) => grilla(lst.map((b) => tarjeta({
    perf: b.perf, ml: b.ml, imagen: b.imagen, estrellaDe: b.clave,
    insignia: `ahorrás ${plata(b.caro.final - b.actual)}`,
    detalleTxt: `${b.ml} ml · en ${esc(b.mejor.tienda)}`,
    precio: plata(b.actual), debajo: `${esc(b.caro.tienda)} ${plata(b.caro.final)}`,
  })));

  function verTodos(seccion, total) {
    if (total <= EN_INICIO) return '';
    return `<button class="ver-todos" data-todos="${seccion}">${est.todos[seccion] ? 'Ver menos' : `Ver los ${total}`}</button>`;
  }
  const recortar = (lst, seccion) => (est.todos[seccion] ? lst : lst.slice(0, EN_INICIO));

  /* ── Inicio: titular grande, oferta del día y filas que se deslizan ── */
  // Una fila de tarjetas que se desliza de costado; se mueve con las flechas (o con el dedo en el celular).
  const enRiel = (html) => html.replace('class="grilla"', 'class="grilla riel"');
  const flechas = () => `<span class="flechas">
      <button class="icono flecha" data-riel="-1" aria-label="Anteriores">${I.flecha}</button>
      <button class="icono flecha" data-riel="1" aria-label="Siguientes">${I.flecha}</button></span>`;
  function destacado(b) {
    if (!b) return '';
    return `<article class="destacado" data-abrir="${esc(b.perf.clave + SEP + b.ml)}" tabindex="0" role="button" aria-label="${esc(b.perf.marca + ' ' + b.perf.nombre)}">
      <div class="destacado__foto foto-fondo">${foto(b.imagen, false, true, porPerfume.get(b.perf.clave)?.imagen)}</div>
      <div class="destacado__info">
        <div class="destacado__etiqueta">La oferta más grande de hoy</div>
        <div class="fila__marca">${esc(b.perf.marca)}</div>
        <h2>${esc(nombreCorto(b.perf))} <span class="suave">${b.ml} ml</span></h2>
        <div class="destacado__desc">−${pct(b.desc)}</div>
        <div class="destacado__precio"><b>${plata(b.actual)}</b><s>${plata(b.mejor.lista)}</s></div>
        <p class="destacado__tienda">en ${esc(b.mejor.tienda)}${b.mejor.cuotas ? ` · ${b.mejor.cuotas} cuotas sin interés` : ''} · ahorrás ${plata(b.ahorro)}</p>
        <span class="boton boton--acento">Ver precios en todas las tiendas ${I.flecha}</span>
      </div>
    </article>`;
  }
  function titular(cantidad) {
    const quien = est.generos.length === 1 ? ({ Masculino: ' de hombre', Femenino: ' de mujer', Unisex: ' unisex' }[est.generos[0]] || '') : '';
    return `<h1 class="titular"><em>${nf.format(cantidad)}</em> perfumes${quien} en oferta hoy.</h1>
      <p class="bajada">El precio más bajo de cada uno, comparado en ${tiendasConDatos.length} tiendas.</p>`;
  }
  const tiraMarcas = () => `<section class="bloque"><div class="seccion-cabeza"><h2>Marcas</h2></div>
      <div class="marcas-tira">${marcas.map((m) => `<button data-ir-marca="${esc(m)}">${esc(m)}</button>`).join('')}</div></section>`;

  /* ══════════════ INICIO ══════════════ */
  function vistaInicio() {
    const q = est.q.trim();
    let cuerpo;
    if (q) {
      const lst = perfumes.filter((p) => pasaFiltros(p.perf, p.buscar)).sort((a, b) => a.perf.marca.localeCompare(b.perf.marca) || a.perf.nombre.localeCompare(b.perf.nombre));
      const ocultos = perfumes.filter((p) => pasaFiltros(p.perf, p.buscar, false)).length - lst.length;
      cuerpo = `<div class="seccion-cabeza"><h2>Resultados <span class="cuenta">${lst.length}</span></h2>${ocultos ? `<button class="ver-todos" data-todos-generos>Mostrar también los de mujer y unisex (${ocultos})</button>` : ''}</div>${gridPerfumes(lst.slice(0, est.limite))}${botonMas(lst.length)}`;
    } else {
      const deGenero = (lst) => lst.filter((b) => pasaGenero(b.perf));
      const bajaronG = deGenero(bajaron), subieronG = deGenero(subieron), ofertasG = deGenero(ofertas), dondeG = deGenero(dondeConviene);
      const cambios = est.cambios === 'bajaron' ? bajaronG : subieronG;
      const topOfertas = ofertasG.slice().sort((a, b) => b.desc - a.desc || b.ahorro - a.ahorro);
      const etiquetaGenero = est.generos.length ? `<span class="suave">${est.generos.join(' y ')}</span>` : '';
      const verOfertas = topOfertas.slice(1, 13);   // la primera ya está en grande arriba
      const secLista = `<section class="bloque">${miLista()}</section>`;
      const secCambios = `
        <section class="bloque">
          <div class="seccion-cabeza"><h2>Cambios desde la última actualización</h2>${etiquetaGenero}</div>
          ${bajaronG.length || subieronG.length ? `
            <div class="pestanas">
              <button class="pestana ${est.cambios === 'bajaron' ? 'activa activa--baja' : ''}" data-cambios="bajaron">${I.abajo} Bajaron <span class="cuenta">${bajaronG.length}</span></button>
              <button class="pestana ${est.cambios === 'subieron' ? 'activa activa--sube' : ''}" data-cambios="subieron">${I.arriba} Subieron <span class="cuenta">${subieronG.length}</span></button>
            </div>
            ${cambios.length ? gridCambios(recortar(cambios, est.cambios)) + verTodos(est.cambios, cambios.length) : `<p class="nota-suave">Nada ${est.cambios === 'bajaron' ? 'bajó' : 'subió'} desde la actualización anterior.</p>`}`
          : '<p class="nota-suave">Acá vas a ver qué bajó y qué subió cuando actualices los precios otro día.</p>'}
        </section>`;
      const secOfertas = `
        <section class="bloque">
          <div class="seccion-cabeza"><h2>Mejores ofertas de hoy ${etiquetaGenero}</h2><span class="seccion-cabeza__lado"><a class="ver-todos" href="#/descuentos">Ver las ${ofertasG.length} ${I.flecha}</a>${verOfertas.length ? flechas() : ''}</span></div>
          ${verOfertas.length ? enRiel(gridOfertas(verOfertas)) : topOfertas.length ? '' : '<p class="nota-suave">Hoy no hay ofertas en las marcas que seguís.</p>'}
        </section>`;
      const secDonde = dondeG.length ? `
        <section class="bloque">
          <div class="seccion-cabeza"><h2>Dónde conviene</h2><span class="seccion-cabeza__lado"><span class="suave ocultar-movil">El mismo frasco, con la mayor diferencia entre tiendas</span>${flechas()}</span></div>
          ${enRiel(gridDonde(dondeG.slice(0, 12)))}
        </section>` : '';
      const hayCambios = bajaronG.length || subieronG.length;
      // Lo que está vacío (Mi lista, Cambios) va al final, para que arriba haya perfumes
      cuerpo = destacado(topOfertas[0])
        + (lista.length ? secLista : '') + secOfertas + (hayCambios ? secCambios : '') + secDonde
        + tiraMarcas() + (lista.length ? '' : secLista) + (hayCambios ? '' : secCambios);
    }
    app.innerHTML = `
      <div class="portada">
        ${!q ? titular(ofertas.filter((b) => pasaGenero(b.perf)).length) : ''}
        ${buscador('¿Qué perfume buscás?', true)}
      </div>
      ${cuerpo}`;
  }

  function miLista() {
    const items = lista.map((x) => ({ x, b: porClave.get(x.clave), perf: (DATOS.perfumes.find((p) => x.clave.startsWith(p.clave + '::')) || null) })).filter((i) => i.perf);
    return `
      <div class="seccion-cabeza"><h2>Mi lista <span class="cuenta">${items.length || ''}</span></h2></div>
      <div class="tarjeta">${items.length ? items.map((i) => {
        const { x, b, perf } = i;
        const ml = x.clave.split('::')[1].split('|')[0];
        const abrir = porPerfume.get(perf.clave) ? `data-abrir="${esc(perf.clave + SEP + ml)}"` : '';
        return `
        <div class="item-lista" ${abrir}>
          ${nombreCelda(perf, ` <small>${ml} ml</small>`)}
          <div class="precio-celda">${b ? `<b>${plata(b.actual)}</b><small>${esc(b.mejor.tienda)}</small>` : '<span class="tenue">sin stock</span>'}</div>
          <div class="der num ocultar-movil">${b ? celdaCambio(b) : ''}</div>
          <button class="estrella" data-quitar="${esc(x.clave)}" title="Quitar de Mi lista" aria-label="Quitar de Mi lista">${I.x}</button>
        </div>`;
      }).join('') : `<div class="lista-vacia">${I.estrella(false)} Tocá la estrella de cualquier perfume para seguirlo acá.</div>`}</div>`;
  }

  /* ══════════════ PERFUMES ══════════════ */
  function vistaPerfumes() {
    const lst = perfumes.filter((p) => pasaFiltros(p.perf, p.buscar));
    if (est.ordenPerfumes === 'precio') lst.sort((a, b) => a.desde - b.desde);
    else lst.sort((a, b) => a.perf.marca.localeCompare(b.perf.marca) || a.perf.nombre.localeCompare(b.perf.nombre));
    const orden = `<select class="selector" data-ordenar="ordenPerfumes" aria-label="Ordenar">
      <option value="az" ${est.ordenPerfumes === 'az' ? 'selected' : ''}>A–Z</option>
      <option value="precio" ${est.ordenPerfumes === 'precio' ? 'selected' : ''}>Menor precio</option></select>`;
    app.innerHTML = `
      <div class="titulo"><h1>Perfumes</h1><span class="suave">${nf.format(lst.length)} con stock</span></div>
      ${buscador('Buscar perfume o marca')}${filtros(orden)}
      ${gridPerfumes(lst.slice(0, est.limite))}${botonMas(lst.length)}`;
  }

  /* ══════════════ DESCUENTOS ══════════════ */
  function vistaDescuentos() {
    const lst = ofertas.filter((b) => pasaFiltros(b.perf, textoDe(b.perf)));
    const ord = {
      desc: (a, b) => b.desc - a.desc || b.ahorro - a.ahorro,
      ahorro: (a, b) => b.ahorro - a.ahorro,
      precio: (a, b) => a.actual - b.actual,
    };
    lst.sort(ord[est.ordenOfertas] || ord.desc);
    const orden = `<select class="selector" data-ordenar="ordenOfertas" aria-label="Ordenar">
      <option value="desc" ${est.ordenOfertas === 'desc' ? 'selected' : ''}>Mayor descuento</option>
      <option value="ahorro" ${est.ordenOfertas === 'ahorro' ? 'selected' : ''}>Mayor ahorro en $</option>
      <option value="precio" ${est.ordenOfertas === 'precio' ? 'selected' : ''}>Menor precio</option></select>`;
    app.innerHTML = `
      <div class="titulo"><h1>Descuentos</h1><span class="suave">${nf.format(lst.length)} ofertas</span></div>
      ${buscador('Buscar en descuentos')}${filtros(orden)}
      ${lst.length ? gridOfertas(lst.slice(0, est.limite)) : '<div class="vacio"><b>No hay ofertas con esos filtros</b>Probá con otra marca o tocá “Limpiar”.</div>'}
      ${botonMas(lst.length)}`;
  }

  /* ── Panel del perfume (se abre encima de la página) ── */
  function hoja() {
    if (!est.abierta) return '';
    const [clavePerf, mlTxt] = est.abierta.split(SEP);
    const p = porPerfume.get(clavePerf);
    if (!p) return '';
    const elegido = est.ml || (mlTxt ? Number(mlTxt) : null) || (p.botellas.find((x) => x.ml === 100) || p.botellas[p.botellas.length - 1]).ml;
    const b = p.botellas.find((x) => x.ml === elegido) || p.botellas[0];
    const datos = [p.perf.genero, p.perf.concentracion].filter(Boolean).join(' · ');
    return `
      <div class="velo${est.entrando ? ' velo--entra' : ''}">
        <div class="hoja" role="dialog" aria-modal="true" aria-label="${esc(p.perf.nombre)}">
          <div class="hoja__asa" aria-hidden="true"></div>
          <button class="icono hoja__cerrar" data-cerrar aria-label="Cerrar">${I.x}</button>
          <div class="hoja__grid">
            <div class="hoja__foto foto-fondo">${foto(b.imagen, false, true, p.imagen)}</div>
            <div class="hoja__info">
              <div class="fila__marca">${esc(p.perf.marca)}</div>
              <h2>${esc(nombreCorto(p.perf))}</h2>
              <p class="hoja__datos">${datos ? `<span class="suave">${esc(datos)}</span> · ` : ''}<a class="abrir" href="https://www.fragrantica.es/buscar/?query=${encodeURIComponent(p.perf.marca + ' ' + p.perf.nombre)}" target="_blank" rel="noopener">Notas en Fragrantica ${I.externo}</a></p>
              ${detalle(p, b)}
            </div>
          </div>
          <div class="hoja__grafico">
            <h3>Mejor precio de ${b.ml} ml · últimos 6 meses</h3>
            ${grafico(b)}
            <p class="nota">${b.fechas.length < 2 ? 'Por ahora hay un solo día registrado. Cada actualización suma un punto.' :
              `Mínimo registrado <b class="num">${plata(b.minHist)}</b>${b.prom30 ? ` · Promedio 30 días <b class="num">${plata(b.prom30)}</b>` : ''}`}</p>
          </div>
        </div>
      </div>`;
  }

  // Si una tienda publica el mismo frasco dos veces (ej. una "Promo"), se muestra la más barata.
  const unaPorTienda = (pubs) => Object.values(pubs.reduce((m, x) => { if (!m[x.tienda] || x.final < m[x.tienda].final) m[x.tienda] = x; return m; }, {})).sort((x, y) => x.final - y.final);

  /* ── Detalle: tamaños, precio en cada tienda y botón Seguir ── */
  function detalle(p, b) {
    const seguido = enLista(b.clave);
    const tamanos = [...p.botellas.map((o) => ({ ml: o.ml, o })), ...p.agotados.map((ml) => ({ ml, o: null }))].sort((x, y) => x.ml - y.ml);
    let resumen = '';
    if (b.caro && b.caro.final > b.actual) resumen = `En <b>${esc(b.mejor.tienda)}</b> ahorrás <b class="num">${plata(b.caro.final - b.actual)}</b> frente a ${esc(b.caro.tienda)} en el frasco de ${b.ml} ml.`;
    else if (b.ahorro > 0) resumen = `En <b>${esc(b.mejor.tienda)}</b> ahorrás <b class="num">${plata(b.ahorro)}</b> sobre el precio de lista en el frasco de ${b.ml} ml.`;
    return `
      <div class="otras">${tamanos.map(({ ml, o }) => (o
        ? `<button class="chip ${o === b ? 'activo' : ''}" data-ml="${ml}">${ml} ml <span class="cuenta">${plata(o.actual)}</span></button>`
        : `<span class="chip chip--agotado" title="Sin stock en ninguna tienda">${ml} ml</span>`)).join('')}</div>
      ${resumen ? `<p class="resumen-ahorro">${resumen}</p>` : ''}
      <div class="pubs">${unaPorTienda(b.pubs).map((x, i) => {
        const d = descuento(x);
        return `<div class="pub">
          <span class="pub__tienda">${esc(x.tienda)}${i === 0 && unaPorTienda(b.pubs).length > 1 ? ' <span class="sello sello--acento">mejor precio</span>' : ''}<small>${x.cuotas ? `${x.cuotas} cuotas sin interés` : ''}</small></span>
          <span class="precio-celda"><b>${plata(x.final)}</b>${d ? `<small><s>${plata(x.lista)}</s> <span class="baja">−${pct(d)}</span></small>` : ''}</span>
          <a class="abrir" href="${esc(x.link)}" target="_blank" rel="noopener">Ver en tienda ${I.externo}</a></div>`;
      }).join('')}</div>
      ${b.setBarato ? `<p class="aviso-set">Ojo: hay un <b>set de ${b.ml} ml</b> más barato, a <b class="num">${plata(b.setBarato.final)}</b> en ${esc(b.setBarato.tienda)}. <a class="abrir" href="${esc(b.setBarato.link)}" target="_blank" rel="noopener">Ver set ${I.externo}</a></p>` : ''}
      <div class="acciones-detalle">
        <button class="boton ${seguido ? '' : 'boton--acento'}" data-estrella="${esc(b.clave)}">${I.estrella(seguido)} ${seguido ? 'En Mi lista' : 'Seguir'}</button>
      </div>`;
  }

  /* ── Gráfico: el mejor precio de cada día (una sola línea) ── */
  // En pantallas grandes el gráfico ocupa todo el ancho del panel; en el celular, menos.
  const medidasGrafico = () => (window.innerWidth > 760 ? { W: 1000, H: 210 } : { W: 520, H: 200 });
  function grafico(b) {
    const fechas = b.fechas, vals = fechas.map((f) => b.serie[f]).filter((v) => v != null);
    if (!vals.length) return '';
    const { W, H } = medidasGrafico(), iz = 66, de = 8, ar = 10, ab = 22;
    const desde = restarDias(HOY, 183), t0 = dia(desde).getTime(), t1 = dia(HOY).getTime();
    let min = Math.min(...vals), max = Math.max(...vals);
    if (max - min < max * 0.04) { min *= 0.96; max *= 1.04; }
    const pad = (max - min) * 0.1; min -= pad; max += pad;
    const X = (d) => iz + ((dia(d).getTime() - t0) / (t1 - t0)) * (W - iz - de);
    const Y = (v) => ar + (1 - (v - min) / (max - min)) * (H - ar - ab);
    let svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Mejor precio de los últimos 6 meses">`;
    for (let i = 0; i <= 2; i++) { const v = min + ((max - min) * i) / 2; svg += `<line class="rejilla" x1="${iz}" x2="${W - de}" y1="${Y(v)}" y2="${Y(v)}"/><text x="${iz - 8}" y="${Y(v) + 3.5}" text-anchor="end">${plata(v)}</text>`; }
    const m = dia(desde); m.setDate(1); m.setMonth(m.getMonth() + 1);
    while (m.getTime() <= t1) { const d = m.toISOString().slice(0, 10); svg += `<text x="${X(d)}" y="${H - 5}" text-anchor="middle">${m.toLocaleDateString('es-AR', { month: 'short' }).replace('.', '')}</text>`; m.setMonth(m.getMonth() + 1); }
    let tramo = [];
    const cerrar = () => {
      if (tramo.length > 1) {
        const pts = tramo.map(([d, v]) => `${X(d).toFixed(1)},${Y(v).toFixed(1)}`);
        svg += `<polygon fill="var(--acento-suave)" points="${X(tramo[0][0]).toFixed(1)},${H - ab} ${pts.join(' ')} ${X(tramo[tramo.length - 1][0]).toFixed(1)},${H - ab}"/>`;
        svg += `<polyline fill="none" stroke="var(--acento)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" points="${pts.join(' ')}"/>`;
      } else if (tramo.length === 1) svg += `<circle cx="${X(tramo[0][0]).toFixed(1)}" cy="${Y(tramo[0][1]).toFixed(1)}" r="3.5" fill="var(--acento)"/>`;
      tramo = [];
    };
    fechas.forEach((d) => { const v = b.serie[d]; if (v == null) cerrar(); else tramo.push([d, v]); });
    cerrar();
    svg += `<line class="guia" x1="0" x2="0" y1="${ar}" y2="${H - ab}" stroke="currentColor" stroke-opacity=".3" visibility="hidden"/>`;
    svg += `<rect class="zona" x="${iz}" y="0" width="${W - iz - de}" height="${H - ab}" fill="transparent"/></svg>`;
    return `<div class="grafico" data-clave="${esc(b.clave)}">${svg}<div class="grafico__tip" hidden></div></div>`;
  }
  function activarGraficos() {
    document.querySelectorAll('.grafico').forEach((caja) => {
      const b = porClave.get(caja.dataset.clave);
      const svg = caja.querySelector('svg'), tip = caja.querySelector('.grafico__tip'), guia = svg.querySelector('.guia'), zona = svg.querySelector('.zona');
      const { W } = medidasGrafico(), iz = 66, de = 8, t0 = dia(restarDias(HOY, 183)).getTime(), t1 = dia(HOY).getTime();
      zona.addEventListener('mousemove', (e) => {
        const r = svg.getBoundingClientRect();
        const t = t0 + ((((e.clientX - r.left) / r.width) * W - iz) / (W - iz - de)) * (t1 - t0);
        const d = b.fechas.reduce((a, c) => (Math.abs(dia(c) - t) < Math.abs(dia(a) - t) ? c : a));
        const x = iz + ((dia(d) - t0) / (t1 - t0)) * (W - iz - de);
        guia.setAttribute('x1', x); guia.setAttribute('x2', x); guia.setAttribute('visibility', 'visible');
        tip.hidden = false;
        tip.innerHTML = `<b>${fechaCorta(d)}</b><span class="num">${b.serie[d] != null ? plata(b.serie[d]) : 'sin stock'}</span>`;
        tip.style.left = Math.max(0, Math.min((x / W) * r.width + 12, r.width - tip.offsetWidth)) + 'px';
      });
      zona.addEventListener('mouseleave', () => { tip.hidden = true; guia.setAttribute('visibility', 'hidden'); });
    });
  }

  function activarRieles() {
    document.querySelectorAll('.riel').forEach((riel) => {
      const [atras, adelante] = riel.closest('.bloque').querySelectorAll('[data-riel]');
      if (!atras) return;
      const marcar = () => {
        atras.disabled = riel.scrollLeft <= 2;
        adelante.disabled = riel.scrollLeft + riel.clientWidth >= riel.scrollWidth - 2;
      };
      riel.addEventListener('scroll', marcar, { passive: true });
      marcar();
    });
  }

  /* ── Navegación ──────────────────────────────────────── */
  let rutaAnterior = null;
  const ruta = () => (location.hash.replace(/^#\/?/, '').split(/[/?]/)[0] || 'inicio');
  function dibujar() {
    const r = ruta();
    if (r !== rutaAnterior) { est.limite = POR_PAGINA; est.abierta = null; est.ml = null; est.q = ''; est.todos = {}; window.scrollTo(0, 0); }
    rutaAnterior = r;
    document.querySelectorAll('.nav a').forEach((a) => a.classList.toggle('activo', a.dataset.ruta === r));
    const enfocado = document.activeElement && document.activeElement.id === 'buscar';
    const cursor = enfocado ? document.activeElement.selectionStart : 0;
    if (r === 'perfumes') vistaPerfumes();
    else if (r === 'descuentos') vistaDescuentos();
    else vistaInicio();
    app.insertAdjacentHTML('beforeend', hoja());
    est.entrando = false; est.fotoInicial = null;
    document.body.classList.toggle('con-hoja', !!est.abierta);
    if (enfocado && $('#buscar')) { $('#buscar').focus(); $('#buscar').setSelectionRange(cursor, cursor); }
    activarGraficos();
    activarRieles();
    document.querySelectorAll('.hoja__foto img[data-grande], .destacado__foto img[data-grande]').forEach((g) => {
      const url = g.dataset.grande, pre = new Image();
      pre.src = url;
      pre.decode().then(() => { grandesListas.add(url); if (g.isConnected) g.src = url; }).catch(() => {});
    });
  }
  window.addEventListener('hashchange', dibujar);

  /* ── Clics, teclas y campos ──────────────────────────── */
  // El frasco de la tarjeta "crece" hasta el panel al abrir, y vuelve a su lugar al cerrar
  // (View Transitions; los navegadores que no lo tienen simplemente cambian sin animación).
  const conMovimiento = !!document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  const enPantalla = (el) => { const r = el.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; };
  function transicion(cambiar, alTerminar) {
    if (!conMovimiento) { cambiar(); if (alTerminar) alTerminar(); return; }
    document.documentElement.classList.add('vt');
    const t = document.startViewTransition(async () => {
      cambiar();
      const img = $('.hoja__foto img');
      if (img && !img.complete) await Promise.race([img.decode().catch(() => {}), new Promise((r) => setTimeout(r, 120))]);
    });
    t.ready.catch(() => {});   // si la pestaña se oculta en medio, el navegador cancela la animación: no pasa nada
    t.finished.finally(() => { document.documentElement.classList.remove('vt'); if (alTerminar) alTerminar(); });
  }
  function abrirHoja(clave, desde) {
    const img = desde && desde.querySelector('.carta__foto img, .miniatura img, .destacado__foto img');
    if (img && conMovimiento) img.style.viewTransitionName = 'frasco';
    if (img && img.complete && img.naturalWidth) est.fotoInicial = img.currentSrc;
    transicion(() => { est.abierta = clave; est.ml = null; est.entrando = !conMovimiento; dibujar(); });
  }
  function cerrarHoja() {
    const antes = est.abierta;
    let destino = null;
    transicion(() => {
      est.abierta = null; est.ml = null; dibujar();
      const carta = antes && [...app.querySelectorAll('[data-abrir]')].find((x) => x.dataset.abrir === antes);
      destino = carta && carta.querySelector('.carta__foto img, .miniatura img');
      if (destino && enPantalla(destino)) destino.style.viewTransitionName = 'frasco';
    }, () => { if (destino) destino.style.viewTransitionName = ''; });
  }
  app.addEventListener('click', (e) => {
    if (e.target.classList.contains('velo') || e.target.closest('[data-cerrar]')) { cerrarHoja(); return; }
    const t = e.target.closest('button, a, input, select, label, [data-abrir]');
    if (!t || /^(INPUT|A|SELECT|LABEL)$/.test(t.tagName)) return;
    const d = t.dataset;
    if (d.estrella) { alternarLista(d.estrella); dibujar(); return; }
    if (d.quitar) { alternarLista(d.quitar); dibujar(); return; }
    if (d.ml) { est.ml = Number(d.ml); dibujar(); return; }
    if (d.cambios) { est.cambios = d.cambios; dibujar(); return; }
    if (d.todos) { est.todos[d.todos] = !est.todos[d.todos]; dibujar(); return; }
    if (d.grupo) { est[d.grupo] = est[d.grupo].includes(d.valor) ? est[d.grupo].filter((x) => x !== d.valor) : est[d.grupo].concat(d.valor); est.limite = POR_PAGINA; guardarFiltros(); dibujar(); return; }
    if ('limpiar' in d) { est.marcas = []; est.generos = GENEROS_POR_DEFECTO.slice(); guardarFiltros(); dibujar(); return; }
    if ('todosGeneros' in d) { est.generos = []; guardarFiltros(); dibujar(); return; }
    if (d.riel) {
      const riel = t.closest('.bloque').querySelector('.riel');
      riel.scrollBy({ left: Number(d.riel) * riel.clientWidth * 0.9, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
      return;
    }
    if ('mas' in d) { est.limite += POR_PAGINA; dibujar(); return; }
    if (d.irMarca) { est.marcas = [d.irMarca]; guardarFiltros(); location.hash = '#/perfumes'; return; }
    if (d.abrir) abrirHoja(d.abrir, t);
  });
  // Enter sobre una tarjeta la abre (para usar con teclado).
  app.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.dataset.abrir) abrirHoja(e.target.dataset.abrir, e.target); });

  // En el celular, el panel se cierra arrastrándolo hacia abajo (como en el iPhone).
  let arrastre = null;
  app.addEventListener('touchstart', (e) => {
    const hojaEl = e.target.closest('.hoja');
    if (!hojaEl || innerWidth > 560 || hojaEl.parentNode.scrollTop > 0 || e.target.closest('.grafico')) return;
    arrastre = { y0: e.touches[0].clientY, x0: e.touches[0].clientX, t0: Date.now(), dy: 0, hojaEl, activo: false };
  }, { passive: true });
  app.addEventListener('touchmove', (e) => {
    if (!arrastre) return;
    const dy = e.touches[0].clientY - arrastre.y0, dx = e.touches[0].clientX - arrastre.x0;
    if (!arrastre.activo) {
      if (Math.abs(dy) < 8 && Math.abs(dx) < 8) return;
      if (dy < 0 || Math.abs(dx) > Math.abs(dy)) { arrastre = null; return; }
      arrastre.activo = true;
      arrastre.t0 = Date.now(); arrastre.y0 = e.touches[0].clientY;
      arrastre.hojaEl.style.transition = 'none';
    }
    e.preventDefault();
    arrastre.dy = Math.max(0, e.touches[0].clientY - arrastre.y0);
    arrastre.hojaEl.style.transform = `translateY(${arrastre.dy}px)`;
  }, { passive: false });
  const soltar = () => {
    const a = arrastre; arrastre = null;
    if (!a || !a.activo) return;
    const velocidad = a.dy / Math.max(1, Date.now() - a.t0);
    a.hojaEl.style.transition = 'transform .3s var(--curva)';
    if (a.dy > 120 || velocidad > 0.5) {
      a.hojaEl.style.transform = 'translateY(100%)';
      a.hojaEl.parentNode.style.transition = 'opacity .3s var(--curva)';
      a.hojaEl.parentNode.style.opacity = '0';
      setTimeout(() => { est.abierta = null; est.ml = null; dibujar(); }, 280);
    } else a.hojaEl.style.transform = '';
  };
  app.addEventListener('touchend', soltar);
  app.addEventListener('touchcancel', soltar);
  app.addEventListener('change', (e) => {
    const d = e.target.dataset;
    if (d.ordenar) { est[d.ordenar] = e.target.value; guardarFiltros(); dibujar(); }
  });
  let espera;
  app.addEventListener('input', (e) => {
    if (e.target.id !== 'buscar') return;
    clearTimeout(espera);
    espera = setTimeout(() => { est.q = e.target.value; est.limite = POR_PAGINA; est.abierta = null; dibujar(); }, 120);
  });
  document.addEventListener('keydown', (e) => {
    const escribiendo = /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
    if (e.key === '/' && !escribiendo && $('#buscar')) { e.preventDefault(); $('#buscar').focus(); }
    if (e.key === 'Escape') {
      const b = $('#buscar');
      if (b && document.activeElement === b && b.value) { b.value = ''; est.q = ''; dibujar(); }
      else if (est.abierta) cerrarHoja();
      else if (escribiendo) document.activeElement.blur();
      $('#estado').open = false;
    }
  });
  document.addEventListener('click', (e) => { if (!e.target.closest('#estado')) $('#estado').open = false; });

  /* ── Arranque ────────────────────────────────────────── */
  dibujarEstado();
  dibujarTema();
  if (!botellas.length) app.innerHTML = '<div class="vacio"><b>Todavía no hay precios</b>' + (location.protocol === 'file:' ? 'Hacé doble clic en “Actualizar precios.command” para traerlos.' : 'Volvé a intentar más tarde.') + '</div>';
  else dibujar();
})();
