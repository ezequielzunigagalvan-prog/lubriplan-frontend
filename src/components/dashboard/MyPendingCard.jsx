// Acceso rápido "Mis pendientes" (Plan de acción) para administradores y supervisores.
// Agrupado por planta: cada grupo dice de qué planta es y qué se abre al tocarlo.
import { Icon } from "../ui/lpIcons";
import { usePlant } from "../../context/PlantContext";
import useMyPending, { useOpenMyPending } from "../../hooks/useMyPending";
import { CATEGORY } from "../actionPlan/actionPlanUi";
import "./MyPendingCard.css";

const PER_PLANT = 4;

const dueText = (i) =>
  i.overdue
    ? `Vencido hace ${Math.abs(i.daysLeft)} día${Math.abs(i.daysLeft) === 1 ? "" : "s"}`
    : i.daysLeft === 0
    ? "Vence hoy"
    : `Vence en ${i.daysLeft} día${i.daysLeft === 1 ? "" : "s"}`;

export default function MyPendingCard({ plantId = null, data: given = null }) {
  const own = useMyPending({ enabled: !given });
  const data = given || own;
  const openIn = useOpenMyPending();
  const { currentPlantId } = usePlant();

  // Solo una planta (dashboard de planta) o todas (panel multiplanta)
  const plants = (data?.byPlant || []).filter((p) => !plantId || String(p.plantId) === String(plantId));
  const items = (data?.items || []).filter((i) => !plantId || String(i.plantId) === String(plantId));
  const totals = plantId
    ? plants.reduce((s, p) => ({ total: s.total + p.open, overdue: s.overdue + p.overdue, dueSoon: s.dueSoon + (p.dueSoon || 0) }), { total: 0, overdue: 0, dueSoon: 0 })
    : { total: data?.total ?? 0, overdue: data?.overdue ?? 0, dueSoon: data?.dueSoon ?? 0 };

  return (
    <section className={`mpc ${totals.overdue ? "is-alert" : ""}`} aria-label="Mis pendientes">
      <header className="mpc-head">
        <div className="mpc-title">
          <span className="mpc-icon">
            <Icon name="doc" />
          </span>
          <div>
            <b>Mis pendientes</b>
            <small>{plantId ? "Plan de acción de esta planta" : `Plan de acción · ${plants.length} planta${plants.length === 1 ? "" : "s"} con pendientes`}</small>
          </div>
        </div>
        <div className="mpc-stats">
          <span className={totals.overdue ? "is-red" : ""}>
            <b>{data ? totals.overdue : "—"}</b> vencidos
          </span>
          <span className={totals.dueSoon ? "is-amber" : ""}>
            <b>{data ? totals.dueSoon : "—"}</b> esta semana
          </span>
          <span>
            <b>{data ? totals.total : "—"}</b> abiertos
          </span>
        </div>
      </header>

      {!data ? (
        <div className="mpc-empty">Cargando…</div>
      ) : !items.length ? (
        <div className="mpc-empty">
          <Icon name="checkCircle" size="sm" /> {data.error ? "No se pudieron cargar tus pendientes." : "No tienes pendientes abiertos."}
        </div>
      ) : (
        <div className="mpc-groups">
          {plants.map((p) => {
            const list = items.filter((i) => String(i.plantId) === String(p.plantId));
            const rest = p.open - Math.min(PER_PLANT, list.length);
            const isCurrent = String(p.plantId) === String(currentPlantId);
            return (
              <div key={p.plantId} className={`mpc-group ${p.overdue ? "is-alert" : ""}`}>
                <div className="mpc-group-head">
                  <span className="mpc-plant">
                    <Icon name="building" size="sm" /> {p.name}
                    {isCurrent && !plantId ? <em>planta actual</em> : null}
                  </span>
                  <span className="mpc-group-count">
                    {p.overdue ? <b className="is-red">{p.overdue} vencido{p.overdue === 1 ? "" : "s"}</b> : null}
                    {p.open} abierto{p.open === 1 ? "" : "s"}
                  </span>
                  <button type="button" className="mpc-btn" onClick={() => openIn(p.plantId)} title={`Abrir Mis pendientes en ${p.name}`}>
                    Abrir en {plantId ? "Plan de acción" : p.name} <Icon name="chevRight" size="sm" />
                  </button>
                </div>
                <ul className="mpc-list">
                  {list.slice(0, PER_PLANT).map((i) => {
                    const cat = CATEGORY[i.category] || { label: i.category, color: "#64748b" };
                    return (
                      <li key={i.id}>
                        <button
                          type="button"
                          className={`mpc-item ${i.overdue ? "is-overdue" : ""}`}
                          onClick={() => openIn(i.plantId, i.id)}
                          style={{ "--cat": cat.color }}
                          title={`Abrir “${i.title}” en ${p.name}`}
                        >
                          <span className="mpc-item-main">
                            <b>{i.title}</b>
                            <small>{cat.label}</small>
                          </span>
                          <span className="mpc-item-side">
                            <span className={`mpc-due ${i.overdue ? "is-red" : i.daysLeft <= 2 ? "is-amber" : ""}`}>{dueText(i)}</span>
                            <span className="mpc-bar" aria-label={`Avance ${i.progress}%`}>
                              <span style={{ width: `${i.progress}%` }} />
                            </span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
                {rest > 0 ? (
                  <button type="button" className="mpc-more" onClick={() => openIn(p.plantId)}>
                    +{rest} más en {p.name}
                  </button>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
