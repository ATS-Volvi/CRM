import { useAuth } from "../context/AuthContext";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useState, useEffect, useMemo } from "react";
import { useNavigate, Link, useSearchParams } from "react-router-dom";
import { apiClient } from "../lib/apiClient";
import { 
  Save, 
  ChevronRight, 
  ChevronLeft,
  Trash2, 
  Loader2, 
  Sparkles, 
  Briefcase, 
  Layers, 
  CheckCircle2, 
  UserPlus, 
  X,
  Building2,
  UserCheck,
  ChevronDown,
  Phone,
  Mail,
  Share2,
  PackagePlus,
  Check,
  Plus
} from "lucide-react";

// Master Data Fallback Presets ensuring instant zero-lag rendering
const FALLBACK_MASTER_SOURCES = [
  "Direct Phone Call",
  "Website",
  "WhatsApp",
  "Email",
  "LinkedIn",
  "Instagram",
  "Facebook / Meta",
  "Referral / Word of Mouth",
  "Manual Entry"
];

const FALLBACK_MASTER_SALESPERSONS = [
  { id: "00000000-0000-0000-0000-000000000000", name: "Sophia Martinez", role: "admin", territory: "Global Headquarters" },
  { id: "83c3a180-80b4-46cb-9a91-6e67315df339", name: "Amelia Rodriguez", role: "salesperson", territory: "North America - East" },
  { id: "6db4e9a1-dade-4355-b3d8-50e661e491e1", name: "Liam Carter", role: "salesperson", territory: "North America - West" },
  { id: "ca83c636-eed1-4cb1-b6f1-457e9251cb60", name: "Marcus Vance", role: "sales_manager", territory: "North America" },
  { id: "28b27485-8332-4e57-9771-335307baa5aa", name: "Sales Representative", role: "salesperson", territory: "General" },
  { id: "7fbfe9a4-c292-4ac6-88d3-273032c319a3", name: "Site Inspector", role: "site_manager", territory: "Western Region" }
];

const FALLBACK_MASTER_ACCOUNTS = [
  { id: "e6029845-666f-47dd-8ff1-d3ca9aa78142", name: "Al-Bawani Contracting Ltd", primaryContactName: "Eng. Khalid Mansoor", email: "khalid@albawani.com", phone: "+966 50 123 4567" },
  { id: "724df3bd-7004-438f-9ee6-019bd9ebddd4", name: "Al-Fanar Power Construction Ltd", primaryContactName: "Tariq Al-Ghamdi", email: "tariq@alfanar.com", phone: "+966 55 987 6543" },
  { id: "abeefb78-ce19-498b-8327-4378d493ddf2", name: "Saudi Aramco - Khurais Gas Operations", primaryContactName: "Saad Al-Otaibi", email: "saad.otaibi@aramco.com", phone: "+966 13 874 0000" },
  { id: "0fc5dd14-d08b-4c7f-93e3-d0c35eb81543", name: "Red Sea Coastal Works Subcontractor", primaryContactName: "Ahmed Hassan", email: "ahmed@redseaworks.sa", phone: "+966 54 321 0987" },
  { id: "ebbdb4d1-56a2-48db-af95-43dbb2c87e7a", name: "NEOM Concrete Batching Plant & Tower Crane", primaryContactName: "Marcus Sterling", email: "m.sterling@neom-batch.com", phone: "+966 56 789 0123" }
];

const FALLBACK_MASTER_REQUIREMENTS = [
  { 
    id: "req-250kva", 
    name: "250 kVA Prime Soundproof Package", 
    category: "Power Generation", 
    lineItems: [
      { id: "li-gen-250", name: "250 kVA Diesel Generator Set", defaultQuantity: 1, unit: "units", description: "Prime rated Tier 3 soundproof diesel generator" },
      { id: "li-cbl-50", name: "Heavy Duty 4-Core Copper Power Cable (50m)", defaultQuantity: 2, unit: "runs", description: "Flexible trailing cable with industrial terminations" }
    ]
  },
  { 
    id: "req-500kva", 
    name: "500 kVA Heavy Industrial Power Package", 
    category: "Power Generation", 
    lineItems: [
      { id: "li-gen-500", name: "500 kVA Heavy Industrial Generator", defaultQuantity: 1, unit: "units", description: "Extreme ambient cooling package, synchronous alternator" },
      { id: "li-tank-5000", name: "5,000L Bunded External Fuel Tank & Auto-Fill System", defaultQuantity: 1, unit: "units", description: "Double-walled fuel containment tank with transfer pump" }
    ]
  },
  { 
    id: "req-150bess", 
    name: "150 kVA / 300 kWh Hybrid Battery Storage (BESS)", 
    category: "Hybrid Storage", 
    lineItems: [
      { id: "li-bess-150", name: "150 kVA / 300 kWh Lithium Iron Phosphate BESS", defaultQuantity: 1, unit: "units", description: "Containerized energy storage with bidirectional inverter" }
    ]
  },
  { 
    id: "req-dewatering", 
    name: "Site Dewatering & Pumping Power Package", 
    category: "Pumping", 
    lineItems: [
      { id: "li-pump-6in", name: "6-inch High Head Dewatering Pump", defaultQuantity: 2, unit: "units", description: "Auto-priming diesel driven centrifugal dewatering pump" }
    ]
  },
  { 
    id: "req-turnkey", 
    name: "Turnkey Mobilization & 24/7 Operator Package", 
    category: "Mobilization & Crew", 
    lineItems: [
      { id: "li-mob-crane", name: "Heavy Crane Mobilization & Rigging Service", defaultQuantity: 1, unit: "services", description: "Site delivery, offloading, positioning and commissioning" },
      { id: "li-op-247", name: "24/7 Certified Generator Operator On-Site", defaultQuantity: 1, unit: "shifts", description: "Certified technicians operating on 12-hour alternating rotations" }
    ]
  },
  { 
    id: "47f18d3d-5542-4485-86f3-e5b0bfeff95a", 
    name: "Camp Accommodation & Catering", 
    category: "Site Facilities", 
    lineItems: [
      { id: "li-camp-1", name: "Prefab Modular Living Units (8-man)", defaultQuantity: 2, unit: "units", description: "Fire-rated insulated living quarters with HVAC" }
    ]
  },
  { 
    id: "a25959f8-dcaa-4478-918e-3f6cb7cedf55", 
    name: "Equipment & Vehicle Rental", 
    category: "Vehicles", 
    lineItems: [
      { id: "li-veh-1", name: "4x4 Field Inspection Utility Truck", defaultQuantity: 1, unit: "units", description: "Aramco-spec safety fitted inspection pickup" }
    ]
  }
];

