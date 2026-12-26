// Hilo aparte: recibe { id, obra, datos }, hace la cuenta y devuelve el resultado sin copiarlo
import { OBRAS } from './mallas.js';
const sueltos = (o, S = new Set()) => { if (ArrayBuffer.isView(o)) S.add(o.buffer); else if (o && typeof o === 'object') for (const k in o) sueltos(o[k], S); return S; };
onmessage = async ({ data: { id, obra, datos } }) => { try { const r = await OBRAS[obra](...datos); postMessage({ id, r }, [...sueltos(r)]); } catch (e) { postMessage({ id, mal: String(e?.message || e) }); } };
postMessage({ listo: true });
