// Online menu and incoming customer orders. The counter keeps working if this cannot load.
import { firebaseConfig, MENU_PATH, ORDERS_PATH, SDK, isConfigured, keyOf } from './firebase-config.js';
import { autoPrint, hasOrder } from './autoprint.js';
import { joinedOf, takenBy } from './seats.js';
import { DEFAULTS, load, adoptNumber, offlineNumber, deviceTag, today } from './receipt.js';
import { mergeOrder, stable, allLines } from './sync.js';

const native = window.Capacitor?.isNativePlatform?.() ? window.Capacitor.Plugins.CounterNative : null;
// In the app, new orders wait while it is off screen: the background service handles them then.
const onScreen = () => new Promise(done => {
  const check = () => {
    if (native && document.hidden) return;
    document.removeEventListener('visibilitychange', check);
    done();
  };
  document.addEventListener('visibilitychange', check);
  check();
});
// Invoice numbers the service issued while the app was away.
function adoptNumbers(allocated = {}) {
  const d = load('billNos', {}), order = day => day ? day.slice(4) + day.slice(2, 4) + day.slice(0, 2) : '';
  d.map ||= {};
  let changed = false;
  for (const [id, { n, ddmm, day }] of Object.entries(allocated)) {
    if (d.map[id]) continue;
    d.map[id] = { n, ddmm };
    changed = true;
    const last = typeof n === 'number' ? n : 0;
    if (order(day) > order(d.day)) { d.day = day; d.last = last }
    else if (day === d.day) d.last = Math.max(d.last || 0, last);
  }
  if (changed) try { localStorage.setItem('billNos', JSON.stringify(d)) } catch {}
}

// A tapped notification: ui.js opens window.orderTarget once the order is on this phone.
function watchNotificationTaps() {
  if (!native) return;
  const open = target => {
    if (!target?.orderId) return;
    window.orderTarget = target;
    window.openOrderTarget?.();
  };
  native.addListener('notificationTapped', data => {
    native.consumePendingNotificationTarget().catch(() => {});
    open(data);
  });
  native.consumePendingNotificationTarget().then(open).catch(() => {});
}

const QUEUE = 'menuQueue';
// Shown on the Menu tab and under Account. Set only after the server confirms a menu write.
const changed = () => window.dispatchEvent(new Event('menusync'));
const synced = () => { try { localStorage.setItem('lastMenuSyncedAt', String(Date.now())) } catch {} changed() };
// Online order settings (call button and Sunday rules), read by the customer page.
const CONFIG_PATH = 'public_config', CONFIG = 'shopConfig', CONFIG_PENDING = 'shopConfigPending';
export const readConfig = () => { try { return JSON.parse(localStorage.getItem(CONFIG)) || {} } catch { return {} } };
const read = () => { try { return JSON.parse(localStorage.getItem(QUEUE)) || {} } catch { return {} } };
const write = q => { try { localStorage.setItem(QUEUE, JSON.stringify(q)) } catch {} };
// Dishes without a price stay off the customer page.
const publicDish = m => m.p > 0 ? { n: m.n, p: m.p, c: m.c || 'Other', o: m.o ?? 1e12, on: m.on !== false, catOff: !!m.coff, inStock: m.on !== false && !m.coff } : null;
const replacing = () => { try { return !!localStorage.getItem('menuReplace') } catch { return false } };
const replaced = () => { try { localStorage.removeItem('menuReplace') } catch {} };
// Each table's taken seats and unpaid bills, read from the orders saved on this phone.
function occupiedTables() {
  const open = JSON.parse(localStorage.getItem('orders') || '[]').filter(o => o.orderType === 'dine-in' && !o.closedAt);
  const tables = {}, part = o => ({ seat: o.seat || '', persons: o.persons || '1' });
  for (const o of open) {
    const t = tables['table_' + o.tableNumber] ||= { occupied: true, persons: o.persons || '1', bills: [] };
    t.bills.push(part(o));
    t.seats = takenBy(t.bills);
  }
  for (const o of open) for (const n of joinedOf(o))
    tables['table_' + n] ||= { occupied: true, persons: o.persons || '1', seats: 'WHOLE', joinedTo: o.tableNumber, bills: [part(o)] };
  return tables;
}

