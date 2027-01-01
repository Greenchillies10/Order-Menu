// Live progress on the confirmation screen. Reads only order_status/<orderId>:
// { status, items, total, deliveryMode, updatedAt }. A plain status word is still accepted.
import { watchAlerts } from './order-alerts.js?v=2';
const AT = { received: 0, preparing: 1, ready: 2, delivered: 3 };
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const rs = n => '₹' + Number(n || 0).toLocaleString('en-IN');

// With share on, the tracker also offers the tracking link and asks the customer to stay on the page.
export function orderTracker(before, { share = false, onStatus = () => {}, prep = () => ({ on: false, mins: 0 }) } = {}) {
  const style = document.createElement('style');
  style.textContent = `#track{margin:16px 0 0}#track ol{display:flex;gap:4px;list-style:none;margin:0;padding:0}#track li{flex:1;min-width:0;border-top:6px solid var(--line);padding-top:6px;font-size:.75rem;color:var(--mute)}#track li.on{border-color:var(--leaf);color:var(--ink)}#track li[aria-current]{font-weight:800}#track li.done{color:var(--leaf);font-weight:800}#track p{margin:8px 0 0;font-size:.85rem;color:var(--mute)}#track .keep{border:2px solid #e0a100;border-radius:8px;padding:10px;margin:12px 0 8px;font-weight:700;color:var(--ink)}#track button{width:100%}#track p[data-eta]{font-size:1.15rem;font-weight:800;color:var(--ink)}#track.cancelled ol,#track.cancelled .keep{display:none}#track.cancelled p[data-note]{color:var(--red);font-weight:800;font-size:1.1rem}`;
  document.head.append(style);
  const box = document.createElement('div');
  box.id = 'track'; box.hidden = true;
  box.innerHTML = '<ol></ol><p data-eta hidden></p><p data-note aria-live="polite"></p>' + (share ? '<p class="keep">Please don\'t close this page if you want to receive live updates.</p><button type="button">🔗 Copy / Share Tracking Link</button>' : '');
  before.before(box);
  let watching = '', stop = null, timer = 0, wait = 3000, mode = '';
  let placed = 0, stageNow = 'received', ownMins = 0;
  // Minutes left are counted from when this phone placed the order. A prepMins on the order wins over the shop's.
  const eta = () => {
    const line = box.querySelector('[data-eta]'), { on, mins } = prep(), total = ownMins || mins;
    line.hidden = !(on && total && placed && (stageNow === 'received' || stageNow === 'preparing'));
    if (line.hidden) return;
    const left = Math.ceil((placed + total * 60000 - Date.now()) / 60000);
    line.textContent = left > 0 ? `⏳ Ready in ~${left} min${left === 1 ? '' : 's'}` : '⏳ Almost ready, any moment now';
  };
  setInterval(eta, 15000);
  document.addEventListener('visibilitychange', eta);

  const button = box.querySelector('button');
  if (button) button.onclick = async () => {
    const url = `${location.origin}${location.pathname}?orderId=${encodeURIComponent(watching)}`;
    try { if (navigator.share) return await navigator.share({ title: 'Track my order', url }) }
    catch (e) { if (e.name === 'AbortError') return }
    try { await navigator.clipboard.writeText(url); button.textContent = 'Link copied ✓' }
    catch { prompt('Copy this tracking link', url) }
  };

  const paint = (stage, note) => {
    const cancelled = stage === 'cancelled', at = AT[stage] ?? 0;
    const steps = ['Order Received', 'Kitchen Preparing', mode === 'takeaway' ? 'Ready for Pickup' : mode === 'delivery' || mode === 'hostel' ? 'Out for Delivery' : 'Out for Delivery', 'Delivered'];
    box.classList.toggle('cancelled', cancelled);
    box.querySelector('ol').innerHTML = steps.map((t, i) => `<li class="${i <= at ? 'on' : ''}${i === 3 && at === 3 ? ' done' : ''}" ${i === at ? 'aria-current="step"' : ''}>${i < at || at === 3 ? '✓ ' : ''}${t}</li>`).join('');
    box.querySelector('[data-note]').textContent = note || (cancelled ? 'This order was cancelled. Please call the shop if this is unexpected.' : at === 3 ? 'Your order is complete. Thank you!' : 'Your order status updates here.');
  };

  const show = value => {
    const v = value && typeof value === 'object' ? value : { status: value };
    mode = v.deliveryMode || mode;
    stageNow = v.status || 'received';
    let info = box.querySelector('[data-call]');
    if (!info) { info = document.createElement('div'); info.dataset.call = ''; box.prepend(info) }
    const no = /^[\w-]{1,40}$/.test(v.invoiceNo || '') ? v.invoiceNo : '';
    if (no) try { localStorage.setItem('inv:' + watching, no) } catch {}
    if (no) for (const r of document.querySelectorAll('#summary .row2')) if (r.firstChild.textContent === 'Invoice No.') r.lastChild.textContent = no;
    info.innerHTML = (no ? `<p><b>Order number: ${no}</b></p>` : '') + (v.awaitingCall ? '<p class="keep">Please call the restaurant to confirm your order before we start preparing it.</p>' : '');
    if (v.awaitingCall) db.get(db.ref(database, 'public_config/phone')).then(s => {
      const tel = String(s.val() || '').replace(/[^\d+]/g, ''), p = info.querySelector('.keep');
      if (tel && p) p.insertAdjacentHTML('beforeend', ` <a href="tel:${tel}">📞 Call${no ? ' about ' + no : ''}</a>`);
    }).catch(() => {});
    ownMins = Number(v.prepMins) > 0 ? Math.round(Number(v.prepMins)) : 0;
    paint(stageNow);
    eta();
    // Only a status actually saved by the counter is passed on.
    onStatus(v.status || '');
    const live = before.querySelector('[data-live]');
    if (!live || !v.items) return;
    const items = Object.values(v.items).filter(Boolean).map(i => ({ n: i.n ?? i.name, q: i.q ?? i.qty, p: Number(i.p ?? i.price ?? 0) }));
    const row = (a, b, c = '') => `<div class="row2 ${c}"><span>${esc(a)}</span><span>${esc(b)}</span></div>`;
    live.innerHTML = items.map(i => row(`${i.q} × ${i.n}`, i.p > 0 ? rs(i.p * i.q) : 'Price at counter')).join('')
      + (live.dataset.note ? row('Note', live.dataset.note) : '')
      + row(items.some(i => !(i.p > 0)) ? 'Total (+ custom items)' : 'Grand Total', rs(v.total ?? items.reduce((t, i) => t + i.p * i.q, 0)), 'grand');
  };

  const listen = (id, db, database) => {
    clearTimeout(timer);
    stop = db.onValue(db.ref(database, 'order_status/' + id), s => { wait = 3000; show(s.val()) }, e => {
      // Firebase drops a listener it rejects, so it is attached again.
      console.warn('order_status', e?.message);
      onStatus('');
      paint('received', 'Live updates are not available right now. Retrying…');
      timer = setTimeout(() => listen(id, db, database), wait);
      wait = Math.min(wait * 2, 30000);
    });
  };

  // own is false for a shared link: the viewer may follow the order but not change it.
  const start = (id, db, database, own = true, at = 0) => {
    if (db && database) watchAlerts(own ? id : '', db, database);
    if (!id) return;
    placed = Number(at) || placed;
    eta();
    if (box.hidden) { box.hidden = false; paint('received') }
    if (!db || !database || watching === id) return;
    stop?.();
    onStatus('');
    watching = id;
    listen(id, db, database);
  };
  start.refresh = eta;
  return start;
}
