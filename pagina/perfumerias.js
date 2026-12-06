/* ─────────────────────────────────────────────────────────────
   PERFUMERÍAS — datos que se cargan a mano (no los trae actualizar.py)
   - envioGratis: desde qué monto el envío es gratis (en pesos). null = no sabemos.
   - beneficios: página de la tienda con cuotas y promociones bancarias.
   Los montos de envío gratis se tomaron de la lista de AlPerfume (5 dic 2026).
   Las tiendas los cambian seguido: si ves uno distinto en la tienda, cambialo acá.
   ───────────────────────────────────────────────────────────── */
window.PERFUMERIAS = {
  'Rouge':               { envioGratis: 50991,  beneficios: 'https://www.perfumeriasrouge.com/ayuda/medios-pagos' },
  'Juleriaque':          { envioGratis: 150000, beneficios: 'https://www.juleriaque.com.ar/beneficios' },
  'Beauty24':            { envioGratis: 100000, beneficios: null },
  'Pigmento':            { envioGratis: 100000, beneficios: 'https://www.perfumeriaspigmento.com.ar/promociones-bancarias' },
  'Get The Look':        { envioGratis: null,   beneficios: 'https://www.getthelook.com.ar/getthelook/medios-de-pago' },
  'Ruiz y Roca':         { envioGratis: 150000, beneficios: 'https://www.ruizyrocaperfumeria.com/promocionesbancarias' },
  'QPoint':              { envioGratis: 180000, beneficios: 'https://qpoint.com.ar/medios-de-pago/' },
  'Fiorani':             { envioGratis: 100000, beneficios: 'https://www.fiorani.com/contenidos/formas-de-pago' },
  'Farmacity':           { envioGratis: null,   beneficios: 'https://www.farmacity.com/farmacity/medios-de-pago' },
  'El Balcón':           { envioGratis: 150000, beneficios: null },
  'Shop Gallery':        { envioGratis: 230000, beneficios: 'https://www.shopgallery.com/ayuda#beneficios-de-bancos' },
  'Simplicity':          { envioGratis: null,   beneficios: 'https://www.simplicity.com.ar/medios-de-pago' },
  'Farmalife':           { envioGratis: 80000,  beneficios: 'https://www.farmalife.com.ar/promociones-bancarias' },
  'Raffe':               { envioGratis: null,   beneficios: null },
  'La Franco':           { envioGratis: null,   beneficios: null },
  'Farmacia del Pueblo': { envioGratis: null,   beneficios: null },
  'Edition Privée':      { envioGratis: null,   beneficios: null },
  'Lymage':              { envioGratis: null,   beneficios: null },
};
