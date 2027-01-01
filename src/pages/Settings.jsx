import React, { useState, useEffect, useMemo } from 'react';
import { Link, Navigate, useSearchParams } from 'react-router-dom';
import { ref, update } from 'firebase/database';
import { database } from '../APIFirebase/firebase';
import { useClinic } from '../context/ClinicContext';
import { toast, ToastContainer } from 'react-toastify';
import { FaBuilding, FaSave, FaPlug, FaWhatsapp, FaPen, FaTimes } from 'react-icons/fa';
import WhatsAppConnectPanel from '../components/settings/WhatsAppConnectPanel';
import { PROVIDER_GROUPS, activeProviderTypes, resolveProviderType } from '../config/providerTypes';

const field = 'w-full rounded-2xl border border-[#DCEBE2] bg-[#F2FAF6] px-4 py-2.5 text-[13px] outline-none transition focus:border-[#059669]';
const card = 'rounded-3xl border border-[#DCEBE2] bg-white shadow-[0_12px_32px_-24px_rgba(5,150,105,0.35)]';
const primary = 'inline-flex w-full shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-[#059669] px-4 py-2.5 text-[12.5px] font-bold text-white shadow-[0_10px_20px_-12px_rgba(5,150,105,0.8)] transition hover:bg-[#047857] disabled:opacity-60 sm:w-auto';
const ghost = 'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border border-[#DCEBE2] bg-white px-3 py-2 text-[11px] font-bold text-[#047857] transition hover:border-[#059669] sm:px-3.5 sm:text-[12.5px]';
const pillActive = 'flex min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-[#059669] px-2 py-2 text-[11px] font-bold text-white shadow-[0_10px_20px_-12px_rgba(5,150,105,0.8)] sm:px-3.5 sm:text-[12.5px]';
const pillIdle = 'flex min-w-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-2 py-2 text-[11px] font-bold text-[#4B5D6E] transition hover:text-[#047857] sm:px-3.5 sm:text-[12.5px]';

const SOCIAL_LABELS = { whatsapp: 'واتساب', facebook: 'فيسبوك', instagram: 'إنستغرام', tiktok: 'تيك توك' };

