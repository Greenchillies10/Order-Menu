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
  d.innerHTML = '<h2>Pick Location on Map</h2><p role="status">Drag the pin (or tap the map) to your street.</p><div style="display:flex;gap:6px"><input type="search" maxlength="100" placeholder="Search Street / Landmark" aria-label="Search street or landmark" style="flex:1;min-width:0;margin:0"><button type="button" disabled>Search</button></div><div data-results></div><button type="button" disabled style="width:100%;margin:6px 0">Center on Me</button><div data-map style="height:45vh"></div><button type="button" class="go" disabled style="margin:8px 0">Use this location</button><button type="button" style="width:100%">Cancel</button>';
  document.body.append(d);
  const [find, me, use, cancel] = d.querySelectorAll('button');
  const query = d.querySelector('input'), results = d.querySelector('[data-results]'), note = d.querySelector('p');
  let map;
  d.addEventListener('close', () => { map?.remove(); d.remove() });
  cancel.onclick = () => d.close();
  d.showModal();
  try {
    const L = await leaflet();
    if (!d.isConnected) return;
    const saved = current ? current.split(',').map(Number) : null;
    // Kannur town is used only until the shop's location has been saved.
    const home = shop?.lat != null && shop.lng != null ? [Number(shop.lat), Number(shop.lng)] : [11.8745, 75.3704];
    const start = saved || home;
    map = L.map(d.querySelector('[data-map]')).setView(start, 17);
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19, attribution: '© OpenStreetMap contributors' }).addTo(map);
    const icon = L.divIcon({ html: '<span style="font-size:36px;line-height:36px">📍</span>', className: '', iconSize: [36, 36], iconAnchor: [18, 34] });
    const pin = L.marker(start, { draggable: true, icon }).addTo(map);
    // The pin must be moved first, so the shop's own position is never sent by mistake.
    const moved = () => use.disabled = false;
    if (saved) moved();
    pin.on('dragend', moved);
    map.on('click', e => { pin.setLatLng(e.latlng); moved() });
    const jump = at => { pin.setLatLng(at); map.setView(at, 17); moved() };
    me.onclick = () => {
      if (!navigator.geolocation) return note.textContent = 'This browser cannot share location. Search or drag the pin instead.';
      note.textContent = 'Getting your location…';
      navigator.geolocation.getCurrentPosition(p => {
        if (!d.isConnected) return;
        jump([p.coords.latitude, p.coords.longitude]); note.textContent = 'Check the pin, then use this location.';
      }, () => { note.textContent = 'Could not get your location. Search or drag the pin instead.' }, { enableHighAccuracy: true, timeout: 12000 });
    };
    // Searches only when asked (OpenStreetMap does not allow search-as-you-type), preferring places near the shop.
    const search = async () => {
      const text = query.value.trim();
      if (!text || find.disabled) return;
      find.disabled = true; results.replaceChildren(); note.textContent = 'Searching…';
      try {
        const [lat, lng] = home, box = [lng - .08, lat + .08, lng + .08, lat - .08].join(',');
        const res = await fetch(`https://nominatim.openstreetmap.org/search?format=jsonv2&limit=4&countrycodes=in&viewbox=${box}&q=${encodeURIComponent(text)}`);
        if (!res.ok) throw new Error();
        const places = await res.json();
        note.textContent = places.length ? 'Tap a result, then adjust the pin.' : 'Nothing found. Try a nearby landmark, or drag the pin.';
        results.replaceChildren(...places.map(p => {
          const b = document.createElement('button');
          b.type = 'button'; b.textContent = p.display_name; b.style.cssText = 'width:100%;margin-top:4px;text-align:left;font-weight:400';
          b.onclick = () => { jump([Number(p.lat), Number(p.lon)]); results.replaceChildren() };
          return b;
        }));
      } catch { note.textContent = 'Search is not available right now. Drag the pin instead.' }
      find.disabled = false;
    };
    find.onclick = search;
    query.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); search() } });
    find.disabled = me.disabled = false;
    use.onclick = () => { const p = pin.getLatLng().wrap(); onPick(`${p.lat.toFixed(6)},${p.lng.toFixed(6)}`); d.close() };
  } catch {
    d.querySelector('p').textContent = 'The map could not load. Check your internet, then close and try again.';
  }
}
