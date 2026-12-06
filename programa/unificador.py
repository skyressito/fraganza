"""El unificador: reconoce el mismo perfume aunque cada tienda lo escriba distinto.

Ejemplo: estas tres publicaciones son el mismo perfume en 100 ml:
    "The Most Wanted EDP Intense 100 ml"
    "THE MOST WANTED MEN EDP INTENSE 100ML"
    "AZZARO Most Wanted Intense Eau de Parfum for men 100 ML"

Cómo lo hace, paso a paso:
  1. Arregla texto roto y pasa todo a minúsculas.
  2. Saca los ml                         → 100
  3. Saca la concentración y la traduce  → "Eau de Parfum Intense"
  4. Saca palabras de relleno ("for men", "perfume", "spray", "edición limitada"...)
  5. Lo que queda es el nombre           → "the most wanted"
  6. Para comparar, ignora la marca y los artículos ("the", "le"...) → "most wanted"
  7. Perfume = marca + nombre + concentración  (los ml son variantes del mismo perfume)

Si se equivoca, no hace falta tocar este archivo: usá correcciones.txt.
"""
from __future__ import annotations

import os
import re
from collections import Counter, defaultdict
from difflib import SequenceMatcher
from typing import Dict, List, Optional, Tuple

from .config import CARPETA, Correcciones, Marca
from .texto import comparable, minusculas, reparar, sin_acentos

# Orden importante: lo más específico primero.
CONCENTRACIONES = [
    ("Extrait de Parfum", r"extrait de parfum|extrait|extracto de perfume|extracto"),
    ("Elixir",            r"elixir"),
    ("Eau de Parfum",     r"eau de parfum|eaux de parfum|eau de perfume|agua de perfume|edp|edpi"),
    ("Eau de Toilette",   r"eau de toilette|agua de tocador|edt"),
    ("Eau de Cologne",    r"eau de cologne|edc|cologne|colonia"),
    ("Parfum",            r"parfum|perfum|perfume puro"),
]

# Palabras que no ayudan a identificar el perfume.
RELLENO = (r"perfumes?|fragancias?|vaporizador|vaporisateur|vapo|spray|natural|"
           r"for men|for women|para hombres?|para mujer(?:es)?|hombres?|mujer(?:es)?|"
           r"masculin[oa]s?|femenin[oa]s?|men|women|unisex|"
           r"ed\.? limitada|edici[oó]n limitada|edici[oó]n especial|limited edition|holiday|"
           r"nuevo|new|original|set|kit|estuche|coffret|cofre|regalo|gift|recarga|"
           r"refillable|refilliable|refilable|effilable|efillable|rellenable|recargable|refill|prefill|repuesto|rcgle|combo|duo|promo|promocion|promoción|talle|sets|"
           r"rcgb|rble|r\d{2}|"
           r"for her|for him|for woman|for women|woman|fem|masc|new|"
           r"edition|[eé]dition|[uú]nico|"
           r"twist and|twist &|twist|travel|viaje|& spray|and spray")

# Si el título tiene esto, no es un perfume (o no nos interesa).
NO_ES_PERFUME = re.compile(
    r"desodorante|deodorant|\bdeo\b|gel de ducha|shower|gel douche|body lotion|"
    r"loci[oó]n|lotion|leche corporal|emulsi[oó]n|crema|cream|creme|b[aá]lsamo|baume|"
    r"after ?shave|apres rasage|jab[oó]n|soap|savon|lait|hydratant|soin|s[eé]rum|"
    r"hair mist|cheveux|cabello|aceite|\boil\b|huile|vela|candle|corps|all over|"
    r"primer|brume|bruma|labial|gloss|polvo|sombra|muestra|sample|necessaire|neceser|"
    r"bolso|pouch|moisturizer|face|body|milk|scrub|solid|stick|lipstick|rouge dior|"
    r"shaving|afeitar|shampoo|champu|skincare|ritual|mousse|cleanser|micellaire|micelar|limpiador|nettoyant|demaquill", re.I)

