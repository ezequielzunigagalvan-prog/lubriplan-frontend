// src/components/actionPlan/ActionItemForm.jsx
// Alta de un pendiente. El admin elige responsable; el supervisor queda como responsable.
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Icon } from "../ui/lpIcons";
import { createActionItem, getActionAssignees } from "../../services/actionPlanService";
import { getEquipment } from "../../services/equipmentService";
import { CATEGORY, CATEGORY_ORDER, PRIORITY, todayYmd } from "./actionPlanUi";

const addDays = (ymd, n) => {
  const [y, m, d] = ymd.split("-").map(Number);
  const dt = new Date(y, m - 1, d + n);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}-${String(dt.getDate()).padStart(2, "0")}`;
};

const NO_ASSIGNEES = [];

// plants: plantas que se pueden elegir (además de "General"); currentPlantId: la planta actual (equipos).
export default function ActionItemForm({ category, admin, assignees = NO_ASSIGNEES, currentUser, onClose, onSaved, plants = null, currentPlantId = null, defaultPlantId = null }) {
  const today = todayYmd();
  const choosePlant = Array.isArray(plants);
  const [plantSel, setPlantSel] = useState(String(defaultPlantId ?? currentPlantId ?? "general"));
  const [ownerOptions, setOwnerOptions] = useState(assignees);
  const isGeneral = plantSel === "general";
  const sameAsCurrent = !choosePlant || String(plantSel) === String(currentPlantId);
  const [form, setForm] = useState({
    category,
    title: "",
    description: "",
    priority: "MEDIUM",
    dueDate: addDays(today, 7),
    ownerUserId: admin ? "" : String(currentUser?.id || ""),
    equipmentId: "",
  });
  const [equipments, setEquipments] = useState([]);

  // Responsables posibles según la planta elegida (o de toda la organización si es General)
  useEffect(() => {
    if (!admin || !choosePlant) {
      setOwnerOptions(assignees);
      return;
    }
    let alive = true;
    getActionAssignees(plantSel)
      .then((r) => {
        if (!alive) return;
        const list = r?.items || [];
        setOwnerOptions(list);
        setForm((f) => (list.some((u) => String(u.id) === String(f.ownerUserId)) ? f : { ...f, ownerUserId: "" }));
      })
      .catch(() => alive && setOwnerOptions([]));
    return () => {
      alive = false;
    };
  }, [admin, choosePlant, plantSel, assignees]);
  const [saving, setSaving] = useState(false);
  const sending = useRef(false); // evita doble alta con doble clic rápido
  const [error, setError] = useState("");

  useEffect(() => {
    getEquipment()
      .then((r) => setEquipments(Array.isArray(r?.items) ? r.items : Array.isArray(r) ? r : []))
      .catch(() => setEquipments([]));
  }, []);

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && !saving && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [saving, onClose]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const cat = CATEGORY[form.category];

  const save = async (e) => {
    e.preventDefault();
    if (saving || sending.current) return;
    sending.current = true;
    setSaving(true);
    setError("");
    try {
      const r = await createActionItem({
        ...form,
        ownerUserId: admin ? Number(form.ownerUserId) || null : undefined,
        equipmentId: form.equipmentId && sameAsCurrent && !isGeneral ? Number(form.equipmentId) : null,
        ...(choosePlant ? { plantId: isGeneral ? "general" : Number(plantSel) } : {}),
      });
      window.dispatchEvent(new Event("lubriplan:action-plan-changed"));
      toast.success("Pendiente agregado");
      onSaved?.(r?.item);
    } catch (err) {
      setError(err?.message || "No se pudo guardar");
    } finally {
      sending.current = false;
      setSaving(false);
    }
  };

  return (
    <div className="ap-overlay" onMouseDown={(e) => e.target === e.currentTarget && !saving && onClose()}>
      <form className="ap-modal" onSubmit={save} style={{ "--cat": cat.color }}>
        <div className="ap-modal-head">
          <div>
            <div className="ap-kicker">NUEVO PENDIENTE</div>
            <div className="ap-modal-title">Agregar pendiente</div>
          </div>
          <button type="button" className="ap-x" onClick={onClose} disabled={saving} aria-label="Cerrar">
            <Icon name="close" />
          </button>
        </div>
        <div className="ap-modal-body">
          {choosePlant ? (
            <label className="ap-label">
              Planta *
              <select className="ap-input" value={plantSel} onChange={(e) => setPlantSel(e.target.value)}>
                {plants.map((p) => (
                  <option key={p.id} value={String(p.id)}>
                    {p.name}
                  </option>
                ))}
                <option value="general">General (no pertenece a una planta)</option>
              </select>
              {isGeneral ? <small className="ap-hint">Lo ven solo el responsable y tú. Útil para pendientes de varias plantas o de la organización.</small> : null}
            </label>
          ) : null}
          <div className="ap-label">Grupo</div>
          <div className="ap-cats">
            {CATEGORY_ORDER.map((k) => (
              <button
                key={k}
                type="button"
                className={`ap-cat ${form.category === k ? "is-on" : ""}`}
                style={{ "--cat": CATEGORY[k].color }}
                onClick={() => setForm((f) => ({ ...f, category: k }))}
              >
                <Icon name={CATEGORY[k].icon} size="sm" /> {CATEGORY[k].label}
              </button>
            ))}
          </div>

          <label className="ap-label">
            Pendiente *
            <input className="ap-input" value={form.title} onChange={set("title")} placeholder="Ej. Instalar guardas en el transportador 3" autoFocus maxLength={160} />
          </label>
          <label className="ap-label">
            Descripción
            <textarea className="ap-input" rows={3} value={form.description} onChange={set("description")} placeholder="Qué se debe hacer y cómo se considera terminado" />
          </label>

          <div className="ap-row">
            <label className="ap-label">
              Fecha de ejecución *
              <input className="ap-input" type="date" min={today} value={form.dueDate} onChange={set("dueDate")} />
            </label>
            <label className="ap-label">
              Prioridad
              <select className="ap-input" value={form.priority} onChange={set("priority")}>
                {Object.entries(PRIORITY).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <div className="ap-chips">
            {[
              ["Mañana", 1],
              ["En 1 semana", 7],
              ["En 15 días", 15],
              ["En 1 mes", 30],
            ].map(([l, n]) => (
              <button key={l} type="button" className={`ap-chip ${form.dueDate === addDays(today, n) ? "is-on" : ""}`} onClick={() => setForm((f) => ({ ...f, dueDate: addDays(today, n) }))}>
                {l}
              </button>
            ))}
          </div>

          <div className="ap-row">
            <label className="ap-label">
              Responsable *
              {admin ? (
                <select className="ap-input" value={form.ownerUserId} onChange={set("ownerUserId")}>
                  <option value="">Elegir supervisor o administrador</option>
                  {ownerOptions.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.name} · {u.role === "ADMIN" ? "Administrador" : "Supervisor"}
                    </option>
                  ))}
                </select>
              ) : (
                <input className="ap-input" value={`${currentUser?.name || "Yo"} (tú)`} disabled />
              )}
            </label>
            <label className="ap-label">
              Equipo (opcional)
              <select className="ap-input" value={sameAsCurrent && !isGeneral ? form.equipmentId : ""} onChange={set("equipmentId")} disabled={!sameAsCurrent || isGeneral} title={isGeneral ? "Un pendiente general no lleva equipo" : !sameAsCurrent ? "Para ligar un equipo, crea el pendiente desde esa planta" : undefined}>
                <option value="">Sin equipo</option>
                {equipments.map((eq) => (
                  <option key={eq.id} value={eq.id}>
                    {eq.name}
                    {eq.code ? ` · ${eq.code}` : ""}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {error ? <div className="ap-error">{error}</div> : null}
        </div>
        <div className="ap-modal-foot">
          <button type="button" className="ap-btn" onClick={onClose} disabled={saving}>
            Cancelar
          </button>
          <button type="submit" className="ap-btn is-primary" disabled={saving}>
            <Icon name="plus" size="sm" /> {saving ? "Guardando…" : "Agregar pendiente"}
          </button>
        </div>
      </form>
    </div>
  );
}
