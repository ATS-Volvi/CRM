import { useState, useEffect } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { 
  ClipboardCheck, LayoutDashboard, Home, Inbox, Trello, FileText, Receipt,
  Users, BarChart, Settings, Clock, ChevronLeft, Database,
  ChevronRight, MessageSquare, CheckSquare, Search, Bell, Sparkles, LogOut, ChevronDown, Layers, Package, Building2, LifeBuoy, Target,
  UserCheck, Shield, Briefcase, Megaphone, Wrench, ShieldAlert, Bot, Palette
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../context/AuthContext";
import { useBrand } from "../context/BrandContext";
import { useVolviAssist } from "../context/VolviAssistContext";
import { leadFilterApi } from "../api";
import { AttendanceClockWidget } from "./AttendanceClockWidget";

interface NavSubItem {
  label: string;
  path: string;
  icon: any;
  badge?: string;
}

interface NavItem {
  label: string;
  path?: string;
  icon: any;
  badge?: string;
  subItems?: NavSubItem[];
}

export function Sidebar({
  onOpenSearch,
  onOpenAi,
  onOpenNotifications
}: {
  onOpenSearch?: () => void;
  onOpenAi?: () => void;
  onOpenNotifications?: () => void;
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuth();
  const { brand, themeColor, setThemeColor } = useBrand();
  const { unreadCount } = useVolviAssist();

  const [isCollapsed, setIsCollapsed] = useState(() => {
    return localStorage.getItem("sidebar_collapsed") === "true";
  });

  const toggleCollapse = () => {
    setIsCollapsed(prev => {
      const next = !prev;
      localStorage.setItem("sidebar_collapsed", String(next));
      return next;
    });
  };

  const userRole = (user?.role || "admin").toLowerCase();

  const ALLOWED_FILTER_ROLES = ["admin", "director", "manager", "sales_manager"];
  const filterRole = (user?.role || "").toLowerCase();
  const isFilterRoleAllowed = Boolean(user && ALLOWED_FILTER_ROLES.includes(filterRole));

  const { data: filterStats } = useQuery({
    queryKey: ["sidebar-lead-filter-stats"],
    queryFn: () => leadFilterApi.getFilterStats(),
    enabled: isFilterRoleAllowed,
    refetchInterval: 30000,
    staleTime: 15000,
  });

  const needsReviewCount = filterStats?.needsReviewCount || 0;

  const siteManagerNavItems: NavItem[] = [
    { label: "My Site Inspections", path: "/site-inspections", icon: ClipboardCheck },
    { label: "Work Orders", path: "/purchase-orders", icon: Layers },
  ];

  const opsManagerNavItems: NavItem[] = [
    { label: "Site Inspections", path: "/site-inspections", icon: ClipboardCheck },
    { label: "Work Orders", path: "/purchase-orders", icon: Layers },
  ];

  const standardNavItems: NavItem[] = [
    { label: "Dashboard", path: "/", icon: LayoutDashboard },
    { 
      label: "Sales Division", 
      icon: Briefcase,
      subItems: [
        { label: "Leads", path: "/leads", icon: Users },
        { label: "Opportunities", path: "/opportunities", icon: Target },
        { label: "Site Inspections", path: "/site-inspections", icon: ClipboardCheck },
        { label: "Pipeline", path: "/pipeline", icon: Trello },
        { label: "Quotes", path: "/quotes", icon: FileText },
        ...(isFilterRoleAllowed ? [{ 
          label: "AI Intake Queue", 
          path: "/held-emails", 
          icon: ShieldAlert, 
          badge: needsReviewCount > 0 ? String(needsReviewCount) : undefined 
        }] : []),
        { label: "Campaigns", path: "/campaigns", icon: Megaphone },
      ]
    },
    { label: "Approval Queue & Limits", path: "/approvals", icon: Shield },
    { 
      label: "CRM", 
      icon: Building2,
      subItems: [
        { label: "Accounts", path: "/accounts", icon: Building2 },
        { label: "Contacts", path: "/contacts", icon: Users },
        { label: "Business Users", path: "/salespersons", icon: UserCheck },
        { label: "Work Orders", path: "/work-orders", icon: Wrench },
      ]
    },
    { label: "Master Data", path: "/master-data/catalog", icon: Database },
  ];

  const primaryNavItems = userRole === "site_manager"
    ? siteManagerNavItems
    : userRole === "ops_manager"
    ? opsManagerNavItems
    : standardNavItems;

  // Track open dropdowns (default open for active route)
  const [openDropdowns, setOpenDropdowns] = useState<Record<string, boolean>>({
    "Sales Division": true,
    "Governance & Approvals": true,
    "CRM": false,
  });

  useEffect(() => {
    primaryNavItems.forEach(item => {
      if (item.subItems?.some(sub => location.pathname === sub.path || (sub.path !== "/" && location.pathname.startsWith(sub.path)))) {
        setOpenDropdowns(prev => ({ ...prev, [item.label]: true }));
      }
    });
  }, [location.pathname]);

  const toggleDropdown = (label: string) => {
    setOpenDropdowns(prev => ({ ...prev, [label]: !prev[label] }));
  };

  const isForest = themeColor !== "emerald";

  return (
    <aside
      className={`crm-sidebar-shell flex flex-col justify-between transition-all duration-300 z-20 shrink-0 select-none shadow-sm ${
        isCollapsed ? "w-16" : "w-64"
      }`}
    >
      {/* Sidebar Header */}
      <div
        style={{
          backgroundColor: "var(--crm-sidebar-header-bg)",
          borderColor: "var(--crm-sidebar-border)",
        }}
        className="p-4 border-b space-y-3"
      >
        <div className="flex items-center justify-between">
          {!isCollapsed && (
            <div className="flex items-center gap-2.5">
              <div
                style={{
                  background: "var(--crm-sidebar-logo-bg)",
                  borderColor: "var(--crm-sidebar-logo-border)",
                  color: "var(--crm-sidebar-logo-text)",
                }}
                className="w-8 h-8 rounded-xl flex items-center justify-center font-black text-xs shadow-md border"
              >
                NX
              </div>
              <div>
                <span
                  style={{ color: "var(--crm-sidebar-heading)" }}
                  className="font-extrabold text-sm tracking-tight block leading-none"
                >
                  NEXUS CRM
                </span>
                <span
                  style={{ color: "var(--crm-sidebar-tagline)" }}
                  className="text-[10px] font-bold block mt-0.5"
                >
                  {userRole === "sales_rep" ? "Sales OS Rep" : "Workspace OS"}
                </span>
              </div>
            </div>
          )}
          {isCollapsed && (
            <div
              style={{
                background: "var(--crm-sidebar-logo-bg)",
                borderColor: "var(--crm-sidebar-logo-border)",
                color: "var(--crm-sidebar-logo-text)",
              }}
              className="w-8 h-8 rounded-xl flex items-center justify-center font-black text-xs mx-auto shadow-md border"
            >
              NX
            </div>
          )}
          <button
            onClick={toggleCollapse}
            className="crm-sidebar-nav-btn p-1.5 rounded-lg transition-colors hidden sm:block cursor-pointer"
            title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {isCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>

        {/* Global Search & AI Quick Triggers in Sidebar */}
        <div className="space-y-1.5 pt-1">
          {onOpenSearch && (
            <button
              onClick={onOpenSearch}
              className={`crm-sidebar-action-btn w-full flex items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-bold transition-all cursor-pointer ${
                isCollapsed ? "justify-center" : ""
              }`}
              title="Search (Ctrl+K)"
            >
              <Search
                style={{ color: "var(--crm-sidebar-icon)" }}
                className="w-4 h-4 shrink-0"
              />
              {!isCollapsed && (
                <div className="flex-1 flex justify-between items-center">
                  <span>Search...</span>
                  <kbd
                    style={{
                      backgroundColor: "var(--crm-sidebar-kbd-bg)",
                      borderColor: "var(--crm-sidebar-kbd-border)",
                      color: "var(--crm-sidebar-kbd-text)",
                    }}
                    className="px-1.5 py-0.5 text-[9px] font-mono border rounded"
                  >
                    Ctrl+K
                  </kbd>
                </div>
              )}
            </button>
          )}

          <div className="flex gap-1.5">
            {onOpenAi && (
              <button
                onClick={onOpenAi}
                className={`crm-sidebar-action-btn flex-1 flex items-center justify-between shadow-2xs rounded-xl px-2.5 py-1.5 text-xs font-bold transition-all cursor-pointer ${
                  isCollapsed ? "justify-center" : ""
                }`}
                title="Volvi Copilot (Industrial RAG & Alerts)"
              >
                <div className="flex items-center gap-1.5 min-w-0">
                  <Bot
                    style={{ color: "var(--crm-sidebar-indicator)" }}
                    className="w-3.5 h-3.5 shrink-0"
                  />
                  {!isCollapsed && (
                    <span
                      style={{ color: "var(--crm-sidebar-heading)" }}
                      className="truncate font-extrabold"
                    >
                      Volvi Copilot
                    </span>
                  )}
                </div>
                {!isCollapsed && unreadCount > 0 && (
                  <span
                    style={{
                      backgroundColor: "var(--crm-sidebar-pill-bg)",
                      color: "var(--crm-sidebar-pill-text)",
                    }}
                    className="px-1.5 py-0.5 rounded-full text-[9px] font-black shadow-xs leading-none"
                  >
                    {unreadCount}
                  </span>
                )}
              </button>
            )}

            {onOpenNotifications && (
              <button
                onClick={onOpenNotifications}
                className="crm-sidebar-action-btn p-1.5 rounded-xl transition-colors shrink-0 cursor-pointer"
                title="Notifications"
              >
                <Bell
                  style={{ color: "var(--crm-sidebar-icon)" }}
                  className="w-4 h-4"
                />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* 5 Core Pillars Navigation List */}
      <div className="flex-1 overflow-y-auto p-3 space-y-1.5 no-scrollbar">
        {primaryNavItems.map((item) => {
          const Icon = item.icon;
          const hasSubItems = item.subItems && item.subItems.length > 0;
          const isDropdownOpen = !!openDropdowns[item.label];
          
          const isItemActive = item.path 
            ? (location.pathname === item.path || (item.path !== "/" && location.pathname.startsWith(item.path)))
            : (item.subItems?.some(sub => location.pathname === sub.path || (sub.path !== "/" && location.pathname.startsWith(sub.path))) || false);

          if (hasSubItems) {
            return (
              <div 
                key={item.label} 
                style={{
                  backgroundColor: "var(--crm-sidebar-panel-bg)",
                  borderColor: isItemActive
                    ? "var(--crm-sidebar-panel-active-border)"
                    : "var(--crm-sidebar-panel-border)",
                }}
                className="rounded-xl transition-all duration-200 border p-1 space-y-1 shadow-2xs"
              >
                <button
                  type="button"
                  onClick={() => {
                    if (isCollapsed) {
                      toggleCollapse();
                    }
                    toggleDropdown(item.label);
                  }}
                  style={
                    isItemActive
                      ? {
                          backgroundColor: "var(--crm-sidebar-parent-active-bg)",
                          color: "var(--crm-sidebar-parent-active-text)",
                        }
                      : undefined
                  }
                  className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg font-bold text-xs transition-all group cursor-pointer relative overflow-hidden ${
                    isItemActive ? "shadow-2xs font-extrabold" : "crm-sidebar-nav-btn"
                  }`}
                  title={isCollapsed ? item.label : undefined}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div
                      style={
                        isItemActive
                          ? {
                              backgroundColor: "var(--crm-sidebar-parent-active-icon-bg)",
                              color: "var(--crm-sidebar-parent-active-icon)",
                            }
                          : {
                              backgroundColor: "var(--crm-sidebar-icon-box)",
                              color: "var(--crm-sidebar-icon)",
                            }
                      }
                      className="crm-sidebar-icon-wrap p-1.5 rounded-md transition-colors"
                    >
                      <Icon className="w-3.5 h-3.5" />
                    </div>
                    {!isCollapsed && <span className="truncate">{item.label}</span>}
                  </div>

                  {!isCollapsed && (
                    <ChevronDown
                      style={{
                        color: isItemActive
                          ? "var(--crm-sidebar-parent-active-text)"
                          : "var(--crm-sidebar-icon)",
                      }}
                      className={`w-3.5 h-3.5 transition-transform duration-200 ${
                        isDropdownOpen ? "rotate-0" : "-rotate-90"
                      }`}
                    />
                  )}
                </button>

                {/* Sub-items list */}
                {isDropdownOpen && !isCollapsed && (
                  <div
                    style={{
                      backgroundColor: "var(--crm-sidebar-sub-bg)",
                      borderColor: "var(--crm-sidebar-sub-border)",
                    }}
                    className="mt-1 space-y-0.5 p-1 rounded-lg border"
                  >
                    {item.subItems!.map((sub) => {
                      const SubIcon = sub.icon;
                      const isSubActive = location.pathname === sub.path || (sub.path !== "/" && location.pathname.startsWith(sub.path));

                      return (
                        <Link
                          key={sub.path}
                          to={sub.path}
                          style={
                            isSubActive
                              ? {
                                  backgroundColor: "var(--crm-sidebar-active-bg)",
                                  color: "var(--crm-sidebar-active-text)",
                                  borderColor: "var(--crm-sidebar-active-border)",
                                  boxShadow: isForest ? "0 4px 10px -2px rgba(35, 83, 71, 0.28)" : undefined,
                                }
                              : undefined
                          }
                          className={`flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-bold transition-all relative overflow-hidden ${
                            isSubActive
                              ? "font-extrabold border"
                              : "crm-sidebar-nav-btn border border-transparent"
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <SubIcon
                              style={{
                                color: isSubActive
                                  ? "var(--crm-sidebar-active-icon)"
                                  : "var(--crm-sidebar-icon)",
                              }}
                              className="w-3.5 h-3.5 shrink-0"
                            />
                            <span className="truncate">{sub.label}</span>
                          </div>
                          {sub.badge && (
                            <span
                              style={
                                isSubActive
                                  ? {
                                      backgroundColor: "var(--crm-sidebar-active-icon-bg)",
                                      color: "var(--crm-sidebar-active-icon)",
                                    }
                                  : {
                                      backgroundColor: "var(--crm-sidebar-pill-bg)",
                                      color: "var(--crm-sidebar-pill-text)",
                                    }
                              }
                              className="px-1.5 py-0.5 text-[10px] font-black rounded-full leading-none"
                            >
                              {sub.badge}
                            </span>
                          )}
                        </Link>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          }

          return (
            <div
              key={item.path}
              style={{
                backgroundColor: isItemActive
                  ? "var(--crm-sidebar-active-bg)"
                  : "var(--crm-sidebar-panel-bg)",
                borderColor: isItemActive
                  ? "var(--crm-sidebar-active-border)"
                  : "var(--crm-sidebar-panel-border)",
              }}
              className="rounded-xl transition-all duration-200 overflow-hidden shadow-2xs border"
            >
              <Link
                to={item.path!}
                style={
                  isItemActive
                    ? { color: "var(--crm-sidebar-active-text)" }
                    : undefined
                }
                className={`flex items-center gap-2.5 px-3 py-2 font-bold text-xs transition-all group relative cursor-pointer ${
                  isItemActive ? "font-extrabold" : "crm-sidebar-nav-btn"
                }`}
                title={isCollapsed ? item.label : undefined}
              >
                <div
                  style={
                    isItemActive
                      ? {
                          backgroundColor: "var(--crm-sidebar-active-icon-bg)",
                          color: "var(--crm-sidebar-active-icon)",
                        }
                      : {
                          backgroundColor: "var(--crm-sidebar-icon-box)",
                          color: "var(--crm-sidebar-icon)",
                        }
                  }
                  className="crm-sidebar-icon-wrap p-1.5 rounded-md transition-colors"
                >
                  <Icon className="w-3.5 h-3.5" />
                </div>

                {!isCollapsed && (
                  <div className="flex-1 flex items-center justify-between">
                    <span className="truncate">{item.label}</span>
                    {item.badge && (
                      <span
                        style={
                          isItemActive
                            ? {
                                backgroundColor: "var(--crm-sidebar-active-icon-bg)",
                                color: "var(--crm-sidebar-active-icon)",
                              }
                            : {
                                backgroundColor: "var(--crm-sidebar-pill-bg)",
                                color: "var(--crm-sidebar-pill-text)",
                              }
                        }
                        className="px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider"
                      >
                        {item.badge}
                      </span>
                    )}
                  </div>
                )}
              </Link>
            </div>
          );
        })}
      </div>

      {/* Sidebar Footer User Info & Theme Switcher */}
      <div
        style={{
          backgroundColor: "var(--crm-sidebar-footer-bg)",
          borderColor: "var(--crm-sidebar-border)",
        }}
        className="p-3 border-t space-y-2.5"
      >
        {!isCollapsed && (
          <div
            style={{
              backgroundColor: "var(--crm-sidebar-toggle-bg)",
              borderColor: "var(--crm-sidebar-toggle-border)",
            }}
            className="flex items-center justify-between p-1 rounded-xl text-[11px] font-bold border gap-1"
          >
            <button
              type="button"
              onClick={() => setThemeColor("forest")}
              style={
                isForest
                  ? {
                      backgroundColor: "var(--crm-sidebar-toggle-active-bg)",
                      color: "var(--crm-sidebar-toggle-active-text)",
                    }
                  : { color: "var(--crm-sidebar-toggle-inactive-text)" }
              }
              className={`flex-1 py-1.5 rounded-lg text-center transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                isForest ? "shadow-2xs font-black" : "hover:opacity-90"
              }`}
            >
              <span
                className="w-2 h-2 rounded-full border border-white/40"
                style={{ backgroundColor: isForest ? "#DAF1DE" : "#235347" }}
              />
              <span>Forest</span>
            </button>
            <button
              type="button"
              onClick={() => setThemeColor("emerald")}
              style={
                !isForest
                  ? {
                      backgroundColor: "var(--crm-sidebar-toggle-active-bg)",
                      color: "var(--crm-sidebar-toggle-active-text)",
                    }
                  : { color: "var(--crm-sidebar-toggle-inactive-text)" }
              }
              className={`flex-1 py-1.5 rounded-lg text-center transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                !isForest ? "shadow-2xs font-black" : "hover:opacity-90"
              }`}
            >
              <span
                className="w-2 h-2 rounded-full border border-white/40"
                style={{ backgroundColor: "#3AAA35" }}
              />
              <span>FACE</span>
            </button>
          </div>
        )}
        {!isCollapsed ? (
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                style={{
                  backgroundColor: "var(--crm-sidebar-avatar-bg)",
                  borderColor: "var(--crm-sidebar-avatar-border)",
                  color: "var(--crm-sidebar-avatar-text)",
                }}
                className="w-8 h-8 rounded-full font-black text-xs flex items-center justify-center border shrink-0"
              >
                {user?.name?.charAt(0) || "U"}
              </div>
              <div className="flex-1 min-w-0">
                <p
                  style={{ color: "var(--crm-sidebar-user-name)" }}
                  className="text-xs font-bold truncate"
                >
                  {user?.name || "Logged User"}
                </p>
                <p
                  style={{ color: "var(--crm-sidebar-user-role)" }}
                  className="text-[10px] truncate uppercase font-extrabold"
                >
                  {user?.role?.replace("_", " ") || "Sales Rep"}
                </p>
              </div>
            </div>
            <button
              onClick={() => logout()}
              className="crm-sidebar-logout-btn p-1.5 rounded-lg transition-colors cursor-pointer"
              title="Sign Out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <button
            onClick={() => logout()}
            style={{
              backgroundColor: "var(--crm-sidebar-avatar-bg)",
              borderColor: "var(--crm-sidebar-avatar-border)",
              color: "var(--crm-sidebar-avatar-text)",
            }}
            className="w-8 h-8 rounded-full font-black text-xs flex items-center justify-center mx-auto border cursor-pointer"
            title="Sign Out"
          >
            {user?.name?.charAt(0) || "U"}
          </button>
        )}
      </div>
    </aside>
  );
}
