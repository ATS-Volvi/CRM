import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { Layout } from "./components/Layout";
import { SalesLayout } from "./components/SalesLayout";
import { BrandProvider } from "./context/BrandContext";
import { VolviAssistProvider } from "./context/VolviAssistContext";

// Page Imports
import ManagementDashboard from "./pages/ManagementDashboard";
import MyDashboard from "./pages/MyDashboard";
import SalesQueue from "./pages/SalesQueue";
import LeadInbox from "./pages/LeadInbox";
import LeadDetail from "./pages/LeadDetail";
import PipelineKanban from "./pages/PipelineKanban";
import QuotationBuilder from "./pages/QuotationBuilder";
import QuoteHistory from "./pages/QuoteHistory";
import PriceBook from "./pages/PriceBook";
import PurchaseOrders from "./pages/PurchaseOrders";
import ApprovalQueue from "./pages/ApprovalQueue";
import AssignmentRules from "./pages/AssignmentRules";
import PublicQuoteRequest from "./pages/PublicQuoteRequest";
import Invoices from "./pages/Invoices";
import InvoiceDetail from "./pages/InvoiceDetail";
import Login from "./pages/Login";
import SalespersonTracker from "./pages/SalespersonTracker";
import SalespersonDetail from "./pages/SalespersonDetail";
import Requirements from "./pages/master-data/Requirements";
import LineItems from "./pages/master-data/LineItems";
import ConstructionItems from "./pages/master-data/ConstructionItems";
import Pricing from "./pages/master-data/Pricing";
import LeadSources from "./pages/master-data/LeadSources";
import Kpis from "./pages/master-data/Kpis";
import KpiAssignments from "./pages/master-data/KpiAssignments";
import MessageTemplates from "./pages/master-data/MessageTemplates";
import LineItemCatalog from "./pages/master-data/LineItemCatalog";
import ProjectSiteLocations from "./pages/master-data/ProjectSiteLocations";
import DiscountRules from "./pages/master-data/DiscountRules";
import DiscoveryQuestions from "./pages/master-data/DiscoveryQuestions";
import IntakeRules from "./pages/IntakeRules";
import Accounts from "./pages/Accounts";
import Contacts from "./pages/Contacts";

import AIReports from "./pages/AIReports";
import Settings from "./pages/Settings";
import LeadCreate from "./pages/LeadCreate";
import ActivitiesHub from "./pages/ActivitiesHub";
import CommunicationCenter from "./pages/CommunicationCenter";
import WorkflowAutomation from "./pages/WorkflowAutomation";
import ExecutiveDashboard from "./pages/ExecutiveDashboard";
import RepPortal from "./pages/RepPortal";
import ManagerPortal from "./pages/ManagerPortal";
import QuotationTemplateManager from "./pages/QuotationTemplateManager";
import AssetTracking from "./pages/AssetTracking";
import OrderDetail from "./pages/OrderDetail";
import SupplyQueue from "./pages/SupplyQueue";
import FulfillmentDetail from "./pages/FulfillmentDetail";
import Leads from "./pages/Leads";
import Opportunities from "./pages/Opportunities";
import OpportunityDetail from "./pages/OpportunityDetail";
import AccountDetail from "./pages/AccountDetail";
import Campaigns from "./pages/Campaigns";
import CampaignDetail from "./pages/CampaignDetail";
import { ErrorBoundary } from "./components/ErrorBoundary";
import SupportTickets from "./pages/SupportTickets";
import FieldService from "./pages/FieldService";
import { AuthProvider, useAuth } from "./context/AuthContext";
import { Navigate, Outlet } from "react-router-dom";

import QuoteDetail from "./pages/QuoteDetail";
import PublicQuoteReview from "./pages/PublicQuoteReview";
import PublicFeedback from "./pages/PublicFeedback";
import SiteInspections from "./pages/SiteInspections";
import SiteInspectionForm from "./pages/SiteInspectionForm";
import HeldEmails from "./pages/HeldEmails";
import FieldInspectorMobile from "./pages/mobile/FieldInspectorMobile";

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
  if (user?.role === "site_manager") {
    return <Navigate to="/inspector/mobile" replace />;
  }
  if (user?.role === "ops_manager") {
    return <Navigate to="/site-inspections" replace />;
  }
  return <MyDashboard />;
};

/** Restricts sales data, user management, and admin pages from inspection-only roles */
const NonInspectionGuard = () => {
  const { user } = useAuth();
  if (user?.role === "site_manager") {
    return <Navigate to="/inspector/mobile" replace />;
  }
  if (user?.role === "ops_manager") {
    return <Navigate to="/site-inspections" replace />;
  }
  return <Outlet />;
};

const queryClient = new QueryClient();

function App() {
  return (
    <BrowserRouter>
      <BrandProvider>
        <AuthProvider>
          <VolviAssistProvider>
            <Routes>
          <Route path="/quote" element={<PublicQuoteRequest />} />
          <Route path="/q/:token" element={<PublicQuoteReview />} />
          <Route path="/feedback/:token" element={<PublicFeedback />} />
          <Route path="/login" element={<Login />} />
          
          <Route element={<ProtectedRoute />}>
            {/* Dedicated Mobile View for Field Inspectors */}
            <Route path="/inspector/mobile" element={<FieldInspectorMobile />} />
            <Route path="/field-inspector" element={<FieldInspectorMobile />} />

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
                <Route path="/master-data/intake-rules" element={<IntakeRules />} />
              </Route>
            </Route>
          </Route>
        </Routes>
          </VolviAssistProvider>
        </AuthProvider>
      </BrandProvider>
    </BrowserRouter>
  );
}

export default App;
