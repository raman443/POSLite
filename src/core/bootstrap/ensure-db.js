import { idb } from '../indexeddb.js';

export const DB_VERSION = 1;
export const DB_NAME = 'pos-lite-react';

export async function ensureDB() {
  return idb.open(DB_NAME, DB_VERSION, (db) => {
    const mk = (name, opts) =>
      db.objectStoreNames.contains(name)
        ? db.transaction.objectStore(name)
        : db.createObjectStore(name, opts);

    const products = mk('products', { keyPath: 'id' });
    products.createIndex('by_name', 'name', { unique: false });
    products.createIndex('by_category', 'category', { unique: false });

    const orders = mk('orders', { keyPath: 'id' });
    orders.createIndex('by_status', 'status', { unique: false });
    orders.createIndex('by_createdAt', 'createdAt', { unique: false });
    orders.createIndex('by_updatedAt', 'updatedAt', { unique: false });

    const orderItems = mk('order_items', { keyPath: 'id' });
    orderItems.createIndex('by_orderId', 'orderId', { unique: false });

    const pending = mk('pending_ops', { keyPath: 'id' });
    pending.createIndex('by_createdAt', 'createdAt', { unique: false });

    const printJobs = mk('print_jobs', { keyPath: 'id' });
    printJobs.createIndex('by_status', 'status', { unique: false });
    printJobs.createIndex('by_priority', 'priority', { unique: false });
    printJobs.createIndex('by_createdAt', 'createdAt', { unique: false });

    mk('metadata', { keyPath: 'key' });
    mk('counters', { keyPath: 'key' });
  });
}
