// src/pages/HistoryPage.jsx
// Historial auditable: expediente por equipo, actividades, consumos, fallas, movimientos de
// inventario y órdenes preventivas.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import MainLayout from "../layouts/MainLayout";
import {
  getHistoryExecutions,
  getHistoryLubricantMovements,
  exportHistoryExecutions,
  exportHistoryMovements,
  getHistoryEquipmentOptions,
  exportHistoryEquipment,
  exportEquipmentHistory,
  exportHistoryConsumption,
  exportHistoryFailures,
} from "../services/historyService";
import { preventiveOrdersService } from "../services/preventiveOrdersService";
import { getTechnicians } from "../services/techniciansService";
import { useAuth } from "../context/AuthContext";
import { usePlant } from "../context/PlantContext";
import { Icon } from "../components/ui/lpIcons";
import {
  presetRange,
  monthRange,
  moveInfo,
  fmtQty,
  fmtDateTime,
  rangeLabel,
} from "../utils/history";
import { reasonLabel } from "../utils/inventory";
import ActivityRow from "../components/history/ActivityRow";
import ActivityDrawer from "../components/history/ActivityDrawer";
import FailureDrawer from "../components/history/FailureDrawer";
import Pager from "../components/history/Pager";
import EquipmentHistoryList from "../components/history/EquipmentHistoryList";
import EquipmentExpediente from "../components/history/EquipmentExpediente";
import ConsumptionView from "../components/history/ConsumptionView";
import FailuresView from "../components/history/FailuresView";
import "./TechniciansPage.css";
import "./InventoryPage.css";
import "./EquipmentsPage.css";
import "./AnalysisPage.css";
import "./HistoryPage.css";

const PRESETS = [
  ["today", "Hoy"],
  ["7d", "7 días"],
  ["month", "Este mes"],
  ["prev", "Mes anterior"],
  ["year", "Este año"],
  ["all", "Todo"],
];

const TABS = [
  ["equipment", "Por equipo", "equipment"],
  ["executions", "Actividades", "check"],
  ["consumption", "Consumos", "drop"],
  ["failures", "Fallas", "warn"],
  ["movements", "Movimientos de inventario", "list"],
  ["olp", "Órdenes preventivas", "doc"],
];
const TAB_KEYS = TABS.map(([k]) => k);
// Pestañas que cargan sus propios datos.
const VIEWS = new Set(["equipment", "consumption", "failures"]);
const NO_FILTERS = {};

function useDebounced(value, ms = 350) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

