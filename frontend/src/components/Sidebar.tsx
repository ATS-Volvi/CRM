import { useState, useEffect, useRef } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  ClipboardCheck,
  LayoutDashboard,
  Trello,
  FileText,
  Users,
  ChevronLeft,
  Database,
  ChevronRight,
  Search,
  Bell,
  LogOut,
  ChevronDown,
  Layers,
  Building2,
  Target,
  UserCheck,
  Shield,
  Briefcase,
  Megaphone,
  Wrench,
  ShieldAlert,
  Bot,
} from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useAuth } from "../context/AuthContext";
import { useBrand } from "../context/BrandContext";
import { useVolviAssist } from "../context/VolviAssistContext";
import { leadFilterApi } from "../api";

interface NavSubItem {
  label: string;
  path: string;
  icon: React.ElementType;
  badge?: string;
}

interface NavItem {
  label: string;
  path?: string;
  icon: React.ElementType;
  badge?: string;
  subItems?: NavSubItem[];
}

export function Sidebar({
  onOpenSearch,
  onOpenAi,
  onOpenNotifications,
}: {
  onOpenSearch?: () => void;
  onOpenAi?: () => void;
  onOpenNotifications?: () => void;
}) {
  const location = useLocation();
  const { user, logout } = useAuth();
  const { themeColor, setThemeColor } = useBrand();
  const { unreadCount } = useVolviAssist();

  const [isCollapsed, setIsCollapsed] = useState(() => {
    return localStorage.getItem("sidebar_collapsed") === "true";
  });
  const [flyoutGroup, setFlyoutGroup] = useState<string | null>(null);
  const asideRef = useRef<HTMLElement | null>(null);

  const toggleCollapse = () => {
    setIsCollapsed((prev) => {
      const next = !prev;
      localStorage.setItem("sidebar_collapsed", String(next));
      setFlyoutGroup(null);
      return next;
    });
  };

  const userRole = (user?.role || "admin").toLowerCase();

  const ALLOWED_FILTER_ROLES = ["admin", "director", "manager", "sales_manager"];
  const isFilterRoleAllowed = Boolean(user && ALLOWED_FILTER_ROLES.includes(userRole));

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
    { label: "Work Orders", path: "/work-orders", icon: Wrench },
  ];

  const hseOfficerNavItems: NavItem[] = [
    { label: "Site Inspections", path: "/site-inspections", icon: ClipboardCheck },
    { label: "Work Orders", path: "/work-orders", icon: Wrench },
  ];

  const technicianNavItems: NavItem[] = [
    { label: "My Work Orders", path: "/work-orders", icon: Wrench },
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
        ...(isFilterRoleAllowed
          ? [
              {
                label: "AI Intake Queue",
                path: "/held-emails",
                icon: ShieldAlert,
                badge: needsReviewCount > 0 ? String(needsReviewCount) : undefined,
              },
            ]
          : []),
        { label: "Campaigns", path: "/campaigns", icon: Megaphone },
      ],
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
      ],
    },
    ...(isFilterRoleAllowed
      ? [{ label: "Master Data", path: "/master-data/catalog", icon: Database }]
      : []),
  ];

  const primaryNavItems =
    userRole === "site_manager"
      ? siteManagerNavItems
      : userRole === "ops_manager"
      ? opsManagerNavItems
      : userRole === "hse_officer"
      ? hseOfficerNavItems
      : userRole === "technician"
      ? technicianNavItems
      : standardNavItems;

  const [openDropdowns, setOpenDropdowns] = useState<Record<string, boolean>>({
    "Sales Division": true,
    CRM: false,
  });

  const isRouteActive = (path?: string) => {
    if (!path) return false;
    if (path === "/") return location.pathname === "/";
    if (path.startsWith("/master-data")) return location.pathname.startsWith("/master-data");
    return location.pathname === path || location.pathname.startsWith(`${path}/`);
  };

  useEffect(() => {
    primaryNavItems.forEach((item) => {
      if (item.subItems?.some((sub) => isRouteActive(sub.path))) {
        setOpenDropdowns((prev) => ({ ...prev, [item.label]: true }));
      }
    });
    setFlyoutGroup(null);
  }, [location.pathname]);

  // Close collapsed flyout popover on outside click
  useEffect(() => {
    if (!flyoutGroup) return;
    const onDocClick = (e: MouseEvent) => {
      if (asideRef.current && !asideRef.current.contains(e.target as Node)) {
        setFlyoutGroup(null);
      }
    };
    document.addEventListener("mousedown", onDocClick);
    return () => document.removeEventListener("mousedown", onDocClick);
  }, [flyoutGroup]);

  const toggleDropdown = (label: string) => {
    if (isCollapsed) {
      setFlyoutGroup((prev) => (prev === label ? null : label));
      return;
    }
    setOpenDropdowns((prev) => ({ ...prev, [label]: !prev[label] }));
  };

  const isForest = themeColor !== "emerald";
  const shellBg = isForest ? "#0B2B26" : "#115342";
  const accentText = isForest ? "#8EB69B" : "#FCD34D";
  const pillFill = isForest ? "#DAF1DE" : "#FBD378";
  const pillText = "#0D3B2E";

  return (
    <aside
      ref={asideRef}
      style={{ backgroundColor: shellBg }}
      className={`${
        isCollapsed ? "w-[74px]" : "w-[268px]"
      } h-full flex flex-col justify-between text-white rounded-r-3xl transition-all duration-200 z-20 shrink-0 select-none shadow-lg relative`}
    >
      {/* Top Brand Header + Quick Controls */}
      <div className="p-3.5 space-y-3">
        <div className="flex items-center justify-between gap-2 px-1 pt-1">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              style={{ color: shellBg }}
              className="w-9 h-9 rounded-full bg-white flex items-center justify-center font-extrabold text-xs shrink-0 shadow-sm"
            >
              NX
            </div>
            {!isCollapsed && (
              <div className="min-w-0">
                <span className="font-extrabold text-sm tracking-tight block leading-none text-white">
                  NEXUS CRM
                </span>
                <span
                  style={{ color: accentText }}
                  className="text-xs font-semibold block mt-0.5 leading-none"
                >
                  {userRole === "sales_rep" ? "Sales OS Rep" : "Workspace OS"}
                </span>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={toggleCollapse}
            className="w-7 h-7 rounded-full hover:bg-white/10 flex items-center justify-center text-white/85 hover:text-white transition-colors hidden sm:flex cursor-pointer shrink-0"
            title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
          >
            {isCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>

        {/* Global Search, Copilot & Notifications */}
        <div className="space-y-2 pt-1">
          {onOpenSearch && (
            <button
              type="button"
              onClick={onOpenSearch}
              className={`w-full h-9 rounded-full bg-white/10 hover:bg-white/15 px-3 flex items-center ${
                isCollapsed ? "justify-center" : "justify-between"
              } text-xs font-semibold text-white/95 transition cursor-pointer`}
              title="Search (Ctrl+K)"
            >
              <span className="flex items-center gap-2">
                <Search className="w-4 h-4 shrink-0" />
                {!isCollapsed && <span>Search...</span>}
              </span>
              {!isCollapsed && <span className="text-xs text-white/75 font-mono">Ctrl+K</span>}
            </button>
          )}

          {isCollapsed ? (
            <div className="space-y-1.5">
              {onOpenAi && (
                <button
                  type="button"
                  onClick={onOpenAi}
                  className="w-full h-9 rounded-full bg-white/10 hover:bg-white/15 flex items-center justify-center cursor-pointer transition relative"
                  title="Volvi Copilot (Industrial RAG & Alerts)"
                >
                  <Bot className="w-4 h-4" />
                  {unreadCount > 0 && (
                    <span
                      style={{ backgroundColor: pillFill }}
                      className="w-2 h-2 rounded-full absolute top-1.5 right-2.5"
                    />
                  )}
                </button>
              )}
              {onOpenNotifications && (
                <button
                  type="button"
                  onClick={onOpenNotifications}
                  className="w-full h-9 rounded-full bg-white/10 hover:bg-white/15 flex items-center justify-center cursor-pointer transition"
                  title="Notifications"
                >
                  <Bell className="w-4 h-4" />
                </button>
              )}
            </div>
          ) : (
            (onOpenAi || onOpenNotifications) && (
              <div className="flex items-center gap-2">
                {onOpenAi && (
                  <button
                    type="button"
                    onClick={onOpenAi}
                    className="flex-1 h-9 rounded-full bg-white/10 hover:bg-white/15 px-3 flex items-center justify-between text-xs font-semibold text-white transition cursor-pointer"
                    title="Volvi Copilot (Industrial RAG & Alerts)"
                  >
                    <span className="flex items-center gap-2 truncate">
                      <Bot className="w-4 h-4 shrink-0" />
                      <span className="truncate">Volvi Copilot</span>
                    </span>
                    {unreadCount > 0 && (
                      <span
                        style={{ backgroundColor: pillFill, color: pillText }}
                        className="px-2 py-0.5 rounded-full text-xs font-bold leading-none"
                      >
                        {unreadCount > 99 ? "99+" : unreadCount}
                      </span>
                    )}
                  </button>
                )}

                {onOpenNotifications && (
                  <button
                    type="button"
                    onClick={onOpenNotifications}
                    className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/15 flex items-center justify-center shrink-0 text-white transition cursor-pointer"
                    title="Notifications"
                  >
                    <Bell className="w-4 h-4" />
                  </button>
                )}
              </div>
            )
          )}
        </div>
      </div>

      {/* Navigation List */}
      <nav
        className={`flex-1 py-2 space-y-2 ${
          isCollapsed
            ? "overflow-visible px-3"
            : "overflow-y-auto overflow-x-hidden pl-3.5 pr-0 no-scrollbar"
        }`}
      >
        {primaryNavItems.map((item) => {
          const Icon = item.icon;
          const hasSubItems = Boolean(item.subItems && item.subItems.length > 0);

          if (!hasSubItems) {
            const isItemActive = isRouteActive(item.path);

            if (isItemActive) {
              return (
                <Link
                  key={item.path}
                  to={item.path!}
                  style={{ color: shellBg }}
                  className={`${
                    isCollapsed
                      ? "w-full rounded-2xl px-0 justify-center bg-white"
                      : "crm-nav-cutout pl-4"
                  } h-11 flex items-center justify-between text-xs font-bold transition-all cursor-pointer`}
                  title={isCollapsed ? item.label : undefined}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon className="w-4 h-4 shrink-0" />
                    {!isCollapsed && <span className="truncate">{item.label}</span>}
                  </span>
                  {!isCollapsed && item.badge && (
                    <span
                      style={{ backgroundColor: pillFill, color: pillText }}
                      className="px-2 py-0.5 rounded-full text-xs font-bold leading-none"
                    >
                      {item.badge}
                    </span>
                  )}
                </Link>
              );
            }

            return (
              <div key={item.path} className={isCollapsed ? "" : "pr-3.5"}>
                <Link
                  to={item.path!}
                  className={`w-full h-10 ${
                    isCollapsed ? "justify-center px-0" : "justify-between px-4"
                  } rounded-full flex items-center text-xs font-semibold text-white/90 hover:bg-white/10 hover:text-white transition cursor-pointer`}
                  title={isCollapsed ? item.label : undefined}
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Icon className="w-4 h-4 shrink-0" />
                    {!isCollapsed && <span className="truncate">{item.label}</span>}
                  </span>
                  {!isCollapsed && item.badge && (
                    <span
                      style={{ backgroundColor: pillFill, color: pillText }}
                      className="px-2 py-0.5 rounded-full text-xs font-bold leading-none"
                    >
                      {item.badge}
                    </span>
                  )}
                </Link>
              </div>
            );
          }

          const isDropdownOpen = !!openDropdowns[item.label];
          const hasActiveChild = item.subItems!.some((sub) => isRouteActive(sub.path));

          if (isCollapsed) {
            const flyoutOpen = flyoutGroup === item.label;
            return (
              <div key={item.label} className="relative">
                <button
                  type="button"
                  onClick={() => toggleDropdown(item.label)}
                  style={hasActiveChild ? { color: shellBg } : undefined}
                  className={`w-full h-10 rounded-2xl flex items-center justify-center cursor-pointer transition ${
                    hasActiveChild ? "bg-white font-bold shadow-xs" : "text-white/90 hover:bg-white/10"
                  }`}
                  title={item.label}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                </button>

                {flyoutOpen && (
                  <div
                    style={{ backgroundColor: shellBg }}
                    className="absolute left-[68px] top-0 w-56 rounded-2xl p-2 shadow-2xl border border-white/15 space-y-1 z-50"
                  >
                    <div className="px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-white/60">
                      {item.label}
                    </div>
                    {item.subItems!.map((sub) => {
                      const SubIcon = sub.icon;
                      const isSubActive = isRouteActive(sub.path);
                      return (
                        <Link
                          key={sub.path}
                          to={sub.path}
                          onClick={() => setFlyoutGroup(null)}
                          style={isSubActive ? { color: shellBg } : undefined}
                          className={`w-full px-3 py-2 rounded-xl flex items-center justify-between text-xs transition cursor-pointer ${
                            isSubActive
                              ? "bg-white font-bold shadow-xs"
                              : "font-semibold text-white/90 hover:bg-white/10 hover:text-white"
                          }`}
                        >
                          <span className="flex items-center gap-2.5 min-w-0">
                            <SubIcon className="w-4 h-4 shrink-0" />
                            <span className="truncate">{sub.label}</span>
                          </span>
                          {sub.badge && (
                            <span
                              style={{ backgroundColor: pillFill, color: pillText }}
                              className="px-2 py-0.5 rounded-full text-xs font-bold leading-none"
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
            <div key={item.label} className="space-y-1.5 pr-3.5">
              <button
                type="button"
                onClick={() => toggleDropdown(item.label)}
                className={`w-full h-10 px-4 rounded-full flex items-center justify-between text-xs font-semibold transition cursor-pointer ${
                  hasActiveChild
                    ? "text-white bg-white/10"
                    : "text-white/95 hover:bg-white/10"
                }`}
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                  {hasActiveChild && !isDropdownOpen && (
                    <span
                      style={{ backgroundColor: pillFill }}
                      className="w-2 h-2 rounded-full shrink-0"
                    />
                  )}
                </span>
                <ChevronDown
                  className={`w-4 h-4 transition-transform duration-200 ${
                    isDropdownOpen ? "rotate-0" : "-rotate-90"
                  }`}
                />
              </button>

              {isDropdownOpen && (
                <div className="bg-white/10 rounded-3xl p-2 space-y-1">
                  {item.subItems!.map((sub) => {
                    const SubIcon = sub.icon;
                    const isSubActive = isRouteActive(sub.path);

                    return (
                      <Link
                        key={sub.path}
                        to={sub.path}
                        style={isSubActive ? { color: shellBg } : undefined}
                        className={`w-full px-3.5 rounded-2xl flex items-center justify-between text-xs transition cursor-pointer ${
                          isSubActive
                            ? "h-10 bg-white font-bold shadow-sm"
                            : "h-9 font-medium text-white/90 hover:bg-white/10 hover:text-white"
                        }`}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <SubIcon className="w-4 h-4 shrink-0" />
                          <span className="truncate">{sub.label}</span>
                        </span>
                        {sub.badge && (
                          <span
                            style={{ backgroundColor: pillFill, color: pillText }}
                            className="px-2 py-0.5 rounded-full text-xs font-bold leading-none"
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
        })}
      </nav>

      {/* Bottom Theme Toggle & User Profile */}
      <div className="p-3.5 space-y-3">
        {!isCollapsed && (
          <div className="bg-white/10 rounded-full p-1 flex items-center gap-1 text-xs font-bold">
            <button
              type="button"
              onClick={() => setThemeColor("forest")}
              style={isForest ? { backgroundColor: pillFill, color: pillText } : undefined}
              className={`flex-1 py-1.5 rounded-full transition cursor-pointer ${
                isForest ? "shadow-xs" : "text-white/90 hover:text-white"
              }`}
            >
              Forest
            </button>
            <button
              type="button"
              onClick={() => setThemeColor("emerald")}
              style={!isForest ? { backgroundColor: pillFill, color: pillText } : undefined}
              className={`flex-1 py-1.5 rounded-full transition cursor-pointer ${
                !isForest ? "shadow-xs" : "text-white/90 hover:text-white"
              }`}
            >
              FACE
            </button>
          </div>
        )}

        {!isCollapsed ? (
          <div className="flex items-center justify-between gap-2 px-1">
            <div className="flex items-center gap-2.5 min-w-0">
              <div
                style={{ color: shellBg }}
                className="w-9 h-9 rounded-full bg-white flex items-center justify-center font-extrabold text-xs shrink-0"
              >
                {user?.name?.charAt(0) || "U"}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-bold text-white truncate">
                  {user?.name || "Logged User"}
                </p>
                <p className="text-xs text-white/75 uppercase tracking-wide font-semibold truncate">
                  {user?.role?.replace("_", " ") || "Sales Rep"}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => logout()}
              className="p-1.5 rounded-lg text-white/80 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
              title="Sign Out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => logout()}
            style={{ color: shellBg }}
            className="w-9 h-9 rounded-full bg-white font-extrabold text-xs flex items-center justify-center mx-auto cursor-pointer"
            title="Sign Out"
          >
            {user?.name?.charAt(0) || "U"}
          </button>
        )}
      </div>
    </aside>
  );
}
