# POS Lite (React) — Offline-First POS Prototype

React (via Preact-compat for tiny bundle) implementation of the lightweight POS assignment.

## Highlights
- **Offline-first** with IndexedDB (read-through caching, queued writes) + Service Worker.
- **Order workflow**: catalog search/filter, cart with real-time totals, status board (pending→preparing→ready→completed).
- **Print queue**: destinations, priorities, retries, ESC/POS builder (downloadable `.escpos`).
- **Sync engine**: periodic push/pull skeleton with cursor & backoff.
- **Responsive** tablet/mobile layout, touch & keyboard shortcuts (`/`, `Ctrl+Enter`).

## Run locally
```bash
npm i
npm run dev
# open the printed local URL
```
Build & preview:
```bash
npm run build
npm run preview
```

> We alias `react` & `react-dom` to `@preact/compat` in `vite.config.js` to keep total bundle size well under **200KB** gzipped while keeping idiomatic React code.
