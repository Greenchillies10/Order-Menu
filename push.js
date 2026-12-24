// Sends a saved order to the Apps Script relay, which pushes it to the counter phone.
export function createNotifier(db, database) {
  let url = '';
  db.onValue(db.ref(database, 'public_config/scriptUrl'), s => { url = String(s.val() || '') }, () => {});
  return orderPayload => {
    if (!/^https:\/\/script\.google\.com\/.+\/exec$/.test(url)) return;
    // Fire and forget. keepalive lets it finish if the customer closes the page.
    fetch(url, { method: 'POST', mode: 'no-cors', keepalive: true, body: JSON.stringify(orderPayload) }).catch(() => {});
  };
}
