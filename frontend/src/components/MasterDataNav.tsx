import { useState, useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  Package, BookOpen, LayoutTemplate, Target, ChevronRight,
  MessageSquare, Database, MapPin, Percent, Wrench, Layers, BarChart2,
  List, Building2, ShieldCheck, PhoneCall, Users
} from "lucide-react";
import { useAuth } from "../context/AuthContext";

interface NavItem {
  name: string;
  path: string;
  icon: React.ElementType;
  badge?: string;
  adminOnly?: boolean;
}

interface NavCategory {
  id: "catalog" | "architecture" | "governance";
  label: string;
  description: string;
  icon: React.ElementType;
  adminOnly?: boolean;
  items: NavItem[];
}

const MASTER_DATA_CATEGORIES: NavCategory[] = [
  {
    id: "catalog",
    label: "Catalog & Templates",
    description: "Products, site locations, pricing lists, and customer message/quote templates",
    icon: Package,
    items: [
      { name: "Line Item Catalog", path: "/master-data/catalog", icon: Package, badge: "Primary" },
      { name: "5-Min Call Questions", path: "/master-data/discovery-questions", icon: PhoneCall, badge: "Playbook" },
      { name: "Site Locations", path: "/master-data/locations", icon: MapPin, badge: "Mob/Demob" },
      { name: "Price Lists", path: "/price-book", icon: BookOpen },
      { name: "Message Templates", path: "/master-data/message-templates", icon: MessageSquare, badge: "WhatsApp" },
      { name: "Quote Templates", path: "/master-data/quote-templates", icon: LayoutTemplate },
    ],
  },
  {
    id: "architecture",
    label: "Service Architecture",
    description: "Service types, line items, pricing grid, and construction BOM items",
    icon: Wrench,
    items: [
      { name: "Service Types", path: "/master-data/requirements", icon: Wrench },
      { name: "Service Items", path: "/master-data/line-items", icon: Layers },
      { name: "Pricing Grid", path: "/master-data/pricing", icon: BarChart2 },
      { name: "Construction Items", path: "/master-data/construction-items", icon: Building2 },
      { name: "Technicians", path: "/master-data/technicians", icon: Users, badge: "Field", adminOnly: true },
    ],
  },
  {
    id: "governance",
    label: "Rules & KPIs",
    description: "Discount limits, lead sources, and team KPI targets",
    icon: ShieldCheck,
    adminOnly: true,
    items: [
      { name: "AI Intake Rules", path: "/master-data/intake-rules", icon: ShieldCheck, badge: "AI Gate", adminOnly: true },
      { name: "Channels & Integrations", path: "/master-data/channels", icon: MessageSquare, badge: "WhatsApp", adminOnly: true },
      { name: "Discount Rules", path: "/master-data/discount-rules", icon: Percent, adminOnly: true },
      { name: "Lead Sources", path: "/master-data/lead-sources", icon: List },
      { name: "KPI Master", path: "/master-data/kpis", icon: Target, adminOnly: true },
      { name: "KPI Assignments", path: "/master-data/kpi-assignments", icon: BarChart2, adminOnly: true },
    ],
  },
];

const ADMIN_ROLES = ["admin", "director", "sales_director", "sales_manager", "manager", "team_lead"];

function getCategoryForPath(pathname: string): NavCategory["id"] {
  for (const cat of MASTER_DATA_CATEGORIES) {
    if (cat.items.some((item) => pathname === item.path || pathname.startsWith(item.path + "/"))) {
      return cat.id;
    }
  }
  return "catalog";
}

/**
 * MasterDataNav — Unified horizontal navigation bar for all /master-data/* pages.
 * Uses a clean 2-level bar (Category tabs -> Sub-page pills) with no double sidebar.
 */
