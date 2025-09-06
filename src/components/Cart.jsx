import React, {useState} from 'react';
import { useEvent, fmtCurrency } from '../utils/appUtils';

function Cart({ order, printer, bus }){
  const [, setTick] = useState(0);
  useEvent(bus, 'cart:changed', ()=> setTick(t => t+1));
  const items = order?.cart?.items || [];
  const totals = order?.cart?.totals || { total: 0 };

  const place = async () => {
    if (!items.length) return bus.emit('toast', { kind:'warn', text:'Cart is empty' });
    const ord = await order.placeOrder();
    await printer.enqueue({ order: ord, items: [], destination:'receipt', priority:5 });
  };

  return (
    <div className="card cart">
      <div className="header"><h3 style={{margin:0}}>Cart</h3></div>
      <div className="items">
        {items.map(it => (
          <div key={it.id} className="item">
            <div>
              <div>{it.name}</div>
              <div className="meta">Size {it.size} {it.addons?.length?'+ addons':''}</div>
            </div>
            <div className="qty">
              <button onClick={()=>order.dec(it.id)}>-</button>
              <span>{it.qty}</span>
              <button onClick={()=>order.inc(it.id)}>+</button>
              <span style={{marginLeft:8}}>{fmtCurrency(it.price*it.qty)}</span>
              <button title="Remove" onClick={()=>order.remove(it.id)}>×</button>
            </div>
          </div>
        ))}
      </div>
      <div className="footer">
        <div className="total"><span>Total</span><span>{fmtCurrency(totals.total||0)}</span></div>
        <div className="actions">
          <button className="primary" onClick={place}>Place Order (Ctrl+Enter)</button>
          <button className="secondary" onClick={()=>{ order.clear(); bus.emit('toast',{kind:'ok', text:'Cart cleared'}); }}>Clear</button>
        </div>
      </div>
    </div>
  );
}

export default Cart;
