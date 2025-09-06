function uuid(){ return 'prnxxxxxxxxxxxx4xxx'.replace(/[xy]/g, c => {
  const r = Math.random()*16|0, v = c === 'x' ? r : (r&0x3|0x8); return v.toString(16);
});}

function renderTemplate(tpl, data){ return tpl.replace(/{{\s*([\w\.]+)\s*}}/g, (_, path) => path.split('.').reduce((o,k)=>o?.[k], data) ?? ''); }

function escpos(commands){
  const bytes = []; const push = (...arr) => arr.forEach(b => bytes.push(b));
  push(0x1B,0x40);
  for (const cmd of commands){
    if (cmd.type === 'text'){ const enc = new TextEncoder(); const b = enc.encode(cmd.value + '\n'); b.forEach(x=>push(x)); }
    else if (cmd.type === 'feed'){ push(0x1B,0x64, cmd.lines || 3); }
    else if (cmd.type === 'cut'){ push(0x1D,0x56,0x41,0x10); }
  }
  return new Uint8Array(bytes);
}

export class PrintJobManager {
  constructor(ods, bus){
    this.ods = ods; this.bus = bus;
    this.destinations = ['receipt','kitchen','bar'];
    this.templates = {
      receipt: '*** RECEIPT ***\nOrder {{order.id}}\nTotal: {{order.totals.total}}\nThank you!\n',
      kitchen: 'KITCHEN TICKET\nOrder {{order.id}}\nItems: {{itemsCount}}\n',
      bar: 'BAR TICKET\nOrder {{order.id}}\nItems: {{itemsCount}}\n'
    };
    this.processing = false;
    this.processLoop();
  }

  async enqueue({ order, items, destination='receipt', priority=5 }){
    const id = uuid();
    const job = { id, orderId: order.id, destination, priority, status:'queued', createdAt: Date.now(), attempts:0 };
    await this.ods.put('print_jobs', job, { queueWrite:false });
    this.bus.emit('print:queued', job);
    this.processLoop();
    return id;
  }

  async processLoop(){
    if (this.processing) return;
    this.processing = true;
    try{
      while(true){
        const jobs = await this.ods.query('print_jobs', { index:'by_status', range: IDBKeyRange.only('queued') });
        if (!jobs.length) break;
        jobs.sort((a,b)=> (a.priority - b.priority) || (a.createdAt - b.createdAt));
        const job = jobs[0];
        await this._processJob(job);
      }
    } finally { this.processing = false; }
  }

  async _processJob(job){
    try{
      const order = await this.ods.get('orders', job.orderId);
      const items = await this.ods.query('order_items', { index:'by_orderId', range: IDBKeyRange.only(job.orderId) });
      const tpl = this.templates[job.destination] || this.templates.receipt;
      const payload = renderTemplate(tpl, { order, itemsCount: items.length });
      const data = escpos([{type:'text', value: payload},{type:'feed', lines:3},{type:'cut'}]);
      const blob = new Blob([data], { type: 'application/octet-stream' });
      const url = URL.createObjectURL(blob);
      this.bus.emit('print:ready', { job, url });
      job.status = 'completed'; job.completedAt = Date.now(); job.escposUrl = url;
      await this.ods.put('print_jobs', job, { queueWrite:false });
    } catch (err){
      job.attempts += 1;
      job.status = 'queued';
      await this.ods.put('print_jobs', job, { queueWrite:false });
      const delay = Math.min(30000, 500 * Math.pow(2, job.attempts));
      this.bus.emit('toast', { kind:'err', text: `Print failed, retrying in ${Math.round(delay/1000)}s` });
      await new Promise(r => setTimeout(r, delay));
    }
  }
}
