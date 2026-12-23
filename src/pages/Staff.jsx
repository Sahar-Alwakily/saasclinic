import React, { useState, useEffect } from 'react';
import { ref, onValue } from 'firebase/database';
import { httpsCallable } from 'firebase/functions';
import { database, functions } from '../APIFirebase/firebase';
import { useClinic } from '../context/ClinicContext';
import { withinUserLimit } from '../config/plans';
import { FaPlus, FaUserTie, FaTrash, FaTimes, FaEnvelope, FaTimesCircle, FaEye, FaEyeSlash } from 'react-icons/fa';
import { toast, ToastContainer } from 'react-toastify';
import { Link } from 'react-router-dom';
import TeamNav from '../components/team/TeamNav';
import TeamStatStrip from '../components/team/TeamStatStrip';

const CATEGORIES = [
  { id: 'laser', name: 'ليزر' },
  { id: 'vitamins', name: 'فيتامينات' },
  { id: 'cosmetica', name: 'كوسميتيكا' },
  { id: 'beauty', name: 'تجميل' },
  { id: 'all', name: 'كل الشغل (سكرتيرة/مديرة)' },
];

const field = 'w-full rounded-2xl border border-[#D1FAE5] bg-[#F0FDF9] px-3.5 py-2.5 text-[13px] outline-none transition focus:border-[#059669]';

