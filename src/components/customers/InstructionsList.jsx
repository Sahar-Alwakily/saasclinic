import React, { useEffect, useMemo, useState } from 'react';
import { ref, onValue, set } from 'firebase/database';
import { FaTimes, FaPen, FaTrash, FaChevronDown } from 'react-icons/fa';
import { toast } from 'react-toastify';
import { database } from '../../APIFirebase/firebase';
import { useClinic } from '../../context/ClinicContext';
import { presentServiceCategories } from '../../constants/clinicCare';

const EditInstructionsModal = ({ show, onClose, serviceName, phase, initial, onSaved }) => {
  const { clinicPath } = useClinic();
  const [rows, setRows] = useState(initial || ['']);
  useEffect(() => { setRows(initial?.length ? initial : ['']); }, [initial, show]);
  if (!show) return null;
  return (
    <div className="fixed inset-0 z-[90] bg-black/40 flex items-center justify-center p-4" dir="rtl">
      <div className="w-full max-w-md space-y-3 rounded-3xl bg-white p-5 dark:bg-slate-800">
        <h4 className="font-bold">تعديل تعليمات {phase === 'during' ? 'وهي بالعلاج' : 'بعد العلاج'} · {serviceName}</h4>
        {rows.map((r, i) => (
          <div key={i} className="flex gap-2">
            <input value={r} onChange={(e) => setRows(rows.map((x, j) => (j === i ? e.target.value : x)))} className="h-11 min-w-0 flex-1 rounded-2xl border border-[#DCEBE2] bg-[#F7FBF8] px-3 outline-none focus:border-[#059669] dark:bg-slate-700" />
            <button type="button" onClick={() => setRows(rows.filter((_, j) => j !== i))} className="text-rose-500"><FaTrash /></button>
          </div>
        ))}
        <button type="button" className="text-xs font-bold text-emerald-700" onClick={() => setRows([...rows, ''])}>+ سطر</button>
        <div className="flex gap-2">
          <button type="button" onClick={onClose} className="flex-1 rounded-full bg-[#ECFDF5] py-2.5 font-bold text-[#047857]">إلغاء</button>
          <button
            type="button"
            className="flex-1 rounded-full bg-[#059669] py-2.5 font-bold text-white transition hover:bg-[#047857]"
            onClick={async () => {
              const arr = rows.map((x) => x.trim()).filter(Boolean);
              await set(ref(database, clinicPath(`treatments/customInstructions/${serviceName}/${phase}`)), arr);
              toast.success('انحفظت التعليمات');
              onSaved?.();
              onClose();
            }}
          >حفظ</button>
        </div>
      </div>
    </div>
  );
};

const InstructionsList = ({ show = true, onClose, embedded = false }) => {
  const { clinicPath } = useClinic();
  const [services, setServices] = useState([]);
  const [instructions, setInstructions] = useState({});
  const [cat, setCat] = useState('all');
  const [q, setQ] = useState('');
  const [openId, setOpenId] = useState(null);
  const [edit, setEdit] = useState(null);

  useEffect(() => {
    if ((!embedded && !show) || !clinicPath) return undefined;
    const u1 = onValue(ref(database, clinicPath('services')), (s) => {
      setServices(s.val() ? Object.entries(s.val()).map(([id, v]) => ({ id, ...v })) : []);
    });
    const u2 = onValue(ref(database, clinicPath('treatments/customInstructions')), (s) => setInstructions(s.val() || {}));
    return () => { u1(); u2(); };
  }, [show, embedded, clinicPath]);

  const categories = useMemo(
    () => presentServiceCategories(services),
    [services],
  );

  useEffect(() => {
    if (cat !== 'all' && !categories.some((c) => c.id === cat)) setCat('all');
  }, [cat, categories]);

  const list = useMemo(() => {
    const term = q.trim().toLowerCase();
    return services.filter((s) => {
      if (cat !== 'all' && s.category !== cat) return false;
      if (term && !String(s.title || '').toLowerCase().includes(term)) return false;
      return true;
    });
  }, [services, cat, q]);

  if (!embedded && !show) return null;

  const inner = (
    <div className="space-y-3" dir="rtl">
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="دوري عالخدمة" className="h-11 w-full rounded-full border border-[#DCEBE2] bg-white px-4 text-sm outline-none transition focus:border-[#059669]" />
      <div className="flex gap-2 overflow-x-auto no-scrollbar">
        <button type="button" onClick={() => setCat('all')} className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-bold ${cat === 'all' ? 'bg-[#059669] text-white' : 'bg-[#ECFDF5] text-[#047857]'}`}>الكل</button>
        {categories.map((c) => (
          <button key={c.id} type="button" onClick={() => setCat(c.id)} className={`shrink-0 px-3 py-1.5 rounded-full text-xs font-bold ${cat === c.id ? 'bg-[#059669] text-white' : 'bg-[#ECFDF5] text-[#047857]'}`}>{c.name} {services.filter((s) => s.category === c.id).length}</button>
        ))}
      </div>
      {!list.length && <p className="text-sm text-[#8a9199] py-8 text-center">ما في خدمات بعد — ضيفي الخدمة من قسم الخدمات.</p>}
      {list.map((s) => {
        const ins = instructions[s.title] || {};
        const open = openId === s.id;
        return (
          <div key={s.id} className="overflow-hidden rounded-3xl border border-[#DCEBE2] bg-white shadow-[0_12px_32px_-24px_rgba(5,150,105,0.35)]">
            <button type="button" onClick={() => setOpenId(open ? null : s.id)} className="w-full text-right p-4 flex justify-between items-center">
              <span className="font-bold text-[#111827]">{s.title}</span>
              <FaChevronDown className={`text-[#8a9199] transition ${open ? 'rotate-180' : ''}`} />
            </button>
            {open && (
              <div className="px-4 pb-4 space-y-3 text-sm">
                {['during', 'after'].map((ph) => (
                  <div key={ph} className={`rounded-2xl border p-3 ${ph === 'during' ? 'border-[#C9EEE0] bg-[#ECFDF5]' : 'border-[#F3E2C2] bg-[#FFFBEB]'}`}>
                    <div className="flex justify-between mb-2">
                      <span className="font-bold">{ph === 'during' ? 'وهي بالعلاج' : 'بعد العلاج'}</span>
                      <button type="button" className="text-emerald-700" onClick={() => setEdit({ serviceName: s.title, phase: ph, initial: ins[ph] || [] })}><FaPen /></button>
                    </div>
                    {(ins[ph] || []).length ? (ins[ph] || []).map((line, i) => <p key={i}>• {line}</p>) : <p className="text-[#8a9199]">ما في تعليمات بعد</p>}
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
      <EditInstructionsModal
        show={!!edit}
        onClose={() => setEdit(null)}
        serviceName={edit?.serviceName}
        phase={edit?.phase}
        initial={edit?.initial}
      />
    </div>
  );

  if (embedded) return inner;

  return (
    <div className="fixed inset-0 z-[70] bg-white overflow-y-auto" dir="rtl">
      <div className="sticky top-0 bg-white border-b border-[#e4eee8] p-4 flex justify-between items-center">
        <h2 className="font-bold text-lg">تعليمات الخدمات</h2>
        <button type="button" onClick={onClose} className="w-10 h-10 rounded-full bg-emerald-50 text-emerald-800 flex items-center justify-center"><FaTimes /></button>
      </div>
      <div className="p-4 max-w-3xl mx-auto">{inner}</div>
    </div>
  );
};

export default InstructionsList;
