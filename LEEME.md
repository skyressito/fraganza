# Perfumetro: guía de uso

Comparador personal de precios de perfumes. Todo corre en tu compu, sin servidores ni pagos.

---

## Uso diario (1 o 2 veces por día)

**Doble clic en `Actualizar precios.command`.**

Se abre una ventana negra (la Terminal) que va mostrando cada tienda:

```
  🔎 Juleriaque ... ✅ 2788 publicaciones (69 s)
  🔎 Rouge ... ❌ falló: la tienda respondió con error 503
```

Cuando termina, se abre Perfumetro en tu navegador. Si una tienda falla, las demás siguen y la página
muestra los últimos precios que se conocían de esa tienda (en el Inicio, abajo, figura "Falló la última vez").

¿Solo querés mirar, sin consultar las tiendas? Doble clic en **`Abrir Perfumetro.command`**.

> La primera vez, macOS puede decir que no puede abrir el archivo. En ese caso: clic derecho → **Abrir** → **Abrir**.
> Pasa una sola vez.

### Desde la Terminal (opcional)

```
cd ~/Desktop/perfumetro
python3 actualizar.py                  # consulta todo y abre la página
python3 actualizar.py --solo-pagina    # rearma la página sin consultar (tras editar correcciones.txt)
python3 actualizar.py --revisar        # muestra en texto cómo agrupó cada perfume
python3 actualizar.py --solo Rouge     # consulta solo esa tienda (o varias: --solo "Rouge,QPoint")
```

## Tiendas

| Tienda | Plataforma | Estado |
|---|---|---|
| Juleriaque, Rouge, Beauty24, Fiorani, El Balcón, Farmacia del Pueblo, La Franco | VTEX | ✅ |
| Shop Gallery, Farmalife, Get The Look, Pigmento, Simplicity, Farmacity | VTEX | ✅ |
| Ruiz y Roca, QPoint, Raffe, Lymage | Tiendanube | ✅ (sin dato de cuotas). Se leen por la página de cada marca: su robots.txt no permite usar el buscador |
| Edition Privée | Magento (lector propio) | ✅ Perfumería de nicho: Mancera y Parfums de Marly |
| Bancoperfumes | — | ⏸ Vende sobre todo decants (5-10 ml), queda afuera |
| Parfumerie | — | ❌ Bloquea las consultas automáticas, queda afuera |
| Lucatmi | Shopify | ⏸ No vende ninguna de las marcas que seguimos |

Una consulta completa a las 18 tiendas con las 17 marcas tarda unos 15 a 20 minutos.
La lista se revisó contra AlPerfume y Perfumetto el 6/12/2026.

---

## Qué hay en la carpeta

| Archivo | Para qué sirve | ¿Lo tocás? |
|---|---|---|
| `marcas.txt` | Las marcas que seguís, una por renglón | **Sí** |
| `tiendas.txt` | Las tiendas que se consultan (con `#` adelante = apagada) | **Sí** |
| `correcciones.txt` | Unir perfumes mal separados o ignorar publicaciones | **Sí** |
| `referencia.txt` | Nombres correctos de los perfumes (del catálogo de Perfumetto) | Si querés agregar alguno |
| `datos/precios.db` | El historial de precios de todos los días | No (no lo borres: ahí está la historia) |
| `pagina/` | La página web (`datos.js` se rearma solo cada vez) | No |
| `programa/` | El código que consulta y agrupa | Solo si una tienda cambia |
| `actualizar.py` | El programa principal | No |

### Sumar o sacar una marca
Editá `marcas.txt`. Si una tienda escribe la marca distinto, agregá la variante después de `:`
(por ejemplo, `YSL: Yves Saint Laurent, Saint Laurent`).

### Cambiar el envío gratis de una tienda

Los montos de envío gratis y los links de beneficios están en `pagina/perfumerias.js` (se cargan a mano;
los primeros salieron de la lista de AlPerfume del 5/12/2026). Cambiá el número de la tienda y guardá.

### Prender una tienda
En `tiendas.txt`, borrá el `#` del principio del renglón.

---

## Cómo funciona (en simple)

1. **Leer las tiendas.** Las perfumerías hechas con **VTEX** (Juleriaque, Rouge, Beauty24, Fiorani, El Balcón,
   Farmacia del Pueblo y La Franco) tienen una "puerta" pública que da la lista de productos en
   un formato ordenado. Perfumetro la usa en vez de leer la página visual, que es más frágil.
   Las tiendas **Tiendanube** (Ruiz y Roca, QPoint, Raffe) no tienen esa puerta, pero su página de búsqueda
   trae adentro un bloque ordenado con los productos. Perfumetro busca cada marca y lee ese bloque.
   Entre consulta y consulta espera 1,5 segundos para no molestar a la tienda.