# Errores de tipeo y abreviaturas que usan algunas tiendas -> forma correcta.
ARREGLOS = [
    (r"\beeau\b", "eau"),
    (r"\bintent\b", "intense"),
    (r"\bintens\b", "intense"),
    (r"\blexclus\b|\bl'exclus\b", "l'exclusif"),
    (r"\bhome\b", "homme"),
    (r"\bwated\b", "wanted"),
    (r"\bmy self\b", "myslf"),
    (r"\bjadore\b", "j'adore"),
    (r"\bboos\b", "boss"),
    (r"\bblottled\b", "bottled"),
    (r"\bbeyod\b", "beyond"),
    (r"\bepd\b", "edp"),
    (r"\bedp(?=[a-z]{2,})", "edp "),   # "Edpjean" -> "Edp jean" (pero "EDPI" queda igual)
    (r"\brecaga\b", "recarga"),
    (r"\babsolut\b", "absolu"),
    (r"\bedtx\b", "edt"),
    (r"\bfarenheit\b", "fahrenheit"),
    (r"\baqua di gio", "acqua di gio"),
    (r"\baqcua\b", "acqua"),
    (r"\bgaltier\b", "gaultier"),
    (r"\beau da parfum\b", "eau de parfum"),
    (r"\bedti\b", "edt intense"),
    (r"(?<!for )\bhim\b", "pour homme"),
]
CATEGORIA_NO = re.compile(r"maquillaje|tratamiento|skincare|cuidado|makeup|solar|cabello|"
                          r"extensiones de linea|body lotion")

ML = re.compile(r"(\d{1,4}(?:[.,]\d{1,2})?)\s*(?:ml|mls|m\.l\.?|cc)\b", re.I)
ARTICULOS = {"the", "le", "la", "les", "el", "l"}
# Letras sueltas que agregan algunas tiendas (C = caja, H/M = hombre, W/F = mujer, G = género).
# No se borra cualquier letra: "K" (K by Dolce & Gabbana) y "Y" (YSL Y) son nombres de perfumes.
LETRAS_SUELTAS = {"c", "h", "m", "w", "f", "g"}
TAMANOS_COMUNES = {"30", "35", "40", "50", "60", "75", "80", "90", "100", "125", "150", "200"}
# (la "y" NO va acá: es el nombre de un perfume, YSL Y)
PALABRAS_CHICAS = {"de", "du", "des", "la", "le", "les", "pour", "et", "of", "the",
                   "en", "a", "x", "con", "&", "and"}
# Palabras que no cuentan al comparar ("Flowers and Flames" = "Flowers Flames")
IGNORAR_AL_COMPARAR = {"the", "le", "la", "les", "el", "l", "de", "du", "of", "and", "et", "&", "by"}


def _sin_prefijo_marca(titulo: str, marca: Marca) -> str:
    """'DIOR - MISS DIOR EAU DE PARFUM' -> 'MISS DIOR EAU DE PARFUM' (así escribe Ruiz y Roca)."""
    for v in sorted([marca.nombre] + marca.variantes, key=len, reverse=True):
        nuevo = re.sub(rf"^\s*{re.escape(v)}\s*[-–:|]\s*", "", titulo, flags=re.I)
        if nuevo != titulo:
            return nuevo
    return titulo


def _sin_repeticion(palabras: List[str], marca: Marca = None) -> List[str]:
    """Algunas tiendas repiten el nombre adelante:
    'CHANCE EAU FRAÎCHE Chance Eau Fraiche EDP' -> 'chance eau fraiche edp'
    'N°5 Chanel N 5 EDP'                       -> 'n5 edp'
    Si la primera palabra vuelve a aparecer más adelante, nos quedamos desde ahí."""
    if len(palabras) < 3:
        return palabras
    primera = comparable(palabras[0])
    if primera in {"cofre", "set", "kit", "estuche", "perfume", "fragancia"}:
        return palabras   # "COFRE Miss Dior EDP COFRE": es relleno, no el nombre repetido
    if marca is not None and any(primera in v.split() for v in marca.todas()):
        return palabras   # "Dior ... Miss Dior": que aparezca la marca dos veces no es una repetición
    for i in range(1, len(palabras)):
        if comparable(palabras[i]) == primera:
            return palabras[i:]
    return palabras


def _ml(*textos: str) -> Optional[float]:
    for t in textos:
        m = ML.search(t or "")
        if m:
            v = float(m.group(1).replace(",", "."))
            if 1 <= v <= 1000:
                return int(v) if v.is_integer() else v
    return None


def _concentracion(texto: str) -> Tuple[Optional[str], str]:
    """Devuelve (concentración, texto sin la concentración)."""
    for nombre, patron in CONCENTRACIONES:
        reg = re.compile(rf"\b(?:{patron})\b")
        if reg.search(texto):
            return nombre, reg.sub(" ", texto)
    return None, texto