const Staff = () => {
  const { clinicPath, clinicId, clinicInfo, plan, planConfig, isSupport } = useClinic();
  const [staff, setStaff] = useState([]);
  const [userCount, setUserCount] = useState(0);
  const [branches, setBranches] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const [form, setForm] = useState({
    name: '',
    email: '',
    password: '',
    category: 'laser',
    branch: '',
  });
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!clinicPath) return;
    const usersPath = clinicPath('users');
    const branchesPath = clinicPath('branches');
    if (!usersPath || !branchesPath) return;

    const unsubUsers = onValue(ref(database, usersPath), (snap) => {
      const val = snap.val();
      const all = val ? Object.entries(val).map(([id, item]) => ({ id, ...item })) : [];
      setUserCount(all.length);
      setStaff(all.filter((u) => u.role !== 'admin'));
    });

    const unsubBranches = onValue(ref(database, branchesPath), (snap) => {
      const val = snap.val();
      const list = val ? Object.entries(val).map(([id, item]) => ({ id, ...item })) : [];
      setBranches(list);
      if (list.length > 0 && !form.branch) {
        setForm(prev => ({ ...prev, branch: list[0].id }));
      }
      setLoading(false);
    });

    return () => { unsubUsers(); unsubBranches(); };
  }, [clinicPath]);

  const handleAddStaff = async (e) => {
    e.preventDefault();
    if (!form.name || !form.email || !form.password || !form.branch) {
      return toast.error('عبّي كل الخانات');
    }
    if (form.password.length < 6) {
      return toast.error('كلمة السر 6 أحرف عالأقل');
    }

    if (!isSupport && !withinUserLimit(clinicInfo, userCount, planConfig)) {
      return toast.error(`باقتك بتسمح بـ ${plan?.maxUsers} حسابات بس`);
    }

    setSubmitting(true);

    try {
      const create = httpsCallable(functions, 'createStaffUser');
      await create({
        clinicId,
        name: form.name,
        email: form.email.trim(),
        password: form.password,
        category: form.category,
        branch: form.branch,
      });

      toast.success('انضافت الموظفة');
      setShowModal(false);
      setShowPassword(false);
      setForm({ name: '', email: '', password: '', category: 'laser', branch: branches[0]?.id || '' });
    } catch (error) {
      console.error(error);
      const code = error.code || error.details?.code;
      if (code === 'already-exists' || code === 'functions/already-exists') {
        toast.error('هالإيميل مستعمل قبل');
      } else {
        toast.error('ما انضافت الموظفة، جربي مرة ثانية');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('متأكدة بدك تحذفي هالموظفة؟')) return;
    try {
      const removeStaff = httpsCallable(functions, 'deleteStaffUser');
      await removeStaff({ clinicId, staffUid: id });
      toast.success('انحذفت الموظفة');
    } catch {
      toast.error('ما انحذفت الموظفة، جربي مرة ثانية');
    }
  };

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-[#E4EAEE] border-t-[#059669]" />
      </div>
    );
  }

  const categoriesUsed = new Set(staff.map((member) => member.category).filter(Boolean)).size;
  const maxUsers = Number.isFinite(plan?.maxUsers) ? plan.maxUsers : null;

  return (
    <div className="mx-auto max-w-[1360px] space-y-5 text-[#0F172A]" dir="rtl">
      <ToastContainer position="top-left" rtl />

      <header className="space-y-2">
        <div className="flex flex-nowrap items-center justify-between gap-2">
          <span className="shrink-0 whitespace-nowrap rounded-full border border-[#C9EEE0] bg-[#ECFDF5] px-3 py-2 text-[11px] font-bold text-[#047857] sm:text-[12.5px]">كل الموظفات</span>
          <button
            type="button"
            onClick={() => {
              if (!isSupport && !withinUserLimit(clinicInfo, userCount, planConfig)) {
                return toast.error(`باقتك بتسمح بـ ${plan?.maxUsers} حسابات بس`);
              }
              setShowModal(true);
            }}
            className="inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-[#059669] px-3 py-2 text-[11px] font-bold text-white shadow-[0_10px_20px_-12px_rgba(5,150,105,0.8)] transition hover:bg-[#047857] sm:px-4 sm:text-[12.5px]"
          >
            <FaPlus className="text-[11px]" /> موظفة جديدة
          </button>
        </div>
        <TeamNav />
      </header>

      <TeamStatStrip
        items={[
          { label: 'الموظفات', short: 'موظفات', value: staff.length, note: 'موظفات شغالات', accent: '#059669' },
          { label: 'الفروع', short: 'فروع', value: branches.length, note: 'فروع العيادة', accent: '#059669' },
          { label: 'شو بيشتغلوا', short: 'شغلهم', value: categoriesUsed, note: 'أنواع شغل', accent: '#059669' },
          {
            label: 'حد الحسابات',
            short: 'الحد',
            value: maxUsers ? `${userCount} / ${maxUsers}` : userCount,
            note: maxUsers ? `باقة ${plan?.name || 'الحالية'}` : 'بدون حد',
            accent: '#B45309',
          },
        ]}
      />

      {staff.length === 0 ? (
        <section className="rounded-3xl border border-[#E7F5EE] bg-white px-5 py-10 text-center shadow-[0_2px_12px_rgba(5,150,105,0.06)]">
          <h3 className="text-[13.5px] font-bold text-[#334155]">ما في موظفات بعد</h3>
          <p className="mt-1 text-[11.5px] text-[#94A3B8]">ضيفي موظفة حتى تدير المواعيد.</p>
        </section>
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {staff.map((member) => {
            const branchName = branches.find((b) => b.id === member.branch)?.name || 'ما انكتب';
            return (
              <article key={member.id} className="relative overflow-hidden rounded-3xl border border-[#E7F5EE] bg-white p-4 shadow-[0_2px_12px_rgba(5,150,105,0.06)]">
                <span className="absolute inset-y-0 start-0 w-[3px] bg-[#059669]" />
                <div className="flex items-start gap-3 ps-1.5">
                  <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#ECFDF5] text-[13px] font-bold text-[#047857]">
                    {(member.name || 'م').trim().charAt(0)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate text-[13.5px] font-bold text-[#0F172A]">{member.name}</h3>
                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                      <span className="rounded-full border border-[#C9EEE0] bg-[#ECFDF5] px-2 py-0.5 text-[9.5px] font-bold text-[#047857]">
                        {CATEGORIES.find((c) => c.id === member.category)?.name || 'ما انكتب'}
                      </span>
                      <span className="rounded-full border border-[#E4EAEE] bg-[#F8FAFC] px-2 py-0.5 text-[9.5px] font-bold text-[#475569]">
                        {branchName}
                      </span>
                    </div>
                    <p className="mt-2 flex items-center gap-1.5 text-[10.5px] text-[#94A3B8]">
                      <FaEnvelope className="shrink-0 text-[9px]" />
                      <span dir="ltr" className="truncate">{member.email}</span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleDelete(member.id)}
                    className="grid h-8 w-8 shrink-0 place-items-center rounded-full border border-[#F7D3D3] bg-[#FEF2F2] text-[#DC2626] transition-colors hover:border-[#DC2626]"
                    aria-label={`حذف ${member.name}`}
                  >
                    <FaTrash className="text-[10px]" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/50 p-4">
          <div className="w-full max-w-md overflow-hidden rounded-3xl border border-[#E7F5EE] bg-white shadow-[0_2px_12px_rgba(5,150,105,0.06)]" dir="rtl">
            <div className="flex items-center justify-between gap-3 border-b border-[#E7F5EE] px-5 py-4">
              <div className="flex items-center gap-2.5">
                <span className="grid h-8 w-8 place-items-center rounded-full bg-[#ECFDF5] text-[#047857]"><FaUserTie className="text-[11px]" /></span>
                <h3 className="text-[14px] font-extrabold">موظفة جديدة</h3>
              </div>
              <button
                type="button"
                onClick={() => { setShowModal(false); setShowPassword(false); }}
                className="grid h-8 w-8 place-items-center rounded-full border border-[#E7F5EE] text-[#64748B] transition-colors hover:border-[#059669] hover:text-[#047857]"
                aria-label="إغلاق"
              >
                <FaTimes className="text-[11px]" />
              </button>
            </div>

            <form onSubmit={handleAddStaff} className="space-y-3 p-5">
              <label className="block text-[10.5px] font-bold text-[#64748B]">اسم الموظفة
                <input type="text" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required className={`${field} mt-1`} />
              </label>
              <label className="block text-[10.5px] font-bold text-[#64748B]">إيميلها للدخول
                <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required className={`${field} mt-1`} dir="ltr" />
              </label>
              <label className="block text-[10.5px] font-bold text-[#64748B]">كلمة سر مؤقتة
                <span className="relative block">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={form.password}
                    onChange={(e) => setForm({ ...form, password: e.target.value })}
                    required
                    placeholder="6 أحرف عالأقل"
                    autoComplete="new-password"
                    className={`${field} mt-1 pe-10`}
                    dir="ltr"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute end-1 top-1/2 -translate-y-1/2 mt-0.5 rounded-full p-2 text-[#64748B] hover:text-[#047857]"
                    aria-label={showPassword ? 'خبي كلمة السر' : 'بيني كلمة السر'}
                    aria-pressed={showPassword}
                  >
                    {showPassword ? <FaEyeSlash className="text-[12px]" /> : <FaEye className="text-[12px]" />}
                  </button>
                </span>
              </label>
              <label className="block text-[10.5px] font-bold text-[#64748B]">شو بتشتغل
                <select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} className={`${field} mt-1`}>
                  {CATEGORIES.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </label>
              <label className="block text-[10.5px] font-bold text-[#64748B]">الفرع
                <select
                  value={form.branch}
                  onChange={(e) => setForm({ ...form, branch: e.target.value })}
                  required
                  className={`${field} mt-1`}
                >
                  <option value="" disabled>اختاري الفرع</option>
                  {branches.map(b => (
                    <option key={b.id} value={b.id}>{b.name}</option>
                  ))}
                </select>
              </label>

              <button type="submit" disabled={submitting || branches.length === 0} className="mt-1 w-full rounded-full bg-[#059669] py-2.5 text-[12.5px] font-bold text-white transition-colors hover:bg-[#047857] disabled:opacity-50">
                {submitting ? 'عم تنضاف...' : 'ضيفي الموظفة'}
              </button>
              {branches.length === 0 && (
                <p className="flex items-center justify-center gap-1.5 text-[10.5px] text-[#DC2626]">
                  <FaTimesCircle className="text-[9px]" /> ضيفي فرع أول من «الفروع»
                </p>
              )}
            </form>
          </div>
        </div>
      )}

      <p className="text-[10.5px] text-[#94A3B8]">
        شو بتشتغل وفرعها بينحطوا وقت الإضافة. دوامها بيتعدل من{' '}
        <Link to="/appointments/schedule" className="font-bold text-[#047857]">دوام الموظفات</Link>.
      </p>
    </div>
  );
};

export default Staff;
