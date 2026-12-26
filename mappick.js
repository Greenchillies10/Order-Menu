// "Pick Location on Map": a Leaflet / OpenStreetMap pin for phones where GPS is unavailable.
const CDN = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/';
export const inAppBrowser = () => !!(window.TelegramWebviewProxy || window.TelegramWebview) || /WhatsApp|Telegram|Instagram|FBAN|FBAV|; wv\)/i.test(navigator.userAgent);
let loading;
const leaflet = () => loading ||= new Promise((ok, fail) => {
  document.head.insertAdjacentHTML('beforeend', `<link rel="stylesheet" href="${CDN}leaflet.min.css">`);
  const s = document.createElement('script');
  s.src = CDN + 'leaflet.min.js';
  s.onload = () => ok(window.L);
  s.onerror = () => { loading = null; s.remove(); fail() };
  document.head.append(s);
});

export async function pickOnMap({ shop, current, onPick }) {
  if (document.getElementById('mapPick')) return;
  const d = document.createElement('dialog');
  d.id = 'mapPick';
  d.style.cssText = 'width:min(600px,96vw);padding:12px;border:1px solid var(--line);border-radius:12px;background:var(--card);color:var(--ink)';
  d.innerHTML = '<h2>Pick Location on Map</h2><p role="status">Drag the pin (or tap the map) to your street.</p><div style="height:55vh"></div><button type="button" class="go" disabled style="margin:8px 0">Use this location</button><button type="button" style="width:100%">Cancel</button>';
  document.body.append(d);
  const [use, cancel] = d.querySelectorAll('button');
  let map;
  d.addEventListener('close', () => { map?.remove(); d.remove() });
  cancel.onclick = () => d.close();
  d.showModal();
  try {
    const L = await leaflet();
    if (!d.isConnected) return;
    const saved = current ? current.split(',').map(Number) : null;
    // Kannur town is used only until the shop's location has been saved.
    const start = saved || (shop?.lat != null && shop.lng != null ? [Number(shop.lat), Number(shop.lng)] : [11.8745, 75.3704]);
    map = L.map(d.querySelector('div')).setView(start, 15);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap contributors' }).addTo(map);
    const icon = L.divIcon({ html: '<span style="font-size:36px;line-height:36px">📍</span>', className: '', iconSize: [36, 36], iconAnchor: [18, 34] });
    const pin = L.marker(start, { draggable: true, icon }).addTo(map);
    // The pin must be moved first, so the shop's own position is never sent by mistake.
    const moved = () => use.disabled = false;
    if (saved) moved();
    pin.on('dragend', moved);
    map.on('click', e => { pin.setLatLng(e.latlng); moved() });
    use.onclick = () => { const p = pin.getLatLng().wrap(); onPick(`${p.lat.toFixed(6)},${p.lng.toFixed(6)}`); d.close() };
  } catch {
    d.querySelector('p').textContent = 'The map could not load. Check your internet, then close and try again.';
  }
}
