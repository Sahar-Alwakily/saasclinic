import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { ref, onValue, update } from 'firebase/database';
import { database } from '../APIFirebase/firebase';
import { useAuth } from './AuthContext';
import { mergePlan, hasCap as planHasCap, isTrialExpired } from '../config/plans';
import { providerHasFeature, resolveProviderType } from '../config/providerTypes';

const ClinicContext = createContext(null);

export const ClinicProvider = ({ children }) => {
  const { userMeta, loading: authLoading } = useAuth();
  const [publicInfo, setPublicInfo] = useState(null);
  const [privateInfo, setPrivateInfo] = useState(null);
  const [ownerInfo, setOwnerInfo] = useState(null);
  const migratedRef = useRef('');
  const clinicInfo = useMemo(() => {
    if (!publicInfo && !privateInfo) return null;
    return {
      ...(publicInfo || {}),
      ...(privateInfo || {}),
      ...(ownerInfo?.email ? { ownerEmail: ownerInfo.email } : {}),
    };
  }, [publicInfo, privateInfo, ownerInfo]);
  const [loadingClinic, setLoadingClinic] = useState(true);
  const [planConfig, setPlanConfig] = useState(null);
  const [templates, setTemplates] = useState(null);

  const clinicId = userMeta?.clinicId || null;
  const userRole = userMeta?.role || null;
  const userCategory = userMeta?.category || null;
  useEffect(() => {
    if (authLoading) {
      setLoadingClinic(true);
      return undefined;
    }
    if (!clinicId) {
      setPublicInfo(null);
      setPrivateInfo(null);
      setOwnerInfo(null);
      setLoadingClinic(false);
      return undefined;
    }

    setLoadingClinic(true);
    const unsubs = [
      onValue(
        ref(database, `clinics/${clinicId}/info`),
        (snap) => {
          setPublicInfo(snap.val());
          setLoadingClinic(false);
        },
        () => {
          setPublicInfo(null);
          setLoadingClinic(false);
        },
      ),
      // الباقة/التجربة بعقدة خاصة بالطاقم، وإيميل المالك بعقدة أدمن بس؛
      // info العام ما عاد يحملهن (الموقع العام بيقرأ info كاملة).
      onValue(ref(database, `clinics/${clinicId}/private`), (snap) => setPrivateInfo(snap.val()), () => setPrivateInfo(null)),
      onValue(ref(database, `clinics/${clinicId}/ownerPrivate`), (snap) => setOwnerInfo(snap.val()), () => setOwnerInfo(null)),
    ];
    return () => unsubs.forEach((u) => u());
  }, [clinicId, authLoading]);

  // نقل مرة وحدة للحقول الحساسة القديمة من info العام للعقد الخاصة،
  // بس لما الأدمن فاتح (القواعد بتسمح بالنسخ المطابق وبالحذف، مو باختراع باقة).
  useEffect(() => {
    if (!clinicId || !publicInfo || (userRole !== 'admin' && userRole !== 'support')) return;
    const legacy = {};
    ['plan', 'trialStartedAt', 'trialEndsAt', 'subscriptionStatus', 'paymentStatus']
      .forEach((k) => { if (publicInfo[k] !== undefined) legacy[k] = publicInfo[k]; });
    const legacyEmail = publicInfo.ownerEmail;
    if (!Object.keys(legacy).length && !legacyEmail) return;
    if (migratedRef.current === clinicId) return;
    migratedRef.current = clinicId;
    const patch = {};
    Object.entries(legacy).forEach(([k, v]) => {
      if (!privateInfo || privateInfo[k] === undefined) patch[`clinics/${clinicId}/private/${k}`] = v;
      patch[`clinics/${clinicId}/info/${k}`] = null;
    });
    if (legacyEmail) {
      if (!ownerInfo?.email) patch[`clinics/${clinicId}/ownerPrivate/email`] = legacyEmail;
      patch[`clinics/${clinicId}/info/ownerEmail`] = null;
    }
    update(ref(database), patch).catch(() => { migratedRef.current = ''; });
  }, [clinicId, publicInfo, privateInfo, ownerInfo, userRole]);

  useEffect(() => {
    const u1 = onValue(ref(database, 'platform/planConfig'), (snap) => setPlanConfig(snap.val()));
    const u2 = onValue(ref(database, 'platform/templates'), (snap) => setTemplates(snap.val()));
    return () => { u1(); u2(); };
  }, []);

  const buildClinicPath = useCallback((subPath = '') => {
    if (!clinicId) return null;
    const clean = String(subPath || '').replace(/^\/|\/$/g, '');
    return clean ? `clinics/${clinicId}/${clean}` : `clinics/${clinicId}`;
  }, [clinicId]);

  // null حتى تُحمَّل العيادة — حتى لا يُستدعى Firebase بمسار "null"
  const clinicPath = clinicId ? buildClinicPath : null;
  const plan = useMemo(() => mergePlan(clinicInfo, planConfig), [clinicInfo, planConfig]);
  const isSupport = userRole === 'support';
  const providerType = resolveProviderType(clinicInfo);
  // ميزة ما بتناسب نوع المزوّد ما بتنعرض أصلاً، حتى لو الباقة بتسمح
  // (مثلاً الصالون ما إله متابعة علاجات)
  const hasFeature = useCallback(
    (feature) => userRole === 'support' || providerHasFeature(clinicInfo, feature),
    [clinicInfo, userRole],
  );
  const hasCap = useCallback((cap) => {
    if (userRole === 'support') return true;
    if (cap === 'treatments' && !providerHasFeature(clinicInfo, 'treatments')) return false;
    return planHasCap(clinicInfo, cap, planConfig);
  }, [clinicInfo, planConfig, userRole]);
  const trialExpired = isTrialExpired(clinicInfo);

  return (
    <ClinicContext.Provider
      value={{
        clinicId,
        clinicInfo,
        userRole,
        clinicPath,
        userCategory,
        loadingClinic,
        isAdmin: userRole === 'admin' || userRole === 'support',
        isSupport,
        plan,
        providerType,
        hasFeature,
        hasCap,
        trialExpired,
        planConfig,
        templates,
      }}
    >
      {children}
    </ClinicContext.Provider>
  );
};

export const useClinic = () => {
  const ctx = useContext(ClinicContext);
  if (!ctx) throw new Error('useClinic must be used within ClinicProvider');
  return ctx;
};