2. **Unificar.** Cada tienda escribe distinto ("The Most Wanted EDP Intense 100 ml",
   "AZZARO Most Wanted Intense Eau de Parfum for men 100 ML"). El unificador saca los ml,
   traduce la concentración (EDP → Eau de Parfum), limpia palabras de relleno y compara lo que queda.
3. **Guardar.** Cada día se anota el precio de cada publicación en `datos/precios.db`.
4. **Mostrar.** Se arma `pagina/datos.js` y la página lo lee.

---

## Si algo sale mal

### "❌ Juleriaque: falló"
Mirá el motivo que aparece al lado:

| Mensaje | Qué significa | Qué hacer |
|---|---|---|
| `no se pudo conectar` | Sin internet, o la tienda está caída | Probá más tarde |
| `respondió con error 403` | La tienda bloqueó el acceso automático | No forzarlo. Apagá esa tienda en `tiendas.txt` |
| `respondió con error 404` | Cambió la dirección | Revisá la dirección web en `tiendas.txt` |
| `respondió con error 500` | Problema momentáneo de la tienda | Probá de nuevo más tarde con `--solo NombreTienda` |
| `no devolvió ningún producto` | Cambió el nombre de la marca, o la tienda cambió de plataforma | Ver abajo |

### Una tienda dejó de traer una marca
Abrí en el navegador (cambiando la dirección por la de la tienda):

```
https://www.juleriaque.com.ar/api/catalog_system/pub/brand/list
```

Buscá cómo escribe la marca (por ejemplo, `"name":"YVES SAINT LAURENT"`) y agregá esa forma en `marcas.txt`.
(Eso vale para las tiendas VTEX. En las Tiendanube, Perfumetro busca la marca por nombre en el buscador de la tienda.)

### Un perfume aparece separado en dos (o mal nombrado)
Corré `python3 actualizar.py --revisar` para ver cómo quedó agrupado y sumá una línea en `correcciones.txt`:

```
Azzaro | Most Wanted => The Most Wanted
```

El nombre de la derecha es el que se muestra. Tres formas:

| Escribís | Qué hace |
|---|---|
| `Armani \| Acqua di Gio Homme => Acqua di Gio` | Renombra; cada concentración (EDT, EDP…) queda aparte |
| `Jean Paul Gaultier \| Le Male EDP => Le Male Le Parfum` | Solo para esa concentración |
| `Azzaro \| Wanted EDT => Wanted` | Junta todo en UN perfume y lo muestra exactamente así |

Si un mismo nombre corresponde a un perfume de hombre y a otro de mujer, podés poner las dos líneas y
Perfumetro elige según lo que dice el título de cada tienda ("for Him", "Homme", "Men" → la de hombre):

```
Jean Paul Gaultier | Scandal EDP Intense => Scandal Intense
Jean Paul Gaultier | Scandal EDP Intense => Scandal Pour Homme Intense
```

No importa el orden de las palabras ni si repetís la marca. Si ponés la concentración
(`Jean Paul Gaultier | Le Male EDP => Le Male Le Parfum`), solo se aplica a esa; si no la ponés, a todas.

Si una tienda dice en el título que es la versión de mujer ("Code Woman", "Scandal Elixir for Her") de un
perfume de hombre, Perfumetro la separa sola y la muestra con "for Her" al final. Las correcciones que llevan a un
nombre de hombre ("... => Scandal Pour Homme Absolu") no se aplican a esas publicaciones de mujer.

Perfumetro ya une sola las variantes que solo difieren en "Homme", "pour Homme", "Uomo" o "Femme"
cuando son del mismo género (Eros EDT = Eros pour Homme EDT), y las deja separadas si uno es
de hombre y otro de mujer (Light Blue ≠ Light Blue pour Homme). Después corré `python3 actualizar.py --solo-pagina`.

### Se cuela algo que no es perfume (una crema, un desodorante)
(o una imitación: las "Boos" de Farmalife están ignoradas así)
Agregá en `correcciones.txt`:

```
ignorar: body lotion
```

### Una tienda cambió de plataforma
Ese caso necesita código nuevo: pedile a Claude "la tienda X cambió, arreglá su lector".
Cada plataforma tiene su propio archivo en `programa/` (`programa/vtex.py`, `programa/tiendanube.py`, `programa/magento.py`).

---

## La página

Solo se muestran **botellas con stock**. Los sets, viajes y recargas no aparecen en las listas.

Por defecto se ven **solo perfumes de hombre** (la casilla *Masculino* viene marcada). Para ver los de mujer
o unisex, marcá esa casilla en Perfumes o Descuentos; **Limpiar** vuelve a dejar solo Masculino.
Los perfumes sin género informado (por ejemplo, Mancera) se muestran siempre.

