import PricingPage from "@/pages/PricingPage";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ThemeProvider } from "@/components/ThemeProvider";
import { AuthProvider } from "@/contexts/AuthContext";
import Index from "./pages/Index";
import AboutUsPage from "./pages/AboutUsPage";
import ContactUsPage from "./pages/ContactUsPage";
import NotFound from "./pages/NotFound";
import LoginPage from "./pages/LoginPage";
import SignupPage from "./pages/SignupPage";
import AuthCallbackPage from "./pages/AuthCallbackPage";
import ForgotPasswordPage from "./pages/ForgotPasswordPage";
import ResetPasswordPage from "./pages/ResetPasswordPage";
import VerifyEmailPage from "./pages/VerifyEmailPage";
import AcceptInvitePage from "./pages/AcceptInvitePage";
import ProtectedRoute from "./components/ProtectedRoute";
import CloudOnly from "./components/CloudOnly";
import DashboardHome from "./pages/dashboard/DashboardHome";
import InventoryPage from "./pages/dashboard/InventoryPage";
import OrdersPage from "./pages/dashboard/OrdersPage";
import WarehousesPage from "./pages/dashboard/WarehousesPage";
import MovementsPage from "./pages/dashboard/MovementsPage";
import BillingPage from "./pages/dashboard/BillingPage";
import MarketplaceBillingPage from "./pages/dashboard/MarketplaceBillingPage";
import SettingsPage from "./pages/dashboard/SettingsPage";
import AlertsPage from "./pages/dashboard/AlertsPage";
import SuppliersPage from "./pages/dashboard/SuppliersPage";
import PurchaseOrdersPage from "./pages/dashboard/PurchaseOrdersPage";
import AdminDashboard from "./pages/admin/AdminDashboard";
import AdminTenantsPage from "./pages/admin/AdminTenantsPage";
import AdminUsersPage from "./pages/admin/AdminUsersPage";
import AdminAnalyticsPage from "./pages/admin/AdminAnalyticsPage";
import PlatformAnalyticsPage from "./pages/super-admin/PlatformAnalyticsPage";
import PlatformRevenuePage from "./pages/super-admin/PlatformRevenuePage";
import PlatformSettingsPage from "./pages/super-admin/PlatformSettingsPage";
import AdminAgentsPage from "./pages/admin/AdminAgentsPage";
import SuperAdminDashboard from "./pages/super-admin/SuperAdminDashboard";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <ThemeProvider defaultTheme="light" storageKey="inventory-theme" attribute="class">
      <AuthProvider>
        <TooltipProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<Index />} />
            <Route path="/pricing" element={<CloudOnly><PricingPage /></CloudOnly>} />
            <Route path="/about" element={<AboutUsPage />} />
            <Route path="/contact" element={<ContactUsPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/signup" element={<SignupPage />} />
            <Route path="/auth/callback" element={<AuthCallbackPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route path="/verify-email" element={<VerifyEmailPage />} />
            <Route path="/invite" element={<AcceptInvitePage />} />

            {/* Tenant routes */}
            <Route element={<ProtectedRoute allowedRoles={["tenant"]} />}>
              <Route path="/dashboard" element={<DashboardHome />} />
              <Route path="/dashboard/inventory" element={<InventoryPage />} />
              <Route path="/dashboard/suppliers" element={<SuppliersPage />} />
              <Route path="/dashboard/purchase-orders" element={<PurchaseOrdersPage />} />
              <Route path="/dashboard/orders" element={<OrdersPage />} />
              <Route path="/dashboard/warehouses" element={<WarehousesPage />} />
              <Route path="/dashboard/movements" element={<MovementsPage />} />
              <Route path="/dashboard/alerts" element={<AlertsPage />} />
              <Route path="/dashboard/billing" element={<CloudOnly fallback="/dashboard"><BillingPage /></CloudOnly>} />
              <Route path="/dashboard/marketplace-billing" element={<CloudOnly fallback="/dashboard"><MarketplaceBillingPage /></CloudOnly>} />
              <Route path="/dashboard/settings" element={<SettingsPage />} />
            </Route>

            {/* Admin routes */}
            <Route element={<ProtectedRoute allowedRoles={["admin"]} />}>
              <Route path="/admin" element={<AdminDashboard />} />
              <Route path="/admin/analytics" element={<AdminAnalyticsPage />} />
              <Route path="/admin/tenants" element={<AdminTenantsPage />} />
              <Route path="/admin/users" element={<AdminUsersPage />} />
              <Route path="/admin/agents" element={<AdminAgentsPage />} />
              <Route path="/admin/inventory" element={<InventoryPage />} />
              <Route path="/admin/suppliers" element={<SuppliersPage />} />
              <Route path="/admin/purchase-orders" element={<PurchaseOrdersPage />} />
              <Route path="/admin/orders" element={<OrdersPage />} />
              <Route path="/admin/warehouses" element={<WarehousesPage />} />
              <Route path="/admin/movements" element={<MovementsPage />} />
              <Route path="/admin/billing" element={<CloudOnly fallback="/admin"><BillingPage /></CloudOnly>} />
              <Route path="/admin/settings" element={<SettingsPage />} />
            </Route>

            {/* Super Admin routes: InventoryOS Cloud only (self-hosted installs have no platform operator) */}
            <Route element={<CloudOnly fallback="/login"><ProtectedRoute allowedRoles={["super_admin"]} /></CloudOnly>}>
              <Route path="/super-admin" element={<SuperAdminDashboard />} />
              <Route path="/super-admin/analytics" element={<PlatformAnalyticsPage />} />
              <Route path="/super-admin/tenants" element={<AdminTenantsPage />} />
              <Route path="/super-admin/admins" element={<AdminUsersPage />} />
              <Route path="/super-admin/users" element={<AdminUsersPage />} />
              <Route path="/super-admin/agents" element={<AdminAgentsPage />} />
              <Route path="/super-admin/inventory" element={<InventoryPage />} />
              <Route path="/super-admin/orders" element={<OrdersPage />} />
              <Route path="/super-admin/warehouses" element={<WarehousesPage />} />
              <Route path="/super-admin/movements" element={<MovementsPage />} />
              <Route path="/super-admin/alerts" element={<AlertsPage />} />
              <Route path="/super-admin/revenue" element={<PlatformRevenuePage />} />
              <Route path="/super-admin/billing" element={<Navigate to="/super-admin/revenue" replace />} />
              <Route path="/super-admin/settings" element={<PlatformSettingsPage />} />
            </Route>

            <Route path="*" element={<NotFound />} />
          </Routes>
        </BrowserRouter>
        </TooltipProvider>
      </AuthProvider>
    </ThemeProvider>
  </QueryClientProvider>
);

export default App;
