// "Pick Location on Map": a Leaflet / OpenStreetMap pin for phones where GPS is unavailable.
const CDN = 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/';
export const inAppBrowser = () => !!(window.TelegramWebviewProxy || window.TelegramWebview) || /WhatsApp|Telegram|Instagram|FBAN|FBAV|; wv\)/i.test(navigator.userAgent);
let loading;
const homeOf = shop => shop?.lat != null && shop.lng != null ? [Number(shop.lat), Number(shop.lng)] : [11.8745, 75.3704];
export const isPoint = v => /^-?\d+(\.\d+)?,-?\d+(\.\d+)?$/.test(v || '');

// Returns "lat,lng", or the link itself when a Google Maps link carries no coordinates, or ''.
export function readMapLink(text) {
  const raw = String(text).match(/https:\/\/\S+/i)?.[0];
  let u; try { u = new URL(raw) } catch { return '' }
  const h = u.hostname.replace(/^www\./, '');
  const short = h === 'maps.app.goo.gl' ? u.pathname.length > 8 : h === 'goo.gl' && /^\/maps\/.{6,}/.test(u.pathname);
  const full = /^maps\.google\.(com|co\.in)$/.test(h) || (/^google\.(com|co\.in)$/.test(h) && /^\/maps(\/|$)/.test(u.pathname));
  if (!short && !full) return '';
  let s = u.href; try { s = decodeURIComponent(s) } catch {}
  const n = '(-?\\d{1,3}\\.\\d+)', pair = n + ',[+ ]*' + n;
  // !3d!4d is the place's own pin; @ is only the middle of the screen, so it comes last.
  for (const p of ['!3d' + n + '!4d' + n, '[?&](?:q|query|ll|destination)=(?:loc:)?' + pair, '/(?:search|place|dir)/' + pair, '@' + pair]) {
    const m = s.match(new RegExp(p));
    if (m && Math.abs(m[1]) <= 90 && Math.abs(m[2]) <= 180) return `${(+m[1]).toFixed(6)},${(+m[2]).toFixed(6)}`;
  }
  return u.href.length <= 120 ? u.href : '';
}

// Live suggestions from Photon (Nominatim does not allow search-as-you-type), near the shop first.
export function landmarkSearch(host, getShop, onPick) {
  host.innerHTML = '<input type="search" maxlength="100" autocomplete="off" placeholder="🔍 Search Street, Junction, or Landmark" aria-label="Search street, junction or landmark" style="margin-bottom:6px"><small role="status"></small><div></div>';
  const [input, note, list] = host.children;
  let timer, run = 0;
  const search = async () => {
    const q = input.value.trim(), mine = ++run;
    list.replaceChildren(); note.textContent = '';
    if (q.length < 3) return;
    note.textContent = 'Searching…';
    try {
      const [lat, lng] = homeOf(getShop());
      const res = await fetch(`https://photon.komoot.io/api/?limit=5&lat=${lat}&lon=${lng}&bbox=${[lng - .3, lat - .3, lng + .3, lat + .3]}&q=${encodeURIComponent(q)}`);
      if (!res.ok) throw new Error();
      const found = (await res.json()).features || [];
      if (mine !== run) return;
      note.textContent = found.length ? 'Tap the nearest match (© OpenStreetMap).' : 'Nothing found. Try a nearby junction, or drop a pin.';
      list.replaceChildren(...found.map(f => {
        const p = f.properties, [x, y] = f.geometry.coordinates, b = document.createElement('button');
        b.type = 'button'; b.style.cssText = 'width:100%;margin-bottom:4px;text-align:left;font-weight:400';
        b.textContent = [...new Set([p.name, p.street, p.district, p.city, p.county].filter(Boolean))].join(', ');
        b.onclick = () => { run++; list.replaceChildren(); note.textContent = ''; input.value = b.textContent; onPick(`${y.toFixed(6)},${x.toFixed(6)}`, b.textContent) };
        return b;
      }));
    } catch { if (mine === run) note.textContent = 'Search is unavailable. Drop a pin instead.' }
  };
  input.oninput = () => { run++; clearTimeout(timer); timer = setTimeout(search, 450) };
  input.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); clearTimeout(timer); search() } };
}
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
  d.innerHTML = '<h2>Pick Location on Map</h2><p role="status">Drag the pin (or tap the map) to your street.</p><div data-find></div><button type="button" disabled style="width:100%;margin:6px 0">Center on Me</button><div data-map style="height:45vh"></div><button type="button" class="go" disabled style="margin:8px 0">Use this location</button><button type="button" style="width:100%">Cancel</button>';
  document.body.append(d);
  const [me, use, cancel] = d.querySelectorAll('button');
  const note = d.querySelector('p');
  let map;
  d.addEventListener('close', () => { map?.remove(); d.remove() });
  cancel.onclick = () => d.close();
  d.showModal();
  try {
    const L = await leaflet();
    if (!d.isConnected) return;
    const saved = isPoint(current) ? current.split(',').map(Number) : null;
    // The shop's saved position (Kannur town until one is saved), unless a point is already chosen.
    const start = saved || homeOf(shop);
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
    landmarkSearch(d.querySelector('[data-find]'), () => shop, at => { jump(at.split(',').map(Number)); note.textContent = 'Drag the pin to fine-tune.' });
    me.disabled = false;
    use.onclick = () => { const p = pin.getLatLng().wrap(); onPick(`${p.lat.toFixed(6)},${p.lng.toFixed(6)}`); d.close() };
  } catch {
    d.querySelector('p').textContent = 'The map could not load. Check your internet, then close and try again.';
  }
}
