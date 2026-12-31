import { lazy, Suspense } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate, Outlet } from "react-router-dom";
import { Layout } from "./components/Layout";
import { SalesLayout } from "./components/SalesLayout";
import { BrandProvider } from "./context/BrandContext";
import { VolviAssistProvider } from "./context/VolviAssistContext";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { isInspectorAppMode } from "./lib/appConfig";
import { ErrorBoundary } from "./components/ErrorBoundary";
import Login from "./pages/Login";

// Route-level code splitting (loaded on demand for fast initial paint & mobile performance)
const MyDashboard = lazy(() => import("./pages/MyDashboard"));
const LeadInbox = lazy(() => import("./pages/LeadInbox"));
const LeadDetail = lazy(() => import("./pages/LeadDetail"));
const PipelineKanban = lazy(() => import("./pages/PipelineKanban"));
const QuotationBuilder = lazy(() => import("./pages/QuotationBuilder"));
const QuoteHistory = lazy(() => import("./pages/QuoteHistory"));
const PriceBook = lazy(() => import("./pages/PriceBook"));
const PurchaseOrders = lazy(() => import("./pages/PurchaseOrders"));
const ApprovalQueue = lazy(() => import("./pages/ApprovalQueue"));
const AssignmentRules = lazy(() => import("./pages/AssignmentRules"));
const PublicQuoteRequest = lazy(() => import("./pages/PublicQuoteRequest"));
const PublicOfferConfirm = lazy(() => import("./pages/PublicOfferConfirm"));
const Invoices = lazy(() => import("./pages/Invoices"));
const InvoiceDetail = lazy(() => import("./pages/InvoiceDetail"));
const SalespersonTracker = lazy(() => import("./pages/SalespersonTracker"));
const SalespersonDetail = lazy(() => import("./pages/SalespersonDetail"));
const Requirements = lazy(() => import("./pages/master-data/Requirements"));
const LineItems = lazy(() => import("./pages/master-data/LineItems"));
const ConstructionItems = lazy(() => import("./pages/master-data/ConstructionItems"));
const Pricing = lazy(() => import("./pages/master-data/Pricing"));
const LeadSources = lazy(() => import("./pages/master-data/LeadSources"));
const Kpis = lazy(() => import("./pages/master-data/Kpis"));
const KpiAssignments = lazy(() => import("./pages/master-data/KpiAssignments"));
const MessageTemplates = lazy(() => import("./pages/master-data/MessageTemplates"));
const LineItemCatalog = lazy(() => import("./pages/master-data/LineItemCatalog"));
const ProjectSiteLocations = lazy(() => import("./pages/master-data/ProjectSiteLocations"));
const DiscountRules = lazy(() => import("./pages/master-data/DiscountRules"));
const DiscoveryQuestions = lazy(() => import("./pages/master-data/DiscoveryQuestions"));
const Technicians = lazy(() => import("./pages/master-data/Technicians"));
const IntakeRules = lazy(() => import("./pages/IntakeRules"));
const ChannelsIntegrations = lazy(() => import("./pages/ChannelsIntegrations"));
const Accounts = lazy(() => import("./pages/Accounts"));
const Contacts = lazy(() => import("./pages/Contacts"));
const AIReports = lazy(() => import("./pages/AIReports"));
const Settings = lazy(() => import("./pages/Settings"));
const LeadCreate = lazy(() => import("./pages/LeadCreate"));
const ActivitiesHub = lazy(() => import("./pages/ActivitiesHub"));
const CommunicationCenter = lazy(() => import("./pages/CommunicationCenter"));
const WorkflowAutomation = lazy(() => import("./pages/WorkflowAutomation"));
const ExecutiveDashboard = lazy(() => import("./pages/ExecutiveDashboard"));
const RepPortal = lazy(() => import("./pages/RepPortal"));
const ManagerPortal = lazy(() => import("./pages/ManagerPortal"));
const QuotationTemplateManager = lazy(() => import("./pages/QuotationTemplateManager"));
const AssetTracking = lazy(() => import("./pages/AssetTracking"));
const OrderDetail = lazy(() => import("./pages/OrderDetail"));
const SupplyQueue = lazy(() => import("./pages/SupplyQueue"));
const FulfillmentDetail = lazy(() => import("./pages/FulfillmentDetail"));
const Leads = lazy(() => import("./pages/Leads"));
const Opportunities = lazy(() => import("./pages/Opportunities"));
const OpportunityDetail = lazy(() => import("./pages/OpportunityDetail"));
const AccountDetail = lazy(() => import("./pages/AccountDetail"));
const Campaigns = lazy(() => import("./pages/Campaigns"));
const CampaignDetail = lazy(() => import("./pages/CampaignDetail"));
const SupportTickets = lazy(() => import("./pages/SupportTickets"));
const FieldService = lazy(() => import("./pages/FieldService"));
const QuoteDetail = lazy(() => import("./pages/QuoteDetail"));
const PublicQuoteReview = lazy(() => import("./pages/PublicQuoteReview"));
const PublicFeedback = lazy(() => import("./pages/PublicFeedback"));
const SiteInspections = lazy(() => import("./pages/SiteInspections"));
const SiteInspectionForm = lazy(() => import("./pages/SiteInspectionForm"));
const HeldEmails = lazy(() => import("./pages/HeldEmails"));
const FieldInspectorMobile = lazy(() => import("./pages/mobile/FieldInspectorMobile"));
const TechnicianMobile = lazy(() => import("./pages/mobile/TechnicianMobile"));
const PublicPrivacyPolicy = lazy(() => import("./pages/PublicPrivacyPolicy"));

