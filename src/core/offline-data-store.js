import { idb } from './indexeddb.js';

function uuid(){ 
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = Math.random()*16|0, v = c === 'x' ? r : (r&0x3|0x8);
    return v.toString(16);
  });
}

export class OfflineDataStore {
  constructor(dbName, bus){
    this.dbName = dbName;
    this.bus = bus;
    this.clientId = localStorage.getItem('clientId') 
      || (localStorage.setItem('clientId', uuid()), localStorage.getItem('clientId'));
    this.caches = new Map();
    this.ready = this._warm();
  }

  async _warm(){ await idb.open(this.dbName); }

  async metaGet(key){ return await idb.get(this.dbName, 'metadata', key); }
  async metaSet(key, value){ return await idb.put(this.dbName, 'metadata', { key, value }); }

  _cacheFor(store){ 
    if (!this.caches.has(store)) this.caches.set(store, new Map()); 
    return this.caches.get(store); 
  }

  async get(store, key){
    const cache = this._cacheFor(store);
    if (cache.has(key)) return cache.get(key);
    const val = await idb.get(this.dbName, store, key);
    cache.set(key, val);
    return val;
  }

  async put(store, value, { queueWrite=true } = {}){
    const seqKey = `seq:${this.clientId}`;
    const existingSeq = (await idb.get(this.dbName, 'counters', seqKey))?.value || 0;
    const newSeq = existingSeq + 1;
    await idb.put(this.dbName, 'counters', { key: seqKey, value: newSeq });

    value.updatedAt = Date.now();
    value.version = { clientId: this.clientId, seq: newSeq };

    await idb.put(this.dbName, store, value);
    this._cacheFor(store).set(value.id, value);
    this.bus.emit('data:changed', { store, kind:'put', value });

    if (queueWrite){
      await idb.put(this.dbName, 'pending_ops', {
        id: uuid(), store, op: 'put', value, 
        createdAt: Date.now(), attempts: 0, nextRetryAt: Date.now()
      });
      this.bus.emit('sync:pending', { count: 1 });
    }
    return value.id;
  }

  async putMany(store, values, { queueWrite=true } = {}){
    await idb.tx(this.dbName, [store, 'counters','pending_ops'], 'readwrite', (tx, s, counters, pending) => {
      const getReq = counters.get(`seq:${this.clientId}`);
      getReq.onsuccess = () => {
        let seq = (getReq.result?.value || 0);
        values.forEach(v => {
          seq += 1;
          v.updatedAt = Date.now();
          v.version = { clientId: this.clientId, seq };
          s.put(v);
          if (queueWrite) pending.put({
            id: uuid(), store, op:'put', value: v, 
            createdAt: Date.now(), attempts: 0, nextRetryAt: Date.now()
          });
        });
        counters.put({ key: `seq:${this.clientId}`, value: seq });
      };
    });
    values.forEach(v => this._cacheFor(store).set(v.id, v));
    this.bus.emit('data:changed', { store, kind:'putMany', count: values.length });
  }

  async delete(store, key, { queueWrite=true } = {}){
    await idb.del(this.dbName, store, key);
    this._cacheFor(store).delete(key);
    this.bus.emit('data:changed', { store, kind:'delete', id: key });
    if (queueWrite){
      await idb.put(this.dbName, 'pending_ops', { 
        id: uuid(), store, op:'delete', key, 
        createdAt: Date.now(), attempts: 0, nextRetryAt: Date.now()
      });
      this.bus.emit('sync:pending', { count: 1 });
    }
  }

  async query(store, { index=null, range=null, direction='next', limit=0 }){
    return await idb.indexRange(this.dbName, store, index, range, direction, limit);
  }

  async createOrder(order, items){
    await idb.tx(this.dbName, ['orders','order_items'], 'readwrite', (tx, orders, orderItems) => {
      orders.put(order);
      items.forEach(it => orderItems.put(it));
    });
    await idb.put(this.dbName, 'pending_ops', { 
      id: uuid(), store:'orders', op:'put', value: order, 
      createdAt: Date.now(), attempts: 0, nextRetryAt: Date.now()
    });
    for (const it of items){
      await idb.put(this.dbName, 'pending_ops', { 
        id: uuid(), store:'order_items', op:'put', value: it, 
        createdAt: Date.now(), attempts: 0, nextRetryAt: Date.now()
      });
    }
    this.bus.emit('data:changed', { store: 'orders', kind:'createOrder', order, items });
  }

  async deleteOrder(orderId){
    const items = await this.query('order_items', { index:'by_orderId', range: IDBKeyRange.only(orderId) });
    await idb.tx(this.dbName, ['orders','order_items'], 'readwrite', (tx, orders, orderItems) => {
      orders.delete(orderId);
      items.forEach(it => orderItems.delete(it.id));
    });
    await idb.put(this.dbName, 'pending_ops', { 
      id: uuid(), store:'orders', op:'delete', key: orderId, 
      createdAt: Date.now(), attempts: 0, nextRetryAt: Date.now()
    });
    for (const it of items){
      await idb.put(this.dbName, 'pending_ops', { 
        id: uuid(), store:'order_items', op:'delete', key: it.id, 
        createdAt: Date.now(), attempts: 0, nextRetryAt: Date.now()
      });
    }
    this.bus.emit('data:changed', { store: 'orders', kind:'deleteOrder', orderId });
  }

  async getPendingOps({ limit=200, dueBefore=Date.now() } = {}) {
    const all = await this.query('pending_ops', { index:'by_createdAt', direction:'next', limit: 0 });
    return all.filter(op => (op.nextRetryAt||0) <= dueBefore).slice(0, limit);
  }

  async removePendingOp(opId){
    await idb.del(this.dbName, 'pending_ops', opId);
  }

  async bumpPendingOpBackoff(opId){
    const op = await idb.get(this.dbName, 'pending_ops', opId);
    if (!op) return;
    const attempt = (op.attempts||0) + 1;
    const base = 1000, max = 60000;
    const delay = Math.min(max, base * (2 ** Math.min(attempt, 8)));
    op.attempts = attempt;
    op.nextRetryAt = Date.now() + delay + Math.floor(Math.random()*500);
    await idb.put(this.dbName, 'pending_ops', op);
  }

  async runTxn(fn){
    const tx = await idb.tx(this.dbName, ['products','orders','order_items','metadata'], 'readwrite', (tx, ...stores) => fn(tx, ...stores));
    return tx;
  }

  isNewer(localVersion, remoteVersion){ 
    if (!remoteVersion) return true; 
    if (localVersion.clientId === remoteVersion.clientId){ 
      return localVersion.seq > remoteVersion.seq; 
    } 
    return true; 
  }
}
