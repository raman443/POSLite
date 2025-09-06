import React, {useState, useCallback, useEffect} from 'react';
import { useEvent} from '../utils/appUtils';

function StatusBoard({ order, bus }){
  const [cols, setCols] = useState({ pending: [], preparing: [], ready: [], completed: [] });
  const refresh = useCallback(async () => {
    if (!order) return;
    const [pending, preparing, ready, completed] = await Promise.all([
      order.listOrdersByStatus('pending'),
      order.listOrdersByStatus('preparing'),
      order.listOrdersByStatus('ready'),
      order.listOrdersByStatus('completed'),
    ]);
    setCols({ pending, preparing, ready, completed });
  }, [order]);

  useEffect(()=> { refresh(); }, [refresh]);
  useEvent(bus, 'order:created', refresh);
  useEvent(bus, 'order:updated', refresh);

  const Col = ({ title, list }) => (
    <div className="status-col">
      <h3>{title} <span className="badge">{list.length}</span></h3>
      <div>
        {list.map(o => (
          <div key={o.id} className="status-card">
            <div>
              <div>{o.id}</div>
              <div className="meta">{new Date(o.createdAt).toLocaleTimeString()}</div>
            </div>
            <div className="btns">
              {o.status!=='completed' && <button onClick={()=>order.advanceOrder(o.id)}>Advance</button>}
            </div>
          </div>
        ))}
      </div>
    </div>
  );

  return (
    <div className="status-board">
      <Col title="Pending" list={cols.pending} />
      <Col title="Preparing" list={cols.preparing} />
      <Col title="Ready" list={cols.ready} />
      <Col title="Completed" list={cols.completed} />
    </div>
  );
}

export default StatusBoard;
