import React from 'react';
import ConsoleChat from '../components/assistant/ConsoleChat';
import { useClinicSnapshot } from '../hooks/useClinicSnapshot';

const card = 'rounded-3xl border border-[#DCEBE2] bg-white shadow-[0_12px_32px_-24px_rgba(5,150,105,0.35)] dark:border-white/10 dark:bg-[#111827]';

// صفحة المساعد الذكي نفسها: اسأل بصوتك أو بالكتابة، والجواب من بيانات محلك الحقيقية.
const Assistant = () => {
  const brief = useClinicSnapshot('/assistant');
  const counts = brief.counts || {};
  const setup = brief.setup || {};

  const kpis = [
    { label: 'مواعيد اليوم', value: String(brief.todayBookings?.total ?? 0), note: brief.todayBookings?.pending ? `${brief.todayBookings.pending} ناطر تأكيد` : 'ما في ناطر تأكيد' },
    { label: 'الزباين', value: String(counts.customers ?? 0), note: 'ملفات مسجلة بمحلك' },
    { label: 'الخدمات', value: String(counts.services ?? 0), note: 'خدمات مسجلة بمحلك' },
    {
      label: 'تجهيز المحل',
      value: setup.total ? `${setup.doneCount}/${setup.total}` : '—',
      note: setup.total && setup.doneCount < setup.total ? 'اسأل: شو ناقص لأكمل؟' : 'محلك جاهز',
    },
  ];

  return (
    <div className="mx-auto max-w-[1360px] space-y-3 text-[#0F172A] dark:text-[#E8EEEA] sm:space-y-4" dir="rtl">
      <div className="flex flex-nowrap items-center gap-2">
        <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full border border-[#C9EEE0] bg-[#ECFDF5] px-3 py-2 text-[11px] font-bold text-[#047857] sm:px-3.5 sm:text-[12.5px]">مساعدة ذكية</span>
        <p className="min-w-0 truncate text-[12px] text-[#5F6F7E] dark:text-[#9aa7b0]">اسأل بصوتك أو بالكتابة، والجواب من بيانات محلك.</p>
      </div>

      <section aria-label="أعداد محلك" className="grid grid-cols-2 gap-2 sm:grid-cols-4 sm:gap-3">
        {kpis.map((k) => (
          <div key={k.label} className={`${card} min-w-0 px-3 py-3 sm:px-5 sm:py-4`}>
            <p className="flex items-center gap-1.5 whitespace-nowrap text-[11px] font-bold text-[#5F6F7E] dark:text-[#9aa7b0] sm:text-[12px]">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#059669]" />
              {k.label}
            </p>
            <p className="mt-1.5 truncate text-[20px] font-extrabold leading-none tabular-nums text-[#059669] sm:mt-2.5 sm:text-[30px]">{k.value}</p>
            <p className="mt-1.5 truncate text-[11px] text-[#5F6F7E] dark:text-[#9aa7b0]">{k.note}</p>
          </div>
        ))}
      </section>

      <ConsoleChat embedded />
    </div>
  );
};

export default Assistant;
