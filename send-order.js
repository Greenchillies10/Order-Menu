// Anonymous sign-in and the one write the database rules accept for a new order.
import { SDK } from './firebase-config.js';

let app, pending;
function user() {
  pending ||= import(`${SDK}firebase-auth.js`).then(async m => {
    const auth = m.getAuth(app);
    await auth.authStateReady();
    return auth.currentUser || (await m.signInAnonymously(auth)).user;
  }).catch(e => { pending = null; throw e });
  return pending;
}
export function signIn(firebaseApp) { app = firebaseApp; user().catch(e => console.warn('sign-in', e.message)) }

// The order, its owner and the rate stamp are saved together or not at all.
export async function sendOrder(api, database, path, build) {
  const { uid } = await user(), key = api.push(api.ref(database, path)).key, data = build(key);
  await api.update(api.ref(database), { [`${path}/${key}`]: { ...data, uid }, [`order_owner/${key}`]: uid, [`rate/${uid}`]: { at: api.serverTimestamp(), order: key } });
  return { key, data };
}
