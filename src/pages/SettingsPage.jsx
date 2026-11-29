// src/pages/SettingsPage.jsx
// Ajustes de la planta actual (solo ADMIN). Cada planta guarda los suyos; si aún no tiene,
// usa la configuración general hasta que se guarde algo.
//  - Secciones definidas en una sola lista (antes: ~20 estados sueltos y 1,400 líneas de estilos en línea).
//  - Recordatorio diario de atrasadas: encendido, hora, destinatarios, fines de semana,
//    vista previa de lo que saldría hoy y botón "Enviar ahora".
//  - Historial de cambios de la planta con filtros y detalle antes → después.
import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import MainLayout from "../layouts/MainLayout";
import { getSettings, updateSettings, getOverdueReminderPreview, sendOverdueReminderNow, updatePlantInfo } from "../services/settingsService";
import { getAuditLog } from "../services/auditLogService";
import { useAuth } from "../context/AuthContext";
import { usePlant } from "../context/PlantContext";
import { Icon } from "../components/ui/lpIcons";
import "./TechniciansPage.css";
import "./SettingsPage.css";

const HOURS = Array.from({ length: 18 }, (_, i) => i + 5); // 5:00 a 22:00

const TIMEZONES = [
  ["America/Mexico_City", "Centro de México (CDMX, Guadalajara, Monterrey)"],
  ["America/Monterrey", "Monterrey"],
  ["America/Chihuahua", "Chihuahua"],
  ["America/Hermosillo", "Sonora (sin horario de verano)"],
  ["America/Mazatlan", "Pacífico (Sinaloa, Nayarit, BCS)"],
  ["America/Tijuana", "Noroeste (Baja California)"],
  ["America/Cancun", "Sureste (Quintana Roo)"],
  ["America/Bogota", "Colombia"],
  ["America/Lima", "Perú"],
  ["America/Santiago", "Chile"],
  ["America/Argentina/Buenos_Aires", "Argentina"],
  ["America/New_York", "EE. UU. Este"],
  ["America/Chicago", "EE. UU. Centro"],
  ["America/Los_Angeles", "EE. UU. Pacífico"],
];

const SECTIONS = [
  {
    id: "execution",
    title: "Ejecución y evidencia",
    sub: "Qué se pide al completar actividades y órdenes preventivas.",
    icon: "checkCircle",
    tone: "is-green",
    rows: [
      { key: "executionEvidenceRequired", title: "Evidencia obligatoria", desc: "Pide foto o nota al completar una actividad o una ruta de una orden preventiva (OLP)." },
      { key: "requiresPhotoOLP", title: "Foto en órdenes preventivas (OLP)", desc: "Las nuevas órdenes OLP piden foto en cada ruta (se puede cambiar en cada orden)." },
    ],
  },
  {
    id: "inventory",
    title: "Inventario",
    sub: "Control de existencias de lubricantes.",
    icon: "drop",
    tone: "is-blue",
    rows: [
      { key: "preventNegativeStock", title: "Evitar stock negativo", desc: "Bloquea descuentos que dejarían el inventario por debajo de cero." },
      { key: "lowStockWarningEnabled", title: "Aviso de stock bajo", desc: "Notifica cuando un lubricante llega a su mínimo." },
    ],
  },
  {
    id: "emails",
    title: "Correos y avisos automáticos",
    sub: "Qué se envía solo, sin que nadie lo pida.",
    icon: "bell",
    tone: "is-orange",
    rows: [
      { key: "criticalActivityEmailEnabled", title: "Actividad con condición crítica", desc: "Correo cuando una actividad se completa con condición CRÍTICO." },
      { key: "conditionReportEmailEnabled", title: "Reporte de condición", desc: "Correo cuando se levanta un reporte de condición del equipo." },
      { key: "monthlyReportEmailEnabled", title: "Reporte mensual", desc: "Envío automático del reporte ejecutivo del mes." },
      { key: "monthlyTechSummaryEnabled", title: "Resumen mensual a técnicos", desc: "El último día del mes cada técnico recibe en la campana su cumplimiento." },
    ],
  },
  {
    id: "alerts",
    title: "Alertas e inteligencia",
    sub: "Señales en el panel y resumen con IA.",
    icon: "spark",
    tone: "is-violet",
    rows: [
      { key: "technicianOverloadEnabled", title: "Sobrecarga de técnicos", desc: "Señala técnicos con más carga de la que pueden atender." },
      { key: "predictiveAlertsEnabled", title: "Alertas predictivas", desc: "Días para agotar inventario, reincidencias y consumo anómalo." },
      { key: "aiSummaryEnabled", title: "Resumen inteligente (IA)", desc: "Lectura ejecutiva del panel y del reporte mensual." },
    ],
  },
];

