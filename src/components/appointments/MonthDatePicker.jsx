import React, { useEffect, useMemo, useState } from 'react';
import { FaChevronLeft, FaChevronRight } from 'react-icons/fa';
import { addDays, toYmd } from '../../utils/scheduleSlots';

const SHORT_DAYS = ['ح', 'ن', 'ث', 'ر', 'خ', 'ج', 'س'];

function monthStart(date) {
  return new Date(date.getFullYear(), date.getMonth(), 1, 12, 0, 0, 0);
}

export default function MonthDatePicker({ selectedDate, onSelect, counts = {} }) {
  const selectedYmd = toYmd(selectedDate);
  const todayYmd = toYmd(new Date());
  const [cursor, setCursor] = useState(() => monthStart(selectedDate));

  useEffect(() => {
    setCursor(monthStart(selectedDate));
  }, [selectedDate, selectedYmd]);

  const cells = useMemo(() => {
    const start = monthStart(cursor);
    const gridStart = addDays(start, -start.getDay());
    return Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
  }, [cursor]);

  const monthLabel = cursor.toLocaleDateString('ar', { month: 'long', year: 'numeric' });
  const selectedLabel = selectedDate.toLocaleDateString('ar', {
    weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
  });

  const shiftMonth = (delta) => {
    setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + delta, 1, 12, 0, 0, 0));
  };

  return (
    <section className="rounded-xl border border-[#E4EAEE] bg-white p-3" aria-label="اختاري التاريخ">
      <p className="text-[11px] font-bold tracking-wide text-[#94A3B8]">اختاري التاريخ</p>
      <p className="mt-0.5 text-[13px] font-extrabold text-[#0F172A]">{selectedLabel}</p>
      <div className="mt-3 flex items-center justify-between gap-2">
        <button type="button" onClick={() => shiftMonth(-1)} className="grid h-8 w-8 place-items-center rounded-lg border border-[#E4EAEE] text-[#334155] hover:border-[#0FA3A3] hover:text-[#0E7490]" aria-label="الشهر السابق">
          <FaChevronRight className="text-[11px]" />
        </button>
        <p className="text-[12.5px] font-bold text-[#0F172A]">{monthLabel}</p>
        <button type="button" onClick={() => shiftMonth(1)} className="grid h-8 w-8 place-items-center rounded-lg border border-[#E4EAEE] text-[#334155] hover:border-[#0FA3A3] hover:text-[#0E7490]" aria-label="الشهر التالي">
          <FaChevronLeft className="text-[11px]" />
        </button>
      </div>
      <div className="mt-3 grid grid-cols-7 gap-1 text-center">
        {SHORT_DAYS.map((name) => (
          <span key={name} className="py-1 text-[10px] font-bold text-[#94A3B8]">{name}</span>
        ))}
        {cells.map((date) => {
          const ymd = toYmd(date);
          const inMonth = date.getMonth() === cursor.getMonth();
          const selected = ymd === selectedYmd;
          const today = ymd === todayYmd;
          const count = counts[ymd] || 0;
          return (
            <button
              key={ymd}
              type="button"
              onClick={() => onSelect(date)}
              className={[
                'relative flex h-9 flex-col items-center justify-center rounded-lg text-[12px] font-bold tabular-nums transition-colors',
                selected ? 'bg-[#0FA3A3] text-white' : today ? 'border border-[#059669] text-[#047857]' : inMonth ? 'text-[#0F172A] hover:bg-[#F4F7F8]' : 'text-[#CBD5E1] hover:bg-[#F4F7F8]',
              ].join(' ')}
              aria-pressed={selected}
              aria-label={date.toLocaleDateString('ar', { weekday: 'long', day: 'numeric', month: 'long' })}
            >
              {date.getDate()}
              {count > 0 && (
                <span className={`absolute bottom-1 h-1 w-1 rounded-full ${selected ? 'bg-white' : 'bg-[#059669]'}`} />
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
}
