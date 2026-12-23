import React from 'react';

const TeamStatStrip = ({ items = [] }) => (
  <section className="grid grid-cols-4 gap-2 lg:gap-3">
    {items.map((item) => {
      const accent = ['#0FA3A3', '#0E7490'].includes(item.accent) ? '#059669' : (item.accent || '#059669');
      return (
        <div
          key={item.label}
          className="min-w-0 rounded-3xl border border-[#E7F5EE] bg-white px-2.5 py-3 shadow-[0_2px_12px_rgba(5,150,105,0.06)] sm:px-5 sm:py-4"
        >
          <p className="flex items-center gap-1 text-[10px] font-bold leading-tight text-[#64748B] sm:text-[11px]">
            <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: accent }} />
            <span className="sm:hidden">{item.short || item.label}</span>
            <span className="hidden sm:inline">{item.label}</span>
          </p>
          <p
            className="mt-1.5 text-[20px] font-bold leading-none tabular-nums sm:text-[30px] sm:font-light"
            style={{ color: accent }}
          >
            {item.value}
          </p>
          {item.note && <p className="mt-1.5 hidden truncate text-[10.5px] text-[#7C8A99] sm:block">{item.note}</p>}
        </div>
      );
    })}
  </section>
);

export default TeamStatStrip;