const ADVANCED = [
  { key: "overloadWindowDays", title: "Ventana de carga (días)", min: 1, max: 60, step: 1 },
  { key: "overloadOverdueLookbackDays", title: "Atrasadas consideradas (días hacia atrás)", min: 1, max: 365, step: 1 },
  { key: "overloadCapacityPerDay", title: "Capacidad por técnico al día", min: 1, max: 50, step: 1 },
  { key: "overloadWarnRatio", title: "Umbral de aviso (× capacidad)", min: 1, max: 5, step: 0.05 },
  { key: "overloadCriticalRatio", title: "Umbral crítico (× capacidad)", min: 1, max: 5, step: 0.05 },
];

const REMINDER_KEYS = ["overdueReminderEnabled", "overdueReminderHour", "overdueReminderTechnicians", "overdueReminderManagers", "overdueSummaryEmailEnabled", "overdueReminderSkipWeekends"];
const ALL_KEYS = [...SECTIONS.flatMap((s) => s.rows.map((r) => r.key)), ...REMINDER_KEYS, ...ADVANCED.map((a) => a.key)];

const LABELS = Object.fromEntries([
  ...SECTIONS.flatMap((s) => s.rows.map((r) => [r.key, r.title])),
  ...ADVANCED.map((a) => [a.key, a.title]),
  ["overdueReminderEnabled", "Recordatorio diario de atrasadas"],
  ["overdueReminderHour", "Hora del recordatorio"],
  ["overdueReminderTechnicians", "Recordatorio a técnicos"],
  ["overdueReminderManagers", "Recordatorio a supervisores y administradores"],
  ["overdueSummaryEmailEnabled", "Correo diario de atrasadas"],
  ["overdueReminderSkipWeekends", "Sin recordatorio en fin de semana"],
  ["recordatorioEnviadoManual", "Recordatorio enviado a mano (avisos)"],
  ["name", "Nombre"],
  ["timezone", "Zona horaria"],
  ["active", "Activa"],
]);

const MODELS = ["AppSettings", "PreventiveOrder", "ActionItem", "Plant", "UserPlant", "User", "Technician", "Equipment", "Route", "Lubricant", "Execution", "PurchaseOrder"];
const MODEL_LABEL = {
  AppSettings: "Ajustes",
  PreventiveOrder: "Orden preventiva",
  ActionItem: "Plan de acción",
  Plant: "Planta",
  UserPlant: "Acceso a planta",
  User: "Usuario",
  Technician: "Técnico",
  Equipment: "Equipo",
  Route: "Ruta",
  Lubricant: "Lubricante",
  Execution: "Actividad",
  PurchaseOrder: "Orden de compra",
};
const ACTION_LABEL = { CREATE: "Alta", UPDATE: "Cambio", DELETE: "Baja", STATE_CHANGE: "Cambio de estado" };

const pick = (s) => Object.fromEntries(ALL_KEYS.map((k) => [k, s?.[k]]));
const fmtHour = (h) => `${String(h).padStart(2, "0")}:00`;
const showVal = (v) => (v === true ? "Sí" : v === false ? "No" : v == null ? "—" : typeof v === "object" ? JSON.stringify(v) : String(v));

function Switch({ checked, onChange, disabled, label }) {
  return (
    <button type="button" role="switch" aria-checked={Boolean(checked)} aria-label={label} className={`st-switch ${checked ? "is-on" : ""}`} onClick={() => !disabled && onChange(!checked)} disabled={disabled}>
      <span />
    </button>
  );
}

