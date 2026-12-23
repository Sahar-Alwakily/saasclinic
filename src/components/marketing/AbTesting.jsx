import React from 'react';

const field = 'mt-1 min-h-28 w-full resize-y rounded-2xl border border-[#D1FAE5] bg-[#F0FDF9] px-3.5 py-2.5 text-[13px] outline-none focus:border-[#059669]';
const primary = 'mt-4 whitespace-nowrap rounded-full bg-[#059669] px-4 py-2.5 text-[12.5px] font-bold text-white transition hover:bg-[#047857] disabled:opacity-60';

const SAMPLE = { a: 186, b: 124 };

const AbTesting = ({ templateA, templateB, onChangeA, onChangeB, onSave, saving }) => {
  const total = SAMPLE.a + SAMPLE.b;
  const lead = SAMPLE.a === SAMPLE.b ? 'زي بعض' : SAMPLE.a > SAMPLE.b ? 'الرسالة الأولى' : 'الرسالة الثانية';
  return (
    <section className="rounded-3xl border border-[#E7F5EE] bg-white p-4 shadow-[0_2px_12px_rgba(5,150,105,0.06)]">
      <h2 className="flex flex-wrap items-center gap-2 text-[15px] font-bold">
        جربي رسالتين
        <span className="rounded-full border border-[#FDE68A] bg-[#FFFBEB] px-2 py-0.5 text-[10px] font-bold text-[#B45309]">مثال بس · أرقام مو حقيقية</span>
      </h2>
      <p className="mt-1 mb-4 text-[12px] text-[#64748B]">رسالتين للزبونات، شوفي أي وحدة أحسن. الأرقام هون مثال بس.</p>
      <div className="grid gap-3 md:grid-cols-2">
        <label className="text-[13px] font-bold">
          الرسالة الأولى
          <textarea value={templateA} onChange={(e) => onChangeA(e.target.value)} className={field} />
        </label>
        <label className="text-[13px] font-bold">
          الرسالة الثانية
          <textarea value={templateB} onChange={(e) => onChangeB(e.target.value)} className={field} />
        </label>
      </div>
      <div className="mt-4 space-y-2">
        <div className="flex justify-between text-[11px] text-[#64748B]">
          <span>ضغطات الأولى (مثال) · {SAMPLE.a}</span>
          <span>ضغطات الثانية (مثال) · {SAMPLE.b}</span>
        </div>
        <div className="flex h-2.5 overflow-hidden rounded-full bg-[#ECFDF5]">
          <div className="bg-[#059669]" style={{ width: `${Math.round((SAMPLE.a / total) * 100)}%` }} />
          <div className="bg-[#A7F3D0]" style={{ width: `${Math.round((SAMPLE.b / total) * 100)}%` }} />
        </div>
        <p className="text-[13px]">الأحسن بالمثال: <span className="font-bold">{lead}</span></p>
      </div>
      <button type="button" onClick={onSave} disabled={saving} className={primary}>
        {saving ? 'عم بينحفظ...' : 'احفظي الرسالتين'}
      </button>
    </section>
  );
};

export default AbTesting;