import React, { useEffect, useMemo, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { onValue, ref } from 'firebase/database';
import { database } from '../../APIFirebase/firebase';
import { useLocale } from '../../context/LocaleContext';
import { useAuth } from '../../context/AuthContext';
import { getPreviewClinic } from '../themes/previewData';

const shell = 'min-h-screen flex items-center justify-center bg-white p-6 text-[#8a9199]';
const panel = 'w-full max-w-lg rounded-2xl border border-[#E4EAEE] bg-[#FBF4F0] p-8 text-center text-[#3A2A28]';

/** One suspension/publication check for every public clinic URL. */
const PublicClinicGate = ({ children, requirePublished = true }) => {
  const { clinicId } = useParams();
  const [searchParams] = useSearchParams();
  const { t, dir } = useLocale();
  const { user, userMeta, loading: authLoading } = useAuth();
  const preview = useMemo(() => getPreviewClinic(clinicId), [clinicId]);
  const previewRequested = searchParams.get('preview') === '1' || searchParams.get('draft') === '1';
  // المعاينة قبل النشر بس لمسجّلة من نفس العيادة (أو دعم المنصة)، مو لأي زائرة
  const canPreview = !!user && (userMeta?.clinicId === clinicId || userMeta?.role === 'support');
  const bypass = !!preview || (previewRequested && canPreview);
  const waitingAuth = previewRequested && !preview && authLoading;
  const [clinic, setClinic] = useState(bypass ? null : undefined);

  useEffect(() => {
    if (bypass || waitingAuth || !clinicId) return undefined;
    const unsub = onValue(
      ref(database, `clinics/${clinicId}/info`),
      (snap) => setClinic(snap.val() || null),
      () => setClinic(null),
    );
    return () => unsub();
  }, [clinicId, bypass, waitingAuth]);

  if (bypass) return children;
  if (waitingAuth) {
    return <div dir={dir} className={shell}><main className="text-sm">…</main></div>;
  }
  if (!clinicId) {
    return <div dir={dir} className={shell}><main className={panel}>{t('book.missing')}</main></div>;
  }

  if (clinic === undefined) {
    return <div dir={dir} className={shell}><main className="text-sm">…</main></div>;
  }

  if (!clinic) {
    return <div dir={dir} className={shell}><main className={panel}>{t('book.missing')}</main></div>;
  }

  if (clinic.isActive === false) {
    return (
      <div dir={dir} className={shell}>
        <main className={panel}>
          <p className="font-display text-4xl mb-3">✦</p>
          <h1 className="text-2xl font-bold mb-2">العيادة متوقفة مؤقتاً</h1>
          <p className="text-sm opacity-70">هذه الصفحة غير متاحة حالياً. تواصلي مع العيادة لاحقاً.</p>
        </main>
      </div>
    );
  }

  if (requirePublished && clinic.websitePublished === false) {
    return (
      <div dir={dir} className={shell}>
        <main className={panel}>
          <p className="font-display text-4xl mb-3">✦</p>
          <h1 className="text-2xl font-bold mb-2">الموقع غير منشور</h1>
          <p className="text-sm opacity-70">هذه العيادة لم تنشر صفحتها العامة بعد.</p>
        </main>
      </div>
    );
  }

  return children;
};

export default PublicClinicGate;
