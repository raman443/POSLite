/* ********************** App Informantion *****************
AppName:POSLite
Author: Seetharaman Vanam
**** Key Components of Application ******
Header.jsx - UI Screen component Representing Header bar search & sync functionality.
Catalog.jsx - UI Screen component showing list of products available.
Cart.jsx- UI Screen component to add items to cart, place order and generate receipt.
StatusBoard.jsx- This Component maintail status of all orders. 
offline-data-store.js - To store and retrive the offline data to the indexeddb.
sync-engine.js - syncs offline data with server data efficiently in the background.
******************** Key Hilights *******************
- Clean Folder structure with separation of concerns, Highly Scalable and loosely coupled components.
- This application follows mutiple best practices and architectuaral principle like
  Modular Architecture, Single Responsibility, Code Reusability, Global Feature Persistence.
- Used Preact via @preact/compat as a drop-in React replacement, this give us a 10× smaller framework footprint ideal for POS systems. 
- Memoisation to solved performance issues with large lists.
- Offline-First with Write-Behind Queue.
- Repository Pattern.
- Event-Driven Architecture.
- Test-Driven Development.
- Clean Code & Styling Practices.
*/
import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import { EventBus } from './core/event-bus.js';
import { OfflineDataStore } from './core/offline-data-store.js';
import { OrderStore } from './core/order-store.js';
import { PrintJobManager } from './core/print-job-manager.js';
import { SyncEngine } from './core/sync-engine.js';
import { ensureDB, DB_NAME } from './core/bootstrap/ensure-db.js';
import { seedProducts } from './core/bootstrap/seed-products.js';
import Header from './components/Header';
import Catalog from './components/Catalog';
import Cart from './components/Cart';
import StatusBoard from './components/StatusBoard';
import Toasts from './components/Toasts';
import { CATEGORIES } from './constants/categories';

function useStores(){
  const bus = useMemo(()=> new EventBus(), []);
  const [ods, setOds] = useState(null);
  const [sync, setSync] = useState(null);
  const [printer, setPrinter] = useState(null);
  const [order, setOrder] = useState(null);

  useEffect(()=>{
    (async () => {
      await ensureDB();
      const ds = new OfflineDataStore(DB_NAME, bus);
      await ds.ready;
      await seedProducts(ds);
      const se = new SyncEngine(ds, bus, { baseUrl: '/api', batchSize: 200 });
      const pr = new PrintJobManager(ds, bus);
      const os = new OrderStore(ds, bus);
      setOds(ds); setSync(se); setPrinter(pr); setOrder(os);
    })();
  }, [bus]);

  return { bus, ods, sync, printer, order };
}

export default function App(){
  const { bus, sync, printer, order } = useStores();
  const [query, setQuery] = useState({ q:'', category: null });
  const searchRef = useRef(null);
 
  useEffect(()=>{
    const onKey = (e) => {
      if (e.key === '/') { e.preventDefault(); searchRef.current?.focus(); }
      if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
        if (order?.cart?.items?.length) {
          (async()=>{
            const ord = await order.placeOrder();
            await printer.enqueue({ order: ord, items: [], destination:'receipt', priority:5 });
          })();
        } else bus.emit('toast', { kind:'warn', text:'Cart is empty' });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [order, printer, bus]);

  if (!order) return <div className="app" style={{padding:20}}>Loading…</div>;

  const handleSyncClick = useCallback(async () => {
    if (!sync) return;
    bus.emit('toast', { kind: 'ok', text: 'Sync started…' });
    try {
      await sync.sync();
    } catch (_) {
    }
  }, [sync, bus]);

  return (
    <div className="app">
      <div className="card">
        <Header onSearchChange={(q)=> setQuery(prev=> ({...prev, q}))}
                onSyncClick={handleSyncClick}
                searchRef={searchRef} />
        <div className="filter-row">
          <select
            onChange={(e) =>
              setQuery((prev) => ({
                ...prev,
                category: e.target.value === 'All' ? null : e.target.value,
              }))
            }
          >
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
        <Catalog order={order} query={query} bus={bus} />
        <StatusBoard order={order} bus={bus} />
      </div>
      <Cart order={order} printer={printer} bus={bus} />
      <Toasts bus={bus} />
    </div>
  );
}