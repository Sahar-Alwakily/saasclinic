import React from 'react';
import { useLocation } from 'react-router-dom';
import { useClinic } from '../../context/ClinicContext';
import { useAuth } from '../../context/AuthContext';
import ThemeToggle from '../dashboard/ThemeToggle';
import NotificationBell from './NotificationBell';
import { useShellNav } from './shellNav';
import { FaBars } from 'react-icons/fa';

const TITLES = [
  ['/appointments/waitlist', 'زباين بدون موعد'],
  ['/appointments/gaps', 'أوقات فاضية'],
  ['/appointments/reminders', 'التذكيرات والقواعد'],
  ['/appointments/schedule', 'دوام الموظفين'],
  ['/appointments/attendance', 'الحضور'],
  ['/appointments', 'المواعيد'],
  ['/customers', 'الزباين'],
  ['/services', 'الخدمات'],
  ['/treatments', 'متابعة العلاجات'],
  ['/products', 'المنتجات'],
  ['/website', 'موقع العيادة'],
  ['/assistant', 'مساعدة ذكية'],
  ['/winback', 'زباين غابوا'],
  ['/marketing', 'عروض للزباين'],
  ['/orders', 'طلبيات المنتجات'],
  ['/reports', 'التقارير'],
  ['/staff', 'الموظفين'],
  ['/branches', 'الفروع'],
  ['/team', 'الفريق والفروع'],
  ['/billing', 'المدفوعات'],
  ['/settings', 'الإعدادات'],
  ['/dashboard', 'الرئيسية'],
  ['/support', 'طلبات المنصة'],
];

function pageTitle(pathname, search) {
  if (pathname.startsWith('/customers/')) return 'ملف الزبون';
  const tab = new URLSearchParams(search).get('tab');
  if (pathname === '/settings' && tab === 'integrations') return 'حسابات التواصل';
  if (pathname === '/website' && tab === 'policies') return 'قوانين الموقع';
  if (pathname === '/orders' || (pathname === '/products' && tab === 'orders')) return 'طلبيات المنتجات';
  if (pathname === '/website' && tab === 'blog') return 'مقالات الموقع';
  const hit = TITLES.find(([path]) => pathname === path || pathname.startsWith(`${path}/`));
  return hit ? hit[1] : 'مساحة العمل';
}

const Topbar = () => {
  const { clinicInfo, userRole, isSupport } = useClinic();
  const { user } = useAuth();
  const { setOpen } = useShellNav();
  const { pathname, search } = useLocation();
  const title = pageTitle(pathname, search);
  const displayName = clinicInfo?.ownerName || clinicInfo?.name || 'المحل';
  // أول حرف من الاسم، لا أول رمز: أسماء تبدأ برقم كانت تُظهر الرقم في الأفاتار
  const initial = ([displayName, clinicInfo?.name, user?.email]
    .map((v) => String(v || '').match(/\p{L}/u)?.[0])
    .find(Boolean) || 'و').toUpperCase();

  return (
    <header className="saas-topbar sticky top-0 z-30 flex min-h-16 items-center justify-between gap-3 px-3 pt-[env(safe-area-inset-top)] sm:px-6">
      <div className="flex items-center gap-3 min-w-0 flex-1">
        <button
          type="button"
          className="lg:hidden shrink-0 w-10 h-10 rounded-2xl bg-[#111827] text-white flex items-center justify-center"
          aria-label="فتح القائمة"
          onClick={() => setOpen(true)}
        >
          <FaBars size={14} />
        </button>
        <h1 className="min-w-0 break-words text-[15px] font-bold leading-tight text-[#111827] dark:text-white sm:text-[17px]">{title}</h1>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <ThemeToggle />
        <NotificationBell />
        <div className="hidden sm:flex items-center gap-2 ps-1">
          <div className="w-9 h-9 rounded-full bg-[#EDF5F2] text-[#1F5C4D] font-bold flex items-center justify-center text-sm">{initial}</div>
          <div className="leading-tight min-w-0">
            <p className="max-w-[9rem] break-words text-[13px] font-bold leading-tight text-[#111827] dark:text-[#E8EEEA]">{displayName}</p>
            <p className="text-[11px] text-[#9ca3af]">{isSupport ? 'دعم' : userRole === 'admin' ? 'صاحب المحل' : 'تشغيل'}</p>
          </div>
        </div>
      </div>
    </header>
  );
};

export default Topbar;
