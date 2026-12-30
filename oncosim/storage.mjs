const database = new Promise((resolve, reject) => {
  const open = indexedDB.open('oncosim-v01', 1)
  open.onupgradeneeded = () =>
    open.result.createObjectStore('cases', { keyPath: 'id' })
  open.onsuccess = () => resolve(open.result)
  open.onerror = () => reject(open.error)
})
export async function transaction(fn) {
  const db = await database
  return new Promise((resolve, reject) => {
    const tx = db.transaction('cases', 'readwrite'),
      store = tx.objectStore('cases')
    let result, error
    tx.oncomplete = () => resolve(result)
    tx.onabort = () => reject(error || tx.error)
    fn(
      store,
      (req) => {
        result = req
      },
      (err) => {
        error = err
        tx.abort()
      },
    )
  })
}
