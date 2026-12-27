// Full-screen Menu Card, built from the live /public_menu data the app already holds.
export function menuCard({ menu, available, add, label, qty, sub, totals, viewCart }) {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const low = s => String(s || '').toLowerCase().replace(/chilly/g, 'chilli').replace(/\s+/g, ' ').trim();
  const key = s => low(s).replace(/\b(wraps?|rolls?)\b/g, '').split(/[^a-z0-9]+/).filter(Boolean).sort().join(' ');
  document.head.insertAdjacentHTML('beforeend', `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cinzel:wght@400;600&family=Crimson+Text:ital,wght@0,400;0,600;1,400&family=Great+Vibes&display=swap"><style>
#mc{width:100%;max-width:900px;height:100%;height:100dvh;max-height:none;margin:auto;padding:0;border:0;background:#FAF6EE;color:#1C3B2B;overflow:auto;font:400 16px/1.35 'Crimson Text',Georgia,serif}
#mc *{font-weight:400}
#mc button{font:inherit;color:inherit;background:none;border:0;border-radius:0;margin:0;padding:0;min-height:34px}
#mc nav{position:sticky!important;top:0!important;bottom:auto!important;z-index:2;display:flex;background:#FAF6EE;border-bottom:1px solid #9A7B3E;padding:env(safe-area-inset-top,0px) 0 0;margin:0}
#mc nav button{flex:1;min-width:0;min-height:48px;font-size:14px}#mc nav [data-shut]{flex:none;align-self:center;margin:0 6px 0 2px;min-height:38px;padding:0 12px;white-space:nowrap;background:#FFFFFF;border:1px solid #9A7B3E;border-radius:22px;font-weight:600}
#mcCart{position:fixed;left:10px;right:10px;bottom:calc(10px + env(safe-area-inset-bottom,0px));max-width:596px;margin:auto;z-index:3}#mc #mcCart{display:flex;justify-content:space-between;align-items:center;gap:10px;width:auto;min-height:56px;padding:8px 16px;background:#1C3B2B;color:#FFFFFF;border-radius:14px;box-shadow:0 6px 20px #0005;font-weight:600;font-size:18px}#mc #mcCart[hidden]{display:none}
#mc .pulse{animation:mcPulse .6s ease-out}@keyframes mcPulse{0%{box-shadow:0 0 0 0 #C9A24Bcc;background:#C9A24B66}100%{box-shadow:0 0 0 10px #C9A24B00}}@media(prefers-reduced-motion:reduce){#mc .pulse{animation:none}}
#mc section,#mc .cover{background:#FFFFFF;margin:10px 8px;padding:22px 12px;border:1px solid #9A7B3E;outline:1px solid #9A7B3E88;outline-offset:4px;scroll-margin-top:60px}
#mc .cover{min-height:85vh;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;color:#9A7B3E}
#mc .cover small{font:400 12px 'Cinzel',serif;letter-spacing:.4em}#mc .cover svg{width:100%;max-width:440px}
#mc h1{font:400 clamp(48px,15vw,88px)/1.3 'Great Vibes',cursive;margin:0}
#mc .cover i{font-size:20px;color:#1C3B2B}#mc .cover strong{font:600 20px 'Cinzel',serif;letter-spacing:.5em;color:#1C3B2B;margin:56px 0 18px}
#mc h2{font:600 26px 'Cinzel',serif;font-variant:small-caps;text-align:center;margin:0}
#mc .rule{display:flex;align-items:center;gap:8px;width:200px;margin:8px auto 18px;color:#9A7B3E;font-size:10px}#mc .rule:before,#mc .rule:after{content:'';flex:1;border-top:1px solid #9A7B3E}
#mc .grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(240px,100%),1fr));gap:22px;align-items:start}
#mc .card{overflow-x:auto}#mc .wide{grid-column:1/-1}
#mc h3{display:flex;justify-content:space-between;align-items:baseline;gap:6px;font-size:20px;font-weight:600;border-bottom:1px solid #9A7B3E;margin:0 0 4px}
#mc h3 span{font-size:13px;color:#1f8a3b}#mc h3 span.n{color:#b3261e}
#mc table{width:100%;border-collapse:collapse}#mc th,#mc td{font-size:15px;padding:2px 1px;text-align:center;border-bottom:1px solid #9A7B3E44}
#mc tr:first-child th{font-size:13px;font-style:italic}#mc .wide tr:first-child th{font-weight:600;font-style:normal}#mc tr th:first-child{text-align:left}
#mc td>button{width:100%}
#mc .row{display:flex;align-items:center}#mc .item{flex:1;display:flex;justify-content:space-between;gap:8px;align-items:center;text-align:left;font-size:15px;padding:0 4px}
#mc .sel{background:#e4ecd6;box-shadow:inset 0 0 0 1px #9A7B3E;border-radius:4px}
#mc em{font-style:normal;font-size:12px;background:#1C3B2B;color:#FAF6EE;border-radius:9px;padding:0 6px;margin-left:5px;white-space:nowrap}
#mc [data-sub]{min-width:30px;font-size:22px;color:#9A7B3E}
#mc .out{opacity:.45;text-decoration:line-through}
#mc .dot{display:inline-block;width:7px;height:7px;border-radius:50%;background:#1f8a3b;margin-right:4px}#mc .dot.n{background:#b3261e}
#mcToast{position:fixed;left:16px;right:16px;bottom:calc(76px + env(safe-area-inset-bottom,0px));z-index:4;max-width:420px;margin:auto;padding:10px;text-align:center;background:#1C3B2B;color:#FAF6EE;border-radius:8px}#mcToast:empty{display:none}</style>`);

  // Chilli emblem with a leaf vine on each side, as on the printed cover.
  const vine = 'M205 100C180 122 155 100 118 94C80 88 55 112 32 103C14 95 18 72 34 74C46 76 45 92 33 89M150 101C142 72 115 64 92 68C102 94 124 106 150 101ZM112 75L140 95M90 94C62 90 42 104 34 120C60 126 82 114 90 94ZM52 112L82 98';
  const dlg = document.createElement('dialog');
  dlg.id = 'mc';
  dlg.setAttribute('aria-label', 'Menu Card');
  dlg.innerHTML = `<nav><button type="button" data-go="0">Starters &amp; Soups</button><button type="button" data-go="1">Main Course</button><button type="button" data-go="2">Quick Bites &amp; Drinks</button><button type="button" data-shut>✕ Close Menu</button></nav>
<header class="cover"><small>A PLACE FOR GOOD FOOD</small><svg viewBox="0 0 500 190" fill="none" stroke="#9A7B3E" stroke-width="2" aria-hidden="true"><path d="${vine}"/><path d="${vine}" transform="matrix(-1 0 0 1 500 0)"/><path d="M232 55C222 90 250 120 218 172C252 160 276 118 276 82C276 58 262 46 250 46C240 46 232 49 232 55Q251 46 274 57M250 46C246 22 258 10 275 8M252 66C272 86 270 118 254 142"/></svg><h1>Green Chillies</h1><div class="rule">◆</div><i>Malabar flavours, from grill to wok</i><strong>MENU</strong><small>GOOD FOOD • WARM HOSPITALITY</small></header>
<div id="mcBody"></div><div id="mcToast" role="status"></div><button type="button" id="mcCart" hidden><span></span><span>View Cart ▲</span></button>`;
  document.body.append(dlg);
  const open = document.createElement('button');
  open.type = 'button'; open.id = 'mcOpen'; open.textContent = '📖 Menu Card';
  document.getElementById('shop').prepend(open);

  function cartLine() {
    const bar = dlg.querySelector('#mcCart'), t = totals();
    bar.hidden = !t.count;
    bar.firstChild.textContent = `${t.count} item${t.count === 1 ? '' : 's'} · ₹${t.sum.toLocaleString('en-IN')}${t.unpriced ? ' +' : ''}`;
  }

  function render() {
    cartLine();
    const data = menu();
    const body = dlg.querySelector('#mcBody');
    if (!data) return body.innerHTML = '<p style="text-align:center">Loading the menu…</p>';
    const all = Object.entries(data).map(([id, m]) => ({ id, ...m, cat: low(m.c) }))
      .filter(m => m.cat !== 'extra charge').sort((a, b) => (a.o ?? 1e12) - (b.o ?? 1e12));
    const used = new Set();
    const pick = (cat, test = () => true) => all.filter(m => m.cat === low(cat) && !used.has(m.id) && test(m));
    const dot = m => `<span class="dot${/chicken|beef/.test(m.cat + ' ' + low(m.n)) ? ' n' : ''}"></span>`;
    const btn = (m, cls, html) => `<button type="button" class="${cls}${available(m.id) ? '' : ' out'}" data-add="${esc(m.id)}" aria-label="${esc(label(m))} ₹${m.p}${available(m.id) ? '' : ', out of stock'}" ${available(m.id) ? '' : 'disabled'}>${html}</button>`;
    const badge = m => qty(m.id) ? `<em>×${qty(m.id)}</em>` : '';
    const minus = m => qty(m.id) ? `<button type="button" data-sub="${esc(m.id)}" aria-label="Remove one ${esc(label(m))}">−</button>` : '';
    const tags = { 'Vegetarian Soups': '', Rice: '', 'Vegetarian Curries': '', 'Chicken Soups': 'n', 'Chicken Favourites': 'n', 'Chicken Curries': 'n' };
    const card = (title, inner, wide) => `<div class="card${wide ? ' wide' : ''}"><h3>${esc(title)}${title in tags ? `<span class="${tags[title]}">● ${tags[title] ? 'Non-veg' : 'Veg'}</span>` : ''}</h3>${inner}</div>`;
    const list = (title, items, name = m => m.n) => {
      items.forEach(m => used.add(m.id));
      return items.length ? card(title, items.map(m => `<div class="row${qty(m.id) ? ' sel' : ''}">${btn(m, 'item', `<span>${esc(name(m))}${badge(m)}</span><span>₹${m.p}</span>`)}${minus(m)}</div>`).join('')) : '';
    };
    // rows: [name, [dish or undefined for each column]]
    const table = (title, heads, rows, wide) => {
      rows = rows.filter(([, c]) => c.some(Boolean));
      rows.forEach(([, c]) => c.forEach(m => m && used.add(m.id)));
      return rows.length ? card(title, `<table><tr><th></th>${heads.map(h => `<th>${h}</th>`).join('')}</tr>${rows.map(([n, c]) => `<tr><th>${wide ? dot(c.find(Boolean)) : ''}${esc(n)}</th>${c.map(m => m ? `<td class="${qty(m.id) ? 'sel' : ''}">${btn(m, '', '₹' + m.p)}${badge(m)}${minus(m)}</td>` : '<td>–</td>').join('')}</tr>`).join('')}</table>`, wide) : '';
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
        + pair('Milkshakes', ['PLAIN', '+ ICE CREAM'], 'Shakes', 'Shakes with Ice Cream')
        + list('Mocktails', pick('Mocktails'))
        + pair('Cold Drinks', ['PLAIN', '+ ICE CREAM'], 'Cold Beverages', 'Cold Beverages with Ice Cream')]
    ];
    const other = list('Other Specials', all.filter(m => !used.has(m.id)), m => `${m.n} (${m.c})`);
    const scrolls = [...body.querySelectorAll('.card')].map(c => c.scrollLeft);
    body.innerHTML = sections.map(([t, html]) => `<section><h2>${esc(t)}</h2><div class="rule">◆</div><div class="grid">${html}</div></section>`).join('')
      + (other ? `<section><div class="grid">${other}</div></section>` : '') + '<div style="height:80px"></div>';
    body.querySelectorAll('.card').forEach((c, i) => c.scrollLeft = scrolls[i] || 0);
  }

  let timer;
  open.setAttribute('aria-expanded', 'false');
  open.onclick = () => { render(); dlg.showModal(); dlg.scrollTop = 0; open.setAttribute('aria-expanded', 'true') };
  dlg.addEventListener('close', () => open.setAttribute('aria-expanded', 'false'));
  dlg.addEventListener('click', e => {
    const b = e.target.closest('button');
    if (!b) return;
    if ('shut' in b.dataset) return dlg.close();
    if (b.id === 'mcCart') { dlg.close(); return viewCart() }
    if (b.dataset.go) return dlg.querySelectorAll('section')[b.dataset.go]?.scrollIntoView({ behavior: 'smooth' });
    if (b.dataset.sub) return sub(b.dataset.sub);
    const id = b.dataset.add, m = id && menu()?.[id];
    if (!m || !available(id)) return;
    const toast = dlg.querySelector('#mcToast');
    const added = add(id);
    if (added) dlg.querySelector(`[data-add="${CSS.escape(id)}"]`)?.closest('td,.row')?.classList.add('pulse');
    toast.textContent = added ? `Added ${label(m)} ₹${m.p}` : 'Could not add. Close the menu card and check your order.';
    clearTimeout(timer); timer = setTimeout(() => toast.textContent = '', 2000);
  });
  return { refresh() { if (dlg.open) render() } };
}
