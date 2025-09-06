export const idb = {
  open(name, version, upgradeCb){
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(name, version);
      req.onupgradeneeded = () => upgradeCb(req.result, req.oldVersion);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  },
  tx(dbName, storeNames, mode, scope){
    return new Promise((resolve, reject) => {
      const openReq = indexedDB.open(dbName);
      openReq.onsuccess = () => {
        const db = openReq.result;
        const tx = db.transaction(storeNames, mode);
        const stores = Array.isArray(storeNames) ? storeNames.map(n => tx.objectStore(n)) : [tx.objectStore(storeNames)];
        scope(tx, ...stores);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
        tx.onabort = () => reject(tx.error || new Error('Transaction aborted'));
      };
      openReq.onerror = () => reject(openReq.error);
    });
  },
  get(dbName, storeName, key){
    return new Promise((resolve, reject) => {
      const openReq = indexedDB.open(dbName);
      openReq.onsuccess = () => {
        const db = openReq.result;
        const tx = db.transaction(storeName, 'readonly');
        const store = tx.objectStore(storeName);
        const req = store.get(key);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      };
      openReq.onerror = () => reject(openReq.error);
    });
  },
  put(dbName, storeName, value){
    return new Promise((resolve, reject) => {
      const openReq = indexedDB.open(dbName);
      openReq.onsuccess = () => {
        const db = openReq.result;
        const tx = db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        const req = store.put(value);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      };
      openReq.onerror = () => reject(openReq.error);
    });
  },
  del(dbName, storeName, key){
    return new Promise((resolve, reject) => {
      const openReq = indexedDB.open(dbName);
      openReq.onsuccess = () => {
        const db = openReq.result;
        const tx = db.transaction(storeName, 'readwrite');
        const store = tx.objectStore(storeName);
        const req = store.delete(key);
        req.onsuccess = () => resolve(true);
        req.onerror = () => reject(req.error);
      };
      openReq.onerror = () => reject(openReq.error);
    });
  },
  indexRange(dbName, storeName, indexName, query, direction='next', limit=0){
    return new Promise((resolve, reject) => {
      const openReq = indexedDB.open(dbName);
      openReq.onsuccess = () => {
        const db = openReq.result;
        const tx = db.transaction(storeName, 'readonly');
        const store = tx.objectStore(storeName);
        const idx = indexName ? store.index(indexName) : store;
        const req = idx.openCursor(query, direction);
        const out = [];
        req.onsuccess = () => {
          const cursor = req.result;
          if (cursor) {
            out.push(cursor.value);
            if (limit && out.length >= limit) { resolve(out); tx.abort(); return; }
            cursor.continue();
          } else resolve(out);
        };
        req.onerror = () => reject(req.error);
      };
      openReq.onerror = () => reject(openReq.error);
    });
  }
};
