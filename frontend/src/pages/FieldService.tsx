import React, { useState, useMemo, useEffect } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Wrench,
  Search,
  Plus,
  Filter,
  Calendar,
  Clock,
  Building2,
  User,
  Users,
  CheckCircle2,
  AlertCircle,
  X,
  FileText,
  CalendarCheck,
  ChevronRight,
  MapPin,
  DollarSign,
  Tag,
  Trash2,
  Phone,
  PhoneCall,
  LogIn,
  LogOut,
  Edit2,
  AlertTriangle,
  BookOpen,
  Info,
  Check,
  Star,
  Mail,
  RefreshCw,
  UserCheck,
  Send,
  MessageSquare,
  Sparkles,
  Award,
  Briefcase
} from "lucide-react";
import { apiClient } from "../lib/apiClient";
import { useAuth } from "../context/AuthContext";
import {
  AppointmentCompletionModal,
  CompletionProofPayload,
} from "../components/AppointmentCompletionModal";

interface AccountSummary {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  industry?: string;
  primaryContactName?: string;
  contacts?: Array<{
    id: string;
    firstName?: string;
    lastName?: string;
    email?: string;
    phone?: string;
    role?: string;
  }>;
}

interface WorkOrderLineItem {
  id: string;
  lineItemNumber?: string;
  description?: string;
  status: string;
  quantity: number;
  unitPrice: number;
  totalPrice: number;
  priceBookEntryId?: string | null;
  priceBookEntry?: {
    id: string;
    sku: string;
    name: string;
    unitPrice?: number | null;
    minPrice?: number | null;
    maxPrice?: number | null;
    category?: string | null;
  } | null;
}

interface ServiceAppointment {
  id: string;
  appointmentNumber?: string;
  subject?: string;
  status: string;
  scheduledStartTime?: string;
  scheduledEndTime?: string;
  earliestStartTime?: string;
  dueDate?: string;
  city?: string;
  state?: string;
  checkedInAt?: string | null;
  checkedOutAt?: string | null;
  actualDuration?: number | null;
  checkInLat?: number | null;
  checkInLng?: number | null;
  checkOutLat?: number | null;
  checkOutLng?: number | null;
  statusReason?: string | null;
  completionNotes?: string | null;
  completionPhotos?: Array<{ dataUrl: string; fileName: string; takenAt: string }> | null;
  customerSignature?: string | null;
  signedByName?: string | null;
  serviceResource?: {
    id: string;
    name: string;
    resourceType?: string;
    phone?: string | null;
  };
}

interface ServiceResourceItem {
  id: string;
  name: string;
  resourceType: string;
  userId?: string | null;
  description?: string | null;
  isActive: boolean;
  location?: string | null;
  territory?: string | null;
  skills?: string[];
  certifications?: string[];
  experienceYearsWithCompany?: number;
  previousExperience?: string | null;
  attendanceStatus?: "On Duty" | "On Leave" | "Off Shift" | string;
  email?: string | null;
  phone?: string | null;
  averageRating?: number | null;
  feedbackCount?: number;
  user?: {
    id: string;
    name: string;
    email: string;
    role: string;
  };
  createdAt?: string;
}

interface RecommendedTechnicianItem {
  resource: ServiceResourceItem;
  isAvailable: boolean;
  conflictReason?: string | null;
  matchScore: number;
  matchReasons: string[];
}

interface WorkOrderNotificationItem {
  id: string;
  workOrderId: string;
  appointmentId?: string | null;
  type: string;
  recipientEmail?: string | null;
  recipientSource?: string | null;
  status: "Pending" | "Sent" | "Failed" | "Skipped" | "DryRun";
  skipReason?: string | null;
  attempts: number;
  lastError?: string | null;
  scheduledFor?: string | null;
  sentAt?: string | null;
  createdAt: string;
}

interface WorkOrderFeedbackItem {
  id: string;
  workOrderId: string;
  appointmentId?: string | null;
  serviceResourceId?: string | null;
  rating?: number | null;
  comment?: string | null;
  submittedAt?: string | null;
  createdAt: string;
  serviceResource?: {
    id: string;
    name: string;
  };
}

interface WorkOrder {
  id: string;
  workOrderNumber: string;
  workOrderType?: string;
  subject: string;
  description?: string;
  status: "New" | "In Progress" | "On Hold" | "Completed" | "Cannot Complete" | "Closed" | "Canceled" | string;
  priority: "Low" | "Medium" | "High" | "Critical" | string;
  accountId?: string;
  account?: AccountSummary;
  contact?: {
    id: string;
    firstName?: string;
    lastName?: string;
    email?: string;
    phone?: string;
  };
  owner?: {
    id: string;
    name?: string;
    email?: string;
  };
  startDate?: string;
  endDate?: string;
  duration?: number;
  durationInHours?: number;
  subtotal?: number;
  grandTotal?: number;
  street?: string;
  city?: string;
  state?: string;
  postalCode?: string;
  country?: string;
  primaryPhone?: string | null;
  phoneSource?: string | null;
  alternatePhone?: string | null;
  lineItems?: WorkOrderLineItem[];
  serviceAppointments?: ServiceAppointment[];
  createdAt: string;
}

const STATUS_PILLS: Record<string, string> = {
  New: "bg-blue-50 text-blue-700 border-blue-200",
  "In Progress": "bg-amber-50 text-amber-700 border-amber-200",
  "On Hold": "bg-purple-50 text-purple-700 border-purple-200",
  "Pending Approval": "bg-amber-100 text-amber-800 border-amber-300 font-semibold",
  Approved: "bg-teal-50 text-teal-700 border-teal-200 font-semibold",
  Completed: "bg-emerald-50 text-emerald-700 border-emerald-200",
  "Cannot Complete": "bg-rose-50 text-rose-700 border-rose-200",
  Closed: "bg-slate-100 text-slate-700 border-slate-300",
  Canceled: "bg-red-50 text-red-700 border-red-200",
};

const PRIORITY_BADGES: Record<string, string> = {
  Critical: "bg-red-50 text-red-700 border-red-200 font-semibold",
  High: "bg-orange-50 text-orange-700 border-orange-200 font-semibold",
  Medium: "bg-blue-50 text-blue-700 border-blue-200",
  Low: "bg-slate-100 text-slate-600 border-slate-200",
};

