import { firebaseConfig, MENU_PATH, ORDERS_PATH, SDK, isConfigured } from './firebase-config.js';

const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const rs = n => '₹' + Number(n).toLocaleString('en-IN');
const say = t => $('msg').textContent = t || '';
let menu = {}, cart = {}, loaded = false, online = false, api = null, database = null;

const available = id => menu[id] && menu[id].inStock !== false && !menu[id].catOff;
// "Chicken" appears in several categories, so repeated names carry their category.
const label = m => Object.values(menu).filter(x => x.n === m.n).length > 1 ? `${m.n} (${m.c})` : m.n;
const order = m => m.o ?? Infinity;
const chosen = () => Object.entries(cart).map(([id, q]) => ({ id, n: label(menu[id]), p: Number(menu[id].p), q }));
const total = () => chosen().reduce((t, i) => t + i.p * i.q, 0);

// Dishes are often stored as "Chicken" under "Non-Veg Fried Rice", so "Chicken Fried Rice" is searched too.
const matches=(name,category,query)=>{
 const q=query.trim().toLowerCase();
 return !q||[name,name+' '+String(category||'').replace(/^(non[- ]?)?veg\s+/i,'')].some(t=>{t=t.toLowerCase();return t.includes(q)||(t.match(/[a-z0-9]+/g)||[]).map(w=>w[0]).join('').startsWith(q)});
};
const fold=(c,n,open,extra='',selected=0,data='')=>`<button type="button" class="cathead" data-head="${esc(c)}" ${data} aria-expanded="${!!open}">${open?'▼':'▶'}<span>${esc(c)}${extra}</span>${selected?`<em>${selected} selected</em>`:''}<small>${n} dish${n===1?'':'es'}</small></button>`;
let opened = new Set(), wasSearching = false;

function draw() {
  if (!loaded) return;
  const searching = !!$('find').value.trim();
  const catQty = c => Object.entries(cart).reduce((t, [id, q]) => t + (menu[id]?.c === c ? q : 0), 0);
  // Categories follow the printed menu, including dishes added later.
  const categories = [...new Set(Object.values(menu).sort((a, b) => order(a) - order(b)).map(m => m.c))];
  // Clearing a search folds the list again, leaving categories with selected dishes open.
  if (wasSearching && !searching) opened = new Set(categories.filter(catQty));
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
  $('cart').innerHTML = chosen().map(i => `<div class="dish"><span>${i.q} × ${esc(i.n)}</span><b>${rs(i.p * i.q)}</b></div>`).join('') || '<small>Tap + to add dishes.</small>';
  $('total').textContent = rs(total());
  const count = chosen().reduce((t, i) => t + i.q, 0);
  $('count').textContent = `${count} item${count === 1 ? '' : 's'}`;
}

document.addEventListener('click', e => {
  const b = e.target.closest('button[data-d]');
  if (!b) return;
  const id = b.dataset.id, q = Math.min(50, Math.max(0, (cart[id] || 0) + Number(b.dataset.d)));
  if (q && available(id)) cart[id] = q; else delete cart[id];
  say(); draw();
});
$('find').addEventListener('input', draw);
document.addEventListener('click', e => {
  const h = e.target.closest('[data-head]');
  if (e.target.closest('[data-clear]')) { $('find').value = ''; draw() }
  if (!h || wasSearching) return;
  if (!opened.delete(h.dataset.head)) opened.add(h.dataset.head);
  draw();
});
$('form').addEventListener('input', () => say());
$('phone').addEventListener('input', () => {
  let d = $('phone').value.replace(/\D/g, '');
  if (d.length === 12 && d.startsWith('91')) d = d.slice(2);
  if (d.length === 11 && d[0] === '0') d = d.slice(1);
  $('phone').value = d.slice(0, 10);
});

