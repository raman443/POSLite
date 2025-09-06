import { useEffect} from 'react';
export const fmtCurrency = (n) => new Intl.NumberFormat(undefined, { style:'currency', currency:'INR' }).format(n);
export function useEvent(bus, type, handler){
    useEffect(()=> bus.on(type, (e)=> handler(e.detail)), [bus, type, handler]);
}