export function MasterDataNav() {
  const location = useLocation();
  const { user } = useAuth();
  const role: string = (user as any)?.role ?? "sales_rep";
  const isAdmin = ADMIN_ROLES.includes(role);

  const visibleCategories = MASTER_DATA_CATEGORIES.filter((c) => isAdmin || !c.adminOnly);
  const [activeCategoryId, setActiveCategoryId] = useState<NavCategory["id"]>(() =>
    getCategoryForPath(location.pathname)
  );

  useEffect(() => {
    setActiveCategoryId(getCategoryForPath(location.pathname));
  }, [location.pathname]);

  const activeCategory =
    visibleCategories.find((c) => c.id === activeCategoryId) ?? visibleCategories[0];

  const visibleItems = activeCategory.items.filter((item) => isAdmin || !item.adminOnly);

  return (
    <div className="space-y-4 mb-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="p-2.5 bg-[var(--crm-chip-light,#DAF1DE)] rounded-xl">
            <Database className="w-5 h-5 text-[var(--crm-primary,#235347)]" />
          </div>
          <div>
            <h2 className="text-xl font-bold text-[var(--crm-text-heading,#051F20)]">Master Data</h2>
            <p className="text-xs text-[var(--crm-text-muted,#5C746C)]">{activeCategory.description}</p>
          </div>
        </div>

        {/* Category Switcher */}
        <div className="inline-flex items-center bg-[var(--crm-primary-soft,#EDF8EF)] p-1 rounded-xl border border-[var(--crm-card-border,#DCECE0)] self-start sm:self-auto">
          {visibleCategories.map((cat) => {
            const CatIcon = cat.icon;
            const isSelected = cat.id === activeCategory.id;
            const firstPath = cat.items.find((i) => isAdmin || !i.adminOnly)?.path ?? "/master-data/catalog";
            return (
              <Link
                key={cat.id}
                to={firstPath}
                onClick={() => setActiveCategoryId(cat.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                  isSelected
                    ? "bg-white text-[var(--crm-primary,#235347)] shadow-xs"
                    : "text-slate-500 hover:text-slate-800"
                }`}
              >
                <CatIcon className="w-3.5 h-3.5" />
                <span>{cat.label}</span>
              </Link>
            );
          })}
        </div>
      </div>

      {/* Sub-page Pills */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2.5 border-b border-[var(--crm-card-border,#DCECE0)] no-scrollbar">
        {visibleItems.map((tab) => {
          const Icon = tab.icon;
          const isActive =
            location.pathname === tab.path || location.pathname.startsWith(tab.path + "/");
          return (
            <Link
              key={tab.path}
              to={tab.path}
              className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all shrink-0 ${
                isActive
                  ? "bg-[var(--crm-primary,#235347)] text-white shadow-xs"
                  : "bg-white hover:bg-[var(--crm-primary-soft,#EDF8EF)] text-slate-600 hover:text-[var(--crm-primary,#235347)] border border-[var(--crm-card-border,#DCECE0)]"
              }`}
            >
              <Icon className={`w-3.5 h-3.5 ${isActive ? "text-white" : "text-slate-400"}`} />
              <span>{tab.name}</span>
              {tab.badge && (
                <span
                  className={`text-[9px] font-black px-1.5 py-0.5 rounded-full ${
                    isActive ? "bg-white/20 text-white" : "bg-[var(--crm-chip-light,#DAF1DE)] text-[var(--crm-primary,#235347)]"
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </Link>
          );
        })}
      </div>
    </div>
  );
}

/**
 * MasterDataSidebar — Kept for backwards compatibility if referenced by MasterDataShell.
 * Only lists real, working routes (no dead links).
 */
export function MasterDataSidebar() {
  const location = useLocation();
  const { user } = useAuth();
  const role: string = (user as any)?.role ?? "sales_rep";
  const isAdmin = ADMIN_ROLES.includes(role);
  const visibleCategories = MASTER_DATA_CATEGORIES.filter((c) => isAdmin || !c.adminOnly);

  return (
    <aside className="w-56 shrink-0 flex flex-col gap-4 pr-2 h-full max-h-[calc(100vh-4rem)]">
      <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest px-2">Master Data</p>
      <div className="flex flex-col gap-5 overflow-y-auto no-scrollbar pb-10">
        {visibleCategories.map((group) => {
          const visibleItems = group.items.filter((i) => isAdmin || !i.adminOnly);
          if (visibleItems.length === 0) return null;
          return (
            <div key={group.id}>
              <p className="text-[9px] font-black text-slate-400 uppercase tracking-widest mb-1.5 px-2">
                {group.label}
              </p>
              <div className="flex flex-col gap-0.5">
                {visibleItems.map((item) => {
                  const Icon = item.icon;
                  const isActive =
                    location.pathname === item.path ||
                    location.pathname.startsWith(item.path + "/");
                  return (
                    <Link
                      key={item.path}
                      to={item.path}
                      className={`flex items-center gap-2.5 px-2.5 py-2 rounded-xl text-xs font-semibold transition-all group ${
                        isActive
                          ? "bg-[var(--crm-primary,#235347)] text-white shadow-sm"
                          : "text-slate-600 hover:bg-[var(--crm-primary-soft,#EDF8EF)] hover:text-[var(--crm-primary,#235347)]"
                      }`}
                    >
                      <Icon
                        className={`w-3.5 h-3.5 shrink-0 ${
                          isActive ? "text-white" : "text-slate-400 group-hover:text-slate-600"
                        }`}
                      />
                      <span className="flex-1 truncate">{item.name}</span>
                      {isActive && <ChevronRight className="w-3 h-3 text-white/70" />}
                    </Link>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </aside>
  );
}
