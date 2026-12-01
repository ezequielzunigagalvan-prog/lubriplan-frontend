// src/components/history/EquipmentExpediente.jsx
// Expediente del equipo: indicadores, gráficas y línea de tiempo con todo lo que le ha pasado.
import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Icon } from "../ui/lpIcons";
import useHistoryData, { usePageFor } from "../../hooks/useHistoryData";
import { getEquipmentHistory, getEquipmentTimeline } from "../../services/historyService";
import { fmtNum, fmtMoney, fmtPct, critText, CATEGORY_LABEL } from "../../utils/analysis";
import { conditionInfo, fmtDateTime, fmtQty, oilStatusInfo } from "../../utils/history";
import { CATEGORY as ACTION_CATEGORY } from "../actionPlan/actionPlanUi";
import { Stat, Panel, MonthChart, LubricantTable, MissingCost, ViewState } from "./HistoryBits";
import { FailureRow } from "./FailuresView";
import ActivityRow from "./ActivityRow";
import Pager from "./Pager";

const TYPES = [
  ["all", "Todo"],
  ["activity", "Actividades"],
  ["consumption", "Consumos"],
  ["failure", "Fallas"],
  ["oil", "Análisis de aceite"],
  ["olp", "Órdenes preventivas"],
  ["action", "Plan de acción"],
  ["change", "Cambios"],
];

const CHANGE_ICON = { CREATED: "plus", ROUTE: "route", DOCUMENT: "doc", DIAGRAM: "grid", MOVED: "building", SPECS: "settings" };

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

const OIL_VALUES = [
  ["viscosity40", "Visc. 40 °C", "cSt"],
  ["viscosity100", "Visc. 100 °C", "cSt"],
  ["tan", "TAN", ""],
  ["waterPct", "Agua", "%"],
  ["particleIso", "ISO 4406", ""],
  ["ironPpm", "Fe", "ppm"],
  ["copperPpm", "Cu", "ppm"],
  ["siliconPpm", "Si", "ppm"],
];

function Line({ icon, tone = "", folio, at, withTime = true, title, text, meta, badges, onClick, href }) {
  const Tag = onClick ? "button" : href ? "a" : "div";
  const props = onClick ? { type: "button", onClick } : href ? { href, target: "_blank", rel: "noreferrer" } : {};
  return (
    <Tag {...props} className={`hst-row hst-act hst-line ${tone}`}>
      <div className="hst-when">
        <span className="hst-folio">{folio}</span>
        <span className="hst-date">{fmtDateTime(at, withTime)}</span>
      </div>
      <div className="hst-main">
        <div className="hst-title"><Icon name={icon} size="sm" /> {title}</div>
        {text ? <div className="hst-desc">{text}</div> : null}
        {meta?.some(Boolean) ? <div className="hst-meta">{meta.filter(Boolean).map((m, i) => <span key={i}>{m}</span>)}</div> : null}
      </div>
      <div className="hst-badges">{badges}</div>
    </Tag>
  );
}

