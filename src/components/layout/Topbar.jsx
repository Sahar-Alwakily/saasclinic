import React from 'react';
import { useLocation } from 'react-router-dom';
import { useClinic } from '../../context/ClinicContext';
import { useAuth } from '../../context/AuthContext';
import ThemeToggle from '../dashboard/ThemeToggle';
import NotificationBell from './NotificationBell';
import { useShellNav } from './shellNav';
import { FaBars } from 'react-icons/fa';

const TITLES = [
  ['/appointments/waitlist', 'زبونات بدون موعد'],
  ['/appointments/gaps', 'أوقات فاضية'],
  ['/appointments/reminders', 'التذكيرات والقواعد'],
  ['/appointments/schedule', 'دوام الموظفات'],
  ['/appointments/attendance', 'الحضور'],
  ['/appointments', 'المواعيد'],
  ['/customers', 'الزبونات'],
  ['/services', 'الخدمات'],
  ['/treatments', 'متابعة العلاجات'],
  ['/products', 'المنتجات'],
  ['/website', 'موقع العيادة'],
  ['/assistant', 'مساعدة ذكية'],
  ['/winback', 'زبونات غابوا'],
  ['/marketing', 'عروض للزبونات'],
  ['/blog', 'المحتوى'],
  ['/orders', 'طلبيات المنتجات'],
  ['/reports', 'التقارير'],
  ['/staff', 'الموظفات'],
  ['/branches', 'الفروع'],
  ['/team', 'الفريق والفروع'],
  ['/billing', 'المدفوعات'],
  ['/settings', 'الإعدادات'],
  ['/dashboard', 'الرئيسية'],
  ['/ops', 'تعبئة السجل'],
  ['/support', 'طلبات المنصة'],
];

function pageTitle(pathname, search) {
  if (pathname.startsWith('/customers/')) return 'ملف الزبونة';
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
  const initial = (clinicInfo?.name || user?.email || 'ن').trim().charAt(0);

  return (
    <header className="saas-topbar sticky top-0 z-30 px-3 sm:px-6 h-16 flex items-center justify-between gap-3 pt-[env(safe-area-inset-top)]">
      <div className="flex items-center gap-3 min-w-0 flex-1">
        <button
          type="button"
          className="lg:hidden shrink-0 w-10 h-10 rounded-2xl bg-[#111827] text-white flex items-center justify-center"
          aria-label="فتح القائمة"
          onClick={() => setOpen(true)}
        >
          <FaBars size={14} />
        </button>
        <h1 className="text-[17px] font-bold leading-tight truncate text-[#111827] dark:text-white">{title}</h1>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <ThemeToggle />
        <NotificationBell />
        <div className="hidden sm:flex items-center gap-2 ps-1">
          <div className="w-9 h-9 rounded-full bg-[#EDF5F2] text-[#1F5C4D] font-bold flex items-center justify-center text-sm">{initial}</div>
          <div className="leading-tight min-w-0">
            <p className="text-[13px] font-bold text-[#111827] dark:text-[#E8EEEA] truncate max-w-[9rem]">{clinicInfo?.ownerName || clinicInfo?.name || 'العيادة'}</p>
            <p className="text-[11px] text-[#9ca3af]">{isSupport ? 'دعم' : userRole === 'admin' ? 'مالكة' : 'تشغيل'}</p>
          </div>
        </div>
      </div>
    </header>
  );
};

export default Topbar;
