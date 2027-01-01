// Shared "Quick Search & Category List". Master copy: Order-Menu. Other apps load it live, with a bundled fallback.
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const rs = n => '₹' + Number(n).toLocaleString('en-IN');

function loadStyle() {
  if (document.querySelector('link[data-qs]')) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet'; link.dataset.qs = '';
  link.href = new URL('./quick-search.css?v=1', import.meta.url);
  document.head.append(link);
}

/* menuData() -> [{ id, name, category, price, order, note, canAdd }], or null while loading. */
export function quickSearch({ root, input, menuData, getCartQty, onAdd, onChangeQty, showCustomItem = false, customAfter, onCustom, priceRightAligned = true, multiOpen = false, categoryNote = () => '', onToggle, emptyText = () => 'No matching dish.' }) {
  loadStyle();
  root.classList.add('qs');
  root.classList.toggle('qs-right', priceRightAligned);
  input?.closest('.find')?.classList.add('qs-find');
  let opened = new Set(), wasSearching = false;

  const head = name => [...root.querySelectorAll('[data-qshead]')].find(x => x.dataset.qshead === name);
  function draw() {
    const items = menuData();
    if (!items) return;
    const query = input?.value.trim() || '', searching = !!query;
    const sorted = [...items].sort((a, b) => (a.order ?? Infinity) - (b.order ?? Infinity));
    const categories = [...new Set(sorted.map(m => m.category))];
    const selected = c => sorted.reduce((t, m) => t + (m.category === c ? getCartQty(m.id) : 0), 0);
    // Clearing a search folds the list again, leaving a category with selected dishes open.
    if (wasSearching && !searching) opened = new Set(categories.filter(selected).slice(0, 1));
    wasSearching = searching;
    const found = sorted.filter(m => matches(m.name, m.category, query));
    const row = m => {
      const q = getCartQty(m.id), can = m.canAdd !== false;
      const step = (d, sign, word, off) => `<button type="button" data-qs="${esc(m.id)}" data-step="${d}" aria-label="${word} one ${esc(m.name)}" ${off ? 'disabled' : ''}>${sign}</button>`;
      return `<div class="qs-row${q ? ' sel' : ''}${can ? '' : ' out'}"><span class="qs-name"><span class="dn">${esc(m.name)}${m.note ? `<small>${esc(m.note)}</small>` : ''}</span><span class="pr">${m.price > 0 ? rs(m.price) : 'No price'}</span></span>${can || q ? `<span class="qs-qty">${step(-1, '−', 'Remove', !q)}<b>${q}</b>${step(1, '+', 'Add', false)}</span>` : ''}</div>`;
    };
    root.innerHTML = categories.map(c => {
      const rows = found.filter(m => m.category === c);
      if (!rows.length) return '';
      const open = searching || opened.has(c), n = selected(c), note = categoryNote(c);
      return `<div class="qs-card"><button type="button" class="cathead qs-head" data-qshead="${esc(c)}" aria-expanded="${open}"><i class="arr" aria-hidden="true">${open ? '▼' : '▶'}</i><span>${esc(c)}${note ? `<small>${esc(note)}</small>` : ''}</span>${n ? `<em>${n} selected</em>` : ''}<small>${rows.length} dish${rows.length === 1 ? '' : 'es'}</small></button>${open ? rows.map(row).join('') : ''}</div>`;
    }).join('') || `<small>${esc(emptyText())}</small>`;
  }

  // Keeps the tapped control still under the finger while content around it grows or shrinks.
  const steady = (find, change) => {
    const top = find()?.getBoundingClientRect().top;
    change();
    const now = find();
    if (now && top !== undefined) scrollBy({ top: now.getBoundingClientRect().top - top, behavior: 'instant' });
  };
  root.addEventListener('click', e => {
    const h = e.target.closest('[data-qshead]'), b = e.target.closest('[data-qs]');
    if (h && !wasSearching) {
      const name = h.dataset.qshead;
      steady(() => head(name), () => {
        if (opened.has(name)) opened.delete(name);
        else { if (!multiOpen) opened.clear(); opened.add(name) }
        draw();
        onToggle?.();
      });
    }
    if (b) {
      const id = b.dataset.qs, d = Number(b.dataset.step);
      steady(() => [...root.querySelectorAll('[data-qs]')].find(x => x.dataset.qs === id && Number(x.dataset.step) === d), () => {
        if (d > 0 && !getCartQty(id)) onAdd(id); else onChangeQty(id, d);
        draw();
      });
    }
  });

  if (showCustomItem) customBar({ after: customAfter, onAdd: onCustom });
  draw();
  return {
    draw, head,
    isOpen: c => !wasSearching && opened.has(c),
    open(c) { opened = new Set([c]); wasSearching = false; draw() },
    reset() { opened.clear(); wasSearching = false }
  };
}

export const matches=(name,category,query)=>{
 const q=query.trim().toLowerCase();
 return !q||[name,name+' '+String(category||'').replace(/^(non[- ]?)?veg\s+/i,'')].some(t=>{t=t.toLowerCase();return t.includes(q)||(t.match(/[a-z0-9]+/g)||[]).map(w=>w[0]).join('').startsWith(q)});
};

function customBar({ after, onAdd }) {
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