def _presentacion(titulo: str, pistas: str) -> str:
    t = comparable(titulo)
    if re.search(r"\b(twist|travel|viaje|purse)\b", t):
        return "Viaje"
    if re.search(r"\b(set|kit|estuche|coffret|cofre)\b", t) or "+" in titulo or \
            re.search(r"\b(estuche|set|kit)\b", comparable(pistas)):
        return "Set"
    if re.search(r"\b(recarga|refill|refil|repuesto|rcg|rcble)\b", t):
        return "Recarga"
    return "Botella"


def _genero(titulo: str, pistas: str) -> str:
    for t in (comparable(pistas), comparable(titulo)):
        if "unisex" in t:
            return "Unisex"
        if re.search(r"mascul|hombre|\bmen\b|\bhim\b|homme|\bman\b", t):
            return "Masculino"
        if re.search(r"femen|mujer|\bwomen\b|\bher\b|femme|\bwoman\b", t):
            return "Femenino"
        # Raffe marca el género con una letra: "LA BELLE INTENSE W EDP", "BOSS GREEN M EDT"
        if re.search(r"\bw (?:edp|edt|parfum|elixir)\b", t):
            return "Femenino"
        if re.search(r"\bm (?:edp|edt|parfum|elixir)\b", t):
            return "Masculino"
    return ""


def _es_perfume(titulo: str, pistas: str) -> bool:
    principal = titulo.split("+")[0]   # "EDP 100 ml + Body Milk" sigue siendo un perfume (en set)
    if NO_ES_PERFUME.search(sin_acentos(reparar(principal))):
        return False
    cat = comparable(pistas)
    if CATEGORIA_NO.search(cat):
        return False
    return True


def _lindo(nombre: str) -> str:
    """'the most wanted' -> 'The Most Wanted';  'n5' -> 'N°5'."""
    palabras = []
    for i, w in enumerate(nombre.split()):
        if w == "leparfum":
            palabras.append("Le Parfum")
        elif re.fullmatch(r"n\d{1,2}", w):
            palabras.append("N°" + w[1:])
        elif i > 0 and w in PALABRAS_CHICAS:
            palabras.append(w)
        elif "'" in w:                                   # l'eau -> L'Eau, j'adore -> J'adore
            a, b = w.split("'", 1)
            palabras.append(a.capitalize() + "'" + (b.capitalize() if len(a) == 1 and a in "ld" else b))
        else:
            palabras.append(w[:1].upper() + w[1:])
    return " ".join(palabras)


def analizar(pub: dict, marca: Marca = None) -> Optional[dict]:
    """Saca de una publicación: nombre, concentración, ml, presentación, género."""
    titulo, pistas = reparar(pub["titulo"] or ""), pub.get("pistas") or ""
    if marca is not None:
        titulo = _sin_prefijo_marca(titulo, marca)
    if not _es_perfume(titulo, pistas):
        return None
    principal = titulo.split("+")[0]
    ml = _ml(principal)
    if ml is None:   # "Wanted EDT 100 + HB 75 ml": el 100 suelto antes del "+" son ml
        suelto = re.search(r"\b(30|35|40|50|60|75|80|90|100|125|150|200)\s*$", principal.strip())
        ml = int(suelto.group(1)) if suelto else _ml(titulo, pistas)
    if ml is None:
        return None

    t = minusculas(titulo.split("+")[0])            # lo de después de "+" es el regalo
    for patron, bien in ARREGLOS:
        t = re.sub(patron, bien, t)
    t = re.sub(r"\ble (?:parfum|perfum)\b", "leparfum", t)   # "Le Male Le Parfum" ≠ "Le Male EDP"
    t = " ".join(_sin_repeticion(t.split(), marca))
    t = re.sub(r"\b[a-z]{2}\d{2}\b", " ", t)                        # códigos de temporada: HS21, MY22
    t = re.sub(r"\b\d+\s*(?:u|unidades)?\s*x\s*(?=\d)", " ", t)   # "3 x 20 ml", "5 u x 35 ml"
    t = ML.sub(" ", t)
    conc, t = _concentracion(t)
    if conc is None:
        conc, _ = _concentracion(minusculas(pistas))
    intenso = bool(re.search(r"\bintense\b|\bintenso\b|\bedpi\b", minusculas(titulo)) or re.search(r"\bintense\b", t))
    if intenso and conc in ("Eau de Parfum", "Eau de Toilette", "Parfum"):
        conc += " Intense"
        t = re.sub(r"\bintense\b|\bintenso\b", " ", t)
    if "leparfum" in t:
        # "Le Male Le Parfum": el nombre ya dice la concentración; se ignora la que agregue la tienda
        conc = ""
        t = re.sub(r"\bintense\b|\bintenso\b", " ", t)

    for _, patron in CONCENTRACIONES:        # "Y Le Parfum EDP": saca también el "le parfum" que sobra
        t = re.sub(rf"\b(?:{patron})\b", " ", t)
    t = re.sub(rf"(?<!\w)(?:{RELLENO})(?!\w)", " ", t)
    palabras = _sin_repeticion(t.split(), marca)
    palabras = [w for w in palabras if w not in ("ml", "mls")]
    # números sueltos que en realidad son los ml ("Bleu de Chanel 100") o códigos de temporada ("26"),
    # y letras sueltas ("C", "H") que algunas tiendas agregan. La "y" se queda: es el perfume Y de YSL.
    palabras = [w for w in palabras if not (
        (w.isdigit() and (int(w) == ml or w in TAMANOS_COMUNES or 20 <= int(w) <= 29)) or
        w in LETRAS_SUELTAS)]
    palabras = [w for i, w in enumerate(palabras) if i == 0 or w != palabras[i - 1]]
    while palabras and palabras[0] in {"de", "du", "des", "x", "con", "&", "and", "en", "a"}:
        palabras.pop(0)
    while len(palabras) > 1 and (palabras[-1] in PALABRAS_CHICAS or palabras[-1] in ARTICULOS):
        palabras.pop()

    return {
        "nombre": " ".join(palabras),
        "concentracion": conc or "",
        "ml": ml,
        "presentacion": _presentacion(titulo, pistas),
        "genero": _genero(titulo, pistas),
    }


