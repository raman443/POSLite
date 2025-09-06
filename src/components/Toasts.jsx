import React, { useState } from 'react';
import { useEvent} from '../utils/appUtils';

function Toasts({ bus }){
    const [toasts, setToasts] = useState([]);
    useEvent(bus, 'toast', (t)=> {
      const id = Math.random().toString(36).slice(2);
      setToasts(prev=> [...prev, {id, ...t}]);
      setTimeout(()=> setToasts(prev=> prev.filter(x=>x.id!==id)), 3500);
    });
    useEvent(bus, 'print:ready', ({ url })=> {
      const id = Math.random().toString(36).slice(2);
      setToasts(prev=> [...prev, { id, kind:'ok', text:'Print job ready (download in new tab).' }]);
      setTimeout(()=> setToasts(prev=> prev.filter(x=>x.id!==id)), 3500);
      window.open(url, '_blank');
    });
    return <div id="toast-root">{toasts.map(t => <div key={t.id} className={`toast ${t.kind||'ok'}`}>{t.text}</div>)}</div>;
}

export default Toasts;