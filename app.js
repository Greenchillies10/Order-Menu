import { firebaseConfig, MENU_PATH, ORDERS_PATH, SDK, isConfigured } from './firebase-config.js';
import { createNotifier } from './push.js';
import { cartBar, customBar } from './cartbar.js?v=3';
import { orderTracker } from './tracker.js?v=4';
import { addMoreDishes } from './addmore.js?v=1';
import { openUpi, closeUpi, forget as forgetUpi, pending as pendingUpi, validUpiId } from './upi.js?v=1';
import { menuCard } from './menucard.js?v=3';
import { pickOnMap, landmarkSearch, readMapLink, isPoint } from './mappick.js?v=3';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const rs = n => '₹' + Number(n).toLocaleString('en-IN');
const say = t => $('msg').textContent = t || '';
// Custom items carry no price: the counter enters it before billing.
let extra = [];
let gps = '';
let menu = {}, cart = {}, loaded = false, online = false, api = null, database = null, notify = () => {};

const available = id => menu[id] && menu[id].inStock !== false && !menu[id].catOff;
// "Chicken" appears in several categories, so repeated names carry their category.
const label = m => Object.values(menu).filter(x => x.n === m.n).length > 1 ? `${m.n} (${m.c})` : m.n;
const order = m => m.o ?? Infinity;
const chosen = () => [...Object.entries(cart).map(([id, q]) => ({ id, n: label(menu[id]), p: Number(menu[id].p), q })), ...extra.map(x => ({ ...x, p: 0 }))];
const isCustom = id => id.startsWith('custom-');
const priceText = i => i.p > 0 ? rs(i.p * i.q) : 'Price at counter';
const addCustom = (n, q) => { extra.push({ id: 'custom-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7), n, q }); say(); draw() };
const total = () => chosen().reduce((t, i) => t + i.p * i.q, 0);

// Dishes are often stored as "Chicken" under "Non-Veg Fried Rice", so "Chicken Fried Rice" is searched too.
const matches=(name,category,query)=>{
 const q=query.trim().toLowerCase();
 return !q||[name,name+' '+String(category||'').replace(/^(non[- ]?)?veg\s+/i,'')].some(t=>{t=t.toLowerCase();return t.includes(q)||(t.match(/[a-z0-9]+/g)||[]).map(w=>w[0]).join('').startsWith(q)});
};
const fold=(c,n,open,extra='',selected=0,data='')=>`<button type="button" class="cathead" data-head="${esc(c)}" ${data} aria-expanded="${!!open}">${open?'▼':'▶'}<span>${esc(c)}${extra}</span>${selected?`<em>${selected} selected</em>`:''}<small>${n} dish${n===1?'':'es'}</small></button>`;
let opened = new Set(), wasSearching = false;
const drawer = cartBar({ host: $('shop'), onOpen: () => sendLabel() });
// Adding keeps the menu still while the cart above it grows.
customBar({ after: document.querySelector('.find'), onAdd: (n, q) => { const top = $('menu').getBoundingClientRect().top; addCustom(n, q); scrollBy({ top: $('menu').getBoundingClientRect().top - top, behavior: 'instant' }) } });
let orderId = '', paidBy = '';
const addMore = addMoreDishes({
  before: $('summary'), matches, label,
  getMenu: () => menu,
  // A shared tracking link may follow the order but not add to it.
  getOrder: () => ({ id: orderId, own: ownOrder, payment: paidBy }),
  getDb: () => ({ api, database, online })
});
const track = orderTracker($('summary'), { share: true, onStatus: s => addMore.status(s) });
drawer.footer.append($('send'));
// The same cooking note as on the page, also offered just above the drawer's button.
const drawerNote = $('note').cloneNode();
drawerNote.id = 'drawerNote';
drawer.sum.before(drawerNote);
drawerNote.addEventListener('input', () => { $('note').value = drawerNote.value });
$('note').addEventListener('input', () => { drawerNote.value = $('note').value });
drawerNote.value = $('note').value;
function drawCart() {
  const items = chosen();
  $('cartBox').hidden = !items.length;
  const count = items.reduce((t, i) => t + i.q, 0);
  for (const id of ['mcOpen', 'quickOpen']) {
    if (count) $(id).dataset.n = `${count} selected`;
    else delete $(id).dataset.n;
  }
  // The drawer names the category on every line, as in "Veg (Veg Noodles)".
  drawer.update(items.map(({ id, n, p, q }) => ({ name: isCustom(id) ? n : `${menu[id].n} (${menu[id].c})`, price: p, qty: q, minus: `data-id="${esc(id)}" data-d="-1"`, plus: `data-id="${esc(id)}" data-d="1"` })));
}

// A tap on the Menu Card adds one of that dish.
const card = menuCard({
  menu: () => loaded ? menu : null, available: id => available(id), label: m => label(m),
  add: id => {
    if ($('shop').hidden || !available(id) || (cart[id] || 0) >= 50) return false;
    cart[id] = (cart[id] || 0) + 1; say(); draw(); return true;
  },
  qty: id => cart[id] || 0,
  sub: id => { if (cart[id] > 1) cart[id]--; else delete cart[id]; say(); draw() }
});
// Both menu buttons sit under Cash / UPI. Both views share the one cart.
$('mcOpen').textContent = '📖 Browse Menu Card';
$('browseSlot').append($('mcOpen'));
$('quickOpen').onclick = () => {
  const show = $('quick').hidden;
  $('quick').hidden = !show;
  $('quickOpen').setAttribute('aria-expanded', show);
};
// The owner picks the theme in Order-Counter; it is remembered so reloads do not flash.
function applyTheme(name) {
  const classic = name === 'classic';
  document.documentElement.classList.toggle('classic', classic);
  document.querySelector('meta[name=theme-color]').content = classic ? '#14603a' : '#FAF6EE';
  try { localStorage.setItem('customerTheme', classic ? 'classic' : 'premium') } catch {}
}
function draw() {
  if (!loaded) return;
  card.refresh();
  const searching = !!$('find').value.trim();
  const catQty = c => Object.entries(cart).reduce((t, [id, q]) => t + (menu[id]?.c === c ? q : 0), 0);
  // Categories follow the printed menu, including dishes added later.
  const categories = [...new Set(Object.values(menu).sort((a, b) => order(a) - order(b)).map(m => m.c))];
  // Clearing a search folds the list again, leaving categories with selected dishes open.
  if (wasSearching && !searching) opened = new Set(categories.filter(catQty).slice(0, 1));
  wasSearching = searching;
  const dishes = Object.entries(menu)
    .filter(([, m]) => !m.catOff && matches(m.n, m.c, $('find').value))
    .sort(([, a], [, b]) => order(a) - order(b));
  const row = ([id, m]) => {
    const q = cart[id] || 0, out = !available(id);
    const controls = out ? '<small>Out of stock</small>'
      : `<span class="qty"><button type="button" data-id="${esc(id)}" data-d="-1" aria-label="Remove one ${esc(label(m))}" ${q ? '' : 'disabled'}>−</button><b>${q}</b><button type="button" data-id="${esc(id)}" data-d="1" aria-label="Add one ${esc(label(m))}">+</button></span>`;
    return `<div class="dish${out ? ' out' : ''}${q ? ' sel' : ''}"><span>${esc(m.n)}<small>${rs(m.p)}</small></span>${controls}</div>`;
  };
  $('menu').innerHTML = categories.map(c => {
    const rows = dishes.filter(([, m]) => m.c === c), open = searching || opened.has(c);
    return rows.length ? `<div class="cat">${fold(c, rows.length, open, '', catQty(c))}</div>` + (open ? rows.map(row).join('') : '') : '';
  }).join('') || `<small>${Object.keys(menu).length ? 'No matching dish.' : 'The menu is not available yet.'}</small>`;
  drawCart();
  showMode();
}

document.addEventListener('click', e => {
  const b = e.target.closest('button[data-d]');
  if (!b) return;
  const id = b.dataset.id, x = extra.find(i => i.id === id);
  const q = Math.min(50, Math.max(0, (x ? x.q : cart[id] || 0) + Number(b.dataset.d)));
  if (x) { if (q) x.q = q; else extra = extra.filter(i => i !== x) }
  else if (q && available(id)) cart[id] = q; else delete cart[id];
  // Keeps the menu still under the finger when the cart above it grows or shrinks.
  const keep = !!b.closest('#menu, #cartSheet'), before = $('menu').getBoundingClientRect().top;
  say(); draw();
  if (keep) scrollBy({ top: $('menu').getBoundingClientRect().top - before, behavior: 'instant' });
});
$('find').addEventListener('input', draw);
document.addEventListener('click', e => {
  const h = e.target.closest('[data-head]');
  if (e.target.closest('[data-clear]')) { $('find').value = ''; draw() }
  if (!h || wasSearching) return;
  const name = h.dataset.head, top = h.getBoundingClientRect().top;
  opened = new Set(opened.has(name) ? [] : [name]);
  draw();
  const now = [...$('menu').querySelectorAll('[data-head]')].find(x => x.dataset.head === name);
  if (now) scrollBy({ top: now.getBoundingClientRect().top - top, behavior: 'instant' });
});
$('form').addEventListener('input', e => {
  say();
  (e.target.closest('#payment') || e.target).classList.remove('missing');
});
$('phone').addEventListener('input', () => {
  let d = $('phone').value.replace(/\D/g, '');
  if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
  if (d.length === 11 && d[0] === '0') d = d.slice(1);
  $('phone').value = d.slice(0, 10);
});

// ---- Sunday location gate and Call Restaurant button. Days are counted in India time.
const CONFIG_PATH = 'public_config';
let config = null, clockOffset = 0, checked = '', shopCfg = null, lockedHostel = '';
const same = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
const isSunday = () => new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Kolkata', weekday: 'short' }).format(Date.now() + clockOffset) === 'Sun';
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(Date.now() + clockOffset);
const minutes = t => /^\d\d:\d\d$/.test(t || '') ? Number(t.slice(0, 2)) * 60 + Number(t.slice(3)) : null;
const clock = t => { const m = minutes(t); return `${Math.floor(m / 60) % 12 || 12}:${t.slice(3)} ${m < 720 ? 'AM' : 'PM'}` };
// A closing time earlier than the opening time runs past midnight.
function between(open, close) {
  const from = minutes(open), to = minutes(close);
  if (from === null || to === null || from === to) return true;
  const now = minutes(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(Date.now() + clockOffset));
  return from < to ? now >= from && now < to : now >= from || now < to;
}
// 'open', 'locked' (Sunday, covered hostel), 'pick', 'closed', 'closedtoday', 'sunhours', 'hours', 'paused' or 'wait'.
function view() {
  if (!config) return 'wait';
  if (config.closedDate === today()) return 'closedtoday';
  if (config.paused) return 'paused';
  const sunday = isSunday(), limited = sunday && !(config.sundayAllOrders ?? config.sundayAll);
  if (limited && !config.sundaySpecial) return 'closed';
  // Shop hours cover Monday to Saturday only; Sunday has its own opening and closing times.
  if (sunday) { if (!between(config.sundayOpen, config.sundayClose)) return 'sunhours' }
  else if (config.hoursOn && !between(config.openTime, config.closeTime)) return 'hours';
  if (!limited) return 'open';
  if (!shopCfg) return 'wait';
  return covered(checked) ? 'locked' : 'pick';
}
const covered = name => {
  const list = Object.values(config?.sundayPlaces || {}).filter(Boolean);
  return !!name && (list.length ? list : [config?.sundayPlace]).some(p => same(p, name));
};
const GATE = {
  wait: 'Loading…',
  closedtoday: 'Sorry, we are closed today. Please visit us again!',
  closed: 'Sorry, Sunday online orders are closed. We reopen on Monday!',
  paused: 'Online orders are temporarily paused due to high rush. Please check back shortly!',
};
function gate() {
  const v = view(), active = v === 'open' || v === 'locked';
  $('shop').hidden = !active || !$('done').hidden;
  $('gate').hidden = active || !$('done').hidden;
  if (!active) {
    drawer.close();
    const text = v === 'sunhours' ? `Sunday orders are accepted from ${clock(config.sundayOpen)} to ${clock(config.sundayClose)}. Please visit us during these hours.` : v === 'hours' ? `We are currently closed. Online orders are accepted from ${clock(config.openTime)} to ${clock(config.closeTime)}.` : v === 'pick' ? (checked ? 'Sorry, Sunday delivery is unavailable for this location — see you on Monday!' : 'Choose your Sunday delivery location') : GATE[v];
    $('gateText').textContent = text; $('gateText').hidden = !text;
    $('sundayList').hidden = v !== 'pick';
    markHostel();
  }
  lockHostel(v === 'locked' ? pickedHostel().name : '');
  const tel = String(config?.phone || '').replace(/[^\d+]/g, '');
  // The header button stays available outside ordering hours and on the tracking screen.
  $('call').hidden = !tel;
  if (tel) $('call').href = 'tel:' + tel; else $('call').removeAttribute('href');
  return active;
}
// An allowed Sunday hostel fixes the order to Hostel Delivery at that hostel.
function lockHostel(name) {
  if (name === lockedHostel) return;
  lockedHostel = name;
  $('hostel').readOnly = !!name;
  if (name) { $('hostel').value = name; $('hostel').classList.remove('missing') }
  markHostel(); showMode();
}
$('sundayList').addEventListener('change', () => {
  checked = $('sundayList').value;
  if (gate()) { scrollTo(0, 0); resumeUpi() }
});
$('changeHostel').onclick = () => { checked = ''; $('hostel').value = ''; gate(); scrollTo(0, 0) };
// A page left open moves into or out of Sunday without a reload.
setInterval(gate, 30000);
document.addEventListener('visibilitychange', gate);

// The confirmation is kept for this tab, so a refresh does not bring back the order form.
const DONE = 'confirmedOrder', LAST = 'lastOrder';
const stored = k => { try { return JSON.parse(localStorage.getItem(k)) } catch { return null } };
const validId = id => /^[\w-]{10,40}$/.test(id || '') ? id : '';
let ownOrder = true;
// Lets a home delivery customer send WhatsApp's own current location for this order.
const wa = document.createElement('div');
wa.hidden = true;
wa.innerHTML = '<a class="go" target="_blank" rel="noopener" style="display:block;border-radius:8px;padding:12px;margin-top:8px;text-decoration:none;font-weight:700">📍 Share Live Location on WhatsApp</a><small>In WhatsApp, send this message, then tap 📎 → Location.</small>';
$('close').before(wa);
let waOrder = null;
function showWa() {
  let tel = String(config?.phone || '').replace(/\D/g, '').replace(/^0/, '');
  if (tel.length === 10) tel = '91' + tel;
  wa.hidden = !(waOrder && tel.length >= 11);
  if (!wa.hidden) wa.firstChild.href = `https://wa.me/${tel}?text=${encodeURIComponent(`Hello, this is ${waOrder.name}. Order ID: ${waOrder.id}. I am sharing my delivery location.`)}`;
}
const showDone = saved => {
  const h = v => String(v).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), row = (a, b, c = '') => `<div class="row2 ${c}"><span>${h(a)}</span><span>${h(b)}</span></div>`;
  let o; try { o = JSON.parse(saved) } catch {}
  if (o?.shared) $('summary').innerHTML = '<div data-live></div>';
  else if (o?.items) $('summary').innerHTML = row('Name', o.name) + row('Phone', o.phone) + row('Location', o.location) + row('Payment', o.payment) + '<div class="tear"></div><div data-live data-note="' + h(o.note || '') + '">' + o.items.map(i => row(`${i.q} × ${i.n}`, priceText(i))).join('') + (o.note ? row('Note', o.note) : '') + row(o.items.some(i => !(i.p > 0)) ? 'Total (+ custom items)' : 'Grand Total', rs(o.amount), 'grand') + '</div>';
  else $('summary').textContent = saved;
  orderId = o?.id || '';
  const pay = stored('orderPay:' + orderId);
  paidBy = o?.payment || pay?.payment || (pay?.paid ? 'UPI' : '');
  track(orderId, api, database, ownOrder);
  waOrder = ownOrder && o?.deliveryMode === 'delivery' && orderId ? o : null;
  showWa();
  // A refresh or a saved bookmark comes back to this order.
  if (orderId) history.replaceState(null, '', '?orderId=' + encodeURIComponent(orderId));
  drawer.close(); $('shop').hidden = true; $('gate').hidden = true; $('done').hidden = false; scrollTo(0, 0);
};
const last = stored(LAST), linked = validId(new URLSearchParams(location.search).get('orderId'));
let kept = null;
try { kept = sessionStorage.getItem(DONE) } catch {}
if (linked) {
  const mine = [kept, last?.receipt].find(r => { try { return JSON.parse(r).id === linked } catch { return false } });
  // Opened from a shared link on another phone: only the live order is shown.
  ownOrder = !!mine || !!stored('orderPay:' + linked);
  showDone(mine || JSON.stringify({ id: linked, items: [], amount: 0, shared: true }));
} else if (kept) showDone(kept);
else if (validId(last?.id) && Date.now() - last.at < 6 * 36e5) { $('resume').href = '?orderId=' + encodeURIComponent(last.id); $('resume').hidden = false }
$('newOrder').onclick = () => {
  try { sessionStorage.removeItem(DONE) } catch {}
  location.href = location.pathname;
};

const need = (id, text) => {
  drawer.close(); say(text);
  $(id).classList.add('missing');
  $(id).focus({ preventScroll: true });
  $(id).scrollIntoView({ behavior: 'smooth', block: 'center' });
};
// Order mode, shop delivery settings and the distance minimum.
const mode = () => document.querySelector('[name=mode]:checked').value;
const distance = () => {
  const c = shopCfg;
  if (!isPoint(gps) || c?.lat == null || c.lng == null) return null;
  const [a, b] = gps.split(',').map(Number), r = x => x * Math.PI / 180;
  const h = Math.sin(r(a - c.lat) / 2) ** 2 + Math.cos(r(c.lat)) * Math.cos(r(a)) * Math.sin(r(b - c.lng) / 2) ** 2;
  return Math.round(12742 * Math.asin(Math.sqrt(h)) * 100) / 100;
};
const blocked = () => {
  const d = distance();
  if (mode() !== 'delivery' || d === null) return '';
  if (shopCfg.minOrderEnabled !== true) return '';
  const tier = [...(shopCfg.tiers || [])].sort((a, b) => a.km - b.km).find(t => d <= t.km), more = tier ? tier.min - total() : 0;
  return more > 0 ? `Add ${rs(more)} more for delivery to your location` : '';
};
const hostel = () => $('hostel').value.trim();
const address = () => mode() === 'takeaway' ? 'Takeaway' : mode() === 'hostel' ? (hostel() ? [hostel(), $('room').value.trim()].filter(Boolean).join(', ') : '') : $('location').value.trim();
// Saved hostels from settings/delivery: { name, enabled } entries (plain names also work).
function hostelEntries() {
  const found = new Map();
  for (const v of Object.values(shopCfg?.hostels || {})) {
    if (!v || v.enabled === false) continue;
    const name = String(typeof v === 'string' ? v : v.name || '').trim();
    if (name) found.set(name.toLowerCase(), { name });
  }
  return [...found.values()];
}
const pickedHostel = () => hostelEntries().find(h => same(h.name, checked));
function markHostel() {
  for (const b of $('hostelChips').children) b.setAttribute('aria-pressed', same(b.textContent, hostel()));
  $('sundayList').value = pickedHostel()?.name || '';
}
function drawHostels() {
  const names = hostelEntries().map(h => h.name);
  const buttons = names.map(n => `<button type="button" aria-pressed="false">${esc(n)}</button>`).join('');
  $('hostelChips').innerHTML = buttons;
  $('sundayList').innerHTML = '<option value="">Choose your Sunday delivery location</option>' + names.map(n => `<option value="${esc(n)}">${esc(n)}</option>`).join('');
  $('hostelList').innerHTML = names.map(n => `<option value="${esc(n)}"></option>`).join('');
  markHostel();
}
$('hostelChips').addEventListener('click', e => {
  const b = e.target.closest('button');
  if (!b) return;
  $('hostel').value = b.textContent;
  $('hostel').classList.remove('missing'); say(); markHostel(); sendLabel();
});
$('hostel').addEventListener('input', markHostel);
function showMode() {
  if (lockedHostel) document.querySelector('[name=mode][value=hostel]').checked = true;
  for (const r of document.querySelectorAll('[name=mode]')) r.disabled = !!lockedHostel && r.value !== 'hostel';
  $('hostelChips').hidden = !!lockedHostel;
  $('changeHostel').hidden = !lockedHostel;
  $('location').hidden = gpsButton.hidden = mapButton.hidden = places.hidden = mode() !== 'delivery';
  $('hostelBox').hidden = $('room').hidden = mode() !== 'hostel';
  sendLabel();
}
// The drawer button says when something above still has to be filled in.
function sendLabel() {
  const ready = $('name').value.trim() && /^\d{10}$/.test($('phone').value) && address() && (mode() !== 'delivery' || gps) && document.querySelector('[name=pay]:checked');
  const block = blocked();
  $('send').disabled = !!block;
  $('send').textContent = block || (ready ? 'Place Order' : 'Scroll to Details');
}

$('form').addEventListener('submit', async e => {
  e.preventDefault();
  if (!gate()) return;
  const name = $('name').value.trim(), phone = $('phone').value, location = address(), items = chosen();
  if (!items.length) return say('Add at least one dish.');
  if (!name) return need('name', 'Enter your name.');
  if (!/^\d{10}$/.test(phone)) return need('phone', 'Enter a 10-digit phone number.');
  if (mode() === 'hostel' && !hostel()) return need('hostel', 'Enter your hostel name.');
  if (!location) return need('location', 'Enter your delivery address or landmark.');
  if (mode() === 'delivery' && !gps) return need('gps', 'Add your location: GPS, landmark search, map pin or Google Maps link.');
  if (mode() === 'delivery' && !shopCfg) return say('Delivery settings are still loading. Try again in a moment.');
  if (blocked()) return say(blocked());
  if (!online) return say('You are offline. Check your internet and try again.');
  const payment = document.querySelector('[name=pay]:checked')?.value, amount = total();
  if (!payment) return need('payment', 'Please choose Cash or UPI to place your order.');
  const order = { name, phone, location, payment, items, total: amount };
  const note = $('note').value.trim().slice(0, 200);
  if (note) order.note = note;
  order.deliveryMode = mode();
  if (mode() === 'hostel') order.hostelName = hostel();
  if (mode() === 'delivery') { order.gps = gps;
    // A link without coordinates also goes in the address, so the owner always receives it.
    const both = `${location} | ${gps}`;
    if (!isPoint(gps) && both.length <= 200) order.location = both;
    const d = distance(); if (d !== null) order.distanceKm = d }
  // Pay first, only when the counter has switched it on and every dish has a price.
  if (payment === 'UPI' && upiReady() && amount > 0 && items.every(i => i.p > 0)) { drawer.close(); say(); return payThenPlace(order) }
  await place(order);
});

// Current location as "lat,lng", required for home delivery.
const gpsButton = document.createElement('button');
gpsButton.type = 'button'; gpsButton.style.cssText = 'width:100%;margin-bottom:8px';
$('location').after(gpsButton);
const mapButton = document.createElement('button');
mapButton.type = 'button'; mapButton.textContent = '🗺️ Adjust Pin on Map'; mapButton.style.cssText = 'width:100%;margin-bottom:8px';
gpsButton.after(mapButton);
const places = document.createElement('div');
places.innerHTML = `<p id="gpsNote" role="status" style="margin:0 0 8px;padding:8px 10px;border:1px solid var(--gold);border-radius:8px" hidden></p><div></div>
<details style="margin-bottom:8px"><summary style="min-height:44px;padding:10px 0;font-weight:700;cursor:pointer">Use Google Maps App</summary>
<a href="https://maps.google.com" target="_blank" rel="noopener" class="call">🗺️ Open Google Maps</a>
<small>Tap your blue dot in Google Maps → Share → Copy link, then paste below.</small>
<div style="display:flex;gap:6px"><input type="url" id="mapLink" placeholder="Paste Google Maps link" aria-label="Paste Google Maps link" style="min-width:0;margin:0"><button type="button" style="flex:none">📋 Paste</button></div><small role="status"></small></details>`;
mapButton.after(places);
const [gpsNote, findBox, fallback] = places.children;
const linkBox = fallback.querySelector('input'), linkNote = fallback.lastElementChild;
// A location chosen by hand wins over a GPS request that is still waiting.
const choose = value => { stopGps(); setGps(value); gpsNote.hidden = true; say() };
landmarkSearch(findBox, () => shopCfg, (at, name) => {
  choose(at);
  linkBox.value = linkNote.textContent = '';
  if (!$('location').value.trim()) $('location').value = name.slice(0, 120);
  sendLabel();
});
let fromLink = '';
function useLink() {
  const value = readMapLink(linkBox.value);
  if (value) choose(fromLink = value);
  else if (fromLink && gps === fromLink) setGps('');
  linkNote.textContent = value ? '✓ Maps location added.' : linkBox.value.trim() ? 'That is not a Google Maps link. Copy it again from Google Maps.' : '';
}
linkBox.oninput = useLink;
linkBox.onkeydown = e => { if (e.key === 'Enter') e.preventDefault() };
fallback.querySelector('button').onclick = async () => {
  try { linkBox.value = await navigator.clipboard.readText(); useLink() }
  catch { linkBox.focus(); linkNote.textContent = 'Long-press the box and choose Paste.' }
};
// The button is never disabled, so a tap can always start again.
const setGps = (link, text) => { gps = link; gpsButton.textContent = text || (link ? '✓ Location added (tap to update)' : '📍 Share Current Location (Required)'); sendLabel() };
gpsButton.id = 'gps';
setGps('');
$('form').addEventListener('change', showMode);
$('form').addEventListener('input', sendLabel);
showMode();

// Each attempt has a number. Replies from an abandoned attempt are ignored.
let gpsRun = 0, gpsTimer = 0, gpsBusy = false;
function stopGps() {
  gpsRun++; gpsBusy = false;
  clearTimeout(gpsTimer);
}
// The button keeps its normal label, so the next tap asks the browser again.
// A location that was already added is kept when updating it fails.
function gpsFailed(denied) {
  stopGps();
  setGps(gps, gps ? '✓ Location added (update failed, tap to retry)' : '');
  gpsNote.textContent = (denied ? 'Browser GPS is blocked' : 'Browser GPS did not respond') + ' — use Google Maps, search your landmark, or drop a pin below.';
  gpsNote.hidden = false; fallback.open = true; say();
}
function openMap() {
  pickOnMap({ shop: shopCfg, current: gps, onPick: choose });
}
mapButton.onclick = openMap;
function locate(precise) {
  stopGps();
  const run = gpsRun;
  gpsBusy = true;
  gpsButton.textContent = precise ? 'Getting your location… (tap to restart)' : 'Still trying… (tap to restart)';
  const found = p => {
    if (run !== gpsRun) return;
    stopGps(); say(); gpsNote.hidden = true;
    document.getElementById('mapPick')?.close();
    setGps(`${p.coords.latitude.toFixed(6)},${p.coords.longitude.toFixed(6)}`);
  };
  const failed = e => {
    if (run !== gpsRun) return;
    if (e.code === 1) gpsFailed(true);
    else if (precise) locate(false);
    else gpsFailed(false);
  };
  // Some phones never call back at all, so there is a separate time limit.
  gpsTimer = setTimeout(() => failed({ code: 3 }), precise ? 15000 : 25000);
  try {
    navigator.geolocation.getCurrentPosition(found, failed, { enableHighAccuracy: precise, timeout: precise ? 12000 : 20000, maximumAge: precise ? 0 : 60000 });
  } catch { gpsFailed(false) }
}
// The location request starts inside the tap itself, so the browser can show its prompt.
gpsButton.onclick = () => {
  if (!navigator.geolocation) return gpsFailed(false);
  say();
  locate(true);
};
// A page brought back from the browser's cache starts with no attempt running.
addEventListener('pageshow', e => { if (e.persisted && gpsBusy) { stopGps(); setGps(gps) } });

const upiReady = () => config?.upiCheckoutEnabled === true && validUpiId(config.upiId);
const payThenPlace = order => openUpi({
  upiId: config.upiId, amount: order.total, order,
  onPaid: async state => {
    if (!gate()) { closeUpi(); return false }
    if (!online) { alert('You are offline. Check your internet and tap again.'); return false }
    const sent = await place({ ...state.order, upiRef: state.ref });
    if (sent) { forgetUpi(); closeUpi() } else alert('Your order was not sent. Please tap again. Do not pay twice.');
    return sent;
  }
});

async function place(details) {
  $('send').disabled = true; say('Sending your order…');
  let sent = false;
  try {
    const order = { ...details, createdAt: api.serverTimestamp() };
    const { name, phone, location, payment, items, total: amount, note = '' } = details;
    let id = '';
    // The counter phone is told only after the order is saved; this never delays the customer.
    const send = data => {
      const ref = api.push(api.ref(database, ORDERS_PATH));
      return api.set(ref, data).then(() => { id = ref.key; notify({ orderId: ref.key, ...data }) });
    };
    const denied = e => /permission/i.test(e.message);
    // Older database rules reject upiRef, and older ones still reject orderType.
    const attempt = order => { const { upiRef, ...plain } = order; return send({ ...order, orderType: 'online' })
      .catch(e => { if (upiRef && denied(e)) return send({ ...plain, orderType: 'online' }); throw e })
      .catch(e => { if (denied(e)) return send(plain); throw e }) };
    await attempt(order);
    const receipt = JSON.stringify({ id, name, phone, location, payment, items, amount, note, deliveryMode: details.deliveryMode });
    try {
      sessionStorage.setItem(DONE, receipt);
      localStorage.setItem(LAST, JSON.stringify({ id, receipt, at: Date.now() }));
      // Tells the swap popup whether money was already paid.
      localStorage.setItem('orderPay:' + id, JSON.stringify({ paid: !!details.upiRef, payment }));
    } catch {}
    ownOrder = true;
    cart = {}; extra = []; stopGps(); setGps(''); linkBox.value = linkNote.textContent = findBox.querySelector('input').value = ''; drawerNote.value = $('note').value = ''; opened.clear(); wasSearching = false; $('find').value = ''; say(); draw();
    showDone(receipt);
    sent = true;
  } catch { say('Your order was not sent. Please try again.') }
  $('send').disabled = false;
  sendLabel();
  return sent;
}

// After a reload in the middle of paying, the payment window comes back once settings are loaded.
let resumed = false;
function resumeUpi() {
  const state = pendingUpi();
  if (resumed || !state || !upiReady() || !gate()) return;
  resumed = true;
  payThenPlace(state.order);
}
$('close').onclick = () => {
  window.close();
  // Still here a moment later means the browser blocked closing the tab.
  setTimeout(() => { $('closeMsg').hidden = false; $('close').hidden = true }, 300);
};

gate();
const closed = text => {
  $('menu').innerHTML = `<small>${text}</small>`; $('send').disabled = true;
  if (view() === 'wait') $('gateText').textContent = text;
};
if (!isConfigured()) closed('Online ordering is not open yet.');
else try {
  const [app, db] = await Promise.all(['app', 'database'].map(n => import(`${SDK}firebase-${n}.js`)));
  api = db;
  database = db.getDatabase(app.initializeApp(firebaseConfig));
  notify = createNotifier(db, database);
  track(orderId, api, database, ownOrder);
  db.onValue(db.ref(database, '.info/connected'), s => online = s.val() === true);
  db.onValue(db.ref(database, '.info/serverTimeOffset'), s => { clockOffset = s.val() || 0; gate() });
  // Missing or unreadable settings mean no call button; on Sunday the hostel list decides.
  db.onValue(db.ref(database, CONFIG_PATH), s => { config = s.val() || {}; applyTheme(config.customerTheme); showWa(); gate(); draw(); resumeUpi() }, () => { config = {}; gate() });
  // Hostels, shop location and minimum order tiers. Missing or unreadable means no minimum and no Sunday hostel.
  db.onValue(db.ref(database, 'settings/delivery'), s => { shopCfg = s.val() || {}; drawHostels(); gate(); sendLabel(); resumeUpi() }, () => { shopCfg = {}; drawHostels(); gate(); sendLabel() });
  db.onValue(db.ref(database, MENU_PATH), s => {
    menu = s.val() || {}; loaded = true;
    const gone = Object.keys(cart).filter(id => !available(id));
    gone.forEach(id => delete cart[id]);
    if (gone.length) say('A dish in your order just went out of stock and was removed.');
    draw();
    addMore.refresh();
  }, () => closed('The menu could not be loaded.'));
} catch { closed('Could not connect. Check your internet and reload the page.') }
