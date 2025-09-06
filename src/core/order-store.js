export class OrderStore {
  constructor(ods, bus){
    this.ods = ods; this.bus = bus;
    this.cart = { id: null, items: [], notes: '', totals: { qty:0, sub:0, tax:0, total:0 } };
    this.taxRate = 0.07;
  }

  async searchProducts({ q='', category=null, limit=60, startAfter=0 }){
    const all = await this.ods.query('products', { index: category ? 'by_category' : 'by_name', range: category ? IDBKeyRange.only(category) : null });
    let filtered = all;
    if (q) { const s = q.toLowerCase(); filtered = all.filter(p => p.name.toLowerCase().includes(s)); }
    return filtered.slice(startAfter, startAfter + limit);
  }

  addToCart(product, { size='M', addons=[] } = {}){
    const base = product.price + (product.options?.sizes?.find(s => s.code===size)?.priceDelta || 0) + addons.reduce((a,ad)=> a + (product.options?.addons?.find(x=>x.code===ad)?.priceDelta || 0), 0);
    const item = { id: crypto.randomUUID(), productId: product.id, name: product.name, price: base, qty: 1, size, addons };
    this.cart.items.push(item); this._recalc(); this.bus.emit('cart:changed', this.cart);
  }
  inc(id){ const it = this.cart.items.find(i=>i.id===id); if (it){ it.qty++; this._recalc(); this.bus.emit('cart:changed', this.cart);} }
  dec(id){ const it = this.cart.items.find(i=>i.id===id); if (it){ it.qty = Math.max(1, it.qty-1); this._recalc(); this.bus.emit('cart:changed', this.cart);} }
  remove(id){ const idx = this.cart.items.findIndex(i=>i.id===id); if (idx>=0){ this.cart.items.splice(idx,1); this._recalc(); this.bus.emit('cart:changed', this.cart);} }
  clear(){ this.cart = { id: null, items: [], notes: '', totals: { qty:0, sub:0, tax:0, total:0 } }; this.bus.emit('cart:changed', this.cart); }

  _recalc(){
    const qty = this.cart.items.reduce((a,i)=>a+i.qty,0);
    const sub = this.cart.items.reduce((a,i)=>a + i.price*i.qty,0);
    const tax = +(sub * this.taxRate).toFixed(2);
    const total = +(sub + tax).toFixed(2);
    this.cart.totals = { qty, sub:+sub.toFixed(2), tax, total };
  }

  async placeOrder(){
    const id = `O-${Date.now()}`;
    const order = { id, status:'pending', createdAt: Date.now(), updatedAt: Date.now(), totals: this.cart.totals, notes: this.cart.notes };
    const items = this.cart.items.map(i => ({ id: crypto.randomUUID(), orderId: id, ...i }));
    await this.ods.createOrder(order, items);
    this.clear();
    this.bus.emit('order:created', { order, items });
    return order;
  }

  async listOrdersByStatus(status){
    const list = await this.ods.query('orders', { index:'by_status', range: IDBKeyRange.only(status) });
    return list.sort((a,b)=> b.createdAt - a.createdAt);
  }

  async advanceOrder(orderId){
    const order = await this.ods.get('orders', orderId);
    const flow = ['pending','preparing','ready','completed'];
    const idx = flow.indexOf(order.status);
    if (idx < flow.length-1){
      order.status = flow[idx+1];
      await this.ods.put('orders', order);
      this.bus.emit('order:updated', order);
    }
  }
}
