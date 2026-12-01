// src/hooks/useHistoryData.js
// Carga de una vista del Historial: descarta respuestas atrasadas y conserva lo mostrado al refrescar.
import { useCallback, useEffect, useState } from "react";

/** `fetcher` debe ser estable (useCallback). */
export default function useHistoryData(fetcher) {
  const [nonce, setNonce] = useState(0);
  const [state, setState] = useState({ fetcher: null, nonce: -1, data: null, error: "" });

  useEffect(() => {
    let live = true;
    fetcher()
      .then((data) => live && setState({ fetcher, nonce, data, error: "" }))
      .catch((e) => live && setState({ fetcher, nonce, data: null, error: e?.message || "No se pudo cargar el historial" }));
    return () => {
      live = false;
    };
  }, [fetcher, nonce]);

  const loading = state.fetcher !== fetcher || state.nonce !== nonce;
  const reload = useCallback(() => setNonce((n) => n + 1), []);
  return { data: state.data, error: loading ? "" : state.error, loading, reload };
}

/** Página actual que vuelve a 1 al cambiar `key` (los filtros). */
export function usePageFor(key) {
  const [state, setState] = useState({ key, page: 1 });
  const page = state.key === key ? state.page : 1;
  const setPage = useCallback((p) => setState({ key, page: p }), [key]);
  return [page, setPage];
}