export default function HistoryPage() {
  const location = useLocation();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { currentPlantId, currentPlant, loadingPlants } = usePlant();
  const role = String(user?.role || "TECHNICIAN").toUpperCase();
  const isTech = role === "TECHNICIAN";

  // Deep links: ?month=YYYY-MM, ?filter=bad-condition, ?tab=…, ?equipmentId=
  const qs = useMemo(() => new URLSearchParams(location.search || ""), [location.search]);
  const urlMonth = qs.get("month") || "";
  const badCondition = qs.get("filter") === "bad-condition";
  const urlTab = qs.get("tab");
  const urlEquipment = Number(qs.get("equipmentId")) || null;

  const initialRange = monthRange(urlMonth) || presetRange(urlEquipment ? "all" : "month");
  // Los accesos con mes o filtro (tablero) van a Actividades; sin ellos se abre Por equipo.
  const [tab, setTab] = useState(TAB_KEYS.includes(urlTab) ? urlTab : urlMonth || badCondition ? "executions" : "equipment");
  const [equipmentId, setEquipmentId] = useState(urlEquipment);
  const [range, setRange] = useState(initialRange);
  const [preset, setPreset] = useState(urlMonth ? "" : urlEquipment ? "all" : "month");
  const [equipmentOptions, setEquipmentOptions] = useState([]);
  const [refreshKey, setRefreshKey] = useState(0);
  const [viewFilters, setViewFilters] = useState(NO_FILTERS);
  const [failure, setFailure] = useState(null);
  const [search, setSearch] = useState("");
  const q = useDebounced(search.trim());

  // filtros de actividades
  const [condition, setCondition] = useState("");
  const [technicianId, setTechnicianId] = useState("");
  const [evidence, setEvidence] = useState(false);
  // filtros de movimientos
  const [moveType, setMoveType] = useState("");

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);

  const [data, setData] = useState({ items: [], meta: null });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [exporting, setExporting] = useState(false);
  const [technicians, setTechnicians] = useState([]);
  const [detail, setDetail] = useState(null);
  const reqRef = useRef(0);

  // Sincroniza el rango cuando cambia el mes de la URL (p. ej. desde el dashboard).
  useEffect(() => {
    const r = monthRange(urlMonth);
    if (r) {
      setRange(r);
      setPreset("");
    }
  }, [urlMonth]);

  // Otro equipo en la URL (p. ej. desde la ficha del equipo con el Historial ya abierto).
  useEffect(() => {
    if (!urlEquipment) return;
    setTab("equipment");
    setEquipmentId(urlEquipment);
  }, [urlEquipment]);

  useEffect(() => {
    if (!currentPlantId) return;
    getHistoryEquipmentOptions()
      .then((r) => setEquipmentOptions(Array.isArray(r?.items) ? r.items : []))
      .catch(() => setEquipmentOptions([]));
  }, [currentPlantId]);

  // Al cambiar de planta, el equipo elegido ya no aplica.
  const plantRef = useRef(currentPlantId);
  useEffect(() => {
    if (plantRef.current && currentPlantId && String(plantRef.current) !== String(currentPlantId)) setEquipmentId(null);
    if (currentPlantId) plantRef.current = currentPlantId;
  }, [currentPlantId]);

  useEffect(() => {
    if (isTech || !currentPlantId) return;
    getTechnicians()
      .then((list) => setTechnicians(Array.isArray(list) ? list : []))
      .catch(() => setTechnicians([]));
  }, [isTech, currentPlantId]);

  // Vuelve a la página 1 al cambiar cualquier filtro.
  useEffect(() => {
    setPage(1);
  }, [tab, range, q, condition, technicianId, evidence, moveType, pageSize, badCondition, currentPlantId, equipmentId]);

  const params = useMemo(() => {
    const base = { from: range.from, to: range.to, q, page, pageSize, equipmentId: tab === "olp" ? "" : equipmentId };
    if (tab === "executions") {
      return {
        ...base,
        condition,
        technicianId: isTech ? "" : technicianId,
        evidence,
        filter: badCondition && !condition ? "bad-condition" : "",
      };
    }
    if (tab === "movements") return { ...base, type: moveType };
    return base;
  }, [tab, range, q, page, pageSize, condition, technicianId, evidence, moveType, badCondition, isTech, equipmentId]);

  const rangeFilters = useMemo(() => ({ from: range.from, to: range.to }), [range]);
  const eqFilters = useMemo(() => ({ ...rangeFilters, equipmentId: equipmentId || "" }), [rangeFilters, equipmentId]);

  const load = useCallback(async () => {
    if (loadingPlants || !currentPlantId || VIEWS.has(tab)) return;
    const id = ++reqRef.current;
    setLoading(true);
    setError("");
    try {
      let result;
      if (tab === "executions") {
        const r = await getHistoryExecutions(params);
        result = { items: r?.items || [], meta: r?.meta || null };
      } else if (tab === "movements") {
        const r = await getHistoryLubricantMovements(params);
        result = { items: r?.items || [], meta: r?.meta || null };
      } else {
        const r = await preventiveOrdersService.listCompleted({
          from: params.from,
          to: params.to,
          page: params.page,
          limit: params.pageSize,
        });
        const total = r?.meta?.total ?? r?.total ?? 0;
        const pages = r?.meta?.totalPages ?? r?.totalPages ?? 1;
        const items = Array.isArray(r?.data) ? r.data : [];
        const needle = q.toLowerCase();
        result = {
          items: needle
            ? items.filter((o) =>
                [o.title, o.equipment?.name, o.equipment?.code, o.assignedToUser?.name, `#${o.id}`]
                  .filter(Boolean)
                  .some((s) => String(s).toLowerCase().includes(needle))
              )
            : items,
          meta: { page: params.page, pages: Math.max(1, pages), total },
        };
      }
      if (id === reqRef.current) setData(result);
    } catch (e) {
      if (id === reqRef.current) {
        setError(e?.message || "No se pudo cargar el historial");
        setData({ items: [], meta: null });
      }
    } finally {
      if (id === reqRef.current) setLoading(false);
    }
  }, [tab, params, q, currentPlantId, loadingPlants]);

  useEffect(() => {
    load();
  }, [load]);

  const applyPreset = (key) => {
    const r = presetRange(key);
    if (!r) return;
    setPreset(key);
    setRange(r);
  };

  const setDate = (k) => (e) => {
    setPreset("");
    setRange((r) => ({ ...r, [k]: e.target.value }));
  };

  const clearBadCondition = () => {
    const p = new URLSearchParams(location.search || "");
    p.delete("filter");
    navigate({ search: p.toString() ? `?${p}` : "" }, { replace: true });
  };

  // Abre una actividad por folio sin salir de la vista.
  const openActivityId = useCallback(async (id) => {
    try {
      const r = await getHistoryExecutions({ q: `#${id}`, pageSize: 50 });
      const ex = (r?.items || []).find((x) => x.id === id);
      if (!ex) throw new Error("No se encontró la actividad");
      setFailure(null);
      setDetail(ex);
    } catch (e) {
      toast.error(e?.message || "No se pudo abrir la actividad");
    }
  }, []);

  const openEquipment = useCallback((id) => {
    setFailure(null);
    setDetail(null);
    setSearch("");
    setEquipmentId(id);
    setTab("equipment");
    window.scrollTo({ top: 0 });
  }, []);

  const closeEquipment = () => {
    setEquipmentId(null);
    if (urlEquipment) navigate({ search: "" }, { replace: true });
  };

  const setTimelineType = useCallback((type) => setViewFilters({ type }), []);

  const changeTab = (key) => {
    setViewFilters(NO_FILTERS);
    setTab(key);
  };

  const openActivityByFolio = (id) => {
    setTab("executions");
    setEquipmentId(null);
    setCondition("");
    setTechnicianId("");
    setEvidence(false);
    setRange({ from: "", to: "" });
    setPreset("");
    setSearch(`#${id}`);
  };

  const onExport = async () => {
    setExporting(true);
    try {
      const { page: _p, pageSize: _s, ...filters } = params;
      if (tab === "equipment" && equipmentId) await exportEquipmentHistory(equipmentId, { ...rangeFilters, ...viewFilters }, currentPlantId);
      else if (tab === "equipment") await exportHistoryEquipment({ ...rangeFilters, ...viewFilters, q }, currentPlantId);
      else if (tab === "consumption") await exportHistoryConsumption(eqFilters, currentPlantId);
      else if (tab === "failures") await exportHistoryFailures({ ...eqFilters, ...viewFilters, q }, currentPlantId);
      else if (tab === "executions") await exportHistoryExecutions(filters, currentPlantId);
      else await exportHistoryMovements(filters, currentPlantId);
      toast.success("Archivo CSV descargado");
    } catch (e) {
      toast.error(e?.message || "No se pudo exportar");
    } finally {
      setExporting(false);
    }
  };

  const isView = VIEWS.has(tab);
  const inExpediente = tab === "equipment" && Boolean(equipmentId);
  const costs = !isTech;
  const meta = isView ? null : data.meta;
  const totals = meta?.totals || {};
  const filtersActive =
    tab === "executions" ? Boolean(condition || technicianId || evidence || q) : tab === "movements" ? Boolean(moveType || q) : Boolean(q);

  const clearFilters = () => {
    setCondition("");
    setTechnicianId("");
    setEvidence(false);
    setMoveType("");
    setSearch("");
  };

  const toggleCondition = (c) => setCondition((cur) => (cur === c ? "" : c));

  return (
    <MainLayout>
      <div className="tch hst lp-fade-in">
        <header className="tch-head">
          <div>
            <div className="tch-kicker">Historial{currentPlant?.name ? ` · ${currentPlant.name}` : ""}</div>
            <h1 className="tch-title">Historial</h1>
            <div className="tch-sub">
              Todo lo que le ha pasado a cada equipo: actividades, consumos, fallas, análisis y órdenes preventivas. Base para auditorías.
            </div>
          </div>
          <div className="tch-head-actions">
            {inExpediente ? null : (
            <label className="tch-search">
              <Icon name="search" size="sm" />
              <input
                placeholder={tab === "movements" ? "Lubricante, motivo, equipo…" : tab === "equipment" ? "Equipo, código, área…" : tab === "consumption" ? "Equipo o lubricante…" : tab === "failures" ? "Folio, equipo, descripción…" : "Folio, equipo, ruta, técnico…"}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                aria-label="Buscar en el historial"
              />
              {search ? (
                <button type="button" className="tch-icon-btn" style={{ width: 26, height: 26, border: 0 }} onClick={() => setSearch("")} aria-label="Limpiar búsqueda">
                  <Icon name="close" size="sm" />
                </button>
              ) : null}
            </label>
            )}
            <button type="button" className="tch-btn tch-btn-ghost" onClick={() => (isView ? setRefreshKey((k) => k + 1) : load())} disabled={!isView && loading} aria-label="Actualizar">
              <Icon name="refresh" size="sm" /> Actualizar
            </button>
            {tab !== "olp" ? (
              <button type="button" className="tch-btn tch-btn-primary" onClick={onExport} disabled={exporting || (!isView && !meta?.total)}>
                <Icon name="download" size="sm" /> {exporting ? "Exportando…" : "Exportar CSV"}
              </button>
            ) : null}
          </div>
        </header>

        <div className="tch-tabs hst-tabs" role="tablist" aria-label="Sección del historial">
          {TABS.map(([key, label, icon]) => (
            <button key={key} type="button" role="tab" className="tch-tab" aria-selected={tab === key} aria-pressed={tab === key} onClick={() => changeTab(key)}>
              <Icon name={icon} size="sm" /> {label}
              {tab === key && meta ? <span className="tch-tab-count">{meta.total}</span> : null}
            </button>
          ))}
        </div>

        {/* Rango de fechas */}
        <section className="hst-range" aria-label="Periodo">
          <div className="hst-presets" role="group" aria-label="Periodo rápido">
            {PRESETS.map(([key, label]) => (
              <button key={key} type="button" className="hst-preset" aria-pressed={preset === key} onClick={() => applyPreset(key)}>
                {label}
              </button>
            ))}
          </div>
          <div className="hst-dates">
            <label>
              <span>Desde</span>
              <input type="date" className="tch-input" value={range.from} max={range.to || undefined} onChange={setDate("from")} />
            </label>
            <label>
              <span>Hasta</span>
              <input type="date" className="tch-input" value={range.to} min={range.from || undefined} onChange={setDate("to")} />
            </label>
          </div>
          <div className="hst-range-label">
            <Icon name="calendar" size="sm" /> {rangeLabel(range.from, range.to)}
            {meta?.timezone ? <span className="hst-tz">Hora de planta · {meta.timezone.split("/").pop().replace(/_/g, " ")}</span> : null}
          </div>
        </section>

        {tab !== "olp" && equipmentOptions.length ? (
          <div className="hst-eqfilter">
            <label>
              <Icon name="equipment" size="sm" />
              <select className="eq-select" value={equipmentId || ""} onChange={(e) => (e.target.value ? setEquipmentId(Number(e.target.value)) : closeEquipment())} aria-label="Equipo">
                <option value="">Todos los equipos</option>
                {equipmentOptions.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name}
                    {e.code ? ` · ${e.code}` : ""}
                  </option>
                ))}
              </select>
            </label>
            {equipmentId && tab !== "equipment" ? (
              <>
                <button type="button" className="tch-btn tch-btn-ghost" style={{ height: 36 }} onClick={() => openEquipment(equipmentId)}>
                  Ver expediente
                </button>
                <button type="button" className="tch-icon-btn" onClick={closeEquipment} aria-label="Quitar filtro de equipo">
                  <Icon name="close" size="sm" />
                </button>
              </>
            ) : null}
          </div>
        ) : null}

        {tab === "equipment" && currentPlantId ? (
          equipmentId ? (
            <EquipmentExpediente
              key={`${currentPlantId}-${equipmentId}`}
              equipmentId={equipmentId}
              filters={rangeFilters}
              refreshKey={refreshKey}
              costs={costs}
              isTech={isTech}
              rangeText={rangeLabel(range.from, range.to)}
              onBack={closeEquipment}
              onOpenActivity={setDetail}
              onOpenActivityId={openActivityId}
              onOpenFailure={setFailure}
              onType={setTimelineType}
              onAllTime={preset === "all" ? null : () => applyPreset("all")}
            />
          ) : (
            <EquipmentHistoryList key={currentPlantId} filters={rangeFilters} q={q} refreshKey={refreshKey} costs={costs} onOpen={openEquipment} onFilters={setViewFilters} />
          )
        ) : null}
        {tab === "consumption" && currentPlantId ? (
          <ConsumptionView key={currentPlantId} filters={eqFilters} q={q} refreshKey={refreshKey} costs={costs} onOpenEquipment={openEquipment} />
        ) : null}
        {tab === "failures" && currentPlantId ? (
          <FailuresView key={currentPlantId} filters={eqFilters} q={q} refreshKey={refreshKey} onOpenEquipment={openEquipment} onOpenActivity={openActivityId} onOpenFailure={setFailure} onFilters={setViewFilters} />
        ) : null}

        {badCondition && tab === "executions" ? (
          <div className="eq-banner" role="status">
            <span>
              <Icon name="warn" size="sm" /> Actividades con condición MALA o CRÍTICA reportada por el técnico. Revisa observaciones y evidencia.
            </span>
            <button type="button" className="tch-btn tch-btn-ghost" style={{ height: 32 }} onClick={clearBadCondition}>
              Quitar filtro
            </button>
          </div>
        ) : null}

        {/* KPIs */}
        {tab === "executions" && meta ? (
          <section className="tch-kpis" aria-label="Resumen de actividades">
            <Kpi icon="check" tone="is-green" value={totals.all ?? 0} label="Actividades completadas" active={!condition && !evidence} onClick={() => { setCondition(""); setEvidence(false); }} />
            <Kpi icon="alert" tone={totals.CRITICO ? "is-red" : ""} value={totals.CRITICO ?? 0} label="Condición crítica" active={condition === "CRITICO"} onClick={() => toggleCondition("CRITICO")} />
            <Kpi icon="warn" tone={totals.MALO ? "is-orange" : ""} value={totals.MALO ?? 0} label="Condición mala" active={condition === "MALO"} onClick={() => toggleCondition("MALO")} />
            <Kpi icon="camera" value={totals.withEvidence ?? 0} total={totals.all || null} label="Con evidencia" active={evidence} onClick={() => setEvidence((v) => !v)} />
          </section>
        ) : null}
        {tab === "movements" && meta ? (
          <section className="tch-kpis" aria-label="Resumen de movimientos">
            <Kpi icon="list" value={totals.all ?? 0} label="Movimientos" active={!moveType} onClick={() => setMoveType("")} />
            <Kpi icon="upload" tone="is-green" value={totals.IN ?? 0} label="Entradas" active={moveType === "IN"} onClick={() => setMoveType((t) => (t === "IN" ? "" : "IN"))} />
            <Kpi icon="download" tone={totals.OUT ? "is-red" : ""} value={totals.OUT ?? 0} label="Salidas" active={moveType === "OUT"} onClick={() => setMoveType((t) => (t === "OUT" ? "" : "OUT"))} />
            <Kpi icon="settings" tone={totals.ADJUST ? "is-orange" : ""} value={totals.ADJUST ?? 0} label="Ajustes" active={moveType === "ADJUST"} onClick={() => setMoveType((t) => (t === "ADJUST" ? "" : "ADJUST"))} />
          </section>
        ) : null}

        {/* Filtros */}
        {tab === "executions" || tab === "movements" ? (
          <div className="eq-filters">
            {tab === "executions" ? (
              <>
                <select className="eq-select" value={condition} onChange={(e) => setCondition(e.target.value)} aria-label="Condición">
                  <option value="">Todas las condiciones</option>
                  <option value="BUENO">Buena</option>
                  <option value="REGULAR">Regular</option>
                  <option value="MALO">Mala</option>
                  <option value="CRITICO">Crítica</option>
                </select>
                {!isTech ? (
                  <select className="eq-select" value={technicianId} onChange={(e) => setTechnicianId(e.target.value)} aria-label="Técnico">
                    <option value="">Todos los técnicos</option>
                    {technicians.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                        {t.code ? ` · ${t.code}` : ""}
                      </option>
                    ))}
                  </select>
                ) : null}
                <label className="hst-check">
                  <input type="checkbox" checked={evidence} onChange={(e) => setEvidence(e.target.checked)} /> Solo con evidencia
                </label>
              </>
            ) : (
              <select className="eq-select" value={moveType} onChange={(e) => setMoveType(e.target.value)} aria-label="Tipo de movimiento">
                <option value="">Todos los tipos</option>
                <option value="IN">Entradas</option>
                <option value="OUT">Salidas</option>
                <option value="ADJUST">Ajustes</option>
              </select>
            )}
            {filtersActive ? (
              <button type="button" className="tch-btn tch-btn-ghost" style={{ height: 36 }} onClick={clearFilters}>
                <Icon name="close" size="sm" /> Limpiar filtros
              </button>
            ) : null}
          </div>
        ) : null}

        {/* Contenido */}
        {isView ? null : loading && !data.items.length ? (
          <div className="hst-list" aria-busy="true">
            {Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="hst-row hst-skeleton" />
            ))}
          </div>
        ) : error ? (
          <div className="tch-empty" role="alert">
            <div className="tch-empty-icon"><Icon name="alert" /></div>
            <h3>No se pudo cargar el historial</h3>
            <p>{error}</p>
            <button type="button" className="tch-btn tch-btn-ghost" onClick={load}>
              <Icon name="refresh" size="sm" /> Reintentar
            </button>
          </div>
        ) : !data.items.length ? (
          <div className="tch-empty">
            <div className="tch-empty-icon"><Icon name="history" /></div>
            <h3>Sin registros</h3>
            <p>
              {filtersActive || badCondition
                ? "Ningún registro coincide con los filtros en este periodo."
                : "No hay registros en este periodo. Prueba con otro rango de fechas."}
            </p>
          </div>
        ) : (
          <div className={`hst-list${loading ? " is-refreshing" : ""}`}>
            {tab === "executions"
              ? data.items.map((ex) => <ActivityRow key={ex.id} ex={ex} onOpen={() => setDetail(ex)} />)
              : tab === "movements"
              ? data.items.map((m) => <MovementRow key={m.id} m={m} onOpenActivity={openActivityByFolio} />)
              : data.items.map((o) => <OrderRow key={o.id} o={o} onOpen={() => navigate(`/preventive-orders/${o.id}`)} />)}
          </div>
        )}

        {meta && meta.total > 0 ? (
          <Pager meta={meta} page={page} pageSize={pageSize} loading={loading} onPage={setPage} onPageSize={setPageSize} />
        ) : null}
      </div>

      {detail ? <ActivityDrawer ex={detail} onClose={() => setDetail(null)} plantName={currentPlant?.name} /> : null}
      {failure ? <FailureDrawer f={failure} onClose={() => setFailure(null)} onOpenActivity={openActivityId} onOpenEquipment={inExpediente ? null : openEquipment} /> : null}
    </MainLayout>
  );
}

