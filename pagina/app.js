/* ─────────────────────────────────────────────────────────────
   FRAGANZA — la página
   Lee window.DATOS (lo arma actualizar.py en datos.js).
   Pantallas: Inicio (#/), listado con tres pestañas (#/perfumes, #/descuentos,
   #/bajaron), la ficha de cada perfume (#/perfume/<clave>/<ml>) y Perfumerías (#/perfumerias).
   Solo se muestran BOTELLAS con stock. Los sets aparecen únicamente
   como aviso cuando están más baratos que la botella del mismo tamaño.
   Mi lista y los filtros se guardan en este navegador.
   ───────────────────────────────────────────────────────────── */
(function () {
  'use strict';

  const DATOS = window.DATOS || { perfumes: [], tiendas: {} };
  const POR_PAGINA = 50;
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

  // De qué tienda tomar la foto: primero las que suben fotos prolijas (fondo blanco, el frasco solo);
  // al final las que a veces suben la caja, el neceser de regalo ("regalo por compra") o fotos de otro producto.
  // Se usa la foto aunque esa tienda hoy no tenga stock: la foto del frasco sigue sirviendo.
  const PREFERIDAS_FOTO = ['Rouge', 'Beauty24', 'Juleriaque', 'Fiorani', 'Farmacia del Pueblo', 'Shop Gallery', 'La Franco',
    'Raffe', 'Ruiz y Roca', 'Farmacity', 'Simplicity', 'Get The Look', 'Lymage', 'El Balcón', 'Pigmento', 'Farmalife', 'QPoint', 'Edition Privée'];
  const rangoFoto = (t) => { const i = PREFERIDAS_FOTO.indexOf(t); return i < 0 ? 99 : i; };
  // Cómo se elige la foto de un tamaño, en este orden:
  //   1. que la publicación no sea una edición especial (Holiday, Navidad, edición limitada, collector...),
  //      porque esas suelen mostrar la caja de regalo;
  //   2. que la tienda no use esa misma foto para otros tamaños (Rouge pone la foto del de 60 ml también en el
  //      de 100 ml: es una foto genérica, no la del frasco de ese tamaño);
  //   3. la tienda (PREFERIDAS_FOTO);
  //   4. que tenga stock.
  const EDICION_ESPECIAL = /holiday|navidad|xmas|edici[oó]n limitada|limited|collector|regalo|gift/i;
  const mejorFoto = (pubs, todas) => {
    // La misma foto a veces se sube con otro número pero el mismo nombre de archivo ("ll8238200c_1.jpg" en 60 y 100 ml)
    const archivo = (u) => u.split('?')[0].split('/').pop();
    const tamanosDeFoto = {};
    (todas || pubs).forEach((x) => { if (x.imagen) (tamanosDeFoto[x.tienda + ' ' + archivo(x.imagen)] ||= new Set()).add(x.ml); });
    const puntaje = (x) => [EDICION_ESPECIAL.test(x.titulo) ? 1 : 0, (tamanosDeFoto[x.tienda + ' ' + archivo(x.imagen)] || new Set()).size > 1 ? 1 : 0, rangoFoto(x.tienda), x.disponible ? 0 : 1];
    const comparar = (a, b) => { const pa = puntaje(a), pb = puntaje(b); for (let i = 0; i < pa.length; i++) if (pa[i] !== pb[i]) return pa[i] - pb[i]; return 0; };
    return (pubs.filter((x) => x.imagen).sort(comparar)[0] || {}).imagen;
  };
  // El tamaño "estándar" de un perfume: el más cercano a 100 ml (si empatan, el más grande; ej. Le Male 75/125 → 125).
  // La botella se diseña para ese tamaño; las de 50 ml o menos suelen ser versiones achicadas.
  const porEstandar = (a, b) => Math.abs(a.ml - 100) - Math.abs(b.ml - 100) || b.ml - a.ml;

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
        imagen: mejorFoto(pubs, perf.pubs.filter((x) => x.presentacion === 'Botella')) || perf.imagen,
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
      imagen: (propias.slice().sort(porEstandar).find((b) => b.imagen) || {}).imagen || perf.imagen,   // foto del tamaño estándar
      buscar: sinAcentos(`${perf.marca} ${perf.nombre} ${abreviar(perf.concentracion)}`),
    });
  });
  const porClave = new Map(botellas.map((b) => [b.clave, b]));
  const porPerfume = new Map(perfumes.map((p) => [p.perf.clave, p]));
  const marcas = [...new Set(perfumes.map((p) => p.perf.marca))].sort((a, b) => a.localeCompare(b));
  const tiendasConDatos = [...new Set(botellas.flatMap((b) => b.pubs.map((x) => x.tienda)))];

  /* ── Estado ──────────────────────────────────────────── */
  // Por defecto se ven solo los perfumes de hombre (los de mujer, si marcás esa casilla).
  const GENEROS_POR_DEFECTO = ['Masculino'];
  const g = memoria.leer('filtros3', {});
  const est = {
    q: '',
    marcas: g.marcas || [],
    generos: g.generos || GENEROS_POR_DEFECTO.slice(),
    tamanos: g.tamanos || [],   // filtro de tamaño del listado (ej. [100])
    precioMin: g.precioMin || null,   // filtro de precio del listado (null = sin límite)
    precioMax: g.precioMax || null,
    orden: g.orden || {},   // cómo ordenaste cada pestaña del listado
    limite: POR_PAGINA,
    filtrosAbiertos: false,   // en el celular, si se ven los filtros
    todasLasTiendas: false,   // en la ficha, si se ven todas las perfumerías o solo las 3 más baratas
    rango: 'todo',            // en la ficha, cuánto tiempo muestra el gráfico
  };
  const guardarFiltros = () => memoria.escribir('filtros3', { marcas: est.marcas, generos: est.generos, tamanos: est.tamanos, precioMin: est.precioMin, precioMax: est.precioMax, orden: est.orden });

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
  // Al cambiar de tema, los colores se funden de uno al otro (si el navegador lo permite y no pediste menos movimiento)
  $('#boton-tema').onclick = () => {
    const sig = temaActual() === 'light' ? 'dark' : 'light';
    const cambiar = () => {
      document.documentElement.dataset.theme = sig;
      try { localStorage.setItem('fraganza.tema2', sig); } catch (e) { /* */ }
      dibujarTema();
    };
    if (document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      document.documentElement.classList.add('cambiando-tema');
      const t = document.startViewTransition(cambiar);
      t.ready.catch(() => {});
      t.finished.finally(() => document.documentElement.classList.remove('cambiando-tema'));
    } else cambiar();
  };

  /* ── Piezas comunes ──────────────────────────────────── */
  /* ── Fotos ─────────────────────────────────────────────── */
  // Pide a la tienda la foto en alta resolución (VTEX: /ids/123-400-400/ ; Tiendanube: -480-0)
  const fotoGrande = (url) => (url || '').replace(/\/ids\/(\d+)-400-400\//, '/ids/$1-1000-1000/').replace('-480-0.', '-1024-1024.');
  const grandesListas = new Set();
  // Versión al doble para las tarjetas: la tarjeta mide ~290 px, la foto se agranda para encuadrar el frasco
  // y las pantallas Retina tienen el doble de puntos, así que la de 400 se veía borrosa (sobre todo con zoom).
  // Si la tienda no tiene la grande, se usa la de 400 (está en src).
  const fotoDoble = (url) => (url || '').replace(/\/ids\/(\d+)-400-400\//, '/ids/$1-800-800/').replace('-480-0.', '-1024-1024.');

  /* ── Equilibrar el tamaño de los frascos ──
     Cada tienda saca la foto con distinto margen blanco: en unas el frasco ocupa toda la foto y en otras
     queda chiquito en el medio. Al cargar cada foto se mide (en una copia de 64 px) dónde está el frasco,
     y se agranda y centra para que todos ocupen más o menos lo mismo. La foto original no se toca.
     Las medidas se guardan en el navegador para no repetir la cuenta. */
  const LLENO = 0.86;   // qué parte del recuadro ocupa el frasco (0.86 = 86 %)
  const ajustes = memoria.leer('ajustes2', {});
  let esperaAjustes;
  function medir(img) {
    const iw = img.naturalWidth, ih = img.naturalHeight;
    if (!iw || !ih) return 0;
    const N = 64, s = N / Math.max(iw, ih), w = Math.max(1, Math.round(iw * s)), h = Math.max(1, Math.round(ih * s));
    const c = medir.lienzo || (medir.lienzo = document.createElement('canvas'));
    c.width = w; c.height = h;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    let d;
    try { d = ctx.getImageData(0, 0, w, h).data; } catch (e) { return 0; }   // la tienda no deja leer la foto: queda como está
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (d[i + 3] < 24 || (d[i] > 243 && d[i + 1] > 243 && d[i + 2] > 243)) continue;   // transparente o casi blanco = fondo
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
    }
    if (x1 < 0) return 0;
    const r = (v) => Math.round(v * 1000) / 1000;
    return [r(x0 / w), r(y0 / h), r((x1 + 1) / w), r((y1 + 1) / h), r(iw / ih)];
  }
  // Cuánto agrandar y correr la foto dentro de un recuadro de bw × bh
  function encuadre(a, bw, bh) {
    if (!a) return '';
    const s0 = Math.min(bw / a[4], bh / 1), rw = a[4] * s0, rh = s0, ox = (bw - rw) / 2, oy = (bh - rh) / 2;
    const L = ox + a[0] * rw, T = oy + a[1] * rh, R = ox + a[2] * rw, B = oy + a[3] * rh;
    if ((R - L) / bw > 0.97 && (B - T) / bh > 0.97) return '';   // foto sin margen (ej. una foto de ambiente): se deja igual
    const k = Math.max(0.8, Math.min(LLENO * bw / (R - L), LLENO * bh / (B - T), 2.6));
    if (Math.abs(k - 1) < 0.03) return '';
    const tx = (bw / 2 - (L + R) / 2) / bw * 100, ty = (bh / 2 - (T + B) / 2) / bh * 100;
    return `scale(${k.toFixed(3)}) translate(${tx.toFixed(2)}%, ${ty.toFixed(2)}%)`;
  }
  // La misma foto en otro tamaño (la chica de la tarjeta y la grande de la ficha) comparte la medida
  const claveFoto = (u) => u.replace(/\/ids\/(\d+)-\d+-\d+\//, '/ids/$1/').replace(/-\d+-\d+\.(webp|jpe?g|png)/, '.$1');
  // Para medir se pide una copia chica aparte (así la foto que se ve nunca queda bloqueada)
  const copiaParaMedir = (u) => (/\/ids\/\d+-\d+-\d+\//.test(u) ? u.replace(/\/ids\/(\d+)-\d+-\d+\//, '/ids/$1-120-120/')
    : /-\d+-\d+\.(webp|jpe?g|png)/.test(u) ? u.replace(/-\d+-\d+\.(webp|jpe?g|png)/, '-240-0.$1')
    : u + (u.includes('?') ? '&' : '?') + 'fz=1');
  // Se mide apenas la tarjeta se dibuja (en paralelo con la foto grande), y la foto se muestra recién
  // cuando ya sabemos cómo encuadrarla: así nunca se ve "chica y después grande".
  const midiendo = new Map();   // clave → funciones a llamar cuando termine la medida
  function medirFoto(url, alTerminar) {
    const clave = claveFoto(url);
    if (clave in ajustes) { if (alTerminar) alTerminar(); return; }
    if (midiendo.has(clave)) { if (alTerminar) midiendo.get(clave).push(alTerminar); return; }
    midiendo.set(clave, alTerminar ? [alTerminar] : []);
    const m = new Image();
    m.crossOrigin = 'anonymous';
    const listo = (a) => {
      ajustes[clave] = a;
      const avisar = midiendo.get(clave); midiendo.delete(clave);
      avisar.forEach((f) => f());
      clearTimeout(esperaAjustes);
      esperaAjustes = setTimeout(() => memoria.escribir('ajustes2', ajustes), 1500);
    };
    m.onload = () => listo(medir(m));
    m.onerror = () => listo(0);
    m.src = copiaParaMedir(url);
  }
  function encuadrar(img) {
    const a = ajustes[claveFoto(img.currentSrc || img.src)];
    if (a !== undefined && img.clientWidth && img.clientHeight) img.style.transform = encuadre(a, img.clientWidth, img.clientHeight);
    img.classList.remove('sin-medir');
  }
  window.fzFoto = function (img) {
    img.parentNode.classList.add('foto-ok');
    if (!img.classList.contains('sin-medir')) { encuadrar(img); return; }
    // Por las dudas: si la medida tarda más de 1,5 s, la foto aparece igual
    const reserva = setTimeout(() => img.classList.remove('sin-medir'), 1500);
    medirFoto(img.currentSrc || img.src, () => { clearTimeout(reserva); encuadrar(img); });
  };

  function foto(url, perezosa = true, grande = false, respaldo = '', nitida = false) {
    if (!url) url = respaldo;
    if (!url) return '';
    // La foto grande arranca con la chica (que ya está cargada) y se cambia cuando llega la de alta resolución.
    if (grande && grandesListas.has(fotoGrande(url))) url = fotoGrande(url);   // ya la bajamos antes: directo la grande
    const g = grande && fotoGrande(url) !== url ? ` data-grande="${esc(fotoGrande(url))}"` : '';
    const doble = nitida && !grande && fotoDoble(url) !== url ? ` srcset="${esc(fotoDoble(url))}"` : '';
    const r = (respaldo && respaldo !== url ? `data-respaldo="${esc(respaldo)}"` : '') + g + doble;
    // Si ya la medimos antes, el encuadre va desde el principio (así no "salta" al redibujar)
    const medida = claveFoto(url) in ajustes;
    const t = medida ? encuadre(ajustes[claveFoto(url)], 1, 1) : '';
    if (!medida) medirFoto(url);   // se empieza a medir ya, mientras carga la foto
    // si la foto falla, prueba la foto principal del perfume; si también falla, no muestra nada
    return `<img src="${esc(url)}"${medida ? '' : ' class="sin-medir"'} ${r} alt="" ${perezosa ? 'loading="lazy"' : ''}${t ? ` style="transform:${t}"` : ''} onload="fzFoto(this)" onerror="if(this.srcset&&!this.dataset.sinDoble){this.dataset.sinDoble=1;this.removeAttribute('srcset')}else if(this.dataset.respaldo){this.removeAttribute('srcset');this.src=this.dataset.respaldo;delete this.dataset.respaldo}else{this.remove()}">`;
  }

  const miniatura = (url) => `<span class="miniatura foto-fondo">${foto(url)}</span>`;
  const nombreCelda = (perf, extra = '') => `<div class="fila__nombre">${miniatura(porPerfume.get(perf.clave)?.imagen)}<div class="fila__texto"><div class="fila__marca">${esc(perf.marca)}</div><div class="fila__perfume">${esc(nombreCorto(perf))}${extra}</div></div></div>`;
  // Solo se muestran las bajas de precio (lo que sube no interesa)
  const celdaCambio = (b) => (b.cambio == null || b.cambio > -0.005 ? '<span class="tenue">—</span>' : `<span class="baja">▼ ${pct(b.cambio)}</span>`);
  function sellos(b) {
    const s = [];
    if (b.enMinimo) s.push('<span class="sello sello--acento" title="El precio más bajo que registró Fraganza">mínimo</span>');
    if (b.setBarato) s.push(`<span class="sello sello--gris" title="Hay un set de ${b.ml} ml a ${plata(b.setBarato.final)} en ${esc(b.setBarato.tienda)}">set más barato</span>`);
    return s.length ? `<span class="senales">${s.join('')}</span>` : '';
  }
  // Los perfumes sin género informado se muestran siempre.
  const pasaGenero = (perf) => !est.generos.length || !perf.genero || est.generos.includes(perf.genero);
  // En el inicio la búsqueda no usa el filtro de marcas (ese filtro solo se ve en el listado).
  const pasaFiltros = (perf, texto, conGenero = true, conMarcas = true) => {
    const q = sinAcentos(est.q).trim().split(/\s+/).filter(Boolean);
    return q.every((w) => texto.includes(w)) && (!conMarcas || (!est.marcas.length || est.marcas.includes(perf.marca))) && (!conGenero || pasaGenero(perf));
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
  // El buscador muestra resultados recién al tocar "Buscar" (o Enter), como en AlPerfume
  const buscador = (placeholder, grande) => `<form class="buscador ${grande ? 'buscador--grande' : ''}" role="search" data-buscar>${I.lupa}<input id="buscar" type="search" placeholder="${placeholder}" autocomplete="off" aria-label="Buscar perfume" value="${esc(est.q)}"><button type="submit" class="boton boton--acento buscador__boton">Buscar</button></form>`;

  /* ── Tarjetas (cuadrados con foto grande) ────────────── */
  const SEP = '@@';   // separa perfume y tamaño en data-abrir
  function tarjeta({ perf, ml, imagen, insignia, insigniaClase, estrellaDe, detalleTxt, extra, precio, debajo, pie }) {
    return `<article class="carta" data-abrir="${esc(perf.clave + SEP + (ml || ''))}" tabindex="0" role="link" aria-label="${esc(perf.marca + ' ' + perf.nombre)}">
      <div class="carta__foto foto-fondo">
        ${foto(imagen, true, false, porPerfume.get(perf.clave)?.imagen, true)}
        ${insignia ? `<span class="insignia ${insigniaClase || ''}">${insignia}</span>` : ''}
        ${estrellaDe ? `<button class="estrella carta__estrella ${enLista(estrellaDe) ? 'on' : ''}" data-estrella="${esc(estrellaDe)}" aria-label="${enLista(estrellaDe) ? 'Quitar de' : 'Agregar a'} Mi lista">${I.estrella(enLista(estrellaDe))}</button>` : ''}
      </div>
      <div class="carta__cuerpo">
        <div class="fila__marca">${esc(perf.marca)}</div>
        <h3 class="carta__nombre">${esc(nombreCorto(perf))}</h3>
        <div class="carta__detalle">${detalleTxt}</div>
        ${extra || ''}
        <div class="carta__precio"><b>${precio}</b>${debajo ? `<small>${debajo}</small>` : ''}</div>
        ${pie || ''}
      </div>
    </article>`;
  }
  const grilla = (cartas) => `<div class="grilla">${cartas.join('')}</div>`;
  const sinResultados = '<div class="vacio"><b>No encontramos ese perfume</b>Probá con otra palabra o sacá algún filtro.</div>';
  const tamanosDe = (p) => `${p.botellas.map((b) => b.ml).join(' · ')} ml`;

  /* ── Una tarjeta por PERFUME (no una por cada publicación de cada tienda) ──
     Cada vista elige qué tamaño mostrar de ese perfume:
       todos     → el más barato ("Desde")
       descuento → el tamaño con más descuento
       bajaron   → el tamaño que más bajó desde la actualización anterior */
  function itemsDe(ver, lst = perfumes, tamanos = []) {
    return lst.map((p) => {
      let c = tamanos.length ? p.botellas.filter((b) => tamanos.includes(b.ml)) : p.botellas;
      if (ver === 'descuento') c = c.filter((b) => b.desc > 0);
      if (ver === 'bajaron') c = c.filter((b) => b.cambio != null && b.cambio < -0.005);
      if (!c.length) return null;
      const rep = c.reduce((a, b) => {
        if (ver === 'descuento') return b.desc > a.desc || (b.desc === a.desc && b.ahorro > a.ahorro) ? b : a;
        if (ver === 'bajaron') return b.cambio < a.cambio ? b : a;
        return b.actual < a.actual ? b : a;
      });
      return { p, rep };
    }).filter(Boolean);
  }
  function cartaItem({ p, rep }, ver) {
    if (ver === 'todos') return tarjeta({
      perf: p.perf, imagen: p.imagen,
      insignia: p.maxDesc ? `hasta −${pct(p.maxDesc)}` : '',
      detalleTxt: tamanosDe(p),
      precio: `<span class="tenue desde">Desde</span> ${plata(p.desde)}`, pie: beneficiosCarta(rep.mejor),
    });
    if (ver === 'descuento') return tarjeta({
      perf: p.perf, ml: rep.ml, imagen: p.imagen, estrellaDe: rep.clave,
      insignia: `−${pct(rep.desc)} <span>(${plata(rep.ahorro)})</span>`,
      detalleTxt: `${rep.ml} ml · ${esc(rep.mejor.tienda)}`,
      extra: sellos(rep),
      precio: plata(rep.actual), debajo: `<s>${plata(rep.mejor.lista)}</s>`, pie: beneficiosCarta(rep.mejor),
    });
    return tarjeta({
      perf: p.perf, ml: rep.ml, imagen: p.imagen, estrellaDe: rep.clave,
      insignia: `▼ ${pct(rep.cambio)} <span>(${plata(rep.anterior - rep.actual)})</span>`, insigniaClase: 'insignia--baja',
      detalleTxt: `<span class="carta__linea--baja">Bajó ${cuandoBajo()}</span> · ${rep.ml} ml · ${esc(rep.mejor.tienda)}`,
      precio: plata(rep.actual), debajo: `antes ${plata(rep.anterior)}`, pie: beneficiosCarta(rep.mejor),
    });
  }
  const gridItems = (items, ver) => (items.length ? grilla(items.map((i) => cartaItem(i, ver))) : sinResultados);
  const gridPerfumes = (lst) => gridItems(itemsDe('todos', lst), 'todos');

  /* ── Formas de ordenar (las mismas que AlPerfume) ── */
  const ORDENES = {
    bajaPct: ['Mayor baja en %', (a, b) => (a.rep.cambio || 0) - (b.rep.cambio || 0)],
    bajaPesos: ['Mayor baja en $', (a, b) => ((b.rep.anterior || b.rep.actual) - b.rep.actual) - ((a.rep.anterior || a.rep.actual) - a.rep.actual)],
    desc: ['Mayor descuento', (a, b) => (b.rep.desc - a.rep.desc) || (b.p.maxDesc - a.p.maxDesc) || (b.rep.ahorro - a.rep.ahorro)],
    ahorro: ['Mayor ahorro en $', (a, b) => b.rep.ahorro - a.rep.ahorro],
    precio: ['Precio: menor a mayor', (a, b) => a.rep.actual - b.rep.actual],
    precioMayor: ['Precio: mayor a menor', (a, b) => b.rep.actual - a.rep.actual],
    porMl: ['Menor precio por ml', (a, b) => porMlDe(a) - porMlDe(b)],
    az: ['Marca (A–Z)', (a, b) => a.p.perf.marca.localeCompare(b.p.perf.marca) || a.p.perf.nombre.localeCompare(b.p.perf.nombre)],
  };
  const porMlDe = ({ p, rep }, ver) => (rep === p.botellas.reduce((a, b) => (b.actual < a.actual ? b : a)) ? Math.min(...p.botellas.map((b) => b.actual / b.ml)) : rep.actual / rep.ml);
  const ORDENES_DE = {
    todos: ['az', 'precio', 'precioMayor', 'porMl', 'desc'],
    descuento: ['desc', 'ahorro', 'precio', 'precioMayor', 'porMl', 'az'],
    bajaron: ['bajaPct', 'bajaPesos', 'desc', 'precio', 'precioMayor', 'porMl', 'az'],
  };
  const ordenDe = (ver) => (ORDENES_DE[ver].includes(est.orden[ver]) ? est.orden[ver] : ORDENES_DE[ver][0]);

  // "ayer" si la actualización anterior fue ayer; si no, la fecha (ej. "el 3 dic")
  const FECHA_ANTERIOR = todasLasFechas.length > 1 ? todasLasFechas[todasLasFechas.length - 2] : null;
  const desdeCuando = () => (!FECHA_ANTERIOR ? 'la última actualización' : FECHA_ANTERIOR === restarDias(HOY, 1) ? 'ayer' : `el ${fechaCorta(FECHA_ANTERIOR)}`);
  // "hoy" cuando se compara con ayer (lo normal); si no, "desde el 3 dic"
  const cuandoBajo = () => (desdeCuando() === 'ayer' ? 'hoy' : `desde ${desdeCuando()}`);

  /* ══════════════ INICIO (como AlPerfume): buscador grande arriba, lo que bajó y las ofertas de hoy ══════════════ */
  const EN_INICIO = 8;
  function vistaInicio() {
    const q = est.q.trim();
    const deGenero = perfumes.filter((p) => pasaGenero(p.perf));
    let cuerpo;
    if (q) {
      const lst = perfumes.filter((p) => pasaFiltros(p.perf, p.buscar, true, false)).sort((a, b) => a.perf.marca.localeCompare(b.perf.marca) || a.perf.nombre.localeCompare(b.perf.nombre));
      const ocultos = perfumes.filter((p) => pasaFiltros(p.perf, p.buscar, false, false)).length - lst.length;
      cuerpo = `<section class="bloque"><div class="seccion-cabeza"><div><h2>Resultados para “${esc(q)}”</h2><p class="seccion-bajada">${lst.length} ${lst.length === 1 ? 'perfume' : 'perfumes'}</p></div>
        ${ocultos ? `<button class="ver-todos" data-todos-generos>Mostrar también los de mujer y unisex (${ocultos})</button>` : ''}</div>
        ${gridPerfumes(lst.slice(0, est.limite))}${botonMas(lst.length)}</section>`;
    } else {
      const bajaronI = itemsDe('bajaron', deGenero).sort(ORDENES.bajaPct[1]);
      const ofertasI = itemsDe('descuento', deGenero).sort(ORDENES.desc[1]);
      const secBajaron = bajaronI.length ? `<section class="bloque">
          <div class="seccion-cabeza"><div><h2>Bajaron ${cuandoBajo()}</h2><p class="seccion-bajada">Los perfumes que más bajaron de precio desde ${desdeCuando()}.</p></div>
            <a class="ver-todos" href="#/bajaron">Ver todos los que bajaron ${I.flecha}</a></div>
          ${gridItems(bajaronI.slice(0, EN_INICIO), 'bajaron')}</section>` : '';
      const secOfertas = ofertasI.length ? `<section class="bloque">
          <div class="seccion-cabeza"><div><h2>Ofertas de hoy</h2><p class="seccion-bajada">Los descuentos más grandes, con el precio más bajo entre todas las tiendas.</p></div>
            <a class="ver-todos" href="#/descuentos">Ver todas las ofertas ${I.flecha}</a></div>
          ${gridItems(ofertasI.slice(0, EN_INICIO), 'descuento')}</section>` : '';
      cuerpo = secBajaron + secOfertas + (lista.length ? `<section class="bloque">${miLista()}</section>` : '');
    }
    app.innerHTML = `
      <section class="hero">
        ${buscador('', true)}
        <div class="accesos">
          <a class="acceso" href="#/perfumes"><b>Explorar perfumes</b>${I.flecha}</a>
          <a class="acceso" href="#/descuentos"><b>Ver todos los descuentos</b>${I.flecha}</a>
        </div>
      </section>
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

  /* ══════════════ LISTADO (como AlPerfume): filtros a la izquierda, perfumes a la derecha ══════════════ */
  const VISTAS = {
    todos: { ruta: 'perfumes', titulo: 'Todos los perfumes', pestana: 'Todos', vacio: 'No encontramos ese perfume' },
    descuento: { ruta: 'descuentos', titulo: 'Descuentos de hoy', pestana: 'En descuento', vacio: 'No hay descuentos con esos filtros' },
    bajaron: { ruta: 'bajaron', titulo: 'Bajaron de precio', pestana: 'Bajaron de precio', vacio: 'Nada bajó con esos filtros' },
  };
  const GENEROS = ['Masculino', 'Femenino', 'Unisex'];
  const TAMANOS = [...new Set(botellas.map((b) => b.ml))].filter((ml) => botellas.filter((b) => b.ml === ml).length >= 5).sort((a, b) => a - b);
  const cuantosFiltros = () => est.marcas.length + est.tamanos.length + (est.precioMin || est.precioMax ? 1 : 0) + (est.generos.join() !== GENEROS_POR_DEFECTO.join() ? 1 : 0);

  /* ── Filtro de precio: un slider con dos puntas y los casilleros "Desde" / "Hasta" (como Perfumetto) ── */
  const PASO_PRECIO = 5000;
  const PRECIO_TOPE = Math.ceil(Math.max(0, ...botellas.map((b) => b.actual)) / 50000) * 50000 || 1000000;
  const enRangoDePrecio = (it) => (!est.precioMin || it.rep.actual >= est.precioMin) && (!est.precioMax || it.rep.actual <= est.precioMax);
  function filtroPrecio() {
    const min = est.precioMin || 0, max = est.precioMax || PRECIO_TOPE;
    return `<div class="rango-precio" style="--desde:${(min / PRECIO_TOPE) * 100}%;--hasta:${(max / PRECIO_TOPE) * 100}%">
        <div class="rango-precio__pista">
          <input type="range" min="0" max="${PRECIO_TOPE}" step="${PASO_PRECIO}" value="${min}" data-precio="min" aria-label="Precio mínimo">
          <input type="range" min="0" max="${PRECIO_TOPE}" step="${PASO_PRECIO}" value="${max}" data-precio="max" aria-label="Precio máximo">
        </div>
        <div class="rango-precio__campos">
          <label><span>Desde</span><input type="text" inputmode="numeric" data-precio-campo="min" value="${plata(min)}"></label>
          <label><span>Hasta</span><input type="text" inputmode="numeric" data-precio-campo="max" value="${plata(max)}"></label>
        </div>
      </div>`;
  }

  function lateral(ver, cuentas) {
    const caja = (grupo, v, etiqueta, act) => `<label class="casilla"><input type="checkbox" data-grupo="${grupo}" data-valor="${esc(v)}" ${act ? 'checked' : ''}><span>${esc(etiqueta)}</span></label>`;
    const grupo = (titulo, cuerpo, abierto = true) => `<details class="filtro" ${abierto ? 'open' : ''}><summary>${titulo}</summary><div class="filtro__cuerpo">${cuerpo}</div></details>`;
    return `<aside class="lateral ${est.filtrosAbiertos ? 'abierto' : ''}" aria-label="Filtros">
      ${grupo('Mostrar', Object.entries(VISTAS).map(([v, x]) => `<a class="opcion ${v === ver ? 'activa' : ''}" href="#/${x.ruta}">${x.pestana}<span class="cuenta">${nf.format(cuentas[v])}</span></a>`).join(''))}
      ${grupo('Género', GENEROS.map((x) => caja('generos', x, x, est.generos.includes(x))).join(''))}
      ${grupo('Precio', filtroPrecio())}
      ${grupo(`Marca${est.marcas.length ? ` <span class="cuenta">${est.marcas.length}</span>` : ''}`, `<div class="filtro__lista">${marcas.map((m) => caja('marcas', m, m, est.marcas.includes(m))).join('')}</div>`)}
      ${grupo(`Tamaño${est.tamanos.length ? ` <span class="cuenta">${est.tamanos.length}</span>` : ''}`, `<div class="filtro__chips">${TAMANOS.map((ml) => `<button class="chip ${est.tamanos.includes(ml) ? 'activo' : ''}" data-grupo="tamanos" data-valor="${ml}">${ml} ml</button>`).join('')}</div>`, est.tamanos.length > 0)}
    </aside>`;
  }

  function vistaListado(ver) {
    const base = perfumes.filter((p) => pasaFiltros(p.perf, p.buscar));
    const cuentas = Object.fromEntries(Object.keys(VISTAS).map((v) => [v, itemsDe(v, base, est.tamanos).filter(enRangoDePrecio).length]));
    const items = itemsDe(ver, base, est.tamanos).filter(enRangoDePrecio).sort(ORDENES[ordenDe(ver)][1]);
    const orden = `<label class="ordenar"><span>Ordenar por</span><select class="selector" data-ordenar="${ver}">
      ${ORDENES_DE[ver].map((k) => `<option value="${k}" ${ordenDe(ver) === k ? 'selected' : ''}>${ORDENES[k][0]}</option>`).join('')}</select></label>`;
    // Los filtros que están puestos, como pastillas que se sacan con la ✕
    const activos = [
      ...(est.q.trim() ? [`<button class="pastilla" data-borrar-busqueda>“${esc(est.q.trim())}” ${I.x}</button>`] : []),
      ...(est.generos.join() !== GENEROS_POR_DEFECTO.join() ? est.generos.map((x) => `<button class="pastilla" data-grupo="generos" data-valor="${esc(x)}">${esc(x)} ${I.x}</button>`) : []),
      ...est.marcas.map((m) => `<button class="pastilla" data-grupo="marcas" data-valor="${esc(m)}">${esc(m)} ${I.x}</button>`),
      ...est.tamanos.map((ml) => `<button class="pastilla" data-grupo="tamanos" data-valor="${ml}">${ml} ml ${I.x}</button>`),
      ...(est.precioMin || est.precioMax ? [`<button class="pastilla" data-borrar-precio>${plata(est.precioMin || 0)} – ${plata(est.precioMax || PRECIO_TOPE)} ${I.x}</button>`] : []),
    ];
    app.innerHTML = `
      <div class="titulo"><h1>${VISTAS[ver].titulo}</h1></div>
      <div class="listado">
        ${lateral(ver, cuentas)}
        <div class="listado__principal">
          ${buscador('Buscar perfume o marca')}
          <div class="listado__barra">
            <button class="boton solo-movil-flex" data-abrir-filtros>Filtros${cuantosFiltros() ? ` (${cuantosFiltros()})` : ''}</button>
            <span class="listado__cuenta">${nf.format(items.length)} ${items.length === 1 ? 'perfume' : 'perfumes'}</span>
            ${orden}
          </div>
          ${activos.length ? `<div class="activos">${activos.join('')}<button class="limpiar" data-limpiar>Borrar todo</button></div>` : ''}
          ${items.length ? gridItems(items.slice(0, est.limite), ver) : `<div class="vacio"><b>${VISTAS[ver].vacio}</b>Probá con otra palabra o sacá algún filtro.</div>`}
          ${botonMas(items.length)}
        </div>
      </div>`;
  }

  /* ══════════════ FICHA DEL PERFUME (página propia, con su link) ══════════════ */
  // La "línea" de un perfume: su nombre sin la concentración. Ej.: Sauvage EDT, Sauvage EDP y Sauvage Elixir → "Sauvage".
  const CONCENTRACION = /\b(eau de (parfum|toilette|cologne)|extrait de parfum|le parfum|parfum|elixir|intense|absolu|edp|edt|edc)\b/gi;
  function lineaDe(perf) {
    const pal = perf.nombre.replace(CONCENTRACION, ' ').replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
    if (!pal.length) return '';
    const marcaPal = sinAcentos(perf.marca).split(/\s+/);
    // Palabras que solas no alcanzan para nombrar una línea ("Le", "The", "Boss"...): se suma la siguiente
    const corta = (w) => { const s = sinAcentos(w).replace(/[^a-z0-9]/g, ''); return s.length <= 2 || ['the', 'eau', 'pour', 'acqua'].includes(s) || marcaPal.includes(s); };
    let n = 1;
    while (n < pal.length && n < 3 && corta(pal[n - 1])) n++;
    return pal.slice(0, n).join(' ');
  }
  const claveLinea = (perf) => sinAcentos(lineaDe(perf));

  // Si una tienda publica el mismo frasco dos veces (ej. una "Promo"), se muestra la más barata.
  const unaPorTienda = (pubs) => Object.values(pubs.reduce((m, x) => { if (!m[x.tienda] || x.final < m[x.tienda].final) m[x.tienda] = x; return m; }, {})).sort((x, y) => x.final - y.final);
  const porMl = (precio, ml) => `$ ${nf.format(Math.round(precio / ml))} el ml`;

  const unir = (lst) => (lst.length < 2 ? lst.join('') : `${lst.slice(0, -1).join(', ')} y ${lst[lst.length - 1]}`);
  // Datos de cada perfumería que se cargan a mano en perfumerias.js (envío gratis, página de beneficios)
  const INFO = window.PERFUMERIAS || {};
  const envioGratisDesde = (tienda) => (INFO[tienda] && INFO[tienda].envioGratis) || null;
  // "12 cuotas sin interés · Envío gratis" (envío gratis si el precio llega al mínimo de esa tienda)
  function beneficiosDe(x) {
    const e = envioGratisDesde(x.tienda);
    const partes = [x.cuotas ? `${x.cuotas} cuotas sin interés` : '', e && x.final >= e ? 'Envío gratis' : ''].filter(Boolean);
    return partes.length ? `<small class="pub__cuotas">${partes.join(' · ')}</small>` : '';
  }
  // En las tarjetas: "18 cuotas sin interés" y "Envío gratis" en verde, debajo del precio
  function beneficiosCarta(x) {
    const e = envioGratisDesde(x.tienda);
    const partes = [x.cuotas ? `${x.cuotas} cuotas sin interés` : '', e && x.final >= e ? 'Envío gratis' : ''].filter(Boolean);
    return partes.length ? `<div class="carta__benef">${partes.join(' · ')}</div>` : '';
  }
  const botonTienda = (x, verde) => `<a class="boton ir-tienda ${verde ? 'ir-tienda--mejor' : ''}" href="${esc(x.link)}" target="_blank" rel="noopener">Ir a ${esc(x.tienda)} ${I.flecha}</a>`;
  // Sets en stock de un perfume (una por tienda, la más barata), del más barato al más caro
  const setsDe = (p) => unaPorTienda(p.perf.pubs.filter((x) => x.presentacion === 'Set' && x.disponible));

  // Botones de tamaño (y "Set" a la derecha del todo, si hay sets en stock)
  function tamanos(p, elegido, haySets) {
    const t = [...p.botellas.map((o) => ({ ml: o.ml, o })), ...p.agotados.map((ml) => ({ ml, o: null }))].sort((x, y) => x.ml - y.ml);
    return `<div class="otras tamanos">${t.map(({ ml, o }) => (o
      ? `<button class="chip ${ml === elegido ? 'activo' : ''}" data-ml="${ml}">${ml} ml</button>`
      : `<span class="chip chip--agotado" title="Sin stock en ninguna tienda">${ml} ml</span>`)).join('')}
      ${haySets ? `<button class="chip ${elegido === 'set' ? 'activo' : ''}" data-ml="set">Set</button>` : ''}</div>`;
  }

  const EN_FICHA = 3;   // cuántas perfumerías se ven de entrada (el resto, con "Ver otras")
  function detalle(p, b) {
    const tiendas = unaPorTienda(b.pubs);
    // "mejor precio" para todas las tiendas que empatan en el precio más bajo (si alguna otra es más cara)
    const minimo = tiendas[0].final;
    const hayMasCaras = tiendas.some((x) => x.final > minimo + 1);
    const mejores = hayMasCaras ? tiendas.filter((x) => x.final <= minimo + 1) : [];
    let resumen = '';
    if (hayMasCaras) resumen = `En ${unir(mejores.map((x) => esc(x.tienda)))} ahorrás ${plata(tiendas[tiendas.length - 1].final - minimo)} frente a ${esc(tiendas[tiendas.length - 1].tienda)} en el frasco de ${b.ml} ml.`;
    else if (b.ahorro > 0) resumen = `Ahorrás ${plata(b.ahorro)} sobre el precio de lista en el frasco de ${b.ml} ml.`;
    const fila = (x) => {
      const mejor = mejores.includes(x);
      return `<div class="pub ${mejor ? 'pub--mejor' : ''}">
          <div class="pub__tienda"><b>${esc(x.tienda)}</b>${mejor ? ' <span class="sello sello--verde">mejor precio</span>' : ''}
            ${beneficiosDe(x)}</div>
          <div class="pub__precio">${descuento(x) ? `<s>${plata(x.lista)}</s>` : ''}<b>${plata(x.final)}</b><small>${porMl(x.final, b.ml)}</small></div>
          ${botonTienda(x, mejor)}</div>`;
    };
    // De entrada se ven las 3 más baratas (y todas las que empatan en el mejor precio)
    const deEntrada = Math.max(EN_FICHA, mejores.length);
    const visibles = est.todasLasTiendas ? tiendas : tiendas.slice(0, deEntrada);
    const resto = tiendas.slice(deEntrada);
    const alMismo = resto.filter((x) => x.final <= minimo + 1).length;
    return `
      ${resumen ? `<p class="ficha__resumen">${resumen}</p>` : ''}
      <div class="pubs pubs--tarjetas">${visibles.map(fila).join('')}</div>
      ${resto.length ? `<button class="ver-otras" data-todas-tiendas>${est.todasLasTiendas ? 'Ver menos perfumerías' : `Ver otras ${resto.length} ${resto.length === 1 ? 'perfumería' : 'perfumerías'}${alMismo ? ` (${alMismo} al mismo precio)` : ''}`} <span class="ver-otras__flecha ${est.todasLasTiendas ? 'arriba' : ''}">${I.flecha}</span></button>` : ''}
      ${b.setBarato ? `<p class="aviso-set">Ojo: hay un <b>set de ${b.ml} ml</b> más barato, a <b class="num">${plata(b.setBarato.final)}</b> en ${esc(b.setBarato.tienda)}. Lo ves en <b>Set</b>, arriba.</p>` : ''}
      <p class="ficha__aviso">La compra se hace en la tienda. Confirmá ahí el precio y el tamaño antes de pagar.</p>`;
  }

  // Lista de sets: foto, tienda, precio y el nombre que le pone cada tienda
  function detalleSets(sets) {
    return `<div class="pubs pubs--tarjetas">${sets.map((x) => `
      <div class="pub pub--set">
        <span class="pub__mini foto-fondo">${foto(x.imagen)}</span>
        <div class="pub__tienda"><b>${esc(x.tienda)}</b> <span class="sello sello--gris">set</span>
          <small class="pub__titulo">${esc(x.titulo)}</small>
          ${beneficiosDe(x)}</div>
        <div class="pub__precio">${descuento(x) ? `<s>${plata(x.lista)}</s>` : ''}<b>${plata(x.final)}</b></div>
        ${botonTienda(x, false)}</div>`).join('')}</div>
      <p class="ficha__aviso">La compra se hace en la tienda. Confirmá ahí qué trae el set antes de pagar.</p>`;
  }

  const RANGOS = { 30: '30 días', 90: '90 días', todo: 'Todo' };
  function vistaFicha(clave, mlTxt) {
    const p = porPerfume.get(clave);
    if (!p) {
      app.innerHTML = `<div class="vacio"><b>No encontramos ese perfume</b>Puede que ya no tenga stock en ninguna tienda. <a class="abrir" href="#/">Volver al inicio</a></div>`;
      return;
    }
    const sets = setsDe(p);
    const verSets = mlTxt === 'set' && sets.length > 0;
    const pedido = Number(mlTxt) || null;
    const b = p.botellas.find((x) => x.ml === pedido) || p.botellas.slice().sort(porEstandar)[0];
    const seguido = enLista(b.clave);
    const datos = [p.perf.genero, p.perf.concentracion].filter(Boolean).join(' · ');
    const linea = lineaDe(p.perf), kLinea = claveLinea(p.perf);
    const deLinea = perfumes.filter((o) => o !== p && o.perf.marca === p.perf.marca && claveLinea(o.perf) === kLinea);
    const deMarca = perfumes.filter((o) => o !== p && o.perf.marca === p.perf.marca && !deLinea.includes(o) && pasaGenero(o.perf))
      .sort((x, y) => y.maxDesc - x.maxDesc || x.desde - y.desde);
    document.title = `${nombreCorto(p.perf)} · ${p.perf.marca} · fraganza`;
    app.innerHTML = `
      <div class="ficha">
        <nav class="migas" aria-label="Estás en"><a href="#/">Inicio</a> › <button data-ir-marca="${esc(p.perf.marca)}">${esc(p.perf.marca)}</button> › <span>${esc(nombreCorto(p.perf))}</span></nav>
        <div class="ficha__grid">
          <div class="ficha__izq">
            <div class="hoja__foto foto-fondo">${verSets ? foto(sets[0].imagen, false, true, p.imagen) : foto(b.imagen, false, true, p.imagen)}</div>
            <button class="boton ficha__seguir ${seguido ? 'activo' : ''}" data-estrella="${esc(b.clave)}">${I.estrella(seguido)} ${seguido ? `En Mi lista (${b.ml} ml)` : 'Seguir este perfume'}</button>
            <p class="ficha__datos">${datos ? `${esc(datos)} · ` : ''}<a class="abrir" href="https://www.fragrantica.es/buscar/?query=${encodeURIComponent(p.perf.marca + ' ' + p.perf.nombre)}" target="_blank" rel="noopener">Notas en Fragrantica ${I.externo}</a></p>
          </div>
          <div class="ficha__der">
            <button class="fila__marca marca-enlace" data-ir-marca="${esc(p.perf.marca)}">${esc(p.perf.marca)}</button>
            <h1>${esc(nombreCorto(p.perf))}</h1>
            ${tamanos(p, verSets ? 'set' : b.ml, sets.length > 0)}
            ${verSets ? detalleSets(sets) : detalle(p, b)}
          </div>
        </div>
        ${verSets ? '' : `<section class="historial">
          <div class="historial__cabeza">
            <div><h2>Historial de precios · ${b.ml} ml</h2>
              <p>${b.fechas.length < 2 ? 'Por ahora hay un solo día registrado. Cada actualización suma un punto.' : `${plata(b.minHist)} es el precio más bajo que registramos.${b.prom30 ? ` Promedio de 30 días: ${plata(b.prom30)}.` : ''}`}</p></div>
            <div class="pestanas">${Object.entries(RANGOS).map(([k, v]) => `<button class="pestana ${String(est.rango) === k ? 'activa' : ''}" data-rango="${k}">${v}</button>`).join('')}</div>
          </div>
          ${grafico(b)}
        </section>`}
        ${deLinea.length ? `<section class="bloque"><div class="seccion-cabeza"><h2>Otras versiones</h2></div>${gridPerfumes(deLinea.slice(0, 10)).replace('class="grilla"', 'class="grilla grilla--5"')}</section>` : ''}
        ${deMarca.length ? `<section class="bloque"><div class="seccion-cabeza"><h2>Más de ${esc(p.perf.marca)}</h2>
          ${deMarca.length > 10 ? `<button class="ver-todos" data-ir-marca="${esc(p.perf.marca)}">Ver los ${deMarca.length} ${I.flecha}</button>` : ''}</div>${gridPerfumes(deMarca.slice(0, 10)).replace('class="grilla"', 'class="grilla grilla--5"')}</section>` : ''}
      </div>`;
  }

  /* ══════════════ PERFUMERÍAS: cada tienda, con su envío gratis y sus beneficios ══════════════ */
  function vistaPerfumerias() {
    const estado = DATOS.tiendas || {};
    const lst = Object.keys(estado).map((t) => {
      const conStock = perfumes.filter((p) => p.botellas.some((b) => b.pubs.some((x) => x.tienda === t)));
      const pubs = botellas.flatMap((b) => b.pubs.filter((x) => x.tienda === t));
      const web = pubs.length ? new URL(pubs[0].link).origin : null;
      const cuotas = Math.max(0, ...pubs.map((x) => x.cuotas || 0));
      const masBarata = botellas.filter((b) => b.pubs.length > 1 && b.mejor.tienda === t).length;
      return { t, n: conStock.length, web, cuotas, masBarata, info: INFO[t] || {}, ok: estado[t].ok, momento: estado[t].momento };
    }).sort((a, b) => b.n - a.n);
    app.innerHTML = `
      <div class="titulo"><h1>Perfumerías</h1><span class="suave">${lst.length} tiendas comparadas</span></div>
      <p class="bajada-chica">Fraganza compara los precios de estas perfumerías. El envío gratis es el monto mínimo de compra de cada tienda y puede cambiar: confirmalo en la tienda antes de pagar.</p>
      <div class="tiendas">${lst.map((x) => `
        <article class="tienda">
          <div class="tienda__cabeza"><h3>${esc(x.t)}</h3><span class="punto ${x.ok ? '' : 'punto--mal'}" title="${x.ok ? 'Consultada ' + (x.momento ? cuando(x.momento) : '') : 'Falló la última consulta'}"></span></div>
          <p class="tienda__dato">${nf.format(x.n)} perfumes con stock${x.masBarata ? ` · la más barata en ${nf.format(x.masBarata)} frascos` : ''}</p>
          ${x.info.envioGratis ? `<p class="tienda__envio">Envío gratis desde ${plata(x.info.envioGratis)}</p>` : '<p class="tienda__dato tenue">Envío gratis: sin datos</p>'}
          ${x.cuotas ? `<p class="tienda__dato">Hasta ${x.cuotas} cuotas sin interés</p>` : ''}
          <div class="tienda__enlaces">
            ${x.web ? `<a class="abrir" href="${esc(x.web)}" target="_blank" rel="noopener">Ir a la tienda ${I.externo}</a>` : ''}
            ${x.info.beneficios ? `<a class="abrir" href="${esc(x.info.beneficios)}" target="_blank" rel="noopener">Ver beneficios ${I.externo}</a>` : ''}
          </div>
        </article>`).join('')}</div>`;
  }

  /* ── Gráfico: el mejor precio de cada día (una sola línea) ── */
  // En pantallas grandes el gráfico ocupa todo el ancho de la ficha; en el celular, menos.
  const medidasGrafico = () => (window.innerWidth > 760 ? { W: 1000, H: 210 } : { W: 520, H: 200 });
  // Desde cuándo muestra el gráfico: 30 o 90 días, o "todo" (desde el primer día registrado, mínimo un mes)
  function desdeGrafico(b) {
    if (est.rango !== 'todo') return restarDias(HOY, Number(est.rango));
    const primero = b.fechas[0] || HOY;
    return primero < restarDias(HOY, 30) ? primero : restarDias(HOY, 30);
  }
  function grafico(b) {
    const desde = desdeGrafico(b);
    const fechas = b.fechas.filter((f) => f >= desde), vals = fechas.map((f) => b.serie[f]).filter((v) => v != null);
    if (!vals.length) return '';
    const { W, H } = medidasGrafico(), iz = 66, de = 8, ar = 10, ab = 22;
    const t0 = dia(desde).getTime(), t1 = dia(HOY).getTime();
    let min = Math.min(...vals), max = Math.max(...vals);
    if (max - min < max * 0.04) { min *= 0.96; max *= 1.04; }
    const pad = (max - min) * 0.1; min -= pad; max += pad;
    const X = (d) => iz + ((dia(d).getTime() - t0) / (t1 - t0)) * (W - iz - de);
    const Y = (v) => ar + (1 - (v - min) / (max - min)) * (H - ar - ab);
    let svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Mejor precio de cada día">`;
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
      const { W } = medidasGrafico(), iz = 66, de = 8, t1 = dia(HOY).getTime(), desde = desdeGrafico(b), t0 = dia(desde).getTime();
      const fechasR = b.fechas.filter((f) => f >= desde);
      zona.addEventListener('mousemove', (e) => {
        const r = svg.getBoundingClientRect();
        const t = t0 + ((((e.clientX - r.left) / r.width) * W - iz) / (W - iz - de)) * (t1 - t0);
        if (!fechasR.length) return;
        const d = fechasR.reduce((a, c) => (Math.abs(dia(c) - t) < Math.abs(dia(a) - t) ? c : a));
        const x = iz + ((dia(d) - t0) / (t1 - t0)) * (W - iz - de);
        guia.setAttribute('x1', x); guia.setAttribute('x2', x); guia.setAttribute('visibility', 'visible');
        tip.hidden = false;
        tip.innerHTML = `<b>${fechaCorta(d)}</b><span class="num">${b.serie[d] != null ? plata(b.serie[d]) : 'sin stock'}</span>`;
        tip.style.left = Math.max(0, Math.min((x / W) * r.width + 12, r.width - tip.offsetWidth)) + 'px';
      });
      zona.addEventListener('mouseleave', () => { tip.hidden = true; guia.setAttribute('visibility', 'hidden'); });
    });
  }

  /* ── Navegación ──────────────────────────────────────── */
  // Direcciones: #/ (inicio) · #/perfumes · #/descuentos · #/bajaron · #/perfume/<clave>/<ml> · #/perfumerias
  const partes = () => location.hash.replace(/^#\/?/, '').split('/');
  const ruta = () => (partes()[0].split('?')[0] || 'inicio');
  const linkFicha = (clave, ml) => `#/perfume/${encodeURIComponent(clave)}${ml ? '/' + ml : ''}`;
  const TITULO = document.title;
  let rutaAnterior = null, fichaAnterior = null, hashDibujado = null;
  const recuerdos = {};   // al volver de una ficha: dónde estabas, cuántos mostrabas y qué buscabas
  function dibujar() {
    const r = ruta(), h = location.hash || '#/';
    const clave = r === 'perfume' ? decodeURIComponent(partes()[1] || '') : null;
    const cambio = r !== rutaAnterior || clave !== fichaAnterior;
    let irA = null;
    if (cambio) {
      const m = r !== 'perfume' && rutaAnterior === 'perfume' ? recuerdos[h] : null;
      est.limite = m ? m.limite : POR_PAGINA;
      est.q = m ? m.q : '';
      irA = m ? m.y : 0;
    }
    rutaAnterior = r; fichaAnterior = clave; hashDibujado = location.hash;
    const activa = r === 'bajaron' ? 'descuentos' : r;
    document.querySelectorAll('.nav a').forEach((a) => a.classList.toggle('activo', a.dataset.ruta === activa));
    document.title = TITULO;
    if (r === 'perfume') vistaFicha(clave, partes()[2]);
    else if (r === 'perfumes') vistaListado('todos');
    else if (r === 'descuentos') vistaListado('descuento');
    else if (r === 'bajaron') vistaListado('bajaron');
    else if (r === 'perfumerias') vistaPerfumerias();
    else vistaInicio();
    if (irA != null) window.scrollTo(0, irA);
    activarGraficos();
    document.querySelectorAll('.hoja__foto img[data-grande]').forEach((g) => {
      const url = g.dataset.grande, pre = new Image();
      pre.src = url;
      pre.decode().then(() => { grandesListas.add(url); if (g.isConnected) g.src = url; }).catch(() => {});
    });
  }

  let pasosAdentro = 0;   // cuántas fichas abriste desde la página (para que Esc sepa adónde volver)
  function abrirFicha(valor) {
    const [clave, ml] = valor.split(SEP);
    if (ruta() !== 'perfume') recuerdos[location.hash || '#/'] = { y: scrollY, limite: est.limite, q: est.q };
    est.todasLasTiendas = false;
    pasosAdentro++;
    location.hash = linkFicha(clave, ml);
  }
  function volver() {
    if (pasosAdentro > 0) history.back();
    else location.hash = '#/';
  }
  window.addEventListener('hashchange', () => {
    if (location.hash === hashDibujado) return;   // ya está dibujado (lo cambió la propia página)
    if (rutaAnterior === 'perfume' && ruta() !== 'perfume') pasosAdentro = Math.max(0, pasosAdentro - 1);
    dibujar();
  });

  /* ── Clics, teclas y campos ──────────────────────────── */
  // Prende o apaga un valor de un filtro (marcas, géneros, tamaños)
  function alternarFiltro(grupo, valor) {
    const v = grupo === 'tamanos' ? Number(valor) : valor;
    est[grupo] = est[grupo].includes(v) ? est[grupo].filter((x) => x !== v) : est[grupo].concat(v);
    est.limite = POR_PAGINA; guardarFiltros(); dibujar();
  }
  app.addEventListener('click', (e) => {
    const t = e.target.closest('button, a, input, select, label, [data-abrir]');
    if (!t || /^(INPUT|A|SELECT|LABEL)$/.test(t.tagName)) return;
    const d = t.dataset;
    if (t.classList.contains('buscador__boton')) return;   // lo maneja el "submit" del buscador
    if (d.estrella) { alternarLista(d.estrella); dibujar(); return; }
    if (d.quitar) { alternarLista(d.quitar); dibujar(); return; }
    if (d.ml) { history.replaceState(null, '', linkFicha(fichaAnterior, d.ml)); hashDibujado = location.hash; est.todasLasTiendas = false; dibujar(); return; }
    if ('todasTiendas' in d) { est.todasLasTiendas = !est.todasLasTiendas; dibujar(); return; }
    if (d.rango) { est.rango = d.rango === 'todo' ? 'todo' : Number(d.rango); dibujar(); return; }
    if ('abrirFiltros' in d) { est.filtrosAbiertos = !est.filtrosAbiertos; dibujar(); return; }
    if ('borrarBusqueda' in d) { est.q = ''; est.limite = POR_PAGINA; dibujar(); return; }
    if ('volver' in d) { volver(); return; }
    if (d.grupo) { alternarFiltro(d.grupo, d.valor); return; }
    if ('borrarPrecio' in d) { est.precioMin = est.precioMax = null; est.limite = POR_PAGINA; guardarFiltros(); dibujar(); return; }
    if ('limpiar' in d) { est.marcas = []; est.tamanos = []; est.precioMin = est.precioMax = null; est.q = ''; est.generos = GENEROS_POR_DEFECTO.slice(); guardarFiltros(); dibujar(); return; }
    if ('todosGeneros' in d) { est.generos = []; guardarFiltros(); dibujar(); return; }
    if ('mas' in d) { est.limite += POR_PAGINA; dibujar(); return; }
    if (d.irMarca) { est.marcas = [d.irMarca]; est.q = ''; guardarFiltros(); location.hash = '#/perfumes'; return; }
    if (d.abrir) abrirFicha(d.abrir);
  });
  // Enter sobre una tarjeta la abre (para usar con teclado).
  app.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.dataset.abrir) abrirFicha(e.target.dataset.abrir); });
  app.addEventListener('change', (e) => {
    const d = e.target.dataset;
    if (d.ordenar) { est.orden[d.ordenar] = e.target.value; est.limite = POR_PAGINA; guardarFiltros(); dibujar(); }
    if (d.grupo && e.target.type === 'checkbox') alternarFiltro(d.grupo, d.valor);
    // Precio: se aplica al soltar el slider o al terminar de escribir en "Desde" / "Hasta"
    if (d.precio || d.precioCampo) {
      const caja = e.target.closest('.rango-precio');
      let min = Number(caja.querySelector('[data-precio="min"]').value), max = Number(caja.querySelector('[data-precio="max"]').value);
      if (d.precioCampo) {
        const v = Number(String(e.target.value).replace(/\D/g, '')) || 0;
        if (d.precioCampo === 'min') min = v; else max = v || PRECIO_TOPE;
        if (min > max) [min, max] = [max, min];
      }
      est.precioMin = min > 0 ? min : null;
      est.precioMax = max < PRECIO_TOPE ? max : null;
      est.limite = POR_PAGINA; guardarFiltros(); dibujar();
    }
  });
  // Mientras se arrastra el slider se actualizan los números, sin redibujar la página
  app.addEventListener('input', (e) => {
    if (!e.target.dataset.precio) return;
    const caja = e.target.closest('.rango-precio');
    const a = caja.querySelector('[data-precio="min"]'), b = caja.querySelector('[data-precio="max"]');
    if (Number(a.value) > Number(b.value)) { if (e.target === a) a.value = b.value; else b.value = a.value; }
    caja.style.setProperty('--desde', (a.value / PRECIO_TOPE) * 100 + '%');
    caja.style.setProperty('--hasta', (b.value / PRECIO_TOPE) * 100 + '%');
    caja.querySelector('[data-precio-campo="min"]').value = plata(Number(a.value));
    caja.querySelector('[data-precio-campo="max"]').value = plata(Number(b.value));
  });
  app.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.dataset.precioCampo) e.target.blur(); });
  // Buscar: recién al tocar "Buscar" o apretar Enter
  app.addEventListener('submit', (e) => {
    if (!e.target.matches('[data-buscar]')) return;
    e.preventDefault();
    est.q = $('#buscar').value; est.limite = POR_PAGINA;
    $('#buscar').blur();
    dibujar();
    window.scrollTo(0, 0);
  });
  // La ✕ del buscador (o borrar todo el texto y apretar Enter) vuelve a mostrar todo
  app.addEventListener('search', (e) => { if (e.target.id === 'buscar' && !e.target.value && est.q) { est.q = ''; dibujar(); } });
  document.addEventListener('keydown', (e) => {
    const escribiendo = /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName);
    if (e.key === '/' && !escribiendo && $('#buscar')) { e.preventDefault(); $('#buscar').focus(); }
    if (e.key === 'Escape') {
      const b = $('#buscar');
      if (b && document.activeElement === b && b.value) { b.value = ''; if (est.q) { est.q = ''; dibujar(); } }
      else if (ruta() === 'perfume' && !escribiendo) volver();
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
