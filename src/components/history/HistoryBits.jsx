// src/components/history/HistoryBits.jsx
// Piezas compartidas de las vistas del Historial.
import { useState } from "react";
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from "recharts";
import { Icon } from "../ui/lpIcons";
import { monthLabel, fmtNum, fmtMoney } from "../../utils/analysis";

export function Stat({ label, value, detail, tone = "", onClick, active }) {
  const Tag = onClick ? "button" : "div";
  return (
    <Tag {...(onClick ? { type: "button", onClick, "aria-pressed": !!active } : {})} className={`hst-stat ${tone}${onClick ? " is-click" : ""}`}>
      <span className="hst-stat-label">{label}</span>
      <strong className="hst-stat-value">{value}</strong>
      {detail ? <span className="hst-stat-detail">{detail}</span> : null}
    </Tag>
  );
}

export function Panel({ title, subtitle, children, action }) {
  return (
    <section className="an-panel">
      <header className="an-panel-head">
        <div>
          <h2>{title}</h2>
          {subtitle ? <p>{subtitle}</p> : null}
        </div>
        {action}
      </header>
      {children}
    </section>
  );
}

function Tip({ active, payload, label, fmt }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="an-tip">
      <div className="an-tip-title">{monthLabel(label)}</div>
      {payload.map((p) => (
        <div key={p.dataKey} className="an-tip-row">
          <span className="an-swatch" style={{ background: p.color }} />
          {p.name}: <strong>{fmt(p.value)}</strong>
        </div>
      ))}
    </div>
  );
}

/** Gráfica mensual. series: [{ key, name, color }] (se apilan si son varias). */
export function MonthChart({ title, months, series, unit = "", money = false, empty = "Sin registros en el periodo.", height = 170 }) {
  const fmt = (v) => (money ? fmtMoney(v) : `${fmtNum(v, 2)}${unit ? ` ${unit}` : ""}`);
  const has = months.some((m) => series.some((s) => m[s.key] > 0));
  return (
    <div className="an-subchart">
      <div className="an-subchart-title">{title}</div>
      {series.length > 1 && has ? (
        <div className="an-legend">
          {series.map((s) => (
            <span key={s.key}>
              <i style={{ background: s.color }} /> {s.name}
            </span>
          ))}
        </div>
      ) : null}
      {has ? (
        <ResponsiveContainer width="100%" height={height}>
          <BarChart data={months} margin={{ top: 8, right: 8, bottom: 0, left: -14 }} barCategoryGap="30%">
            <CartesianGrid vertical={false} stroke="var(--tch-border)" />
            <XAxis dataKey="month" tickFormatter={monthLabel} tick={{ fontSize: 10, fill: "var(--tch-muted)" }} axisLine={false} tickLine={false} interval="preserveStartEnd" />
            <YAxis allowDecimals={Boolean(unit)} tick={{ fontSize: 10, fill: "var(--tch-muted)" }} axisLine={false} tickLine={false} />
            <Tooltip content={<Tip fmt={fmt} />} cursor={{ fill: "var(--tch-surface-2)" }} />
            {series.map((s, i) => (
              <Bar key={s.key} isAnimationActive={false} dataKey={s.key} name={s.name} fill={s.color} stackId="a" maxBarSize={44} {...(series.length > 1 ? { stroke: "var(--tch-surface)", strokeWidth: 2 } : {})} radius={i === series.length - 1 ? [4, 4, 0, 0] : 0} />
            ))}
          </BarChart>
        </ResponsiveContainer>
      ) : (
        <p className="an-empty">{empty}</p>
      )}
    </div>
  );
}

/** Tabla de consumo por lubricante. */
export function LubricantTable({ rows, costs }) {
  const [all, setAll] = useState(false);
  if (!rows.length) return <p className="an-empty">Sin salidas de lubricante en el periodo.</p>;
  const shown = all ? rows : rows.slice(0, 8);
  return (
    <>
      <div className="an-table-wrap">
        <table className="an-table">
          <thead>
            <tr>
              <th>Lubricante</th>
              <th>Cantidad</th>
              {costs ? <th>Costo</th> : null}
              <th>Salidas</th>
              <th>Última</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((l) => (
              <tr key={l.lubricantId}>
                <td>
                  {l.name}
                  {l.code ? <span className="an-muted"> · {l.code}</span> : null}
                </td>
                <td>{fmtNum(l.qty, 2)} {l.unit}</td>
                {costs ? <td>{l.cost == null ? <span className="an-muted">Sin costo</span> : fmtMoney(l.cost)}</td> : null}
                <td>{l.moves}</td>
                <td>{l.lastAt ? new Date(l.lastAt).toLocaleDateString("es-MX", { day: "2-digit", month: "short", year: "2-digit" }) : "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {rows.length > 8 ? (
        <button type="button" className="an-link" onClick={() => setAll((v) => !v)}>
          {all ? "Ver menos" : `Ver los ${rows.length}`}
        </button>
      ) : null}
    </>
  );
}

export function MissingCost({ names }) {
  if (!names?.length) return null;
  return (
    <p className="hst-hint">
      <Icon name="info" size="sm" /> El costo no incluye {names.length === 1 ? "un lubricante sin costo unitario" : `${names.length} lubricantes sin costo unitario`}: {names.slice(0, 4).join(", ")}
      {names.length > 4 ? "…" : ""}. Captúralo en Inventario.
    </p>
  );
}

export function ViewState({ loading, error, empty, onRetry, children }) {
  if (loading) {
    return (
      <div className="hst-list" aria-busy="true">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="hst-row hst-skeleton" />
        ))}
      </div>
    );
  }
  if (error) {
    return (
      <div className="tch-empty" role="alert">
        <div className="tch-empty-icon"><Icon name="alert" /></div>
        <h3>No se pudo cargar el historial</h3>
        <p>{error}</p>
        <button type="button" className="tch-btn tch-btn-ghost" onClick={onRetry}>
          <Icon name="refresh" size="sm" /> Reintentar
        </button>
      </div>
    );
  }
  if (empty) {
    return (
      <div className="tch-empty">
        <div className="tch-empty-icon"><Icon name="history" /></div>
        <h3>Sin registros</h3>
        <p>{empty}</p>
      </div>
    );
  }
  return children;
}