/* ================= Componentes ================= */

function Kpi({ icon, tone = "", value, total, label, onClick, active }) {
  return (
    <button type="button" className="tch-kpi hst-kpi" aria-pressed={!!active} onClick={onClick}>
      <div className={`tch-kpi-icon ${tone}`}><Icon name={icon} /></div>
      <div>
        <div className="tch-kpi-value">
          {value}
          {total != null ? <small> / {total}</small> : null}
        </div>
        <div className="tch-kpi-label">{label}</div>
      </div>
    </button>
  );
}

function MovementRow({ m, onOpenActivity }) {
  const k = moveInfo(m.type);
  const unit = m.lubricant?.unit || "";
  const ex = m.execution;
  return (
    <div className="hst-row hst-mv">
      <div className={`inv-move-icon ${k.cls}`} aria-hidden="true">{k.sign}</div>
      <div className="hst-main">
        <div className="hst-title">
          {m.lubricant?.name || "Lubricante"}
          {m.lubricant?.code ? <span className="hst-code"> · {m.lubricant.code}</span> : null}
        </div>
        <div className="hst-meta">
          <span className="hst-kind">{k.label}</span>
          <span>{reasonLabel(m.reason) || (ex ? "Consumo por actividad" : "Movimiento manual")}</span>
          {ex?.equipment?.name ? <span><Icon name="equipment" size="sm" /> {ex.equipment.name}</span> : null}
          {ex?.technician?.name ? <span><Icon name="user" size="sm" /> {ex.technician.name}</span> : null}
          {m.note ? <span className="hst-note">“{m.note}”</span> : null}
        </div>
      </div>
      <div className="hst-cell">
        <span className="hst-cell-label">Fecha</span>
        <span className="hst-cell-value">{fmtDateTime(m.createdAt)}</span>
      </div>
      <div className="hst-cell">
        <span className="hst-cell-label">Stock</span>
        <span className="hst-cell-value">
          {m.stockBefore != null && m.stockAfter != null ? `${fmtQty(m.stockBefore)} → ${fmtQty(m.stockAfter)}` : "—"}
        </span>
      </div>
      <div className="hst-badges">
        <span className={`hst-qty ${k.cls}`}>
          {k.sign === "±" ? "" : k.sign}
          {fmtQty(m.quantity)} {unit}
        </span>
        {ex?.id ? (
          <button type="button" className="tch-chip hst-link" onClick={() => onOpenActivity(ex.id)} title="Ver la actividad">
            Actividad #{ex.id}
          </button>
        ) : null}
      </div>
    </div>
  );
}

