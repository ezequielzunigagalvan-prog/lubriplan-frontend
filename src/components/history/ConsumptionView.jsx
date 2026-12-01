// src/components/history/ConsumptionView.jsx
// Historial de consumos: cuánto lubricante (y costo) se usó, por equipo y por lubricante.
import { useCallback, useState } from "react";
import useHistoryData from "../../hooks/useHistoryData";
import { getHistoryConsumption } from "../../services/historyService";
import { fmtNum, fmtMoney } from "../../utils/analysis";
import { Stat, Panel, MonthChart, LubricantTable, MissingCost, ViewState } from "./HistoryBits";

const OIL = "#2a78d6";
const GREASE = "#eb6834";

export default function ConsumptionView({ filters, q, refreshKey, costs, onOpenEquipment }) {
  const fetcher = useCallback(() => getHistoryConsumption(filters), [filters, refreshKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const { data, loading, error, reload } = useHistoryData(fetcher);
  const [all, setAll] = useState(false);

  const t = data?.totals;
  const needle = q.toLowerCase();
  const has = (...v) => !needle || v.filter(Boolean).some((s) => String(s).toLowerCase().includes(needle));
  const eqs = (data?.byEquipment || []).filter((e) => has(e.name, e.code, e.area));
  const lubs = (data?.byLubricant || []).filter((l) => has(l.name, l.code));
  const shown = all ? eqs : eqs.slice(0, 15);

  return (
    <ViewState loading={loading && !data} error={error} empty={data && !t.moves ? "No hay salidas de lubricante en este periodo." : ""} onRetry={reload}>
      {data ? (
        <div className={`hst-view${loading ? " is-refreshing" : ""}`}>
          <section className="hst-stats" aria-label="Resumen de consumo">
            <Stat label="Aceite" value={`${fmtNum(t.oilL, 2)} L`} />
            <Stat label="Grasa" value={`${fmtNum(t.greaseKg, 2)} kg`} />
            {costs ? <Stat label="Costo" value={fmtMoney(t.cost)} detail={data.missingCost.length ? "Parcial" : null} /> : null}
            <Stat label="Salidas" value={t.moves} detail={t.withoutActivity ? `${t.withoutActivity} sin actividad` : null} />
          </section>
          <MissingCost names={data.missingCost} />

          {data.months.length > 1 ? (
          <Panel title="Consumo por mes">
            <div className="hst-charts">
              <MonthChart title="Aceite (L)" months={data.months} series={[{ key: "oilL", name: "Aceite", color: OIL }]} unit="L" empty="Sin consumo de aceite." />
              <MonthChart title="Grasa (kg)" months={data.months} series={[{ key: "greaseKg", name: "Grasa", color: GREASE }]} unit="kg" empty="Sin consumo de grasa." />
            </div>
          </Panel>
          ) : null}

          <Panel title="Por equipo" subtitle="Toca un equipo para ver su expediente. En rutas con varios equipos el consumo se reparte en partes iguales entre los atendidos.">
            {eqs.length ? (
              <div className="an-table-wrap">
                <table className="an-table">
                  <thead>
                    <tr>
                      <th>Equipo</th>
                      <th>Aceite (L)</th>
                      <th>Grasa (kg)</th>
                      {costs ? <th>Costo</th> : null}
                      <th>Salidas</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shown.map((e) => (
                      <tr key={e.equipmentId ?? 0} className={e.equipmentId ? "is-link" : "is-muted"} onClick={e.equipmentId ? () => onOpenEquipment(e.equipmentId) : undefined}>
                        <td>
                          {e.equipmentId ? (
                            <button type="button" className="hst-namebtn">{e.name}</button>
                          ) : (
                            "Salidas sin actividad (manuales)"
                          )}
                          {e.code ? <span className="an-muted"> · {e.code}</span> : null}
                        </td>
                        <td>{e.oilL ? fmtNum(e.oilL, 2) : "—"}</td>
                        <td>{e.greaseKg ? fmtNum(e.greaseKg, 2) : "—"}</td>
                        {costs ? <td>{e.cost ? fmtMoney(e.cost) : "—"}</td> : null}
                        <td>{e.moves}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="an-empty">Ningún equipo coincide con la búsqueda.</p>
            )}
            {eqs.length > 15 ? (
              <button type="button" className="an-link" onClick={() => setAll((v) => !v)}>
                {all ? "Ver menos" : `Ver los ${eqs.length}`}
              </button>
            ) : null}
          </Panel>

          <Panel title="Por lubricante">
            <LubricantTable rows={lubs} costs={costs} />
          </Panel>
        </div>
      ) : null}
    </ViewState>
  );
}
