// Full-screen Menu Card, built from the live /public_menu data the app already holds.
export function menuCard({ menu, available, add, label }) {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const low = s => String(s || '').toLowerCase().replace(/chilly/g, 'chilli').replace(/\s+/g, ' ').trim();
  const key = s => low(s).replace(/\b(wraps?|rolls?)\b/g, '').split(/[^a-z0-9]+/).filter(Boolean).sort().join(' ');
  document.head.insertAdjacentHTML('beforeend', `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,600;0,700;1,500&display=swap"><style>
#mcOpen{display:block;width:100%;min-height:50px;margin:0 0 12px;background:#1C3B2B;color:#FAF6EE;border:2px solid #9A7B3E;border-radius:8px;font-weight:700;font-size:1.05rem}
#mc{width:100%;max-width:900px;height:100%;height:100dvh;max-height:none;margin:auto;padding:0;border:0;background:#FAF6EE;color:#1C3B2B;overflow:auto}
#mc button{font:inherit;color:inherit;background:none;border:0;border-radius:0;margin:0;padding:0;min-height:36px}
#mc .cover{margin:12px;padding:18px 8px;border:4px double #9A7B3E;text-align:center}
#mc .cover small{display:block;letter-spacing:.3em;font-size:.7rem;color:#1C3B2B}
#mc h1,#mc h2,#mc h3{font-family:'Cormorant Garamond',Georgia,serif;color:#1C3B2B;margin:0;text-align:center}
#mc h1{font-size:2.6rem;color:#9A7B3E}#mc .cover i{display:block;font-family:'Cormorant Garamond',Georgia,serif;font-size:1.15rem}
#mc .rule{display:flex;align-items:center;gap:8px;width:60%;margin:4px auto 8px;color:#9A7B3E;font-size:.6rem}#mc .rule:before,#mc .rule:after{content:'';flex:1;border-top:1px solid #9A7B3E}
#mc nav{position:sticky!important;top:0!important;bottom:auto!important;z-index:2;display:flex;background:#FAF6EE;border-bottom:1px solid #9A7B3E;padding:env(safe-area-inset-top,0px) 0 0;margin:0}
#mc nav button{flex:1;min-width:0;min-height:48px;font-weight:700;font-size:.82rem;padding:4px}#mc nav [data-shut]{flex:0 0 48px;font-size:1.5rem}
#mc section{padding:16px 10px 0;scroll-margin-top:52px}#mc h2{font-size:1.7rem;margin-bottom:10px}
#mc .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(280px,100%),1fr));gap:10px;align-items:start}
#mc .card{border:1px solid #9A7B3E;padding:8px;overflow-x:auto}#mc h3{font-size:1.25rem;border-bottom:1px solid #9A7B3E;margin-bottom:4px}
#mc .wide{grid-column:1/-1}#mc table{width:100%;border-collapse:collapse;font-size:.82rem}#mc th{font-size:.66rem;font-weight:700;padding:2px}
#mc th:first-child{text-align:left;font-size:.8rem}#mc td{text-align:center;border-top:1px solid #9A7B3E55}#mc td button{width:100%}
#mc .item{display:flex;justify-content:space-between;align-items:center;gap:8px;width:100%;text-align:left;font-size:.9rem;border-bottom:1px dotted #9A7B3E}
#mc .out{opacity:.45;text-decoration:line-through}
#mc .dot{display:inline-block;width:8px;height:8px;border-radius:50%;background:#1f8a3b;margin-right:5px}#mc .dot.n{background:#b3261e}
#mcToast{position:fixed;left:16px;right:16px;bottom:calc(16px + env(safe-area-inset-bottom,0px));max-width:420px;margin:auto;padding:10px;text-align:center;background:#1C3B2B;color:#FAF6EE;border-radius:8px}#mcToast:empty{display:none}</style>`);

  const leaf = 'M22 62C12 58 6 50 6 40c10 2 16 10 16 22zM20 48C14 42 13 34 15 27c7 5 9 13 5 21z';
  const dlg = document.createElement('dialog');
  dlg.id = 'mc';
  dlg.setAttribute('aria-label', 'Menu Card');
  dlg.innerHTML = `<nav><button type="button" data-go="0">Starters &amp; Soups</button><button type="button" data-go="1">Main Course</button><button type="button" data-go="2">Quick Bites &amp; Drinks</button><button type="button" data-shut aria-label="Close menu card">×</button></nav>
<header class="cover"><small>A PLACE FOR GOOD FOOD</small><svg width="100" height="80" viewBox="0 0 100 80" fill="none" stroke="#9A7B3E" stroke-width="1.5" aria-hidden="true"><path d="M50 22c10 4 11 18 7 32-2 9-6 17-11 21 3-8 0-14-2-22-3-14-2-28 6-31zM44 24q6-7 13 0M50 21q-1-10 7-15"/><path d="M40 72Q22 68 22 46M60 72q18-4 18-26"/><path d="${leaf}"/><path d="${leaf}" transform="matrix(-1 0 0 1 100 0)"/></svg><h1>Green Chillies</h1><div class="rule">◆</div><i>Malabar flavours, from grill to wok</i></header>
<div id="mcBody"></div><div id="mcToast" role="status"></div>`;
  document.body.append(dlg);
  const open = document.createElement('button');
  open.type = 'button'; open.id = 'mcOpen'; open.textContent = '📖 Menu Card';
  document.getElementById('shop').prepend(open);

  function render() {
    const data = menu();
    const body = dlg.querySelector('#mcBody');
    if (!data) return body.innerHTML = '<p style="text-align:center">Loading the menu…</p>';
    const all = Object.entries(data).map(([id, m]) => ({ id, ...m, cat: low(m.c) }))
      .filter(m => m.cat !== 'extra charge').sort((a, b) => (a.o ?? 1e12) - (b.o ?? 1e12));
    const used = new Set();
    const pick = (cat, test = () => true) => all.filter(m => m.cat === low(cat) && !used.has(m.id) && test(m));
    const dot = m => `<span class="dot${!/^veg/.test(m.cat) && /chicken|beef|fish|prawn|egg|omelette|boil|non-veg|faham|tandoori|shawarma (roll|plate)|special (roll|plate)/.test(m.cat + ' ' + low(m.n)) && !/paneer shawarma|mushroom shawarma/.test(low(m.n)) ? ' n' : ''}"></span>`;
    const btn = (m, cls, html) => `<button type="button" class="${cls}${available(m.id) ? '' : ' out'}" data-add="${esc(m.id)}" aria-label="${esc(label(m))} ₹${m.p}${available(m.id) ? '' : ', out of stock'}" ${available(m.id) ? '' : 'disabled'}>${html}</button>`;
    const card = (title, inner, wide) => `<div class="card${wide ? ' wide' : ''}"><h3>${esc(title)}</h3>${inner}</div>`;
    const list = (title, items, name = m => m.n) => {
      items.forEach(m => used.add(m.id));
      return items.length ? card(title, items.map(m => btn(m, 'item', `<span>${dot(m)}${esc(name(m))}</span><b>₹${m.p}</b>`)).join('')) : '';
    };
    // rows: [name, [dish or undefined for each column]]
    const table = (title, heads, rows, wide) => {
      rows = rows.filter(([, c]) => c.some(Boolean));
      rows.forEach(([, c]) => c.forEach(m => m && used.add(m.id)));
      return rows.length ? card(title, `<table><tr><th></th>${heads.map(h => `<th>${h}</th>`).join('')}</tr>${rows.map(([n, c]) => `<tr><th>${dot(c.find(Boolean))}${esc(n)}</th>${c.map(m => `<td>${m ? btn(m, '', '₹' + m.p) : '—'}</td>`).join('')}</tr>`).join('')}</table>`, wide) : '';
    };
    // Pairs dishes of the same name from two categories.
    const pair = (title, heads, a, b, wide) => {
      const rows = new Map();
      [a, b].forEach((cat, i) => pick(cat).forEach(m => {
        const k = key(m.n);
        if (!rows.has(k)) rows.set(k, [m.n.replace(/\s+(wrap|roll)$/i, ''), [undefined, undefined]]);
        rows.get(k)[1][i] ||= m;
      }));
      return table(title, heads, [...rows.values()], wide);
    };
    const cols = ['Chilli', 'Garlic', 'Ginger', 'Pepper', 'Manchurian', '65'];
    const starters = table('Starters', cols, ['Gobi', 'Potato', 'Mushroom', 'Paneer', 'Chicken', 'Beef'].map(r => [r, cols.map(c => pick(r, m => key(m.n) === key(`${c} ${r}`))[0])]), true);
    const curry = (title, test) => list(title, pick('Indian Gravy', m => test(low(m.n))));
    const sections = [
      ['Starters & Soups', starters
        + list('Vegetarian Soups', pick('Veg Soup'), m => m.n.replace(/\s*soup$/i, ''))
        + list('Chicken Soups', pick('Non-Veg Soup'), m => m.n.replace(/\s*soup$/i, ''))
        + list('Salads', pick('Salads')) + list('Small Plates', pick('Starters'))
        + list('Chicken Favourites', pick('Chicken'))
        + table('Grills', ['Al Faham', 'Tandoori'], ['Quarter', 'Half', 'Full'].map(r => [r, ['Al Faham', 'Tandoori'].map(c => pick(c, m => low(m.n) === low(r))[0])]))
        + ['Pasta', 'Maggi', 'Burgers'].map(c => list(c, pick(c))).join('')],
      ['Main Course', list('Biryani', pick('Biriyani')) + list('Rice', pick('Rice')) + list('Breads', pick('Breads'))
        + curry('Vegetarian Curries', n => !/chicken|egg/.test(n)) + curry('Chicken Curries', n => /chicken/.test(n))
        + list('Egg Specialities', pick('Egg'))
        + pair('Veg Rice / Noodles', ['Fried Rice', 'Noodles'], 'Veg Fried Rice', 'Veg Noodles')
        + pair('Non-Veg Rice / Noodles', ['Fried Rice', 'Noodles'], 'Non-Veg Fried Rice', 'Non-Veg Noodles')
        + curry('Egg Curries', n => /egg/.test(n))],
      ['Quick Bites & Drinks', pair('Wraps & Rolls', ['WRAP', 'ROLL'], 'Wraps', 'Rolls')
        + list('Shawarma', pick('Shawarma')) + list('Sandwiches', pick('Sandwiches')) + list('Fresh Juices & Classics', pick('Fresh Juice'))
        + pair('Milkshakes', ['PLAIN', '+ ICE'], 'Shakes', 'Shakes with Ice Cream')
        + list('Mocktails', pick('Mocktails'))
        + pair('Cold Drinks', ['PLAIN', '+ ICE'], 'Cold Beverages', 'Cold Beverages with Ice Cream')]
    ];
    const other = list('Other Specials', all.filter(m => !used.has(m.id)), m => `${m.n} (${m.c})`);
    body.innerHTML = sections.map(([t, html]) => `<section><h2>${esc(t)}</h2><div class="grid">${html}</div></section>`).join('')
      + `<section><div class="grid">${other}</div></section><div style="height:80px"></div>`;
  }

  let timer;
  open.onclick = () => { render(); dlg.showModal(); dlg.scrollTop = 0 };
  dlg.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    if ('shut' in b.dataset) return dlg.close();
    if (b.dataset.go) return dlg.querySelectorAll('section')[b.dataset.go]?.scrollIntoView({ behavior: 'smooth' });
    const id = b.dataset.add, m = id && menu()?.[id];
    if (!m || !available(id)) return;
    const toast = dlg.querySelector('#mcToast');
    toast.textContent = add(id) ? `Added ${label(m)} ₹${m.p}` : 'Could not add. Close the menu card and check your order.';
    clearTimeout(timer); timer = setTimeout(() => toast.textContent = '', 2000);
  });
  return { refresh() { if (dlg.open) render() } };
}
