import React from 'react';
import { Link } from 'react-router-dom';
import { ShoppingCart, Ticket, Users } from 'lucide-react';

const cards = [
  {
    key: 'campaigns',
    to: '/winback',
    label: 'الحملات',
    accent: '#059669',
    iconWrap: 'bg-[#ECFDF5] text-[#047857]',
    Icon: Ticket,
  },
  {
    key: 'blog',
    to: '/website?tab=blog',
    label: 'المقالات',
    accent: '#059669',
    iconWrap: 'bg-[#ECFDF5] text-[#047857]',
    Icon: Users,
  },
  {
    key: 'orders',
    to: '/products?tab=orders',
    label: 'طلبيات المنتجات',
    accent: '#B45309',
    iconWrap: 'bg-[#FFFBEB] text-[#B45309]',
    Icon: ShoppingCart,
  },
];

const OverviewCards = ({ campaigns, blog, orders }) => {
  const values = { campaigns, blog, orders };
  return (
    <div className="grid grid-cols-3 gap-2">
      {cards.map(({ key, to, label, accent, iconWrap, Icon }) => (
        <Link
          key={key}
          to={to}
          className="flex items-center justify-between gap-2 rounded-3xl border border-[#E7F5EE] bg-white p-3 shadow-[0_2px_12px_rgba(5,150,105,0.06)] transition hover:border-[#A7F3D0] sm:p-4"
        >
          <div>
            <p className="whitespace-nowrap text-[10.5px] font-bold text-[#64748B] sm:text-[11px]">{label}</p>
            <p className="mt-1.5 text-[20px] font-extrabold leading-none tabular-nums sm:text-[24px]">{values[key]}</p>
          </div>
          <span className={`hidden h-10 w-10 items-center justify-center rounded-full sm:flex ${iconWrap}`}>
            <Icon size={18} />
          </span>
        </Link>
      ))}
    </div>
  );
};

export default OverviewCards;