function EventRow({ e, onOpenActivity, onOpenActivityId, onOpenFailure, navigate, isTech }) {
  switch (e.type) {
    case "activity":
      return <ActivityRow ex={e.execution} onOpen={() => onOpenActivity(e.execution)} />;
    case "failure":
      return <FailureRow f={e} showEquipment={false} onOpen={() => onOpenFailure(e)} />;
    case "consumption":
      return (
        <Line
          icon="drop"
          tone="t-cons"
          folio={`Salida #${e.id}`}
          at={e.at}
          title={e.lubricant.name}
          meta={[e.title, e.by, e.sharedBy > 1 ? `Su parte de una ruta con ${e.sharedBy} equipos` : null]}
          badges={
            <>
              <span className="hst-qty k-out">{fmtQty(e.qty)} {e.unit}</span>
              {e.cost != null ? <span className="hst-kind">{fmtMoney(e.cost)}</span> : null}
            </>
          }
          onClick={e.executionId ? () => onOpenActivityId(e.executionId) : undefined}
        />
      );
    case "oil": {
      const st = oilStatusInfo(e.status);
      const vals = OIL_VALUES.filter(([k]) => e.values?.[k] != null && e.values[k] !== "").map(([k, l, u]) => `${l} ${e.values[k]}${u ? ` ${u}` : ""}`);
      return (
        <Line
          icon="spark"
          tone={st.row}
          folio={`Muestra #${e.id}`}
          at={e.at}
          withTime={false}
          title={`Análisis de aceite${e.lubricant?.name ? ` · ${e.lubricant.name}` : ""}`}
          text={e.text}
          meta={[...vals, e.labReference ? `Lab. ${e.labReference}` : null]}
          badges={<span className={`eq-crit ${st.row}`}>{st.label}</span>}
          href={e.labReportUrl || undefined}
        />
      );
    }
    case "olp":
      return (
        <Line
          icon="doc"
          tone="t-olp"
          folio={`OLP #${e.id}`}
          at={e.at}
          title={e.title || "Orden preventiva"}
          meta={[e.by, e.items != null ? `${e.items} punto${e.items === 1 ? "" : "s"}` : null]}
          badges={<span className="eq-crit c-baja">Completada</span>}
          onClick={() => navigate(`/preventive-orders/${e.id}`)}
        />
      );
    case "action":
      return (
        <Line
          icon="list"
          tone="t-action"
          folio={`Pendiente #${e.id}`}
          at={e.at}
          title={e.title}
          meta={[ACTION_CATEGORY[e.category]?.label, e.by, e.phase === "CREATED" && e.status !== "DONE" ? `Avance ${e.progress}%` : null]}
          badges={<span className={`hst-delay ${e.phase === "CLOSED" ? "is-ok" : "is-info"}`}>{e.phase === "CLOSED" ? "Cerrado" : "Creado"}</span>}
          onClick={isTech ? undefined : () => navigate(`/action-plan?item=${e.id}`)}
        />
      );
    default:
      return (
        <Line icon={CHANGE_ICON[e.kind] || "info"} tone="t-change" folio="Cambio" at={e.at} title={e.title} meta={[e.by]} href={e.kind === "DOCUMENT" ? e.url : undefined} onClick={e.kind === "ROUTE" ? () => navigate(`/routes/${e.id}`) : undefined} />
      );
  }
}

