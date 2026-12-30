// Sağ panelde fare basılıyken ya da odak yer değiştirirken panel yeniden çizilirse tıklama ve odak kaybolur: çizimi sonraya bırakır
let basili = false; const bekleyen = new Set();
export const beklet = (f) => { if (basili) bekleyen.add(f); return basili; };
export function dinle(kok) {
  kok.addEventListener('pointerdown', () => { basili = true; }, true);
  const birak = () => setTimeout(() => { basili = false; const l = [...bekleyen]; bekleyen.clear(); l.forEach((f) => f()); });
  addEventListener('pointerup', birak, true); addEventListener('pointercancel', birak, true); addEventListener('blur', birak);
}