La página sigue la estructura de AlPerfume (inicio, listado con filtros a la izquierda y ficha), con los colores
y el nombre de Perfumetro, más los accesos a perfumes y descuentos. Siempre hay **una tarjeta por perfume**, aunque cada
tienda lo publique con otro nombre.

- **Inicio** (`#/`):
  - Una franja arriba con el **buscador** grande, sin textos: los resultados aparecen recién al tocar **Buscar** (o Enter).
    Busca en todas las marcas, sin usar los filtros del listado.
  - Dos accesos: **Explorar perfumes** y **Ver todos los descuentos**.
  - **Bajaron hoy**: los que más bajaron de precio desde la actualización anterior (los que subieron no se muestran).
    Aparece desde que hay dos días de precios. "Ver todos los que bajaron" lleva a la lista completa.
  - **Ofertas de hoy**: los descuentos más grandes. "Ver todas las ofertas" lleva al listado de descuentos.
  - **Mi lista**, si tenés perfumes guardados.
- **Listado**: filtros a la izquierda (en el celular, con el botón **Filtros**):
  - **Mostrar**: Todos (`#/perfumes`), En descuento (`#/descuentos`) o Bajaron de precio (`#/bajaron`).
  - **Género**, **Precio** (un slider con dos puntas, o escribiendo en "Desde" y "Hasta"), **Marca** y **Tamaño**.
    El precio que se compara es el que muestra la tarjeta. Los filtros puestos aparecen arriba como pastillas;
    cada una se saca con su ✕, o todas con **Borrar todo**.
  - **Ordenar por**: mayor baja en % o en $, mayor descuento, mayor ahorro en $, precio de menor a mayor o al revés,
    menor precio por ml y marca (A–Z). Cada pestaña se acuerda de cómo la ordenaste.
  - Las tarjetas van con poca información y el precio grande: marca (chica, en mayúsculas), nombre, tamaño y tienda
    (o los tamaños, en "Todos"), el precio y debajo, en verde, las cuotas sin interés y el envío gratis.
- **Ficha del perfume** (`#/perfume/...`): es una página propia, con su link para mandarle a un amigo.
  Arriba está el camino (Inicio › Marca › Perfume); el botón atrás o `Esc` te dejan donde estabas. Tiene:
  - A la izquierda, la foto y **Seguir este perfume**.
  - A la derecha, los tamaños (los sin stock, tachados; **Set** si hay sets en stock) y una frase con cuánto ahorrás.
  - Las 3 perfumerías más baratas, cada una en su recuadro, con cuotas, **Envío gratis**, **precio por ml** y el botón
    **Ir a [tienda]**. Las más baratas van en verde con el sello **mejor precio** (todas las que empatan; si todas
    cuestan lo mismo, ninguna). El resto se ve con **Ver otras N perfumerías**.
  - **Historial de precios** del tamaño elegido, con 30 días, 90 días o todo.
  - **Otras versiones** (ej. Sauvage EDT, EDP, Parfum, Elixir) y **Más de la marca**.
- **Perfumerías** (`#/perfumerias`): cada tienda con cuántos perfumes tiene, en cuántos frascos es la más barata,
  desde cuánto el envío es gratis, hasta cuántas cuotas y links a la tienda y a su página de beneficios.
- **Mi lista**: en la ficha tocá **Seguir este perfume** (o la ☆ de una tarjeta). Muestra el precio de hoy y
  cuánto bajó desde la actualización anterior.
- **Marcas**:
  - **mínimo**: el precio más bajo que registró Perfumetro.
  - **set más barato**: hay un set del mismo tamaño que cuesta menos que la botella sola.
    En la ficha figura el link al set.
- **Nombres**: la concentración (EDT, EDP, Parfum) aparece en el nombre solo si ese perfume existe en varias
  (Sauvage EDT / Sauvage EDP). Elixir y Extrait siempre aparecen. Los nombres salen de `referencia.txt`
  cuando el perfume está ahí; si una tienda lo escribe con un error de tipeo, Perfumetro lo corrige solo.
- **Atajos**: `/` para buscar, `Esc` para borrar la búsqueda o volver desde una ficha.
- **Tema**: la página arranca siempre en oscuro (Ink Navy). Al cambiar de tema, los colores se funden suavemente. El botón de arriba a la derecha alterna entre claro y oscuro, y se acuerda de lo que elegiste.

Mi lista y los filtros que elegiste se guardan en tu navegador. Si cambiás de navegador
o borrás los datos de navegación, se pierden.

## Actualización automática (GitHub + Netlify)

Desde el 6/12/2026 la página se actualiza sola, sin tu Mac:

