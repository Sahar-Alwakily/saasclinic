import React from 'react';

const TeamStatStrip = ({ items = [] }) => (
  <section className="grid grid-cols-4 gap-2 sm:gap-3">
    {items.map((item) => {
      const accent = ['#0FA3A3', '#0E7490'].includes(item.accent) ? '#059669' : (item.accent || '#059669');
      return (
        <div
          key={item.label}
          className="min-w-0 rounded-2xl border border-[#DCEBE2] bg-white p-2.5 shadow-[0_12px_32px_-24px_rgba(5,150,105,0.35)] sm:rounded-3xl sm:p-4"
        >
          <p className="flex items-center gap-1.5 truncate text-[10.5px] font-bold text-[#4B5D6E] sm:text-[12px]">
            <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: accent }} />
            <span className="truncate sm:hidden">{item.short || item.label}</span>
            <span className="hidden truncate sm:inline">{item.label}</span>
          </p>
          <p
            className="mt-1.5 truncate text-[20px] font-extrabold leading-none tabular-nums sm:mt-2.5 sm:text-[30px]"
            style={{ color: accent }}
          >
            {item.value}
          </p>
          {item.note && <p className="mt-1.5 hidden truncate text-[11px] text-[#5F6F7E] sm:block">{item.note}</p>}
        </div>
      );
    })}
  </section>
);

export default TeamStatStrip;
