export const SITE_POLICIES = [
  { id: 'privacy', key: 'privacyPolicy', label: 'بيانات الزبونة', placeholder: 'شو بتعملي برقم الزبونة ومعلوماتها.' },
  { id: 'refund', key: 'refundPolicy', label: 'رجوع المصاري', placeholder: 'إيمتى بترجعي المصاري أو الجلسة، وإيمتى لا.' },
  { id: 'booking', key: 'bookingPolicy', label: 'الحجز والإلغاء', placeholder: 'تأكيد الموعد، الإلغاء، والتأخير.' },
  { id: 'deposit', key: 'depositPolicy', label: 'العربون', placeholder: 'قديش العربون وإيمتى بينخصم أو بيرجع.' },
];

export function policyText(clinic, settings, item) {
  const own = String(clinic?.[item.key] || '').trim();
  if (own) return own;
  if (item.id === 'booking') return String(settings?.cancellationPolicy || '').trim();
  if (item.id === 'deposit' && settings?.depositPolicyEnabled) return String(settings?.depositNote || '').trim().replace('وفق سياسة العيادة', 'وفق قوانين العيادة');
  return '';
}

export function publicPolicyList(clinic, settings) {
  return SITE_POLICIES
    .map((item) => ({ ...item, text: policyText(clinic, settings, item) }))
    .filter((item) => item.text);
}

export function withPublicPolicies(clinic, settings) {
  const next = { ...(clinic || {}) };
  SITE_POLICIES.forEach((item) => {
    next[item.key] = policyText(clinic, settings, item);
  });
  return next;
}