- El proyecto está guardado en **https://github.com/skyressito/fraganza**. Es **público** a propósito: con el plan gratis de Netlify, si el proyecto es privado Netlify solo publica los cambios del robot de GitHub y frena los que se hacen desde la Mac ("Unrecognized Git contributor"). No hay nada secreto en él, y los cambios se firman con la dirección anónima de GitHub, no con tu mail.
- **Todos los días a las 7:00 y a las 19:00** (hora de Argentina) GitHub corre "Actualizar precios" y guarda los precios nuevos.
- Netlify está conectado a ese proyecto: cuando cambia, **publica la página sola** en
  https://perfumetro.netlify.app (ya no hace falta arrastrar la carpeta).
- Para actualizar en otro momento: en GitHub, pestaña **Actions** → **Actualizar precios** → **Run workflow**.
  O doble clic en **Actualizar precios.command** en la Mac: trae lo último de GitHub, actualiza y lo sube.
- Si una tienda falla, la página muestra sus últimos precios conocidos; en **Actions** se ve el detalle de cada día.
- Cuesta $0: GitHub regala 2000 minutos por mes y cada actualización usa unos 20.

## Compartir la página con amigos (Netlify Drop)

1. Traé precios nuevos (doble clic en **Actualizar precios.command**).
2. Entrá a https://app.netlify.com/drop con tu cuenta.
3. Arrastrá la carpeta **pagina** entera al recuadro "Drop here".
4. Para actualizar: en tu sitio de Netlify, pestaña **Deploys**, volvé a arrastrar la carpeta **pagina**. El link no cambia.

En internet se esconden solas las instrucciones que solo sirven en tu Mac. Cada amigo tiene su propia "Mi lista".

## Diseño

Colores: paleta "Ink Navy + Pearl": azul tinta Ink Navy (#141B2D) y blanco perla Pearl White (#F4F1EA); los botones van en Pearl White (oscuro) o Ink Navy (claro) y el verde es para descuentos, "mejor precio", cuotas y envío gratis (se cambian al principio de `pagina/estilo.css`). Para que no se vea plana: las fotos van sobre fondo perla (el blanco de cada foto se funde con él), los títulos y nombres de perfumes usan la letra con serifa Fraunces, y las tarjetas tienen una sombra suave (al pasar el mouse solo se agranda la foto). En el inicio, la franja del buscador tiene un brillo suave detrás del buscador y se funde con la página en un degradé. El estilo sigue la lista "20 UI tricks to fix an AI slop website": un solo color de acento liso (sin degradés ni brillos), esquinas según el tamaño, marcas en texto normal, nada que se mueva solo, medidas en una grilla de 4 px, todo alineado a la izquierda y la letra Instrument Sans (también en los precios). La versión anterior del diseño quedó guardada en el historial de versiones (ver abajo).

## Detalles de uso

- Al pasar el mouse por una tarjeta, la foto se acerca un poquito.
- **Qué foto se muestra**: se usa la foto aunque esa tienda hoy no tenga stock, y las tiendas que a veces suben la caja
  o el neceser de regalo (El Balcón, Pigmento, Farmalife, QPoint) quedan al final de la lista de preferidas.
- **Qué foto se muestra**: en las tarjetas, siempre la del tamaño estándar del perfume (el más cercano a 100 ml;
  la botella se diseña para ese tamaño). Entre tiendas se prefiere la foto de Rouge, Beauty24, Juleriaque, etc.,
  que suben fotos prolijas (la lista `PREFERIDAS_FOTO` está en `pagina/app.js`). En la ficha, cada tamaño muestra su foto.
- **Fotos parejas**: cada tienda saca la foto con distinto margen blanco. La página mide dónde está el frasco
  en cada foto y lo agranda y centra para que todos ocupen lo mismo (la foto original no se toca). Qué tan
  grande queda se cambia en `LLENO`, en `pagina/app.js`. Cada foto aparece recién cuando ya está acomodada,
  así no se ve "chica y después grande". El descuento va en un cartel verde sobre la foto.
- Al quitar algo de Mi lista aparece "Deshacer" durante 5 segundos.
- En pantallas táctiles los botones chicos tienen zona de toque de 44 px; se respeta la isla y la barra del iPhone.
- Mientras carga una foto se ve una gotita gris; la ficha arranca con la foto chica y la cambia por la grande cuando llega.

## Historial de versiones

La carpeta tiene un historial (git) guardado en tu Mac. Cada cambio al programa o a la página queda guardado como una versión, con una descripción de qué cambió, y se puede volver a cualquiera.

- La carpeta también está en GitHub (pública, ver arriba): los precios se guardan ahí solos dos veces por día.
- No hace falta que hagas nada: pedile a Claude "guardá esta versión", "qué cambió la última vez" o "volvé a la versión de antes del diseño nuevo".
- Si querés verlo vos, en la Terminal, dentro de la carpeta perfumetro: `git log --oneline` muestra la lista de versiones.