function OrderRow({ o, onOpen }) {
  const items = o._count?.items ?? o.items?.length ?? null;
  return (
    <button type="button" className="hst-row hst-act c-baja" onClick={onOpen}>
      <div className="hst-when">
        <span className="hst-folio">OLP #{o.id}</span>
        <span className="hst-date">{fmtDateTime(o.completedAt)}</span>
      </div>
      <div className="hst-main">
        <div className="hst-title">{o.title || `Orden #${o.id}`}</div>
        <div className="hst-meta">
          <span><Icon name="equipment" size="sm" /> {o.equipment?.name || "—"}{o.equipment?.code ? ` · ${o.equipment.code}` : ""}</span>
          {items != null ? <span className="hst-kind">{items} punto{items === 1 ? "" : "s"}</span> : null}
        </div>
      </div>
      <div className="hst-cell">
        <span className="hst-cell-label">Técnico</span>
        <span className="hst-cell-value">{o.assignedToUser?.name || "—"}</span>
      </div>
      <div className="hst-cell">
        <span className="hst-cell-label">Programada</span>
        <span className="hst-cell-value">{fmtDateTime(o.scheduledDate, false)}</span>
      </div>
      <div className="hst-badges">
        <span className="eq-crit c-baja">Completada</span>
        <Icon name="chevronRight" size="sm" />
      </div>
    </button>
  );
}
