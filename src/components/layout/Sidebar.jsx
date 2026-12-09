import React from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { ClipboardList, Lock, LogOut, PieChart, X } from 'lucide-react';
import { BILLING_LOCKED } from '../../config/lockedPages';
import { useClinic } from '../../context/ClinicContext';
import { useAuth } from '../../context/AuthContext';
import { useShellNav } from './shellNav';

const linkClass = ({ isActive }) =>
  `flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-[14px] transition-colors ${
    isActive
      ? 'bg-[#DDF3E6] font-bold text-[#1E2229] dark:bg-[rgba(16,185,129,0.18)]'
      : 'font-medium text-[#6b7280] hover:bg-[#f3f5f7] hover:text-[#1E2229]'
  }`;

const childClass = ({ isActive }) =>
  `block rounded-xl px-3 py-1.5 text-[12px] ${
    isActive ? 'bg-[#EDF5F2] font-semibold text-[#1F5C4D]' : 'text-[#9ca3af] hover:text-[#1F5C4D]'
  }`;

const NAV = [
  { to: '/reports', label: 'التقارير', icon: PieChart, admin: true },
  { to: '/settings', label: 'الإعدادات', icon: ClipboardList, admin: true },
  { group: 'أساسي' },
  { to: '/dashboard', label: 'الرئيسية' },
  {
    to: '/appointments',
    label: 'المواعيد',
    children: [
      { to: '/appointments', label: 'الحجوزات' },
      { to: '/appointments/waitlist', label: 'قائمة الانتظار', cap: 'ops' },
      { to: '/appointments/gaps', label: 'المواعيد المتاحة', cap: 'ops' },
      { to: '/appointments/reminders', label: 'التذكيرات والقواعد', cap: 'ops' },
      { to: '/appointments/attendance', label: 'الحضور' },
    ],
  },
  {
    to: '/customers',
    label: 'المرضى',
    admin: true,
    children: [
      { to: '/customers', label: 'كل العميلات' },
      { to: '/treatments', label: 'متابعة العلاجات', cap: 'treatments' },
    ],
  },
  { group: 'العيادة' },
  { to: '/services', label: 'الخدمات' },
  {
    to: '/products',
    label: 'المنتجات',
    admin: true,
    children: [
      { to: '/products', label: 'الكتالوج' },
      { to: '/orders', label: 'الطلبيات' },
    ],
  },
  {
    to: '/team',
    label: 'الفريق',
    admin: true,
    children: [
      { to: '/staff', label: 'الموظفات' },
      { to: '/appointments/schedule', label: 'دوام الموظفين' },
      { to: '/branches', label: 'الفروع والجداول' },
    ],
  },
  { group: 'النمو' },
  {
    to: '/marketing',
    label: 'التسويق',
    admin: true,
    cap: 'marketing',
    children: [
      { to: '/marketing', label: 'نظرة الحملات' },
    ],
  },
  { to: '/winback', label: 'استرجاع المرضى', admin: true, cap: 'winback' },
  { to: '/assistant', label: 'ورفة الذكي', admin: true, cap: 'assistant' },
  {
    to: '/website',
    label: 'الموقع',
    admin: true,
    children: [
      { to: '/website', label: 'معلومات الموقع' },
      { to: '/website?tab=policies', label: 'السياسات' },
      { to: '/website?tab=blog', label: 'المدونة' },
    ],
  },
  { group: 'المنصة' },
  { to: '/billing', label: 'المدفوعات', admin: true, locked: BILLING_LOCKED },
  { to: '/support', label: 'طلبات المنصة', admin: true },
];

function ClinicMark() {
  return (
    <svg width="36" height="36" viewBox="0 0 36 36" fill="none" aria-hidden="true">
      <path d="M8 27.5V14.2L18 8l10 6.2v13.3" stroke="#1C9A74" strokeWidth="2.15" strokeLinejoin="round" />
      <path d="M14.2 27.5V18.2h7.6v9.3" stroke="#1C9A74" strokeWidth="2.15" strokeLinejoin="round" />
    </svg>
  );
}