def _clave(marca: Marca, nombre: str, conc: str) -> str:
    """La 'huella' del perfume: igual en todas las tiendas aunque lo escriban distinto."""
    sacar = set(IGNORAR_AL_COMPARAR)
    for v in marca.todas():
        sacar.update(v.split())
    # Las palabras se ordenan: "Wanted The Most" y "The Most Wanted" quedan iguales.
    palabras = sorted({w for w in comparable(nombre).split() if w not in sacar})
    if not palabras:
        # Si no queda nada, la "marca" era en realidad la línea: "Hugo EDP" (Hugo Boss) no es "Boss EDP".
        palabras = sorted({w for w in comparable(nombre).split() if w not in IGNORAR_AL_COMPARAR})
    return f"{comparable(marca.nombre)}|{' '.join(palabras)}|{comparable(conc)}"


# El título dice que es de mujer (no alcanza con la categoría de la tienda, que a veces está mal)
DICE_MUJER = re.compile(r"\b(for her|her|woman|women|femme|mujer|donna|pour elle|femenin[oa]|w)\b")
# Una corrección que lleva a un nombre de hombre ("Scandal Pour Homme Absolu") no se aplica
# a lo que el título dice que es de mujer ("Scandal Absolu Her"): son perfumes distintos.
NOMBRE_DE_HOMBRE = re.compile(r"\b(homme|uomo|men|him|man)\b")
NOMBRE_DE_MUJER = re.compile(r"\b(donna|femme|woman|her|elle)\b")
DICE_HOMBRE = re.compile(r"\b(for him|him|homme|men|man|uomo|hombre|masculino|m (?:edp|edt|parfum|elixir))\b")

PALABRAS_GENERO = {"homme", "pour", "uomo", "man", "men", "him", "for", "femme", "donna", "woman", "her", "elle"}


def _unir_por_genero(perfumes: Dict[str, dict]) -> None:
    grupos = defaultdict(list)
    for clave, p in perfumes.items():
        marca_c, nombre_c, conc_c = clave.split("|")
        reducido = " ".join(sorted(w for w in nombre_c.split() if w not in PALABRAS_GENERO))
        grupos[(marca_c, reducido, conc_c)].append(clave)
    for claves in grupos.values():
        if len(claves) < 2:
            continue
        genero = lambda k: (perfumes[k]["_generos"].most_common(1) or [("", 0)])[0][0]
        por_genero = defaultdict(list)
        for k in claves:
            por_genero[genero(k)].append(k)
        # los que no dicen género se suman al grupo más grande
        sin = por_genero.pop("", [])
        if sin and por_genero:
            mayor = max(por_genero, key=lambda g: sum(len(perfumes[k]["pubs"]) for k in por_genero[g]))
            por_genero[mayor].extend(sin)
        elif sin:
            por_genero[""] = sin
        for ks in por_genero.values():
            if len(ks) < 2:
                continue
            ks.sort(key=lambda k: -len(perfumes[k]["pubs"]))
            destino = perfumes[ks[0]]
            for k in ks[1:]:
                otro = perfumes.pop(k)
                destino["pubs"].extend(otro["pubs"])
                destino["_nombres"].update(otro["_nombres"])
                destino["_generos"].update(otro["_generos"])


