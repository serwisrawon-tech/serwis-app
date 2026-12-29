// Part suppliers offered in the drop-down. api: prices come from the supplier's official API.
export const SUPPLIERS = [
  { name: 'Inter Cars', api: true, url: (no) => `https://intercars.pl/oferta/search=${btoa(unescape(encodeURIComponent(no)))}` },
  { name: 'Autodoc', url: (no) => `https://www.autodoc.pl/search?keyword=${encodeURIComponent(no)}` },
];
const key = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
export const findSupplier = (name) => SUPPLIERS.find((s) => key(s.name) === key(name));
export const noKey = (no) => String(no || '').toUpperCase().replace(/[^0-9A-Z]/g, '');