const PageLoader = () => (
  <div className="min-h-[60vh] flex items-center justify-center">
    <div className="flex flex-col items-center gap-3">
      <div className="w-8 h-8 rounded-full border-3 border-slate-200 border-t-[#2B5BA8] animate-spin" />
      <span className="text-xs font-semibold text-slate-400">Loading workspace...</span>
    </div>
  </div>
);

const ProtectedRoute = () => {
  const { isAuthenticated } = useAuth();
  return isAuthenticated ? <Outlet /> : <Navigate to="/login" replace />;
};

/** Standardized Workspace Layout with Sidebar */
const RoleBasedLayout = () => {
  return <Layout />;
};

/** Redirect / to initial landing dashboard (My Work / Operational Dashboard) */
const RoleBasedHome = () => {
  const { user } = useAuth();
  if (user?.role === "technician") {
    const isSmallScreen = typeof window !== "undefined" && window.innerWidth < 768;
    return <Navigate to={isInspectorAppMode() || isSmallScreen ? "/technician/mobile" : "/work-orders"} replace />;
  }
  if (isInspectorAppMode() || user?.role === "site_manager") {
    return <Navigate to="/inspector/mobile" replace />;
  }
  if (user?.role === "ops_manager" || user?.role === "hse_officer") {
    return <Navigate to="/site-inspections" replace />;
  }
  return <MyDashboard />;
};

/** Home redirect inside the Android field APK (supports both site_manager and technician) */
const FieldAppHome = () => {
  const { user } = useAuth();
  if (user?.role === "technician") {
    return <Navigate to="/technician/mobile" replace />;
  }
  return <Navigate to="/inspector/mobile" replace />;
};

/** Restricts sales data, user management, and admin pages from field/inspection-only roles */
const NonInspectionGuard = () => {
  const { user } = useAuth();
  if (user?.role === "site_manager") {
    return <Navigate to="/inspector/mobile" replace />;
  }
  if (user?.role === "ops_manager" || user?.role === "hse_officer") {
    return <Navigate to="/site-inspections" replace />;
  }
  if (user?.role === "technician") {
    return <Navigate to="/work-orders" replace />;
  }
  return <Outlet />;
};