// ---- orders shared between phones
const SHARED = 'admin_orders', COUNTER = 'counters/daily', BASE = 'syncBase';
const DAY = 864e5, dayText = t => new Date(t).toLocaleDateString('en-CA');
// Unfinished orders, and anything touched today.
const current = o => (o.orderType === 'dine-in' ? !o.closedAt : !['Delivered', 'Cancelled'].includes(o.status))
  || dayText(Math.max(o.ts || 0, o.closedAt || 0)) === dayText(Date.now());

export function createCloud({ getMenu, onAdopt, onOrder, onConfig, onShared, onNumbers, status }) {
  let api = null, database = null, auth = null, user = null, stopListening = null, stopConfig = null, sentTables = null;
  let idToken = '', sentNative = null, sentToken = '', intake = Promise.resolve();
  let connected = false, ready = false, stopShared = null, sharedStops = [], numbering = Promise.resolve();
  // base[id] = { rev, order }: the last copy this phone and the database agreed on.
  let base = load(BASE, {});
  const flying = new Set(), seenWhileFlying = new Map(), wanted = new Set();
  const saveBase = () => { try { localStorage.setItem(BASE, JSON.stringify(base)) } catch {} };
  // Throws if the saved orders cannot be read, so a damaged list is never mistaken for deletions.
  const localOrders = () => new Map(JSON.parse(localStorage.getItem('orders') || '[]').map(o => [keyOf(o.id), o]));
  const parse = v => { try { return v?.json ? JSON.parse(v.json) : null } catch { return null } };
  const failed = () => status('Orders are not syncing between phones. Check the admin_orders and counters database rules.', user);

  // Database copy -> this phone.
  function receiveShared(key, value, changes) {
    if (!value || !(value.deleted || value.json)) return;
    if (flying.has(key)) return void seenWhileFlying.set(key, value);
    const known = base[key], rev = value.rev || 0;
    if (known && rev <= known.rev) return;
    const local = localOrders().get(key) || null;
    if (value.deleted) {
      delete base[key];
      if (local) changes.push({ id: local.id, order: null, before: local });
      return;
    }
    const theirs = parse(value);
    if (!theirs) return;
    if (value.no) adoptNumber(theirs.id, value.no);
    // Deleted on this phone and not sent yet: the delete goes out next.
    const merged = !local && known ? null : mergeOrder(known?.order || null, local, theirs);
    base[key] = { rev, order: theirs };
    if (merged && stable(merged) !== stable(local)) changes.push({ id: merged.id, order: merged, before: local });
  }
  function apply(changes) {
    if (changes.length) onShared(changes);
    saveBase();
    sharedPrint(changes);
  }

  // This phone -> database.
  function pushShared() {
    if (!user || !ready) return;
    let local;
    try { local = localOrders() } catch { return }
    for (const key of new Set([...local.keys(), ...Object.keys(base)])) {
      const mine = local.get(key) || null, known = base[key];
      if (flying.has(key) || (mine && known && stable(mine) === stable(known.order)) || (!known && !current(mine))) continue;
      send(key, mine, known);
    }
  }
  async function send(key, mine, known) {
    flying.add(key);
    try {
      const no = mine && load('billNos', {}).map?.[mine.id];
      const result = await api.runTransaction(api.ref(database, SHARED + '/' + key), cur => {
        if (cur?.deleted) return cur;
        const rev = (cur?.rev || 0) + 1, keep = cur?.kotPrinted ? { kotPrinted: cur.kotPrinted } : {};
        if (!mine) return { ...keep, deleted: true, rev, at: Date.now() };
        const merged = mergeOrder(known?.order || null, mine, parse(cur)) || mine;
        const number = cur?.no || no;
        return { ...keep, json: JSON.stringify(merged), rev, at: Date.now(), ...(number ? { no: number } : {}) };
      }, { applyLocally: false });
      const value = result.snapshot.val(), changes = [], now = localOrders().get(key) || null;
      if (!value || value.deleted) {
        delete base[key];
        if (now) changes.push({ id: now.id, order: null, before: now });
      } else {
        const agreed = parse(value);
        base[key] = { rev: value.rev, order: agreed };
        // Keeps anything changed on this phone while the write was on its way.
        const next = now && mergeOrder(mine, now, agreed);
        if (next && stable(next) !== stable(now)) changes.push({ id: next.id, order: next, before: now });
      }
      flying.delete(key);
      const later = seenWhileFlying.get(key);
      seenWhileFlying.delete(key);
      if (later) receiveShared(key, later, changes);
      apply(changes);
    } catch {
      // Tried again by the timer.
      flying.delete(key);
      seenWhileFlying.delete(key);
    }
  }
  function watchShared() {
    ready = false;
    stopShared = api.onValue(api.ref(database, SHARED), snap => {
      const all = snap.val() || {}, changes = [], first = !ready;
      try { for (const [key, value] of Object.entries(all)) receiveShared(key, value, changes) } catch { return }
      ready = true;
      apply(changes);
      pushShared();
      // Finished orders older than four days are tidied out of the shared list.
      if (first) for (const [key, value] of Object.entries(all)) {
        const o = parse(value);
        if (value.at < Date.now() - 4 * DAY && (value.deleted || (o && !current(o)))) {
          delete base[key];
          api.remove(api.ref(database, SHARED + '/' + key)).catch(() => {});
        }
      }
    }, failed);
  }

  // ---- one daily invoice and token counter for all phones
  const haveNumber = id => load('billNos', {}).map?.[id];
  async function assign(id) {
    if (haveNumber(id)) return;
    if (!user || !connected) return;
    const now = today(), key = keyOf(id), saved = load('billNos', {});
    const result = await api.runTransaction(api.ref(database, COUNTER), cur => {
      const fresh = cur?.day !== now.day;
      // The first number of the day continues from anything this phone already issued today.
      const next = fresh ? { day: now.day, last: saved.day === now.day ? saved.last || 0 : 0, map: {} } : { ...cur, map: { ...cur.map } };
      if (next.map[key] === undefined) next.map[key] = ++next.last;
      return next;
    }, { applyLocally: false });
    const n = result.snapshot.val()?.map?.[key];
    if (n === undefined) return;
    // A number printed while waiting stays; the database is corrected to match it.
    const printed = haveNumber(id);
    if (printed) return api.set(api.ref(database, COUNTER + '/map/' + key), printed.n);
    adoptNumber(id, { n, ddmm: now.ddmm, day: now.day });
    onNumbers?.();
  }
  // Waits up to 4 seconds. Without internet the bill takes this phone's own offline series.
  function reserve(id) {
    if (haveNumber(id) || !user) return Promise.resolve();
    wanted.add(id);
    const job = numbering = numbering.then(() => assign(id)).catch(failed).finally(() => wanted.delete(id));
    return Promise.race([job, new Promise(done => setTimeout(done, 4000))]).then(() => { if (!haveNumber(id)) offlineNumber(id) });
  }
  // Listing an order asks for its number without ever falling back to the offline series.
  function request(id) {
    if (!user || !connected || haveNumber(id) || wanted.has(id)) return;
    wanted.add(id);
    numbering = numbering.then(() => assign(id)).catch(failed).finally(() => wanted.delete(id));
  }
  function watchCounter() {
    return api.onValue(api.ref(database, COUNTER), snap => {
      const value = snap.val(), now = today();
      if (value?.day !== now.day) return;
      let changed = false;
      for (const [key, n] of Object.entries(value.map || {})) {
        const order = [...localOrders().values()].find(o => keyOf(o.id) === key);
        if (order && adoptNumber(order.id, { n, ddmm: now.ddmm, day: now.day })) changed = true;
      }
      if (changed) onNumbers?.();
    }, failed);
  }

  // A customer order that arrived through the other phone still alerts here, and the primary phone prints it.
  async function sharedPrint(changes) {
    const keysOf = o => !o ? [] : o.orderType === 'dine-in' ? o.keys || [] : o.online ? [o.id] : [];
    for (const { order, before } of changes) {
      if (!order || order.closedAt || order.status === 'Cancelled') continue;
      for (const key of keysOf(order)) {
        const batch = (order.extras || []).find(x => x.key === key);
        const at = batch?.ts || order.ts;
        if (keysOf(before).includes(key) || Date.now() - at > 10 * 60000 || (native && document.hidden)) continue;
        let printKot = true;
        if (native) try { printKot = (await native.claimOrder({ key })).printKot } catch {}
        await reserve(order.id);
        onOrder.alert(order, !!batch);
        autoPrint(key, { timestamp: at }, !printKot);
      }
    }
  }
  window.billCounter = {
    request,
    reset: () => user && api.set(api.ref(database, COUNTER), { day: today().day, last: 0 }).catch(failed)
  };


  // Saves this phone's FCM address so the Apps Script relay can push to it.
  async function savePushToken() {
    if (!native || !user) return;
    const uid = user.uid;
    try {
      const { token } = await native.getPushToken();
      if (!token || uid + token === sentToken) return;
      await api.set(api.ref(database, 'admin_tokens/' + uid), token);
      sentToken = uid + token;
    } catch { status('Closed-app alerts are not set up. Check the admin_tokens database rule.', user) }
  }

  // Gives the background service what it needs. Sends only when something changed.
  function syncNative() {
    if (!native || !user || !idToken) return;
    const printer = load('printer', null), show = load('rcptShow', {});
    let auto = false, screen = false;
    try { auto = localStorage.getItem('autoKot') === 'on' && localStorage.getItem('autoKotNew') !== 'off'; screen = localStorage.getItem('btprint') === 'off' } catch {}
    const settings = {
      databaseURL: firebaseConfig.databaseURL, apiKey: firebaseConfig.apiKey, ordersPath: ORDERS_PATH,
      idToken, refreshToken: user.refreshToken,
      printerAddress: screen ? '' : printer?.address || '', autoPrintKot: auto,
      receipt: { name: load('rcpt', {}).name || DEFAULTS.name, kShop: show.kShop === true, kToken: show.kToken !== false, kNo: show.kNo !== false, kName: show.kName === true, kPersons: show.kPersons === true },
      menu: getMenu().map(m => ({ id: keyOf(m.id), n: m.n, c: m.c || 'Other', p: m.p })),
      openBills: load('orders', []).filter(o => o.orderType === 'dine-in' && !o.closedAt)
        .map(o => ({ id: o.id, tableNumber: o.tableNumber, seat: o.seat || '', persons: o.persons || '', joinedTables: joinedOf(o) })),
      billNos: load('billNos', {}),
      deviceTag: deviceTag()
    };
    const json = JSON.stringify(settings);
    if (json === sentNative) return;
    sentNative = json;
    native.syncBackgroundConfig(settings).catch(() => { sentNative = null });
  }
  async function resume() {
    if (!native) return;
    if (!document.hidden) try { adoptNumbers((await native.backgroundState()).allocated) } catch {}
    syncNative();
    savePushToken();
  }

  // Writes table_status only when it changes. A paid or cleared table drops out, which deletes it.
  function syncTables() {
    // Waits for the other phone's orders, so an old list cannot free a busy table.
    if (!user || !ready) return;
    let tables, json;
    try { tables = occupiedTables(); json = JSON.stringify(tables) } catch { return }
    if (json === sentTables) return;
    sentTables = json;
    api.set(api.ref(database, 'table_status'), tables).catch(() => {
      status('Table status was not updated. Publish the new database rules.', user);
      setTimeout(() => { sentTables = null }, 30000);
    });
  }

  // Customers see only one word per order. No names, phones, items or prices go here.
  const sentStage = new Map();
  function syncStatus() {
    if (!user) return;
    const recent = Date.now() - 2 * 864e5, stages = {};
    for (const o of load('orders', [])) {
      if (o.status === 'Cancelled' || Math.max(o.ts || 0, o.closedAt || 0) < recent) continue;
      if (o.orderType === 'dine-in') for (const key of o.keys || []) {
        const kitchen = (o.extras || []).find(x => x.key === key)?.kitchen || o.kitchen;
        stages[key] = o.closedAt ? 'delivered' : kitchen === 'Served' ? 'ready' : 'preparing';
      } else if (o.online) stages[o.id] = o.status === 'Delivered' ? 'delivered' : o.status === 'Preparing' ? 'preparing' : o.status === 'Out for Delivery' ? 'ready' : 'received';
    }
    for (const [id, stage] of Object.entries(stages)) {
      if (sentStage.get(id) === stage) continue;
      sentStage.set(id, stage);
      api.set(api.ref(database, 'order_status/' + keyOf(id)), stage).catch(() => {
        status('Customer order tracking was not updated. Check the order_status database rule.', user);
        setTimeout(() => sentStage.delete(id), 30000);
      });
    }
  }

  // Settings changed on this phone wait until the server confirms them. Otherwise the online copy wins.
  const pendingConfig = () => { try { return !!localStorage.getItem(CONFIG_PENDING) } catch { return false } };
  function flushConfig() {
    if (!user || !pendingConfig()) return;
    const sent = readConfig(), json = JSON.stringify(sent);
    api.set(api.ref(database, CONFIG_PATH), sent).then(() => {
      if (JSON.stringify(readConfig()) === json) localStorage.removeItem(CONFIG_PENDING);
    }).catch(() => status('Online order settings were not saved. Publish the new database rules.', user));
  }
  function saveConfig(patch) {
    // Merged, so a settings screen that does not know a field cannot erase it.
    const config = { ...readConfig(), ...patch };
    try { localStorage.setItem(CONFIG, JSON.stringify(config)); localStorage.setItem(CONFIG_PENDING, '1') } catch {}
    flushConfig();
  }

  // Menu changes wait here until the server confirms them, so none are lost while offline.
  function queue(id, value) { const q = read(); q[keyOf(id)] = value; write(q); changed(); flush() }
  function flush() {
    if (!user) return;
    for (const [key, value] of Object.entries(read())) {
      api.set(api.ref(database, MENU_PATH + '/' + key), value).then(() => {
        const q = read();
        if (JSON.stringify(q[key]) === JSON.stringify(value)) { delete q[key]; write(q); synced() }
      }).catch(() => status('The online menu was not updated. Check the database rules.', user));
    }
  }
  const whole = () => Object.fromEntries(getMenu().filter(publicDish).map(m => [keyOf(m.id), publicDish(m)]));
  async function publishAll() { await api.set(api.ref(database, MENU_PATH), whole()); write({}); replaced(); synced() }
  window.menuSync = {
    signedIn: () => !!user,
    waiting: () => Object.keys(read()).length,
    now: async () => {
      if (!user) throw new Error('Sign in under Settings > Account / Sign In first.');
      // An empty phone must not wipe the online menu.
      if (!getMenu().length) throw new Error('Add dishes before syncing.');
      // Firebase holds a write while offline, so stop waiting after 10 seconds.
      await Promise.race([publishAll(), new Promise((_, fail) => setTimeout(() => fail(new Error('No reply yet. Check the internet.')), 10000))]);
    }
  };

  async function receive(snap) {
    await onScreen();
    const value = snap.val(), known = hasOrder(snap.key);
    let printKot = true;
    if (native) try {
      const claim = await native.claimOrder({ key: snap.key });
      printKot = claim.printKot;
      adoptNumbers(claim.allocated);
    } catch {}
    // Remove from the queue only after the order is safely saved on this phone.
    if (await onOrder(snap.key, value)) {
      pushShared();
      const saved = JSON.parse(localStorage.getItem('orders') || '[]').find(o => o.id === snap.key || o.keys?.includes(snap.key));
      if (saved) await reserve(saved.id);
      if (!known) autoPrint(snap.key, value, !printKot);
      api.remove(snap.ref).catch(() => {}); syncTables(); syncNative();
    }
  }

  async function listen() {
    const menuRef = api.ref(database, MENU_PATH);
    try {
      const remote = (await api.get(menuRef)).val();
      if (remote && localStorage.getItem('menuSeeded')) onAdopt(remote, read());
      localStorage.removeItem('menuSeeded');
      if (getMenu().length && (replacing() || !remote)) await publishAll();
    } catch { status('Could not reach the online menu. It will retry when you reopen the app.', user) }
    flush();
    flushConfig();
    stopShared?.();
    sharedStops.forEach(stop => stop());
    watchShared();
    sharedStops = [watchCounter(), api.onValue(api.ref(database, '.info/connected'), s => { connected = s.val() === true; if (connected) onNumbers?.() })];
    if (window.oos) sharedStops.push(window.oos.watch(api, database));
    stopConfig?.();
    stopConfig = api.onValue(api.ref(database, CONFIG_PATH), snap => {
      if (pendingConfig() || !snap.exists()) return;
      try { localStorage.setItem(CONFIG, JSON.stringify(snap.val())) } catch {}
      onConfig(snap.val());
    }, () => status('Online order settings could not be read. Publish the new database rules.', user));
    // One at a time, oldest first. claimOrder() stops a second KOT for the same order ID.
    const take = snap => { intake = intake.then(() => receive(snap)).catch(() => {}) };
    const denied = () => status('This account cannot read online orders. Check the UID in the database rules.', user);
    const queueRef = api.ref(database, ORDERS_PATH);
    const stops = [api.onChildAdded(queueRef, take, denied), api.onChildChanged(queueRef, take, denied)];
    stopListening = () => stops.forEach(stop => stop());
  }

  async function start() {
    watchNotificationTaps();
    if (!isConfigured()) return status('Online ordering is not set up: the database address in firebase-config.js is incomplete.', null);
    try {
      const [app, db, au] = await Promise.all(['app', 'database', 'auth'].map(n => import(`${SDK}firebase-${n}.js`)));
      api = { ...db, ...au };
      const fb = app.initializeApp(firebaseConfig);
      database = db.getDatabase(fb);
      auth = au.initializeAuth(fb, { persistence: au.indexedDBLocalPersistence });
      au.onAuthStateChanged(auth, async u => {
        user = u;
        changed();
        sentTables = sentNative = null;
        sentStage.clear();
        sentToken = '';
        try { u ? localStorage.setItem('cloudNumbers', 'on') : localStorage.removeItem('cloudNumbers') } catch {}
        stopListening?.(); stopListening = null;
        stopShared?.(); stopShared = null; ready = false;
        sharedStops.forEach(stop => stop()); sharedStops = [];
        stopConfig?.(); stopConfig = null;
        status(u ? (native ? 'Signed in. Customer orders arrive even when the app is closed.' : 'Signed in. Customer orders arrive while the app is open.') : 'Sign in to publish your menu and receive customer orders.', u);
        if (!u) return native?.syncBackgroundConfig({ signedOut: true }).catch(() => {});
        await resume();
        listen();
      });
      // Fires on sign-in and on every token refresh.
      au.onIdTokenChanged(auth, async u => {
        try { idToken = u ? await u.getIdToken() : '' } catch { return }
        syncNative();
      });
      document.addEventListener('visibilitychange', resume);
      // Picks up printer, switch, receipt, menu and table changes.
      setInterval(() => { pushShared(); syncTables(); syncNative(); syncStatus() }, 2000);
    } catch { status('Could not connect. Check the internet, then reopen the app.', null) }
  }

  return {
    start,
    reserve,
    // Called after every change to the orders on this phone.
    ordersChanged: () => setTimeout(() => { pushShared(); syncTables() }, 50),
    save: m => queue(m.id, publicDish(m)),
    remove: id => queue(id, null),
    publishAll,
    saveConfig,
    signIn: (email, password) => auth ? api.signInWithEmailAndPassword(auth, email, password) : Promise.reject(new Error('offline')),
    signOut: async () => {
      // Waits at most 3 seconds, so signing out still works offline.
      if (native && user) await Promise.race([api.remove(api.ref(database, 'admin_tokens/' + user.uid)).catch(() => {}), new Promise(done => setTimeout(done, 3000))]);
      return api.signOut(auth);
    }
  };
}
