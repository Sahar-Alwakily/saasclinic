import React from 'react';
import { Link, useLocation } from 'react-router-dom';

const TABS = [
  { to: '/team', label: 'نظرة', exact: true },
  { to: '/staff', label: 'الموظفات' },
  { to: '/appointments/schedule', label: 'الدوام' },
  { to: '/branches', label: 'الفروع' },
];

const TeamNav = () => {
  const { pathname } = useLocation();

  return (
    <nav
      aria-label="أقسام الفريق"
      className="grid w-full grid-cols-4 gap-1 rounded-full border border-[#DCEBE2] bg-white p-1 shadow-[0_12px_32px_-24px_rgba(5,150,105,0.35)] sm:inline-flex sm:w-auto"
    >
      {TABS.map((tab) => {
        const active = tab.exact
          ? pathname === tab.to
          : pathname === tab.to || pathname.startsWith(`${tab.to}/`);
        return (
          <Link
            key={tab.to}
            to={tab.to}
            aria-current={active ? 'page' : undefined}
            className={`whitespace-nowrap rounded-full px-2 py-1.5 text-center text-[11px] font-bold transition-colors sm:px-3 sm:text-[11.5px] ${
              active
                ? 'bg-[#059669] text-white'
                : 'text-[#5F6F7E] hover:bg-[#F2FAF6] hover:text-[#047857]'
            }`}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
};

export default TeamNav;
