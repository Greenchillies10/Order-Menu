// Out-of-stock alerts for this phone's orders. The only thing written is order_alerts/<orderId>/choice.
const KEY = 'alertOrders';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const rs = n => '₹' + Number(n).toLocaleString('en-IN');
const get = (k, f) => { try { return JSON.parse(localStorage.getItem(k)) ?? f } catch { return f } };
const set = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)) } catch {} };
const watching = new Set(), live = {}, sent = {}, finished = new Set(), rung = new Set();
let api, root, box, shown = '', menu = null, menuAsked = false, ui = null;

// Phones only allow sound after the customer has touched the page.
let audio = null;
const unlock = () => { try { audio ||= new (window.AudioContext || window.webkitAudioContext)(); audio.resume() } catch {} };
addEventListener('pointerdown', unlock);
addEventListener('keydown', unlock);
function ring() {
  navigator.vibrate?.([200, 100, 200]);
  if (!audio) return;
  try {
    [880, 1175].forEach((f, i) => {
      const o = audio.createOscillator(), g = audio.createGain(), at = audio.currentTime + i * .18;
      o.frequency.value = f; g.gain.setValueAtTime(.25, at); g.gain.exponentialRampToValueAtTime(.001, at + .35);
      o.connect(g).connect(audio.destination); o.start(at); o.stop(at + .36);
    });
  } catch {}
}

const sum = items => items.reduce((t, i) => t + i.p * i.q, 0);
const list = (items, total) => items.map(i => `<div class="l"><span>${esc(i.q)} × ${esc(i.n)}</span><span>${i.p ? rs(i.p * i.q) : 'At counter'}</span></div>`).join('') + `<div class="l"><b>Total</b><b>${rs(total)}</b></div>`;
const hit = (a, i) => i.n === a.itemName && i.p === a.price;
const oldQty = a => a.items.filter(i => hit(a, i)).reduce((t, i) => t + Number(i.q), 0) || 1;

// The order after the reply: the missing dish is replaced once by the pick, or removed.
function result(a, pick, qty) {
  let placed = false;
  const items = Object.values(a.items).flatMap(i => {
    if (!hit(a, i)) return [i];
    if (!pick || placed) return [];
    placed = true;
    return [{ n: pick.n, p: pick.p, q: qty }];
  });
  return { items, total: sum(items) };
}

// Dishes switched on. If the menu has no "on" field at all, stock flags are used instead.
function dishes(a) {
  const all = Object.entries(menu || {});
  const hasOn = all.some(([, m]) => 'on' in m);
  const full = m => all.filter(([, x]) => x.n === m.n).length > 1 ? `${m.n} (${m.c})` : m.n;
  const original = all.find(([, m]) => Number(m.p) === Number(a.price) && (full(m) === a.itemName || m.n === a.itemName))?.[1];
  const on = all.filter(([, m]) => (hasOn ? m.on === true : true) && m.inStock !== false && !m.catOff && m !== original && full(m) !== a.itemName)
    .sort(([, x], [, y]) => (x.o ?? Infinity) - (y.o ?? Infinity))
    .map(([id, m]) => ({ id, n: full(m), c: m.c, p: Number(m.p) }));
  return { on, category: original?.c };
}

// How the change affects what the customer pays.
function money(orderId, a, next) {
  const d = next - sum(Object.values(a.items)), pay = get('orderPay:' + orderId, null);
  if (pay?.paid) return d > 0 ? `${rs(d)} extra payable on delivery` : d < 0 ? `${rs(-d)} refund / balance credit` : 'No extra to pay';
  const change = d > 0 ? ` (${rs(d)} more)` : d < 0 ? ` (${rs(-d)} less)` : ' (no change)';
  return (pay ? 'New total payable: ' : 'New bill total: ') + rs(next) + change;
}

async function reply(id, a, pick, qty) {
  box.querySelectorAll('button').forEach(x => x.disabled = true);
  sent[id] = result(a, pick, qty);
  set('alertSent:' + id, sent[id]);
  const write = data => api.set(api.ref(root, `order_alerts/${id}/choice`), { ...data, chosenAt: api.serverTimestamp() });
  const swap = pick && { action: 'swap', chosenId: pick.id };
  try {
    if (!pick) await write({ action: 'drop' });
    else await write({ ...swap, item: { n: pick.n, p: pick.p }, qty }).catch(e => {
      // Older database rules allow only chosenId. Safe only when nothing would be lost.
      if (/permission/i.test(e.message) && a.options?.[pick.id] && qty === oldQty(a)) return write(swap);
      throw e;
    });
  } catch {
    delete sent[id]; set('alertSent:' + id, null);
    box.querySelectorAll('button').forEach(x => x.disabled = false);
    const note = box.querySelector('[role=status]');
    if (note) note.textContent = 'Not sent. Check your internet and tap again, or call us.';
  }
}