export default function FieldService() {
  const queryClient = useQueryClient();

  // Fetch PriceBook catalog entries
  const { data: priceBookEntries = [] } = useQuery<any[]>({
    queryKey: ["priceBook"],
    queryFn: async () => {
      const res = await apiClient.get("/api/v1/price-book");
      return Array.isArray(res) ? res : (res as any)?.data || [];
    },
  });

  // Filters & Search
  const [statusFilter, setStatusFilter] = useState<string>("ALL");
  const [priorityFilter, setPriorityFilter] = useState<string>("ALL");
  const [search, setSearch] = useState<string>("");

  const [searchParams] = useSearchParams();

  // Modals & Drawers
  const [selectedWorkOrderId, setSelectedWorkOrderId] = useState<string | null>(null);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isAppointmentModalOpen, setIsAppointmentModalOpen] = useState(false);
  const [isLineItemModalOpen, setIsLineItemModalOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<{ type: "ok" | "err"; msg: string } | null>(null);

  // New Work Order Form State
  const [formData, setFormData] = useState({
    subject: "",
    workOrderType: "Installation",
    priority: "Medium",
    status: "New",
    accountId: "",
    contactId: "",
    dealId: "",
    assetId: "",
    description: "",
    startDate: "",
    endDate: "",
    street: "",
    city: "",
    state: "",
    postalCode: "",
  });

  // Automatically open and pre-populate if directed from Asset or Deal with query params
  useEffect(() => {
    const action = searchParams.get("action");
    if (action === "new") {
      setFormData((prev) => ({
        ...prev,
        subject: searchParams.get("subject") || prev.subject,
        workOrderType: searchParams.get("type") || "Repair",
        accountId: searchParams.get("accountId") || prev.accountId,
        assetId: searchParams.get("assetId") || prev.assetId,
        dealId: searchParams.get("dealId") || prev.dealId,
      }));
      setIsCreateModalOpen(true);
    }
  }, [searchParams]);

  // New Line Item Form State
  const [lineItemFormData, setLineItemFormData] = useState<{
    description: string;
    quantity: number;
    unitPrice: number;
    status: string;
    priceBookEntryId?: string;
    isCustom: boolean;
  }>({
    description: "",
    quantity: 1,
    unitPrice: 0,
    status: "New",
    priceBookEntryId: "",
    isCustom: false,
  });
  const [selectedCatalogItem, setSelectedCatalogItem] = useState<any>(null);
  const [catalogSearch, setCatalogSearch] = useState<string>("");

  const { user } = useAuth();
  const isManagerOrAdmin = ["admin", "director", "manager", "sales_manager", "ops_manager"].includes(
    String(user?.role || "").toLowerCase()
  );

  // Assign / Reassign Modal State
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [selectedAppointmentForAssign, setSelectedAppointmentForAssign] = useState<any>(null);
  const [assignModalData, setAssignModalData] = useState({
    serviceResourceId: "",
    scheduledStartTime: "",
    scheduledEndTime: "",
    notifyCustomer: true,
  });
  const [assignConflictError, setAssignConflictError] = useState<string | null>(null);
  const [appointmentConflictError, setAppointmentConflictError] = useState<string | null>(null);
  const [completionAppointment, setCompletionAppointment] = useState<any>(null);

  // New Appointment Form State
  const [appointmentFormData, setAppointmentFormData] = useState({
    subject: "",
    status: "New",
    scheduledStartTime: "",
    scheduledEndTime: "",
    dueDate: "",
    description: "",
    serviceResourceId: "",
    notifyCustomer: true,
  });

  // Active Tab: "work-orders" | "service-resources"
  const [activeTab, setActiveTab] = useState<"work-orders" | "service-resources">("work-orders");

  // Service Resource Management States
  const [resourceSearch, setResourceSearch] = useState("");
  const [resourceTerritoryFilter, setResourceTerritoryFilter] = useState("ALL");
  const [isResourceModalOpen, setIsResourceModalOpen] = useState(false);
  const [isEditResourceModalOpen, setIsEditResourceModalOpen] = useState(false);
  const [editingResource, setEditingResource] = useState<ServiceResourceItem | null>(null);
  const [resourceFormData, setResourceFormData] = useState({
    userId: "",
    territory: "",
    skills: "",
    certifications: "",
    experienceYearsWithCompany: 0,
    previousExperience: "",
    attendanceStatus: "On Duty",
    resourceType: "Technician",
    isActive: true,
    description: "",
  });

  // Smart Recommendation States
  const [isRecommending, setIsRecommending] = useState(false);
  const [recommendedTechs, setRecommendedTechs] = useState<RecommendedTechnicianItem[]>([]);

  // Auto-recommendation handler
  const handleRecommendTechnician = async (isAssignModal: boolean = false) => {
    if (!selectedWorkOrderId) return;
    const start = isAssignModal ? assignModalData.scheduledStartTime : appointmentFormData.scheduledStartTime;
    const end = isAssignModal ? assignModalData.scheduledEndTime : appointmentFormData.scheduledEndTime;

    setIsRecommending(true);
    try {
      const params = new URLSearchParams();
      if (start) params.set("startTime", start);
      if (end) params.set("endTime", end);
      const res = await apiClient.get<RecommendedTechnicianItem[]>(
        `/api/v1/work-orders/${selectedWorkOrderId}/recommended-technicians?${params.toString()}`
      );
      const list = Array.isArray(res) ? res : (res as any)?.data || [];
      setRecommendedTechs(list);
      if (list.length > 0 && list[0].isAvailable) {
        const top = list[0];
        if (isAssignModal) {
          setAssignModalData((prev) => ({ ...prev, serviceResourceId: top.resource.id }));
        } else {
          setAppointmentFormData((prev) => ({ ...prev, serviceResourceId: top.resource.id }));
        }
        showToast("ok", `Recommended: ${top.resource.name} (${top.matchScore}% Match Score)`);
      } else if (list.length > 0) {
        showToast("err", "Technicians found, but have conflicts or are on leave. Review list.");
      } else {
        showToast("err", "No active technicians registered.");
      }
    } catch (err: any) {
      showToast("err", err.message || "Failed to recommend technicians.");
    } finally {
      setIsRecommending(false);
    }
  };

  const showToast = (type: "ok" | "err", msg: string) => {
    setToastMessage({ type, msg });
    setTimeout(() => setToastMessage(null), 4000);
  };

  // Fetch Service Resources
  const { data: serviceResourcesData } = useQuery({
    queryKey: ["service-resources"],
    queryFn: async () => {
      const res = await apiClient.get<ServiceResourceItem[]>("/api/v1/service-resources");
      return Array.isArray(res) ? res : [];
    },
  });
  const serviceResources: ServiceResourceItem[] = serviceResourcesData || [];

  // Fetch Available Users for Service Resource Creation
  const { data: availableUsersData } = useQuery({
    queryKey: ["service-resources-available-users"],
    queryFn: async () => {
      const res = await apiClient.get<any[]>("/api/v1/service-resources/available-users");
      return Array.isArray(res) ? res : [];
    },
    enabled: isResourceModalOpen,
  });
  const availableUsers: any[] = availableUsersData || [];

  // Create Service Resource Mutation
  const createServiceResourceMutation = useMutation({
    mutationFn: async (payload: any) => {
      return apiClient.post("/api/v1/service-resources", payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["service-resources"] });
      queryClient.invalidateQueries({ queryKey: ["service-resources-available-users"] });
      setIsResourceModalOpen(false);
      setResourceFormData({
        userId: "",
        territory: "",
        skills: "",
        certifications: "",
        experienceYearsWithCompany: 0,
        previousExperience: "",
        attendanceStatus: "On Duty",
        resourceType: "Technician",
        isActive: true,
        description: "",
      });
      showToast("ok", "Service resource created successfully!");
    },
    onError: (err: any) => {
      showToast("err", err.message || "Failed to create service resource.");
    },
  });

  // Update Service Resource Mutation
  const updateServiceResourceMutation = useMutation({
    mutationFn: async ({ id, payload }: { id: string; payload: any }) => {
      return apiClient.put(`/api/v1/service-resources/${id}`, payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["service-resources"] });
      setIsEditResourceModalOpen(false);
      setEditingResource(null);
      showToast("ok", "Service resource updated successfully!");
    },
    onError: (err: any) => {
      showToast("err", err.message || "Failed to update service resource.");
    },
  });

  // Check-In Appointment Mutation
  const checkInAppointmentMutation = useMutation({
    mutationFn: async ({
      workOrderId,
      appointmentId,
    }: {
      workOrderId: string;
      appointmentId: string;
    }) => {
      return apiClient.put(`/api/v1/work-orders/${workOrderId}/appointments/${appointmentId}`, {
        action: "check-in",
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["work-orders"] });
      queryClient.invalidateQueries({ queryKey: ["work-order-detail", selectedWorkOrderId] });
      showToast("ok", "Technician checked in successfully!");
    },
    onError: (err: any) => {
      showToast("err", err.message || "Failed to check in.");
    },
  });

  // Check-Out Appointment Mutation (supports optional completion proof)
  const checkOutAppointmentMutation = useMutation({
    mutationFn: async ({
      workOrderId,
      appointmentId,
      proof,
    }: {
      workOrderId: string;
      appointmentId: string;
      proof?: CompletionProofPayload;
    }) => {
      return apiClient.put(`/api/v1/work-orders/${workOrderId}/appointments/${appointmentId}`, {
        action: "check-out",
        ...(proof || {}),
      });
    },
    onSuccess: () => {
      setCompletionAppointment(null);
      queryClient.invalidateQueries({ queryKey: ["work-orders"] });
      queryClient.invalidateQueries({ queryKey: ["work-order-detail", selectedWorkOrderId] });
      showToast("ok", "Technician checked out successfully! Appointment completed.");
    },
    onError: (err: any) => {
      showToast("err", err.message || "Failed to check out.");
    },
  });

  // Create Draft Invoice from Work Order (Managers/Admins/Ops only)
  const createInvoiceMutation = useMutation({
    mutationFn: async (workOrderId: string) => {
      return apiClient.post<any>(`/api/v1/work-orders/${workOrderId}/create-invoice`, {});
    },
    onSuccess: (res: any) => {
      queryClient.invalidateQueries({ queryKey: ["invoices"] });
      showToast("ok", res?.message || "Draft invoice created!");
    },
    onError: (err: any) => {
      showToast("err", err?.response?.data?.message || err?.message || "Failed to create draft invoice.");
    },
  });

  // Fetch Accounts for dropdown
  const { data: accountsData } = useQuery({
    queryKey: ["accounts-lookup"],
    queryFn: async () => {
      const res = await apiClient.get<any[]>("/api/v1/accounts");
      return Array.isArray(res) ? res : [];
    },
  });

  const accounts: AccountSummary[] = accountsData || [];

  // Fetch Work Orders
  const { data: workOrdersData, isLoading } = useQuery({
    queryKey: ["work-orders", statusFilter, priorityFilter, search],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (statusFilter !== "ALL") params.set("status", statusFilter);
      if (priorityFilter !== "ALL") params.set("priority", priorityFilter);
      if (search.trim()) params.set("search", search.trim());

      const res = await apiClient.get<WorkOrder[]>(`/api/v1/work-orders?${params.toString()}`);
      return Array.isArray(res) ? res : [];
    },
  });

  const workOrders: WorkOrder[] = workOrdersData || [];

  // Fetch detailed work order when drawer is open
  const { data: activeWorkOrder, isLoading: isLoadingDetail } = useQuery({
    queryKey: ["work-order-detail", selectedWorkOrderId],
    queryFn: async () => {
      if (!selectedWorkOrderId) return null;
      const res = await apiClient.get<WorkOrder>(`/api/v1/work-orders/${selectedWorkOrderId}`);
      return res;
    },
    enabled: !!selectedWorkOrderId,
  });

  // Create Work Order Mutation
  const createMutation = useMutation({
    mutationFn: async (newWO: typeof formData) => {
      return apiClient.post("/api/v1/work-orders", {
        ...newWO,
        workOrderType: newWO.workOrderType || "Installation",
        accountId: newWO.accountId || null,
        contactId: newWO.contactId || null,
        dealId: newWO.dealId || null,
        assetId: newWO.assetId || null,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["work-orders"] });
      setIsCreateModalOpen(false);
      setFormData({
        subject: "",
        workOrderType: "Installation",
        description: "",
        accountId: "",
        contactId: "",
        dealId: "",
        assetId: "",
        status: "New",
        priority: "Medium",
        startDate: "",
        endDate: "",
        street: "",
        city: "",
        state: "",
        postalCode: "",
      });
      showToast("ok", "Work order created successfully!");
    },
    onError: (err: any) => {
      showToast("err", err.message || "Failed to create work order.");
    },
  });

  const [isEditingAlternatePhone, setIsEditingAlternatePhone] = useState(false);
  const [alternatePhoneInput, setAlternatePhoneInput] = useState("");

  // Quick Update Status Mutation
  const updateStatusMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      return apiClient.put(`/api/v1/work-orders/${id}`, { status });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["work-orders"] });
      queryClient.invalidateQueries({ queryKey: ["work-order-detail", selectedWorkOrderId] });
      showToast("ok", "Work order status updated.");
    },
    onError: (err: any) => {
      showToast("err", err.message || "Failed to update status.");
    },
  });

  // Generic Update Work Order Mutation
  const updateWorkOrderMutation = useMutation({
    mutationFn: async ({ id, payload }: { id: string; payload: any }) => {
      return apiClient.put(`/api/v1/work-orders/${id}`, payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["work-orders"] });
      queryClient.invalidateQueries({ queryKey: ["work-order-detail", selectedWorkOrderId] });
      showToast("ok", "Work order updated successfully.");
      setIsEditingAlternatePhone(false);
    },
    onError: (err: any) => {
      showToast("err", err.message || "Failed to update work order.");
    },
  });

  // Schedule Appointment Mutation
  const createAppointmentMutation = useMutation({
    mutationFn: async (payload: any) => {
      if (!selectedWorkOrderId) throw new Error("No work order selected");
      return apiClient.post(`/api/v1/work-orders/${selectedWorkOrderId}/appointments`, {
        ...payload,
        serviceResourceId: payload.serviceResourceId || null,
        notifyCustomer: payload.notifyCustomer !== false,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["work-orders"] });
      queryClient.invalidateQueries({ queryKey: ["work-order-detail", selectedWorkOrderId] });
      queryClient.invalidateQueries({ queryKey: ["work-order-notifications", selectedWorkOrderId] });
      setIsAppointmentModalOpen(false);
      setAppointmentConflictError(null);
      setAppointmentFormData({
        subject: "",
        status: "New",
        scheduledStartTime: "",
        scheduledEndTime: "",
        dueDate: "",
        description: "",
        serviceResourceId: "",
        notifyCustomer: true,
      });
      showToast("ok", "Appointment scheduled successfully!");
    },
    onError: (err: any) => {
      const msg = err.response?.data?.message || err.message || "Failed to schedule appointment.";
      setAppointmentConflictError(msg);
      showToast("err", msg);
    },
  });

  // Assign / Reassign Appointment Mutation
  const assignAppointmentMutation = useMutation({
    mutationFn: async ({ workOrderId, appointmentId, payload }: any) => {
      return apiClient.put(`/api/v1/work-orders/${workOrderId}/appointments/${appointmentId}`, payload);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["work-orders"] });
      queryClient.invalidateQueries({ queryKey: ["work-order-detail", selectedWorkOrderId] });
      queryClient.invalidateQueries({ queryKey: ["work-order-notifications", selectedWorkOrderId] });
      setIsAssignModalOpen(false);
      setSelectedAppointmentForAssign(null);
      setAssignConflictError(null);
      showToast("ok", "Technician assignment updated successfully!");
    },
    onError: (err: any) => {
      const msg = err.response?.data?.message || err.message || "Failed to update technician assignment.";
      setAssignConflictError(msg);
      showToast("err", msg);
    },
  });

  // Query Customer Notifications for Drawer
  const { data: workOrderNotifications = [] } = useQuery({
    queryKey: ["work-order-notifications", selectedWorkOrderId],
    queryFn: async () => {
      if (!selectedWorkOrderId) return [];
      const res = await apiClient.get<WorkOrderNotificationItem[]>(
        `/api/v1/work-orders/${selectedWorkOrderId}/notifications`
      );
      return Array.isArray(res) ? res : [];
    },
    enabled: !!selectedWorkOrderId,
  });

  // Resend Notification Mutation
  const resendNotificationMutation = useMutation({
    mutationFn: async ({ workOrderId, notificationId }: any) => {
      return apiClient.post(
        `/api/v1/work-orders/${workOrderId}/notifications/${notificationId}/resend`,
        {}
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["work-order-notifications", selectedWorkOrderId] });
      showToast("ok", "Notification resent successfully!");
    },
    onError: (err: any) => {
      showToast("err", err.response?.data?.message || err.message || "Failed to resend notification.");
    },
  });

  // Query Customer Feedbacks for Drawer
  const { data: workOrderFeedbacks = [] } = useQuery({
    queryKey: ["work-order-feedbacks", selectedWorkOrderId],
    queryFn: async () => {
      if (!selectedWorkOrderId) return [];
      const res = await apiClient.get<WorkOrderFeedbackItem[]>(
        `/api/v1/work-orders/${selectedWorkOrderId}/feedback`
      );
      return Array.isArray(res) ? res : [];
    },
    enabled: !!selectedWorkOrderId,
  });

  // Customer email resolution for active work order
  const customerEmailResolved = useMemo(() => {
    if (!activeWorkOrder) return null;
    if (activeWorkOrder.contact?.email && activeWorkOrder.contact.email.trim() !== "") {
      return { email: activeWorkOrder.contact.email.trim(), source: "contact" };
    }
    if (activeWorkOrder.account?.email && activeWorkOrder.account.email.trim() !== "") {
      return { email: activeWorkOrder.account.email.trim(), source: "account" };
    }
    return null;
  }, [activeWorkOrder]);

  // Add Line Item Mutation
  const addLineItemMutation = useMutation({
    mutationFn: async (payload: any) => {
      if (!selectedWorkOrderId) throw new Error("No work order selected");
      return apiClient.post(`/api/v1/work-orders/${selectedWorkOrderId}/line-items`, payload);
    },
    onSuccess: (res: any) => {
      queryClient.invalidateQueries({ queryKey: ["work-orders"] });
      queryClient.invalidateQueries({ queryKey: ["work-order-detail", selectedWorkOrderId] });
      queryClient.invalidateQueries({ queryKey: ["approvals"] });
      setIsLineItemModalOpen(false);
      setLineItemFormData({
        description: "",
        quantity: 1,
        unitPrice: 0,
        status: "New",
        priceBookEntryId: "",
        isCustom: false,
      });
      setSelectedCatalogItem(null);
      setCatalogSearch("");
      if (res?.approvalRequired) {
        showToast("ok", "Line item added! Price below catalog floor routed to Manager Approvals.");
      } else {
        showToast("ok", "Line item added successfully!");
      }
    },
    onError: (err: any) => {
      showToast("err", err.message || "Failed to add line item.");
    },
  });

  // Delete Line Item Mutation
  const deleteLineItemMutation = useMutation({
    mutationFn: async (lineItemId: string) => {
      if (!selectedWorkOrderId) throw new Error("No work order selected");
      return apiClient.delete(
        `/api/v1/work-orders/${selectedWorkOrderId}/line-items/${lineItemId}`
      );
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["work-orders"] });
      queryClient.invalidateQueries({ queryKey: ["work-order-detail", selectedWorkOrderId] });
      showToast("ok", "Line item removed successfully.");
    },
    onError: (err: any) => {
      showToast("err", err.message || "Failed to delete line item.");
    },
  });

  // Filter resources for service resources tab
  const filteredResources = useMemo(() => {
    return serviceResources.filter((r) => {
      const matchSearch =
        !resourceSearch.trim() ||
        r.name.toLowerCase().includes(resourceSearch.toLowerCase()) ||
        (r.email && r.email.toLowerCase().includes(resourceSearch.toLowerCase())) ||
        (r.skills && r.skills.some((s) => s.toLowerCase().includes(resourceSearch.toLowerCase())));
      const matchTerritory =
        resourceTerritoryFilter === "ALL" ||
        (r.territory && r.territory === resourceTerritoryFilter) ||
        (r.location && r.location === resourceTerritoryFilter);
      return matchSearch && matchTerritory;
    });
  }, [serviceResources, resourceSearch, resourceTerritoryFilter]);

  // Distinct territories list for filtering
  const distinctTerritories = useMemo(() => {
    const set = new Set<string>();
    serviceResources.forEach((r) => {
      const t = r.territory || r.location;
      if (t) set.add(t);
    });
    return Array.from(set);
  }, [serviceResources]);

  // Filter contacts for selected account
  const selectedAccount = useMemo(() => {
    return accounts.find((a) => a.id === formData.accountId);
  }, [accounts, formData.accountId]);

  const availableContacts = useMemo(() => {
    if (selectedAccount?.contacts && selectedAccount.contacts.length > 0) {
      return selectedAccount.contacts;
    }
    return accounts.flatMap((a) => a.contacts || []);
  }, [selectedAccount, accounts]);

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.subject.trim()) {
      showToast("err", "Subject is required.");
      return;
    }
    createMutation.mutate(formData);
  };

  const handleAppointmentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    createAppointmentMutation.mutate(appointmentFormData);
  };

  // Metrics summary
  const totalCount = workOrders.length;
  const inProgressCount = workOrders.filter((w) => w.status === "In Progress").length;
  const completedCount = workOrders.filter((w) => w.status === "Completed").length;
  const criticalCount = workOrders.filter((w) => w.priority === "Critical" || w.priority === "High").length;

  return (
    <div className="w-full px-6 md:px-8 py-6 space-y-6 min-h-screen zen-subtle-glow">
      {/* Toast Alert */}
      {toastMessage && (
        <div
          className={`fixed bottom-6 right-6 z-50 flex items-center gap-2 px-4 py-3 rounded-lg shadow-lg border text-xs font-semibold animate-fade-in ${toastMessage.type === "ok"
            ? "bg-emerald-50 text-emerald-800 border-emerald-300"
            : "bg-red-50 text-red-800 border-red-300"
            }`}
        >
          {toastMessage.type === "ok" ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          ) : (
            <AlertCircle className="w-4 h-4 text-red-600" />
          )}
          <span>{toastMessage.msg}</span>
          <button
            onClick={() => setToastMessage(null)}
            className="ml-2 text-slate-400 hover:text-slate-600"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Header Bar — matches Pre-Sales Leads signature layout */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-1">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[var(--crm-chip-light,#DAF1DE)] text-[var(--crm-primary,#235347)] flex items-center justify-center shrink-0">
            <Wrench className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
                Field Service &amp; Work Orders
              </h1>
              <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-[var(--crm-chip-light,#DAF1DE)] text-[var(--crm-primary,#235347)]">
                Live Dispatch
              </span>
            </div>
            <p className="text-xs text-[var(--crm-text-muted,#5C746C)] mt-0.5">
              Manage dispatch, on-site service appointments, work order line items, and maintenance schedules.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {/* Tab Navigation */}
          <div className="inline-flex items-center bg-white p-1 rounded-full border border-slate-200 shadow-2xs">
            <button
              onClick={() => setActiveTab("work-orders")}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-full transition-all whitespace-nowrap cursor-pointer ${activeTab === "work-orders"
                ? "bg-[var(--crm-primary-soft,#EDF8EF)] text-[var(--crm-primary,#235347)] shadow-2xs"
                : "text-slate-500 hover:text-slate-800"
                }`}
            >
              Work Orders ({workOrders.length})
            </button>
            {isManagerOrAdmin && (
              <button
                onClick={() => setActiveTab("service-resources")}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-full transition-all whitespace-nowrap cursor-pointer ${activeTab === "service-resources"
                  ? "bg-[var(--crm-primary-soft,#EDF8EF)] text-[var(--crm-primary,#235347)] shadow-2xs"
                  : "text-slate-500 hover:text-slate-800"
                  }`}
              >
                Service Resources ({serviceResources.length})
              </button>
            )}
          </div>

          {isManagerOrAdmin && (
            activeTab === "work-orders" ? (
              <button
                onClick={() => setIsCreateModalOpen(true)}
                className="enterprise-btn-primary rounded-full px-4 py-2 whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-4 h-4" /> New Work Order
              </button>
            ) : (
              <button
                onClick={() => setIsResourceModalOpen(true)}
                className="enterprise-btn-primary rounded-full px-4 py-2 whitespace-nowrap cursor-pointer"
              >
                <Plus className="w-4 h-4" /> Add Service Resource
              </button>
            )
          )}
        </div>
      </div>

      {/* WORK ORDERS TAB CONTENT */}
      {activeTab === "work-orders" && (
        <>
          {/* KPI Cards — Pre-Sales Leads colored bottom-accent border style */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200/80 border-b-[3px] border-b-emerald-500 px-5 py-4 shadow-[0_2px_10px_-6px_rgba(15,23,42,0.08)]">
              <div className="text-xs font-semibold text-slate-600">Total Work Orders</div>
              <div className="flex items-baseline gap-1.5 mt-2">
                <span className="text-2xl font-bold tracking-tight text-[var(--crm-text-heading,#051F20)] tabular-nums">
                  {totalCount}
                </span>
                <span className="text-xs font-medium text-slate-400">orders</span>
              </div>
              <div className="text-[11px] text-slate-400 mt-1.5">All registered job requests</div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/80 border-b-[3px] border-b-blue-500 px-5 py-4 shadow-[0_2px_10px_-6px_rgba(15,23,42,0.08)]">
              <div className="text-xs font-semibold text-slate-600">Active / In Progress</div>
              <div className="flex items-baseline gap-1.5 mt-2">
                <span className="text-2xl font-bold tracking-tight text-[var(--crm-text-heading,#051F20)] tabular-nums">
                  {inProgressCount}
                </span>
                <span className="text-xs font-medium text-slate-400">active</span>
              </div>
              <div className="text-[11px] text-slate-400 mt-1.5">Currently dispatched or underway</div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/80 border-b-[3px] border-b-amber-400 px-5 py-4 shadow-[0_2px_10px_-6px_rgba(15,23,42,0.08)]">
              <div className="text-xs font-semibold text-slate-600">Critical / High Priority</div>
              <div className="flex items-baseline gap-1.5 mt-2">
                <span className="text-2xl font-bold tracking-tight text-[var(--crm-text-heading,#051F20)] tabular-nums">
                  {criticalCount}
                </span>
                <span className="text-xs font-medium text-slate-400">urgent</span>
              </div>
              <div className="text-[11px] text-slate-400 mt-1.5">Priority service requirements</div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/80 border-b-[3px] border-b-slate-400 px-5 py-4 shadow-[0_2px_10px_-6px_rgba(15,23,42,0.08)]">
              <div className="text-xs font-semibold text-slate-600">Completed Orders</div>
              <div className="flex items-baseline gap-1.5 mt-2">
                <span className="text-2xl font-bold tracking-tight text-[var(--crm-text-heading,#051F20)] tabular-nums">
                  {completedCount}
                </span>
                <span className="text-xs font-medium text-slate-400">done</span>
              </div>
              <div className="text-[11px] text-slate-400 mt-1.5">Successfully finalized jobs</div>
            </div>
          </div>

          {/* 2-Row Filter Card — matches Pre-Sales Leads pill bar */}
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_2px_10px_-6px_rgba(15,23,42,0.08)] p-3.5 space-y-3">
            {/* Row 1: Dot-Status Pills + Pill Search */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="inline-flex flex-wrap items-center gap-1 bg-slate-50/90 p-1 rounded-full border border-slate-200/70">
                {[
                  { id: "ALL", label: "All Orders", dot: "bg-emerald-500", showCount: true },
                  { id: "New", label: "New", dot: "bg-blue-600" },
                  { id: "In Progress", label: "In Progress", dot: "bg-sky-500" },
                  { id: "Completed", label: "Completed", dot: "bg-purple-500" },
                  { id: "Closed", label: "Closed", dot: "bg-rose-500" },
                ].map((tab) => {
                  const active = statusFilter === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setStatusFilter(tab.id)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${active
                        ? "bg-white text-[var(--crm-text-heading,#051F20)] shadow-xs border border-slate-200/80"
                        : "text-slate-600 hover:text-slate-900 border border-transparent"
                        }`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${tab.dot}`} />
                      <span>{tab.label}</span>
                      {tab.showCount && (
                        <span className="ml-0.5 px-1.5 py-0 rounded-full bg-slate-100 text-[10px] font-bold text-slate-600 tabular-nums">
                          {totalCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="relative w-full lg:w-80">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Search ref # (WO-...), subject, description..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="enterprise-input !pl-10 !rounded-full w-full bg-slate-50/60 focus:bg-white"
                />
              </div>
            </div>

            {/* Row 2: Priority Filter Chips + Showing Count */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t border-slate-100">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-400 mr-1">
                  Priority:
                </span>
                {["ALL", "Critical", "High", "Medium", "Low"].map((p) => {
                  const active = priorityFilter === p;
                  return (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPriorityFilter(p)}
                      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold border transition-all whitespace-nowrap cursor-pointer ${active
                        ? "bg-[#0B2B26] text-white border-[#0B2B26] shadow-2xs"
                        : "bg-white text-slate-600 border-slate-200 hover:bg-slate-50"
                        }`}
                    >
                      <span>{p === "ALL" ? "All" : p}</span>
                    </button>
                  );
                })}
                {(statusFilter !== "ALL" || priorityFilter !== "ALL" || search) && (
                  <button
                    type="button"
                    onClick={() => {
                      setStatusFilter("ALL");
                      setPriorityFilter("ALL");
                      setSearch("");
                    }}
                    className="text-xs text-[var(--crm-primary,#235347)] hover:underline font-semibold px-2 py-1 cursor-pointer"
                  >
                    Reset
                  </button>
                )}
              </div>
              <span className="text-[11px] text-slate-400 tabular-nums">
                Showing <strong className="text-slate-700">{workOrders.length}</strong> of {totalCount}
              </span>
            </div>
          </div>

          {/* Work Orders Table */}
          <div className="enterprise-card overflow-hidden">
            <table className="enterprise-table">
              <thead>
                <tr>
                  <th>Work Order</th>
                  <th>Subject</th>
                  <th>Account</th>
                  <th>Status</th>
                  <th>Priority</th>
                  <th>Due / End Date</th>
                  {isManagerOrAdmin && <th>Total</th>}
                  <th className="text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {isLoading ? (
                  <tr>
                    <td colSpan={isManagerOrAdmin ? 8 : 7} className="text-center py-10 text-slate-400">
                      <div className="flex items-center justify-center gap-2">
                        <Clock className="w-4 h-4 animate-spin text-blue-600" />
                        <span>Loading work orders...</span>
                      </div>
                    </td>
                  </tr>
                ) : workOrders.length === 0 ? (
                  <tr>
                    <td colSpan={isManagerOrAdmin ? 8 : 7} className="text-center py-12 text-slate-400">
                      <div className="max-w-xs mx-auto space-y-2">
                        <Wrench className="w-8 h-8 mx-auto text-slate-300" />
                        <p className="font-semibold text-slate-700 text-sm">No work orders found</p>
                        <p className="text-xs text-slate-400">
                          {isManagerOrAdmin
                            ? "Create your first work order to track field dispatches and service appointments."
                            : "You have no assigned work orders yet."}
                        </p>
                        {isManagerOrAdmin && (
                          <button
                            onClick={() => setIsCreateModalOpen(true)}
                            className="enterprise-btn-primary mx-auto mt-2 text-xs"
                          >
                            <Plus className="w-3.5 h-3.5" /> Create Work Order
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ) : (
                  workOrders.map((wo) => {
                    const statusStyle =
                      STATUS_PILLS[wo.status] || "bg-slate-100 text-slate-700 border-slate-200";
                    const priorityStyle =
                      PRIORITY_BADGES[wo.priority] || "bg-slate-100 text-slate-600 border-slate-200";

                    return (
                      <tr
                        key={wo.id}
                        onClick={() => setSelectedWorkOrderId(wo.id)}
                        className="cursor-pointer hover:bg-slate-50/80 transition-colors"
                      >
                        <td>
                          <div className="font-mono font-bold text-xs text-blue-600">
                            {wo.workOrderNumber || `WO-${wo.id.slice(0, 5)}`}
                          </div>
                          <span className="inline-block mt-0.5 text-[9px] font-bold px-1.5 py-0.2 rounded bg-slate-100 text-slate-700 border border-slate-200">
                            {wo.workOrderType || "Installation"}
                          </span>
                          <div className="text-[10px] text-slate-400 mt-0.5">
                            {new Date(wo.createdAt).toLocaleDateString()}
                          </div>
                        </td>
                        <td>
                          <div className="font-semibold text-slate-900 text-xs">{wo.subject}</div>
                          {wo.description && (
                            <div className="text-[11px] text-slate-400 truncate max-w-xs">
                              {wo.description}
                            </div>
                          )}
                        </td>
                        <td>
                          {wo.account ? (
                            <div className="flex items-center gap-1.5 text-xs text-slate-800 font-medium">
                              <Building2 className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                              <span className="truncate max-w-[140px]">{wo.account.name}</span>
                            </div>
                          ) : (
                            <span className="text-slate-400 text-xs italic">Unassigned</span>
                          )}
                        </td>
                        <td>
                          <span className={`enterprise-badge ${statusStyle}`}>
                            {wo.status}
                          </span>
                        </td>
                        <td>
                          <span className={`enterprise-badge ${priorityStyle}`}>
                            {wo.priority}
                          </span>
                        </td>
                        <td className="text-xs text-slate-600">
                          {wo.endDate ? (
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <Calendar className="w-3.5 h-3.5 text-slate-400" />
                              <span>{new Date(wo.endDate).toLocaleDateString()}</span>
                              {!["Completed", "Closed", "Canceled"].includes(wo.status) &&
                                new Date(wo.endDate) < new Date() && (
                                  <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-rose-100 text-rose-700 border border-rose-200 whitespace-nowrap">
                                    Overdue
                                  </span>
                                )}
                            </div>
                          ) : (
                            <span className="text-slate-400">—</span>
                          )}
                        </td>
                        {isManagerOrAdmin && (
                          <td className="text-xs font-semibold text-slate-800">
                            {wo.grandTotal ? `₹${Number(wo.grandTotal).toLocaleString()}` : "₹0"}
                          </td>
                        )}
                        <td className="text-right">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedWorkOrderId(wo.id);
                            }}
                            className="p-1 text-slate-400 hover:text-blue-600 transition-colors"
                            title="View details"
                          >
                            <ChevronRight className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </>
      )}

        {/* SERVICE RESOURCES TAB CONTENT */}
        {activeTab === "service-resources" && (
          <>
            {/* Service Resources Metrics Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="enterprise-card p-4 space-y-1">
                <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                  Total Technicians
                </div>
                <div className="text-xl font-extrabold text-slate-900">{serviceResources.length}</div>
                <div className="text-[11px] text-slate-500">Registered service resources</div>
              </div>

              <div className="enterprise-card p-4 space-y-1">
                <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                  Active & Available
                </div>
                <div className="text-xl font-extrabold text-emerald-600">
                  {serviceResources.filter((r) => r.isActive).length}
                </div>
                <div className="text-[11px] text-slate-500">Available for assignment</div>
              </div>

              <div className="enterprise-card p-4 space-y-1">
                <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                  Inactive Resources
                </div>
                <div className="text-xl font-extrabold text-slate-600">
                  {serviceResources.filter((r) => !r.isActive).length}
                </div>
                <div className="text-[11px] text-slate-500">Off-duty or decommissioned</div>
              </div>

              <div className="enterprise-card p-4 space-y-1">
                <div className="text-[11px] font-semibold text-slate-400 uppercase tracking-wider">
                  Service Territories
                </div>
                <div className="text-xl font-extrabold text-blue-600">{distinctTerritories.length}</div>
                <div className="text-[11px] text-slate-500">Operational service regions</div>
              </div>
            </div>

            {/* Service Resources Search and Filter Bar */}
            <div className="enterprise-card p-4 flex flex-col md:flex-row gap-3 items-center justify-between">
              <div className="relative w-full md:w-80">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  placeholder="Search technician name, email, skills..."
                  value={resourceSearch}
                  onChange={(e) => setResourceSearch(e.target.value)}
                  className="enterprise-input pl-9 w-full"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2.5 w-full md:w-auto">
                <div className="flex items-center gap-1.5 text-xs text-slate-600 font-medium">
                  <Filter className="w-3.5 h-3.5 text-slate-400" />
                  <span>Territory:</span>
                  <select
                    value={resourceTerritoryFilter}
                    onChange={(e) => setResourceTerritoryFilter(e.target.value)}
                    className="enterprise-input py-1.5 text-xs"
                  >
                    <option value="ALL">All Territories</option>
                    {distinctTerritories.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>

                {(resourceTerritoryFilter !== "ALL" || resourceSearch) && (
                  <button
                    onClick={() => {
                      setResourceTerritoryFilter("ALL");
                      setResourceSearch("");
                    }}
                    className="text-xs text-blue-600 hover:text-blue-800 font-semibold px-2 py-1"
                  >
                    Reset Filters
                  </button>
                )}
              </div>
            </div>

            {/* Service Resources Table */}
            <div className="enterprise-card overflow-hidden">
              <table className="enterprise-table">
                <thead>
                  <tr>
                    <th>Technician / User</th>
                    <th>Type</th>
                    <th>Territory</th>
                    <th>Skills</th>
                    <th>Status</th>
                    <th>Customer Rating</th>
                    <th className="text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredResources.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="text-center py-12 text-slate-400">
                        <div className="flex flex-col items-center gap-2">
                          <Users className="w-8 h-8 text-slate-300" />
                          <p className="font-semibold text-slate-600">No service resources found</p>
                          <p className="text-xs text-slate-400">
                            {resourceSearch || resourceTerritoryFilter !== "ALL"
                              ? "Try adjusting your search query or territory filter."
                              : "Click '+ Add Service Resource' above to register technicians."}
                          </p>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    filteredResources.map((r) => (
                      <tr key={r.id} className="hover:bg-slate-50/80 transition-colors">
                        <td>
                          <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center font-bold text-xs">
                              {r.name.slice(0, 2).toUpperCase()}
                            </div>
                            <div>
                              <div className="font-semibold text-slate-900 text-xs">{r.name}</div>
                              <div className="text-[10px] text-slate-400">
                                {r.email || "No email"} {r.phone ? `• ${r.phone}` : ""}
                              </div>
                              {Boolean(r.experienceYearsWithCompany) && (
                                <div className="text-[10px] text-slate-500 font-medium mt-0.5">
                                  {r.experienceYearsWithCompany} yrs with company
                                </div>
                              )}
                            </div>
                          </div>
                        </td>
                        <td>
                          <span className="enterprise-badge bg-blue-50 text-blue-700 border-blue-200">
                            {r.resourceType || "Technician"}
                          </span>
                        </td>
                        <td>
                          <div className="flex items-center gap-1.5 text-xs text-slate-700 font-medium">
                            <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                            <span>{r.territory || r.location || "Unassigned"}</span>
                          </div>
                        </td>
                        <td>
                          <div className="flex flex-wrap gap-1 max-w-xs">
                            {r.skills && r.skills.length > 0 ? (
                              r.skills.map((skill, idx) => (
                                <span
                                  key={idx}
                                  className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-slate-100 text-slate-700 border border-slate-200"
                                >
                                  {skill}
                                </span>
                              ))
                            ) : (
                              <span className="text-slate-400 text-xs italic">No skills listed</span>
                            )}
                            {r.certifications && r.certifications.length > 0 &&
                              r.certifications.map((cert, idx) => (
                                <span
                                  key={`c-${idx}`}
                                  className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-indigo-50 text-indigo-700 border border-indigo-200"
                                >
                                  🏅 {cert}
                                </span>
                              ))}
                          </div>
                        </td>
                        <td>
                          <div className="flex flex-col gap-1 items-start">
                            <span
                              className={`enterprise-badge ${r.isActive
                                ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                : "bg-slate-100 text-slate-500 border-slate-200"
                                }`}
                            >
                              {r.isActive ? "Active" : "Inactive"}
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${r.attendanceStatus === "On Leave"
                                ? "bg-amber-50 text-amber-700 border-amber-200"
                                : r.attendanceStatus === "Off Shift"
                                  ? "bg-slate-100 text-slate-600 border-slate-200"
                                  : "bg-emerald-50 text-emerald-700 border-emerald-200"
                                }`}
                            >
                              {r.attendanceStatus === "On Leave"
                                ? "🟠 On Leave"
                                : r.attendanceStatus === "Off Shift"
                                  ? "⚪ Off Shift"
                                  : "🟢 On Duty"}
                            </span>
                          </div>
                        </td>
                        <td>
                          {r.feedbackCount && r.feedbackCount > 0 && r.averageRating !== null && r.averageRating !== undefined ? (
                            <span className="text-xs font-semibold text-amber-700">
                              ⭐ {Number(r.averageRating).toFixed(1)} ({r.feedbackCount})
                            </span>
                          ) : (
                            <span className="text-xs text-slate-400 italic">No ratings yet</span>
                          )}
                        </td>
                        <td className="text-right">
                          <button
                            onClick={() => {
                              setEditingResource(r);
                              setResourceFormData({
                                userId: r.userId || "",
                                territory: r.territory || r.location || "",
                                skills: (r.skills || []).join(", "),
                                certifications: (r.certifications || []).join(", "),
                                experienceYearsWithCompany: r.experienceYearsWithCompany || 0,
                                previousExperience: r.previousExperience || "",
                                attendanceStatus: r.attendanceStatus || "On Duty",
                                resourceType: r.resourceType || "Technician",
                                isActive: r.isActive ?? true,
                                description: r.description || "",
                              });
                              setIsEditResourceModalOpen(true);
                            }}
                            className="p-1.5 text-slate-400 hover:text-blue-600 hover:bg-slate-100 rounded-md transition-colors inline-flex items-center gap-1 text-xs font-semibold"
                            title="Edit Service Resource"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                            <span>Edit</span>
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}

        {/* DETAIL DRAWER */}
        {selectedWorkOrderId && (
          <div className="fixed inset-0 z-50 overflow-hidden bg-[#051F20]/45 backdrop-blur-[2px] flex justify-end animate-fade-in">
            <div
              className="w-full max-w-3xl bg-[#F8FAFC] border-l border-slate-200 h-full overflow-y-auto shadow-2xl flex flex-col justify-between"
              onClick={(e) => e.stopPropagation()}
            >
              {/* Drawer Header */}
              <div>
                <div className="sticky top-0 z-10 px-6 py-4 border-b border-slate-200/80 flex items-center justify-between bg-white/95 backdrop-blur-sm">
                  <div className="flex items-center gap-3.5">
                    <div className="w-11 h-11 rounded-2xl bg-[var(--crm-chip-light,#DAF1DE)] text-[var(--crm-primary,#235347)] flex items-center justify-center border border-[var(--crm-card-border,#DCECE0)] shrink-0">
                      <Wrench className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-lg sm:text-xl font-black text-slate-900 tracking-tight tabular-nums">
                          {activeWorkOrder?.workOrderNumber || "Work Order Details"}
                        </h2>
                        {activeWorkOrder && (
                          <>
                            <span
                              className={`inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-0.5 rounded-full border whitespace-nowrap ${STATUS_PILLS[activeWorkOrder.status] || "bg-slate-100 text-slate-700 border-slate-200"
                                }`}
                            >
                              <span className="w-1.5 h-1.5 rounded-full bg-current" />
                              {activeWorkOrder.status}
                            </span>
                            <span className="text-[10px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full bg-[var(--crm-chip-light,#DAF1DE)] text-[var(--crm-primary,#235347)] whitespace-nowrap">
                              {activeWorkOrder.workOrderType || "Installation"}
                            </span>
                          </>
                        )}
                      </div>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {activeWorkOrder?.subject}
                      </p>
                    </div>
                  </div>

                  <button
                    onClick={() => setSelectedWorkOrderId(null)}
                    className="w-8 h-8 flex items-center justify-center text-slate-400 hover:text-slate-700 rounded-xl border border-slate-200/80 bg-white hover:bg-slate-50 transition-colors cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Drawer Content */}
                {isLoadingDetail ? (
                  <div className="p-10 text-center text-slate-400 text-xs">
                    <Clock className="w-5 h-5 animate-spin mx-auto mb-2 text-[var(--crm-primary,#235347)]" />
                    Loading details...
                  </div>
                ) : activeWorkOrder ? (
                  <div className="p-6 space-y-5">
                    {/* Quick Action / Status Transition (Managers/Admins/Ops only) */}
                    {isManagerOrAdmin && (
                      <div className="flex flex-wrap items-center justify-between gap-2.5 px-4 py-3 bg-white rounded-2xl border border-slate-200/80 shadow-[0_2px_10px_-6px_rgba(15,23,42,0.08)]">
                        <span className="text-xs font-semibold text-slate-700">Update Status</span>
                        <div className="inline-flex items-center gap-1 bg-slate-50/90 p-1 rounded-full border border-slate-200/70">
                          {["In Progress", "Completed", "Closed"].map((s) => (
                            <button
                              key={s}
                              onClick={() =>
                                updateStatusMutation.mutate({ id: activeWorkOrder.id, status: s })
                              }
                              disabled={activeWorkOrder.status === s}
                              className={`px-3.5 py-1 rounded-full text-xs font-semibold border transition-all whitespace-nowrap ${activeWorkOrder.status === s
                                ? "bg-[#0B2B26] text-white border-[#0B2B26] cursor-default"
                                : "bg-white text-slate-600 border-transparent hover:border-slate-200 hover:text-slate-900 cursor-pointer"
                                }`}
                            >
                              {s}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* Customer Account & Contact Phone Section */}
                    <div className="p-4 bg-white rounded-2xl border border-slate-200/90 shadow-[0_2px_10px_-6px_rgba(15,23,42,0.06)] space-y-3">
                      <div className="flex items-center justify-between border-b border-slate-100 pb-2.5">
                        <div className="text-[13px] font-semibold text-[var(--crm-text-heading,#051F20)] flex items-center gap-2">
                          <Building2 className="w-4 h-4 text-[var(--crm-primary,#235347)]" /> Customer Account &amp; Contact Phone
                        </div>
                        {activeWorkOrder.account?.name ? (
                          <span className="text-xs font-semibold text-[var(--crm-primary,#235347)] bg-[var(--crm-primary-soft,#EDF8EF)] border border-[var(--crm-card-border,#DCECE0)] px-2.5 py-0.5 rounded-full">
                            {activeWorkOrder.account.name}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">Unassigned Account</span>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        {/* Read-Only Primary Phone */}
                        <div className="p-3 bg-slate-50/80 rounded-xl border border-slate-200/80 space-y-1">
                          <div className="text-[var(--crm-text-muted,#5C746C)] font-medium flex items-center justify-between">
                            <span className="flex items-center gap-1.5">
                              <Phone className="w-3.5 h-3.5 text-[var(--crm-primary,#235347)]" /> Primary Phone
                            </span>
                            {activeWorkOrder.phoneSource && (
                              <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-[var(--crm-primary-soft,#EDF8EF)] text-[var(--crm-primary,#235347)] border border-[var(--crm-card-border,#DCECE0)]">
                                {activeWorkOrder.phoneSource}
                              </span>
                            )}
                          </div>
                          <div className="font-semibold text-[var(--crm-text-heading,#051F20)] text-xs pt-0.5 tabular-nums">
                            {activeWorkOrder.primaryPhone || <span className="text-slate-400 font-normal">N/A</span>}
                          </div>
                        </div>

                        {/* Alternate / Work-Order-Specific Phone */}
                        <div className="p-3 bg-slate-50/80 rounded-xl border border-slate-200/80 space-y-1">
                          <div className="text-[var(--crm-text-muted,#5C746C)] font-medium flex items-center justify-between">
                            <span className="flex items-center gap-1.5">
                              <PhoneCall className="w-3.5 h-3.5 text-emerald-600" /> Alternate / On-Site Phone
                            </span>
                            {!isEditingAlternatePhone && (
                              <button
                                onClick={() => {
                                  setAlternatePhoneInput(activeWorkOrder.alternatePhone || "");
                                  setIsEditingAlternatePhone(true);
                                }}
                                className="text-[11px] text-[var(--crm-primary,#235347)] hover:underline font-semibold flex items-center gap-0.5 cursor-pointer"
                              >
                                {activeWorkOrder.alternatePhone ? "Edit" : "+ Add"}
                              </button>
                            )}
                          </div>

                          {isEditingAlternatePhone ? (
                            <form
                              onSubmit={(e) => {
                                e.preventDefault();
                                updateWorkOrderMutation.mutate({
                                  id: activeWorkOrder.id,
                                  payload: { alternatePhone: alternatePhoneInput.trim() || null }
                                });
                              }}
                              className="flex items-center gap-1.5 pt-0.5"
                            >
                              <input
                                type="text"
                                placeholder="e.g. +966 50 123 4567"
                                value={alternatePhoneInput}
                                onChange={(e) => setAlternatePhoneInput(e.target.value)}
                                className="enterprise-input text-xs py-1 px-2 w-full tabular-nums"
                                autoFocus
                              />
                              <button
                                type="submit"
                                disabled={updateWorkOrderMutation.isPending}
                                className="px-2.5 py-1 bg-[var(--crm-primary,#235347)] text-white rounded-lg text-[11px] font-semibold hover:bg-[var(--crm-primary-hover,#163832)] cursor-pointer"
                              >
                                Save
                              </button>
                              <button
                                type="button"
                                onClick={() => setIsEditingAlternatePhone(false)}
                                className="px-1.5 py-1 text-slate-400 hover:text-slate-600 text-[11px] cursor-pointer"
                              >
                                Cancel
                              </button>
                            </form>
                          ) : (
                            <div className="font-semibold text-[var(--crm-text-heading,#051F20)] text-xs pt-0.5 tabular-nums">
                              {activeWorkOrder.alternatePhone ? (
                                <span className="text-[var(--crm-primary,#235347)]">{activeWorkOrder.alternatePhone}</span>
                              ) : (
                                <span className="text-slate-400 font-normal">None added</span>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Key Metadata Grid — Pre-Sales Leads colored bottom-accent border cards */}
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                      <div className="p-3.5 bg-white rounded-2xl border border-slate-200/80 border-b-[3px] border-b-emerald-500 shadow-[0_2px_10px_-6px_rgba(15,23,42,0.08)] space-y-1.5">
                        <div className="text-[11px] font-medium text-slate-500 flex items-center gap-1.5">
                          <Building2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" /> Account
                        </div>
                        <div className="text-xs font-bold text-slate-900 truncate">
                          {activeWorkOrder.account?.name || "Unassigned"}
                        </div>
                      </div>

                      <div className="p-3.5 bg-white rounded-2xl border border-slate-200/80 border-b-[3px] border-b-amber-400 shadow-[0_2px_10px_-6px_rgba(15,23,42,0.08)] space-y-1.5">
                        <div className="text-[11px] font-medium text-slate-500 flex items-center gap-1.5">
                          <Tag className="w-3.5 h-3.5 text-amber-500 shrink-0" /> Priority
                        </div>
                        <div>
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${PRIORITY_BADGES[activeWorkOrder.priority] || "bg-slate-100 text-slate-700"
                              }`}
                          >
                            {activeWorkOrder.priority}
                          </span>
                        </div>
                      </div>

                      <div className="p-3.5 bg-white rounded-2xl border border-slate-200/80 border-b-[3px] border-b-blue-500 shadow-[0_2px_10px_-6px_rgba(15,23,42,0.08)] space-y-1.5">
                        <div className="text-[11px] font-medium text-slate-500 flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5 text-blue-500 shrink-0" /> Start Date
                        </div>
                        <div className="text-xs font-bold text-slate-900 tabular-nums leading-snug">
                          {activeWorkOrder.startDate
                            ? new Date(activeWorkOrder.startDate).toLocaleString([], {
                              day: "2-digit",
                              month: "short",
                              year: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                            })
                            : "Not scheduled"}
                        </div>
                      </div>

                      <div className="p-3.5 bg-white rounded-2xl border border-slate-200/80 border-b-[3px] border-b-purple-500 shadow-[0_2px_10px_-6px_rgba(15,23,42,0.08)] space-y-1.5">
                        <div className="text-[11px] font-medium text-slate-500 flex items-center gap-1.5">
                          <CalendarCheck className="w-3.5 h-3.5 text-purple-500 shrink-0" /> Due Date
                        </div>
                        <div className="text-xs font-bold text-slate-900 tabular-nums leading-snug">
                          {activeWorkOrder.endDate
                            ? new Date(activeWorkOrder.endDate).toLocaleString([], {
                              day: "2-digit",
                              month: "short",
                              year: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                            })
                            : "Open"}
                        </div>
                      </div>
                    </div>

                    {/* Description */}
                    {activeWorkOrder.description && (
                      <div className="space-y-1.5">
                        <h4 className="text-[13px] font-semibold text-[var(--crm-text-heading,#051F20)]">
                          Description &amp; Instructions
                        </h4>
                        <div className="p-3.5 bg-slate-50/80 rounded-xl text-xs text-slate-700 border border-slate-200/80 leading-relaxed">
                          {activeWorkOrder.description}
                        </div>
                      </div>
                    )}

                    {/* Location Address */}
                    {(activeWorkOrder.street || activeWorkOrder.city) && (
                      <div className="p-3.5 bg-slate-50/80 rounded-xl border border-slate-200/80 flex items-start gap-2.5 text-xs">
                        <MapPin className="w-4 h-4 text-[var(--crm-primary,#235347)] shrink-0 mt-0.5" />
                        <div>
                          <span className="font-semibold text-[var(--crm-text-heading,#051F20)]">Service Location: </span>
                          <span className="text-slate-600">
                            {[
                              activeWorkOrder.street,
                              activeWorkOrder.city,
                              activeWorkOrder.state,
                              activeWorkOrder.postalCode,
                              activeWorkOrder.country,
                            ]
                              .filter(Boolean)
                              .join(", ")}
                          </span>
                        </div>
                      </div>
                    )}

                    {/* SECTION 1: WORK ORDER LINE ITEMS (Managers/Admins/Ops only) */}
                    {isManagerOrAdmin && (
                      <div className="space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="text-[13px] font-semibold text-[var(--crm-text-heading,#051F20)] flex items-center gap-2">
                            <FileText className="w-4 h-4 text-[var(--crm-primary,#235347)]" /> Line Items (
                            {activeWorkOrder.lineItems?.length || 0})
                          </h3>
                          <div className="flex items-center gap-3">
                            <div className="text-xs font-bold text-[var(--crm-text-heading,#051F20)] tabular-nums">
                              Total: ₹{Number(activeWorkOrder.grandTotal || 0).toLocaleString()}
                            </div>
                            {["Completed", "Closed"].includes(activeWorkOrder.status) && (
                              <button
                                type="button"
                                onClick={() => createInvoiceMutation.mutate(activeWorkOrder.id)}
                                disabled={createInvoiceMutation.isPending}
                                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer disabled:opacity-60 whitespace-nowrap transition-colors"
                              >
                                <DollarSign className="w-3.5 h-3.5" />
                                <span>{createInvoiceMutation.isPending ? "Creating..." : "Create Draft Invoice"}</span>
                              </button>
                            )}
                            <button
                              onClick={() => setIsLineItemModalOpen(true)}
                              className="text-xs font-semibold text-white bg-[#0B2B26] hover:bg-[#163832] flex items-center gap-1 px-3.5 py-1.5 rounded-full transition-colors cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" /> Add Line Item
                            </button>
                          </div>
                        </div>

                        {activeWorkOrder.lineItems && activeWorkOrder.lineItems.length > 0 ? (
                          <div className="crm-table-card overflow-x-auto">
                            <table className="enterprise-table">
                              <thead>
                                <tr className="crm-table-head-row">
                                  <th className="crm-th whitespace-nowrap">Item #</th>
                                  <th className="crm-th min-w-[200px]">Description</th>
                                  <th className="crm-th text-right whitespace-nowrap">Qty</th>
                                  <th className="crm-th text-right whitespace-nowrap">Unit Price</th>
                                  <th className="crm-th text-right whitespace-nowrap">Total</th>
                                  <th className="crm-th text-center whitespace-nowrap">Action</th>
                                </tr>
                              </thead>
                              <tbody>
                                {activeWorkOrder.lineItems.map((li) => (
                                  <tr key={li.id}>
                                    <td className="text-xs font-medium text-[var(--crm-primary,#235347)] whitespace-nowrap tabular-nums">
                                      {li.lineItemNumber || "—"}
                                    </td>
                                    <td className="text-xs font-medium text-slate-800">
                                      <div className="flex items-center gap-1.5 flex-wrap">
                                        <span>{li.description || "Service item"}</span>
                                        {li.priceBookEntry?.sku && (
                                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-md bg-[var(--crm-primary-soft,#EDF8EF)] text-[var(--crm-primary,#235347)] border border-[var(--crm-card-border,#DCECE0)] whitespace-nowrap">
                                            {li.priceBookEntry.sku}
                                          </span>
                                        )}
                                        {li.status === "Pending Approval" && (
                                          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 border border-amber-300 whitespace-nowrap">
                                            Pending Approval
                                          </span>
                                        )}
                                      </div>
                                    </td>
                                    <td className="text-right text-xs whitespace-nowrap tabular-nums">{li.quantity}</td>
                                    <td className="text-right text-xs whitespace-nowrap tabular-nums">
                                      ₹{Number(li.unitPrice).toLocaleString()}
                                    </td>
                                    <td className="text-right text-xs font-bold text-[var(--crm-text-heading,#051F20)] whitespace-nowrap tabular-nums">
                                      ₹{Number(li.totalPrice).toLocaleString()}
                                    </td>
                                    <td className="text-center text-xs whitespace-nowrap">
                                      <button
                                        onClick={() => deleteLineItemMutation.mutate(li.id)}
                                        title="Delete line item"
                                        className="text-slate-400 hover:text-rose-600 p-1.5 rounded-lg hover:bg-rose-50 transition-colors cursor-pointer"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    </td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
                        ) : (
                          <div className="p-5 bg-slate-50/70 rounded-2xl text-center text-xs text-slate-400 border border-slate-200/80 flex flex-col items-center justify-center gap-2">
                            <span>No line items recorded for this work order.</span>
                            <button
                              onClick={() => setIsLineItemModalOpen(true)}
                              className="text-xs text-[var(--crm-primary,#235347)] font-semibold hover:underline flex items-center gap-1 cursor-pointer"
                            >
                              <Plus className="w-3.5 h-3.5" /> Add First Line Item
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    {/* SECTION 2: SERVICE APPOINTMENTS */}
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between">
                        <h3 className="text-[13px] font-semibold text-[var(--crm-text-heading,#051F20)] flex items-center gap-2">
                          <CalendarCheck className="w-4 h-4 text-[var(--crm-primary,#235347)]" /> Scheduled Appointments (
                          {activeWorkOrder.serviceAppointments?.length || 0})
                        </h3>
                        {isManagerOrAdmin && (
                          <button
                            onClick={() => {
                              setRecommendedTechs([]);
                              setIsAppointmentModalOpen(true);
                            }}
                            className="text-xs font-semibold text-white bg-[#0B2B26] hover:bg-[#163832] px-3.5 py-1.5 rounded-full flex items-center gap-1 transition-colors cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" /> Schedule Appointment
                          </button>
                        )}
                      </div>

                      {activeWorkOrder.serviceAppointments &&
                        activeWorkOrder.serviceAppointments.length > 0 ? (
                        <div className="space-y-2.5">
                          {activeWorkOrder.serviceAppointments.map((sa) => (
                            <div
                              key={sa.id}
                              className="p-4 bg-white rounded-2xl border border-slate-200/90 shadow-[0_2px_10px_-6px_rgba(15,23,42,0.06)] space-y-2.5"
                            >
                              <div className="flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                  <span className="font-semibold text-xs text-[var(--crm-primary,#235347)] tabular-nums">
                                    {sa.appointmentNumber || `SA-${sa.id.slice(0, 5)}`}
                                  </span>
                                  <span className="text-xs font-semibold text-[var(--crm-text-heading,#051F20)]">
                                    {sa.subject || "Appointment"}
                                  </span>
                                </div>
                                <span
                                  className={`enterprise-badge ${sa.status === "Completed"
                                    ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                                    : sa.status === "In Progress"
                                      ? "bg-amber-50 text-amber-700 border-amber-200"
                                      : "bg-blue-50 text-blue-700 border-blue-200"
                                    }`}
                                >
                                  {sa.status}
                                </span>
                              </div>

                              <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                                {sa.scheduledStartTime && (
                                  <div className="flex items-center gap-1">
                                    <Clock className="w-3 h-3 text-slate-400" />
                                    <span>
                                      {new Date(sa.scheduledStartTime).toLocaleString([], {
                                        month: "short",
                                        day: "numeric",
                                        hour: "2-digit",
                                        minute: "2-digit",
                                      })}
                                    </span>
                                  </div>
                                )}
                                {sa.serviceResource ? (
                                  <div className="flex items-center gap-2">
                                    <div className="flex items-center gap-1 font-medium text-slate-700 bg-slate-100 px-2 py-0.5 rounded">
                                      <User className="w-3 h-3 text-blue-500" />
                                      <span>{sa.serviceResource.name}</span>
                                    </div>
                                    {!sa.serviceResource.phone && (
                                      <span className="flex items-center gap-1 text-[10px] text-amber-600 bg-amber-50 px-1.5 py-0.5 rounded border border-amber-200" title="Technician has no phone on file">
                                        <AlertTriangle className="w-2.5 h-2.5 text-amber-500" />
                                        No phone
                                      </span>
                                    )}
                                  </div>
                                ) : (
                                  <span className="text-slate-400 italic">No technician assigned</span>
                                )}
                              </div>

                              {/* Check-In / Check-Out Actions & Timestamps */}
                              <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                                <div className="flex flex-wrap items-center gap-2 text-[10px]">
                                  {sa.checkedInAt && (
                                    <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-medium flex items-center gap-1">
                                      <LogIn className="w-3 h-3 text-emerald-600" />
                                      <span>
                                        In:{" "}
                                        {new Date(sa.checkedInAt).toLocaleTimeString([], {
                                          hour: "2-digit",
                                          minute: "2-digit",
                                        })}
                                      </span>
                                    </span>
                                  )}
                                  {sa.checkedOutAt && (
                                    <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 font-medium flex items-center gap-1">
                                      <LogOut className="w-3 h-3 text-blue-600" />
                                      <span>
                                        Out:{" "}
                                        {new Date(sa.checkedOutAt).toLocaleTimeString([], {
                                          hour: "2-digit",
                                          minute: "2-digit",
                                        })}
                                      </span>
                                    </span>
                                  )}
                                  {!sa.checkedInAt && !sa.checkedOutAt && (
                                    <span className="text-slate-400 italic">Pending technician arrival</span>
                                  )}
                                </div>

                                <div className="flex items-center gap-1.5">
                                  {isManagerOrAdmin && sa.status !== "Completed" && sa.status !== "Canceled" && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSelectedAppointmentForAssign(sa);
                                        setAssignModalData({
                                          serviceResourceId: sa.serviceResource?.id || "",
                                          scheduledStartTime: sa.scheduledStartTime ? sa.scheduledStartTime.slice(0, 16) : "",
                                          scheduledEndTime: sa.scheduledEndTime ? sa.scheduledEndTime.slice(0, 16) : "",
                                          notifyCustomer: true,
                                        });
                                        setAssignConflictError(null);
                                        setRecommendedTechs([]);
                                        setIsAssignModalOpen(true);
                                      }}
                                      className="px-2 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded text-[11px] font-semibold flex items-center gap-1 transition-colors border border-slate-300"
                                      title="Assign or reassign technician"
                                    >
                                      <UserCheck className="w-3 h-3 text-slate-600" />
                                      <span>{sa.serviceResource ? "Reassign" : "Assign"}</span>
                                    </button>
                                  )}

                                  {/* Check In button */}
                                  {!sa.checkedInAt && sa.status !== "Completed" && sa.status !== "Canceled" && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        checkInAppointmentMutation.mutate({
                                          workOrderId: activeWorkOrder.id,
                                          appointmentId: sa.id,
                                        })
                                      }
                                      disabled={checkInAppointmentMutation.isPending}
                                      className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded text-[11px] font-semibold flex items-center gap-1 transition-colors shadow-2xs"
                                      title="Mark technician arrival on-site"
                                    >
                                      <LogIn className="w-3 h-3" />
                                      <span>Check In</span>
                                    </button>
                                  )}

                                  {/* Check Out button (opens Completion Proof modal) */}
                                  {sa.checkedInAt && !sa.checkedOutAt && sa.status !== "Completed" && sa.status !== "Canceled" && (
                                    <button
                                      type="button"
                                      onClick={() => setCompletionAppointment(sa)}
                                      disabled={checkOutAppointmentMutation.isPending}
                                      className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-[11px] font-semibold flex items-center gap-1 transition-colors shadow-2xs cursor-pointer"
                                      title="Complete job with optional notes, photos & signature"
                                    >
                                      <LogOut className="w-3 h-3" />
                                      <span>Check Out</span>
                                    </button>
                                  )}

                                  {sa.checkedOutAt && (
                                    <span className="text-[11px] text-emerald-600 font-semibold flex items-center gap-1">
                                      <CheckCircle2 className="w-3.5 h-3.5" />
                                      <span>Completed</span>
                                    </span>
                                  )}
                                </div>
                              </div>

                              {/* Saved Completion Proof Summary */}
                              {(sa.completionNotes || (Array.isArray(sa.completionPhotos) && sa.completionPhotos.length > 0) || sa.customerSignature || sa.signedByName) && (
                                <div className="mt-2.5 pt-2.5 border-t border-slate-100 space-y-2 text-[11px]">
                                  {sa.completionNotes && (
                                    <p className="text-slate-600">
                                      <span className="font-semibold text-slate-800">Notes:</span> {sa.completionNotes}
                                    </p>
                                  )}
                                  {Array.isArray(sa.completionPhotos) && sa.completionPhotos.length > 0 && (
                                    <div className="flex flex-wrap gap-1.5">
                                      {sa.completionPhotos.map((p: any, pIdx: number) => (
                                        <img
                                          key={pIdx}
                                          src={p.dataUrl}
                                          alt={p.fileName || "Completion photo"}
                                          className="w-12 h-12 rounded-lg object-cover border border-slate-200"
                                        />
                                      ))}
                                    </div>
                                  )}
                                  {(sa.signedByName || sa.customerSignature) && (
                                    <div className="flex items-center gap-2 text-slate-600">
                                      <span className="font-semibold text-slate-800">Signed by:</span>
                                      <span>{sa.signedByName || "Customer"}</span>
                                      {sa.customerSignature && (
                                        <img
                                          src={sa.customerSignature}
                                          alt="Customer signature"
                                          className="h-7 bg-slate-50 border border-slate-200 rounded px-1"
                                        />
                                      )}
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      ) : (
                        <div className="p-4 bg-slate-50 rounded-lg text-center text-xs text-slate-400 border border-slate-200/80">
                          No service appointments scheduled yet.
                        </div>
                      )}
                    </div>

                    {/* SECTION 3: CUSTOMER NOTIFICATIONS (Managers/Admins/Ops only) */}
                    {isManagerOrAdmin && (
                      <>
                        <div className="space-y-2.5 pt-3 border-t border-slate-200">
                          <div className="flex items-center justify-between">
                            <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                              <Mail className="w-4 h-4 text-blue-600" /> Customer Notifications (
                              {workOrderNotifications.length})
                            </h3>
                          </div>

                          {/* Resolved customer email banner */}
                          <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200 text-xs flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              <span className="text-slate-500 font-medium">Recipient Target:</span>
                              {customerEmailResolved ? (
                                <span className="font-semibold text-slate-800">
                                  {customerEmailResolved.email}{" "}
                                  <span className="text-[10px] text-slate-400 font-normal">
                                    (via {customerEmailResolved.source})
                                  </span>
                                </span>
                              ) : (
                                <span className="text-amber-600 font-medium flex items-center gap-1">
                                  <AlertTriangle className="w-3.5 h-3.5" /> No customer email on file
                                </span>
                              )}
                            </div>
                          </div>

                          {workOrderNotifications.length > 0 ? (
                            <div className="space-y-2">
                              {workOrderNotifications.map((n) => {
                                const statusColors: Record<string, string> = {
                                  Sent: "bg-emerald-50 text-emerald-700 border-emerald-200",
                                  Pending: "bg-blue-50 text-blue-700 border-blue-200",
                                  Skipped: "bg-slate-100 text-slate-600 border-slate-200",
                                  Failed: "bg-red-50 text-red-700 border-red-200",
                                  DryRun: "bg-purple-50 text-purple-700 border-purple-200",
                                };
                                return (
                                  <div
                                    key={n.id}
                                    className="p-3 bg-white rounded-lg border border-slate-200 shadow-2xs space-y-1.5"
                                  >
                                    <div className="flex items-center justify-between">
                                      <div className="flex items-center gap-2">
                                        <span className="font-mono text-xs font-bold text-slate-800">
                                          {n.type}
                                        </span>
                                        <span
                                          className={`px-1.5 py-0.5 rounded text-[10px] font-semibold border ${statusColors[n.status] || "bg-slate-100 text-slate-600 border-slate-200"
                                            }`}
                                        >
                                          {n.status}
                                        </span>
                                      </div>
                                      {isManagerOrAdmin && (
                                        <button
                                          type="button"
                                          onClick={() =>
                                            resendNotificationMutation.mutate({
                                              workOrderId: activeWorkOrder.id,
                                              notificationId: n.id,
                                            })
                                          }
                                          disabled={resendNotificationMutation.isPending}
                                          className="px-2 py-0.5 text-[10px] font-semibold text-blue-600 hover:text-blue-800 border border-blue-200 hover:border-blue-400 rounded bg-blue-50 flex items-center gap-1 transition-colors cursor-pointer"
                                          title="Resend notification"
                                        >
                                          <RefreshCw className="w-2.5 h-2.5" />
                                          Resend
                                        </button>
                                      )}
                                    </div>

                                    <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                                      <span>To: {n.recipientEmail || "None"}</span>
                                      {n.sentAt && (
                                        <span>
                                          Sent: {new Date(n.sentAt).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
                                        </span>
                                      )}
                                      {!n.sentAt && n.scheduledFor && (
                                        <span>
                                          Scheduled: {new Date(n.scheduledFor).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })}
                                        </span>
                                      )}
                                    </div>

                                    {n.skipReason && (
                                      <div className="text-[10px] text-slate-500 italic bg-slate-50 px-2 py-1 rounded">
                                        Skip reason: {n.skipReason}
                                      </div>
                                    )}
                                    {n.lastError && (
                                      <div className="text-[10px] text-red-600 bg-red-50 p-1.5 rounded border border-red-200">
                                        Error: {n.lastError}
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          ) : (
                            <div className="p-3 bg-slate-50 rounded-lg text-center text-xs text-slate-400 border border-slate-200/80">
                              No notifications generated yet.
                            </div>
                          )}
                        </div>

                        {/* SECTION 4: CUSTOMER FEEDBACK */}
                        <div className="space-y-2.5 pt-3 border-t border-slate-200">
                          <div className="flex items-center justify-between">
                            <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                              <Star className="w-4 h-4 text-amber-500" /> Customer Feedback (
                              {workOrderFeedbacks.length})
                            </h3>
                          </div>

                          {workOrderFeedbacks.length > 0 ? (
                            <div className="space-y-2">
                              {workOrderFeedbacks.map((f) => (
                                <div
                                  key={f.id}
                                  className={`p-3 rounded-lg border shadow-2xs space-y-1.5 ${f.rating !== null && f.rating !== undefined && f.rating <= 2
                                    ? "bg-red-50/50 border-red-200"
                                    : "bg-white border-slate-200"
                                    }`}
                                >
                                  <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-1.5">
                                      <div className="flex items-center text-amber-500">
                                        {[1, 2, 3, 4, 5].map((star) => (
                                          <Star
                                            key={star}
                                            className={`w-3.5 h-3.5 ${f.rating && star <= f.rating
                                              ? "fill-current text-amber-500"
                                              : "text-slate-300"
                                              }`}
                                          />
                                        ))}
                                      </div>
                                      <span className="font-bold text-xs text-slate-800">
                                        {f.rating}/5
                                      </span>
                                    </div>
                                    <span className="text-[10px] text-slate-400">
                                      {f.submittedAt
                                        ? new Date(f.submittedAt).toLocaleDateString([], {
                                          month: "short",
                                          day: "numeric",
                                          year: "numeric",
                                        })
                                        : "Pending"}
                                    </span>
                                  </div>

                                  {f.rating !== null && f.rating !== undefined && f.rating <= 2 && (
                                    <div className="flex items-center gap-1 text-[10px] font-semibold text-red-700 bg-red-100/70 px-2 py-0.5 rounded border border-red-300">
                                      <AlertTriangle className="w-3 h-3 text-red-600" />
                                      Low Rating Alert: Manager and Director notifications triggered
                                    </div>
                                  )}

                                  {f.comment && (
                                    <p className="text-xs text-slate-700 bg-slate-50/70 p-2 rounded italic border border-slate-200/60">
                                      "{f.comment}"
                                    </p>
                                  )}

                                  {f.serviceResource && (
                                    <div className="text-[11px] text-slate-500 flex items-center gap-1">
                                      <User className="w-3 h-3 text-blue-500" />
                                      Technician: <span className="font-medium text-slate-700">{f.serviceResource.name}</span>
                                    </div>
                                  )}
                                </div>
                              ))}
                            </div>
                          ) : (
                            <div className="p-3 bg-slate-50 rounded-lg text-center text-xs text-slate-400 border border-slate-200/80">
                              No feedback received yet. Feedback request is sent upon work order completion.
                            </div>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                ) : null}
              </div>

              {/* Drawer Footer */}
              <div className="p-4 border-t border-slate-200 bg-slate-50 flex items-center justify-end">
                <button
                  onClick={() => setSelectedWorkOrderId(null)}
                  className="enterprise-btn-secondary text-xs"
                >
                  Close Drawer
                </button>
              </div>
            </div>
          </div>
        )}

        {/* CREATE WORK ORDER MODAL */}
        {isCreateModalOpen && (
          <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
            <div
              className="w-full max-w-lg bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden animate-fade-in"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Plus className="w-4 h-4 text-blue-600" /> Create Work Order
                </h3>
                <button
                  onClick={() => setIsCreateModalOpen(false)}
                  className="text-slate-400 hover:text-slate-600"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleCreateSubmit} className="p-5 space-y-4 text-xs">
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">
                    Subject <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. On-site Generator Maintenance"
                    value={formData.subject}
                    onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
                    className="enterprise-input w-full"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">
                      Account (Company / Organization)
                    </label>
                    <select
                      value={formData.accountId}
                      onChange={(e) => {
                        const accId = e.target.value;
                        setFormData({ ...formData, accountId: accId, contactId: "" });
                      }}
                      className="enterprise-input w-full"
                    >
                      <option value="">Select Account (Optional)</option>
                      {accounts.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name} {a.industry ? `(${a.industry})` : ""}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">
                      Contact Person
                    </label>
                    <select
                      value={formData.contactId}
                      onChange={(e) => setFormData({ ...formData, contactId: e.target.value })}
                      className="enterprise-input w-full"
                    >
                      <option value="">Select Contact (Optional)</option>
                      {availableContacts.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.firstName} {c.lastName} {c.role ? `— ${c.role}` : ""}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Work Order Type</label>
                  <select
                    value={formData.workOrderType}
                    onChange={(e) => setFormData({ ...formData, workOrderType: e.target.value })}
                    className="enterprise-input w-full"
                  >
                    <option value="Installation">Installation & Setup (Machine Delivery)</option>
                    <option value="Repair">Repair & Maintenance (Breakdown Fix)</option>
                    <option value="Maintenance">Preventive Maintenance (Scheduled Servicing)</option>
                    <option value="Return">De-installation & Return (Contract End)</option>
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Priority</label>
                    <select
                      value={formData.priority}
                      onChange={(e) => setFormData({ ...formData, priority: e.target.value })}
                      className="enterprise-input w-full"
                    >
                      <option value="Low">Low</option>
                      <option value="Medium">Medium</option>
                      <option value="High">High</option>
                      <option value="Critical">Critical</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Status</label>
                    <select
                      value={formData.status}
                      onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                      className="enterprise-input w-full"
                    >
                      <option value="New">New</option>
                      <option value="In Progress">In Progress</option>
                      <option value="On Hold">On Hold</option>
                      <option value="Completed">Completed</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Start Date</label>
                    <input
                      type="date"
                      value={formData.startDate}
                      onChange={(e) => setFormData({ ...formData, startDate: e.target.value })}
                      className="enterprise-input w-full"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Due / End Date</label>
                    <input
                      type="date"
                      value={formData.endDate}
                      onChange={(e) => setFormData({ ...formData, endDate: e.target.value })}
                      className="enterprise-input w-full"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Description</label>
                  <textarea
                    rows={3}
                    placeholder="Details regarding service requirements or diagnostic notes..."
                    value={formData.description}
                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                    className="enterprise-input w-full"
                  />
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div className="col-span-2">
                    <label className="block text-slate-700 font-semibold mb-1">Street Address</label>
                    <input
                      type="text"
                      placeholder="123 Industrial Park"
                      value={formData.street}
                      onChange={(e) => setFormData({ ...formData, street: e.target.value })}
                      className="enterprise-input w-full"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">City</label>
                    <input
                      type="text"
                      placeholder="Bangalore"
                      value={formData.city}
                      onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                      className="enterprise-input w-full"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={() => setIsCreateModalOpen(false)}
                    className="enterprise-btn-secondary"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={createMutation.isPending}
                    className="enterprise-btn-primary"
                  >
                    {createMutation.isPending ? "Creating..." : "Save Work Order"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* SCHEDULE APPOINTMENT MODAL */}
        {isAppointmentModalOpen && (
          <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
            <div
              className="w-full max-w-md bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden animate-fade-in"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <CalendarCheck className="w-4 h-4 text-blue-600" /> Schedule Service Appointment
                </h3>
                <button
                  onClick={() => setIsAppointmentModalOpen(false)}
                  className="text-slate-400 hover:text-slate-600"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleAppointmentSubmit} className="p-5 space-y-4 text-xs">
                {appointmentConflictError && (
                  <div className="p-3 bg-red-50 text-red-700 rounded-lg border border-red-200 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-500" />
                    <div>
                      <div className="font-semibold text-xs">Scheduling Conflict</div>
                      <div className="text-[11px] mt-0.5">{appointmentConflictError}</div>
                    </div>
                  </div>
                )}

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Appointment Subject</label>
                  <input
                    type="text"
                    placeholder="e.g. Field Inspection & Part Replacement"
                    value={appointmentFormData.subject}
                    onChange={(e) =>
                      setAppointmentFormData({ ...appointmentFormData, subject: e.target.value })
                    }
                    className="enterprise-input w-full"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-slate-700 font-semibold">Assigned Technician</label>
                    <button
                      type="button"
                      onClick={() => handleRecommendTechnician(false)}
                      disabled={isRecommending}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-purple-700 hover:text-purple-900 bg-purple-50 hover:bg-purple-100 border border-purple-200 px-2 py-0.5 rounded cursor-pointer transition-colors shadow-2xs"
                    >
                      <Sparkles className="w-3 h-3 text-purple-600" />
                      {isRecommending ? "Analyzing..." : "Auto-Recommend Tech"}
                    </button>
                  </div>
                  <select
                    value={appointmentFormData.serviceResourceId}
                    onChange={(e) =>
                      setAppointmentFormData({
                        ...appointmentFormData,
                        serviceResourceId: e.target.value,
                      })
                    }
                    className="enterprise-input w-full font-medium"
                  >
                    <option value="">-- Select Technician (Optional) --</option>
                    {serviceResources
                      .filter((r) => r.isActive)
                      .map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name} {r.territory || r.location ? `(${r.territory || r.location})` : ""} — {r.attendanceStatus || "On Duty"} {r.experienceYearsWithCompany ? `(${r.experienceYearsWithCompany}y exp)` : ""}
                        </option>
                      ))}
                  </select>

                  {/* Empty-state shortcut when no technicians are registered */}
                  {serviceResources.filter((r) => r.isActive).length === 0 && (
                    <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-lg text-amber-900 text-[11px] flex flex-col sm:flex-row sm:items-center justify-between gap-2 mt-1.5">
                      <span className="flex items-center gap-1.5">
                        <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                        No active technicians registered yet.
                      </span>
                      {isManagerOrAdmin && (
                        <Link
                          to="/master-data/technicians"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[var(--crm-primary,#235347)] text-white text-[10px] font-bold shrink-0 hover:opacity-95"
                        >
                          <Plus className="w-3 h-3" />
                          Add in Master Data
                        </Link>
                      )}
                    </div>
                  )}

                  {/* Selected Tech Attendance Alert */}
                  {(() => {
                    const selectedTech = serviceResources.find((r) => r.id === appointmentFormData.serviceResourceId);
                    if (selectedTech && selectedTech.attendanceStatus && selectedTech.attendanceStatus !== "On Duty") {
                      return (
                        <div className="p-2 bg-amber-50 border border-amber-200 rounded text-amber-800 text-[11px] flex items-center gap-1.5 mt-1.5">
                          <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                          <span>Warning: {selectedTech.name} is currently marked as <strong>{selectedTech.attendanceStatus}</strong>.</span>
                        </div>
                      );
                    }
                    return null;
                  })()}

                  {/* Recommendations Card */}
                  {recommendedTechs.length > 0 && (
                    <div className="mt-2 p-2.5 bg-purple-50/70 border border-purple-200 rounded-lg text-xs space-y-1.5">
                      <div className="flex items-center justify-between font-semibold text-purple-900">
                        <span className="flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5 text-purple-600" /> Smart Match Suggestions
                        </span>
                        <span className="text-[10px] text-purple-700 font-mono">
                          Top Match: {recommendedTechs[0].matchScore}%
                        </span>
                      </div>
                      <div className="space-y-1 mt-1">
                        {recommendedTechs.slice(0, 3).map((rec, i) => (
                          <div
                            key={rec.resource.id}
                            onClick={() => {
                              if (rec.isAvailable) {
                                setAppointmentFormData((prev) => ({ ...prev, serviceResourceId: rec.resource.id }));
                              }
                            }}
                            className={`p-1.5 rounded border text-[11px] flex items-center justify-between transition-all ${appointmentFormData.serviceResourceId === rec.resource.id
                              ? "bg-purple-100 border-purple-300 font-medium"
                              : rec.isAvailable
                                ? "bg-white border-slate-200 hover:bg-purple-50/50 cursor-pointer"
                                : "bg-slate-100 border-slate-200 opacity-60 cursor-not-allowed"
                              }`}
                          >
                            <div>
                              <div className="font-semibold text-slate-800 flex items-center gap-1.5">
                                <span>{i + 1}. {rec.resource.name}</span>
                                <span className={`px-1 py-0.2 rounded text-[9px] font-medium ${rec.resource.attendanceStatus === 'On Duty' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                                  }`}>
                                  {rec.resource.attendanceStatus || 'On Duty'}
                                </span>
                                {Boolean(rec.resource.experienceYearsWithCompany) && (
                                  <span className="text-[10px] text-slate-500 font-normal">
                                    • {rec.resource.experienceYearsWithCompany}y exp
                                  </span>
                                )}
                              </div>
                              <div className="text-[10px] text-slate-600 mt-0.5">
                                {rec.matchReasons.join(" • ")}
                              </div>
                              {!rec.isAvailable && rec.conflictReason && (
                                <div className="text-[10px] text-red-600 font-medium mt-0.5">
                                  Unavailable: {rec.conflictReason}
                                </div>
                              )}
                            </div>
                            <div className="text-right shrink-0 ml-2">
                              <span className={`font-bold text-xs ${rec.matchScore >= 70 ? 'text-emerald-700' : 'text-purple-700'}`}>
                                {rec.matchScore}%
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="p-3 bg-emerald-50/80 rounded-lg border border-emerald-200/90 text-xs space-y-1.5">
                  <div className="flex items-center gap-1.5 font-semibold text-emerald-900">
                    <PhoneCall className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>Lock Date & Arrival Bracket (Confirmed via Phone Call)</span>
                  </div>
                  <p className="text-[11px] text-emerald-800 leading-relaxed">
                    Confirm the visit date and arrival bracket with the customer over the phone before saving. Upon scheduling, an immediate confirmation email is dispatched reading: <span className="italic font-medium">"As per our phone conversation, your service appointment has been confirmed..."</span> including technician contact and site readiness checklist.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Start Time</label>
                    <input
                      type="datetime-local"
                      value={appointmentFormData.scheduledStartTime}
                      onChange={(e) =>
                        setAppointmentFormData({
                          ...appointmentFormData,
                          scheduledStartTime: e.target.value,
                        })
                      }
                      className="enterprise-input w-full"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">End Time</label>
                    <input
                      type="datetime-local"
                      value={appointmentFormData.scheduledEndTime}
                      onChange={(e) =>
                        setAppointmentFormData({
                          ...appointmentFormData,
                          scheduledEndTime: e.target.value,
                        })
                      }
                      className="enterprise-input w-full"
                    />
                  </div>
                </div>

                <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-600 font-medium">Customer Email:</span>
                    <span className="font-mono text-slate-800 font-semibold">
                      {customerEmailResolved?.email || "None on file (notification will be skipped)"}
                    </span>
                  </div>
                  <label className="flex items-center gap-2 text-[11px] text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={appointmentFormData.notifyCustomer}
                      onChange={(e) =>
                        setAppointmentFormData({
                          ...appointmentFormData,
                          notifyCustomer: e.target.checked,
                        })
                      }
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span>Notify customer via email upon scheduling</span>
                  </label>
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Notes / Instructions</label>
                  <textarea
                    rows={2}
                    placeholder="Special instructions for the technician..."
                    value={appointmentFormData.description}
                    onChange={(e) =>
                      setAppointmentFormData({
                        ...appointmentFormData,
                        description: e.target.value,
                      })
                    }
                    className="enterprise-input w-full"
                  />
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={() => setIsAppointmentModalOpen(false)}
                    className="enterprise-btn-secondary"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={createAppointmentMutation.isPending}
                    className="enterprise-btn-primary"
                  >
                    {createAppointmentMutation.isPending ? "Scheduling..." : "Confirm Schedule"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ASSIGN / REASSIGN TECHNICIAN MODAL */}
        {isAssignModalOpen && selectedAppointmentForAssign && (
          <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
            <div
              className="w-full max-w-md bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden animate-fade-in"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <UserCheck className="w-4 h-4 text-blue-600" /> Assign / Reassign Technician
                </h3>
                <button
                  onClick={() => {
                    setIsAssignModalOpen(false);
                    setSelectedAppointmentForAssign(null);
                    setAssignConflictError(null);
                  }}
                  className="text-slate-400 hover:text-slate-600"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!activeWorkOrder || !selectedAppointmentForAssign) return;
                  setAssignConflictError(null);
                  assignAppointmentMutation.mutate({
                    workOrderId: activeWorkOrder.id,
                    appointmentId: selectedAppointmentForAssign.id,
                    payload: {
                      serviceResourceId: assignModalData.serviceResourceId || null,
                      scheduledStartTime: assignModalData.scheduledStartTime || undefined,
                      scheduledEndTime: assignModalData.scheduledEndTime || undefined,
                      notifyCustomer: assignModalData.notifyCustomer,
                    },
                  });
                }}
                className="p-5 space-y-4 text-xs"
              >
                <div className="p-2.5 bg-blue-50/60 rounded-lg border border-blue-200/60 text-xs">
                  <div className="font-semibold text-blue-900">
                    {selectedAppointmentForAssign.appointmentNumber || "Appointment"}
                  </div>
                  <div className="text-[11px] text-blue-700">
                    {selectedAppointmentForAssign.subject || "Service Appointment"}
                  </div>
                </div>

                {assignConflictError && (
                  <div className="p-3 bg-red-50 text-red-700 rounded-lg border border-red-200 flex items-start gap-2">
                    <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-red-500" />
                    <div>
                      <div className="font-semibold text-xs">Scheduling Conflict</div>
                      <div className="text-[11px] mt-0.5">{assignConflictError}</div>
                    </div>
                  </div>
                )}

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="block text-slate-700 font-semibold">Assigned Technician</label>
                    <button
                      type="button"
                      onClick={() => handleRecommendTechnician(true)}
                      disabled={isRecommending}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-purple-700 hover:text-purple-900 bg-purple-50 hover:bg-purple-100 border border-purple-200 px-2 py-0.5 rounded cursor-pointer transition-colors shadow-2xs"
                    >
                      <Sparkles className="w-3 h-3 text-purple-600" />
                      {isRecommending ? "Analyzing..." : "Auto-Recommend Tech"}
                    </button>
                  </div>
                  <select
                    value={assignModalData.serviceResourceId}
                    onChange={(e) =>
                      setAssignModalData({
                        ...assignModalData,
                        serviceResourceId: e.target.value,
                      })
                    }
                    className="enterprise-input w-full font-medium"
                  >
                    <option value="">-- No Technician (Unassigned) --</option>
                    {serviceResources
                      .filter((r) => r.isActive)
                      .map((r) => (
                        <option key={r.id} value={r.id}>
                          {r.name} {r.territory || r.location ? `(${r.territory || r.location})` : ""} — {r.attendanceStatus || "On Duty"} {r.experienceYearsWithCompany ? `(${r.experienceYearsWithCompany}y exp)` : ""}
                        </option>
                      ))}
                  </select>

                  {/* Empty-state shortcut when no technicians are registered */}
                  {serviceResources.filter((r) => r.isActive).length === 0 && (
                    <div className="p-2.5 bg-amber-50 border border-amber-200 rounded-lg text-amber-900 text-[11px] flex flex-col sm:flex-row sm:items-center justify-between gap-2 mt-1.5">
                      <span className="flex items-center gap-1.5">
                        <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                        No active technicians registered yet.
                      </span>
                      {isManagerOrAdmin && (
                        <Link
                          to="/master-data/technicians"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[var(--crm-primary,#235347)] text-white text-[10px] font-bold shrink-0 hover:opacity-95"
                        >
                          <Plus className="w-3 h-3" />
                          Add in Master Data
                        </Link>
                      )}
                    </div>
                  )}

                  {/* Selected Tech Attendance Alert */}
                  {(() => {
                    const selectedTech = serviceResources.find((r) => r.id === assignModalData.serviceResourceId);
                    if (selectedTech && selectedTech.attendanceStatus && selectedTech.attendanceStatus !== "On Duty") {
                      return (
                        <div className="p-2 bg-amber-50 border border-amber-200 rounded text-amber-800 text-[11px] flex items-center gap-1.5 mt-1.5">
                          <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                          <span>Warning: {selectedTech.name} is currently marked as <strong>{selectedTech.attendanceStatus}</strong>.</span>
                        </div>
                      );
                    }
                    return null;
                  })()}

                  {/* Recommendations Card */}
                  {recommendedTechs.length > 0 && (
                    <div className="mt-2 p-2.5 bg-purple-50/70 border border-purple-200 rounded-lg text-xs space-y-1.5">
                      <div className="flex items-center justify-between font-semibold text-purple-900">
                        <span className="flex items-center gap-1.5">
                          <Sparkles className="w-3.5 h-3.5 text-purple-600" /> Smart Match Suggestions
                        </span>
                        <span className="text-[10px] text-purple-700 font-mono">
                          Top Match: {recommendedTechs[0].matchScore}%
                        </span>
                      </div>
                      <div className="space-y-1 mt-1">
                        {recommendedTechs.slice(0, 3).map((rec, i) => (
                          <div
                            key={rec.resource.id}
                            onClick={() => {
                              if (rec.isAvailable) {
                                setAssignModalData((prev) => ({ ...prev, serviceResourceId: rec.resource.id }));
                              }
                            }}
                            className={`p-1.5 rounded border text-[11px] flex items-center justify-between transition-all ${assignModalData.serviceResourceId === rec.resource.id
                              ? "bg-purple-100 border-purple-300 font-medium"
                              : rec.isAvailable
                                ? "bg-white border-slate-200 hover:bg-purple-50/50 cursor-pointer"
                                : "bg-slate-100 border-slate-200 opacity-60 cursor-not-allowed"
                              }`}
                          >
                            <div>
                              <div className="font-semibold text-slate-800 flex items-center gap-1.5">
                                <span>{i + 1}. {rec.resource.name}</span>
                                <span className={`px-1 py-0.2 rounded text-[9px] font-medium ${rec.resource.attendanceStatus === 'On Duty' ? 'bg-emerald-100 text-emerald-800' : 'bg-amber-100 text-amber-800'
                                  }`}>
                                  {rec.resource.attendanceStatus || 'On Duty'}
                                </span>
                                {Boolean(rec.resource.experienceYearsWithCompany) && (
                                  <span className="text-[10px] text-slate-500 font-normal">
                                    • {rec.resource.experienceYearsWithCompany}y exp
                                  </span>
                                )}
                              </div>
                              <div className="text-[10px] text-slate-600 mt-0.5">
                                {rec.matchReasons.join(" • ")}
                              </div>
                              {!rec.isAvailable && rec.conflictReason && (
                                <div className="text-[10px] text-red-600 font-medium mt-0.5">
                                  Unavailable: {rec.conflictReason}
                                </div>
                              )}
                            </div>
                            <div className="text-right shrink-0 ml-2">
                              <span className={`font-bold text-xs ${rec.matchScore >= 70 ? 'text-emerald-700' : 'text-purple-700'}`}>
                                {rec.matchScore}%
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                <div className="p-3 bg-emerald-50/80 rounded-lg border border-emerald-200/90 text-xs space-y-1.5">
                  <div className="flex items-center gap-1.5 font-semibold text-emerald-900">
                    <PhoneCall className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                    <span>Lock Date & Arrival Bracket (Confirmed via Phone Call)</span>
                  </div>
                  <p className="text-[11px] text-emerald-800 leading-relaxed">
                    Confirm the visit date and arrival bracket with the customer over the phone before saving. Upon scheduling, an immediate confirmation email is dispatched reading: <span className="italic font-medium">"As per our phone conversation, your service appointment has been confirmed..."</span> including technician contact and site readiness checklist.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Start Time</label>
                    <input
                      type="datetime-local"
                      value={assignModalData.scheduledStartTime}
                      onChange={(e) =>
                        setAssignModalData({
                          ...assignModalData,
                          scheduledStartTime: e.target.value,
                        })
                      }
                      className="enterprise-input w-full"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">End Time</label>
                    <input
                      type="datetime-local"
                      value={assignModalData.scheduledEndTime}
                      onChange={(e) =>
                        setAssignModalData({
                          ...assignModalData,
                          scheduledEndTime: e.target.value,
                        })
                      }
                      className="enterprise-input w-full"
                    />
                  </div>
                </div>

                <div className="p-3 bg-slate-50 rounded-lg border border-slate-200 space-y-2">
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="text-slate-600 font-medium">Customer Email:</span>
                    <span className="font-mono text-slate-800 font-semibold">
                      {customerEmailResolved?.email || "None on file (notification will be skipped)"}
                    </span>
                  </div>
                  <label className="flex items-center gap-2 text-[11px] text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={assignModalData.notifyCustomer}
                      onChange={(e) =>
                        setAssignModalData({
                          ...assignModalData,
                          notifyCustomer: e.target.checked,
                        })
                      }
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span>Notify customer via email upon assignment / reschedule</span>
                  </label>
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={() => {
                      setIsAssignModalOpen(false);
                      setSelectedAppointmentForAssign(null);
                      setAssignConflictError(null);
                    }}
                    className="enterprise-btn-secondary"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={assignAppointmentMutation.isPending}
                    className="enterprise-btn-primary"
                  >
                    {assignAppointmentMutation.isPending ? "Saving..." : "Save Assignment"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ADD LINE ITEM MODAL */}
        {isLineItemModalOpen && (
          <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
            <div
              className="w-full max-w-lg bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden animate-fade-in"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Plus className="w-4 h-4 text-blue-600" /> Add Work Order Line Item
                </h3>
                <button
                  onClick={() => setIsLineItemModalOpen(false)}
                  className="text-slate-400 hover:text-slate-600"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!lineItemFormData.description.trim()) {
                    showToast("err", "Description is required.");
                    return;
                  }
                  addLineItemMutation.mutate(lineItemFormData);
                }}
                className="p-5 space-y-4 text-xs"
              >
                {/* Item Mode Switcher: Price Book vs Custom */}
                <div className="flex bg-slate-100 p-1 rounded-lg border border-slate-200 text-xs font-semibold">
                  <button
                    type="button"
                    onClick={() => {
                      setLineItemFormData((prev) => ({ ...prev, isCustom: false }));
                    }}
                    className={`flex-1 py-1.5 rounded-md flex items-center justify-center gap-1.5 transition-all cursor-pointer ${!lineItemFormData.isCustom
                      ? "bg-white text-blue-700 shadow-2xs font-bold"
                      : "text-slate-600 hover:text-slate-900"
                      }`}
                  >
                    <BookOpen className="w-3.5 h-3.5" /> Price Book Catalog ({priceBookEntries.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLineItemFormData((prev) => ({
                        ...prev,
                        isCustom: true,
                        priceBookEntryId: "",
                      }));
                      setSelectedCatalogItem(null);
                    }}
                    className={`flex-1 py-1.5 rounded-md flex items-center justify-center gap-1.5 transition-all cursor-pointer ${lineItemFormData.isCustom
                      ? "bg-white text-slate-900 shadow-2xs font-bold"
                      : "text-slate-600 hover:text-slate-900"
                      }`}
                  >
                    <Edit2 className="w-3.5 h-3.5" /> Custom / One-Off Item
                  </button>
                </div>

                {!lineItemFormData.isCustom ? (
                  <div className="space-y-3">
                    <div>
                      <label className="block text-slate-700 font-semibold mb-1">
                        Catalog Item <span className="text-red-500">*</span>
                      </label>
                      <div className="space-y-1.5">
                        <div className="relative">
                          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
                          <input
                            type="text"
                            placeholder="Search catalog by name or SKU..."
                            value={catalogSearch}
                            onChange={(e) => setCatalogSearch(e.target.value)}
                            className="w-full text-xs pl-8 pr-3 py-1.5 border border-slate-300 rounded-md focus:outline-none focus:ring-1 focus:ring-blue-500"
                          />
                        </div>
                        <select
                          value={lineItemFormData.priceBookEntryId || ""}
                          onChange={(e) => {
                            const selectedId = e.target.value;
                            const item = priceBookEntries.find((p: any) => p.id === selectedId);
                            if (item) {
                              setSelectedCatalogItem(item);
                              setLineItemFormData((prev) => ({
                                ...prev,
                                priceBookEntryId: item.id,
                                description: item.name,
                                unitPrice: Number(item.unitPrice || 0),
                              }));
                            } else {
                              setSelectedCatalogItem(null);
                              setLineItemFormData((prev) => ({
                                ...prev,
                                priceBookEntryId: "",
                                description: "",
                                unitPrice: 0,
                              }));
                            }
                          }}
                          className="enterprise-input w-full font-medium"
                          required={!lineItemFormData.isCustom}
                        >
                          <option value="">-- Choose from Catalog ({priceBookEntries.length} items) --</option>
                          {priceBookEntries
                            .filter((p: any) => {
                              if (!catalogSearch.trim()) return true;
                              const q = catalogSearch.toLowerCase();
                              return (
                                (p.name && p.name.toLowerCase().includes(q)) ||
                                (p.sku && p.sku.toLowerCase().includes(q)) ||
                                (p.category && p.category.toLowerCase().includes(q))
                              );
                            })
                            .slice(0, 100)
                            .map((p: any) => (
                              <option key={p.id} value={p.id}>
                                {p.sku ? `[${p.sku}] ` : ""}{p.name} — ₹{Number(p.unitPrice).toLocaleString()}
                              </option>
                            ))}
                        </select>
                      </div>
                    </div>

                    {selectedCatalogItem && (
                      <div className="p-3 bg-blue-50/60 border border-blue-200/80 rounded-lg text-[11px] space-y-1">
                        <div className="flex justify-between font-semibold text-blue-900">
                          <span>SKU: {selectedCatalogItem.sku}</span>
                          <span className="text-slate-500">{selectedCatalogItem.category || "General"}</span>
                        </div>
                        <div className="text-slate-600 flex justify-between">
                          <span>Catalog Standard: ₹{Number(selectedCatalogItem.unitPrice || 0).toLocaleString()}</span>
                          <span className="font-semibold text-slate-800">
                            Floor: ₹{Number(selectedCatalogItem.minPrice || selectedCatalogItem.unitPrice * 0.9).toLocaleString()}
                            {selectedCatalogItem.maxPrice && ` — Max: ₹${Number(selectedCatalogItem.maxPrice).toLocaleString()}`}
                          </span>
                        </div>
                      </div>
                    )}

                    <div>
                      <label className="block text-slate-700 font-semibold mb-1">
                        Line Item Description / Notes
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="e.g. Diagnostic & Repair Service"
                        value={lineItemFormData.description}
                        onChange={(e) =>
                          setLineItemFormData({ ...lineItemFormData, description: e.target.value })
                        }
                        className="enterprise-input w-full"
                      />
                    </div>
                  </div>
                ) : (
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">
                      Description <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Custom on-site labor or non-catalog part"
                      value={lineItemFormData.description}
                      onChange={(e) =>
                        setLineItemFormData({ ...lineItemFormData, description: e.target.value })
                      }
                      className="enterprise-input w-full"
                    />
                    <p className="text-[10px] text-slate-400 mt-1">One-off item — manual pricing without catalog link.</p>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Quantity</label>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      required
                      value={lineItemFormData.quantity}
                      onChange={(e) =>
                        setLineItemFormData({
                          ...lineItemFormData,
                          quantity: Math.max(1, parseInt(e.target.value) || 1),
                        })
                      }
                      className="enterprise-input w-full"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Unit Price (₹)</label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      required
                      value={lineItemFormData.unitPrice}
                      onChange={(e) =>
                        setLineItemFormData({
                          ...lineItemFormData,
                          unitPrice: Math.max(0, parseFloat(e.target.value) || 0),
                        })
                      }
                      className="enterprise-input w-full"
                    />
                  </div>
                </div>

                {/* Guardrail Pricing Feedback */}
                {selectedCatalogItem && (
                  <div>
                    {lineItemFormData.unitPrice <
                      Number(selectedCatalogItem.minPrice || selectedCatalogItem.unitPrice * 0.9) ? (
                      <div className="p-2.5 rounded-lg bg-amber-50 border border-amber-300 text-amber-900 text-[11px] font-semibold flex items-start gap-2">
                        <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                        <div>
                          <span className="font-bold">Discount Below Catalog Floor!</span>
                          <p className="font-normal text-[10px] text-amber-800 mt-0.5">
                            Unit price ₹{lineItemFormData.unitPrice.toLocaleString()} is below the approved floor of ₹
                            {Number(selectedCatalogItem.minPrice || selectedCatalogItem.unitPrice * 0.9).toLocaleString()}.
                            Saving will automatically route this Work Order to Manager Approvals and set its status to <strong>"Pending Approval"</strong>.
                          </p>
                        </div>
                      </div>
                    ) : selectedCatalogItem.maxPrice &&
                      lineItemFormData.unitPrice > Number(selectedCatalogItem.maxPrice) ? (
                      <div className="p-2 rounded-lg bg-blue-50 border border-blue-200 text-blue-900 text-[11px] flex items-center gap-1.5">
                        <Info className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                        <span>Unit price exceeds standard catalog ceiling (₹{Number(selectedCatalogItem.maxPrice).toLocaleString()}).</span>
                      </div>
                    ) : (
                      <div className="p-2 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-[11px] font-semibold flex items-center gap-1.5">
                        <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>Price is within approved catalog bracket.</span>
                      </div>
                    )}
                  </div>
                )}

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Status</label>
                  <select
                    value={lineItemFormData.status}
                    onChange={(e) =>
                      setLineItemFormData({ ...lineItemFormData, status: e.target.value })
                    }
                    className="enterprise-input w-full"
                  >
                    <option value="New">New</option>
                    <option value="In Progress">In Progress</option>
                    <option value="Completed">Completed</option>
                  </select>
                </div>

                <div className="p-2.5 bg-slate-50 rounded-lg text-slate-600 flex justify-between font-semibold">
                  <span>Calculated Item Total:</span>
                  <span className="text-slate-900 font-bold">
                    ₹{(lineItemFormData.quantity * lineItemFormData.unitPrice).toLocaleString()}
                  </span>
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={() => setIsLineItemModalOpen(false)}
                    className="enterprise-btn-secondary"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={addLineItemMutation.isPending}
                    className="enterprise-btn-primary"
                  >
                    {addLineItemMutation.isPending ? "Adding..." : "Add Line Item"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* ADD SERVICE RESOURCE MODAL */}
        {isResourceModalOpen && (
          <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
            <div
              className="w-full max-w-md bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden animate-fade-in"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Users className="w-4 h-4 text-blue-600" /> Add Service Resource / Technician
                </h3>
                <button
                  onClick={() => setIsResourceModalOpen(false)}
                  className="text-slate-400 hover:text-slate-600"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!resourceFormData.userId) {
                    showToast("err", "Please select a user account to link.");
                    return;
                  }
                  const skillsArray = resourceFormData.skills
                    .split(",")
                    .map((s) => s.trim())
                    .filter(Boolean);
                  const certsArray = resourceFormData.certifications
                    .split(",")
                    .map((c) => c.trim())
                    .filter(Boolean);
                  createServiceResourceMutation.mutate({
                    userId: resourceFormData.userId,
                    territory: resourceFormData.territory.trim() || undefined,
                    skills: skillsArray,
                    certifications: certsArray,
                    experienceYearsWithCompany: Number(resourceFormData.experienceYearsWithCompany || 0),
                    previousExperience: resourceFormData.previousExperience.trim() || undefined,
                    attendanceStatus: resourceFormData.attendanceStatus,
                    resourceType: resourceFormData.resourceType,
                    isActive: resourceFormData.isActive,
                    description: resourceFormData.description.trim() || undefined,
                  });
                }}
                className="p-5 space-y-4 text-xs"
              >
                <div>
                  <label className="block text-slate-700 font-semibold mb-1">
                    Select User Account <span className="text-red-500">*</span>
                  </label>
                  <select
                    required
                    value={resourceFormData.userId}
                    onChange={(e) =>
                      setResourceFormData({ ...resourceFormData, userId: e.target.value })
                    }
                    className="enterprise-input w-full"
                  >
                    <option value="">-- Choose User --</option>
                    {availableUsers.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.firstName} {u.lastName} ({u.email})
                      </option>
                    ))}
                  </select>
                  {availableUsers.length === 0 && (
                    <p className="text-[11px] text-amber-600 mt-1">
                      All existing users are already registered as service resources.
                    </p>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Resource Type</label>
                    <select
                      value={resourceFormData.resourceType}
                      onChange={(e) =>
                        setResourceFormData({ ...resourceFormData, resourceType: e.target.value })
                      }
                      className="enterprise-input w-full"
                    >
                      <option value="Technician">Technician</option>
                      <option value="Dispatcher">Dispatcher</option>
                      <option value="Crew">Crew</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Territory / Location</label>
                    <input
                      type="text"
                      placeholder="e.g. North Zone, Bangalore"
                      value={resourceFormData.territory}
                      onChange={(e) =>
                        setResourceFormData({ ...resourceFormData, territory: e.target.value })
                      }
                      className="enterprise-input w-full"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">
                    Skills & Specialties (comma-separated)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Generator, Compactor, Electrical, Hydraulics, Waste Machinery"
                    value={resourceFormData.skills}
                    onChange={(e) =>
                      setResourceFormData({ ...resourceFormData, skills: e.target.value })
                    }
                    className="enterprise-input w-full"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">
                    Certifications / Licenses (comma-separated)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Wireman 415V License, Heavy Machine Specialist"
                    value={resourceFormData.certifications}
                    onChange={(e) =>
                      setResourceFormData({ ...resourceFormData, certifications: e.target.value })
                    }
                    className="enterprise-input w-full"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Years with Company</label>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      placeholder="e.g. 3"
                      value={resourceFormData.experienceYearsWithCompany}
                      onChange={(e) =>
                        setResourceFormData({ ...resourceFormData, experienceYearsWithCompany: Number(e.target.value) })
                      }
                      className="enterprise-input w-full"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Attendance / Duty Status</label>
                    <select
                      value={resourceFormData.attendanceStatus}
                      onChange={(e) =>
                        setResourceFormData({ ...resourceFormData, attendanceStatus: e.target.value })
                      }
                      className="enterprise-input w-full"
                    >
                      <option value="On Duty">🟢 On Duty (Available)</option>
                      <option value="On Leave">🟠 On Leave (Holiday/Sick)</option>
                      <option value="Off Shift">⚪ Off Shift</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Previous Industry Experience</label>
                  <textarea
                    rows={2}
                    placeholder="e.g. 5 years at Caterpillar dealership as senior mechanic..."
                    value={resourceFormData.previousExperience}
                    onChange={(e) =>
                      setResourceFormData({ ...resourceFormData, previousExperience: e.target.value })
                    }
                    className="enterprise-input w-full"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Description / Notes</label>
                  <textarea
                    rows={2}
                    placeholder="Optional technician qualifications or notes..."
                    value={resourceFormData.description}
                    onChange={(e) =>
                      setResourceFormData({ ...resourceFormData, description: e.target.value })
                    }
                    className="enterprise-input w-full"
                  />
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="create-is-active"
                    checked={resourceFormData.isActive}
                    onChange={(e) =>
                      setResourceFormData({ ...resourceFormData, isActive: e.target.checked })
                    }
                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  <label htmlFor="create-is-active" className="text-xs text-slate-700 font-medium">
                    Active (Available for appointment assignments)
                  </label>
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={() => setIsResourceModalOpen(false)}
                    className="enterprise-btn-secondary"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={createServiceResourceMutation.isPending}
                    className="enterprise-btn-primary"
                  >
                    {createServiceResourceMutation.isPending ? "Adding..." : "Add Resource"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* EDIT SERVICE RESOURCE MODAL */}
        {isEditResourceModalOpen && editingResource && (
          <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4">
            <div
              className="w-full max-w-md bg-white rounded-xl shadow-2xl border border-slate-200 overflow-hidden animate-fade-in"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="p-4 border-b border-slate-200 flex items-center justify-between bg-slate-50">
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                  <Edit2 className="w-4 h-4 text-blue-600" /> Edit Service Resource: {editingResource.name}
                </h3>
                <button
                  onClick={() => {
                    setIsEditResourceModalOpen(false);
                    setEditingResource(null);
                  }}
                  className="text-slate-400 hover:text-slate-600"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  const skillsArray = resourceFormData.skills
                    .split(",")
                    .map((s) => s.trim())
                    .filter(Boolean);
                  const certsArray = resourceFormData.certifications
                    .split(",")
                    .map((c) => c.trim())
                    .filter(Boolean);
                  updateServiceResourceMutation.mutate({
                    id: editingResource.id,
                    payload: {
                      territory: resourceFormData.territory.trim() || undefined,
                      skills: skillsArray,
                      certifications: certsArray,
                      experienceYearsWithCompany: Number(resourceFormData.experienceYearsWithCompany || 0),
                      previousExperience: resourceFormData.previousExperience.trim() || undefined,
                      attendanceStatus: resourceFormData.attendanceStatus,
                      resourceType: resourceFormData.resourceType,
                      isActive: resourceFormData.isActive,
                      description: resourceFormData.description.trim() || undefined,
                    },
                  });
                }}
                className="p-5 space-y-4 text-xs"
              >
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Resource Type</label>
                    <select
                      value={resourceFormData.resourceType}
                      onChange={(e) =>
                        setResourceFormData({ ...resourceFormData, resourceType: e.target.value })
                      }
                      className="enterprise-input w-full"
                    >
                      <option value="Technician">Technician</option>
                      <option value="Dispatcher">Dispatcher</option>
                      <option value="Crew">Crew</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Territory / Location</label>
                    <input
                      type="text"
                      placeholder="e.g. North Zone, Bangalore"
                      value={resourceFormData.territory}
                      onChange={(e) =>
                        setResourceFormData({ ...resourceFormData, territory: e.target.value })
                      }
                      className="enterprise-input w-full"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">
                    Skills & Specialties (comma-separated)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Generator, Compactor, Electrical, Hydraulics, Waste Machinery"
                    value={resourceFormData.skills}
                    onChange={(e) =>
                      setResourceFormData({ ...resourceFormData, skills: e.target.value })
                    }
                    className="enterprise-input w-full"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">
                    Certifications / Licenses (comma-separated)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Wireman 415V License, Heavy Machine Specialist"
                    value={resourceFormData.certifications}
                    onChange={(e) =>
                      setResourceFormData({ ...resourceFormData, certifications: e.target.value })
                    }
                    className="enterprise-input w-full"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Years with Company</label>
                    <input
                      type="number"
                      step="0.5"
                      min="0"
                      placeholder="e.g. 3"
                      value={resourceFormData.experienceYearsWithCompany}
                      onChange={(e) =>
                        setResourceFormData({ ...resourceFormData, experienceYearsWithCompany: Number(e.target.value) })
                      }
                      className="enterprise-input w-full"
                    />
                  </div>

                  <div>
                    <label className="block text-slate-700 font-semibold mb-1">Attendance / Duty Status</label>
                    <select
                      value={resourceFormData.attendanceStatus}
                      onChange={(e) =>
                        setResourceFormData({ ...resourceFormData, attendanceStatus: e.target.value })
                      }
                      className="enterprise-input w-full"
                    >
                      <option value="On Duty">🟢 On Duty (Available)</option>
                      <option value="On Leave">🟠 On Leave (Holiday/Sick)</option>
                      <option value="Off Shift">⚪ Off Shift</option>
                    </select>
                  </div>
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Previous Industry Experience</label>
                  <textarea
                    rows={2}
                    placeholder="e.g. 5 years at Caterpillar dealership as senior mechanic..."
                    value={resourceFormData.previousExperience}
                    onChange={(e) =>
                      setResourceFormData({ ...resourceFormData, previousExperience: e.target.value })
                    }
                    className="enterprise-input w-full"
                  />
                </div>

                <div>
                  <label className="block text-slate-700 font-semibold mb-1">Description / Notes</label>
                  <textarea
                    rows={2}
                    placeholder="Optional technician qualifications or notes..."
                    value={resourceFormData.description}
                    onChange={(e) =>
                      setResourceFormData({ ...resourceFormData, description: e.target.value })
                    }
                    className="enterprise-input w-full"
                  />
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    id="edit-is-active"
                    checked={resourceFormData.isActive}
                    onChange={(e) =>
                      setResourceFormData({ ...resourceFormData, isActive: e.target.checked })
                    }
                    className="rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                  />
                  <label htmlFor="edit-is-active" className="text-xs text-slate-700 font-medium">
                    Active (Available for appointment assignments)
                  </label>
                </div>

                <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={() => {
                      setIsEditResourceModalOpen(false);
                      setEditingResource(null);
                    }}
                    className="enterprise-btn-secondary"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={updateServiceResourceMutation.isPending}
                    className="enterprise-btn-primary"
                  >
                    {updateServiceResourceMutation.isPending ? "Saving..." : "Save Changes"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
        <AppointmentCompletionModal
          isOpen={Boolean(completionAppointment)}
          appointmentNumber={completionAppointment?.appointmentNumber}
          subject={completionAppointment?.subject}
          isSubmitting={checkOutAppointmentMutation.isPending}
          onClose={() => setCompletionAppointment(null)}
          onSubmit={(proof) => {
            if (!activeWorkOrder || !completionAppointment) return;
            checkOutAppointmentMutation.mutate({
              workOrderId: activeWorkOrder.id,
              appointmentId: completionAppointment.id,
              proof,
            });
          }}
        />
      </div>
      );
}
