import React, { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ClinicProvider, useClinic } from './context/ClinicContext';
import { LocaleProvider, useLocale } from './context/LocaleContext';
import PlanGate from './components/plan/PlanGate';
import PublicClinicGate from './components/public/PublicClinicGate';

// Route-level chunks: heavy dashboards/editors/themes load only when visited.
const LandingPage = lazy(() => import('./pages/LandingPage'));
const RegisterClinic = lazy(() => import('./pages/RegisterClinic'));
const Login = lazy(() => import('./pages/Login'));
const SupportAccess = lazy(() => import('./pages/SupportAccess'));
const DashboardLayout = lazy(() => import('./components/layout/DashboardLayout'));
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Appointments = lazy(() => import('./pages/Appointments'));
const Customers = lazy(() => import('./pages/Customers'));
const Services = lazy(() => import('./pages/Services'));
const Settings = lazy(() => import('./pages/Settings'));
const PublicBooking = lazy(() => import('./pages/PublicBooking'));
const Staff = lazy(() => import('./pages/Staff'));
const CustomerProfile = lazy(() => import('./pages/CustomerProfile'));
const TreatmentTracker = lazy(() => import('./pages/TreatmentTracker'));
const ServiceDetails = lazy(() => import('./pages/ServiceDetails'));
const PublicBranch = lazy(() => import('./pages/PublicBranch'));
const Orders = lazy(() => import('./pages/Orders'));
const Products = lazy(() => import('./pages/Products'));
const Branches = lazy(() => import('./pages/Branches'));
const Winback = lazy(() => import('./pages/Winback'));
const ManageAppointment = lazy(() => import('./pages/ManageAppointment'));
const WaitlistOffer = lazy(() => import('./pages/WaitlistOffer'));
const GroupOffer = lazy(() => import('./pages/GroupOffer'));
const Website = lazy(() => import('./pages/Website'));
const Assistant = lazy(() => import('./pages/Assistant'));
const Marketing = lazy(() => import('./pages/Marketing'));
const Marketplace = lazy(() => import('./pages/Marketplace'));
const PublicProvider = lazy(() => import('./pages/PublicProvider'));
const Stories = lazy(() => import('./pages/Stories'));
const Reports = lazy(() => import('./pages/Reports'));
const Billing = lazy(() => import('./pages/Billing'));
const Team = lazy(() => import('./pages/Team'));
const SupportRequests = lazy(() => import('./pages/SupportRequests'));
const bootScreen = (
  <div className="saas-app min-h-screen flex items-center justify-center bg-[#f3f5f7] text-[#8a9199] text-sm dark:bg-[#101920] dark:text-[#9aa7b0]">جاري فتح مساحة العمل...</div>
);

const SuspendedClinic = () => {
  const { logout } = useAuth();
  const { dir } = useLocale();
  return (
    <div dir={dir} className="min-h-screen flex items-center justify-center bg-[#F7F8F6] p-6">
      <div className="max-w-md bg-white border border-[#E5E9EC] rounded-2xl p-8 text-center space-y-3">
        <p className="text-[11px] tracking-[0.22em] uppercase text-[#A67C2D] font-semibold">account paused</p>
        <h1 className="text-2xl font-semibold text-[#202A32]">العيادة متوقفة مؤقتاً</h1>
        <p className="text-sm text-[#75818B] leading-relaxed">تم إيقاف هذا الحساب من إدارة المنصة. مساحة العمل وصفحة الحجز غير متاحتين حتى يُعاد التشغيل.</p>
        <button type="button" onClick={() => logout()} className="mt-2 text-sm font-semibold text-[#172B3A]">خروج</button>
      </div>
    </div>
  );
};

const ProtectedApp = ({ children }) => {
  const { user, loading: authLoading, userMeta } = useAuth();
  const { loadingClinic, clinicInfo } = useClinic();

  if (authLoading || loadingClinic) return bootScreen;
  if (!user) return <Navigate to="/login" replace />;
  if (clinicInfo && clinicInfo.isActive === false && userMeta?.role !== 'support') return <SuspendedClinic />;
  return children;
};

/** Admin-only routes are hidden from workers in the sidebar; enforce the same boundary on direct URLs. */
const AdminOnly = ({ children }) => {
  const { isAdmin } = useClinic();
  return isAdmin ? children : <Navigate to="/dashboard" replace />;
};

