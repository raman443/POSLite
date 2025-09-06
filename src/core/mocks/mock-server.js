const serverDB = {
  products: new Map(),
  orders: new Map(),
  order_items: new Map(),
};

const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status,
  headers: { 'Content-Type': 'application/json' },
});

function pathOf(input) {
  try {
    const u = typeof input === 'string'
      ? new URL(input, window.location.origin)
      : new URL(input.url ?? String(input), window.location.origin);
    return u.pathname;
  } catch {
    return '';
  }
}

export function installMockServer(baseUrl = '/api') {
  if (window.__mockServerInstalled) return;
  window.__mockServerInstalled = true;

  const origFetch = window.fetch ? window.fetch.bind(window) : null;

  if (!origFetch) return;

  window.fetch = async (input, init = {}) => {
    const pathname = pathOf(input);
    const method = (init.method || 'GET').toUpperCase();

    const isApi = pathname.startsWith(baseUrl) || pathname.includes('/api/');

    if (!isApi) {
      return origFetch(input, init);
    }

    console.info('[MOCK] intercept', method, pathname);

    await sleep(150); 

    if (pathname.endsWith('/batch') && method === 'POST') {
      let bodyObj = {};
      try {
        let bodyText = '';
        if (typeof init.body === 'string') {
          bodyText = init.body;
        } else if (init.body?.text) {
          bodyText = await init.body.text();
        }
        bodyObj = JSON.parse(bodyText || '{}');
      } catch (e) {
        console.warn('[MOCK] bad JSON body', e);
        return json({ error: 'Bad JSON' }, 400);
      }

      const results = [];
      for (const op of bodyObj.ops || []) {
        const store = serverDB[op.store];
        if (!store) { results.push({ id: op.id, status: 400, error: 'Unknown store' }); continue; }
        if (op.op === 'put') {
          store.set(op.value.id, op.value);
          results.push({ id: op.id, status: 200, record: op.value });
        } else if (op.op === 'delete') {
          store.delete(op.key);
          results.push({ id: op.id, status: 200 });
        } else {
          results.push({ id: op.id, status: 400, error: 'Unknown op' });
        }
      }
      return json({ results });
    }

    if (pathname.endsWith('/changes')) {
      const changes = [];
      for (const [storeName, store] of Object.entries(serverDB)) {
        for (const value of store.values()) {
          changes.push({ store: storeName, value });
        }
      }
      return json({ changes, nextCursor: Date.now() });
    }

    return json({ error: 'Not Found (mock)' }, 404);
  };

  console.info('[MOCK] server installed for', baseUrl);
}
