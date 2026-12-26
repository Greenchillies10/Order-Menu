// Out-of-stock alerts for this phone's orders. The only thing written is order_alerts/<orderId>/choice.
const KEY = 'alertOrders';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const get = (k, f) => { try { return JSON.parse(localStorage.getItem(k)) ?? f } catch { return f } };
const set = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)) } catch {} };
const watching = new Set(), live = {}, sent = {};
let api, root, box, shown = '';

const list = (items, total) => items.map(i => `<div class="l"><span>${esc(i.q)} × ${esc(i.n)}</span><span>${i.p ? '₹' + i.p * i.q : 'At counter'}</span></div>`).join('') + `<div class="l"><b>Total</b><b>₹${Number(total)}</b></div>`;

function result(a, pick) {
  const items = a.items.flatMap(i => i.n !== a.itemName || i.p !== a.price ? [i] : pick ? [{ n: pick.n, p: pick.p, q: i.q }] : []);
  return { items, total: items.reduce((t, i) => t + i.p * i.q, 0) };
}

function draw() {
  if (!box) {
    document.head.insertAdjacentHTML('beforeend', '<style>#oosAlert{position:fixed;inset:0;z-index:90;background:#000a;display:flex;align-items:center;justify-content:center;padding:12px}#oosAlert[hidden]{display:none}#oosAlert>div{background:var(--card);color:var(--ink);border:3px solid #e0a100;border-radius:14px;padding:16px;width:100%;max-width:440px;max-height:90vh;overflow:auto}#oosAlert button{width:100%;min-height:50px;margin-top:8px}#oosAlert .l{display:flex;justify-content:space-between;gap:8px;padding:4px 0}</style>');
    box = document.createElement('div');
    box.id = 'oosAlert'; box.setAttribute('role', 'alertdialog'); box.setAttribute('aria-modal', 'true');
    document.body.append(box);
  }
  const done = [...watching].find(id => get('alertDone:' + id, null));
  const id = done || Object.keys(live)[0];
  box.hidden = !id;
  if (!id) return void (shown = '');
  const state = done ? get('alertDone:' + done, null) : null, a = live[id];
  const sign = id + JSON.stringify(state || a);
  if (sign === shown) return;
  shown = sign;
  if (state) {
    box.innerHTML = `<div><h2>Order updated</h2>${list(state.items, state.total)}<button type="button">OK</button></div>`;
    box.querySelector('button').onclick = () => { set('alertDone:' + done, null); draw() };
    return;
  }
  if (a.choice) return void (box.innerHTML = '<div><h2>Reply sent</h2><p>Waiting for the counter to confirm…</p></div>');
  box.innerHTML = `<div><h2>⚠ ${esc(a.itemName)} is not available</h2><p>Choose a replacement, or drop it.</p>${Object.entries(a.options || {}).map(([k, o]) => `<button type="button" data-id="${esc(k)}">${esc(o.n)} · ₹${Number(o.p)}</button>`).join('')}<button type="button" data-drop>Drop Item</button><p role="status"></p></div>`;
  box.querySelectorAll('button').forEach(b => b.onclick = async () => {
    const chosenId = b.dataset.id;
    box.querySelectorAll('button').forEach(x => x.disabled = true);
    sent[id] = result(a, chosenId ? a.options[chosenId] : null);
    set('alertSent:' + id, sent[id]);
    try {
      await api.set(api.ref(root, `order_alerts/${id}/choice`), { action: chosenId ? 'swap' : 'drop', ...(chosenId ? { chosenId } : {}), chosenAt: api.serverTimestamp() });
    } catch {
      delete sent[id]; set('alertSent:' + id, null);
      box.querySelectorAll('button').forEach(x => x.disabled = false);
      const note = box.querySelector('[role=status]');
      if (note) note.textContent = 'Not sent. Check your internet and tap again, or call us.';
    }
  });
  box.querySelector('button')?.focus();
}

export function watchAlerts(orderId, db, database) {
  api = db; root = database;
  const saved = get(KEY, []).filter(x => Date.now() - x.at < 12 * 36e5);
  if (orderId && !saved.some(x => x.id === orderId)) saved.push({ id: orderId, at: Date.now() });
  set(KEY, saved);
  for (const { id } of saved) {
    if (watching.has(id)) continue;
    watching.add(id);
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
      if (a && !a.choice) navigator.vibrate?.(200);
    }, () => {});
  }
}