const adminRoute = (element) => <AdminOnly>{element}</AdminOnly>;

function App() {
  return (
    <BrowserRouter>
      <LocaleProvider>
      <AuthProvider>
        <ClinicProvider>
        <Suspense fallback={bootScreen}>
<Routes>
            {/* الصفحة الرئيسية */}
            <Route path="/" element={<Marketplace />} />
            <Route path="/place/:clinicId" element={<PublicProvider />} />
            <Route path="/for-providers" element={<LandingPage />} />
            
            {/* مسارات عامة */}
            <Route path="/register" element={<RegisterClinic />} />
            <Route path="/login" element={<Login />} />
            <Route path="/impersonate/:token" element={<SupportAccess />} />
            
            {/* ✅ مسارات واجهة الزباين (عامة، بدون حماية) */}
            <Route path="/book/:clinicId" element={<PublicClinicGate><PublicBooking /></PublicClinicGate>} />
            <Route path="/book/:clinicId/service/:serviceId" element={<PublicClinicGate><ServiceDetails /></PublicClinicGate>} />
            <Route path="/book/:clinicId/branch/:branchId" element={<PublicClinicGate><PublicBranch /></PublicClinicGate>} />
            <Route path="/book/:clinicId/manage/:token" element={<PublicClinicGate requirePublished={false}><ManageAppointment /></PublicClinicGate>} />
            <Route path="/book/:clinicId/offer/:token" element={<PublicClinicGate requirePublished={false}><WaitlistOffer /></PublicClinicGate>} />
            <Route path="/group/:clinicId/:offerId" element={<PublicClinicGate requirePublished={false}><GroupOffer /></PublicClinicGate>} />

            {/* مسارات محمية (للعاملين بالعيادة فقط) */}
            <Route element={<ProtectedApp><DashboardLayout /></ProtectedApp>}>
              <Route path="/dashboard" element={<Dashboard />} />
              <Route path="/appointments" element={<Appointments />} />
              <Route path="/appointments/waitlist" element={<PlanGate cap="ops"><Appointments /></PlanGate>} />
              <Route path="/appointments/gaps" element={<PlanGate cap="ops"><Appointments /></PlanGate>} />
              <Route path="/appointments/reminders" element={<PlanGate cap="ops"><Appointments /></PlanGate>} />
              <Route path="/appointments/attendance" element={<Appointments />} />
              <Route path="/appointments/schedule" element={adminRoute(<Appointments />)} />
              <Route path="/ops" element={<Navigate to="/appointments/gaps" replace />} />
              <Route path="/customers" element={adminRoute(<Customers />)} />
              <Route path="/customers/:id" element={adminRoute(<CustomerProfile />)} />
              <Route path="/website" element={adminRoute(<Website />)} />
              <Route path="/website/editor" element={<Navigate to="/website" replace />} />
              <Route path="/assistant" element={adminRoute(<PlanGate cap="assistant"><Assistant /></PlanGate>)} />
              <Route path="/winback" element={adminRoute(<PlanGate cap="winback"><Winback /></PlanGate>)} />
              <Route path="/marketing" element={adminRoute(<PlanGate cap="marketing"><Marketing /></PlanGate>)} />
              <Route path="/stories" element={adminRoute(<Stories />)} />
              <Route path="/reports" element={adminRoute(<Reports />)} />
              <Route path="/team" element={adminRoute(<Team />)} />
              <Route path="/billing" element={adminRoute(<Billing />)} />
              <Route path="/support" element={adminRoute(<SupportRequests />)} />
              <Route path="/treatments" element={adminRoute(<PlanGate cap="treatments"><TreatmentTracker /></PlanGate>)} />
              <Route path="/services" element={<Services />} />
              <Route path="/products" element={adminRoute(<Products />)} />
              <Route path="/orders" element={adminRoute(<Orders />)} />
              <Route path="/staff" element={adminRoute(<Staff />)} />
              <Route path="/blog" element={<Navigate to="/website?tab=blog" replace />} />
              <Route path="/branches" element={adminRoute(<Branches />)} />
              <Route path="/settings" element={adminRoute(<Settings />)} />
            </Route>

            {/* أي مسار غلط يروح للرئيسية */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
        </ClinicProvider>
      </AuthProvider>
      </LocaleProvider>
    </BrowserRouter>
  );
}

export default App;
