// src/components/history/ConditionBadge.jsx
// Condición registrada en la actividad.
import { conditionInfo } from "../../utils/history";

export default function ConditionBadge({ value }) {
  const c = conditionInfo(value);
  return <span className={`eq-crit ${c.cls}`}>{c.label}</span>;
}
