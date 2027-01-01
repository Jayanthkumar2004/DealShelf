import { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Link } from 'react-router-dom';
import { ToastProvider } from './contexts/ToastContext';
import { SettingsProvider } from './contexts/SettingsContext';
import { AuthProvider } from './contexts/AuthContext';
import { WishlistProvider } from './contexts/WishlistContext';
import StoreLayout from './components/store/StoreLayout';
import { RequireAdmin, RequireAuth } from './components/auth/ProtectedRoute';

// Storefront pages (lazy-loaded per route)
const HomePage = lazy(() => import('./pages/store/HomePage'));
const ProductListPage = lazy(() => import('./pages/store/ProductListPage'));
const ProductDetailPage = lazy(() => import('./pages/store/ProductDetailPage'));
const DealsPage = lazy(() => import('./pages/store/DealsPage'));
const CouponsPage = lazy(() => import('./pages/store/CouponsPage'));
const StoresPage = lazy(() => import('./pages/store/StoresPage'));
const WishlistPage = lazy(() => import('./pages/store/WishlistPage'));
const AccountPage = lazy(() => import('./pages/store/AccountPage'));
const LoginPage = lazy(() => import('./pages/store/AuthPages').then((m) => ({ default: m.LoginPage })));
const RegisterPage = lazy(() => import('./pages/store/AuthPages').then((m) => ({ default: m.RegisterPage })));
const AboutPage = lazy(() => import('./pages/store/StaticPages').then((m) => ({ default: m.AboutPage })));
const ContactPage = lazy(() => import('./pages/store/StaticPages').then((m) => ({ default: m.ContactPage })));
const AffiliateDisclosurePage = lazy(() => import('./pages/store/StaticPages').then((m) => ({ default: m.AffiliateDisclosurePage })));
const PrivacyPolicyPage = lazy(() => import('./pages/store/StaticPages').then((m) => ({ default: m.PrivacyPolicyPage })));
const TermsPage = lazy(() => import('./pages/store/StaticPages').then((m) => ({ default: m.TermsPage })));

// Admin panel (lazy-loaded separately from storefront bundle)
const AdminLayout = lazy(() => import('./components/admin/AdminLayout'));
const AdminDashboardPage = lazy(() => import('./pages/admin/AdminDashboardPage'));
const AdminProductsPage = lazy(() => import('./pages/admin/AdminProductsPage'));
const AdminCategoriesPage = lazy(() => import('./pages/admin/AdminCategoriesPage'));
const AdminStoresPage = lazy(() => import('./pages/admin/AdminStoresPage'));
const AdminDealsPage = lazy(() => import('./pages/admin/AdminDealsPage'));
const AdminHomepagePage = lazy(() => import('./pages/admin/AdminHomepagePage'));
const AdminSeoPage = lazy(() => import('./pages/admin/AdminSeoPage'));
const AdminSettingsPage = lazy(() => import('./pages/admin/AdminSettingsPage'));
const AdminBrandsPage = lazy(() => import('./pages/admin/AdminResourcePages').then((m) => ({ default: m.AdminBrandsPage })));
const AdminBannersPage = lazy(() => import('./pages/admin/AdminResourcePages').then((m) => ({ default: m.AdminBannersPage })));
const AdminCouponsPage = lazy(() => import('./pages/admin/AdminResourcePages').then((m) => ({ default: m.AdminCouponsPage })));
const AdminNotificationsPage = lazy(() => import('./pages/admin/AdminResourcePages').then((m) => ({ default: m.AdminNotificationsPage })));
const AdminClickAnalyticsPage = lazy(() => import('./pages/admin/AdminAnalyticsPage').then((m) => ({ default: m.AdminClickAnalyticsPage })));
const AdminTrafficAnalyticsPage = lazy(() => import('./pages/admin/AdminAnalyticsPage').then((m) => ({ default: m.AdminTrafficAnalyticsPage })));
const AdminUsersPage = lazy(() => import('./pages/admin/AdminCommunityPages').then((m) => ({ default: m.AdminUsersPage })));
const AdminWishlistAnalyticsPage = lazy(() => import('./pages/admin/AdminCommunityPages').then((m) => ({ default: m.AdminWishlistAnalyticsPage })));
const AdminReviewsPage = lazy(() => import('./pages/admin/AdminCommunityPages').then((m) => ({ default: m.AdminReviewsPage })));
const AdminLogsPage = lazy(() => import('./pages/admin/AdminCommunityPages').then((m) => ({ default: m.AdminLogsPage })));

