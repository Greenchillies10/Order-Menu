// Live progress on the confirmation screen. Reads only order_status/<orderId>, which holds one word.
import { watchAlerts } from './order-alerts.js?v=1';
const STEPS = ['Order Received', 'Kitchen Preparing', 'Out for Delivery / Ready'];
const AT = { received: 0, preparing: 1, ready: 2, delivered: 3 };
export function orderTracker(before) {
  const style = document.createElement('style');
  style.textContent = `#track{margin:16px 0 0}#track ol{display:flex;gap:6px;list-style:none;margin:0;padding:0}#track li{flex:1;border-top:6px solid var(--line);padding-top:6px;font-size:.85rem;color:var(--mute)}#track li.on{border-color:var(--leaf);color:var(--ink)}#track li[aria-current]{font-weight:800}#track p{margin:8px 0 0;font-size:.85rem;color:var(--mute)}`;
  document.head.append(style);
  const box = document.createElement('div');
  box.id = 'track'; box.hidden = true; box.setAttribute('aria-live', 'polite');
  before.before(box);
  let watching = '';
  const paint = (stage, note) => {
    const at = AT[stage] ?? 0;
    box.innerHTML = '<ol>' + STEPS.map((t, i) => `<li class="${i <= at ? 'on' : ''}" ${i === Math.min(at, 2) ? 'aria-current="step"' : ''}>${i < at ? '✓ ' : ''}${t}</li>`).join('') + '</ol><p>' + (note || (at === 3 ? 'Your order is complete. Thank you!' : 'Keep this page open to follow your order.')) + '</p>';
  };
  return (id, db, database) => {
    if (db && database) watchAlerts(id, db, database);
    if (!id) return;
    if (box.hidden) { box.hidden = false; paint('received') }
    if (!db || !database || watching === id) return;
    watching = id;
    db.onValue(db.ref(database, 'order_status/' + id), s => paint(s.val()), () => paint('received', 'Live updates are not available right now.'));
  };
}
