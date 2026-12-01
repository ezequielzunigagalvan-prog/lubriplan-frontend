// src/components/history/FailuresView.jsx
// Historial de fallas: reportes de condición y actividades con condición mala o crítica.
import { useCallback, useEffect, useState } from "react";
import { Icon } from "../ui/lpIcons";
import useHistoryData, { usePageFor } from "../../hooks/useHistoryData";
import { getHistoryFailures } from "../../services/historyService";
import { CATEGORY_LABEL, fmtNum } from "../../utils/analysis";
import { conditionInfo, fmtDateTime, reportStatusInfo } from "../../utils/history";
import { Stat, Panel, MonthChart, ViewState } from "./HistoryBits";
import Pager from "./Pager";

export function FailureRow({ f, onOpen, showEquipment = true }) {
  const c = conditionInfo(f.condition);
  const st = f.status ? reportStatusInfo(f.status) : null;
  const names = f.equipmentNames?.length ? f.equipmentNames : [f.equipment?.name].filter(Boolean);
  const report = f.source === "REPORT";
  const Tag = onOpen ? "button" : "div";
  return (
    <Tag {...(onOpen ? { type: "button", onClick: onOpen } : {})} className={`hst-row hst-act hst-fail ${f.dismissed ? "is-dismissed" : c.cls}`}>
      <div className="hst-when">
        <span className="hst-folio">{report ? `Reporte #${f.id}` : `Actividad #${f.id}`}</span>
        <span className="hst-date">{fmtDateTime(f.at, !f.dateOnly)}</span>
      </div>
      <div className="hst-main">
        <div className="hst-title">{report ? CATEGORY_LABEL[f.category] || "Falla reportada" : f.title}</div>
        {f.text ? <div className="hst-desc">{f.text}</div> : null}
        <div className="hst-meta">
          {showEquipment && names.length ? (
            <span>
              <Icon name="equipment" size="sm" /> {names[0]}
              {names.length > 1 ? ` +${names.length - 1} equipo${names.length > 2 ? "s" : ""}` : ""}
            </span>
          ) : null}
          {f.by ? <span><Icon name="user" size="sm" /> {f.by}</span> : null}
          {f.correctiveNotes ? <span className="hst-note">Corrección: “{f.correctiveNotes}”</span> : null}
        </div>
      </div>
      <div className="hst-badges">
        <span className={`eq-crit ${c.cls}`}>{c.label}</span>
        {st ? <span className={`hst-delay ${st.cls}`}>{st.label}</span> : null}
        {f.resolutionDays != null ? (
          <span className="hst-kind">{f.resolutionDays === 0 ? "Mismo día" : `${f.resolutionDays} día${f.resolutionDays === 1 ? "" : "s"}`}</span>
        ) : null}
        {f.evidenceImage ? <span className="hst-ev" title="Con evidencia fotográfica"><Icon name="camera" size="sm" /></span> : null}
      </div>
    </Tag>
  );
}

const EMPTY = { source: "", status: "", condition: "", category: "" };

