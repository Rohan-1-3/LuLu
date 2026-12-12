// Local storage in IndexedDB. Swap this file's functions for a sync backend later; app.js only uses these four.
const open = () => new Promise((res, rej) => {
  const r = indexedDB.open('lulu', 1);
  r.onupgradeneeded = () => r.result.createObjectStore('entries', { keyPath: 'id' });
  r.onsuccess = () => res(r.result);
  r.onerror = () => rej(r.error);
});
async function run(mode, fn) {
  const db = await open();
  return new Promise((res, rej) => {
    const t = db.transaction('entries', mode);
    const req = fn(t.objectStore('entries'));
    t.oncomplete = () => res(req && req.result);
    t.onerror = () => rej(t.error);
  });
}
export const all = () => run('readonly', (s) => s.getAll());
export const put = (e) => run('readwrite', (s) => s.put(e));
export const remove = (id) => run('readwrite', (s) => s.delete(id));
