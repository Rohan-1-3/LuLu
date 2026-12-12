let connection;
function open() {
  return connection ||= new Promise((resolve, reject) => {
    const request = indexedDB.open('lulu', 2);
    request.onupgradeneeded = () => {
      const db = request.result;
      for (const name of ['entries', 'wishlist']) {
        if (!db.objectStoreNames.contains(name)) db.createObjectStore(name, { keyPath: 'id' });
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => { db.close(); connection = null; };
      resolve(db);
    };
    request.onerror = () => { connection = null; reject(request.error); };
  });
}

async function run(names, mode, fn) {
  const db = await open();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(names, mode);
    tx.oncomplete = () => resolve(request?.result);
    tx.onabort = () => reject(tx.error || new Error('The local storage transaction was interrupted.'));
    let request;
    try { request = fn(tx); }
    catch (error) { tx.abort(); reject(error); }
  });
}

export const all = (name = 'entries') => run(name, 'readonly', (tx) => tx.objectStore(name).getAll());
export const put = (entry, name = 'entries') => run(name, 'readwrite', (tx) => tx.objectStore(name).put(entry));
export const remove = (id, name = 'entries') => run(name, 'readwrite', (tx) => tx.objectStore(name).delete(id));
export const importAll = (entries, wishlist) => run(['entries', 'wishlist'], 'readwrite', (tx) => {
  for (const entry of entries) tx.objectStore('entries').put(entry);
  for (const item of wishlist) tx.objectStore('wishlist').put(item);
});