export default function FailuresView({ filters, q, refreshKey, onOpenEquipment, onOpenActivity, onOpenFailure, onFilters }) {
  const [f, setF] = useState(EMPTY);
  const [pageSize, setPageSize] = useState(25);
  const [page, setPage] = usePageFor(JSON.stringify([filters, q, f, pageSize]));

  useEffect(() => onFilters?.(f), [f, onFilters]);

  const fetcher = useCallback(() => getHistoryFailures({ ...filters, ...f, q, page, pageSize }), [filters, f, q, page, pageSize, refreshKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const { data, loading, error, reload } = useHistoryData(fetcher);
  const meta = data?.meta;
  const t = meta?.totals;
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));
  const toggle = (patch) => setF((s) => (Object.entries(patch).every(([k, v]) => s[k] === v) ? EMPTY : { ...EMPTY, ...patch }));
  const active = Object.values(f).some(Boolean);

  return (
    <ViewState loading={loading && !data} error={error} onRetry={reload}>
      {meta ? (
        <div className={`hst-view${loading ? " is-refreshing" : ""}`}>
          <section className="hst-stats" aria-label="Resumen de fallas">
            <Stat label="Fallas" value={t.total} detail={`${t.reports} reportes · ${t.activities} en actividades`} active={!active} onClick={() => setF(EMPTY)} />
            <Stat label="Críticas" value={t.critical} tone={t.critical ? "is-red" : ""} active={f.condition === "CRITICO"} onClick={() => toggle({ condition: "CRITICO" })} />
            <Stat label="Reportes sin resolver" value={t.open} tone={t.open ? "is-orange" : ""} detail={t.avgOpenDays != null ? `${fmtNum(t.avgOpenDays)} días en promedio` : null} active={f.status === "PENDING"} onClick={() => toggle({ status: "PENDING" })} />
            <Stat label="Resueltos" value={t.resolved} tone={t.resolved ? "is-green" : ""} detail={t.avgResolutionDays != null ? `${fmtNum(t.avgResolutionDays)} días en promedio` : null} active={f.status === "RESOLVED"} onClick={() => toggle({ status: "RESOLVED" })} />
          </section>

          {t.total ? (
            <div className="hst-two">
              {meta.months.length > 1 ? (
              <Panel title="Fallas por mes">
                <MonthChart title="Registros" months={meta.months} series={[{ key: "reports", name: "Reportes de condición", color: "#d03b3b" }, { key: "activities", name: "Detectadas en actividad", color: "#fab219" }]} />
              </Panel>
              ) : null}
              <Panel title="Equipos con más fallas" subtitle="Toca un equipo para ver su expediente.">
                <ul className="hst-rank">
                  {meta.byEquipment.slice(0, 6).map((e) => (
                    <li key={e.equipmentId}>
                      <button type="button" onClick={() => onOpenEquipment(e.equipmentId)}>
                        <span className="hst-rank-name">{e.name}</span>
                        <span className="hst-rank-bar"><i style={{ width: `${Math.max(4, (e.total / meta.byEquipment[0].total) * 100)}%` }} /></span>
                        <strong>{e.total}</strong>
                      </button>
                    </li>
                  ))}
                </ul>
                {meta.byCategory.length ? (
                  <div className="hst-chips">
                    {meta.byCategory.map((c) => (
                      <button key={c.category} type="button" className="hst-preset" aria-pressed={f.category === c.category} onClick={() => toggle({ category: c.category })}>
                        {CATEGORY_LABEL[c.category] || c.category} · {c.count}
                      </button>
                    ))}
                  </div>
                ) : null}
              </Panel>
            </div>
          ) : null}

          <div className="eq-filters">
            <select className="eq-select" value={f.source} onChange={set("source")} aria-label="Origen">
              <option value="">Todos los orígenes</option>
              <option value="REPORT">Reportes de condición</option>
              <option value="ACTIVITY">Detectadas en actividad</option>
            </select>
            <select className="eq-select" value={f.condition} onChange={set("condition")} aria-label="Condición">
              <option value="">Todas las condiciones</option>
              <option value="REGULAR">Regular</option>
              <option value="MALO">Mala</option>
              <option value="CRITICO">Crítica</option>
            </select>
            <select className="eq-select" value={f.status} onChange={set("status")} aria-label="Estado">
              <option value="">Todos los estados</option>
              <option value="PENDING">Sin resolver</option>
              <option value="OPEN">Abierto</option>
              <option value="IN_PROGRESS">En proceso</option>
              <option value="RESOLVED">Resuelto</option>
              <option value="DISMISSED">Descartado</option>
            </select>
            <select className="eq-select" value={f.category} onChange={set("category")} aria-label="Categoría">
              <option value="">Todas las categorías</option>
              {Object.entries(CATEGORY_LABEL).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
            {active ? (
              <button type="button" className="tch-btn tch-btn-ghost" style={{ height: 36 }} onClick={() => setF(EMPTY)}>
                <Icon name="close" size="sm" /> Limpiar filtros
              </button>
            ) : null}
            {t.dismissed && !active ? <span className="hst-hint">{t.dismissed} descartado{t.dismissed === 1 ? "" : "s"} no cuenta{t.dismissed === 1 ? "" : "n"} como falla.</span> : null}
          </div>

          {data.items.length ? (
            <div className="hst-list">
              {data.items.map((x) => (
                <FailureRow key={x.key} f={x} onOpen={() => (x.source === "ACTIVITY" ? onOpenActivity(x.id) : onOpenFailure(x))} />
              ))}
            </div>
          ) : (
            <div className="tch-empty">
              <div className="tch-empty-icon"><Icon name="checkCircle" /></div>
              <h3>Sin fallas</h3>
              <p>{active || q ? "Ninguna falla coincide con los filtros." : "No hay fallas registradas en este periodo."}</p>
            </div>
          )}
          {meta.total ? <Pager meta={meta} page={page} pageSize={pageSize} loading={loading} onPage={setPage} onPageSize={setPageSize} /> : null}
        </div>
      ) : null}
    </ViewState>
  );
}
