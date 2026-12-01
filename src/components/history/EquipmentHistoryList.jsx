// src/components/history/EquipmentHistoryList.jsx
// Historial por equipo: actividades, consumo y fallas de cada equipo en el periodo.
import { useCallback, useEffect, useState } from "react";
import { Icon } from "../ui/lpIcons";
import useHistoryData, { usePageFor } from "../../hooks/useHistoryData";
import { getHistoryEquipment } from "../../services/historyService";
import { fmtNum, fmtMoney, critText } from "../../utils/analysis";
import { fmtDateTime } from "../../utils/history";
import { Stat, ViewState } from "./HistoryBits";
import Pager from "./Pager";

const SORTS = [
  ["failures", "Más fallas"],
  ["activities", "Más actividades"],
  ["cost", "Mayor consumo"],
  ["last", "Actividad más reciente"],
  ["name", "Nombre"],
];

export default function EquipmentHistoryList({ filters, q, refreshKey, costs, onOpen, onFilters }) {
  const [opts, setOpts] = useState({ sort: "failures", withRecords: false, withFailures: false });
  const [pageSize, setPageSize] = useState(25);
  const [page, setPage] = usePageFor(JSON.stringify([filters, q, opts, pageSize]));

  useEffect(() => onFilters?.(opts), [opts, onFilters]);

  const fetcher = useCallback(() => getHistoryEquipment({ ...filters, ...opts, q, page, pageSize }), [filters, opts, q, page, pageSize, refreshKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const { data, loading, error, reload } = useHistoryData(fetcher);
  const meta = data?.meta;
  const t = meta?.totals;

  return (
    <ViewState loading={loading && !data} error={error} onRetry={reload}>
      {meta ? (
        <div className={`hst-view${loading ? " is-refreshing" : ""}`}>
          <section className="hst-stats" aria-label="Resumen por equipo">
            <Stat label="Equipos con registros" value={t.withRecords} detail={`de ${t.equipment}`} active={opts.withRecords} onClick={() => setOpts((o) => ({ ...o, withRecords: !o.withRecords, withFailures: false }))} />
            <Stat label="Equipos con fallas" value={t.withFailures} tone={t.withFailures ? "is-red" : ""} active={opts.withFailures} onClick={() => setOpts((o) => ({ ...o, withFailures: !o.withFailures, withRecords: false }))} />
            <Stat label="Aceite · Grasa" value={`${fmtNum(t.oilL, 1)} L · ${fmtNum(t.greaseKg, 1)} kg`} detail="en equipos" />
            {costs ? <Stat label="Costo de lubricante" value={fmtMoney(t.cost)} detail="en equipos" /> : null}
          </section>

          <div className="eq-filters">
            <select className="eq-select" value={opts.sort} onChange={(e) => setOpts((o) => ({ ...o, sort: e.target.value }))} aria-label="Ordenar">
              {SORTS.map(([k, l]) => (
                <option key={k} value={k}>Ordenar: {l.toLowerCase()}</option>
              ))}
            </select>
            <label className="hst-check">
              <input type="checkbox" checked={opts.withRecords} onChange={(e) => setOpts((o) => ({ ...o, withRecords: e.target.checked }))} /> Solo con registros
            </label>
          </div>

          {data.items.length ? (
            <div className="hst-list">
              {data.items.map((e) => (
                <button key={e.id} type="button" className={`hst-row hst-act hst-eq ${e.critical ? "c-critica" : e.failures ? "c-alta" : e.activities ? "c-baja" : ""}`} onClick={() => onOpen(e.id)}>
                  <div className="hst-main">
                    <div className="hst-title">{e.name}</div>
                    <div className="hst-meta">
                      {e.code ? <span className="hst-folio">{e.code}</span> : null}
                      {e.area?.name ? <span><Icon name="pin" size="sm" /> {e.area.name}</span> : null}
                      {e.criticality ? <span>Criticidad {critText(e.criticality).toLowerCase()}</span> : null}
                    </div>
                  </div>
                  <div className="hst-cell">
                    <span className="hst-cell-label">Actividades</span>
                    <span className="hst-cell-value">
                      {e.activities}
                      {e.activities ? <small className="an-muted"> · {e.onTime} a tiempo</small> : null}
                    </span>
                  </div>
                  <div className="hst-cell">
                    <span className="hst-cell-label">Consumo</span>
                    <span className="hst-cell-value">
                      {[e.oilL ? `${fmtNum(e.oilL, 2)} L` : null, e.greaseKg ? `${fmtNum(e.greaseKg, 2)} kg` : null].filter(Boolean).join(" · ") || "—"}
                    </span>
                    {costs && e.cost ? <span className="an-muted" style={{ fontSize: 12 }}>{fmtMoney(e.cost)}</span> : null}
                  </div>
                  <div className="hst-cell">
                    <span className="hst-cell-label">Fallas</span>
                    <span className={`hst-cell-value${e.failures ? " is-bad" : ""}`}>
                      {e.failures || "—"}
                      {e.open ? <small> · {e.open} sin resolver</small> : null}
                    </span>
                  </div>
                  <div className="hst-cell">
                    <span className="hst-cell-label">Última actividad</span>
                    <span className="hst-cell-value">{e.lastAt ? fmtDateTime(e.lastAt, false) : "—"}</span>
                  </div>
                  <Icon name="chevronRight" size="sm" />
                </button>
              ))}
            </div>
          ) : (
            <div className="tch-empty">
              <div className="tch-empty-icon"><Icon name="equipment" /></div>
              <h3>Sin equipos</h3>
              <p>{q || opts.withRecords || opts.withFailures ? "Ningún equipo coincide con los filtros en este periodo." : "Esta planta no tiene equipos registrados."}</p>
            </div>
          )}
          {meta.total ? <Pager meta={meta} page={page} pageSize={pageSize} loading={loading} onPage={setPage} onPageSize={setPageSize} /> : null}
        </div>
      ) : null}
    </ViewState>
  );
}