// Redraws only the changing parts, so the search box keeps its text and the keyboard stays open.
function paintPicker() {
  const { id, a } = ui, { on, category } = dishes(a);
  const suggested = Object.entries(a.options || {}).map(([k, o]) => ({ id: k, n: o.n, p: Number(o.p), c: menu?.[k]?.c }));
  const cats = [...(suggested.length ? ['Suggested'] : []), ...(category ? ['Same Category'] : []), 'All', ...new Set(on.map(m => m.c))];
  if (!cats.includes(ui.cat)) ui.cat = cats[0];
  const q = ui.query.trim().toLowerCase();
  // A search looks through the whole menu.
  const from = q || ui.cat === 'All' ? on : ui.cat === 'Suggested' ? suggested : on.filter(m => m.c === (ui.cat === 'Same Category' ? category : ui.cat));
  const rows = from.filter(m => !q || [m.n, `${m.n} ${m.c || ''}`].some(t => t.toLowerCase().includes(q) || (t.toLowerCase().match(/[a-z0-9]+/g) || []).map(w => w[0]).join('').startsWith(q)));
  box.querySelector('.chips').innerHTML = cats.map(c => `<button type="button" data-cat="${esc(c)}" aria-pressed="${c === ui.cat}">${esc(c)}</button>`).join('');
  box.querySelector('.rows').innerHTML = rows.map(m => `<button type="button" data-id="${esc(m.id)}" aria-pressed="${m.id === ui.pick?.id}"><span>${esc(m.n)}</span><span>${rs(m.p)}</span></button>`).join('') || `<p>${menu ? 'No matching dish.' : 'Loading the menu…'}</p>`;
  // A pick that has since been switched off is cleared.
  if (ui.pick && menu) ui.pick = [...on, ...suggested].find(m => m.id === ui.pick.id) || null;
  box.querySelector('[data-qty]').textContent = ui.qty;
  box.querySelector('.money').textContent = ui.pick ? money(id, a, result(a, ui.pick, ui.qty).total) : 'Pick a replacement above, or cancel this item.';
  const ok = box.querySelector('[data-swap]');
  ok.disabled = !ui.pick;
  ok.textContent = ui.pick ? `Swap to ${ui.qty} × ${ui.pick.n}` : 'Confirm Swap';
  box.querySelector('[data-drop]').textContent = ui.sure ? `Tap again to cancel · ${money(id, a, result(a, null).total)}` : 'Cancel This Item';
  rows.forEach(m => box.querySelector(`.rows [data-id="${CSS.escape(m.id)}"]`).onclick = () => { ui.pick = m; ui.sure = false; paintPicker() });
  box.querySelectorAll('[data-cat]').forEach(b => b.onclick = () => { ui.cat = b.dataset.cat; ui.query = ''; box.querySelector('input').value = ''; paintPicker() });
}

function picker(id, a) {
  const same = ui?.id === id && ui.a.itemName === a.itemName;
  ui = same ? { ...ui, a } : { id, a, pick: null, qty: oldQty(a), cat: '', query: '', sure: false };
  box.innerHTML = `<div><h2>⚠ ${esc(a.itemName)} is not available</h2><input type="search" placeholder="Search the menu…" aria-label="Search the menu"><div class="chips"></div><div class="rows"></div>
    <div class="qtyrow"><span>Quantity</span><button type="button" data-less aria-label="Less">−</button><b data-qty></b><button type="button" data-more aria-label="More">+</button></div>
    <p class="money" aria-live="polite"></p><button type="button" class="go" data-swap></button><button type="button" data-drop></button><p role="status"></p></div>`;
  const input = box.querySelector('input');
  input.value = ui.query;
  input.oninput = () => { ui.query = input.value; paintPicker() };
  const step = d => { ui.qty = Math.min(50, Math.max(1, ui.qty + d)); paintPicker() };
  box.querySelector('[data-less]').onclick = () => step(-1);
  box.querySelector('[data-more]').onclick = () => step(1);
  box.querySelector('[data-swap]').onclick = () => reply(id, ui.a, ui.pick, ui.qty);
  box.querySelector('[data-drop]').onclick = () => { if (!ui.sure) { ui.sure = true; return paintPicker() } reply(id, ui.a, null) };
  paintPicker();
}