function RouteFallback() {
  return (
    <div className="page-loader">
      <div className="spinner" /> Loading...
    </div>
  );
}

function NotFoundPage() {
  return (
    <div className="container" style={{ paddingTop: 48 }}>
      <div className="empty-state">
        <h3>Page Not Found</h3>
        <p>The page you requested does not exist.</p>
        <Link to="/" className="btn btn-primary btn-sm">Back to Home</Link>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <SettingsProvider>
          <WishlistProvider>
            <BrowserRouter>
              <Suspense fallback={<RouteFallback />}>
                <Routes>
                  {/* Customer Storefront */}
                  <Route element={<StoreLayout />}>
                    <Route path="/" element={<HomePage />} />
                    <Route path="/products" element={<ProductListPage />} />
                    <Route path="/category/:slug" element={<ProductListPage />} />
                    <Route path="/store/:slug" element={<ProductListPage />} />
                    <Route path="/brand/:slug" element={<ProductListPage />} />
                    <Route path="/product/:slug" element={<ProductDetailPage />} />
                    <Route path="/deals" element={<DealsPage />} />
                    <Route path="/coupons" element={<CouponsPage />} />
                    <Route path="/stores" element={<StoresPage />} />
                    <Route path="/wishlist" element={<WishlistPage />} />
                    <Route path="/account" element={<RequireAuth><AccountPage /></RequireAuth>} />
                    <Route path="/login" element={<LoginPage />} />
                    <Route path="/register" element={<RegisterPage />} />
                    <Route path="/about" element={<AboutPage />} />
                    <Route path="/contact" element={<ContactPage />} />
                    <Route path="/affiliate-disclosure" element={<AffiliateDisclosurePage />} />
                    <Route path="/privacy-policy" element={<PrivacyPolicyPage />} />
                    <Route path="/terms" element={<TermsPage />} />
                    <Route path="*" element={<NotFoundPage />} />
                  </Route>

                  {/* Admin Auth */}
                  <Route path="/admin/login" element={<LoginPage adminMode />} />

                  {/* Protected Admin Dashboard (18 Sections) */}
                  <Route
                    path="/admin"
                    element={
                      <RequireAdmin>
                        <AdminLayout />
                      </RequireAdmin>
                    }
                  >
                    <Route index element={<AdminDashboardPage />} />
                    <Route path="products" element={<AdminProductsPage />} />
                    <Route path="categories" element={<AdminCategoriesPage />} />
                    <Route path="brands" element={<AdminBrandsPage />} />
                    <Route path="stores" element={<AdminStoresPage />} />
                    <Route path="deals" element={<AdminDealsPage />} />
                    <Route path="banners" element={<AdminBannersPage />} />
                    <Route path="homepage" element={<AdminHomepagePage />} />
                    <Route path="click-analytics" element={<AdminClickAnalyticsPage />} />
                    <Route path="traffic-analytics" element={<AdminTrafficAnalyticsPage />} />
                    <Route path="users" element={<AdminUsersPage />} />
                    <Route path="wishlist-analytics" element={<AdminWishlistAnalyticsPage />} />
                    <Route path="reviews" element={<AdminReviewsPage />} />
                    <Route path="coupons" element={<AdminCouponsPage />} />
                    <Route path="seo" element={<AdminSeoPage />} />
                    <Route path="notifications" element={<AdminNotificationsPage />} />
                    <Route path="settings" element={<AdminSettingsPage />} />
                    <Route path="logs" element={<AdminLogsPage />} />
                  </Route>
                </Routes>
              </Suspense>
            </BrowserRouter>
          </WishlistProvider>
        </SettingsProvider>
      </AuthProvider>
    </ToastProvider>
  );
}