const Sidebar = () => {
  const { isAdmin, hasCap = () => false } = useClinic();
  const { logout } = useAuth();
  const navigate = useNavigate();
  const { pathname, search } = useLocation();

  const childIsActive = (to) => {
    const [path, qs] = String(to).split('?');
    if (path === '/appointments') return pathname === '/appointments';
    if (path === '/customers') return pathname === '/customers' || pathname.startsWith('/customers/');
    if (pathname !== path && !pathname.startsWith(`${path}/`)) return false;
    const want = new URLSearchParams(qs || '');
    const have = new URLSearchParams(search);
    if (!qs) return !have.get('tab');
    return [...want.entries()].every(([k, v]) => have.get(k) === v);
  };

  const { open, setOpen } = useShellNav();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const visible = NAV.filter((item) => {
    if (item.group) return true;
    return (!item.admin || isAdmin) && (!item.cap || hasCap(item.cap));
  }).map((item) => (
    item.group ? item : { ...item, children: item.children?.filter((c) => !c.cap || hasCap(c.cap)) }
  ));

  const groups = [];
  let current = null;
  visible.forEach((item) => {
    if (item.group) {
      current = { label: item.group, items: [] };
      groups.push(current);
      return;
    }
    if (!current) {
      current = { label: '', items: [] };
      groups.push(current);
    }
    current.items.push(item);
  });

  return (
    <aside
      className={`saas-rail fixed right-0 top-0 z-50 flex h-dvh w-[min(16rem,88vw)] flex-col border-l pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)] transition-transform duration-200 lg:sticky lg:my-3 lg:ms-3 lg:me-2 lg:h-[calc(100dvh-1.5rem)] lg:translate-x-0 lg:rounded-[28px] lg:border lg:shadow-[0_16px_40px_-28px_rgba(15,23,42,0.35)] ${
        open ? 'translate-x-0' : 'translate-x-full'
      }`}
    >
      <div className="relative flex items-center justify-center px-4 pb-2 pt-7">
        <ClinicMark />
        <button type="button" className="absolute end-3 top-4 p-2 text-[#6b7280] lg:hidden" aria-label="إغلاق" onClick={() => setOpen(false)}>
          <X size={16} />
        </button>
      </div>

      <nav className="no-scrollbar flex-1 overflow-y-auto px-3 pb-4">
        {groups.filter((g) => g.items.length).map((group) => (
          <div key={group.label || 'root'} className={group.label ? 'mt-4' : 'mt-2'}>
            {group.label && (
              <p className="px-3 pb-1.5 text-[12.5px] font-medium text-[#c0c5cc]">{group.label}</p>
            )}
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const childActive = item.children?.some((c) => childIsActive(c.to));
                const sectionOpen = item.to === '/appointments'
                  ? pathname.startsWith('/appointments') && pathname !== '/appointments/schedule'
                  : pathname === item.to || pathname.startsWith(`${item.to}/`) || childActive;
                return (
                  <div key={item.to}>
                    {item.locked ? (
                      <div
                        className="flex items-center justify-between gap-2.5 rounded-xl px-3 py-2.5 text-[14px] font-medium text-[#9ca3af] cursor-not-allowed"
                        aria-disabled="true"
                        title="مقفلة"
                      >
                        <span className="truncate">{item.label}</span>
                        <Lock className="shrink-0" size={13} aria-hidden="true" />
                      </div>
                    ) : (
                      <NavLink end to={item.to} className={({ isActive }) => linkClass({ isActive: isActive || sectionOpen })}>
                        {Icon && <Icon className="shrink-0" size={16} strokeWidth={1.75} />}
                        <span className="truncate">{item.label}</span>
                      </NavLink>
                    )}
                    {item.children && sectionOpen && (
                      <div className="mx-3 my-1 space-y-0.5">
                        {item.children.map((c) => (
                          <Link key={c.to} to={c.to} className={childClass({ isActive: childIsActive(c.to) })}>
                            {c.label}
                          </Link>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="p-3">
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-[13px] text-[#6b7280] hover:bg-[#f3f5f7]"
        >
          <LogOut size={14} /> خروج
        </button>
      </div>
    </aside>
  );
};

export default Sidebar;