export default function EquipmentExpediente({ equipmentId, filters, refreshKey, costs, isTech, onBack, onOpenActivity, onOpenActivityId, onOpenFailure, onType, rangeText, onAllTime }) {
  const navigate = useNavigate();
  const [type, setType] = useState("all");
  const [pageSize, setPageSize] = useState(25);
  const [page, setPage] = usePageFor(JSON.stringify([type, filters, pageSize]));

  useEffect(() => onType?.(type), [type, onType]);

  const fetchInfo = useCallback(() => getEquipmentHistory(equipmentId, filters), [equipmentId, filters, refreshKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const fetchLine = useCallback(() => getEquipmentTimeline(equipmentId, { ...filters, type, page, pageSize }), [equipmentId, filters, type, page, pageSize, refreshKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const info = useHistoryData(fetchInfo);
  const line = useHistoryData(fetchLine);

  const d = info.data;
  const eq = d?.equipment;
  const a = d?.activities;
  const c = d?.consumption;
  const f = d?.failures;
  const oil = d?.oil?.last ? oilStatusInfo(d.oil.last.status) : null;
  const items = line.data?.items || [];
  const types = isTech ? TYPES.filter(([k]) => k !== "action") : TYPES;

  return (
    <div className="hst-view hst-exp-print">
      <button type="button" className="hst-back" onClick={onBack}>
        <Icon name="arrowLeft" size="sm" /> Todos los equipos
      </button>
      <ViewState loading={info.loading && !d} error={info.error} onRetry={info.reload}>
        {d ? (
          <div className={`hst-view${info.loading ? " is-refreshing" : ""}`}>
            <header className="hst-exp-head">
              <div style={{ minWidth: 0 }}>
                <div className="tch-kicker">Expediente del equipo</div>
                <h2>{eq.name}</h2>
                <div className="eq-chips">
                  {eq.code ? <span className="tch-chip is-code">{eq.code}</span> : null}
                  {eq.area?.name ? <span className="tch-chip"><Icon name="pin" size="sm" /> {eq.area.name}</span> : null}
                  {eq.criticality ? <span className="tch-chip">Criticidad {critText(eq.criticality).toLowerCase()}</span> : null}
                  {[eq.brand, eq.model].filter(Boolean).length ? <span className="tch-chip">{[eq.brand, eq.model].filter(Boolean).join(" ")}</span> : null}
                </div>
              </div>
              <div className="hst-exp-actions">
                <button type="button" className="tch-btn tch-btn-ghost" onClick={() => navigate(`/equipments/${eq.id}`)}>
                  <Icon name="equipment" size="sm" /> Ver equipo
                </button>
                <button type="button" className="tch-btn tch-btn-ghost" onClick={() => window.print()}>
                  <Icon name="doc" size="sm" /> Imprimir
                </button>
              </div>
            </header>
            <div className="hst-print-only">Periodo: {rangeText}</div>

            <section className="hst-stats is-six" aria-label="Indicadores del equipo">
              <Stat label="Actividades" value={a.total} detail={a.onTimeRate != null ? `${fmtPct(a.onTimeRate)} a tiempo` : null} onClick={() => setType("activity")} active={type === "activity"} />
              <Stat
                label="Consumo"
                value={[c.totals.oilL ? `${fmtNum(c.totals.oilL, 2)} L` : null, c.totals.greaseKg ? `${fmtNum(c.totals.greaseKg, 2)} kg` : null].filter(Boolean).join(" · ") || "—"}
                detail={costs && c.totals.cost ? fmtMoney(c.totals.cost) : `${c.totals.moves} salidas`}
                onClick={() => setType("consumption")}
                active={type === "consumption"}
              />
              <Stat label="Fallas" value={f.total} tone={f.total ? "is-red" : "is-green"} detail={f.avgDaysBetween != null ? `una cada ${fmtNum(f.avgDaysBetween)} días` : f.critical ? `${f.critical} críticas` : null} onClick={() => setType("failure")} active={type === "failure"} />
              <Stat label="Reportes sin resolver" value={f.openNow} tone={f.openNow ? "is-orange" : ""} detail={f.avgResolutionDays != null ? `se resuelven en ${fmtNum(f.avgResolutionDays)} días` : "a hoy"} />
              <Stat label="Pendientes hoy" value={d.pending.total} tone={d.pending.overdue ? "is-red" : ""} detail={d.pending.overdue ? `${d.pending.overdue} vencida${d.pending.overdue === 1 ? "" : "s"}` : d.pending.nextAt ? `próxima ${fmtDateTime(d.pending.nextAt, false)}` : null} />
              <Stat label="Último análisis" value={oil ? oil.label : "—"} tone={oil ? oil.tone : ""} detail={d.oil.last ? fmtDateTime(d.oil.last.sampledAt, false) : "Sin muestras"} onClick={() => setType("oil")} active={type === "oil"} />
            </section>

            <div className="hst-two">
              {d.months.length > 1 ? (
              <Panel title="Actividades y fallas por mes">
                <div className="hst-charts">
                  <MonthChart title="Actividades" months={d.months} series={[{ key: "activities", name: "Actividades", color: "#2a78d6" }]} empty="Sin actividades." height={150} />
                  <MonthChart title="Fallas" months={d.months} series={[{ key: "failures", name: "Fallas", color: "#d03b3b" }]} empty="Sin fallas." height={150} />
                </div>
              </Panel>
              ) : null}
              <Panel title="Condición encontrada" subtitle={a.lastAt ? `Última actividad: ${fmtDateTime(a.lastAt, false)}` : null}>
                <div className="hst-conds">
                  {["BUENO", "REGULAR", "MALO", "CRITICO"].map((k) => (
                    <div key={k}>
                      <span className={`eq-crit ${conditionInfo(k).cls}`}>{conditionInfo(k).label}</span>
                      <span className="hst-rank-bar"><i className={conditionInfo(k).cls} style={{ width: a.total ? `${(a[k] / a.total) * 100}%` : 0 }} /></span>
                      <strong>{a[k]}</strong>
                    </div>
                  ))}
                </div>
                {f.byCategory.length ? (
                  <div className="hst-chips">
                    {f.byCategory.map((x) => (
                      <span key={x.category} className="tch-chip">{CATEGORY_LABEL[x.category] || x.category} · {x.count}</span>
                    ))}
                  </div>
                ) : null}
                <div className="hst-meta">
                  <span>{plural(d.olp.completed, "orden preventiva", "órdenes preventivas")}</span>
                  <span>{d.oil.count} análisis de aceite</span>
                  {!isTech ? <span>{plural(d.actions.open, "pendiente abierto", "pendientes abiertos")} · {plural(d.actions.closed, "cerrado", "cerrados")}</span> : null}
                </div>
              </Panel>
            </div>

            {c.totals.moves ? (
              <Panel title="Consumo de lubricante">
                {d.months.length > 1 ? (
                <div className="hst-charts">
                  {c.totals.oilL ? <MonthChart title="Aceite (L)" months={d.months} series={[{ key: "oilL", name: "Aceite", color: "#2a78d6" }]} unit="L" height={150} /> : null}
                  {c.totals.greaseKg ? <MonthChart title="Grasa (kg)" months={d.months} series={[{ key: "greaseKg", name: "Grasa", color: "#eb6834" }]} unit="kg" height={150} /> : null}
                </div>
                ) : null}
                <LubricantTable rows={c.byLubricant} costs={costs} />
                <MissingCost names={c.missingCost} />
              </Panel>
            ) : null}
          </div>
        ) : null}
      </ViewState>

      {d || line.data ? (
        <section className="hst-timeline" aria-label="Línea de tiempo">
          <div className="hst-timeline-head">
            <h2>Línea de tiempo</h2>
            <div className="hst-presets" role="group" aria-label="Tipo de evento">
              {types.map(([k, l]) => (
                <button key={k} type="button" className="hst-preset" aria-pressed={type === k} onClick={() => setType(k)}>
                  {l}
                </button>
              ))}
            </div>
          </div>
          <ViewState loading={line.loading && !line.data} error={line.error} onRetry={line.reload}>
            {items.length ? (
              <div className={`hst-list${line.loading ? " is-refreshing" : ""}`}>
                {items.map((e) => (
                  <EventRow key={e.key} e={e} navigate={navigate} isTech={isTech} onOpenActivity={onOpenActivity} onOpenActivityId={onOpenActivityId} onOpenFailure={onOpenFailure} />
                ))}
              </div>
            ) : (
              <div className="tch-empty">
                <div className="tch-empty-icon"><Icon name="history" /></div>
                <h3>Sin eventos</h3>
                <p>No hay registros de este tipo en el periodo.</p>
                {onAllTime ? (
                  <button type="button" className="tch-btn tch-btn-ghost" onClick={onAllTime}>Ver todo el historial</button>
                ) : null}
              </div>
            )}
          </ViewState>
          {line.data?.meta?.total ? <Pager meta={line.data.meta} page={page} pageSize={pageSize} loading={line.loading} onPage={setPage} onPageSize={setPageSize} /> : null}
        </section>
      ) : null}
    </div>
  );
}
