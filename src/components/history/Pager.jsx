// src/components/history/Pager.jsx
// Paginación del Historial.
import { Icon } from "../ui/lpIcons";

export default function Pager({ meta, page, pageSize, loading, onPage, onPageSize }) {
  const pages = Math.max(1, meta.pages || 1);
  const start = (page - 1) * pageSize + 1;
  const end = Math.min(meta.total, page * pageSize);
  return (
    <div className="hst-pager">
      <span className="hst-pager-info">
        {start}–{end} de {meta.total}
      </span>
      <select className="eq-select" value={pageSize} onChange={(e) => onPageSize(Number(e.target.value))} aria-label="Registros por página">
        {[25, 50, 100].map((n) => (
          <option key={n} value={n}>{n} por página</option>
        ))}
      </select>
      <div className="hst-pager-nav">
        <button type="button" className="tch-icon-btn" disabled={loading || page <= 1} onClick={() => onPage(page - 1)} aria-label="Página anterior">
          <Icon name="chevronLeft" size="sm" />
        </button>
        <span>
          {page} / {pages}
        </span>
        <button type="button" className="tch-icon-btn" disabled={loading || page >= pages} onClick={() => onPage(page + 1)} aria-label="Página siguiente">
          <Icon name="chevronRight" size="sm" />
        </button>
      </div>
    </div>
  );
}
