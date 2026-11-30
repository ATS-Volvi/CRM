import { useState, useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import {
  Package, Tag, Ruler, BookOpen, FileText, CreditCard, Truck, ShieldCheck,
  LayoutTemplate, UserPlus, GitBranch, Globe, Target, Settings, ChevronRight,
  MessageSquare, Database, MapPin, Zap, Percent, Wrench, Layers, BarChart2,
  List, Building2
} from "lucide-react";
import { useAuth } from "../context/AuthContext";

interface NavGroup {
  label: string;
  color: string;           // accent colour class for the section badge
  items: { name: string; path: string; icon: React.ElementType; badge?: string; adminOnly?: boolean }[];
}

// ─────────────────────────────────────────────
//  SALES TOOLS  –  used daily by salespeople
// ─────────────────────────────────────────────
const salesGroups: NavGroup[] = [
  {
    label: "Product & Pricing",
    color: "text-blue-600",
    items: [
      { name: "Line Item Catalog",       path: "/master-data/catalog",    icon: Package,   badge: "Primary" },
      { name: "Site Locations",          path: "/master-data/locations",  icon: MapPin,    badge: "Mob/Demob" },
      { name: "Price Lists",             path: "/price-book",             icon: BookOpen },
    ],
  },
  {
    label: "Quotation Terms",
    color: "text-emerald-600",
    items: [
      { name: "Payment Terms",           path: "/master-data/payment-terms",   icon: CreditCard },
      { name: "Delivery Terms",          path: "/master-data/delivery-terms",  icon: Truck },
      { name: "Warranty Terms",          path: "/master-data/warranty-terms",  icon: ShieldCheck },
    ],
  },
  {
    label: "Communications",
    color: "text-violet-600",
    items: [
      { name: "Message Templates",       path: "/master-data/message-templates", icon: MessageSquare, badge: "WhatsApp" },
    ],
  },
];

// ─────────────────────────────────────────────
//  ADMIN CONFIG  –  set once by admins/managers
// ─────────────────────────────────────────────
const adminGroups: NavGroup[] = [
  {
    label: "Rules & Governance",
    color: "text-amber-600",
    items: [
      { name: "Discount Rules",          path: "/master-data/discount-rules",  icon: Percent, adminOnly: true },
      { name: "Pipeline Stages",         path: "/master-data/pipeline-stages", icon: GitBranch, adminOnly: true },
      { name: "Industries",              path: "/master-data/industries",      icon: Globe },
      { name: "Lead Sources",            path: "/master-data/lead-sources",    icon: List },
    ],
  },
  {
    label: "Performance / KPIs",
    color: "text-rose-600",
    items: [
      { name: "KPI Master",              path: "/master-data/kpis",            icon: Target, adminOnly: true },
      { name: "KPI Assignments",         path: "/master-data/kpi-assignments", icon: BarChart2, adminOnly: true },
    ],
  },
  {
    label: "Service Architecture",
    color: "text-slate-600",
    items: [
      { name: "Service Types",           path: "/master-data/requirements",        icon: Wrench },
      { name: "Service Items",           path: "/master-data/line-items",          icon: Layers },
      { name: "Pricing Grid",            path: "/master-data/pricing",             icon: BarChart2 },
      { name: "Construction Items",      path: "/master-data/construction-items",  icon: Building2 },
    ],
  },
];

const ADMIN_ROLES = ["admin", "director", "sales_director", "sales_manager", "manager", "team_lead"];

export function MasterDataSidebar() {
  const location = useLocation();
  const { user } = useAuth();
  const role: string = (user as any)?.role ?? "sales_rep";
  const isAdmin = ADMIN_ROLES.includes(role);

  // Determine initial tab:  admins default to "Admin Config" if on an admin-only route
  const isAdminRoute = adminGroups.some(g =>
    g.items.some(i => location.pathname === i.path || location.pathname.startsWith(i.path + "/"))
  );
  const [activeTab, setActiveTab] = useState<"Sales Tools" | "Admin Config">(
    isAdminRoute ? "Admin Config" : "Sales Tools"
  );

  useEffect(() => {
    const onAdmin = adminGroups.some(g =>
      g.items.some(i => location.pathname === i.path || location.pathname.startsWith(i.path + "/"))
    );
    setActiveTab(onAdmin ? "Admin Config" : "Sales Tools");
  }, [location.pathname]);

  const currentGroups = activeTab === "Sales Tools" ? salesGroups : adminGroups;

  return (
    <aside className="w-56 shrink-0 flex flex-col gap-4 pr-2 h-full max-h-[calc(100vh-4rem)]">
      <div>
        <p className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-3 px-2">Settings</p>

        {/* Tab switcher */}
        <div className="flex bg-slate-100 p-1 rounded-lg mx-2 mb-1">
          <button
            onClick={() => setActiveTab("Sales Tools")}
            className={`flex-1 text-[10px] font-bold py-1.5 rounded-md transition-all ${
              activeTab === "Sales Tools"
                ? "bg-white text-[#2B5BA8] shadow-sm"
                : "text-slate-500 hover:text-slate-700"
            }`}
          >
            Sales Tools
          </button>
          {isAdmin && (
            <button
              onClick={() => setActiveTab("Admin Config")}
              className={`flex-1 text-[10px] font-bold py-1.5 rounded-md transition-all ${
                activeTab === "Admin Config"
                  ? "bg-white text-amber-700 shadow-sm"
                  : "text-slate-500 hover:text-slate-700"
              }`}
            >
              Admin Config
            </button>
          )}
        </div>

        {activeTab === "Admin Config" && (
          <p className="text-[9px] text-amber-600 font-semibold px-3 mt-1 leading-tight">
            ⚙️ Admin-only settings — changes affect all reps
          </p>
        )}
      </div>

      <div className="flex flex-col gap-5 overflow-y-auto no-scrollbar pb-10">
        {currentGroups.map((group) => {
          // Hide admin-only items for non-admins
          const visibleItems = isAdmin
            ? group.items
            : group.items.filter(i => !i.adminOnly);
          if (visibleItems.length === 0) return null;

          return (
            <div key={group.label}>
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
                          ? "bg-[#2B5BA8] text-white shadow-sm"
                          : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                      }`}
                    >
                      <Icon
                        className={`w-3.5 h-3.5 shrink-0 ${
                          isActive ? "text-white" : "text-slate-400 group-hover:text-slate-600"
                        }`}
                      />
                      <span className="flex-1 truncate">{item.name}</span>
                      {item.badge && (
                        <span
                          className={`text-[8px] font-black px-1.5 py-0.5 rounded-full ${
                            isActive ? "bg-white/20 text-white" : "bg-blue-100 text-blue-700"
                          }`}
                        >
                          {item.badge}
                        </span>
                      )}
                      {item.adminOnly && !isActive && (
                        <span className="text-[8px] font-black px-1 py-0.5 rounded-full bg-amber-100 text-amber-700">
                          Admin
                        </span>
                      )}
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

// Also keep the old top-tab nav for backward compat (used by BOM pages)
export function MasterDataNav() {
  const location = useLocation();
  const isTemplateStudio = location.pathname.startsWith("/master-data/quote-templates");
  
  const compactTabs = [
    { name: "Service Types", path: "/master-data/requirements" },
    { name: "Service Items", path: "/master-data/line-items" },
    { name: "Pricing Grid", path: "/master-data/pricing" },
    { name: "Construction Items", path: "/master-data/construction-items" },
    { name: "KPI Master", path: "/master-data/kpis" },
    { name: "KPI Assignments", path: "/master-data/kpi-assignments" },
    { name: "Price Lists", path: "/price-book" },
    { name: "Msg Templates", path: "/master-data/message-templates" },
  ];

  return (
    <div className="space-y-6 mb-6">
      {/* Settings Header */}
      <div className="flex items-center gap-3">
        <div className="p-2.5 bg-primary/10 rounded-xl">
          <Settings className="w-6 h-6 text-primary" />
        </div>
        <div>
          <h2 className="text-xl font-bold text-on-surface">Settings</h2>
          <p className="text-xs text-on-surface-variant">Manage workspace master data and AI quotation templates.</p>
        </div>
      </div>

      {/* Main Tabs */}
      <div className="flex items-center gap-6 border-b border-border px-1">
        <Link 
          to="/master-data/requirements"
          className={`pb-3 text-sm font-bold border-b-2 transition-colors flex items-center gap-2 ${
            !isTemplateStudio 
              ? "border-primary text-primary" 
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <Database className="w-4 h-4" />
          Master Data
        </Link>
        <Link 
          to="/master-data/quote-templates"
          className={`pb-3 text-sm font-bold border-b-2 transition-colors flex items-center gap-2 ${
            isTemplateStudio 
              ? "border-primary text-primary" 
              : "border-transparent text-muted-foreground hover:text-foreground"
          }`}
        >
          <LayoutTemplate className="w-4 h-4" />
          Template Studio
        </Link>
      </div>

      {/* Sub Tabs for Master Data */}
      {!isTemplateStudio && (
        <div className="flex items-center gap-1 overflow-x-auto pb-2 border-b border-border no-scrollbar pt-2">
          {compactTabs.map((tab) => {
            const isActive = location.pathname === tab.path;
            return (
              <Link
                key={tab.name}
                to={tab.path}
                className={`px-3.5 py-2 rounded-xl text-xs font-bold transition-all shrink-0 ${
                  isActive
                    ? "bg-primary text-white shadow-2xs"
                    : "bg-surface hover:bg-muted text-muted-foreground hover:text-foreground border border-border"
                }`}
              >
                {tab.name}
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
