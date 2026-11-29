// src/layouts/MainLayout.jsx
import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { useEffect, useMemo, useRef, useState } from "react";
import useDashboardAlerts from "../hooks/useDashboardAlerts";
import { useAuth } from "../context/AuthContext";
import useNotifications from "../hooks/useNotifications";
import { notifMeta as notifTypeMeta, relativeTime, cleanText } from "../utils/notifications";
import useRealtimeAlerts from "../hooks/useRealtimeAlerts";
import { preventiveOrdersService } from "../services/preventiveOrdersService";
import { Icon } from "../components/ui/lpIcons";
import PlantSwitcher from "../components/plants/PlantSwitcher";
import lubriPlanMark from "../assets/lubriplan-menu-icon.png";
import { usePlant } from "../context/PlantContext";
import useInstallPrompt from "../hooks/useInstallPrompt";
import { useTheme } from "../context/ThemeContext";
import ThemeToggle from "../components/ThemeToggle";
import ChatWidget from "../components/chat/ChatWidget";
import { useMaintenanceAccess } from "../modules/maintenance/hooks/useMaintenanceAccess";

const EXEC_DISPLAY_FONT = 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
const EXEC_TEXT_FONT = 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

export default function MainLayout({ children }) {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { currentPlant, currentPlantId } = usePlant();

  const { theme } = useTheme();
  const isDark = theme === "dark";

  const role = String(user?.role || "TECHNICIAN").toUpperCase();
  const displayName = String(user?.name || "?").trim();
  const roleText = roleLabel(role);
  const showRoleText = displayName.localeCompare(roleText, "es", { sensitivity: "base" }) !== 0;
  const canSeeAlerts = role === "ADMIN" || role === "SUPERVISOR";

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { canInstall, isInstalled, promptInstall } = useInstallPrompt();
  const [isOnline, setIsOnline] = useState(() =>
    typeof navigator === "undefined" ? true : navigator.onLine
  );
  const [isMobile, setIsMobile] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth <= 820 : false
  );

  const month = useMemo(() => {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    return `${y}-${m}`;
  }, []);

  const onLogout = () => {
    logout();
  };

  useEffect(() => {
    setMobileMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    const onResize = () => {
      const mobile = window.innerWidth <= 820;
      setIsMobile(mobile);

      if (!mobile) {
        setMobileMenuOpen(false);
      }
    };

    onResize();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return undefined;

    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  const {
    items,
    unreadCount,
    loading: notifLoading,
    error: notifError,
    refresh: refreshNotif,
    refreshSoon: refreshNotifSoon,
    markRead,
    markAllRead,
  } = useNotifications({ enabled: true, limit: 10 });

  useRealtimeAlerts({ enabled: true });

  useEffect(() => {
    const onSSE = (e) => {
      const { eventName, payload } = e.detail || {};
      if (!eventName) return;

      const payloadPlantId = payload?.plantId != null ? String(payload.plantId) : "";
      const activePlantId = currentPlantId != null ? String(currentPlantId) : "";
      const samePlant = !payloadPlantId || !activePlantId || payloadPlantId === activePlantId;
      if (!samePlant) return;

      if (
        eventName === "notification.created" ||
        eventName === "execution.critical" ||
        eventName === "condition-report.created" ||
        eventName === "condition-report.corrective-scheduled" ||
        eventName === "condition-report.dismissed" ||
        eventName === "condition-report.resolved" ||
        eventName === "inventory.low-stock"
      ) {
        (refreshNotifSoon || refreshNotif)?.();
      }
    };

    window.addEventListener("lubriplan:sse", onSSE);
    return () => window.removeEventListener("lubriplan:sse", onSSE);
  }, [currentPlantId, refreshNotif, refreshNotifSoon]);

  const [openNotif, setOpenNotif] = useState(false);
  const [bellPulse, setBellPulse] = useState(false);
  const notifRef = useRef(null);
  const prevUnreadRef = useRef(Number(unreadCount || 0));

  const [olpCount, setOlpCount] = useState(0);
  const [olpPulse, setOlpPulse] = useState(false);
  const prevOlpRef = useRef(0);

  useEffect(() => {
    const nextUnread = Number(unreadCount || 0);
    const prevUnread = Number(prevUnreadRef.current || 0);

    if (nextUnread > 0 && nextUnread > prevUnread) {
      setBellPulse(true);
      const timer = window.setTimeout(() => setBellPulse(false), 1800);
      prevUnreadRef.current = nextUnread;
      return () => window.clearTimeout(timer);
    }

    if (nextUnread === 0) setBellPulse(false);
    prevUnreadRef.current = nextUnread;
  }, [unreadCount]);

  useEffect(() => {
    const onDoc = (ev) => {
      if (!notifRef.current) return;
      if (!notifRef.current.contains(ev.target)) setOpenNotif(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  useEffect(() => {
    if (typeof window === "undefined") return undefined;

    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);

    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, []);

  // Cargar OLP pendientes para el badge del técnico
  useEffect(() => {
    const loadOlpCount = async () => {
      try {
        const data = await preventiveOrdersService.list({ status: "OPEN,IN_PROGRESS", limit: 100 });
        const count = (data.data || []).length;

        const nextOlp = Number(count || 0);
        const prevOlp = Number(prevOlpRef.current || 0);

        if (nextOlp > 0 && nextOlp > prevOlp) {
          setOlpPulse(true);
          const timer = window.setTimeout(() => setOlpPulse(false), 1800);
          prevOlpRef.current = nextOlp;
          setOlpCount(count);
          return () => window.clearTimeout(timer);
        }

        if (nextOlp === 0) setOlpPulse(false);
        prevOlpRef.current = nextOlp;
        setOlpCount(count);
      } catch (err) {
        console.error("Error loading OLP count:", err);
      }
    };

    if (currentPlantId) {
      loadOlpCount();
    }
  }, [currentPlantId]);

  const { alerts: rawAlerts } = useDashboardAlerts({
    month,
    enabled: canSeeAlerts,
  });

  const alerts = canSeeAlerts ? rawAlerts || {} : {};

  const { hasAccess: canSeeMaintenance } = useMaintenanceAccess();

  const can = {
    dashboard: true,
    equipments: true,
    routes: true,
    activities: true,
    history: true,

    technicians: role === "ADMIN" || role === "SUPERVISOR",
    inventory: role === "ADMIN" || role === "SUPERVISOR",
    analysis: role === "ADMIN" || role === "SUPERVISOR",
    export: role === "ADMIN" || role === "SUPERVISOR",
    reports: role === "ADMIN" || role === "SUPERVISOR",
    actionPlan: role === "ADMIN" || role === "SUPERVISOR",
    technicalAssistant: true,
    preventiveOrders: true,

    users: role === "ADMIN",
    links: role === "ADMIN",

    settings: role === "ADMIN",
    notifications: true,
  };

  // Admin y supervisor: en el panel multiplanta (/dashboard) el menú solo muestra el panel;
  // los módulos aparecen al entrar a una planta (todo lo demás trabaja sobre una planta).
  const isManager = role === "ADMIN" || role === "SUPERVISOR";
  const multiView = isManager && (pathname === "/dashboard" || pathname === "/dashboard/");
  if (multiView) for (const k of Object.keys(can)) can[k] = false;

  const isActive = (path) => {
    if (path === "/") return pathname === "/";
    // /dashboard (todas las plantas) y /dashboard/planta son entradas distintas en el menú
    if (path === "/dashboard" && isManager) return pathname === "/dashboard";
    return pathname === path || pathname.startsWith(`${path}/`);
  };

  const navLinkStyle = (path) => ({
    ...sideItem,
    color: isDark ? "#e2e8f0" : sideItem.color,
    ...(isActive(path) ? sideItemActive : null),
  });

  const navIconStyle = (path) => ({
    ...sideIcon,
    ...(isActive(path) ? sideIconActive : null),
  });

  return (
    <div className="lpExecRoot" style={app}>
      <style>{`
        .lpExecRoot {
          font-family: ${EXEC_TEXT_FONT};
          color: #0f172a;
        }

        .lpExecRoot button,
        .lpExecRoot input,
        .lpExecRoot select,
        .lpExecRoot textarea {
          font: inherit;
        }

        .lpExecRoot h1,
        .lpExecRoot h2,
        .lpExecRoot h3,
        .lpExecRoot h4,
        .lpExecRoot h5,
        .lpExecRoot h6,
        .lpExecRoot .lpExecDisplay {
          font-family: ${EXEC_DISPLAY_FONT};
          letter-spacing: -0.02em;
        }

        .lpSideLink {
          transition: transform 140ms ease, box-shadow 140ms ease, background 140ms ease, border-color 140ms ease;
        }

        .lpSideLink:not([data-active="true"]):hover {
          transform: translateY(-1px);
          box-shadow: 0 14px 30px rgba(2,6,23,0.08);
          background: rgba(248,250,252,0.92);
          border-color: rgba(226,232,240,0.95);
        }

        .lpLogoutBtn {
          transition: background 140ms ease, box-shadow 140ms ease, transform 100ms ease, border-color 140ms ease;
        }
        .lpLogoutBtn:hover {
          background: rgba(255,241,242,0.90);
          border-color: rgba(252,165,165,0.60);
          color: #991b1b;
          box-shadow: 0 8px 18px rgba(239,68,68,0.08);
        }
        .lpLogoutBtn:active {
          transform: scale(0.97);
        }

        .lpNotifDrop {
          animation: lpPop 200ms ease both;
        }

        .lpBellBtn {
          transition: transform 140ms ease, box-shadow 140ms ease, background 140ms ease, border-color 160ms ease, color 160ms ease;
        }

        /* Alert state: red border + persistent soft ping ring */
        .lpBellBtn--alert {
          border-color: rgba(220, 38, 38, 0.50) !important;
          color: #b91c1c;
          animation: lpBellPing 2.4s ease-out infinite;
        }

        /* Incoming notification: realistic bell ring (plays twice) */
        .lpBellBtn--pulse {
          animation: lpBellRing 0.82s cubic-bezier(0.36, 0.07, 0.19, 0.97) 2,
                     lpBellPing 2.4s ease-out infinite;
          transform-origin: 50% 8%;
        }

        .lpBellBtn:hover {
          transform: translateY(-1px);
          box-shadow: 0 12px 26px rgba(2,6,23,0.08);
          background: rgba(248,250,252,0.92);
        }

        .lpTopPlantWrap {
          display: flex;
          align-items: center;
          gap: 10px;
          padding: 6px 8px;
          border-radius: 14px;
          background: rgba(255,255,255,0.84);
          border: 1px solid rgba(226,232,240,0.95);
          box-shadow: 0 8px 18px rgba(2,6,23,0.04);
        }

        .lpTopPlantWrap:hover {
          box-shadow: 0 12px 24px rgba(2,6,23,0.06);
        }

        @keyframes lpPop {
          0%   { transform: scale(0.92); opacity: 0; }
          100% { transform: scale(1);    opacity: 1; }
        }

        /* Damped bell-ring oscillation — pivot at top of button */
        @keyframes lpBellRing {
          0%   { transform: rotate(0deg); }
          8%   { transform: rotate(-24deg); }
          20%  { transform: rotate(20deg); }
          32%  { transform: rotate(-15deg); }
          44%  { transform: rotate(10deg); }
          56%  { transform: rotate(-6deg); }
          68%  { transform: rotate(3deg); }
          80%  { transform: rotate(-1.5deg); }
          90%  { transform: rotate(0.8deg); }
          100% { transform: rotate(0deg); }
        }

        /* Persistent soft radial ping for unread notifications */
        @keyframes lpBellPing {
          0%   { box-shadow: 0 0 0 0   rgba(239,68,68,0.50), 0 0 0 0 rgba(239,68,68,0.25); }
          40%  { box-shadow: 0 0 0 6px rgba(239,68,68,0.14), 0 0 0 12px rgba(239,68,68,0.06); }
          80%  { box-shadow: 0 0 0 10px rgba(239,68,68,0),   0 0 0 20px rgba(239,68,68,0); }
          100% { box-shadow: 0 0 0 0   rgba(239,68,68,0),    0 0 0 0  rgba(239,68,68,0); }
        }

        /* Badge entrance pop */
        @keyframes lpBadgePop {
          0%   { transform: scale(0);    opacity: 0; }
          55%  { transform: scale(1.30); opacity: 1; }
          78%  { transform: scale(0.88); }
          100% { transform: scale(1);    opacity: 1; }
        }

        @media (max-width: 820px) {
          .lpTopPlantText {
            display: none !important;
          }
        }

        /* Celular: el selector de planta se encoge y el título se recorta con "…" en vez de encimarse */
        .lpTopPlantWrap { min-width: 0; }
        @media (max-width: 640px) {
          .lpTopbar { gap: 6px; }
          .lpTopPlantWrap { padding: 4px 6px; gap: 6px; max-width: 128px; }
          .lpTopPlantWrap > div:first-child { display: none; }
          .lpTopPlantWrap > div { max-width: 116px !important; }
          .lpTopPlantWrap > div > div { padding: 7px 8px !important; gap: 6px !important; }
          .lpTopPlantWrap select { font-size: 12px !important; text-overflow: ellipsis; }
        }
        @media (max-width: 380px) {
          .lpTopPlantWrap { max-width: 104px; }
          .lpTopPlantWrap > div { max-width: 96px !important; }
        }

        [data-theme="dark"] .lpSidebar {
          background: linear-gradient(180deg, #111827 0%, #0b1120 100%) !important;
          border-right-color: rgba(255,255,255,0.07) !important;
        }

        [data-theme="dark"] .lpTopbar {
          background: linear-gradient(180deg, #111827 0%, #0f1629 100%) !important;
          border-bottom-color: rgba(255,255,255,0.07) !important;
        }

        [data-theme="dark"] .lpSideLink:not([data-active="true"]):hover {
          background: rgba(255,255,255,0.05) !important;
          border-color: rgba(255,255,255,0.08) !important;
          box-shadow: none !important;
        }

        [data-theme="dark"] .lpLogoutBtn {
          background: rgba(255,255,255,0.05) !important;
          border-color: rgba(255,255,255,0.10) !important;
          color: #94a3b8 !important;
        }

        [data-theme="dark"] .lpLogoutBtn:hover {
          background: rgba(239,68,68,0.12) !important;
          border-color: rgba(239,68,68,0.28) !important;
          color: #fca5a5 !important;
          box-shadow: none !important;
        }

        [data-theme="dark"] .lpNotifDrop {
          background: linear-gradient(180deg, #1e293b 0%, #162032 100%) !important;
          border-color: rgba(255,255,255,0.10) !important;
        }

        [data-theme="dark"] .lpTopPlantWrap {
          background: rgba(255,255,255,0.05) !important;
          border-color: rgba(255,255,255,0.10) !important;
        }

        [data-theme="dark"] .lpBellBtn:hover {
          background: rgba(255,255,255,0.06) !important;
          box-shadow: none !important;
        }
      `}</style>

      {isMobile && mobileMenuOpen ? (
        <div
          style={mobileOverlay}
          onClick={() => setMobileMenuOpen(false)}
        />
      ) : null}

      <aside
        className="lpSidebar"
        style={{
          ...sidebar,
          ...(isMobile ? sidebarMobile : sidebarDesktop),
          ...(isMobile && mobileMenuOpen ? sidebarMobileOpen : {}),
        }}
      >
        <div style={brand}>
          <img src={lubriPlanMark} alt="LubriPlan" style={brandLogoImg} />

          <div style={{ minWidth: 0 }}>
            <div style={{ ...brandTitle, color: isDark ? "#f1f5f9" : brandTitle.color }}>LubriPlan</div>
            <div style={brandSub}>Gestión de lubricación</div>
          </div>

          {isMobile ? (
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              style={mobileCloseBtn}
              title="Cerrar menú"
            >
              <Icon name="close" />
            </button>
          ) : null}
        </div>

        <div style={{
          ...who,
          background: isDark ? "rgba(255,255,255,0.05)" : who.background,
          border: isDark ? "1px solid rgba(255,255,255,0.09)" : who.border,
        }}>
          <div style={{ minWidth: 0 }}>
            <div style={{ ...whoName, color: isDark ? "#e2e8f0" : whoName.color }}>{displayName}</div>
            {showRoleText ? <div style={whoRole}>{roleText}</div> : null}
          </div>

          <span
            style={{
              ...roleChip,
              background:
                role === "ADMIN"
                  ? "#fee2e2"
                  : role === "SUPERVISOR"
                  ? "#dbeafe"
                  : "#dcfce7",
              color:
                role === "ADMIN"
                  ? "#991b1b"
                  : role === "SUPERVISOR"
                  ? "#1d4ed8"
                  : "#166534",
              border:
                role === "ADMIN"
                  ? "1px solid #fecaca"
                  : role === "SUPERVISOR"
                  ? "1px solid #bfdbfe"
                  : "1px solid #bbf7d0",
            }}
            title={`Rol: ${role}`}
          >
            {role}
          </span>
        </div>

            <div style={sideSection}>MENÚ</div>

        <nav style={sideNav}>
          {isManager ? (
            <>
              <NavLink className="lpSideLink" to="/dashboard" end style={navLinkStyle("/dashboard")}>
                <span style={sideRow}>
                  <span style={navIconStyle("/dashboard")}>
                    <Icon name="building" />
                  </span>
                  <span style={sideText}>Todas las plantas</span>
                </span>
              </NavLink>
              {multiView ? (
                <div style={multiHint}>
                  <Icon name="info" size="sm" />
                  <span>Elige una planta en el panel para ver sus módulos: rutas, actividades, equipos, inventario y más.</span>
                </div>
              ) : (
                <NavLink className="lpSideLink" to="/dashboard/planta" style={navLinkStyle("/dashboard/planta")}>
                  <span style={sideRow}>
                    <span style={navIconStyle("/dashboard/planta")}>
                      <Icon name="tool" />
                    </span>
                    <span style={sideText}>Panel de {currentPlant?.name ? <b style={{ fontWeight: "inherit" }}>{currentPlant.name}</b> : "planta"}</span>
                  </span>
                </NavLink>
              )}
            </>
          ) : can.dashboard ? (
            <NavLink className="lpSideLink" to="/dashboard" style={navLinkStyle("/dashboard")}>
              <span style={sideRow}>
                <span style={navIconStyle("/dashboard")}>
                  <Icon name="tool" />
                </span>
                <span style={sideText}>Panel</span>
              </span>
            </NavLink>
          ) : null}

          {can.routes && (
            <NavLink className="lpSideLink" to="/routes" style={navLinkStyle("/routes")}>
              <span style={sideRow}>
                <span style={navIconStyle("/routes")}>
                  <Icon name="route" />
                </span>
                <span style={sideText}>Rutas</span>
              </span>
            </NavLink>
          )}

          {can.equipments && (
            <NavLink className="lpSideLink" to="/equipments" style={navLinkStyle("/equipments")}>
              <span style={sideRow}>
                <span style={navIconStyle("/equipments")}>
                  <Icon name="equipment" />
                </span>
                <span style={sideText}>Equipos</span>
                {canSeeAlerts && Number(alerts.badConditionCount || 0) > 0 ? (
                  <span style={badgeRed}>{alerts.badConditionCount}</span>
                ) : null}
              </span>
            </NavLink>
          )}

          {can.inventory && (
            <NavLink className="lpSideLink" to="/inventory" style={navLinkStyle("/inventory")}>
              <span style={sideRow}>
                <span style={navIconStyle("/inventory")}>
                  <Icon name="drop" />
                </span>
                <span style={sideText}>Inventario</span>
                {canSeeAlerts && Number(alerts.lowStockCount || 0) > 0 ? (
                  <span style={badgeAmber}>{alerts.lowStockCount}</span>
                ) : null}
              </span>
            </NavLink>
          )}

          {can.technicians && (
            <NavLink className="lpSideLink" to="/technicians" style={navLinkStyle("/technicians")}>
              <span style={sideRow}>
                <span style={navIconStyle("/technicians")}>
                  <Icon name="user" />
                </span>
                <span style={sideText}>Técnicos</span>
              </span>
            </NavLink>
          )}

          {can.activities && (
            <NavLink className="lpSideLink" to="/activities" style={navLinkStyle("/activities")}>
              <span style={sideRow}>
                <span style={navIconStyle("/activities")}>
                  <Icon name="calendar" />
                </span>
                <span style={sideText}>Actividades</span>
                {canSeeAlerts && Number(alerts.overdueActivities || 0) > 0 ? (
                  <span style={badgeRed}>{alerts.overdueActivities}</span>
                ) : null}
              </span>
            </NavLink>
          )}

          {can.preventiveOrders && (
            <NavLink className="lpSideLink" to="/preventive-orders" style={navLinkStyle("/preventive-orders")}>
              <span style={sideRow}>
                <span style={{
                  ...navIconStyle("/preventive-orders"),
                  animation: olpPulse ? "pulse 2s cubic-bezier(0.4, 0, 0.6, 1) infinite" : "none",
                }}>
                  ⚡
                </span>
                <span style={sideText}>Órdenes OLP</span>
                {olpCount > 0 && (
                  <span style={{
                    ...badgeAmber,
                    animation: olpPulse ? "bounce 1s ease-in-out infinite" : "none",
                  }}>
                    {olpCount > 99 ? "99+" : olpCount}
                  </span>
                )}
              </span>
            </NavLink>
          )}
          <style>{`
            @keyframes pulse {
              0%, 100% { opacity: 1; }
              50% { opacity: 0.5; }
            }
            @keyframes bounce {
              0%, 100% { transform: scale(1); }
              50% { transform: scale(1.1); }
            }
          `}</style>

          {canSeeMaintenance && !multiView && (
            <NavLink className="lpSideLink" to="/maintenance/app" style={navLinkStyle("/maintenance/app")}>
              <span style={sideRow}>
                <span style={navIconStyle("/maintenance/app")}>
                  <Icon name="wrench" />
                </span>
                <span style={sideText}>Mantenimiento</span>
              </span>
            </NavLink>
          )}

          {can.history && (
            <NavLink className="lpSideLink" to="/history" style={navLinkStyle("/history")}>
              <span style={sideRow}>
                <span style={navIconStyle("/history")}>
                  <Icon name="history" />
                </span>
                <span style={sideText}>Historial</span>
              </span>
            </NavLink>
          )}

          {can.notifications && (
            <NavLink className="lpSideLink" to="/notifications" style={navLinkStyle("/notifications")}>
              <span style={sideRow}>
                <span style={navIconStyle("/notifications")}>
                  <Icon name="bell" />
                </span>
                <span style={sideText}>Notificaciones</span>
                {unreadCount > 0 ? (
                  <span style={badgeRed}>
                    {unreadCount > 99 ? "99+" : unreadCount}
                  </span>
                ) : null}
              </span>
            </NavLink>
          )}

          {can.technicalAssistant && (
            <NavLink className="lpSideLink" to="/technical-assistant" style={navLinkStyle("/technical-assistant")}>
              <span style={sideRow}>
                <span style={navIconStyle("/technical-assistant")}>
                  <Icon name="tool" />
                </span>
                <span style={sideText}>Asistente técnico</span>
              </span>
            </NavLink>
          )}
          {can.analysis && (
            <NavLink className="lpSideLink" to="/analysis" style={navLinkStyle("/analysis")}>
              <span style={sideRow}>
                <span style={navIconStyle("/analysis")}>
                  <Icon name="trendUp" />
                </span>
                <span style={sideText}>Análisis</span>
              </span>
            </NavLink>
          )}

          {can.actionPlan && (
            <NavLink className="lpSideLink" to="/action-plan" style={navLinkStyle("/action-plan")}>
              <span style={sideRow}>
                <span style={navIconStyle("/action-plan")}>
                  <Icon name="list" />
                </span>
                <span style={sideText}>Plan de acción</span>
              </span>
            </NavLink>
          )}

          {can.reports && (
            <NavLink className="lpSideLink" to="/reports/monthly" style={navLinkStyle("/reports/monthly")}>
              <span style={sideRow}>
                <span style={navIconStyle("/reports/monthly")}>
                  <Icon name="calendar" />
                </span>
                <span style={sideText}>Reporte mensual</span>
              </span>
            </NavLink>
          )}

          {can.export && (
            <NavLink className="lpSideLink" to="/export" style={navLinkStyle("/export")}>
              <span style={sideRow}>
                <span style={navIconStyle("/export")}>
                  <Icon name="export" />
                </span>
                <span style={sideText}>Exportar/Importar</span>
              </span>
            </NavLink>
          )}

          {can.users && (
            <NavLink className="lpSideLink" to="/users" style={navLinkStyle("/users")}>
              <span style={sideRow}>
                <span style={navIconStyle("/users")}>
                  <Icon name="user" />
                </span>
                <span style={sideText}>Usuarios</span>
              </span>
            </NavLink>
          )}

          {can.settings && (
            <NavLink className="lpSideLink" to="/settings" style={navLinkStyle("/settings")}>
              <span style={sideRow}>
                <span style={navIconStyle("/settings")}>
                  <Icon name="wrench" />
                </span>
                <span style={sideText}>Ajustes</span>
              </span>
            </NavLink>
          )}
        </nav>

        <div style={{ flex: 1 }} />

        <div style={sideFooter}>
          <div style={{ marginBottom: 8 }}>
            <ThemeToggle />
          </div>
          <button onClick={onLogout} className="lpLogoutBtn" style={logoutBtn} title="Cerrar sesión" type="button">
            Cerrar sesión
          </button>
        </div>
      </aside>

      <div style={{ ...main, ...(isMobile ? mainMobile : {}) }}>
        <header className="lpTopbar" style={{ ...topbar, ...(isMobile ? topbarMobile : {}) }}>
          <div style={topbarAccent} />

          <div style={topbarLeft}>
            {isMobile ? (
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                style={menuBtn}
                title="Abrir menú"
              >
                <Icon name="menu" />
              </button>
            ) : null}

            <div style={pageTitle}>{pageTitleFromPath(pathname)}</div>

            {currentPlant?.name ? (
              <div className="lpTopPlantText" style={topbarPlantName}>
                {currentPlant.name}
              </div>
            ) : null}
          </div>

          <div style={topbarRight}>
            {isInstalled ? (
              <span
                style={{
                  ...installChip,
                  background: "rgba(34,197,94,0.14)",
                  border: "1px solid rgba(34,197,94,0.28)",
                  color: "#166534",
                }}
                title="LubriPlan ya está instalado en este dispositivo"
              >
                <Icon name="checkCircle" size="sm" />
                {!isMobile ? <span>App instalada</span> : null}
              </span>
            ) : null}

            {!isOnline ? (
              <span
                style={{
                  ...installChip,
                  background: "rgba(245,158,11,0.14)",
                  border: "1px solid rgba(245,158,11,0.28)",
                  color: "#92400e",
                }}
                title="Sin conexión"
              >
                <Icon name="warn" size="sm" />
                {!isMobile ? <span>Sin conexión</span> : null}
              </span>
            ) : null}

            {canInstall ? (
              <button
                type="button"
                onClick={promptInstall}
                style={{ ...btnGhost, padding: isMobile ? "8px 10px" : "8px 12px" }}
                title="Instalar LubriPlan"
              >
                <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                  <Icon name="download" size="sm" />
                  {!isMobile ? <span>Instalar</span> : null}
                </span>
              </button>
            ) : null}

            <div className="lpTopPlantWrap">
              <div style={plantDot} />
              <PlantSwitcher compact />
            </div>

            <ThemeToggle compact />

            <div ref={notifRef} style={{ position: "relative" }}>
              <button
                className={`lpBellBtn${unreadCount > 0 ? " lpBellBtn--alert" : ""}${bellPulse ? " lpBellBtn--pulse" : ""}`}
                type="button"
                onClick={() => setOpenNotif((v) => !v)}
                style={{
                  ...btnGhost,
                  padding: "8px 10px",
                  position: "relative",
                  border: unreadCount > 0 ? "1px solid rgba(220,38,38,0.35)" : btnGhost.border,
                  color: unreadCount > 0 ? "#b91c1c" : btnGhost.color,
                }}
                title="Notificaciones"
              >
                <Icon name="bell" size="md" />
                {unreadCount > 0 ? (
                  <span style={bellBadge} title={`${unreadCount} sin leer`}>
                    {unreadCount > 99 ? "99+" : unreadCount}
                  </span>
                ) : null}
              </button>

              {openNotif ? (
                <div className="lpNotifDrop" style={notifDrop}>
                  <div style={notifTop}>
                    <div>
                      <div style={{ fontWeight: 900, color: "#0f172a" }}>Notificaciones</div>
                      <div style={{ marginTop: 2, fontSize: 11, fontWeight: 800, color: "#94a3b8" }}>
                    {notifLoading ? "Actualizando" : unreadCount ? `${unreadCount} sin leer` : "Todo al día"}
                      </div>
                    </div>

                    <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                      <button
                        onClick={() => (refreshNotifSoon || refreshNotif)?.()}
                        style={notifMiniBtn}
                        disabled={notifLoading}
                        title="Actualizar"
                        type="button"
                      >
                    {notifLoading ? "…" : "↻"}
                      </button>

                      <button
                        onClick={async () => {
                          await markAllRead();
                          (refreshNotifSoon || refreshNotif)?.();
                        }}
                        style={notifMiniBtn}
                        disabled={!unreadCount}
                        type="button"
                      title="Marcar todas como leídas"
                      >
                        Marcar
                      </button>
                    </div>
                  </div>

                  {notifError ? <div style={notifErr}>{notifError}</div> : null}

                  {items.length === 0 ? (
                    <div style={notifEmpty}>Sin notificaciones</div>
                  ) : (
                    <div style={{ display: "grid", gap: 8, maxHeight: 360, overflow: "auto", paddingRight: 2 }}>
                      {items.slice(0, 12).map((n) => (
                        <button
                          key={n.id}
                          style={{
                            ...notifItem,
                            opacity: n.readAt ? 0.65 : 1,
                            border: n.readAt
                              ? "1px solid rgba(226,232,240,0.70)"
                              : "1px solid rgba(249,115,22,0.40)",
                          }}
                          onClick={async () => {
                            setOpenNotif(false);
                            // Si marcar como leída falla, igual se abre el aviso.
                            if (!n.readAt) await markRead(n.id).catch(() => {});
                            if (n.link) navigate(n.link);
                          }}
                          title={n?.message || ""}
                          type="button"
                        >
                          <div style={{ display: "flex", justifyContent: "space-between", gap: 10, alignItems: "flex-start" }}>
                            <div style={{ display: "flex", gap: 8, alignItems: "flex-start", minWidth: 0 }}>
                              <span style={{ color: "#c2410c", marginTop: 1, flex: "0 0 auto" }}>
                                <Icon name={notifTypeMeta(n.type).icon} size="sm" />
                              </span>
                              <div style={{ fontWeight: 950, color: "#0f172a" }}>{cleanText(n.title) || "Notificación"}</div>
                            </div>
                            {!n.readAt ? <span style={dotLive} /> : null}
                          </div>

                          {n.message ? <div style={notifMsg}>{cleanText(n.message)}</div> : null}

                          <div style={notifMeta} title={n.createdAt ? new Date(n.createdAt).toLocaleString("es-MX") : ""}>
                            {notifTypeMeta(n.type).label} · {relativeTime(n.createdAt)}
                          </div>
                        </button>
                      ))}
                    </div>
                  )}

                  <div style={notifFoot}>
                    <button
                      onClick={() => {
                        setOpenNotif(false);
                        navigate("/notifications");
                      }}
                      style={seeAll}
                      type="button"
                    >
                      Ver todas las notificaciones →
                    </button>
                  </div>
                </div>
              ) : null}
            </div>

            {!isMobile ? (
              <span style={userName} title={user?.email || ""}>
                {user?.name || "?"}
              </span>
            ) : null}
          </div>
        </header>

        <main key={pathname} className="lp-page-enter" style={{ ...content, ...(isMobile ? contentMobile : {}) }}>
          {children}
        </main>
      </div>
      {(role === "ADMIN" || role === "SUPERVISOR") && <ChatWidget />}
    </div>
  );
}

function roleLabel(role) {
  const r = String(role || "").toUpperCase();
  if (r === "ADMIN") return "Administrador";
  if (r === "SUPERVISOR") return "Supervisor";
  if (r === "TECHNICIAN") return "Técnico";
  return "Usuario";
}

function pageTitleFromPath(pathname) {
  if (pathname === "/") return "Panel";
  if (pathname === "/dashboard/planta") return "Panel de planta";
  if (pathname.startsWith("/dashboard")) return "Panel";
  if (pathname.startsWith("/routes")) return "Rutas";
  if (pathname.startsWith("/equipments")) return "Equipos";
  if (pathname.startsWith("/inventory")) return "Inventario";
  if (pathname.startsWith("/technicians")) return "Técnicos";
  if (pathname.startsWith("/activities")) return "Actividades";
  if (pathname.startsWith("/history")) return "Historial";
  if (pathname.startsWith("/analysis")) return "Análisis";
  if (pathname.startsWith("/export")) return "Exportar e importar";
  if (pathname.startsWith("/reports/monthly")) return "Reporte mensual";
  if (pathname.startsWith("/action-plan")) return "Plan de acción";
  if (pathname.startsWith("/users")) return "Usuarios";
  if (pathname.startsWith("/admin/links")) return "Vínculos";
  if (pathname.startsWith("/settings")) return "Ajustes";
  if (pathname.startsWith("/notifications")) return "Notificaciones";
  if (pathname.startsWith("/technical-assistant")) return "Asistente técnico";
  if (pathname.startsWith("/maintenance")) return "Mantenimiento";
  return "LubriPlan";
}

const app = {
  minHeight: "100vh",
  display: "flex",
  background: "linear-gradient(180deg, #f8fafc 0%, #ffffff 100%)",
  overflowX: "hidden",
  fontFamily: EXEC_TEXT_FONT,
};

const sidebar = {
  paddingTop: 14,
  paddingRight: 14,
  paddingBottom: 14,
  paddingLeft: 14,
  borderRight: "1px solid rgba(226,232,240,0.95)",
  background: "linear-gradient(180deg, rgba(255,255,255,0.94) 0%, rgba(248,250,252,0.94) 100%)",
  display: "flex",
  flexDirection: "column",
  gap: 12,
  overflowX: "hidden",
  overflowY: "auto",
  WebkitOverflowScrolling: "touch",
  zIndex: 200,
};

const sidebarDesktop = {
  width: 260,
  position: "sticky",
  top: 0,
  height: "100vh",
  flexShrink: 0,
};

const sidebarMobile = {
  position: "fixed",
  top: 0,
  left: 0,
  bottom: 0,
  width: 280,
  maxWidth: "85vw",
  height: "100dvh",
  maxHeight: "100dvh",
  paddingBottom: "calc(24px + env(safe-area-inset-bottom, 0px))",
  overscrollBehavior: "contain",
  transform: "translateX(-100%)",
  transition: "transform 0.28s ease",
  boxShadow: "0 20px 50px rgba(2,6,23,0.25)",
  zIndex: 300,
};

const sidebarMobileOpen = {
  transform: "translateX(0)",
};

const mobileOverlay = {
  position: "fixed",
  inset: 0,
  background: "rgba(2,6,23,0.48)",
  zIndex: 250,
};

const brand = {
  display: "flex",
  alignItems: "center",
  gap: 10,
};

const brandLogo = {
  width: 56,
  height: 56,
  borderRadius: 12,
};

const brandLogoImg = {
  width: 72,
  height: 72,
  display: "block",
  objectFit: "contain",
};

const brandTitle = {
  fontWeight: 950,
  color: "#0f172a",
  lineHeight: 1.05,
  letterSpacing: "-0.03em",
  fontSize: 18,
};

const brandSub = {
  marginTop: 2,
  fontSize: 11,
  fontWeight: 850,
  color: "#64748b",
};

const mobileCloseBtn = {
  marginLeft: "auto",
  border: "1px solid rgba(226,232,240,0.95)",
  background: "rgba(255,255,255,0.9)",
  borderRadius: 12,
  width: 34,
  height: 34,
  cursor: "pointer",
  display: "grid",
  placeItems: "center",
};

const who = {
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  gap: 10,
  padding: 10,
  borderRadius: 16,
  border: "1px solid rgba(226,232,240,0.95)",
  background: "rgba(255,255,255,0.80)",
  boxShadow: "0 12px 28px rgba(2,6,23,0.05)",
};

const whoName = {
  fontWeight: 700,
  color: "#0f172a",
  maxWidth: 150,
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
  fontFamily: EXEC_DISPLAY_FONT,
  letterSpacing: "-0.02em",
};

const whoRole = {
  marginTop: 2,
  fontSize: 11,
  fontWeight: 900,
  color: "#64748b",
  letterSpacing: ".04em",
  textTransform: "uppercase",
};

const roleChip = {
  borderRadius: 999,
  padding: "4px 8px",
  fontSize: 10,
  fontWeight: 950,
  textTransform: "uppercase",
  whiteSpace: "nowrap",
};

const multiHint = {
  display: "flex",
  gap: 8,
  alignItems: "flex-start",
  margin: "6px 4px",
  padding: "10px 12px",
  borderRadius: 12,
  background: "rgba(249,115,22,0.08)",
  border: "1px dashed rgba(249,115,22,0.35)",
  color: "#9a3412",
  fontSize: 12,
  fontWeight: 700,
  lineHeight: 1.4,
};

const sideSection = {
  marginTop: 4,
  padding: "0 8px",
  fontSize: 11,
  fontWeight: 950,
  color: "#94a3b8",
  letterSpacing: 0.6,
};

const sideNav = {
  display: "grid",
  gap: 10,
};

const sideItem = {
  textDecoration: "none",
  color: "#0f172a",
  fontWeight: 950,
  borderRadius: 14,
  padding: "10px 10px",
  border: "1px solid transparent",
  background: "transparent",
};

const sideItemActive = {
  background: "linear-gradient(180deg, rgba(249,115,22,0.20) 0%, rgba(251,146,60,0.15) 100%)",
  border: "1px solid rgba(249,115,22,0.46)",
  boxShadow: "0 12px 24px rgba(249,115,22,0.12)",
};

const sideRow = {
  display: "flex",
  alignItems: "center",
  gap: 10,
};

const sideIcon = {
  width: 34,
  height: 34,
  borderRadius: 12,
  display: "grid",
  placeItems: "center",
  background: "rgba(255,255,255,0.88)",
  border: "1px solid rgba(226,232,240,0.95)",
  boxShadow: "0 10px 22px rgba(2,6,23,0.04)",
  flex: "0 0 auto",
};

const sideIconActive = {
  background: "rgba(249,115,22,0.95)",
  border: "1px solid rgba(249,115,22,0.65)",
  color: "#0b1220",
  boxShadow: "0 12px 24px rgba(249,115,22,0.20)",
};

const sideText = { flex: 1, minWidth: 0 };

const badgeBase = {
  padding: "2px 8px",
  borderRadius: 999,
  fontSize: 12,
  fontWeight: 950,
  lineHeight: "18px",
  border: "1px solid rgba(0,0,0,0.06)",
  whiteSpace: "nowrap",
};

const badgeRed = {
  ...badgeBase,
  background: "#fee2e2",
  color: "#991b1b",
  border: "1px solid #fecaca",
};

const badgeAmber = {
  ...badgeBase,
  background: "#fef3c7",
  color: "#92400e",
  border: "1px solid #fde68a",
};

const sideFooter = {
  paddingTop: 10,
  borderTop: "1px solid rgba(226,232,240,0.75)",
};

const logoutBtn = {
  width: "100%",
  border: "1px solid rgba(226,232,240,0.95)",
  background: "rgba(255,255,255,0.85)",
  borderRadius: 14,
  padding: "10px 12px",
  cursor: "pointer",
  fontWeight: 950,
  color: "#0f172a",
  boxShadow: "0 10px 22px rgba(2,6,23,0.05)",
};

const main = {
  flex: 1,
  minWidth: 0,
  display: "flex",
  flexDirection: "column",
};

const mainMobile = {
  width: "100%",
};

const topbar = {
  height: 68,
  background: "linear-gradient(180deg, #ffffff 0%, #fbfdff 100%)",
  borderBottom: "1px solid rgba(226,232,240,0.95)",
  display: "flex",
  alignItems: "center",
  justifyContent: "space-between",
  padding: "0 18px",
  position: "sticky",
  top: 0,
  zIndex: 100,
};

const topbarMobile = {
  height: 60,
  padding: "0 12px",
};

const topbarAccent = {
  position: "absolute",
  left: 0,
  right: 0,
  top: 0,
  height: 5,
  background: "linear-gradient(90deg, rgba(249,115,22,0.96) 0%, rgba(251,146,60,0.66) 58%, rgba(255,255,255,0) 100%)",
};

const topbarLeft = {
  display: "flex",
  alignItems: "center",
  gap: 12,
  minWidth: 0,
  flex: "1 1 auto",
};

const topbarRight = {
  display: "flex",
  alignItems: "center",
  gap: 8,
  flexWrap: "nowrap",
  minWidth: 0,
  flex: "0 1 auto",
  marginLeft: 8,
};

const menuBtn = {
  border: "1px solid rgba(226,232,240,0.95)",
  background: "rgba(255,255,255,0.88)",
  borderRadius: 12,
  width: 40,
  height: 40,
  cursor: "pointer",
  boxShadow: "0 8px 18px rgba(2,6,23,0.04)",
  display: "grid",
  placeItems: "center",
};

const pageTitle = {
  fontSize: 15,
  fontWeight: 700,
  color: "#0f172a",
  whiteSpace: "nowrap",
  overflow: "hidden",
  textOverflow: "ellipsis",
  minWidth: 0,
  fontFamily: EXEC_DISPLAY_FONT,
  letterSpacing: "-0.02em",
};

const installChip = {
  display: "inline-flex",
  alignItems: "center",
  gap: 8,
  padding: "8px 12px",
  borderRadius: 999,
  fontSize: 12,
  fontWeight: 950,
  whiteSpace: "nowrap",
};

const topbarPlantName = {
  fontSize: 12,
  fontWeight: 900,
  color: "#64748b",
  padding: "6px 10px",
  borderRadius: 999,
  background: "rgba(248,250,252,0.95)",
  border: "1px solid rgba(226,232,240,0.95)",
  maxWidth: 260,
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
};

const plantDot = {
  width: 10,
  height: 10,
  borderRadius: 999,
  background: "rgba(249,115,22,0.95)",
  boxShadow: "0 0 0 4px rgba(249,115,22,0.12)",
  flex: "0 0 auto",
};

const content = {
  padding: 16,
  maxWidth: 1232,
  width: "100%",
  margin: "0 auto",
  // width 100% + padding se salía ~24px por la derecha en pantallas medianas.
  boxSizing: "border-box",
};

const contentMobile = {
  padding: 12,
  maxWidth: "100%",
  // Sin esto, width 100% + padding hace que en celular el contenido se salga ~24px por la derecha.
  boxSizing: "border-box",
};

const userName = {
  fontSize: 12,
  fontWeight: 950,
  color: "#475569",
  maxWidth: 120,
  overflow: "hidden",
  textOverflow: "ellipsis",
  whiteSpace: "nowrap",
};

const btnGhost = {
  border: "1px solid rgba(226,232,240,0.95)",
  background: "rgba(255,255,255,0.85)",
  borderRadius: 12,
  padding: "8px 12px",
  cursor: "pointer",
  fontWeight: 950,
  color: "#0f172a",
  boxShadow: "0 8px 18px rgba(2,6,23,0.04)",
};

const bellBadge = {
  position: "absolute",
  top: -6,
  right: -6,
  minWidth: 18,
  height: 18,
  padding: "0 6px",
  borderRadius: 999,
  display: "grid",
  placeItems: "center",
  background: "#dc2626",
  color: "#fff",
  border: "2px solid #fff",
  fontSize: 10,
  fontWeight: 950,
  boxShadow: "0 2px 8px rgba(220,38,38,0.45)",
  animation: "lpBadgePop 360ms cubic-bezier(0.22,1,0.36,1) both",
};

const dotLive = {
  width: 10,
  height: 10,
  borderRadius: 999,
  background: "rgba(249,115,22,0.95)",
  border: "1px solid rgba(251,146,60,0.85)",
  boxShadow: "0 10px 22px rgba(249,115,22,0.18)",
  flex: "0 0 auto",
};

const notifDrop = {
  position: "absolute",
  right: 0,
  top: 44,
  width: 390,
  maxWidth: "85vw",
  background: "linear-gradient(180deg, #ffffff 0%, #fbfdff 100%)",
  border: "1px solid rgba(226,232,240,0.95)",
  borderRadius: 14,
  boxShadow: "0 18px 40px rgba(2,6,23,0.12)",
  padding: 10,
  zIndex: 999,
  overflow: "hidden",
};

const notifTop = {
  display: "flex",
  justifyContent: "space-between",
  alignItems: "center",
  gap: 10,
  paddingBottom: 8,
  marginBottom: 8,
  borderBottom: "1px solid rgba(226,232,240,0.65)",
};

const notifMiniBtn = {
  border: "1px solid rgba(226,232,240,0.95)",
  background: "rgba(255,255,255,0.90)",
  borderRadius: 10,
  padding: "6px 10px",
  cursor: "pointer",
  fontWeight: 900,
  boxShadow: "0 8px 18px rgba(2,6,23,0.04)",
};

const notifItem = {
  textAlign: "left",
  border: "1px solid rgba(226,232,240,0.70)",
  background: "rgba(248,250,252,0.85)",
  borderRadius: 12,
  padding: 10,
  cursor: "pointer",
  boxShadow: "0 8px 18px rgba(2,6,23,0.03)",
};

const notifMsg = { marginTop: 4, fontSize: 12, fontWeight: 800, color: "#475569" };
const notifMeta = { marginTop: 6, fontSize: 11, fontWeight: 800, color: "#94a3b8" };
const notifEmpty = { padding: 12, color: "#64748b", fontWeight: 850 };

const notifErr = {
  marginBottom: 8,
  background: "#fff1f2",
  border: "1px solid #fecaca",
  padding: 10,
  borderRadius: 12,
  color: "#991b1b",
  fontWeight: 900,
  fontSize: 12,
};

const notifFoot = {
  marginTop: 10,
  paddingTop: 10,
  borderTop: "1px solid rgba(226,232,240,0.65)",
};

const seeAll = {
  width: "100%",
  border: "1px solid rgba(226,232,240,0.95)",
  background: "rgba(249,115,22,0.07)",
  borderColor: "rgba(249,115,22,0.25)",
  borderRadius: 10,
  padding: "8px 12px",
  cursor: "pointer",
  fontWeight: 900,
  fontSize: 13,
  color: "#c2410c",
  transition: "background 140ms ease",
};

















