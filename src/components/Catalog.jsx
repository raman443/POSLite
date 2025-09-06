import React, {
  useEffect,
  useRef,
  useState,
  useCallback,
  memo,
} from 'react';
import { fmtCurrency } from '../utils/appUtils';

const ProductCard = memo(function ProductCard({ product, onAdd }) {
  return (
    <div className="product">
      <h4>{product.name}</h4>
      <div className="price">{fmtCurrency(product.price)}</div>
      <div>Options: {product.options?.sizes?.map(s => s.code).join('/')}</div>
      <button onClick={() => onAdd(product)}>Add</button>
    </div>
  );
});

function CatalogImpl({ order, query, setQuery, bus }) {
  const [products, setProducts] = useState([]);

  const containerRef = useRef(null);
  const sentinelRef = useRef(null);

  const loadingRef = useRef(false);
  const offsetRef  = useRef(0);

  const loadMore = useCallback(
    async (reset = false) => {
      if (!order || loadingRef.current) return;
      loadingRef.current = true;

      const startAfter = reset ? 0 : offsetRef.current;
      const res = await order.searchProducts({
        q: query.q,
        category: query.category,
        limit: 60,
        startAfter,
      });

      if (reset) {
        setProducts(res);
        offsetRef.current = res.length;
      } else {
        setProducts(prev => {
          const next = prev.length ? [...prev, ...res] : res;
          return next;
        });
        offsetRef.current += res.length;
      }

      loadingRef.current = false;
    },
    [order, query.q, query.category]
  );

  useEffect(() => {
    offsetRef.current = 0;
    loadMore(true);
  }, [query.q, query.category, loadMore]);

  useEffect(() => {
    if (!containerRef.current || !sentinelRef.current) return;
    const io = new IntersectionObserver(
      entries => {
        if (entries.some(e => e.isIntersecting)) loadMore(false);
      },
      { root: containerRef.current, rootMargin: '100px' }
    );
    io.observe(sentinelRef.current);
    return () => io.disconnect();
  }, [loadMore]);

  const add = useCallback(
    (p) => {
      order.addToCart(p, { size: 'M', addons: [] });
      bus.emit('toast', { kind: 'ok', text: `Added ${p.name}` });
    },
    [order, bus]
  );

  return (
    <div className="catalog" ref={containerRef}>
      {products.map(p => (
        <ProductCard key={p.id} product={p} onAdd={add} />
      ))}
      <div ref={sentinelRef} style={{ height: 1 }} />
    </div>
  );
}

// Only re-render Catalog when its inputs actually change
export default memo(CatalogImpl, (prev, next) =>
  prev.order === next.order &&
  prev.query.q === next.query.q &&
  prev.query.category === next.query.category
);
