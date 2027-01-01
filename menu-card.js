// Full-screen Menu Card, built from the live /public_menu data the app already holds.
export function menuCard({ menu, available, add, label, qty, sub, totals, viewCart, button }) {
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
  const low = s => String(s || '').toLowerCase().replace(/chilly/g, 'chilli').replace(/\s+/g, ' ').trim();
  const key = s => low(s).replace(/\b(wraps?|rolls?)\b/g, '').split(/[^a-z0-9]+/).filter(Boolean).sort().join(' ');
  document.head.insertAdjacentHTML('beforeend', `<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Cinzel:wght@400;600&family=Crimson+Text:ital,wght@0,400;0,600;1,400&family=Great+Vibes&display=swap"><link rel="stylesheet" href="${new URL('./menu-card.css?v=1', import.meta.url)}">`);

  // Chilli emblem with a leaf vine on each side, as on the printed cover.
  const vine = 'M205 100C180 122 155 100 118 94C80 88 55 112 32 103C14 95 18 72 34 74C46 76 45 92 33 89M150 101C142 72 115 64 92 68C102 94 124 106 150 101ZM112 75L140 95M90 94C62 90 42 104 34 120C60 126 82 114 90 94ZM52 112L82 98';
  const dlg = document.createElement('dialog');
  dlg.id = 'mc';
  dlg.setAttribute('aria-label', 'Menu Card');
  dlg.innerHTML = `<div class="mcbar"><button type="button" data-go="0">Starters &amp; Soups</button><button type="button" data-go="1">Main Course</button><button type="button" data-go="2">Quick Bites &amp; Drinks</button><button type="button" data-shut>✕ Close Menu</button></div>
<header class="cover"><small>A PLACE FOR GOOD FOOD</small><svg viewBox="0 0 500 190" fill="none" stroke="#9A7B3E" stroke-width="2" aria-hidden="true"><path d="${vine}"/><path d="${vine}" transform="matrix(-1 0 0 1 500 0)"/><path d="M232 55C222 90 250 120 218 172C252 160 276 118 276 82C276 58 262 46 250 46C240 46 232 49 232 55Q251 46 274 57M250 46C246 22 258 10 275 8M252 66C272 86 270 118 254 142"/></svg><h1>Green Chillies</h1><div class="rule">◆</div><i>Malabar flavours, from grill to wok</i><strong>MENU</strong><small>GOOD FOOD • WARM HOSPITALITY</small></header>
<div id="mcBody"></div><div id="mcToast" role="status"></div><button type="button" id="mcCart" hidden><span></span><span>View Cart ▲</span></button>`;
  document.body.append(dlg);
  const open = button || document.createElement('button');
  if (!button) { open.type = 'button'; open.id = 'mcOpen'; open.textContent = '📖 Menu Card'; document.getElementById('shop').prepend(open) }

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
    body.innerHTML = sections.map(([t, html]) => `<div class="sec"><h2>${esc(t)}</h2><div class="rule">◆</div><div class="grid">${html}</div></div>`).join('')
      + (other ? `<div class="sec"><div class="grid">${other}</div></div>` : '') + '<div style="height:80px"></div>';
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
    if (b.dataset.go) return dlg.querySelectorAll('.sec')[b.dataset.go]?.scrollIntoView({ behavior: 'smooth' });
    if (b.dataset.sub) return sub(b.dataset.sub);
    const id = b.dataset.add, m = id && menu()?.[id];
    if (!m || !available(id)) return;
    const toast = dlg.querySelector('#mcToast');
    const added = add(id);
    toast.textContent = added ? `Added ${label(m)} ₹${m.p}` : 'Could not add. Close the menu card and check your order.';
    clearTimeout(timer); timer = setTimeout(() => toast.textContent = '', 2000);
  });
  return { refresh() { if (dlg.open) render() } };
}