function draw() {
  if (!box) {
    document.head.insertAdjacentHTML('beforeend', `<style>#oosAlert{position:fixed;inset:0;z-index:90;background:#000a;display:flex;align-items:center;justify-content:center;padding:10px}#oosAlert[hidden]{display:none}#oosAlert>div{background:var(--card);color:var(--ink);border:3px solid #e0a100;border-radius:14px;padding:12px;width:100%;max-width:440px;max-height:94vh;max-height:94dvh;overflow:auto}#oosAlert h2{margin:0 0 8px}#oosAlert button{width:100%;margin-top:6px}#oosAlert .l{display:flex;justify-content:space-between;gap:8px;padding:4px 0}#oosAlert .chips{display:flex;gap:6px;overflow-x:auto}#oosAlert .chips button{width:auto;flex:none;margin:0;border-radius:22px;white-space:nowrap}#oosAlert .rows{height:30vh;overflow:auto;border:1px solid var(--line);border-radius:8px;margin:6px 0;padding:0 6px}#oosAlert .rows button{display:flex;justify-content:space-between;gap:8px;text-align:left}#oosAlert [aria-pressed=true]{background:var(--leaf);border-color:var(--leaf);color:var(--on)}#oosAlert .qtyrow{display:flex;align-items:center;gap:10px}#oosAlert .qtyrow span{flex:1}#oosAlert .qtyrow button{width:48px;margin:0}#oosAlert .money{font-weight:800;margin:8px 0 0}</style>`);
    box = document.createElement('div');
    box.id = 'oosAlert'; box.setAttribute('role', 'alertdialog'); box.setAttribute('aria-modal', 'true');
    document.body.append(box);
  }
  const done = [...watching].find(id => get('alertDone:' + id, null));
  const id = done || Object.keys(live).find(k => !finished.has(k));
  box.hidden = !id;
  if (!id) return void (shown = '');
  const state = done ? get('alertDone:' + done, null) : null, a = live[id];
  const sign = id + JSON.stringify(state || a);
  if (sign === shown) return;
  shown = sign;
  if (state) {
    ui = null;
    box.innerHTML = `<div><h2>Order updated</h2>${list(state.items, state.total)}<button type="button">OK</button></div>`;
    box.querySelector('button').onclick = () => { set('alertDone:' + done, null); draw() };
    return;
  }
  if (a.choice) { ui = null; return void (box.innerHTML = '<div><h2>Reply sent</h2><p>Waiting for the counter to confirm…</p></div>') }
  if (!rung.has(id + a.itemName)) { rung.add(id + a.itemName); ring() }
  if (!menuAsked) {
    menuAsked = true;
    api.onValue(api.ref(root, 'public_menu'), s => { menu = s.val() || {}; if (ui && !box.hidden) paintPicker() }, () => { menuAsked = false; menu = {}; if (ui) paintPicker() });
  }
  picker(id, a);
}

export function watchAlerts(orderId, db, database) {
  api = db; root = database;
  const saved = get(KEY, []).filter(x => Date.now() - x.at < 12 * 36e5);
  if (orderId && !saved.some(x => x.id === orderId)) saved.push({ id: orderId, at: Date.now() });
  set(KEY, saved);
  for (const { id } of saved) {
    if (watching.has(id)) continue;
    watching.add(id);
    // A delivered or cancelled order asks for nothing more.
    api.onValue(api.ref(root, 'order_status/' + id), s => {
      const v = s.val(), status = v?.status ?? v;
      status === 'delivered' || status === 'cancelled' ? finished.add(id) : finished.delete(id);
      if (live[id]) draw();
    }, () => {});
    api.onValue(api.ref(root, 'order_alerts/' + id), s => {
      const a = s.val();
      if (a?.items && a.itemName) live[id] = a;
      else {
        delete live[id];
        // Gone after our reply: the counter has applied it.
        const mine = sent[id] || get('alertSent:' + id, null);
        if (mine) { set('alertDone:' + id, mine); set('alertSent:' + id, null); delete sent[id] }
      }
      draw();
    }, () => {});
  }
}
