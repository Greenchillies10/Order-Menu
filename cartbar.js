// Floating cart bar and slide-up drawer. The same file is used by Order-Menu, Dine-In-Menu and Order-Counter.
// It only draws: the + and - buttons carry the page's own data attributes, so the page's handlers do the work.
export function cartBar({ host = document.body, onOpen = () => {}, unpricedText = 'Price at counter' } = {}) {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const rs = n => '₹' + Number(n).toLocaleString('en-IN');
  const style = document.createElement('style');
  style.textContent = `
#cartBar{position:fixed;left:10px;right:10px;bottom:calc(var(--cart-bottom,10px) + env(safe-area-inset-bottom,0px));max-width:596px;margin:auto;z-index:35;display:flex;align-items:center;justify-content:space-between;gap:10px;min-height:56px;padding:8px 16px;background:var(--leaf);color:var(--on);border:0;border-radius:14px;box-shadow:0 6px 20px #0005;font:inherit;font-weight:800;font-size:1.1rem;transition:transform .25s,opacity .25s,visibility 0s}
#cartBar.off{transform:translateY(20px);opacity:0;visibility:hidden;transition:transform .25s,opacity .25s,visibility 0s .25s}
#cartSheet{position:fixed;inset:0;z-index:60;display:flex;align-items:flex-end;background:#0008;transition:opacity .25s,visibility 0s}
#cartSheet.off{opacity:0;visibility:hidden;pointer-events:none;transition:opacity .25s,visibility 0s .25s}
#cartSheet .panel{display:flex;flex-direction:column;width:100%;max-width:620px;max-height:85vh;max-height:85dvh;margin:0 auto;background:var(--card);color:var(--ink);border-radius:16px 16px 0 0;padding:10px 14px calc(10px + env(safe-area-inset-bottom,0px));transition:transform .25s}
#cartSheet.off .panel{transform:translateY(100%)}
#cartSheet .chead{display:flex;align-items:center;justify-content:space-between;gap:8px;border-bottom:1px solid var(--line);padding-bottom:8px}#cartSheet h2{margin:0}#cartSheet .chead button{flex:none;min-height:44px}
#cartSheet .lines{overflow:auto;overscroll-behavior:contain;min-height:44px}#cartSheet .panel{overflow-y:auto}#cartSheet .cfoot{flex:none}
#cartSheet .cline{display:flex;align-items:center;gap:8px;padding:8px 0;border-bottom:1px solid var(--line)}#cartSheet .cline>span:first-child{flex:1;min-width:0;overflow-wrap:anywhere;font-weight:600}
#cartSheet .cline .cq{display:flex;align-items:center;gap:6px;flex:none}#cartSheet .cq button{width:44px;min-height:44px;padding:0}#cartSheet .cq b{min-width:1.6em;text-align:center}
#cartSheet .csum{display:flex;justify-content:space-between;font-weight:800;font-size:1.2rem;padding:10px 0}
#cartSheet .cfoot>button:last-child{width:100%;min-height:50px;margin:0}
body.has-cart #toast{bottom:calc(var(--cart-bottom,10px) + 76px + env(safe-area-inset-bottom,0px))}#toast{z-index:70!important}
@media(prefers-reduced-motion:reduce){#cartBar,#cartSheet,#cartSheet .panel{transition:none!important}}
@media print{#cartBar,#cartSheet{display:none!important}}`;
  document.head.append(style);

  const bar = document.createElement('button');
  bar.type = 'button'; bar.id = 'cartBar'; bar.className = 'off';
  bar.innerHTML = '<span></span><span>View Cart ▲</span>';
  const sheet = document.createElement('div');
  sheet.id = 'cartSheet'; sheet.className = 'off';
  sheet.innerHTML = '<div class="panel" role="dialog" aria-modal="true" aria-labelledby="cartTitle"><div class="chead"><h2 id="cartTitle"></h2><button type="button" data-shut>✕ Close</button></div><div class="lines"></div><div class="cfoot"><div class="csum"><span>Subtotal</span><span></span></div></div></div>';
  host.append(bar, sheet);
  const q = s => sheet.querySelector(s);

  // Keeps the box being typed in, and what is below it, above the on-screen keyboard.
  const fit = () => {
    const view = window.visualViewport, typing = sheet.contains(document.activeElement) && document.activeElement.tagName === 'INPUT';
    if (!view) return;
    Object.assign(sheet.style, typing ? { top: view.offsetTop + 'px', height: view.height + 'px', bottom: 'auto' } : { top: '', height: '', bottom: '' });
    sheet.firstChild.style.maxHeight = typing ? '100%' : '';
  };
  window.visualViewport?.addEventListener('resize', fit);
  window.visualViewport?.addEventListener('scroll', fit);
  sheet.addEventListener('focusin', fit);
  // Waits so that a tap on a button lands before the drawer moves back.
  sheet.addEventListener('focusout', () => setTimeout(fit, 200));

  const isOpen = () => !sheet.classList.contains('off');
  const close = () => { sheet.classList.add('off'); document.documentElement.style.overflow = '' };
  // Stopping the page from scrolling keeps the menu exactly where it was.
  const open = () => { onOpen(); sheet.classList.remove('off'); document.documentElement.style.overflow = 'hidden'; q('[data-shut]').focus({ preventScroll: true }) };
  bar.onclick = open;
  sheet.addEventListener('click', e => { if (e.target === sheet || e.target.closest('[data-shut]')) close() });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && isOpen()) close() });

  // lines: [{ name, price, qty, minus, plus }], where minus and plus are the button attributes.
  function update(lines, show = true) {
    const count = lines.reduce((t, i) => t + i.qty, 0), sum = lines.reduce((t, i) => t + i.price * i.qty, 0);
    const items = `${count} item${count === 1 ? '' : 's'}`, visible = show && count > 0;
    const unpriced = lines.some(i => !(i.price > 0));
    bar.firstChild.textContent = `${items} · ${rs(sum)}${unpriced ? ' +' : ''}`;
    bar.classList.toggle('off', !visible);
    document.body.classList.toggle('has-cart', visible);
    q('h2').textContent = `Your Order (${items})`;
    q('.csum').lastChild.textContent = rs(sum);
    q('.lines').innerHTML = lines.map(i => `<div class="cline"><span>${i.qty} × ${esc(i.name)}<small>${i.price > 0 ? rs(i.price * i.qty) : unpricedText}</small></span><span class="cq"><button type="button" ${i.minus} aria-label="Remove one ${esc(i.name)}">−</button><b>${i.qty}</b><button type="button" ${i.plus} aria-label="Add one ${esc(i.name)}">+</button></span></div>`).join('');
    if (!visible) close();
  }
  return { update, open, close, isOpen, footer: q('.cfoot'), sum: q('.csum') };
}
// The "+ Custom Item / Drink" bar shown under the menu search box. Name and quantity only; the counter sets the price.
export function customBar({ after, onAdd }) {
  const style = document.createElement('style');
  style.textContent = `.cbar{border:1px dashed var(--leaf);border-radius:8px;margin:0 0 8px}.cbar summary{cursor:pointer;min-height:44px;padding:10px 12px;font-weight:700;color:var(--leaf)}.cbar div{display:flex;gap:6px;padding:0 8px 8px}.cbar input{margin:0;min-width:0}.cbar div input:first-child{flex:1}.cbar div input:nth-child(2){flex:none;width:64px}.cbar button{flex:none}`;
  document.head.append(style);
  const box = document.createElement('details');
  box.className = 'cbar';
  box.innerHTML = '<summary>+ Custom Item / Drink (Unlisted Item)</summary><div><input type="text" maxlength="60" placeholder="Item name" aria-label="Custom item name"><input type="number" min="1" max="50" value="1" inputmode="numeric" aria-label="Custom item quantity"><button type="button">Add</button></div>';
  after.after(box);
  const [name, qty] = box.querySelectorAll('input'), button = box.querySelector('button');
  const add = () => {
    const n = name.value.trim(), count = Math.min(50, Math.floor(Number(qty.value)));
    if (!n) return name.focus();
    if (!(count >= 1)) return qty.focus();
    name.value = ''; qty.value = 1;
    onAdd(n, count);
    button.textContent = 'Added ✓';
    setTimeout(() => { button.textContent = 'Add' }, 1500);
  };
  button.onclick = add;
  box.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); add() } });
}
