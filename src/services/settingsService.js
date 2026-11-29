// src/services/settingsService.js
import { httpGet, httpPatch, httpPost } from "./http";

// GET /api/settings
export async function getSettings() {
  return httpGet("/settings");
}

// PATCH /api/settings (ADMIN)
export async function updateSettings(payload) {
  return httpPatch("/settings", payload);
}
// Recordatorio diario de atrasadas (ADMIN)
export async function getOverdueReminderPreview() {
  return httpGet("/settings/overdue-reminder/preview");
}

export async function sendOverdueReminderNow() {
  return httpPost("/settings/overdue-reminder/send", {});
}

// Datos de la planta actual (ADMIN): nombre y zona horaria
export async function updatePlantInfo(plantId, { name, timezone }) {
  return httpPatch(`/plants/${plantId}`, { name, timezone });
}
