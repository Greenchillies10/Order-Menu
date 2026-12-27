// Preloaded UPI checkout. Used only while the counter has switched it on and saved a UPI ID.
// The customer scans or uploads a QR, or copies the UPI ID. There is no upi:// app link: GPay declines it.
// Nothing here proves payment: the order is saved as unpaid and the counter verifies it.
import { qrSvg } from './qr.js';

const KEEP = 'upiCheckout', LIFE = 30 * 60 * 1000;
export const validUpiId = v => /^[\w.-]{2,}@[a-zA-Z][a-zA-Z0-9.-]+$/.test(v || '');
// The text inside the QR code.
const upiText = (id, amount, ref) =>
  `upi://pay?pa=${encodeURIComponent(id).replace('%40', '@')}&pn=Green%20Chillies&am=${Number(amount).toFixed(2)}&cu=INR&tn=${ref}`;
const newRef = () => 'GC-' + String(crypto.getRandomValues(new Uint16Array(1))[0] % 10000).padStart(4, '0');

// A payment in progress survives a reload, which phones often do while the UPI app is open.
const read = () => { try { const s = JSON.parse(sessionStorage.getItem(KEEP)); return s && Date.now() - s.at < LIFE ? s : null } catch { return null } };
const keep = s => { try { sessionStorage.setItem(KEEP, JSON.stringify(s)) } catch {} };
export const forget = () => { try { sessionStorage.removeItem(KEEP) } catch {} };

const style = document.createElement('style');
style.textContent = `#upiModal{width:min(94vw,400px);max-height:94dvh;overflow:auto;background:var(--card);color:var(--ink);border:1px solid var(--line);border-radius:14px;padding:16px;text-align:center}
#upiModal::backdrop{background:#000a}#upiModal h2{font-size:1.3rem}
#upiModal img{display:block;width:230px;max-width:100%;margin:8px auto;border-radius:8px}#upiModal .id{font-weight:800;overflow-wrap:anywhere;user-select:all;margin:4px 0}
#upiModal .acts{display:flex;gap:8px;margin:8px 0}#upiModal .acts button{flex:1;min-width:0}#upiModal .done{margin:8px 0;animation:upiIn .35s ease}#upiModal .link{display:block;width:100%}
@keyframes upiIn{from{opacity:0;transform:translateY(8px)}}`;
document.head.append(style);

// A PNG of the QR with the amount and UPI ID printed under it, ready to save to the gallery.
function qrPicture(text, money, upiId) {
  const svg = qrSvg(text);
  const size = Number(svg.match(/viewBox="0 0 (\d+)/)[1]), path = svg.match(/<path d="([^"]+)"/)[1];
  const scale = Math.floor(640 / size), side = size * scale;
  const canvas = document.createElement('canvas');
  canvas.width = side; canvas.height = side + 110;
  const g = canvas.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, canvas.width, canvas.height);
  g.fillStyle = '#000';
  for (const [, x, y] of path.matchAll(/M(\d+) (\d+)h1/g)) g.fillRect(x * scale, y * scale, scale, scale);
  g.textAlign = 'center';
  g.font = 'bold 40px system-ui,sans-serif'; g.fillText(`Pay ${money}`, side / 2, side + 40, side - 20);
  g.font = '28px system-ui,sans-serif'; g.fillText(upiId, side / 2, side + 85, side - 20);
  return canvas;
}

async function saveQr(canvas, name) {
  const blob = await new Promise(ok => canvas.toBlob(ok, 'image/png'));
  const file = new File([blob], name, { type: 'image/png' });
  // iPhones reach Photos through the share sheet; a plain download lands in Files.
  if (/iPhone|iPad|iPod/.test(navigator.userAgent) && navigator.canShare?.({ files: [file] })) {
    try { return await navigator.share({ files: [file] }) } catch (e) { if (e.name === 'AbortError') throw e }
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob); a.download = name;
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

let box = null;
export const closeUpi = () => { box?.close(); box?.remove(); box = null };

async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true } catch {}
  // Older in-app browsers. The box must be inside the open dialog to be selectable.
  const t = document.createElement('textarea');
  t.value = text; (box || document.body).append(t); t.select();
  let ok = false; try { ok = document.execCommand('copy') } catch {}
  t.remove();
  return ok;
}

// Opens the payment window. onPaid(state) is called when the customer says they have paid.
export function openUpi({ upiId, amount, order, onPaid }) {
  const old = read();
  // The same amount keeps its tag, so a payment already made still matches.
  const state = { at: old?.amount === amount ? old.at : Date.now(), amount, order, ref: old?.amount === amount ? old.ref : newRef(), tapped: old?.amount === amount && old.tapped };
  keep(state);
  closeUpi();
  const money = '₹' + Number(amount).toLocaleString('en-IN');
  const canvas = qrPicture(upiText(upiId, amount, state.ref), money, upiId);
  box = document.createElement('dialog');
  box.id = 'upiModal';
  box.innerHTML = `<h2>Pay ${money} via UPI</h2><img alt="UPI payment QR code">
    <p class="id"></p><div class="acts"><button type="button" data-copy>📋 Copy UPI ID</button><button type="button" data-save>💾 Save QR Image</button></div>
    <small>On this phone: save the QR, open GPay / PhonePe → Scan → pick it from your gallery. Or copy the UPI ID, pay ${money} to it and add ${state.ref} as the note.</small>
    ${amount > 2000 ? '<small><b>UPI apps often limit gallery QR payments to ₹2,000. Use Copy UPI ID for this amount.</b></small>' : ''}
    <small role="status"></small>
    <button type="button" class="go done" hidden>I've Paid — Place Order</button>
    <button type="button" class="link" data-other>Already paid? Tap here</button>
    <button type="button" class="link" data-back>Cancel, change my order</button>`;
  box.querySelector('img').src = canvas.toDataURL('image/png');
  box.querySelector('.id').textContent = upiId;
  document.body.append(box);
  const done = box.querySelector('.done'), note = box.querySelector('[role=status]');
  const reveal = () => { done.hidden = false; box.querySelector('[data-other]').hidden = true };
  const used = () => { state.tapped = true; keep(state); reveal() };
  if (state.tapped) reveal();
  box.querySelector('[data-copy]').onclick = async () => {
    const ok = await copyText(upiId);
    note.textContent = ok ? '✓ UPI ID copied.' : 'Could not copy. Long-press the UPI ID above.';
    if (ok) used();
  };
  box.querySelector('[data-save]').onclick = async () => {
    try {
      await saveQr(canvas, `GreenChillies-${state.ref}.png`);
      note.textContent = 'If the QR is not in your gallery, long-press it or take a screenshot.';
      used();
    } catch { note.textContent = 'Not saved. Long-press the QR or take a screenshot.' }
  };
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