const Settings = () => {
  const { clinicInfo, clinicPath, providerType } = useClinic();
  const place = providerType?.place || 'العيادة';
  const [searchParams, setSearchParams] = useSearchParams();
  const [activeTab, setActiveTab] = useState(searchParams.get('tab') || 'profile');
  const [loading, setLoading] = useState(false);
  const [profileData, setProfileData] = useState({ name: '', phone: '', ownerEmail: '', providerType: 'aesthetic-clinic' });
  const [editingProfile, setEditingProfile] = useState(false);
  const [social, setSocial] = useState({ whatsapp: '', facebook: '', instagram: '', tiktok: '' });

  useEffect(() => {
    if (clinicInfo) {
      setProfileData({
        name: clinicInfo.name || '',
        phone: clinicInfo.phone || '',
        ownerEmail: clinicInfo.ownerEmail || '',
        providerType: resolveProviderType(clinicInfo).id,
      });
      setSocial({
        whatsapp: clinicInfo.whatsapp || '',
        facebook: clinicInfo.facebook || '',
        instagram: clinicInfo.instagram || '',
        tiktok: clinicInfo.tiktok || '',
      });
    }
  }, [clinicInfo]);

  useEffect(() => {
    const t = searchParams.get('tab');
    if (t === 'store') {
      setSearchParams({}, { replace: true });
      setActiveTab('profile');
      return;
    }
    if (t) setActiveTab(t);
    else setActiveTab('profile');
  }, [searchParams, setSearchParams]);

  const goTab = (tab) => {
    setActiveTab(tab);
    setSearchParams(tab === 'profile' ? {} : { tab });
  };

  const savedProfile = {
    name: clinicInfo?.name || '',
    phone: clinicInfo?.phone || '',
    ownerEmail: clinicInfo?.ownerEmail || '',
    providerType: resolveProviderType(clinicInfo).id,
  };

  const filledSocial = useMemo(
    () => ['whatsapp', 'facebook', 'instagram', 'tiktok'].filter((k) => String(social[k] || '').trim()).length,
    [social],
  );

  const profileComplete = Boolean(savedProfile.name?.trim() && savedProfile.phone?.trim());

  const kpis = [
    {
      label: `بيانات ${place}`,
      short: place,
      value: profileComplete ? 'كاملة' : 'ناقصة',
      note: savedProfile.name || `اسم ${place}`,
      accent: profileComplete ? '#059669' : '#B45309',
    },
    {
      label: 'واتساب',
      short: 'واتساب',
      value: (social.whatsapp || clinicInfo?.whatsapp)?.trim() ? 'مربوط' : 'ما انربط',
      note: `رقم واتساب ${place}`,
      accent: (social.whatsapp || clinicInfo?.whatsapp)?.trim() ? '#059669' : '#B45309',
    },
    {
      label: 'حسابات التواصل',
      short: 'حسابات',
      value: `${filledSocial}/4`,
      note: `مكتوبة ببيانات ${place}`,
      accent: '#059669',
    },
    {
      label: 'قوانين الموقع',
      short: 'القوانين',
      value: 'بالموقع',
      note: `من موقع ${place}`,
      accent: '#059669',
    },
  ];

  const startProfileEdit = () => {
    setProfileData(savedProfile);
    setEditingProfile(true);
  };

  const cancelProfileEdit = () => {
    setProfileData(savedProfile);
    setEditingProfile(false);
  };

  const handleSaveProfile = async () => {
    if (!clinicPath) return;
    if (!profileData.name.trim()) return toast.error('اكتب اسم العيادة');
    setLoading(true);
    try {
      await update(ref(database, clinicPath('info')), {
        name: profileData.name.trim(),
        phone: profileData.phone.trim(),
        providerType: profileData.providerType,
        providerGroup: 'health-beauty',
      });
      // إيميل المالك خاص: ما بينكتب بـinfo اللي بيقرأه الموقع العام.
      await update(ref(database, clinicPath('ownerPrivate')), {
        email: profileData.ownerEmail.trim(),
      });
      setEditingProfile(false);
      toast.success(`تسجلت بيانات ${place}`);
    } catch {
      toast.error('ما تسجلت، جرّب مرة ثانية');
    } finally {
      setLoading(false);
    }
  };

  const handleSaveSocial = async () => {
    if (!clinicPath) return;
    setLoading(true);
    try {
      await update(ref(database, clinicPath('info')), social);
      toast.success('تسجلت الحسابات');
    } catch {
      toast.error('ما تسجلت، جرّب مرة ثانية');
    } finally {
      setLoading(false);
    }
  };

  if (searchParams.get('tab') === 'privacy') return <Navigate to="/website?tab=policies" replace />;

  return (
    <div className="mx-auto min-w-0 max-w-[1360px] space-y-3 text-[#0F172A] sm:space-y-4" dir="rtl">
      <ToastContainer position="top-left" rtl />

      <header className="flex flex-nowrap items-center gap-2">
        <span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full border border-[#C9EEE0] bg-[#ECFDF5] px-3 py-2 text-[11px] font-bold text-[#047857] sm:px-3.5 sm:text-[12.5px]">كل الإعدادات</span>
        <Link to="/website?tab=policies" className={`${ghost} ms-auto`}>قوانين الموقع</Link>
      </header>

      <section aria-label="مؤشرات الإعدادات" className="grid grid-cols-4 gap-2 sm:gap-3">
        {kpis.map((k) => (
          <div
            key={k.label}
            className="min-w-0 rounded-2xl border border-[#DCEBE2] bg-white p-2.5 shadow-[0_12px_32px_-24px_rgba(5,150,105,0.35)] sm:rounded-3xl sm:p-4"
          >
            <p className="flex items-center gap-1.5 truncate text-[10.5px] font-bold text-[#4B5D6E] sm:text-[12px]">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: k.accent }} />
              <span className="truncate sm:hidden">{k.short}</span>
              <span className="hidden truncate sm:inline">{k.label}</span>
            </p>
            <p
              className="mt-1.5 truncate text-[17px] font-extrabold leading-none tabular-nums sm:mt-2.5 sm:text-[28px]"
              style={{ color: k.accent }}
            >
              {k.value}
            </p>
            <p className="mt-1.5 hidden truncate text-[11px] text-[#5F6F7E] sm:block">{k.note}</p>
          </div>
        ))}
      </section>

      <div className="grid grid-cols-3 gap-1 rounded-full border border-[#DCEBE2] bg-white p-1 shadow-[0_12px_32px_-24px_rgba(5,150,105,0.35)]">
        <button type="button" onClick={() => goTab('profile')} className={activeTab === 'profile' ? pillActive : pillIdle}>
          <FaBuilding className="shrink-0 text-[11px]" />
          <span className="truncate sm:hidden">{place}</span>
          <span className="hidden truncate sm:inline">بيانات {place}</span>
        </button>
        <button type="button" onClick={() => goTab('whatsapp')} className={activeTab === 'whatsapp' ? pillActive : pillIdle}>
          <FaWhatsapp className="shrink-0 text-[11px]" /> واتساب
        </button>
        <button type="button" onClick={() => goTab('integrations')} className={activeTab === 'integrations' ? pillActive : pillIdle}>
          <FaPlug className="shrink-0 text-[11px]" />
          <span className="truncate sm:hidden">الحسابات</span>
          <span className="hidden truncate sm:inline">حسابات التواصل</span>
        </button>
      </div>

      <div className="max-w-3xl space-y-3 sm:space-y-4">
        {activeTab === 'whatsapp' && <WhatsAppConnectPanel />}

        {activeTab === 'integrations' && (
          <section className={`${card} space-y-3 p-4`}>
            <h2 className="text-[15px] font-extrabold">حسابات التواصل</h2>
            <p className="text-[12px] text-[#5F6F7E]">اكتب رقم واتساب وروابط حسابات {place}.</p>
            {['whatsapp', 'facebook', 'instagram', 'tiktok'].map((key) => (
              <label key={key} className="block text-[12px] font-bold text-[#4B5D6E]">
                {SOCIAL_LABELS[key]}
                <input
                  value={social[key] || ''}
                  onChange={(e) => setSocial({ ...social, [key]: e.target.value })}
                  className={`${field} mt-1`}
                  dir="ltr"
                />
              </label>
            ))}
            <button type="button" onClick={handleSaveSocial} disabled={loading} className={primary}>
              {loading ? 'عم تحفظ...' : 'احفظ الحسابات'}
            </button>
          </section>
        )}

        {activeTab === 'profile' && !editingProfile && (
          <section className={`${card} p-4`}>
            <div className="flex flex-nowrap items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#ECFDF5] text-[14px] font-extrabold text-[#047857]">{(savedProfile.name || 'ع').trim().charAt(0) || 'ع'}</span>
                <h2 className="truncate text-[15px] font-extrabold">بيانات {place}</h2>
              </div>
              <button type="button" onClick={startProfileEdit} className={ghost}>
                <FaPen className="text-[10px]" /> عدّل البيانات
              </button>
            </div>
            <dl className="mt-3 grid grid-cols-2 gap-2">
              {[
                [`اسم ${place}`, savedProfile.name],
                [`تلفون ${place}`, savedProfile.phone, true],
                ['إيميلك', savedProfile.ownerEmail, true],
                ['نوع شغلك', providerType?.name || 'عيادة تجميل'],
              ].map(([label, val, ltr], i) => (
                <div key={label} className={`min-w-0 rounded-2xl bg-[#F2FAF6] px-3.5 py-3 ${i === 0 ? 'col-span-2' : ''}`}>
                  <dt className="truncate text-[11px] font-bold text-[#4B5D6E]">{label}</dt>
                  <dd className={`mt-1 truncate text-[14px] font-extrabold ${val ? 'text-[#0F172A]' : 'text-[#B45309]'}`}>
                    {ltr ? <span dir="ltr">{val || 'ما انكتب'}</span> : (val || 'ما انكتب')}
                  </dd>
                </div>
              ))}
            </dl>
          </section>
        )}

        {activeTab === 'profile' && editingProfile && (
          <section className={`${card} space-y-3 p-4`}>
            <div className="flex flex-nowrap items-center justify-between gap-2">
              <h2 className="truncate text-[15px] font-extrabold">عدّل بيانات {place}</h2>
              <button type="button" onClick={cancelProfileEdit} className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full border border-[#FECACA] bg-[#FEF2F2] px-3 py-1.5 text-[11px] font-bold text-[#B91C1C]">
                <FaTimes className="text-[10px]" /> الغي التعديل
              </button>
            </div>
            <label className="block text-[12px] font-bold text-[#4B5D6E]">
              اسم {place}
              <input type="text" value={profileData.name} onChange={(e) => setProfileData({ ...profileData, name: e.target.value })} className={`${field} mt-1`} />
            </label>
            <div>
              <p className="text-[12px] font-bold text-[#4B5D6E]">شو نوع شغلك؟ (الصحة والجمال)</p>
              <p className="mt-0.5 text-[11px] text-[#5F6F7E]">على حسب نوعك بينعرض لك اللي بيناسبك بس.</p>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {activeProviderTypes().map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setProfileData({ ...profileData, providerType: t.id })}
                    className={`whitespace-nowrap rounded-full border px-3 py-1.5 text-[11.5px] font-bold transition ${profileData.providerType === t.id ? 'border-[#059669] bg-[#059669] text-white' : 'border-[#DCEBE2] bg-white text-[#334155] hover:border-[#A7F3D0]'}`}
                  >
                    {t.name}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-[11px] text-[#9ca3af]">
                {PROVIDER_GROUPS.filter((g) => !g.active).map((g) => g.name).join(' · ')} — قريباً 🔒
              </p>
            </div>
            <label className="block text-[12px] font-bold text-[#4B5D6E]">
              تلفون {place}
              <input type="tel" value={profileData.phone} onChange={(e) => setProfileData({ ...profileData, phone: e.target.value })} className={`${field} mt-1`} dir="ltr" />
            </label>
            <label className="block text-[12px] font-bold text-[#4B5D6E]">
              إيميلك
              <input type="email" value={profileData.ownerEmail} onChange={(e) => setProfileData({ ...profileData, ownerEmail: e.target.value })} className={`${field} mt-1`} dir="ltr" />
            </label>
            <button type="button" onClick={handleSaveProfile} disabled={loading} className={primary}>
              <FaSave /> {loading ? 'عم تحفظ...' : 'احفظ البيانات'}
            </button>
          </section>
        )}
      </div>
    </div>
  );
};

export default Settings;