function Row({ title, desc, children, sub = false }) {
  return (
    <div className={`st-row ${sub ? "is-sub" : ""}`}>
      <div className="st-row-text">
        <b>{title}</b>
        {desc ? <small>{desc}</small> : null}
      </div>
      <div className="st-row-ctrl">{children}</div>
    </div>
  );
}

export default function SettingsPage() {
  const { user } = useAuth();
  const { currentPlant, currentPlantId, refreshPlants } = usePlant();
  const isAdmin = String(user?.role || "").toUpperCase() === "ADMIN";

  const [tab, setTab] = useState("ajustes");
  const [original, setOriginal] = useState(null);
  const [form, setForm] = useState(null);
  const [scope, setScope] = useState("DEFAULT");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [showAdvanced, setShowAdvanced] = useState(false);

  const load = useCallback(async () => {
    if (!currentPlantId) return;
    setLoading(true);
    setError("");
    try {
      const r = await getSettings();
      const s = r?.settings ?? r;
      setOriginal(pick(s));
      setForm(pick(s));
      setScope(r?.scope || s?.scope || "DEFAULT");
    } catch (e) {
      setError(e?.message || "No se pudieron cargar los ajustes");
    } finally {
      setLoading(false);
    }
  }, [currentPlantId]);

  useEffect(() => {
    load();
  }, [load]);

  const changed = useMemo(() => (form && original ? ALL_KEYS.filter((k) => String(form[k]) !== String(original[k])) : []), [form, original]);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  async function save() {
    if (!changed.length) return;
    if (Number(form.overloadWarnRatio) >= Number(form.overloadCriticalRatio)) {
      setError("El umbral de aviso debe ser menor que el crítico.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      const payload = Object.fromEntries(changed.map((k) => [k, typeof original[k] === "number" ? Number(form[k]) : form[k]]));
      const r = await updateSettings(payload);
      const s = r?.settings ?? r;
      setOriginal(pick(s));
      setForm(pick(s));
      setScope(r?.scope || "PLANT");
      toast.success(`Ajustes guardados para ${currentPlant?.name || "esta planta"}`);
    } catch (e) {
      setError(e?.message || "No se pudieron guardar los ajustes");
    } finally {
      setSaving(false);
    }
  }

  const readOnly = !isAdmin || saving;

  return (
    <MainLayout>
      <div className="tch lp-fade-in st-page">
        <header className="tch-head">
          <div>
            <div className="tch-kicker">Ajustes{currentPlant?.name ? ` · ${currentPlant.name}` : ""}</div>
            <h1 className="tch-title">Ajustes de la planta</h1>
            <div className="tch-sub">Reglas de ejecución, inventario, avisos y recordatorios. Solo afectan a esta planta.</div>
          </div>
          <div className="tch-head-actions">
            <span className={`st-scope ${scope === "PLANT" ? "is-plant" : ""}`}>
              <Icon name={scope === "PLANT" ? "checkCircle" : "info"} size="sm" />
              {scope === "PLANT" ? "Ajustes propios de esta planta" : "Usando la configuración general"}
            </span>
            <button type="button" className="tch-btn tch-btn-ghost" onClick={load} disabled={loading}>
              <Icon name="refresh" size="sm" /> Recargar
            </button>
          </div>
        </header>

        <div className="tch-tabs" role="group" aria-label="Sección">
          <button type="button" className="tch-tab" aria-pressed={tab === "ajustes"} onClick={() => setTab("ajustes")}>
            Ajustes
          </button>
          <button type="button" className="tch-tab" aria-pressed={tab === "historial"} onClick={() => setTab("historial")}>
            Historial de cambios
          </button>
        </div>

        {tab === "historial" ? (
          <AuditTab plantId={currentPlantId} />
        ) : loading || !form ? (
          <div className="st-empty">{error || "Cargando ajustes…"}</div>
        ) : (
          <>
            {error ? <div className="st-error">{error}</div> : null}

            <PlantInfoCard plant={currentPlant} plantId={currentPlantId} readOnly={!isAdmin} onSaved={refreshPlants} />

            <ReminderCard form={form} set={set} readOnly={readOnly} dirty={REMINDER_KEYS.some((k) => changed.includes(k))} />

            <div className="st-grid">
              {SECTIONS.map((sec) => (
                <section key={sec.id} className="st-card">
                  <header className="st-card-head">
                    <span className={`st-card-icon ${sec.tone}`}>
                      <Icon name={sec.icon} size="sm" />
                    </span>
                    <div>
                      <h2>{sec.title}</h2>
                      <p>{sec.sub}</p>
                    </div>
                  </header>
                  {sec.rows.map((r) => (
                    <Row key={r.key} title={r.title} desc={r.desc}>
                      <Switch checked={form[r.key]} onChange={(v) => set(r.key, v)} disabled={readOnly} label={r.title} />
                    </Row>
                  ))}
                </section>
              ))}
            </div>

            <section className="st-card">
              <button type="button" className="st-adv-toggle" onClick={() => setShowAdvanced((v) => !v)} aria-expanded={showAdvanced}>
                <span className="st-card-icon">
                  <Icon name="settings" size="sm" />
                </span>
                <span>
                  <b>Configuración avanzada de sobrecarga</b>
                  <small>Para la mayoría de las plantas conviene dejar los valores por defecto.</small>
                </span>
                <Icon name={showAdvanced ? "chevronDown" : "chevRight"} size="sm" />
              </button>
              {showAdvanced ? (
                <div className="st-adv">
                  {ADVANCED.map((a) => (
                    <label key={a.key} className="st-field">
                      <span>{a.title}</span>
                      <input type="number" min={a.min} max={a.max} step={a.step} value={form[a.key] ?? ""} onChange={(e) => set(a.key, e.target.value)} disabled={readOnly} />
                    </label>
                  ))}
                </div>
              ) : null}
            </section>

            <div className={`st-savebar ${changed.length ? "is-dirty" : ""}`}>
              <span>
                {changed.length
                  ? `${changed.length} cambio${changed.length === 1 ? "" : "s"} sin guardar: ${changed.map((k) => LABELS[k] || k).slice(0, 3).join(", ")}${changed.length > 3 ? "…" : ""}`
                  : "Sin cambios pendientes."}
              </span>
              <button type="button" className="tch-btn tch-btn-ghost" onClick={() => setForm(original)} disabled={!changed.length || saving}>
                Descartar
              </button>
              <button type="button" className="tch-btn tch-btn-primary" onClick={save} disabled={!changed.length || readOnly}>
                <Icon name="check" size="sm" /> {saving ? "Guardando…" : "Guardar cambios"}
              </button>
            </div>
          </>
        )}
      </div>
    </MainLayout>
  );
}

function PlantInfoCard({ plant, plantId, readOnly, onSaved }) {
  const [name, setName] = useState(plant?.name || "");
  const [timezone, setTimezone] = useState(plant?.timezone || "America/Mexico_City");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setName(plant?.name || "");
    setTimezone(plant?.timezone || "America/Mexico_City");
    setError("");
  }, [plant?.id, plant?.name, plant?.timezone]);

  const dirty = name.trim() !== (plant?.name || "") || timezone !== (plant?.timezone || "America/Mexico_City");
  const zones = TIMEZONES.some(([z]) => z === timezone) ? TIMEZONES : [[timezone, timezone], ...TIMEZONES];

  async function save() {
    if (name.trim().length < 2) {
      setError("Escribe el nombre de la planta.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await updatePlantInfo(plantId, { name: name.trim(), timezone });
      await onSaved?.();
      toast.success("Datos de la planta actualizados");
    } catch (e) {
      setError(e?.message || "No se pudieron guardar los datos de la planta");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="st-card">
      <header className="st-card-head">
        <span className="st-card-icon">
          <Icon name="building" size="sm" />
        </span>
        <div>
          <h2>Datos de la planta</h2>
          <p>Nombre que ven todos los usuarios y zona horaria con la que se calculan fechas, atrasos y recordatorios.</p>
        </div>
      </header>
      <div className="st-plant">
        <label className="st-field">
          <span>Nombre de la planta</span>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={120} disabled={readOnly || saving} />
        </label>
        <label className="st-field">
          <span>Zona horaria</span>
          <select value={timezone} onChange={(e) => setTimezone(e.target.value)} disabled={readOnly || saving}>
            {zones.map(([z, label]) => (
              <option key={z} value={z}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <div className="st-plant-actions">
          <button type="button" className="tch-btn tch-btn-ghost" onClick={() => { setName(plant?.name || ""); setTimezone(plant?.timezone || "America/Mexico_City"); setError(""); }} disabled={!dirty || saving}>
            Descartar
          </button>
          <button type="button" className="tch-btn tch-btn-primary" onClick={save} disabled={!dirty || saving || readOnly}>
            <Icon name="check" size="sm" /> {saving ? "Guardando…" : "Guardar datos"}
          </button>
        </div>
      </div>
      {timezone !== (plant?.timezone || "America/Mexico_City") ? (
        <div className="st-note">Cambiar la zona horaria cambia qué se considera “hoy” para actividades atrasadas, recordatorios y reportes de esta planta.</div>
      ) : null}
      {error ? <div className="st-error">{error}</div> : null}
    </section>
  );
}

function ReminderCard({ form, set, readOnly, dirty }) {
  const [preview, setPreview] = useState(null);
  const [loadingPrev, setLoadingPrev] = useState(true);
  const [sending, setSending] = useState(false);
  const on = Boolean(form.overdueReminderEnabled);

  const loadPreview = useCallback(async () => {
    setLoadingPrev(true);
    try {
      const r = await getOverdueReminderPreview();
      setPreview(r?.preview || null);
    } catch {
      setPreview(null);
    } finally {
      setLoadingPrev(false);
    }
  }, []);

  useEffect(() => {
    loadPreview();
  }, [loadPreview]);

  async function sendNow() {
    if (!window.confirm("Se enviará ahora el recordatorio de atrasadas de hoy a los destinatarios configurados (aunque ya se haya enviado). ¿Continuar?")) return;
    setSending(true);
    try {
      const r = await sendOverdueReminderNow();
      if (!r.overdue) toast.success("No hay actividades atrasadas: no se envió nada");
      else toast.success(`Recordatorio enviado: ${r.sent} aviso${r.sent === 1 ? "" : "s"} en la campana`);
    } catch (e) {
      toast.error(e?.message || "No se pudo enviar");
    } finally {
      setSending(false);
    }
  }

  const p = preview;
  return (
    <section className={`st-card st-reminder ${on ? "is-on" : ""}`}>
      <header className="st-card-head">
        <span className="st-card-icon is-red">
          <Icon name="clock" size="sm" />
        </span>
        <div>
          <h2>Recordatorio diario de atrasadas</h2>
          <p>Cada día, a la hora que elijas, avisa en la campana qué actividades siguen atrasadas. Opcional por planta.</p>
        </div>
        <Switch checked={on} onChange={(v) => set("overdueReminderEnabled", v)} disabled={readOnly} label="Recordatorio diario de atrasadas" />
      </header>

      <div className={`st-reminder-body ${on ? "" : "is-off"}`}>
        <div className="st-reminder-cfg">
          <Row title="Hora del recordatorio" desc="Hora local de la planta. Se envía una vez al día, a partir de esa hora.">
            <select className="st-select" value={form.overdueReminderHour ?? 7} onChange={(e) => set("overdueReminderHour", Number(e.target.value))} disabled={readOnly || !on}>
              {HOURS.map((h) => (
                <option key={h} value={h}>
                  {fmtHour(h)}
                </option>
              ))}
            </select>
          </Row>
          <div className="st-subtitle">¿Quién lo recibe?</div>
          <Row sub title="Técnicos" desc="Cada técnico recibe solo sus atrasadas, con las más atrasadas primero.">
            <Switch checked={form.overdueReminderTechnicians} onChange={(v) => set("overdueReminderTechnicians", v)} disabled={readOnly || !on} label="Técnicos" />
          </Row>
          <Row sub title="Supervisores y administradores" desc="Resumen de la planta: total, en equipo crítico y sin técnico.">
            <Switch checked={form.overdueReminderManagers} onChange={(v) => set("overdueReminderManagers", v)} disabled={readOnly || !on} label="Supervisores y administradores" />
          </Row>
          <Row sub title="Correo a supervisores y administradores" desc="Además de la campana, un correo con las 10 más atrasadas.">
            <Switch checked={form.overdueSummaryEmailEnabled} onChange={(v) => set("overdueSummaryEmailEnabled", v)} disabled={readOnly || !on} label="Correo diario" />
          </Row>
          <Row sub title="No enviar sábado ni domingo" desc="Útil si la planta no trabaja fines de semana.">
            <Switch checked={form.overdueReminderSkipWeekends} onChange={(v) => set("overdueReminderSkipWeekends", v)} disabled={readOnly || !on} label="Sin fines de semana" />
          </Row>
        </div>

        <aside className="st-preview">
          <div className="st-preview-head">
            <b>Lo que saldría hoy</b>
            <button type="button" className="st-link" onClick={loadPreview} disabled={loadingPrev}>
              <Icon name="refresh" size="sm" /> Actualizar
            </button>
          </div>
          {dirty ? <div className="st-note">Tienes cambios sin guardar; la vista previa usa los ajustes guardados.</div> : null}
          {loadingPrev ? (
            <div className="st-muted">Calculando…</div>
          ) : !p ? (
            <div className="st-muted">No se pudo calcular la vista previa.</div>
          ) : !p.overdue ? (
            <div className="st-ok">
              <Icon name="checkCircle" size="sm" /> Hoy no hay actividades atrasadas: no se enviaría nada.
            </div>
          ) : (
            <>
              <div className="st-preview-kpis">
                <span>
                  <b>{p.overdue}</b> atrasadas
                </span>
                <span className={p.critical ? "is-red" : ""}>
                  <b>{p.critical}</b> en equipo crítico
                </span>
                <span className={p.unassigned ? "is-amber" : ""}>
                  <b>{p.unassigned}</b> sin técnico
                </span>
              </div>
              <div className="st-preview-to">
                Para: <b>{p.recipients.technicians}</b> técnico{p.recipients.technicians === 1 ? "" : "s"} · <b>{p.recipients.managers}</b> supervisor/admin
                {p.recipients.email ? " · correo" : ""}
                {!p.enabled ? " (recordatorio apagado)" : ` · a las ${fmtHour(p.hour)}`}
              </div>
              {p.managerMessage ? <div className="st-preview-msg">“{p.managerMessage}”</div> : null}
              <ul className="st-preview-list">
                {p.top.map((i, ix) => (
                  <li key={ix}>
                    <span>
                      {i.name}
                      {i.code ? ` (${i.code})` : ""}
                      {i.critical ? <em>crítico</em> : null}
                    </span>
                    <b>{i.daysLate} d</b>
                  </li>
                ))}
              </ul>
            </>
          )}
          <button type="button" className="tch-btn tch-btn-ghost st-send" onClick={sendNow} disabled={sending || readOnly || !p?.overdue}>
            <Icon name="bell" size="sm" /> {sending ? "Enviando…" : "Enviar ahora"}
          </button>
        </aside>
      </div>
    </section>
  );
}

function AuditTab({ plantId }) {
  const [filters, setFilters] = useState({ model: "", action: "", dateFrom: "", dateTo: "" });
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ logs: [], total: 0, pages: 1 });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [open, setOpen] = useState(null);

  const load = useCallback(async () => {
    if (!plantId) return;
    setLoading(true);
    setError("");
    try {
      const r = await getAuditLog({ ...filters, model: filters.model || undefined, action: filters.action || undefined, dateFrom: filters.dateFrom || undefined, dateTo: filters.dateTo || undefined, page, limit: 25 });
      setData({ logs: r?.logs || [], total: r?.total || 0, pages: r?.pages || 1 });
    } catch (e) {
      setError(e?.message || "No se pudo cargar el historial");
    } finally {
      setLoading(false);
    }
  }, [plantId, filters, page]);

  useEffect(() => {
    load();
  }, [load]);

  const setF = (k, v) => {
    setPage(1);
    setFilters((f) => ({ ...f, [k]: v }));
  };

  return (
    <section className="st-card">
      <div className="st-filters">
        <label className="st-field">
          <span>Qué</span>
          <select value={filters.model} onChange={(e) => setF("model", e.target.value)}>
            <option value="">Todo</option>
            {MODELS.map((m) => (
              <option key={m} value={m}>
                {MODEL_LABEL[m] || m}
              </option>
            ))}
          </select>
        </label>
        <label className="st-field">
          <span>Acción</span>
          <select value={filters.action} onChange={(e) => setF("action", e.target.value)}>
            <option value="">Todas</option>
            {Object.entries(ACTION_LABEL).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label className="st-field">
          <span>Desde</span>
          <input type="date" value={filters.dateFrom} onChange={(e) => setF("dateFrom", e.target.value)} />
        </label>
        <label className="st-field">
          <span>Hasta</span>
          <input type="date" value={filters.dateTo} onChange={(e) => setF("dateTo", e.target.value)} />
        </label>
        <span className="st-muted st-count">{data.total} registro{data.total === 1 ? "" : "s"}</span>
      </div>

      {error ? <div className="st-error">{error}</div> : null}
      {loading && !data.logs.length ? (
        <div className="st-empty">Cargando…</div>
      ) : !data.logs.length ? (
        <div className="st-empty">Sin cambios registrados con estos filtros.</div>
      ) : (
        <div className="st-audit">
          {data.logs.map((log) => {
            const ch = log.changes || {};
            const keys = [...new Set([...Object.keys(ch.before || {}), ...Object.keys(ch.after || {})])];
            const isOpen = open === log.id;
            return (
              <Fragment key={log.id}>
                <button type="button" className={`st-audit-row ${isOpen ? "is-open" : ""}`} onClick={() => setOpen(isOpen ? null : log.id)} aria-expanded={isOpen}>
                  <span className="st-audit-date">{log.createdAt ? new Date(log.createdAt).toLocaleString("es-MX", { dateStyle: "short", timeStyle: "short" }) : "—"}</span>
                  <span className="st-audit-who">{log.user?.name || "Sistema"}</span>
                  <span className={`st-badge a-${String(log.action || "").toLowerCase()}`}>{ACTION_LABEL[log.action] || log.action}</span>
                  <span className="st-audit-what">
                    {MODEL_LABEL[log.model] || log.model}
                    {keys.length ? ` · ${keys.map((k) => LABELS[k] || k).slice(0, 2).join(", ")}${keys.length > 2 ? "…" : ""}` : ""}
                  </span>
                  <Icon name={isOpen ? "chevronDown" : "chevRight"} size="sm" />
                </button>
                {isOpen ? (
                  <div className="st-audit-detail">
                    {keys.length ? (
                      keys.map((k) => (
                        <div key={k}>
                          <span>{LABELS[k] || k}</span>
                          <code>{showVal(ch.before?.[k])}</code>
                          <Icon name="arrowRight" size="sm" />
                          <code>{showVal(ch.after?.[k])}</code>
                        </div>
                      ))
                    ) : (
                      <div className="st-muted">Sin detalle de cambios.</div>
                    )}
                  </div>
                ) : null}
              </Fragment>
            );
          })}
        </div>
      )}

      {data.pages > 1 ? (
        <div className="st-pager">
          <button type="button" className="tch-btn tch-btn-ghost" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            Anterior
          </button>
          <span>
            Página {page} de {data.pages}
          </span>
          <button type="button" className="tch-btn tch-btn-ghost" disabled={page >= data.pages} onClick={() => setPage((p) => p + 1)}>
            Siguiente
          </button>
        </div>
      ) : null}
    </section>
  );
}