def _separar(texto: str):
    """'Le Male EDP Intense' -> ('le male', 'Eau de Parfum Intense').
    Si el texto no dice concentración, devuelve None (= cualquiera)."""
    t = re.sub(r"\ble (?:parfum|perfum)\b", "leparfum", minusculas(texto))
    if "leparfum" in t:
        return re.sub(r"\s+", " ", t).strip(), ""
    conc, t = _concentracion(t)
    # igual que en analizar(): "Intense" se suma solo a EDP, EDT y Parfum ("Bottled Intense Elixir" es un Elixir)
    if conc in ("Eau de Parfum", "Eau de Toilette", "Parfum") and re.search(r"\bintense\b|\bintenso\b", t):
        conc += " Intense"
        t = re.sub(r"\bintense\b|\bintenso\b", " ", t)
    return re.sub(r"\s+", " ", t).strip(), conc


def _palabras_clave(marca: Marca, nombre: str) -> str:
    return _clave(marca, nombre, "").split("|")[1]


def _empieza_con_marca(nombre: str, marca: Marca) -> bool:
    c = comparable(nombre)
    return any(c == v or c.startswith(v + " ") for v in marca.todas())


# Si al sacar la marca del nombre queda solo una de estas palabras, la marca se deja:
# "Dior Homme", "Versace Pour Homme", "Hugo Man", "Valentino Uomo Born in Roma".
PRIMERAS_GENERICAS = {"homme", "pour", "man", "men", "donna", "uomo", "femme", "woman", "he", "she", "sport"}


def _sin_marca_adelante(base: str, marca: Marca) -> str:
    """'Dior Dune' -> 'Dune'; 'Armani Code' -> 'Code'; pero 'Dior Homme' queda igual."""
    candidatas = [marca.nombre] + [v for v in marca.variantes if " " in v or marca.nombre.lower() in v.lower()]
    if " " in marca.nombre:   # "Hugo Boss": "Hugo" y "Boss" son líneas, no se sacan solas
        candidatas = [marca.nombre] + [v for v in marca.variantes if " " in v]
    for v in sorted({x for x in candidatas}, key=len, reverse=True):
        resto = re.sub(rf"^{re.escape(v)}\s+", "", base, flags=re.I)
        if resto != base and resto.strip():
            if comparable(resto).split()[0] in PRIMERAS_GENERICAS:
                return base
            return resto
    return base


def _cargar_referencia(marcas: List[Marca]) -> Dict[str, list]:
    """Lee referencia.txt: {marca: [(palabras_clave, nombre_para_mostrar, genero)]}."""
    ruta = os.path.join(CARPETA, "referencia.txt")
    salida: Dict[str, list] = {}
    if not os.path.exists(ruta):
        return salida
    for renglon in open(ruta, encoding="utf-8"):
        renglon = renglon.strip()
        if not renglon or renglon.startswith("#") or renglon.count("|") < 1:
            continue
        partes = [x.strip() for x in renglon.split("|")]
        marca_txt, nombre = partes[0], partes[1]
        genero_ref = partes[2] if len(partes) > 2 else ""
        marca = next((m for m in marcas if m.coincide(marca_txt) or comparable(marca_txt).replace(" ", "") in [v.replace(" ", "") for v in m.todas()]), None)
        if marca is None:
            continue
        nombre = re.sub(r"\(\d{4}\)|\b(19|20)\d{2}\b", " ", nombre)          # años: "(2024)", "2011"
        t = minusculas(nombre)
        for patron, bien in ARREGLOS:
            t = re.sub(patron, bien, t)
        nombre_sin_conc, _ = _separar(t)
        nombre_sin_conc = re.sub(rf"(?<!\w)(?:{RELLENO})(?!\w)", " ", nombre_sin_conc)
        palabras = _palabras_clave(marca, nombre_sin_conc)
        # el nombre para mostrar: sin la concentración, sin años
        mostrar = nombre
        for _, patron in CONCENTRACIONES:
            mostrar = re.sub(rf"(?i)\b(?:{patron})\b(\s+intense)?", " ", mostrar) if not re.search(r"(?i)\ble parfum\b", mostrar) else mostrar
        mostrar = re.sub(r"\s+", " ", mostrar).strip(" -–")
        mostrar = re.sub(r"\bNo (\d{1,2})\b", r"N°\1", mostrar)
        mostrar = _sin_marca_adelante(mostrar, marca)
        if palabras:
            salida.setdefault(marca.nombre, []).append((palabras, mostrar, genero_ref))
    return salida


