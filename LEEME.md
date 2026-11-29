# Fraganza: guía de uso

Comparador personal de precios de perfumes. Todo corre en tu compu, sin servidores ni pagos.

---

## Uso diario (1 o 2 veces por día)

**Doble clic en `Actualizar precios.command`.**

Se abre una ventana negra (la Terminal) que va mostrando cada tienda:

```
  🔎 Juleriaque ... ✅ 2788 publicaciones (69 s)
  🔎 Rouge ... ❌ falló: la tienda respondió con error 503
```

Cuando termina, se abre Fraganza en tu navegador. Si una tienda falla, las demás siguen y la página
muestra los últimos precios que se conocían de esa tienda (en el Inicio, abajo, figura "Falló la última vez").

¿Solo querés mirar, sin consultar las tiendas? Doble clic en **`Abrir Fraganza.command`**.

> La primera vez, macOS puede decir que no puede abrir el archivo. En ese caso: clic derecho → **Abrir** → **Abrir**.
> Pasa una sola vez.

### Desde la Terminal (opcional)

```
cd ~/Desktop/fraganza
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
| Ruiz y Roca, QPoint, Raffe | Tiendanube | ✅ (sin dato de cuotas) |
| Edition Privée | Magento (lector propio) | ✅ Perfumería de nicho: Mancera y Parfums de Marly |
| Bancoperfumes | — | ⏸ Vende sobre todo decants (5-10 ml), queda afuera |
| Parfumerie | — | ❌ Bloquea las consultas automáticas, queda afuera |

Una consulta completa a las 17 tiendas con las 17 marcas tarda unos 15 minutos.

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

### Prender una tienda
En `tiendas.txt`, borrá el `#` del principio del renglón.

---

## Cómo funciona (en simple)

1. **Leer las tiendas.** Las perfumerías hechas con **VTEX** (Juleriaque, Rouge, Beauty24, Fiorani, El Balcón,
   Farmacia del Pueblo y La Franco) tienen una "puerta" pública que da la lista de productos en
   un formato ordenado. Fraganza la usa en vez de leer la página visual, que es más frágil.
   Las tiendas **Tiendanube** (Ruiz y Roca, QPoint, Raffe) no tienen esa puerta, pero su página de búsqueda
   trae adentro un bloque ordenado con los productos. Fraganza busca cada marca y lee ese bloque.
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
(Eso vale para las tiendas VTEX. En las Tiendanube, Fraganza busca la marca por nombre en el buscador de la tienda.)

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

No importa el orden de las palabras ni si repetís la marca. Si ponés la concentración
(`Jean Paul Gaultier | Le Male EDP => Le Male Le Parfum`), solo se aplica a esa; si no la ponés, a todas.

Fraganza ya une sola las variantes que solo difieren en "Homme", "pour Homme", "Uomo" o "Femme"
cuando son del mismo género (Eros EDT = Eros pour Homme EDT), y las deja separadas si uno es
de hombre y otro de mujer (Light Blue ≠ Light Blue pour Homme). Después corré `python3 actualizar.py --solo-pagina`.

### Se cuela algo que no es perfume (una crema, un desodorante)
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

- **Inicio**:
  - Un **buscador** grande. Al escribir, los resultados aparecen ahí mismo.
  - **Mi lista**.
  - **Cambios desde la última actualización**: lo que bajó y lo que subió, con botones para elegir.
    Aparece desde la segunda actualización en un día distinto.
  - **Mejores ofertas de hoy**: las 5 con mayor descuento.
  - Todo en tarjetas con foto grande. La ☆ de cada tarjeta suma ese perfume a Mi lista.
  - **Dónde conviene**: el mismo frasco con la mayor diferencia de precio entre tiendas.
    Aparece cuando hay más de una tienda conectada.
- **Perfumes**: una tarjeta por perfume, con sus tamaños y el precio más barato ("desde").
- **Descuentos**: una tarjeta por oferta (perfume y tamaño), ordenada por mayor descuento, mayor ahorro o menor precio.
- **Detalle**: tocá cualquier tarjeta y se abre un panel encima de la página (se cierra con la ✕, con `Esc`
  o tocando afuera). Tiene:
  - Los tamaños. Los que no tienen stock en ninguna tienda aparecen tachados.
  - Una frase con cuánto ahorrás y dónde.
  - El precio en cada tienda, con sus **cuotas sin interés**.
  - El gráfico del mejor precio de los últimos 6 meses.
