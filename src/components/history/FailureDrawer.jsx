// src/components/history/FailureDrawer.jsx
// Detalle de un reporte de condición en el Historial.
import { useEffect } from "react";
import { Icon } from "../ui/lpIcons";
import { API_ASSETS_URL } from "../../services/api";
import { CATEGORY_LABEL } from "../../utils/analysis";
import { conditionInfo, fmtDateTime, reportStatusInfo } from "../../utils/history";

const imgUrl = (raw) => {
  const s = String(raw || "");
  return s.startsWith("/") ? `${API_ASSETS_URL}${s}` : s;
};

export default function FailureDrawer({ f, onClose, onOpenActivity, onOpenEquipment }) {
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  const c = conditionInfo(f.condition);
  const st = reportStatusInfo(f.status);
  return (
    <div className="inv-drawer-overlay tch-overlay hst-print-root" style={{ display: "flex", placeItems: "initial", padding: 0 }} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <aside className="inv-drawer hst-drawer" role="dialog" aria-modal="true" aria-labelledby="hst-fail-title">
        <div className="inv-drawer-head">
          <div style={{ minWidth: 0 }}>
            <div className="tch-kicker">Reporte de condición · #{f.id}</div>
            <h2 id="hst-fail-title" className="tch-modal-title">{CATEGORY_LABEL[f.category] || "Falla reportada"}</h2>
            <div className="hst-drawer-badges">
              <span className={`eq-crit ${c.cls}`}>{c.label}</span>
              <span className={`hst-delay ${st.cls}`}>{st.label}</span>
            </div>
          </div>
          <div className="hst-drawer-actions">
            <button type="button" className="tch-icon-btn" onClick={() => window.print()} aria-label="Imprimir reporte" title="Imprimir reporte">
              <Icon name="doc" size="sm" />
            </button>
            <button type="button" className="tch-icon-btn" onClick={onClose} aria-label="Cerrar">
              <Icon name="close" size="sm" />
            </button>
          </div>
        </div>
        <div className="inv-drawer-body">
          <section className="hst-sec">
            <h3>Detección</h3>
            <dl className="eq-dl">
              <dt>Fecha</dt>
              <dd>{fmtDateTime(f.at, false)}</dd>
              <dt>Reportó</dt>
              <dd>{f.by || "—"}</dd>
              {f.equipment ? (
                <>
                  <dt>Equipo</dt>
                  <dd>
                    {onOpenEquipment ? (
                      <button type="button" className="hst-namebtn" onClick={() => onOpenEquipment(f.equipment.id)}>{f.equipment.name}</button>
                    ) : (
                      f.equipment.name
                    )}
                  </dd>
                  <dt>Área</dt>
                  <dd>{f.equipment.area?.name || "—"}</dd>
                </>
              ) : null}
            </dl>
          </section>
          <section className="hst-sec">
            <h3>Descripción</h3>
            <p className={`hst-text${f.text ? "" : " is-empty"}`}>{f.text || "Sin descripción."}</p>
          </section>
          <section className="hst-sec">
            <h3>Solución</h3>
            <dl className="eq-dl">
              <dt>Resuelto</dt>
              <dd>{f.resolvedAt ? fmtDateTime(f.resolvedAt) : "—"}</dd>
              <dt>Tiempo</dt>
              <dd>{f.resolutionDays == null ? "—" : f.resolutionDays === 0 ? "El mismo día" : `${f.resolutionDays} día${f.resolutionDays === 1 ? "" : "s"}`}</dd>
              <dt>Correctivo</dt>
              <dd>
                {f.correctiveExecutionId ? (
                  f.correctiveStatus === "COMPLETED" ? (
                    <button type="button" className="hst-namebtn" onClick={() => onOpenActivity(f.correctiveExecutionId)}>Actividad #{f.correctiveExecutionId}</button>
                  ) : (
                    `Actividad #${f.correctiveExecutionId} (pendiente)`
                  )
                ) : (
                  "—"
                )}
              </dd>
            </dl>
            {f.correctiveNotes ? <p className="hst-text">{f.correctiveNotes}</p> : null}
          </section>
          <section className="hst-sec">
            <h3>Evidencia fotográfica</h3>
            {f.evidenceImage ? (
              <a href={imgUrl(f.evidenceImage)} target="_blank" rel="noreferrer" className="hst-photo">
                <img src={imgUrl(f.evidenceImage)} alt="Evidencia del reporte" onError={(e) => { e.currentTarget.parentElement.style.display = "none"; }} />
              </a>
            ) : (
              <p className="hst-text is-empty">Sin evidencia cargada.</p>
            )}
          </section>
        </div>
      </aside>
    </div>
  );
}
