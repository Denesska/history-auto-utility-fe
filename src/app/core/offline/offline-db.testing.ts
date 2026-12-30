/** Keep every spec's IndexedDB separate from other specs and the real app. */
const TEST_PREFIX = 'hau-offline-spec-';

export function newOfflineTestDb(): string {
  return TEST_PREFIX + crypto.randomUUID();
}

/** The request's success event is not the transaction's commit. */
export function transactionCommitted(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error ?? new Error('IndexedDB transaction aborted'));
    tx.onerror = () => reject(tx.error ?? new Error('IndexedDB transaction failed'));
  });
}

export function deleteOfflineTestDb(name: string): Promise<void> {
  if (!name.startsWith(TEST_PREFIX)) throw new Error('Refusing to delete a non-test database');
  return new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(name);
    // Closing a database can wait for an in-flight transaction to commit. A
    // blocked event is not itself a leak; failure to finish deleting is.
    const timer = setTimeout(() => reject(new Error('Test database is still open: ' + name)), 3000);
    request.onsuccess = () => { clearTimeout(timer); resolve(); };
    request.onerror = () => { clearTimeout(timer); reject(request.error); };
  });
}
