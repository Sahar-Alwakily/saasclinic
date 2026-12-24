import React, { useState } from 'react';
import { signInWithEmailAndPassword } from 'firebase/auth';
import { httpsCallable } from 'firebase/functions';
import { auth, functions } from '../APIFirebase/firebase';
import { useNavigate, Link } from 'react-router-dom';
import { getPlan } from '../config/plans';
import { useLocale } from '../context/LocaleContext';
import { PROVIDER_GROUPS, activeProviderTypes } from '../config/providerTypes';
import LocationPicker from '../components/LocationPicker';
import { cleanLocation } from '../utils/location';

const Icon = ({ name, className = '' }) => (
  <span className={`ms ${className}`} aria-hidden="true">{name}</span>
);

// الأيقونة ثابتة على اليمين دايماً (اتجاهها ltr)، فالحشوة اليمين أكبر حتى الكلام ما يتداخل معها
const fieldClass = 'w-full pr-10 pl-3 py-2.5 bg-[#F6FBF7]/60 border border-[#DCEBE2] rounded-xl text-sm text-[#1E2229] outline-none focus:bg-white focus:border-[#059669] focus:ring-1 focus:ring-[#059669]';

const RegisterClinic = () => {
  const navigate = useNavigate();
  const { t, dir, lang, setLang, langs } = useLocale();
  const trialDays = getPlan('trial').durationDays;
  const arabic = lang === 'ar';
  const [form, setForm] = useState({
    clinicName: '', ownerName: '', email: '', password: '', phone: '', providerType: 'aesthetic-clinic',
  });
  const [location, setLocation] = useState(null);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const update = (field) => (e) => setForm({ ...form, [field]: e.target.value });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (form.password.length < 6) return setError(t('register.shortPass'));
    if (!form.clinicName.trim() || !form.ownerName.trim()) return setError(t('register.required'));

    setLoading(true);

    try {
      const register = httpsCallable(functions, 'registerClinic');
      await register({
        clinicName: form.clinicName.trim(),
        ownerName: form.ownerName.trim(),
        email: form.email.trim(),
        password: form.password,
        phone: form.phone.trim(),
        providerType: form.providerType,
        location: cleanLocation(location),
      });
      // The callable creates the identity records; the client only signs in.
      await signInWithEmailAndPassword(auth, form.email.trim(), form.password);
      navigate('/dashboard');
    } catch (err) {
      const code = String(err.code || err.details?.code || '').replace(/^functions\//, '');
      // خطأ وصول للسيرفر (دالة مو منشورة/شبكة) بيبين internal — ما نعرضه خام لصاحب المحل
      const unreachable = ['internal', 'unavailable', 'unknown', 'deadline-exceeded'].includes(code)
        || /internal|failed to fetch|network/i.test(String(err.message || ''));
      setError(
        code === 'already-exists' || code === 'auth/email-already-in-use'
          ? t('register.emailUsed')
          : unreachable ? t('register.serverError') : err.message,
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <div dir={dir} className="waraf-landing min-h-screen bg-[#F6FBF7] text-[#1E2229] flex flex-col">
      <header className="w-full border-b border-[#DCEBE2] bg-[#F6FBF7]/80 backdrop-blur-md sticky top-0 z-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-20 flex items-center justify-between gap-3">
          <Link to="/" className="flex items-center gap-3 min-w-0">
            <span className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#059669] to-[#047857] text-white flex items-center justify-center font-bold text-xl border border-[#A7F3D0]/30">و</span>
            <span className="min-w-0">
              <span className="flex items-center gap-1.5">
                <span className="text-xl font-bold tracking-tight">وَرَفَ</span>
                <span className="text-xs text-[#A7F3D0] italic tracking-widest font-semibold">| WARAFA</span>
              </span>
              <span className="block text-[10px] tracking-wider text-[#8C93A0] uppercase">مواعيد وحجز لمحلك</span>
            </span>
          </Link>
          <div className="flex items-center gap-3">
            <div className="flex items-center rounded-full p-1 bg-white border border-[#DCEBE2] text-xs font-semibold" role="navigation" aria-label="Language">
              {langs.map((item) => (
                <button key={item.id} type="button" onClick={() => setLang(item.id)} className={`px-2.5 py-1 rounded-full ${lang === item.id ? 'bg-[#059669] text-white' : 'text-[#6B7280]'}`}>
                  {item.id === 'ar' ? 'العربية' : item.id.toUpperCase()}
                </button>
              ))}
            </div>
            <Link to="/login" className="hidden sm:inline-flex items-center gap-1.5 text-xs font-bold hover:text-[#059669]">
              {t('register.login')} <Icon name="arrow_back" className="!text-[17px]" />
            </Link>
          </div>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center py-10 px-4 sm:px-6">
        <div className="max-w-6xl w-full grid lg:grid-cols-12 gap-8 items-stretch">
          <aside className="lg:col-span-5 bg-gradient-to-br from-[#047857] via-[#059669] to-[#059669] rounded-[28px] p-8 sm:p-10 text-white relative overflow-hidden flex flex-col justify-between">
            <div className="absolute -top-24 -end-24 w-64 h-64 bg-[#A7F3D0]/20 rounded-full blur-3xl pointer-events-none" />
            <div className="relative z-10 space-y-6">
              <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/15 text-xs font-semibold text-[#F8F4EE]">
                <span className="w-2 h-2 rounded-full bg-[#A7F3D0]" />
                {arabic ? 'لأصحاب المحلات' : t('register.title')}
              </div>
              <div>
                <h2 className="text-2xl sm:text-3xl font-bold leading-snug">
                  {arabic ? <>مواعيدك وزباينك<br /><span className="text-[#A7F3D0]">بمكان واحد.</span></> : t('register.title')}
                </h2>
                <p className="text-white/80 text-xs sm:text-sm leading-relaxed mt-3">
                  {arabic ? 'الزبون بيحجز من تلفونه، وبيوصلك الموعد على طول، والتذكير بيروحله واتساب.' : t('register.trial', { n: trialDays })}
                </p>
              </div>
              <div className="space-y-4">
                <Perk icon="verified_user" title={arabic ? `تجربة ${trialDays} يوم بكل المزايا` : t('register.trial', { n: trialDays })} body={arabic ? 'كل شي شغال من أول يوم.' : ''} />
                <Perk icon="credit_card_off" title={arabic ? 'بدون بطاقة' : t('register.trial', { n: trialDays })} body={arabic ? 'بلّش بدون ما تدفع شي.' : ''} />
                <Perk icon="quickreply" title={arabic ? 'صفحة حجز لمحلك' : 'Booking page'} body={arabic ? 'رابط تبعته لزباينك يحجزوا منه.' : ''} />
              </div>
            </div>
          </aside>

          <section className="lg:col-span-7 bg-white rounded-[28px] p-6 sm:p-10 border border-[#DCEBE2] shadow-[0_16px_40px_-16px_rgba(5,150,105,0.25)]">
            <div className="flex items-start justify-between gap-4 pb-6 border-b border-[#DCEBE2]">
              <div>
                <div className="flex items-center gap-2 mb-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#059669]" />
                  <span className="text-[11px] font-bold text-[#059669] uppercase tracking-wider">{arabic ? 'حساب جديد' : t('register.title')}</span>
                </div>
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight">{arabic ? 'افتح حساب لمحلك' : t('register.title')}</h1>
                <p className="text-xs sm:text-[13px] text-[#6B7280] mt-1">{t('register.trial', { n: trialDays })}</p>
              </div>
              <span className="w-11 h-11 rounded-2xl bg-[#ECFDF5] border border-[#059669]/20 text-[#059669] flex items-center justify-center font-bold text-xl">و</span>
            </div>

            {error && <div className="bg-[#FDF2F0] text-[#B83A2E] text-sm p-3 rounded-xl mt-4" role="alert">{error}</div>}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4">
              <div>
                <p className="text-xs font-semibold text-[#1E2229]">شو نوع شغلك؟ (الصحة والجمال) <span className="text-rose-500">*</span></p>
                <p className="mt-0.5 text-[11px] text-[#6B7280]">على حسب نوعك بينعرض لك اللي بيناسبك بس.</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {activeProviderTypes().map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setForm({ ...form, providerType: t.id })}
                      className={`whitespace-nowrap rounded-full border px-3 py-1.5 text-[11.5px] font-bold transition ${form.providerType === t.id ? 'border-[#059669] bg-[#059669] text-white' : 'border-[#DCEBE2] bg-white text-[#334155] hover:border-[#A7F3D0]'}`}
                    >
                      {t.name}
                    </button>
                  ))}
                </div>
                <p className="mt-2 text-[11px] text-[#9ca3af]">
                  {PROVIDER_GROUPS.filter((g) => !g.active).map((g) => g.name).join(' · ')} — قريباً 🔒
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Field icon="storefront" label={arabic ? 'اسم محلك' : t('register.clinic')} required>
                  <input type="text" onChange={update('clinicName')} required className={fieldClass} />
                </Field>
                <Field icon="person" label={arabic ? 'اسمك' : t('register.owner')} required>
                  <input type="text" onChange={update('ownerName')} required className={fieldClass} />
                </Field>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <Field icon="chat" label={arabic ? 'رقم تلفونك (واتساب)' : t('register.phone')}>
                  <input type="tel" onChange={update('phone')} dir="ltr" className={`${fieldClass} text-start`} />
                </Field>
                <Field icon="mail" label={arabic ? 'ايميلك' : t('register.email')} required>
                  <input type="email" onChange={update('email')} required dir="ltr" autoComplete="email" className={`${fieldClass} text-start`} />
                </Field>
              </div>
              <Field icon="lock" label={arabic ? 'كلمة السر' : t('register.password')} required>
                <span className="relative block">
                  <Icon name="lock" className="!text-[18px] absolute top-3 right-3 text-[#8C93A0] pointer-events-none" />
                  <input type={showPassword ? 'text' : 'password'} onChange={update('password')} required dir="ltr" autoComplete="new-password" className="w-full pr-10 pl-10 py-2.5 bg-[#F6FBF7]/60 border border-[#DCEBE2] rounded-xl text-sm text-[#1E2229] outline-none focus:bg-white focus:border-[#059669] focus:ring-1 focus:ring-[#059669]" />
                  <button type="button" onClick={() => setShowPassword((v) => !v)} className="absolute top-3 left-3 text-[#8C93A0]" aria-label={showPassword ? 'hide' : 'show'}>
                    <Icon name={showPassword ? 'visibility_off' : 'visibility'} className="!text-[18px]" />
                  </button>
                </span>
              </Field>
              <div>
                <p className="text-xs font-semibold text-[#1E2229] mb-1.5">{arabic ? 'وين محلك على الخريطة؟ (اختياري)' : 'Location (optional)'}</p>
                <LocationPicker value={location} onChange={setLocation} />
              </div>
              <button type="submit" disabled={loading} className="w-full py-3.5 rounded-2xl bg-[#059669] hover:bg-[#047857] text-white text-sm font-bold disabled:opacity-60 inline-flex items-center justify-center gap-2">
                <span>{loading ? t('register.creating') : (arabic ? `افتح حسابي وبلّش التجربة (${trialDays} يوم)` : t('register.submit'))}</span>
                <Icon name="arrow_back" className="!text-[19px]" />
              </button>
            </form>

            <p className="mt-8 pt-5 border-t border-[#DCEBE2] text-xs text-[#6B7280]">
              {t('register.hasAccount')}{' '}
              <Link to="/login" className="text-[#059669] font-bold hover:underline">{t('register.login')}</Link>
            </p>
          </section>
        </div>
      </main>
    </div>
  );
};

const Field = ({ icon, label, required, children }) => (
  <label className="block">
    <span className="block text-xs font-semibold text-[#1E2229] mb-1.5">
      {label} {required && <span className="text-rose-500">*</span>}
    </span>
    {React.Children.count(children) === 1 && children.props?.className?.includes('relative') ? children : (
      <span className="relative block">
        <Icon name={icon} className="!text-[18px] absolute top-3 right-3 text-[#8C93A0] pointer-events-none" />
        {children}
      </span>
    )}
  </label>
);

const Perk = ({ icon, title, body }) => (
  <div className="flex items-start gap-3.5">
    <span className="w-9 h-9 rounded-xl bg-white/10 border border-white/15 flex items-center justify-center text-[#A7F3D0] shrink-0">
      <Icon name={icon} className="!text-[19px]" />
    </span>
    <span>
      <span className="block text-xs font-bold text-white">{title}</span>
      {body && <span className="block text-[11px] text-white/70 leading-relaxed mt-0.5">{body}</span>}
    </span>
  </div>
);

export default RegisterClinic;
