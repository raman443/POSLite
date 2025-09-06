export class SyncEngine {
  /**
   * @param {OfflineDataStore} ods
   * @param {EventBus} bus
   * @param {{baseUrl:string, batchSize?:number}} options
   */
  constructor(ods, bus, options = {}) {
    this.ods = ods;
    this.bus = bus;
    this.baseUrl = options.baseUrl || '/api';
    this.batchSize = options.batchSize || 200;
    this._isRunning = false;
  }

  async sync() {
    if (this._isRunning) {
      this.bus?.emit('toast', { kind: 'warn', text: 'Sync already in progress' });
      return { push: 0, pull: 0, skipped: true };
    }

    this._isRunning = true;
    this.bus?.emit('sync:start');

    let pushCount = 0, pullCount = 0;
    try {
      pushCount = await this._pushPending();
      pullCount = await this._pullChanges();

      this.bus?.emit('sync:done', { pushCount, pullCount });
      this.bus?.emit('toast', {
        kind: 'ok',
        text: pushCount === 0 && pullCount === 0
          ? 'Sync complete • nothing to update'
          : `Sync complete • pushed ${pushCount}, pulled ${pullCount}`
      });

      return { push: pushCount, pull: pullCount };
    } catch (err) {
      console.error('[Sync] failed', err);
      this.bus?.emit('sync:error', { error: err });
      this.bus?.emit('toast', { kind: 'err', text: `Sync failed: ${err?.message || err}` });
      throw err;
    } finally {
      this._isRunning = false;
    }
  }

  async _pushPending() {
    const now = Date.now();
    let total = 0;

    // Fetch the oldest batch of ops whose nextRetryAt <= now (or missing)
    const ops = await this.ods.getPendingOps({
      limit: this.batchSize,
      dueBefore: now
    });

    if (!ops?.length) return 0;

    this.bus?.emit('sync:push', { count: ops.length });

    // You can optimize: group by store/endpoint. Keeping it simple/batch POST here.
    const res = await this._fetchJson(`${this.baseUrl}/batch`, {
      method: 'POST',
      body: JSON.stringify({ ops }),
    });

    // Expected server response: [{id, status, record?, error?}, ...]
    for (const r of res?.results || []) {
      const op = ops.find(o => o.id === r.id);
      if (!op) continue;

      if (r.status === 200 || r.status === 201) {
        await this.ods.removePendingOp(op.id);
        total += 1;

        // If server returns canonical record, write it locally (aligns version/updatedAt)
        if (r.record) {
          await this.ods.put(op.store, r.record, { queueWrite: false });
        }
      } else if (r.status === 409 || r.status === 412) {
        // Conflict: fetch server copy and resolve by LWW (updatedAt)
        const server = r.record || await this._fetchJson(`${this.baseUrl}/${op.store}/${op.key}`);
        const local = await this.ods.get(op.store, op.key);

        const serverWins = (server?.updatedAt || 0) >= (local?.updatedAt || 0);
        if (serverWins) {
          // Overwrite local, drop op
          await this.ods.put(op.store, server, { queueWrite: false });
          await this.ods.removePendingOp(op.id);
        } else {
          // Local wins — retry later (leave op; bump backoff)
          await this.ods.bumpPendingOpBackoff(op.id);
        }
      } else {
        // Transient error — apply backoff
        await this.ods.bumpPendingOpBackoff(op.id);
      }
    }

    return total;
  }

  async _pullChanges() {
    const cursor = (await this.ods.metaGet('lastServerCursor')) || null;
    let pulled = 0;

    this.bus?.emit('sync:pull', { cursor });

    // Pull one page; you can loop if you want continuous paging
    const url = new URL(`${this.baseUrl}/changes`, location.origin);
    if (cursor) url.searchParams.set('cursor', cursor);
    url.searchParams.set('limit', String(this.batchSize));

    const payload = await this._fetchJson(url.toString());
    const changes = payload?.changes || [];

    if (changes.length) {
      await this.ods.runTxn(async (tx) => {
        // Apply parents → children to preserve referential integrity
        // (products before orders, orders before order_items)
        for (const ch of changes) {
          await this.ods.put(ch.store, ch.value, { queueWrite: false, tx });
          pulled += 1;
        }
      });
    }

    if (payload?.nextCursor) {
      await this.ods.metaSet('lastServerCursor', payload.nextCursor);
    }

    return pulled;
  }

  async _fetchJson(url, init = {}) {
    const headers = { 'Content-Type': 'application/json', ...(init.headers || {}) };
    const res = await fetch(url, { ...init, headers });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new Error(`${res.status} ${res.statusText} ${text}`.trim());
    }
    return res.json();
  }
}