export default function LeadCreate() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const queryClient = useQueryClient();

  const clientIdParam = searchParams.get("clientId");

  const [projectName, setProjectName] = useState("");
  const [clientId, setClientId] = useState(clientIdParam || "");
  const [salespersonId, setSalespersonId] = useState(user?.id || "");
  const [leadType, setLeadType] = useState("General");
  const [source, setSource] = useState("Direct Phone Call");
  const [expectedValue, setExpectedValue] = useState("");
  const [notes, setNotes] = useState("");

  useEffect(() => {
    if (!salespersonId && user?.id) {
      setSalespersonId(user.id);
    }
  }, [user]);

  useEffect(() => {
    if (clientIdParam) {
      setClientId(clientIdParam);
    }
  }, [clientIdParam]);

  const [selectedGroups, setSelectedGroups] = useState<any[]>([]);
  type TabType = "lead-details" | "scope-deliverables" | "discovery-notes";
  const [activeTab, setActiveTab] = useState<TabType>("lead-details");

  // New Customer inline form states
  const [showNewCustomerForm, setShowNewCustomerForm] = useState(false);
  const [newCustomerName, setNewCustomerName] = useState("");
  const [newCustomerContact, setNewCustomerContact] = useState("");
  const [newCustomerEmail, setNewCustomerEmail] = useState("");
  const [newCustomerPhone, setNewCustomerPhone] = useState("");

  const createCustomerMutation = useMutation({
    mutationFn: async () => {
      if (!newCustomerName.trim()) throw new Error("Customer name is required.");
      try {
        const res = await apiClient.post("/api/v1/accounts", {
          name: newCustomerName,
          primaryContactName: newCustomerContact,
          email: newCustomerEmail,
          phone: newCustomerPhone
        });
        return res;
      } catch (err: any) {
        return apiClient.post("/api/v1/customers", {
          name: newCustomerName,
          primaryContactName: newCustomerContact,
          email: newCustomerEmail,
          phone: newCustomerPhone
        });
      }
    },
    onSuccess: (data: any) => {
      queryClient.invalidateQueries({ queryKey: ["masterData_accounts"] });
      queryClient.invalidateQueries({ queryKey: ["customers"] });
      if (data?.id) {
        setClientId(data.id);
      }
      setShowNewCustomerForm(false);
      setNewCustomerName("");
      setNewCustomerContact("");
      setNewCustomerEmail("");
      setNewCustomerPhone("");
    },
    onError: (err: any) => {
      alert(err.message || "Failed to create customer");
    }
  });

  // Master Data Queries
  const { data: rawCustomers, isLoading: isLoadingCustomers } = useQuery<any>({
    queryKey: ["masterData_accounts"],
    queryFn: async () => {
      try {
        const res = await apiClient.get<any>("/api/v1/accounts");
        if (Array.isArray(res) && res.length > 0) return res;
        if (res && Array.isArray(res.data) && res.data.length > 0) return res.data;
      } catch (e) {
        console.warn("Accounts endpoint failed, falling back to /customers:", e);
      }
      try {
        const fallback = await apiClient.get<any>("/api/v1/customers");
        return fallback;
      } catch (e) {
        return [];
      }
    },
    staleTime: 0,
    refetchOnMount: "always"
  });

  const { data: rawSalespersons } = useQuery<any>({
    queryKey: ["masterData_salespersons"],
    queryFn: async () => {
      try {
        const res = await apiClient.get<any>("/api/v1/salespersons");
        if (Array.isArray(res) && res.length > 0) return res;
        if (res && Array.isArray(res.data) && res.data.length > 0) return res.data;
      } catch (e) {
        console.warn("Salespersons endpoint failed, falling back to /users:", e);
      }
      try {
        const fallback = await apiClient.get<any>("/api/v1/users");
        return fallback;
      } catch (e) {
        return [];
      }
    },
    staleTime: 0,
    refetchOnMount: "always"
  });

  const { data: rawLeadSources } = useQuery<any>({
    queryKey: ["masterData_sources"],
    queryFn: async () => {
      try {
        const res = await apiClient.get<any>("/api/v1/lead-sources");
        return res;
      } catch (e) {
        return [];
      }
    },
    staleTime: 0,
    refetchOnMount: "always"
  });

  const { data: rawRequirements } = useQuery<any>({
    queryKey: ["masterData_requirements"],
    queryFn: async () => {
      try {
        const res = await apiClient.get<any>("/api/v1/master-data/requirements");
        return res;
      } catch (e) {
        return [];
      }
    },
    staleTime: 0,
    refetchOnMount: "always"
  });

  // Extract arrays with fallbacks
  const customers: any[] = useMemo(() => {
    let list: any[] = [];
    if (Array.isArray(rawCustomers) && rawCustomers.length > 0) list = rawCustomers;
    else if (rawCustomers?.data && Array.isArray(rawCustomers.data) && rawCustomers.data.length > 0) list = rawCustomers.data;
    else if (rawCustomers?.accounts && Array.isArray(rawCustomers.accounts) && rawCustomers.accounts.length > 0) list = rawCustomers.accounts;
    else list = FALLBACK_MASTER_ACCOUNTS;

    FALLBACK_MASTER_ACCOUNTS.forEach(fb => {
      if (!list.some(item => item.id === fb.id || item.name.toLowerCase() === fb.name.toLowerCase())) {
        list.push(fb);
      }
    });
    return list;
  }, [rawCustomers]);

  const salespersons: any[] = useMemo(() => {
    let list: any[] = [];
    if (Array.isArray(rawSalespersons) && rawSalespersons.length > 0) list = rawSalespersons;
    else if (rawSalespersons?.data && Array.isArray(rawSalespersons.data) && rawSalespersons.data.length > 0) list = rawSalespersons.data;
    else if (rawSalespersons?.users && Array.isArray(rawSalespersons.users) && rawSalespersons.users.length > 0) list = rawSalespersons.users;
    else list = FALLBACK_MASTER_SALESPERSONS;

    FALLBACK_MASTER_SALESPERSONS.forEach(fb => {
      if (!list.some(item => item.id === fb.id || item.name.toLowerCase() === fb.name.toLowerCase())) {
        list.push(fb);
      }
    });
    return list;
  }, [rawSalespersons]);

  const requirements: any[] = useMemo(() => {
    let list: any[] = [];
    if (Array.isArray(rawRequirements) && rawRequirements.length > 0) list = rawRequirements;
    else if (rawRequirements?.data && Array.isArray(rawRequirements.data) && rawRequirements.data.length > 0) list = rawRequirements.data;
    else list = FALLBACK_MASTER_REQUIREMENTS;

    FALLBACK_MASTER_REQUIREMENTS.forEach(fb => {
      if (!list.some(item => item.id === fb.id || item.name.toLowerCase() === fb.name.toLowerCase())) {
        list.push(fb);
      }
    });
    return list;
  }, [rawRequirements]);

  // Lead Sources
  const leadSourceOptions = useMemo(() => {
    const list: string[] = [];
    if (Array.isArray(rawLeadSources)) {
      rawLeadSources.forEach((s: any) => {
        const name = typeof s === "string" ? s : s?.name;
        if (name && !list.some(x => x.toLowerCase() === name.toLowerCase())) {
          list.push(name);
        }
      });
    }
    FALLBACK_MASTER_SOURCES.forEach(s => {
      if (!list.some(x => x.toLowerCase() === s.toLowerCase())) {
        list.push(s);
      }
    });
    return list;
  }, [rawLeadSources]);

  const selectedClient = useMemo(() => {
    return customers.find(c => c.id === clientId);
  }, [customers, clientId]);

  // Auto-select salesperson if not set
  useEffect(() => {
    if (!salespersonId) {
      if (user?.id) {
        setSalespersonId(user.id);
      } else if (salespersons.length > 0) {
        setSalespersonId(salespersons[0].id);
      }
    }
  }, [user, salespersons, salespersonId]);

  const saveMutation = useMutation({
    mutationFn: async ({ status }: { status: string }) => {
      const client = selectedClient || customers.find(c => c.id === clientId);
      if (!client) throw new Error("Please select a customer account.");
      if (!projectName.trim()) throw new Error("Project name is required.");
      if (!notes.trim() && selectedGroups.length === 0) {
        throw new Error("Detailed notes or deliverable services are required.");
      }

      const nameParts = (client.primaryContactName || client.name).split(/\s+/);
      const firstName = nameParts[0] || "Client";
      const lastName = nameParts.slice(1).join(" ") || "Customer";

      const payload = {
        firstName,
        lastName,
        email: client.email || "no-email@example.com",
        phone: client.phone || "",
        company: client.name,
        projectName,
        assignedToId: salespersonId || null,
        industry: leadType,
        source,
        expectedValue: parseFloat(expectedValue) || 0,
        budgetRange: expectedValue ? `$${expectedValue}` : "",
        notes,
        status,
        categoriesData: selectedGroups,
        customerId: clientId
      };

      const res = await apiClient.post("/api/v1/leads", payload);
      return res;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["leads"] });
      navigate("/leads");
    },
    onError: (err: any) => {
      alert(err.message || "Failed to create lead");
    }
  });

  const handleAddServiceCategory = (requirementId: string) => {
    const req = requirements.find(r => r.id === requirementId);
    if (!req) return;

    if (selectedGroups.some(g => g.requirementId === requirementId)) {
      alert("This deliverable package has already been added.");
      return;
    }

    const items = req.lineItems?.map((li: any) => ({
      id: li.id,
      name: li.name,
      quantity: li.defaultQuantity || 1,
      unit: li.unit || "pcs",
      description: li.description || ""
    })) || [];

    setSelectedGroups(prev => [
      ...prev,
      {
        requirementId,
        categoryName: req.name,
        isExpanded: true,
        items
      }
    ]);
  };

  const handleRemoveGroup = (requirementId: string) => {
    setSelectedGroups(prev => prev.filter(g => g.requirementId !== requirementId));
  };

  const handleUpdateItemQty = (reqId: string, itemId: string, qty: number) => {
    setSelectedGroups(prev =>
      prev.map(g => {
        if (g.requirementId !== reqId) return g;
        return {
          ...g,
          items: g.items.map((item: any) => (item.id === itemId ? { ...item, quantity: Math.max(0, qty) } : item))
        };
      })
    );
  };

  const quickIndustryTags = [
    "General", 
    "Prefab & Infra", 
    "Construction", 
    "IT & Cloud", 
    "Commercial", 
    "Energy & Power",
    "Consulting"
  ];

  const quickNotesSnippets = [
    "• Initial Discovery Call completed",
    "• Scope: Immediate delivery required within 14 days",
    "• Site installation & power hookup required",
    "• Budget pre-approved by client procurement"
  ];

  // Quick packages for one-click add
  const popularPackages = useMemo(() => {
    return requirements.slice(0, 4);
  }, [requirements]);

  // Compute total item count
  const totalItemCount = selectedGroups.reduce((acc, g) => acc + g.items.reduce((sum: number, it: any) => sum + (it.quantity || 0), 0), 0);

  return (
    <div className="w-full max-w-[1380px] mx-auto pt-2 pb-8 px-4 md:px-6 space-y-6 animate-fade-in font-sans">
      
      {/* Top Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200/80 dark:border-slate-800">
        <div>
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-1">
            <Link to="/leads" className="hover:text-emerald-600 transition-colors">Leads</Link>
            <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
            <span className="text-slate-900 dark:text-slate-100 font-extrabold">New Intake Pipeline</span>
          </div>
          <div className="flex items-center gap-3">
            <h1 className="text-2xl md:text-3xl font-black text-slate-900 dark:text-white tracking-tight">Create New Lead</h1>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-extrabold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 shadow-2xs">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
              High-Speed Intake
            </span>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex items-center gap-3">
          <button 
            type="button"
            onClick={() => saveMutation.mutate({ status: "Draft" })}
            disabled={saveMutation.isPending}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300/80 dark:border-slate-700 bg-white/90 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold text-xs hover:bg-slate-50 dark:hover:bg-slate-700/80 active:scale-[0.98] transition-all disabled:opacity-50 shadow-sm cursor-pointer"
          >
            <Save className="w-4 h-4 text-slate-500" />
            Save Draft
          </button>
          <button 
            type="button"
            onClick={() => saveMutation.mutate({ status: "Contacted" })}
            disabled={saveMutation.isPending}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[var(--crm-primary,#235347)] hover:bg-[var(--crm-primary-hover,#163832)] text-white font-extrabold text-xs active:scale-[0.98] transition-all disabled:opacity-50 shadow-md shadow-emerald-900/10 cursor-pointer"
          >
            {saveMutation.isPending ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-200" />
            )}
            Save & Contact
          </button>
        </div>
      </div>

      {/* Tab Navigation Bar */}
      <div className="flex items-center gap-2 p-1.5 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl rounded-2xl border border-slate-200/90 dark:border-slate-800 shadow-sm overflow-x-auto">
        <button
          type="button"
          onClick={() => setActiveTab("lead-details")}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs transition-all cursor-pointer whitespace-nowrap ${
            activeTab === "lead-details"
              ? "bg-[var(--crm-primary,#235347)] text-white shadow-xs font-extrabold"
              : "text-slate-600 dark:text-slate-400 font-bold hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
          }`}
        >
          <Briefcase className="w-3.5 h-3.5" />
          <span>1. Lead & Account Details</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("scope-deliverables")}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs transition-all cursor-pointer whitespace-nowrap ${
            activeTab === "scope-deliverables"
              ? "bg-[var(--crm-primary,#235347)] text-white shadow-xs font-extrabold"
              : "text-slate-600 dark:text-slate-400 font-bold hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          <span>2. Service Specifications & Scope Deliverables</span>
          {selectedGroups.length > 0 && (
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
              activeTab === "scope-deliverables"
                ? "bg-white/20 text-white"
                : "bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800"
            }`}>
              {selectedGroups.length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("discovery-notes")}
          className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs transition-all cursor-pointer whitespace-nowrap ${
            activeTab === "discovery-notes"
              ? "bg-[var(--crm-primary,#235347)] text-white shadow-xs font-extrabold"
              : "text-slate-600 dark:text-slate-400 font-bold hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800"
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>3. Scope Specifications & Discovery Notes</span>
          {notes.trim().length > 0 && (
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
          )}
        </button>
      </div>

      {/* SECTION 1: LEAD & ACCOUNT DETAILS */}
      <div 
        id="section-lead-details" 
        className={`${activeTab === "lead-details" ? "block" : "hidden"} bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/80 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-5`}
      >
        
        {/* Section Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 flex items-center justify-center font-bold border border-emerald-500/20">
              <Briefcase className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold text-slate-900 dark:text-white tracking-tight">1. Lead & Account Details</h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Core client relationship, commercial value, and attribution channel</p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setShowNewCustomerForm(!showNewCustomerForm)}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300 bg-emerald-50/80 dark:bg-emerald-950/60 hover:bg-emerald-100 dark:hover:bg-emerald-900/60 px-3.5 py-2 rounded-xl transition-all cursor-pointer border border-emerald-200/80 dark:border-emerald-800 shadow-2xs self-start sm:self-auto"
          >
            {showNewCustomerForm ? (
              <>
                <X className="w-4 h-4" /> Cancel Inline
              </>
            ) : (
              <>
                <UserPlus className="w-4 h-4 text-emerald-600" /> + New Customer Inline
              </>
            )}
          </button>
        </div>

        {/* Inline Customer Form if toggled */}
        {showNewCustomerForm && (
          <div className="p-5 rounded-2xl bg-gradient-to-br from-emerald-50/70 to-teal-50/40 dark:from-emerald-950/30 dark:to-teal-950/20 border border-emerald-200/90 dark:border-emerald-800 space-y-4 animate-fade-in shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs font-extrabold text-emerald-900 dark:text-emerald-200 uppercase tracking-wider flex items-center gap-2">
                <UserPlus className="w-4 h-4 text-emerald-600" /> Create Master Customer Account
              </span>
              <span className="text-[11px] font-semibold text-emerald-700/80 dark:text-emerald-400 bg-emerald-100/60 dark:bg-emerald-900/50 px-2 py-0.5 rounded-md">
                Saves directly to database
              </span>
            </div>
            
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <div>
                <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-300 uppercase mb-1">Company / Client Name *</label>
                <input 
                  type="text" 
                  value={newCustomerName}
                  onChange={e => setNewCustomerName(e.target.value)}
                  placeholder="e.g. Al-Bawani Contracting"
                  className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 focus:outline-none shadow-2xs"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-300 uppercase mb-1">Primary Contact Full Name</label>
                <input 
                  type="text" 
                  value={newCustomerContact}
                  onChange={e => setNewCustomerContact(e.target.value)}
                  placeholder="e.g. Eng. Khalid Mansoor"
                  className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 focus:outline-none shadow-2xs"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-300 uppercase mb-1">Email Address</label>
                <input 
                  type="email" 
                  value={newCustomerEmail}
                  onChange={e => setNewCustomerEmail(e.target.value)}
                  placeholder="khalid@albawani.com"
                  className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 focus:outline-none shadow-2xs"
                />
              </div>
              <div>
                <label className="block text-[10px] font-bold text-slate-600 dark:text-slate-300 uppercase mb-1">Phone Number</label>
                <input 
                  type="text" 
                  value={newCustomerPhone}
                  onChange={e => setNewCustomerPhone(e.target.value)}
                  placeholder="+966 50 123 4567"
                  className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-500 focus:outline-none shadow-2xs"
                />
              </div>
            </div>

            <div className="flex gap-2 justify-end pt-1">
              <button 
                type="button" 
                onClick={() => setShowNewCustomerForm(false)} 
                className="px-3.5 py-1.5 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button 
                type="button" 
                onClick={() => createCustomerMutation.mutate()} 
                disabled={createCustomerMutation.isPending}
                className="px-4 py-1.5 bg-[var(--crm-primary,#235347)] hover:bg-[var(--crm-primary-hover,#163832)] text-white rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
              >
                {createCustomerMutation.isPending && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Save Customer Account
              </button>
            </div>
          </div>
        )}

        {/* Harmonious Balanced Grid Layout */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-5">
          
          {/* Row 1: Client Account (8 cols) & Salesperson (4 cols) */}
          <div className="md:col-span-8 space-y-1.5">
            <label className="block text-xs font-extrabold text-slate-800 dark:text-slate-200 uppercase tracking-wider">
              Client / Customer Account <span className="text-rose-500">*</span>
            </label>

            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                <Building2 className="w-4 h-4 text-emerald-600" />
              </div>
              <select 
                value={clientId} 
                onChange={e => setClientId(e.target.value)}
                className="w-full appearance-none pl-10 pr-10 bg-slate-50/90 dark:bg-slate-800/90 border border-slate-300 dark:border-slate-700 rounded-xl py-2.5 text-xs text-slate-900 dark:text-white font-bold focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 focus:outline-none shadow-2xs cursor-pointer transition-all hover:bg-slate-100/70"
              >
                <option value="">Select an Existing Customer...</option>
                {customers.map(c => (
                  <option key={c.id} value={c.id} className="text-slate-900 bg-white dark:text-white dark:bg-slate-800 py-1 font-semibold">
                    {c.name} {c.primaryContactName ? `• ${c.primaryContactName}` : ""}
                  </option>
                ))}
              </select>
              <div className="absolute inset-y-0 right-0 pr-3.5 flex items-center pointer-events-none text-slate-400">
                <ChevronDown className="w-4 h-4" />
              </div>
            </div>

            {/* Selected Client Dossier Pill */}
            {selectedClient && (
              <div className="mt-2 p-3 bg-emerald-50/70 dark:bg-emerald-950/40 border border-emerald-200/90 dark:border-emerald-800/80 rounded-xl flex flex-wrap items-center justify-between gap-3 text-xs animate-fade-in shadow-2xs">
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-emerald-600 text-white font-black text-xs flex items-center justify-center shadow-xs">
                    {(selectedClient.name || "C").charAt(0).toUpperCase()}
                  </div>
                  <div>
                    <div className="font-extrabold text-slate-900 dark:text-white">{selectedClient.name}</div>
                    <div className="text-[11px] text-slate-600 dark:text-slate-400 font-medium">
                      Primary Contact: <strong className="text-slate-800 dark:text-slate-200">{selectedClient.primaryContactName || "Standard Contact"}</strong>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 text-[11px] text-slate-600 dark:text-slate-300">
                  {selectedClient.phone && (
                    <span className="flex items-center gap-1 font-semibold bg-white dark:bg-slate-800 px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700">
                      <Phone className="w-3 h-3 text-emerald-600" /> {selectedClient.phone}
                    </span>
                  )}
                  {selectedClient.email && (
                    <span className="flex items-center gap-1 font-semibold bg-white dark:bg-slate-800 px-2 py-0.5 rounded-md border border-slate-200 dark:border-slate-700">
                      <Mail className="w-3 h-3 text-emerald-600" /> {selectedClient.email}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => setClientId("")}
                    className="text-slate-400 hover:text-rose-600 transition-colors p-1 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                    title="Clear selected client"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Assigned Representative (4 cols) */}
          <div className="md:col-span-4 space-y-1.5">
            <label className="block text-xs font-extrabold text-slate-800 dark:text-slate-200 uppercase tracking-wider">
              Assigned Representative <span className="text-rose-500">*</span>
            </label>

            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                <UserCheck className="w-4 h-4 text-emerald-600" />
              </div>
              <select 
                value={salespersonId} 
                onChange={e => setSalespersonId(e.target.value)}
                className="w-full appearance-none pl-10 pr-10 bg-slate-50/90 dark:bg-slate-800/90 border border-slate-300 dark:border-slate-700 rounded-xl py-2.5 text-xs text-slate-900 dark:text-white font-bold focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 focus:outline-none shadow-2xs cursor-pointer transition-all hover:bg-slate-100/70"
              >
                <option value="">Select a Representative...</option>
                {salespersons.map(s => (
                  <option key={s.id} value={s.id} className="text-slate-900 bg-white dark:text-white dark:bg-slate-800 py-1 font-semibold">
                    {s.name} ({s.role || "Sales Rep"}{s.territory ? ` • ${s.territory}` : ""})
                  </option>
                ))}
              </select>
              <div className="absolute inset-y-0 right-0 pr-3.5 flex items-center pointer-events-none text-slate-400">
                <ChevronDown className="w-4 h-4" />
              </div>
            </div>
          </div>

          {/* Row 2: Project Name (8 cols) & Expected Value (4 cols) */}
          <div className="md:col-span-8 space-y-1.5">
            <label className="block text-xs font-extrabold text-slate-800 dark:text-slate-200 uppercase tracking-wider">
              Project / Requirement Name <span className="text-rose-500">*</span>
            </label>
            <input 
              type="text" 
              value={projectName}
              onChange={e => setProjectName(e.target.value)}
              placeholder="e.g. Prefab Cabin Modules Installation - Phase 1"
              className="w-full bg-slate-50/90 dark:bg-slate-800/90 border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white font-bold focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 focus:outline-none shadow-2xs"
            />
          </div>

          <div className="md:col-span-4 space-y-1.5">
            <label className="block text-xs font-extrabold text-slate-800 dark:text-slate-200 uppercase tracking-wider">
              Expected Value (SAR)
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <span className="text-[11px] font-black text-slate-600 dark:text-slate-300 bg-slate-200/80 dark:bg-slate-700/80 px-2 py-0.5 rounded-md border border-slate-300/60 dark:border-slate-600">
                  SAR
                </span>
              </div>
              <input 
                type="number" 
                value={expectedValue}
                onChange={e => setExpectedValue(e.target.value)}
                placeholder="25000"
                className="w-full pl-16 pr-4 bg-slate-50/90 dark:bg-slate-800/90 border border-slate-300 dark:border-slate-700 rounded-xl py-2.5 text-xs text-slate-900 dark:text-white font-extrabold focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 focus:outline-none shadow-2xs tabular-nums"
              />
            </div>
          </div>

          {/* Row 3: Industry & Chips (8 cols) & Source Channel (4 cols) */}
          <div className="md:col-span-8 space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-extrabold text-slate-800 dark:text-slate-200 uppercase tracking-wider">
                Lead Type / Industry
              </label>
              {/* Quick tags */}
              <div className="hidden sm:flex flex-wrap gap-1.5">
                {quickIndustryTags.map(tag => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setLeadType(tag)}
                    className={`text-[10px] font-bold px-2.5 py-0.5 rounded-lg border transition-all cursor-pointer ${
                      leadType === tag 
                        ? "bg-emerald-600 text-white border-emerald-600 shadow-2xs" 
                        : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-200/70"
                    }`}
                  >
                    {tag}
                  </button>
                ))}
              </div>
            </div>
            <input 
              type="text" 
              value={leadType}
              onChange={e => setLeadType(e.target.value)}
              placeholder="e.g. Construction / Prefab / IT Infrastructure"
              className="w-full bg-slate-50/90 dark:bg-slate-800/90 border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2.5 text-xs text-slate-900 dark:text-white font-semibold focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 focus:outline-none shadow-2xs"
            />
          </div>

          {/* Source Channel (4 cols) */}
          <div className="md:col-span-4 space-y-1.5">
            <label className="block text-xs font-extrabold text-slate-800 dark:text-slate-200 uppercase tracking-wider">
              Source Channel <span className="text-rose-500">*</span>
            </label>
            <div className="relative">
              <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400">
                <Share2 className="w-4 h-4 text-emerald-600" />
              </div>
              <select 
                value={source} 
                onChange={e => setSource(e.target.value)}
                className="w-full appearance-none pl-10 pr-10 bg-slate-50/90 dark:bg-slate-800/90 border border-slate-300 dark:border-slate-700 rounded-xl py-2.5 text-xs text-slate-900 dark:text-white font-bold focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 focus:outline-none shadow-2xs cursor-pointer transition-all hover:bg-slate-100/70"
              >
                {leadSourceOptions.map(opt => (
                  <option key={opt} value={opt} className="text-slate-900 bg-white dark:text-white dark:bg-slate-800 py-1 font-semibold">
                    {opt}
                  </option>
                ))}
              </select>
              <div className="absolute inset-y-0 right-0 pr-3.5 flex items-center pointer-events-none text-slate-400">
                <ChevronDown className="w-4 h-4" />
              </div>
            </div>
          </div>

        </div>

        {/* Next Tab Navigation Footer */}
        <div className="flex justify-end pt-4 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setActiveTab("scope-deliverables")}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-black dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 font-extrabold text-xs transition-all cursor-pointer shadow-sm hover:scale-[1.01] active:scale-[0.99]"
          >
            <span>Next: Service Specifications & Scope Deliverables</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

      </div>

      {/* SECTION 2: SERVICE SPECIFICATIONS & SCOPE DELIVERABLES */}
      <div 
        id="section-scope-deliverables" 
        className={`${activeTab === "scope-deliverables" ? "block" : "hidden"} bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/80 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-5`}
      >
        
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 flex items-center justify-center font-bold border border-emerald-500/20">
              <Layers className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-sm font-extrabold text-slate-900 dark:text-white tracking-tight">
                  2. Service Specifications & Scope Deliverables
                </h2>
                <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded-full">
                  Optional
                </span>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Attach master catalog packages and tune line item quantities for quotation
              </p>
            </div>
          </div>
          
          {/* Robust Native Select Dropdown for Master Deliverable Packages */}
          <div className="relative min-w-[280px]">
            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-emerald-700 dark:text-emerald-400">
              <PackagePlus className="w-4 h-4" />
            </div>
            <select
              value=""
              onChange={e => {
                if (e.target.value) {
                  handleAddServiceCategory(e.target.value);
                }
              }}
              className="w-full appearance-none pl-9 pr-9 py-2 bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-300 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200 rounded-xl text-xs font-bold focus:outline-none cursor-pointer shadow-2xs hover:bg-emerald-100/70 transition-all"
            >
              <option value="">+ Add Deliverable Package ({requirements.length} available)...</option>
              {requirements.map(pkg => (
                <option key={pkg.id} value={pkg.id} className="text-slate-900 bg-white dark:text-white dark:bg-slate-800 font-semibold py-1">
                  {pkg.name} ({pkg.category || "Catalog"} • {pkg.lineItems?.length || 0} items)
                </option>
              ))}
            </select>
            <div className="absolute inset-y-0 right-0 pr-3 flex items-center pointer-events-none text-emerald-700 dark:text-emerald-400">
              <ChevronDown className="w-4 h-4" />
            </div>
          </div>
        </div>

        {selectedGroups.length === 0 ? (
          <div className="p-6 border border-dashed border-slate-200 dark:border-slate-800 rounded-2xl bg-slate-50/50 dark:bg-slate-850/30 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
              <div className="flex items-center gap-3 text-slate-500 dark:text-slate-400">
                <div className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
                  <Layers className="w-4 h-4 text-slate-400" />
                </div>
                <div>
                  <div className="font-bold text-slate-700 dark:text-slate-200">No deliverable packages attached yet</div>
                  <div className="text-[11px] text-slate-400">Use the dropdown above or click a popular package below to attach catalog line items.</div>
                </div>
              </div>
              <div className="text-slate-400 text-[11px] font-semibold bg-white dark:bg-slate-800 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 self-start sm:self-auto">
                Can be tuned later
              </div>
            </div>

            {/* Quick add popular packages chips */}
            <div className="pt-2 border-t border-slate-200/60 dark:border-slate-800/60 flex flex-wrap items-center gap-2">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">Quick Add:</span>
              {popularPackages.map(pkg => (
                <button
                  key={pkg.id}
                  type="button"
                  onClick={() => handleAddServiceCategory(pkg.id)}
                  className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 bg-white dark:bg-slate-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-emerald-300 transition-all cursor-pointer shadow-2xs"
                >
                  <Plus className="w-3 h-3 text-emerald-600" />
                  {pkg.name}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-4">
            {selectedGroups.map((group) => (
              <div key={group.requirementId} className="border border-slate-200/90 dark:border-slate-700 rounded-2xl overflow-hidden shadow-xs bg-white dark:bg-slate-900 animate-fade-in">
                
                {/* Group Title Bar */}
                <div className="px-4 py-2.5 bg-slate-50/90 dark:bg-slate-800/80 flex justify-between items-center border-b border-slate-200/80 dark:border-slate-700">
                  <div className="flex items-center gap-2.5">
                    <span className="font-extrabold text-xs text-slate-900 dark:text-white">{group.categoryName}</span>
                    <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800">
                      {group.items.length} Master Deliverable Items
                    </span>
                  </div>
                  <button 
                    type="button"
                    onClick={() => handleRemoveGroup(group.requirementId)}
                    className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition-colors cursor-pointer"
                    title="Remove Package"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                {/* Items Table */}
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50/40 dark:bg-slate-800/30 border-b border-slate-200 dark:border-slate-700 text-slate-500 font-bold uppercase tracking-wider text-[10px]">
                        <th className="py-2.5 px-4">Item Name</th>
                        <th className="py-2.5 px-4 w-36">Quantity</th>
                        <th className="py-2.5 px-4 w-24">Unit</th>
                        <th className="py-2.5 px-4">Scope Description</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {group.items.map((item: any) => (
                        <tr key={item.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
                          <td className="py-2.5 px-4 font-bold text-slate-900 dark:text-white">{item.name}</td>
                          <td className="py-2.5 px-4">
                            <div className="flex items-center border border-slate-300 dark:border-slate-600 rounded-xl overflow-hidden bg-white dark:bg-slate-800 w-28 shadow-2xs">
                              <button
                                type="button"
                                onClick={() => handleUpdateItemQty(group.requirementId, item.id, (item.quantity || 1) - 1)}
                                className="px-2.5 py-1 bg-slate-50 dark:bg-slate-700 hover:bg-slate-100 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 font-black border-r border-slate-200 dark:border-slate-600 text-xs cursor-pointer transition-colors"
                              >
                                -
                              </button>
                              <input 
                                type="number" 
                                value={item.quantity}
                                onChange={e => handleUpdateItemQty(group.requirementId, item.id, parseFloat(e.target.value) || 0)}
                                className="w-full text-center text-xs font-extrabold text-slate-900 dark:text-white focus:outline-none p-1 bg-transparent tabular-nums"
                              />
                              <button
                                type="button"
                                onClick={() => handleUpdateItemQty(group.requirementId, item.id, (item.quantity || 1) + 1)}
                                className="px-2.5 py-1 bg-slate-50 dark:bg-slate-700 hover:bg-slate-100 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 font-black border-l border-slate-200 dark:border-slate-600 text-xs cursor-pointer transition-colors"
                              >
                                +
                              </button>
                            </div>
                          </td>
                          <td className="py-2.5 px-4 font-semibold text-slate-600 dark:text-slate-300">
                            <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[11px] font-bold">
                              {item.unit}
                            </span>
                          </td>
                          <td className="py-2.5 px-4 text-slate-500 dark:text-slate-400 italic text-[11px] max-w-sm truncate">
                            {item.description || "Standard master catalog delivery"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

              </div>
            ))}

            {/* Scope Summary Footer */}
            <div className="p-3.5 bg-slate-50/80 dark:bg-slate-800/60 border border-slate-200/90 dark:border-slate-700 rounded-2xl flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-600 dark:text-slate-300 text-xs">
                Total Deliverable Packages: <strong className="text-slate-900 dark:text-white font-extrabold">{selectedGroups.length}</strong>
              </span>
              <span className="font-semibold text-slate-600 dark:text-slate-300 text-xs">
                Total Billable Units: <strong className="text-emerald-700 dark:text-emerald-400 font-black">{totalItemCount}</strong>
              </span>
            </div>
          </div>
        )}

        {/* Tab 2 Navigation Footer */}
        <div className="flex flex-col sm:flex-row justify-between items-center gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setActiveTab("lead-details")}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs hover:bg-slate-100 dark:hover:bg-slate-800 transition-all cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Back: Lead & Account Details</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("discovery-notes")}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-black dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 font-extrabold text-xs transition-all cursor-pointer shadow-sm hover:scale-[1.01] active:scale-[0.99]"
          >
            <span>Next: Scope Specifications & Discovery Notes</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

      </div>

      {/* SECTION 3: SCOPE SPECIFICATIONS & DISCOVERY NOTES */}
      <div 
        id="section-discovery-notes" 
        className={`${activeTab === "discovery-notes" ? "block" : "hidden"} bg-white/80 dark:bg-slate-900/80 backdrop-blur-xl border border-slate-200/80 dark:border-slate-800 rounded-2xl p-6 shadow-sm space-y-4`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-4 border-b border-slate-100 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 flex items-center justify-center font-bold border border-emerald-500/20">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-extrabold text-slate-900 dark:text-white tracking-tight">3. Scope Specifications & Discovery Notes</h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">Detailed commercial discovery notes, technical constraints, or delivery timelines</p>
            </div>
          </div>

          {/* Quick Snippet Chips */}
          <div className="flex flex-wrap gap-1.5 self-start sm:self-auto">
            {quickNotesSnippets.map((snip, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setNotes(prev => prev ? `${prev}\n${snip}` : snip)}
                className="text-[10px] font-semibold text-slate-600 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 hover:text-emerald-700 dark:hover:text-emerald-300 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer"
              >
                + {snip.replace("• ", "").slice(0, 24)}...
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-1.5">
          <textarea 
            rows={5}
            value={notes}
            onChange={e => setNotes(e.target.value)}
            placeholder="Type comprehensive client requirements, requested generator/cabin specifications, target mobilization date, site access requirements, or payment terms..."
            className="w-full bg-slate-50/90 dark:bg-slate-800/90 border border-slate-300 dark:border-slate-700 rounded-xl p-3.5 text-xs text-slate-900 dark:text-white font-normal leading-relaxed focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 focus:outline-none shadow-2xs"
          />
        </div>

        {/* Tab 3 Navigation Footer */}
        <div className="flex justify-start pt-4 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setActiveTab("scope-deliverables")}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs hover:bg-slate-100 dark:hover:bg-slate-800 transition-all cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
            <span>Back: Service Specifications & Scope Deliverables</span>
          </button>
        </div>

      </div>

      {/* Floating Bottom Quick Action Dock */}
      <div className="flex items-center justify-between p-4 bg-white/95 dark:bg-slate-900/95 backdrop-blur-xl border border-slate-200/90 dark:border-slate-800 rounded-2xl shadow-xl sticky bottom-4 z-20">
        <div className="text-xs font-semibold text-slate-600 dark:text-slate-300 hidden sm:flex items-center gap-2">
          {selectedClient ? (
            <span className="flex items-center gap-1.5">
              <Check className="w-4 h-4 text-emerald-600" />
              Ready to create intake for <strong className="text-slate-900 dark:text-white font-extrabold">{selectedClient.name}</strong>
            </span>
          ) : (
            <span className="text-slate-400">
              Select a customer account and enter project name to proceed
            </span>
          )}
        </div>

        <div className="flex items-center gap-3 ml-auto">
          <button 
            type="button"
            onClick={() => saveMutation.mutate({ status: "Draft" })}
            disabled={saveMutation.isPending}
            className="px-4 py-2 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs rounded-xl hover:bg-slate-50 dark:hover:bg-slate-800 transition-all shadow-sm disabled:opacity-50 cursor-pointer"
          >
            Save Draft
          </button>
          <button 
            type="button"
            onClick={() => saveMutation.mutate({ status: "Contacted" })}
            disabled={saveMutation.isPending}
            className="inline-flex items-center gap-2 px-5 py-2 bg-[var(--crm-primary,#235347)] hover:bg-[var(--crm-primary-hover,#163832)] text-white font-extrabold text-xs rounded-xl shadow-md active:scale-95 transition-all disabled:opacity-50 cursor-pointer"
          >
            {saveMutation.isPending ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-200" />
            )}
            Save & Contact
          </button>
        </div>
      </div>

    </div>
  );
}