MASCULINAS = {"homme", "he", "him", "men", "man", "uomo"}
FEMENINAS = {"femme", "she", "her", "women", "woman", "donna"}
# palabras que pueden sobrar en el nombre de la tienda / faltar respecto de la referencia
PUEDEN_SOBRAR = MASCULINAS | FEMENINAS | {"pour", "for", "x", "talla", "talle", "new", "edition"}
PUEDEN_FALTAR = MASCULINAS | FEMENINAS | {"with", "eau", "de", "the", "w", "by", "pour", "for"}


def _parecida(a: str, b: str) -> bool:
    """¿'a' es un error de tipeo de 'b'? (letras cambiadas de lugar, una de más o de menos)."""
    return sorted(a) == sorted(b) or (min(len(a), len(b)) >= 4 and SequenceMatcher(None, a, b).ratio() >= 0.85)


def _es_error_de_tipeo(nuestro: str, ref: str) -> bool:
    """Compara palabra por palabra. Cada palabra distinta tiene que ser un error de tipeo
    de una palabra de la referencia; lo que sobra o falta solo puede ser relleno
    ("with", "he", "pour", números...). No une si mezcla palabras de hombre y de mujer."""
    o, r = set(nuestro.split()), set(ref.split())
    sobran, faltan = o - r, r - o
    if not sobran and not faltan:
        return False
    if (sobran | faltan) & MASCULINAS and (sobran | faltan) & FEMENINAS:
        return False
    for w in sorted(sobran):
        pareja = next((f for f in faltan if _parecida(w, f)), None)
        if pareja:
            faltan.discard(pareja)
        elif not (w in PUEDEN_SOBRAR or w.isdigit() or (len(w) == 1 and w not in "kqy")):
            return False
    if any(f not in PUEDEN_FALTAR for f in faltan):
        return False
    return len(o & r) >= 1


UNIDOS_POR_PARECIDO: list = []   # para revisar a mano qué se unió "por parecido"


def _mover(perfumes: Dict[str, dict], desde: str, hacia: str) -> None:
    """Une el perfume `desde` dentro de `hacia` (o lo renombra si `hacia` no existe)."""
    if desde == hacia:
        return
    p = perfumes.pop(desde)
    if hacia not in perfumes:
        perfumes[hacia] = p
        return
    d = perfumes[hacia]
    d["pubs"].extend(p["pubs"])
    d["_nombres"].update(p["_nombres"])
    d["_generos"].update(p["_generos"])
    if p.get("_mostrar") and not d.get("_mostrar"):
        d["_mostrar"] = p["_mostrar"]


