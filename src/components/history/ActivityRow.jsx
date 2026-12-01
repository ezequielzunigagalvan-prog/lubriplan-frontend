// src/components/history/ActivityRow.jsx
// Renglón de una actividad completada.
import { Icon } from "../ui/lpIcons";
import { conditionInfo, KIND_LABEL, fmtDateTime, delayInfo, activityTitle, quantityText, deductedText } from "../../utils/history";
import ConditionBadge from "./ConditionBadge";

export default function ActivityRow({ ex, onOpen }) {
  const eq = ex.equipment || ex.route?.equipment || {};
  const qty = quantityText(ex) || deductedText(ex);
  const delay = delayInfo(ex.delayDays);
  const cond = conditionInfo(ex.condition);
  return (
    <button type="button" className={`hst-row hst-act ${cond.cls}`} onClick={onOpen}>
      <div className="hst-when">
        <span className="hst-folio">#{ex.id}</span>
        <span className="hst-date">{fmtDateTime(ex.executedAt)}</span>
      </div>
      <div className="hst-main">
        <div className="hst-title">{activityTitle(ex)}</div>
        <div className="hst-meta">
          <span><Icon name="equipment" size="sm" /> {eq.name || "Sin equipo"}{eq.code ? ` · ${eq.code}` : ""}{ex.attended?.length > 1 ? ` +${ex.attended.length - 1} equipo${ex.attended.length > 2 ? "s" : ""}` : ""}</span>
          <span className="hst-kind">{KIND_LABEL[ex.kind] || "Actividad"}</span>
        </div>
      </div>
      <div className="hst-cell">
        <span className="hst-cell-label">Técnico</span>
        <span className="hst-cell-value">{ex.technician?.name || "—"}</span>
      </div>
      <div className="hst-cell">
        <span className="hst-cell-label">Consumo</span>
        <span className="hst-cell-value">{qty || "—"}</span>
      </div>
      <div className="hst-badges">
        <ConditionBadge value={ex.condition} />
        {delay ? <span className={`hst-delay ${delay.cls}`}>{delay.label}</span> : null}
        {ex.evidenceImage ? (
          <span className="hst-ev" title="Con evidencia fotográfica"><Icon name="camera" size="sm" /></span>
        ) : null}
        {ex.observations ? (
          <span className="hst-ev" title="Con observaciones"><Icon name="doc" size="sm" /></span>
        ) : null}
      </div>
    </button>
  );
}