const queryClient = new QueryClient();

function App() {
  const inspectorOnlyMode = isInspectorAppMode();

  return (
    <BrowserRouter>
      <BrandProvider>
        <AuthProvider>
          <VolviAssistProvider>
            <Suspense fallback={<PageLoader />}>
            <Routes>
          {inspectorOnlyMode ? (
            <>
              <Route path="/login" element={<Login />} />
              <Route path="/privacy" element={<PublicPrivacyPolicy />} />
              <Route path="/privacy-policy" element={<PublicPrivacyPolicy />} />
              <Route element={<ProtectedRoute />}>
                <Route path="/inspector/mobile" element={<FieldInspectorMobile />} />
                <Route path="/field-inspector" element={<FieldInspectorMobile />} />
                <Route path="/technician/mobile" element={<TechnicianMobile />} />
                <Route path="/" element={<FieldAppHome />} />
                <Route path="*" element={<FieldAppHome />} />
              </Route>
            </>
          ) : (
            <>
          <Route path="/quote" element={<PublicQuoteRequest />} />
          <Route path="/catalog" element={<PublicOfferConfirm />} />
          <Route path="/c/:code" element={<PublicOfferConfirm />} />
          <Route path="/offer/:token" element={<PublicOfferConfirm />} />
          <Route path="/q/:token" element={<PublicQuoteReview />} />
          <Route path="/feedback/:token" element={<PublicFeedback />} />
          <Route path="/privacy" element={<PublicPrivacyPolicy />} />
          <Route path="/privacy-policy" element={<PublicPrivacyPolicy />} />
          <Route path="/login" element={<Login />} />
          
          <Route element={<ProtectedRoute />}>
            {/* Dedicated Mobile Views for Field Roles */}
            <Route path="/inspector/mobile" element={<FieldInspectorMobile />} />
            <Route path="/field-inspector" element={<FieldInspectorMobile />} />
            <Route path="/technician/mobile" element={<TechnicianMobile />} />

            <Route element={<RoleBasedLayout />}>
              <Route path="/" element={<RoleBasedHome />} />
              
              {/* Site Inspections Workspace */}
              <Route path="/site-inspections" element={<SiteInspections />} />
              <Route path="/site-inspections/:id" element={<SiteInspectionForm />} />

              {/* Orders, Supply & Assets / Work Orders */}
              <Route path="/purchase-orders" element={<PurchaseOrders />} />
              <Route path="/orders/:id" element={<OrderDetail />} />
              <Route path="/supply" element={<SupplyQueue />} />
              <Route path="/supply/queue" element={<SupplyQueue />} />
              <Route path="/fulfillments/:id" element={<FulfillmentDetail />} />
              <Route path="/assets" element={<AssetTracking />} />
              <Route path="/tickets" element={<SupportTickets />} />
              <Route path="/support-tickets" element={<Navigate to="/tickets" replace />} />
              <Route path="/work-orders" element={<FieldService />} />
              <Route path="/field-service" element={<Navigate to="/work-orders" replace />} />

              {/* Routes restricted to sales, management, and admin */}
              <Route element={<NonInspectionGuard />}>
                <Route path="/home" element={<MyDashboard />} />
                <Route path="/inbox" element={<LeadInbox />} />
                <Route path="/kpi" element={<Navigate to="/salespersons" replace />} />

                {/* Pre-Sales Leads Workspace */}
                <Route path="/leads" element={<Leads />} />
                <Route path="/leads/new" element={<LeadCreate />} />
                <Route path="/leads/:id" element={<LeadDetail />} />
                <Route path="/held-emails" element={<HeldEmails />} />
                <Route path="/intake-queue" element={<HeldEmails />} />
                
                {/* Commercial Opportunities Workspace */}
                <Route path="/opportunities" element={<Opportunities />} />
                <Route path="/opportunities/:id" element={<OpportunityDetail />} />
                <Route path="/deals" element={<Opportunities />} />
                <Route path="/deals/:id" element={<OpportunityDetail />} />
                <Route path="/pipeline" element={<PipelineKanban />} />
                
                {/* Quotations Workspace */}
                <Route path="/quotes/new" element={<QuotationBuilder />} />
                <Route path="/quotes/:id" element={<QuoteDetail />} />
                <Route path="/quotes" element={<QuoteHistory />} />
                <Route path="/invoices" element={<Invoices />} />
                <Route path="/invoices/:id" element={<InvoiceDetail />} />
                <Route path="/price-book" element={<PriceBook />} />
                
                {/* Accounts & Contacts */}
                <Route path="/accounts" element={<Accounts />} />
                <Route path="/accounts/:id" element={<AccountDetail />} />
                <Route path="/customer/:id" element={<AccountDetail />} />
                <Route path="/contacts" element={<Contacts />} />
                
                {/* Marketing & Attribution */}
                <Route path="/campaigns" element={<Campaigns />} />
                <Route
                  path="/campaigns/:id"
                  element={
                    <ErrorBoundary>
                      <CampaignDetail />
                    </ErrorBoundary>
                  }
                />
                
                {/* Operations, Approvals & Governance */}
                <Route path="/approvals" element={<ApprovalQueue />} />
                <Route path="/rules" element={<AssignmentRules />} />
                <Route path="/salespersons" element={<SalespersonTracker />} />
                <Route path="/salespersons/:id" element={<SalespersonDetail />} />
                <Route path="/activities" element={<ActivitiesHub />} />
                <Route path="/communications" element={<CommunicationCenter />} />
                <Route path="/automation" element={<WorkflowAutomation />} />
                <Route path="/executive-bi" element={<ExecutiveDashboard />} />
                <Route path="/rep-portal" element={<RepPortal />} />
                <Route path="/manager-portal" element={<ManagerPortal />} />
                <Route path="/ai-reports" element={<AIReports />} />
                <Route path="/settings" element={<Settings />} />
                
                {/* Legacy Aliases */}
                <Route path="/sales-queue" element={<Navigate to="/inbox" replace />} />
                <Route path="/leads-table" element={<Navigate to="/leads" replace />} />
                
                {/* Master Data Routing */}
                <Route path="/master-data" element={<Navigate to="/master-data/catalog" replace />} />
                <Route path="/master-data/catalog" element={<LineItemCatalog />} />
                <Route path="/master-data/locations" element={<ProjectSiteLocations />} />
                <Route path="/master-data/requirements" element={<Requirements />} />
                <Route path="/master-data/line-items" element={<LineItems />} />
                <Route path="/master-data/construction-items" element={<ConstructionItems />} />
                <Route path="/master-data/pricing" element={<Pricing />} />
                <Route path="/master-data/quote-templates" element={<QuotationTemplateManager />} />
                <Route path="/master-data/lead-sources" element={<LeadSources />} />
                <Route path="/master-data/kpis" element={<Kpis />} />
                <Route path="/master-data/kpi-assignments" element={<KpiAssignments />} />
                <Route path="/master-data/message-templates" element={<MessageTemplates />} />
                <Route path="/master-data/discount-rules" element={<DiscountRules />} />
                <Route path="/master-data/discovery-questions" element={<DiscoveryQuestions />} />
                <Route path="/master-data/technicians" element={<Technicians />} />
                <Route path="/master-data/intake-rules" element={<IntakeRules />} />
                <Route path="/master-data/channels" element={<ChannelsIntegrations />} />
              </Route>
            </Route>
          </Route>
            </>
          )}
        </Routes>
            </Suspense>
          </VolviAssistProvider>
        </AuthProvider>
      </BrandProvider>
    </BrowserRouter>
  );
}

export default App;
