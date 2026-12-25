// Preloaded UPI checkout. Used only while the counter has switched it on and saved a UPI ID.
// Nothing here proves payment: the order is saved as unpaid and the counter verifies it.
import { qrSvg } from './qr.js';

const KEEP = 'upiCheckout', LIFE = 30 * 60 * 1000;
export const validUpiId = v => /^[\w.-]{2,}@[a-zA-Z][a-zA-Z0-9.-]+$/.test(v || '');
export const upiLink = (id, amount, ref) =>
  `upi://pay?pa=${encodeURIComponent(id).replace('%40', '@')}&pn=Green%20Chillies&am=${Number(amount).toFixed(2)}&cu=INR&tn=${ref}`;
const newRef = () => 'GC-' + String(crypto.getRandomValues(new Uint16Array(1))[0] % 10000).padStart(4, '0');

// A payment in progress survives a reload, which phones often do while the UPI app is open.
const read = () => { try { const s = JSON.parse(sessionStorage.getItem(KEEP)); return s && Date.now() - s.at < LIFE ? s : null } catch { return null } };
const keep = s => { try { sessionStorage.setItem(KEEP, JSON.stringify(s)) } catch {} };
export const forget = () => { try { sessionStorage.removeItem(KEEP) } catch {} };

const style = document.createElement('style');
style.textContent = `#upiModal{width:min(94vw,400px);max-height:94dvh;overflow:auto;background:var(--card);color:var(--ink);border:1px solid var(--line);border-radius:14px;padding:16px;text-align:center}
#upiModal::backdrop{background:#000a}#upiModal h2{font-size:1.3rem}#upiModal a.go{display:block;text-decoration:none;font-weight:800;border-radius:10px;padding:14px}
#upiModal svg{display:block;width:220px;max-width:100%;margin:12px auto;border-radius:8px}#upiModal .done{margin:8px 0;animation:upiIn .35s ease}#upiModal .link{display:block;width:100%}
@keyframes upiIn{from{opacity:0;transform:translateY(8px)}}`;
document.head.append(style);

let box = null;
export const closeUpi = () => { box?.close(); box?.remove(); box = null };

// Opens the payment window. onPaid(state) is called when the customer says they have paid.
export function openUpi({ upiId, amount, order, onPaid }) {
  const old = read();
  // The same amount keeps its tag, so a payment already made still matches.
  const state = { at: old?.amount === amount ? old.at : Date.now(), amount, order, ref: old?.amount === amount ? old.ref : newRef(), tapped: old?.amount === amount && old.tapped };
  keep(state);
  closeUpi();
  const link = upiLink(upiId, amount, state.ref), money = '₹' + Number(amount).toLocaleString('en-IN');
  box = document.createElement('dialog');
  box.id = 'upiModal';
  box.innerHTML = `<h2>Pay ${money} via UPI</h2><a class="go" data-pay href="${link}">Pay ${money} via GPay / PhonePe / UPI</a>
    ${qrSvg(link)}<small>Or scan from another phone. Reference ${state.ref}</small>
    <button type="button" class="go done" hidden>I've Paid — Place Order</button>
    <button type="button" class="link" data-other>Scanned QR on another phone? Tap here</button>
    <button type="button" class="link" data-back>Cancel, change my order</button>`;
  document.body.append(box);
  const done = box.querySelector('.done');
  let tappedAt = state.tapped ? 0 : null;
  const reveal = () => { done.hidden = false; box.querySelector('[data-other]').hidden = true };
  if (state.tapped) reveal();
  const back = () => {
    if (!box?.contains(done)) return removeEventListener('focus', back), document.removeEventListener('visibilitychange', back);
    if (tappedAt !== null && !document.hidden && Date.now() - tappedAt >= 3000) reveal();
  };
  addEventListener('focus', back);
  document.addEventListener('visibilitychange', back);
  box.querySelector('[data-pay]').onclick = () => { tappedAt = Date.now(); state.tapped = true; keep(state) };
  box.querySelector('[data-other]').onclick = reveal;
  box.querySelector('[data-back]').onclick = () => { forget(); closeUpi() };
  box.addEventListener('cancel', e => e.preventDefault());
  done.onclick = async () => {
    done.disabled = true;
    if (await onPaid(state)) return;
    done.disabled = false;
  };
  box.showModal();
}

// What was waiting for payment before a reload, if anything.
export const pending = read;
