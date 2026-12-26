// Out-of-stock alert and swap. Alerts live at order_alerts/<orderId>.
import { allLines } from './sync.js';

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const sum = a => a.reduce((t, i) => t + i.p * i.q, 0);
const active = o => o && (o.orderType === 'dine-in' ? !o.closedAt : !['Delivered', 'Cancelled'].includes(o.status));

export const oosBtn = (o, i) => active(o) ? `<button type="button" class="mini danger" data-oos="${esc(o.id)}" data-n="${esc(i.n)}" data-p="${Number(i.p)}">Unavailable</button>` : '';

export function initOos({ getOrders, getMenu, label, cloudKey, put, print, say, kotText, after }) {
  let net = null, alerts = {};
  const box = document.createElement('dialog');
  box.id = 'oos';
  document.head.insertAdjacentHTML('beforeend', '<style>#oos{width:min(94vw,480px);max-height:88vh;overflow:auto;background:var(--card);color:var(--ink);border:1px solid var(--line);border-radius:12px;padding:14px}#oos::backdrop{background:#0008}#oos label{display:flex;gap:10px;align-items:center;min-height:42px;border-bottom:1px solid var(--line)}#oos label input{width:22px;height:22px;min-height:0;margin:0}#oos .list{max-height:32vh;overflow:auto}#oos .wide,#oos select{width:100%;margin:8px 0 0}#oosEdit{margin-bottom:12px}</style>');
  document.body.append(box);
  const refTo = id => net.api.ref(net.database, 'order_alerts/' + cloudKey(id));
  const byKey = key => getOrders().find(o => cloudKey(o.id) === key || o.keys?.some(k => cloudKey(k) === key));
  const dishOf = name => getMenu().find(m => label(m) === name) || getMenu().find(m => m.n === name);

  // The customer's own order key that holds this dish, with that order's lines.
  function target(o, n, p) {
    const has = list => list?.some(i => i.n === n && i.p === p);
    if (o.orderType !== 'dine-in') return o.online ? { key: o.id, items: allLines(o) } : null;
    const batches = [{ key: o.keys?.includes(o.id) ? o.id : '', items: o.items }, ...(o.extras || [])];
    const mine = batches.find(x => x.key && has(x.items));
    if (mine) return { key: mine.key, items: mine.items };
    // A dish added at the counter: ask the latest customer on this bill.
    const key = o.keys?.at(-1);
    return key ? { key, items: batches.find(x => has(x.items))?.items || o.items } : null;
  }

  // Replaces or drops every line of one dish, then saves and prints the new KOT.
  async function apply(id, n, p, next) {
    const o = getOrders().find(x => x.id === id);
    if (!active(o)) { say('That order is already closed.'); return true }
    let found = 0;
    const fix = list => (list || []).flatMap(i => {
      if (i.n !== n || i.p !== p) return [i];
      found++;
      return next ? [{ n: next.n, p: next.p, q: i.q }] : [];
    });
    const copy = { ...o, items: fix(o.items) };
    for (const k of ['extras', 'added']) if (o[k]) copy[k] = o[k].map(x => ({ ...x, items: fix(x.items) }));
    if (!found) { say(`${n} is no longer on that order.`); return true }
    delete copy.splitDraft;
    copy.total = sum(allLines(copy));
    const empty = !allLines(copy).length;
    if (empty) Object.assign(copy, { status: 'Cancelled', closedAt: Date.now() });
    if (!await put('orders', copy)) return false;
    after(id);
    const what = next ? `${n} changed to ${next.n}` : `${n} removed`;
    say(`${what}. New total ₹${copy.total}.` + (o.paid === 'Paid' && copy.total !== o.total ? ` Already paid ₹${o.total}: collect or refund the difference.` : ''));
    await print(empty ? `ORDER CANCELLED\n${what}\n\n\n\n` : kotText(copy, `UPDATED ORDER: ${what}`));
    return true;
  }

  async function open(id, n, p) {
    const o = getOrders().find(x => x.id === id);
    if (!active(o)) return;
    const dish = dishOf(n);
    if (dish && dish.on !== false) await put('menu', { ...dish, on: false });
    const choices = getMenu().filter(m => m.on !== false && !m.coff && m.p > 0 && m !== dish && label(m) !== n);
    const to = target(o, n, p);
    box.innerHTML = `<h2>${esc(n)} unavailable</h2><small>${dish ? 'Marked out of stock on the online menu.' : 'Not a menu dish.'}</small>
${to ? `<p><b>Ask the customer (pick 1–3)</b></p><input data-find placeholder="Search dishes"><div class="list">${choices.map(m => `<label><input type="checkbox" value="${esc(m.id)}"><span>${esc(label(m))} · ₹${m.p}</span></label>`).join('')}</div><button type="button" class="wide go" data-do="send">Send to customer</button>` : '<p>This order has no customer phone link.</p>'}
<p><b>Or change it now</b></p><select><option value="">Choose a replacement</option>${choices.map(m => `<option value="${esc(m.id)}">${esc(label(m))} · ₹${m.p}</option>`).join('')}</select>
<button type="button" class="wide" data-do="swap">Swap and print KOT</button><button type="button" class="wide danger" data-do="drop">Drop item and print KOT</button><button type="button" class="wide" data-do="">Close</button>`;
    box.oninput = e => {
      if (e.target.matches('[data-find]')) for (const l of box.querySelectorAll('label')) l.hidden = !l.textContent.toLowerCase().includes(e.target.value.toLowerCase());
      if (e.target.type === 'checkbox' && box.querySelectorAll(':checked[type=checkbox]').length > 3) e.target.checked = false;
    };
    box.onclick = async e => {
      e.stopPropagation();
      const b = e.target.closest('[data-do]');
      if (!b) return;
      const what = b.dataset.do, byId = v => choices.find(m => m.id === v);
      if (what === 'send') {
        const picked = [...box.querySelectorAll(':checked[type=checkbox]')].map(c => byId(c.value));
        if (!picked.length) return alert('Pick at least one dish.');
        if (!net) return alert('Sign in and check the internet first.');
        const key = cloudKey(to.key);
        if (alerts[key] && !confirm('This order already has a waiting alert. Replace it?')) return;
        box.close();
        const items = to.items.map(i => ({ n: i.n, p: i.p, q: i.q }));
        say('Sending the alert…');
        net.api.set(refTo(to.key), { itemName: n, price: p, options: Object.fromEntries(picked.map(m => [cloudKey(m.id), { n: label(m), p: m.p }])), items, total: sum(items), createdAt: Date.now() })
          .then(() => say('Alert sent. Waiting for the customer.'), () => say('Alert not sent. Publish the new database rules.'));
        return;
      }
      if (what === 'swap' && !byId(box.querySelector('select').value)) return alert('Choose a replacement first.');
      const next = what === 'swap' ? byId(box.querySelector('select').value) : null;
      box.close();
      if (!what) return;
      // An older alert for the same dish is now out of date.
      for (const [key, a] of Object.entries(alerts)) if (a.itemName === n && byKey(key)?.id === id) net?.api.remove(refTo(key)).catch(() => {});
      await apply(id, n, p, next && { n: label(next), p: next.p });
    };
    box.showModal();
  }
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-oos]');
    if (!b) return;
    e.preventDefault(); e.stopPropagation();
    open(b.dataset.oos, b.dataset.n, Number(b.dataset.p));
  });

  const busy = new Set();
  async function handle(key, a) {
    const o = byKey(key);
    // Unknown here: leave it for the phone that has the order.
    if (!o || busy.has(key)) return;
    if (!active(o)) return void net.api.remove(refTo(key)).catch(() => {});
    if (!a.choice) return;
    busy.add(key);
    try {
      // Removing inside a transaction lets only one counter phone apply the choice.
      let taken = null;
      const done = await net.api.runTransaction(refTo(key), cur => {
        taken = null;
        if (!cur) return cur;
        if (!cur.choice) return;
        taken = cur;
        return null;
      }, { applyLocally: false });
      if (done.committed && taken) {
        const c = taken.choice, opt = c.action === 'swap' ? taken.options?.[c.chosenId] : null;
        const m = opt && getMenu().find(x => cloudKey(x.id) === c.chosenId);
        if ((c.action === 'drop' || opt) && !await apply(o.id, taken.itemName, taken.price, opt && { n: opt.n, p: m?.p ?? opt.p })) await net.api.set(refTo(key), taken);
      }
    } catch { say('A customer reply could not be applied. It will retry.') }
    busy.delete(key);
  }
  const sweep = () => { if (net) for (const [key, a] of Object.entries(alerts)) handle(key, a) };
  setInterval(sweep, 5000);
  window.oos = {
    watch(api, database) {
      net = { api, database };
      const stop = api.onValue(api.ref(database, 'order_alerts'), s => { alerts = s.val() || {}; sweep() }, () => say('Out-of-stock replies cannot be read. Publish the new database rules.'));
      return () => { stop(); net = null; alerts = {} };
    }
  };
}
