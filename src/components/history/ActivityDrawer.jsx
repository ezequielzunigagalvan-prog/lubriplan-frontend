// src/components/history/ActivityDrawer.jsx
// Detalle imprimible de una actividad.
import { useEffect } from "react";
import { Icon } from "../ui/lpIcons";
import { API_ASSETS_URL } from "../../services/api";
import { KIND_LABEL, fmtQty, fmtDateTime, delayInfo, activityTitle, quantityText } from "../../utils/history";
import ConditionBadge from "./ConditionBadge";

const imgUrl = (raw) => {
  if (!raw) return "";
  const s = String(raw);
  if (/^https?:\/\//.test(s)) return s;
  return s.startsWith("/") ? `${API_ASSETS_URL}${s}` : s;
};

export default function ActivityDrawer({ ex, onClose, plantName }) {
  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  const route = ex.route || null;
  const eq = ex.equipment || route?.equipment || {};
  const move = Array.isArray(ex.lubricantMovements) ? ex.lubricantMovements[0] || null : null;
  const lub = route?.lubricant || move?.lubricant || null;
  const delay = delayInfo(ex.delayDays);
  const evidence = imgUrl(ex.evidenceImage);
  const reference = imgUrl(route?.imageUrl);
  const qty = quantityText(ex);
  // Lo realmente descontado es el movimiento de inventario (en la unidad del lubricante).
  const deducted = move
    ? `${fmtQty(move.quantity)} ${move.lubricant?.unit || ""}`
    : ex.usedConvertedQuantity != null
    ? `${fmtQty(ex.usedConvertedQuantity)} ${ex.usedConvertedUnit || ""}`
    : null;
  const instructions = route?.instructions || ex.manualInstructions;

  return (
    <div className="inv-drawer-overlay tch-overlay hst-print-root" style={{ display: "flex", placeItems: "initial", padding: 0 }} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <aside className="inv-drawer hst-drawer" role="dialog" aria-modal="true" aria-labelledby="hst-drawer-title">
        <div className="inv-drawer-head">
          <div style={{ minWidth: 0 }}>
            <div className="tch-kicker">
              Registro de actividad · Folio #{ex.id}
              {plantName ? ` · ${plantName}` : ""}
            </div>
            <h2 id="hst-drawer-title" className="tch-modal-title" style={{ wordBreak: "break-word" }}>{activityTitle(ex)}</h2>
            <div className="hst-drawer-badges">
              <ConditionBadge value={ex.condition} />
              <span className="hst-kind">{KIND_LABEL[ex.kind] || "Actividad"}</span>
              {delay ? <span className={`hst-delay ${delay.cls}`}>{delay.label}</span> : null}
            </div>
          </div>
          <div className="hst-drawer-actions">
            <button type="button" className="tch-icon-btn" onClick={() => window.print()} aria-label="Imprimir registro" title="Imprimir registro">
              <Icon name="doc" size="sm" />
            </button>
            <button type="button" className="tch-icon-btn" onClick={onClose} aria-label="Cerrar">
              <Icon name="close" size="sm" />
            </button>
          </div>
        </div>

        <div className="inv-drawer-body">
          <section className="hst-sec">
            <h3>Ejecución</h3>
            <dl className="eq-dl">
              <dt>Ejecutada</dt>
              <dd>{fmtDateTime(ex.executedAt)}</dd>
              <dt>Programada</dt>
              <dd>{fmtDateTime(ex.scheduledAt, false)}</dd>
              <dt>Técnico</dt>
              <dd>{ex.technician?.name ? `${ex.technician.name}${ex.technician.code ? ` · ${ex.technician.code}` : ""}` : "—"}</dd>
            </dl>
          </section>

          <section className="hst-sec">
            <h3>Equipo</h3>
            <dl className="eq-dl">
              <dt>Equipo</dt>
              <dd>{eq.name || "—"}</dd>
              <dt>Código</dt>
              <dd>{eq.code || "—"}</dd>
              <dt>Área</dt>
              <dd>{eq.area?.name || "—"}</dd>
              <dt>Ubicación</dt>
              <dd>{eq.location || "—"}</dd>
            </dl>
            {ex.attended?.length > 1 ? (
              <div className="hst-attended">
                <strong>Equipos atendidos ({ex.attended.length})</strong>
                <ul>
                  {ex.attended.map((e) => (
                    <li key={e.id}>
                      {e.name}
                      {e.code ? ` · ${e.code}` : ""}
                      {e.note ? <em> — {e.note}</em> : null}
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </section>

          <section className="hst-sec">
            <h3>Consumo de lubricante</h3>
            <dl className="eq-dl">
              <dt>Lubricante</dt>
              <dd>{lub ? `${lub.name}${lub.code ? ` · ${lub.code}` : ""}` : route?.lubricantName || route?.lubricantType || "—"}</dd>
              <dt>Cantidad registrada</dt>
              <dd>{qty ? `${qty}${route?.points > 1 ? ` por punto × ${route.points} puntos` : ""}` : "—"}</dd>
              <dt>Descontado del inventario</dt>
              <dd>{deducted || "—"}</dd>
              {move?.stockBefore != null && move?.stockAfter != null ? (
                <>
                  <dt>Stock</dt>
                  <dd>
                    {fmtQty(move.stockBefore)} → {fmtQty(move.stockAfter)} {move.lubricant?.unit || ""}
                  </dd>
                </>
              ) : null}
              {route?.method ? (
                <>
                  <dt>Método</dt>
                  <dd>{route.method}</dd>
                </>
              ) : null}
            </dl>
          </section>

          <section className="hst-sec">
            <h3>Observaciones del técnico</h3>
            <p className={`hst-text${ex.observations ? "" : " is-empty"}`}>{ex.observations || "Sin observaciones."}</p>
          </section>

          {instructions ? (
            <section className="hst-sec">
              <h3>Instrucciones</h3>
              <p className="hst-text">{instructions}</p>
            </section>
          ) : null}

          <section className="hst-sec">
            <h3>Evidencia fotográfica</h3>
            {evidence ? (
              <a href={evidence} target="_blank" rel="noreferrer" className="hst-photo" title="Abrir en tamaño completo">
                <img src={evidence} alt="Evidencia de la actividad" onError={(e) => { e.currentTarget.parentElement.style.display = "none"; }} />
              </a>
            ) : (
              <p className="hst-text is-empty">Sin evidencia cargada.</p>
            )}
            {ex.evidenceNote ? <p className="hst-text">{ex.evidenceNote}</p> : null}
          </section>

          {reference ? (
            <section className="hst-sec hst-noprint">
              <h3>Referencia del punto</h3>
              <img className="hst-ref" src={reference} alt="Referencia del punto de lubricación" onError={(e) => { e.currentTarget.style.display = "none"; }} />
            </section>
          ) : null}
        </div>
      </aside>
    </div>
  );
}