def agrupar(pubs: List[dict], marcas: List[Marca], corr: Correcciones) -> Dict[str, dict]:
    """Junta las publicaciones en perfumes. Devuelve {clave: perfume}."""
    por_nombre = {m.nombre: m for m in marcas}
    perfumes: Dict[str, dict] = {}

    # ── 1. Correcciones manuales (correcciones.txt) ──────────────────────────
    # · "Acqua di Gio Homme => Acqua di Gio": renombra, y cada concentración queda aparte.
    # · "Le Male EDP => Le Male Le Parfum": solo se aplica a esa concentración.
    # · Si la izquierda dice concentración y la derecha no ("Wanted EDT => Wanted"), todo lo
    #   que coincida pasa a ser UN perfume, que se muestra exactamente como lo escribiste.
    unir = {}
    for (marca_txt, izquierda), correcto in corr.unir:
        m = next((m for m in marcas if marca_txt in m.todas()), None)
        if m:
            nombre_izq, conc_izq = _separar(izquierda)
            nombre_der, conc_der = _separar(correcto)
            fijo = conc_der is None and conc_izq is not None
            unir.setdefault((comparable(m.nombre), _palabras_clave(m, nombre_izq)), []).append(
                (conc_izq, nombre_der, conc_der, correcto.strip(), fijo))

    # Las correcciones que dicen la concentración van antes que las generales del mismo nombre
    # ("Born in Roma Uomo EDP => ..." antes que "Valentino Uomo Born in Roma => ...").
    for lista_c in unir.values():
        lista_c.sort(key=lambda e: e[0] is None)

    for pub in pubs:
        marca = por_nombre.get(pub["marca"])
        if marca is None:
            continue
        if any(x and x in comparable(pub["titulo"]) for x in corr.ignorar):
            continue
        a = analizar(pub, marca)
        if a is None:
            continue
        mostrar = None
        if not a["nombre"]:
            a["nombre"] = minusculas(marca.nombre)   # "Intenso EDP": el nombre es la marca
        candidatas = [e for e in unir.get((comparable(marca.nombre), _palabras_clave(marca, a["nombre"])), [])
                      if e[0] is None or e[0] == a["concentracion"]]
        titulo_c = comparable(pub["titulo"])
        # Una corrección que lleva a un nombre de mujer ("Code Donna") solo se aplica a lo que el título
        # dice que es de mujer ("Code Woman"); el resto ("Code EDP" de hombre) sigue como está.
        if not DICE_MUJER.search(titulo_c):
            candidatas = [e for e in candidatas if not NOMBRE_DE_MUJER.search(comparable(e[3]))]
        if len({bool(NOMBRE_DE_HOMBRE.search(comparable(e[3]))) for e in candidatas}) > 1:
            # Hay una corrección para la versión de hombre y otra para la de mujer del mismo nombre
            # ("Scandal EDP Intense" → Scandal Intense / Scandal Pour Homme Intense): decide el título.
            de_hombre = bool(DICE_HOMBRE.search(titulo_c))
            candidatas = [e for e in candidatas if bool(NOMBRE_DE_HOMBRE.search(comparable(e[3]))) == de_hombre]
        for conc_izq, nombre_der, conc_der, texto, fijo in candidatas:
            if NOMBRE_DE_HOMBRE.search(comparable(texto)) and DICE_MUJER.search(titulo_c):
                continue
            if conc_izq is None or conc_izq == a["concentracion"]:
                a["nombre"] = nombre_der
                if conc_der is not None:
                    a["concentracion"] = conc_der
                elif fijo:
                    a["concentracion"] = "fijo"
                # (texto, exacto): exacto = se muestra tal cual, sin agregarle la concentración
                mostrar = (texto, fijo or conc_der is not None)
                break
        if not a["nombre"]:
            a["nombre"] = minusculas(marca.nombre)
        clave = _clave(marca, a["nombre"], a["concentracion"])
        if a["genero"] == "Femenino" and DICE_MUJER.search(comparable(pub["titulo"])):
            # La versión de mujer de un perfume de hombre ("Scandal Elixir for Her", "Code Woman")
            # tiene el mismo nombre una vez que se sacan "for her"/"woman". Se guarda aparte por ahora;
            # en el paso 3b se decide si es otro perfume o el mismo.
            m_c, n_c, c_c = clave.split("|")
            clave = f"{m_c}|{n_c} ~f|{c_c}"
        p = perfumes.setdefault(clave, {"marca": marca.nombre, "_nombres": Counter(),
                                        "_generos": Counter(), "concentracion": a["concentracion"],
                                        "pubs": []})
        if mostrar and not p.get("_mostrar"):
            p["_mostrar"] = mostrar
        p["_nombres"][a["nombre"]] += 1
        if a["genero"]:
            p["_generos"][a["genero"]] += 1
        pub.update(ml=a["ml"], presentacion=a["presentacion"])
        p["pubs"].append(pub)

    # ── 2. Nombres de referencia (referencia.txt, catálogo de Perfumetto) ────
    # Si el perfume coincide con uno de la referencia, se muestra con ese nombre.
    # Si coincide CASI (errores de tipeo: "Powerfull", "Aqua di Gio", "Stronger You Spices"),
    # se une al correcto.
    referencia = _cargar_referencia(marcas)
    for clave in list(perfumes):
        if clave not in perfumes or perfumes[clave].get("_mostrar") or " ~f|" in clave:
            continue
        marca_c, nombre_c, conc_c = clave.split("|")
        refs = referencia.get(perfumes[clave]["marca"], [])
        exacto = next((r for r in refs if r[0] == nombre_c), None)
        if exacto:
            perfumes[clave]["_ref"] = exacto[1]
            continue
        if len(nombre_c) < 4 or not refs:
            continue
        genero_p = (perfumes[clave]["_generos"].most_common(1) or [("", 0)])[0][0]
        candidatos = [r for r in refs if _es_error_de_tipeo(nombre_c, r[0])
                      and not (genero_p and r[2] and "Unisex" not in (genero_p, r[2]) and genero_p != r[2])]
        if len(candidatos) == 1:
            r = candidatos[0]
            nueva = f"{marca_c}|{r[0]}|{conc_c}"
            UNIDOS_POR_PARECIDO.append((perfumes[clave]["marca"], sorted(perfumes[clave]["_nombres"])[0], r[1], conc_c))
            _mover(perfumes, clave, nueva)
            perfumes[nueva]["_ref"] = r[1]

    # ── 3. Tiendas que no dicen la concentración ("Layton" a secas) ──────────
    # se unen a la versión de ese perfume que tiene más tiendas.
    for clave in [k for k, p in perfumes.items() if not p["concentracion"]]:
        marca_c, nombre_c, _ = clave.split("|")
        candidatos = [k for k, p in perfumes.items()
                      if p["concentracion"] and k.split("|")[:2] == [marca_c, nombre_c]]
        if candidatos:
            _mover(perfumes, clave, max(candidatos, key=lambda k: len(perfumes[k]["pubs"])))

    # ── 3b. Versión de mujer de un perfume de hombre ────────────────────────
    # Si el perfume "base" es de hombre (y tiene más publicaciones), lo que las tiendas marcaron
    # como de mujer es otro perfume (Code ≠ Code Woman) y queda aparte, con "for Her" en el nombre.
    # Si la base es de mujer (o no existe), es el mismo perfume y se vuelve a juntar.
    for clave in [k for k in perfumes if " ~f|" in k]:
        base = clave.replace(" ~f|", "|")
        if base in perfumes:
            g = (perfumes[base]["_generos"].most_common(1) or [("", 0)])[0][0]
            # Solo si la base es de verdad de hombre: si la parte "de mujer" tiene más publicaciones,
            # el perfume es de mujer y alguna tienda lo marcó mal como de hombre (J'adore, L'Interdit).
            if g == "Masculino" and len(perfumes[base]["pubs"]) >= len(perfumes[clave]["pubs"]):
                perfumes[clave]["_para_ella"] = True
                continue
        _mover(perfumes, clave, base)

    # ── 4. Homme / pour Homme / Uomo / Femme del mismo género ────────────────
    # "Eros EDT" = "Eros pour Homme EDT"; "Light Blue" (mujer) ≠ "Light Blue pour Homme".
    _unir_por_genero(perfumes)

    # ── 5. Nombre para mostrar ────────────────────────────────────────────────
    for p in perfumes.values():
        marca = por_nombre[p["marca"]]
        if p.get("_mostrar"):
            base, exacto = p["_mostrar"]
        elif p.get("_ref"):
            base, exacto = p["_ref"], False
        else:
            # el nombre más usado; si alguna tienda le puso la marca adelante, preferimos el que no
            base = sorted(p["_nombres"].items(),
                          key=lambda kv: (_empieza_con_marca(kv[0], marca), -kv[1], len(kv[0])))[0][0]
            base, exacto = _lindo(_sin_marca_adelante(base, marca)), False
        if p.get("_para_ella") and not re.search(r"\b(her|femme|woman|women|donna|elle|mujer)\b", comparable(base)):
            base += " for Her"
        p["_base"], p["_exacto"] = base, exacto
        if p["concentracion"] == "fijo":
            p["concentracion"] = ""

    # La concentración va en el nombre solo si ese perfume existe en varias
    # ("Sauvage EDT" y "Sauvage EDP"); si existe en una sola, no hace falta.
    # (Elixir y Extrait son parte del nombre: siempre se muestran.)
    sin_conc = lambda p: comparable(_separar(p["_base"])[0])
    cuantos = Counter((p["marca"], sin_conc(p)) for p in perfumes.values())
    for p in perfumes.values():
        varias = cuantos[(p["marca"], sin_conc(p))] > 1 or p["concentracion"] in ("Elixir", "Extrait de Parfum")
        if p["_exacto"] or not varias or not p["concentracion"]:
            p["nombre"] = p["_base"]
        else:
            p["nombre"] = f"{p['_base']} {p['concentracion']}"
        generos = p.pop("_generos")
        p["genero"] = generos.most_common(1)[0][0] if generos else ""
        for k in ("_nombres", "_mostrar", "_ref", "_base", "_exacto", "_para_ella"):
            p.pop(k, None)
    return perfumes