- **Mi lista**: en el detalle tocá **Seguir** y poné un precio en "Avisame si baja de". Cuando algún
  precio llega a ese valor, la fila de Mi lista se pone verde. También muestra cuánto subió o bajó
  desde la actualización anterior.
- **Marcas**:
  - **mínimo**: el precio más bajo que registró Fraganza.
  - **set más barato**: hay un set del mismo tamaño que cuesta menos que la botella sola.
    En el detalle figura el link al set.
- **Nombres**: la concentración (EDT, EDP, Parfum) aparece en el nombre solo si ese perfume existe en varias
  (Sauvage EDT / Sauvage EDP). Elixir y Extrait siempre aparecen. Los nombres salen de `referencia.txt`
  cuando el perfume está ahí; si una tienda lo escribe con un error de tipeo, Fraganza lo corrige solo.
- **Atajos**: `/` para buscar, `Esc` para cerrar.
- **Tema**: la página arranca siempre en oscuro (azul medianoche). El botón de arriba a la derecha alterna entre claro y oscuro, y se acuerda de lo que elegiste.

Mi lista y los filtros que elegiste se guardan en tu navegador. Si cambiás de navegador
o borrás los datos de navegación, se pierden.

## Compartir la página con amigos (Netlify Drop)

1. Traé precios nuevos (doble clic en **Actualizar precios.command**).
2. Entrá a https://app.netlify.com/drop con tu cuenta.
3. Arrastrá la carpeta **pagina** entera al recuadro "Drop here".
4. Para actualizar: en tu sitio de Netlify, pestaña **Deploys**, volvé a arrastrar la carpeta **pagina**. El link no cambia.

En internet se esconden solas las instrucciones que solo sirven en tu Mac. Cada amigo tiene su propia "Mi lista".

## Diseño

Colores: paleta "Azul puro", azul medianoche y blanco inspirada en el frasco de Bleu de Chanel (se cambian al principio de `pagina/estilo.css`). Toque de madera: la oferta del día va sobre una veta de nogal, como una vitrina, y el número del titular va en color nogal (bloque "Toque de madera" al final de `pagina/estilo.css`). El estilo sigue la lista "20 UI tricks to fix an AI slop website": un solo color de acento liso (sin degradés ni brillos), esquinas según el tamaño, marcas en texto normal, nada que se mueva solo, medidas en una grilla de 4 px, todo alineado a la izquierda y la letra Instrument Sans (también en los precios). La versión anterior del diseño quedó guardada en el historial de versiones (ver abajo).

## Inicio

Arriba, una frase grande con cuántos perfumes hay en oferta hoy; debajo del buscador, la oferta más grande del día en primer plano. Las ofertas y "Dónde conviene" son filas que se deslizan de costado con las flechas (o con el dedo en el celular). Al final, todas las marcas: tocás una y te lleva a sus perfumes. Si Mi lista o Cambios están vacíos, van al final.

## Detalles de uso

- Al abrir un perfume, el frasco "crece" de la tarjeta al panel (y vuelve al cerrar).
- En el celular, el panel se cierra arrastrándolo hacia abajo desde arriba.
- Al quitar algo de Mi lista aparece "Deshacer" durante 5 segundos.
- En pantallas táctiles los botones chicos tienen zona de toque de 44 px; se respeta la isla y la barra del iPhone.
- Mientras carga una foto se ve una gotita gris; el panel arranca con la foto chica y la cambia por la grande cuando llega.

## Historial de versiones

La carpeta tiene un historial (git) guardado en tu Mac. Cada cambio al programa o a la página queda guardado como una versión, con una descripción de qué cambió, y se puede volver a cualquiera.

- No se guardan los precios (`datos/` y `pagina/datos.js`): cambian todos los días y se regeneran solos.
- No hace falta que hagas nada: pedile a Claude "guardá esta versión", "qué cambió la última vez" o "volvé a la versión de antes del diseño nuevo".
- Si querés verlo vos, en la Terminal, dentro de la carpeta fraganza: `git log --oneline` muestra la lista de versiones.
