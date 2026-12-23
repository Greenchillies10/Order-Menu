// The same file is used by Order-Counter and Order-Menu. Keep both copies identical.
// databaseURL must be the full address shown in Firebase console > Realtime Database > Data.
export const firebaseConfig = {
  apiKey: "AIzaSyAxcNH8_fIB078claeuL6dCSL9S6CZ26HQ",
  authDomain: "order-counter-a669b.firebaseapp.com",
  databaseURL: "https://order-counter-a669b-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "order-counter-a669b",
  storageBucket: "order-counter-a669b.firebasestorage.app",
  messagingSenderId: "683932127652",
  appId: "1:683932127652:web:777e823b9bbb9048ef3131"
};
export const MENU_PATH = 'public_menu';
export const ORDERS_PATH = 'green chillies 10';
export const SDK = 'https://www.gstatic.com/firebasejs/10.14.1/';
export const isConfigured = () => {
  try { return /.\.(firebaseio\.com|firebasedatabase\.app)$/.test(new URL(firebaseConfig.databaseURL).hostname) }
  catch { return false }
};
// Database keys cannot contain . # $ [ ] /
export const keyOf = id => String(id).replace(/[.#$\[\]\/]/g, '_');