// ---- Sunday location gate and Call Shop button. Days are counted in India time.
const CONFIG_PATH = 'public_config';
let config = null, clockOffset = 0, checked = '';
const same = (a, b) => String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
const isSunday = () => new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Kolkata', weekday: 'short' }).format(Date.now() + clockOffset) === 'Sun';
// 'open', 'locked' (Sunday, confirmed place), 'check', 'wrong', 'closed' or 'wait' (Sunday, settings not loaded yet).
function view() {
  if (!isSunday()) return 'open';
  if (!config) return 'wait';
  if (config.sundayAll) return 'open';
  const place = String(config.sundayPlace || '').trim();
  if (!config.sundaySpecial || !place) return 'closed';
  return !checked ? 'check' : same(checked, place) ? 'locked' : 'wrong';
}
const GATE = {
  wait: 'Loading…',
  check: '',
  wrong: 'Delivery not available today to this location. We reopen on Monday!',
  closed: 'Online Orders are closed on Sundays. We reopen Monday!'
};
function gate() {
  const v = view(), active = v === 'open' || v === 'locked';
  $('shop').hidden = !active || !$('done').hidden;
  $('gate').hidden = active || !$('done').hidden;
  if (!active) {
    $('gateText').textContent = GATE[v]; $('gateText').hidden = !GATE[v];
    $('check').hidden = v !== 'check'; $('again').hidden = v !== 'wrong';
  }
  const box = $('location');
  if (v === 'locked') { box.value = config.sundayPlace.trim(); box.readOnly = true }
  else if (box.readOnly) { box.value = ''; box.readOnly = false }
  const tel = String(config?.phone || '').replace(/[^\d+]/g, '');
  $('call').hidden = !active || !tel;
  if (tel) $('call').href = 'tel:' + tel; else $('call').removeAttribute('href');
  return active;
}
$('check').addEventListener('submit', e => {
  e.preventDefault();
  checked = $('area').value.trim();
  if (checked) gate(); else $('area').focus();
});
$('again').onclick = () => { checked = ''; $('area').value = ''; gate(); $('area').focus() };
// A page left open moves into or out of Sunday without a reload.
setInterval(gate, 30000);
document.addEventListener('visibilitychange', gate);

// The confirmation is kept for this tab, so a refresh does not bring back the order form.
const DONE = 'confirmedOrder';
const showDone = text => { $('summary').textContent = text; $('shop').hidden = true; $('gate').hidden = true; $('done').hidden = false; scrollTo(0, 0) };
try { const kept = sessionStorage.getItem(DONE); if (kept) showDone(kept) } catch {}

const need = (id, text) => { say(text); $(id).focus(); $(id).scrollIntoView({ block: 'center' }) };

$('form').addEventListener('submit', async e => {
  e.preventDefault();
  if (!gate()) return;
  const name = $('name').value.trim(), phone = $('phone').value, location = $('location').value.trim(), items = chosen();
  if (!items.length) return say('Add at least one dish.');
  if (!name) return need('name', 'Enter your name.');
  if (!/^\d{10}$/.test(phone)) return need('phone', 'Enter a 10-digit phone number.');
  if (!location) return need('location', 'Enter your delivery location.');
  if (!online) return say('You are offline. Check your internet and try again.');
  const payment = $('payment').value, amount = total();
  $('send').disabled = true; say('Sending your order…');
  try {
    const order = { name, phone, location, payment, items, total: amount, createdAt: api.serverTimestamp() };
    const send = data => api.set(api.push(api.ref(database, ORDERS_PATH)), data);
    // Database rules published before orderType existed reject the extra field.
    await send({ ...order, orderType: 'online' }).catch(e => { if (/permission/i.test(e.message)) return send(order); throw e });
    const receipt = `Thank you, ${name}. Total ${rs(amount)}, payment by ${payment}. Delivery to ${location}.`;
    try { sessionStorage.setItem(DONE, receipt) } catch {}
    cart = {}; opened.clear(); wasSearching = false; $('find').value = ''; say(); draw();
    showDone(receipt);
  } catch { say('Your order was not sent. Please try again.') }
  $('send').disabled = false;
});
$('close').onclick = () => {
  window.close();
  // Still here a moment later means the browser blocked closing the tab.
  setTimeout(() => { $('closeMsg').hidden = false; $('close').hidden = true }, 300);
};

gate();
$('count').textContent = '0 items'; $('total').textContent = rs(0);
const closed = text => {
  $('menu').innerHTML = `<small>${text}</small>`; $('send').disabled = true;
  if (view() === 'wait') $('gateText').textContent = text;
};
if (!isConfigured()) closed('Online ordering is not open yet.');
else try {
  const [app, db] = await Promise.all(['app', 'database'].map(n => import(`${SDK}firebase-${n}.js`)));
  api = db;
  database = db.getDatabase(app.initializeApp(firebaseConfig));
  db.onValue(db.ref(database, '.info/connected'), s => online = s.val() === true);
  db.onValue(db.ref(database, '.info/serverTimeOffset'), s => { clockOffset = s.val() || 0; gate() });
  // Missing or unreadable settings mean the defaults: no call button, closed on Sunday.
  db.onValue(db.ref(database, CONFIG_PATH), s => { config = s.val() || {}; gate() }, () => { config = {}; gate() });
  db.onValue(db.ref(database, MENU_PATH), s => {
    menu = s.val() || {}; loaded = true;
    const gone = Object.keys(cart).filter(id => !available(id));
    gone.forEach(id => delete cart[id]);
    if (gone.length) say('A dish in your order just went out of stock and was removed.');
    draw();
  }, () => closed('The menu could not be loaded.'));
} catch { closed('Could not connect. Check your internet and reload the page.') }
