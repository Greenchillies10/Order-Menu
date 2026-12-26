// "+ Add More Dishes" on the Order Received page, offered only while the status is received or preparing.
// The only thing written is order_additions/<orderId>/<key>: { items: [{ id, n, p, q }], note, createdAt }.
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const rs = n => '₹' + Number(n).toLocaleString('en-IN');
const OPEN = ['received', 'preparing'];

export function addMoreDishes({ before, matches, label, getMenu, getOrder, getDb }) {
  const style = document.createElement('style');
  style.textContent = `#addMore{margin-top:12px}#addSent{font-weight:700;color:var(--leaf);margin:8px 0 0}
#addBox{width:min(96vw,460px);max-height:94vh;max-height:94dvh;overflow:auto;background:var(--card);color:var(--ink);border:1px solid var(--line);border-radius:14px;padding:12px;text-align:left}
#addBox::backdrop{background:#000a}#addBox .top{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px}#addBox h2{margin:0}
#addBox .chips{display:flex;gap:6px;overflow-x:auto;padding-bottom:4px}#addBox .chips button{flex:none;border-radius:22px;white-space:nowrap}
#addBox [aria-pressed=true]{background:var(--leaf);border-color:var(--leaf);color:var(--on)}
#addBox .rows{height:36vh;overflow:auto;border:1px solid var(--line);border-radius:8px;margin:6px 0;padding:0 8px}
#addBox .upi{border:2px solid #e0a100;border-radius:8px;padding:8px;margin:0 0 8px;font-size:.9rem}
#addBox .sum{font-weight:800;margin:0 0 8px}#addBox [role=status]{color:var(--red);margin:6px 0 0}`;
  document.head.append(style);

  const button = document.createElement('button');
  button.type = 'button'; button.id = 'addMore'; button.className = 'go'; button.hidden = true;
  button.textContent = '+ Add More Dishes';
  const sentLine = document.createElement('p');
  sentLine.id = 'addSent'; sentLine.hidden = true; sentLine.setAttribute('role', 'status');
  before.before(button, sentLine);

  const box = document.createElement('dialog');
  box.id = 'addBox';
  box.setAttribute('aria-labelledby', 'addTitle');
  box.innerHTML = `<div class="top"><h2 id="addTitle">Add More Dishes</h2><button type="button" data-shut>✕ Close</button></div>
    <p class="upi" hidden>Extra items will be added to your bill (payable via UPI/Cash on delivery or pickup).</p>
    <input type="text" inputmode="search" autocomplete="off" data-find placeholder="Search dish or initials..." aria-label="Search dishes">
    <div class="chips"></div><div class="rows"></div>
    <input data-note maxlength="200" placeholder="Note (optional)" aria-label="Note, optional">
    <p class="sum" aria-live="polite"></p><button type="button" class="go" data-send>Send Additional Order</button><p role="status"></p>`;
  document.body.append(box);
  const q = s => box.querySelector(s);
  const find = q('[data-find]'), note = q('[data-note]'), send = q('[data-send]');
  const say = t => { q('[role=status]').textContent = t || '' };

  let status = '', forId = '', picks = {}, cat = 'All', sending = false;
  const allowed = () => { const o = getOrder(); return !!o.id && o.own && OPEN.includes(status) };

  // Dishes switched on. A menu with no "on" field at all falls back to the stock flags.
  function dishes() {
    const all = Object.entries(getMenu() || {});
    const hasOn = all.some(([, m]) => 'on' in m);
    return all.filter(([, m]) => (!hasOn || m.on === true) && m.inStock !== false && !m.catOff)
      .sort(([, a], [, b]) => (a.o ?? Infinity) - (b.o ?? Infinity))
      .map(([id, m]) => ({ id, m, n: label(m), p: Number(m.p), c: m.c }));
  }

  function paint() {
    const on = dishes(), loaded = Object.keys(getMenu() || {}).length > 0;
    // A pick that has since been switched off is dropped.
    if (loaded) for (const id of Object.keys(picks)) if (!on.some(d => d.id === id)) delete picks[id];
    const cats = ['All', ...new Set(on.map(d => d.c))];
    if (!cats.includes(cat)) cat = 'All';
    const query = find.value.trim();
    const chips = q('.chips'), left = chips.scrollLeft;
    chips.innerHTML = cats.map(c => `<button type="button" data-chip="${esc(c)}" aria-pressed="${c === cat}">${esc(c)}</button>`).join('');
    chips.scrollLeft = left;
    // A search looks through the whole menu.
    const shown = on.filter(d => query ? matches(d.m.n, d.c, query) : cat === 'All' || d.c === cat);
    q('.rows').innerHTML = shown.map(d => {
      const n = picks[d.id] || 0;
      return `<div class="dish${n ? ' sel' : ''}"><span>${esc(d.n)}<small>${rs(d.p)}</small></span><span class="qty"><button type="button" data-dish="${esc(d.id)}" data-step="-1" aria-label="Remove one ${esc(d.n)}" ${n ? '' : 'disabled'}>−</button><b>${n}</b><button type="button" data-dish="${esc(d.id)}" data-step="1" aria-label="Add one ${esc(d.n)}">+</button></span></div>`;
    }).join('') || `<p>${loaded ? 'No matching dish.' : 'Loading the menu…'}</p>`;
    const chosen = items(on);
    q('.sum').textContent = chosen.length ? `${chosen.reduce((t, i) => t + i.q, 0)} item(s) · ${rs(chosen.reduce((t, i) => t + i.p * i.q, 0))}` : 'No items added yet.';
    send.disabled = sending || !chosen.length;
  }
  const items = (on = dishes()) => on.filter(d => picks[d.id]).map(d => ({ id: d.id, n: d.n, p: d.p, q: picks[d.id] }));

  button.onclick = () => {
    if (!allowed()) return;
    q('.upi').hidden = getOrder().payment !== 'UPI';
    say(sending ? 'Your last addition is still sending…' : '');
    sentLine.hidden = true;
    paint();
    box.showModal();
  };
  box.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    if ('shut' in b.dataset) return box.close();
    if ('chip' in b.dataset) { cat = b.dataset.chip; find.value = ''; q('.rows').scrollTop = 0; return paint() }
    if ('step' in b.dataset) {
      const id = b.dataset.dish, n = Math.min(50, Math.max(0, (picks[id] || 0) + Number(b.dataset.step)));
      if (n) picks[id] = n; else delete picks[id];
      say(); paint();
    }
  });
  find.addEventListener('input', paint);

  send.onclick = async () => {
    const chosen = items(), { id } = getOrder(), { api, database, online } = getDb();
    if (sending || !chosen.length || !allowed()) return;
    if (!api || !database || !online) return say('You are offline. Check your internet and try again.');
    sending = true; paint(); say('Sending…');
    // A slow connection still delivers the first send, so a second one is not offered.
    const slow = setTimeout(() => say('Still sending. Keep this page open and do not send it again.'), 8000);
    try {
      await api.set(api.push(api.ref(database, 'order_additions/' + id)), { items: chosen, note: note.value.trim().slice(0, 200), createdAt: api.serverTimestamp() });
      if (getOrder().id === id) {
        picks = {}; note.value = ''; find.value = ''; say(); box.close();
        sentLine.textContent = '✓ Additional order sent. Your bill updates when the shop receives it.';
        sentLine.hidden = false;
      }
    } catch { say('Not sent. Please try again or call the shop.') }
    clearTimeout(slow);
    sending = false;
    if (box.open) paint();
  };

  return {
    status(value) {
      const { id } = getOrder();
      if (id !== forId) { forId = id; picks = {}; note.value = ''; sentLine.hidden = true }
      status = value;
      button.hidden = !allowed();
      if (button.hidden && box.open) {
        box.close();
        sentLine.textContent = 'Dishes can no longer be added to this order. Please call the shop.';
        sentLine.hidden = false;
      }
    },
    refresh() { if (box.open) paint() }
  };
}
