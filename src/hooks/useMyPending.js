// Resumen de "Mis pendientes" (Plan de acción) en todas mis plantas; se recarga al cambiar de planta.
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { usePlant } from "../context/PlantContext";
import { getMyActionSummary } from "../services/actionPlanService";

export default function useMyPending({ enabled = true } = {}) {
  const [data, setData] = useState(null);
  const [version, setVersion] = useState(0);
  const { currentPlantId } = usePlant();
  useEffect(() => {
    const bump = () => setVersion((v) => v + 1);
    window.addEventListener("lubriplan:action-plan-changed", bump);
    return () => window.removeEventListener("lubriplan:action-plan-changed", bump);
  }, []);
  useEffect(() => {
    if (!enabled) return undefined;
    let alive = true;
    getMyActionSummary()
      .then((r) => alive && setData(r))
      .catch(() => alive && setData({ total: 0, overdue: 0, dueSoon: 0, items: [], byPlant: [], error: true }));
    return () => {
      alive = false;
    };
  }, [currentPlantId, enabled, version]);
  return data;
}

/** Abre el Plan de acción en "Mis pendientes" de la planta indicada (cambia de planta si hace falta). */
export function useOpenMyPending() {
  const navigate = useNavigate();
  const { currentPlantId, setPlant } = usePlant();
  return async (plantId, itemId = null) => {
    if (plantId && String(plantId) !== String(currentPlantId) && setPlant) await setPlant(plantId);
    navigate(`/action-plan?scope=mine${itemId ? `&item=${itemId}` : ""}`);
  };
}
