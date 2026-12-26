import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { onValue, ref } from 'firebase/database';
import { httpsCallable } from 'firebase/functions';
import { auth, database, functions } from '../APIFirebase/firebase';

const AuthContext = createContext(null);
export const SUPPORT_TOKEN_KEY = 'nora_support_token';
// Idle sign-out for the owner/admin app: 8 hours without activity.
export const IDLE_TIMEOUT_MS = 8 * 60 * 60 * 1000;
export const IDLE_LOGOUT_KEY = 'waraf_idle_logout';
const LAST_ACTIVITY_KEY = 'waraf_last_activity';

export function readSupportToken() {
  try {
    const stored = sessionStorage.getItem(SUPPORT_TOKEN_KEY);
    const match = window.location.pathname.match(/^\/impersonate\/([^/]+)/);
    return match?.[1] || stored || null;
  } catch {
    return null;
  }
}

const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [userMeta, setUserMeta] = useState(null);
  const [supportSession, setSupportSession] = useState(undefined);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let unsubMeta = null;
    const unsubAuth = onAuthStateChanged(auth, (firebaseUser) => {
      if (unsubMeta) {
        unsubMeta();
        unsubMeta = null;
      }
      if (firebaseUser) {
        setUser(firebaseUser);
        setLoading(true);
        unsubMeta = onValue(
          ref(database, `meta/users/${firebaseUser.uid}`),
          (snap) => {
            setUserMeta(snap.val());
            setLoading(false);
          },
          () => {
            setUserMeta(null);
            setLoading(false);
          },
        );
      } else {
        setUser(null);
        setUserMeta(null);
        setLoading(false);
      }
    });
    return () => {
      unsubAuth();
      if (unsubMeta) unsubMeta();
    };
  }, []);

  // Track activity (throttled, shared across tabs) and sign out when idle
  // past the timeout. A fresh login counts as activity via lastSignInTime,
  // so reloading the page does not reset the idle clock.
  useEffect(() => {
    if (!user) return undefined;
    let lastWrite = 0;
    const markActivity = () => {
      const now = Date.now();
      if (now - lastWrite < 30000) return;
      lastWrite = now;
      try { localStorage.setItem(LAST_ACTIVITY_KEY, String(now)); } catch { /* ignore */ }
    };
    const checkIdle = () => {
      let lastActivity = 0;
      try { lastActivity = Number(localStorage.getItem(LAST_ACTIVITY_KEY)) || 0; } catch { /* ignore */ }
      const lastSignIn = Date.parse(user.metadata?.lastSignInTime || '') || 0;
      const base = Math.max(lastActivity, lastSignIn);
      if (base && Date.now() - base > IDLE_TIMEOUT_MS) {
        try {
          sessionStorage.setItem(IDLE_LOGOUT_KEY, '1');
          localStorage.removeItem(LAST_ACTIVITY_KEY);
        } catch { /* ignore */ }
        signOut(auth).catch(() => {});
      }
    };
    checkIdle();
    const events = ['pointerdown', 'keydown', 'touchstart'];
    events.forEach((e) => window.addEventListener(e, markActivity, { passive: true }));
    document.addEventListener('visibilitychange', checkIdle);
    const timer = setInterval(checkIdle, 60000);
    return () => {
      events.forEach((e) => window.removeEventListener(e, markActivity));
      document.removeEventListener('visibilitychange', checkIdle);
      clearInterval(timer);
    };
  }, [user]);

  const [supportToken, setSupportToken] = useState(() => readSupportToken());
  useEffect(() => {
    const sync = () => setSupportToken(readSupportToken());
    window.addEventListener('nora-support-token', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('nora-support-token', sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  useEffect(() => {
    if (!supportToken) {
      setSupportSession(null);
      return undefined;
    }
    return onValue(
      ref(database, `platform/supportSessions/${supportToken}`),
      (snap) => setSupportSession(snap.val() ? { token: supportToken, ...snap.val() } : null),
      () => setSupportSession(null),
    );
  }, [user, supportToken]);

  const effectiveMeta = useMemo(() => {
    const session = supportSession;
    const valid = session
      && user
      && session.adminUid === user.uid
      && session.status !== 'ended'
      && (!session.expiresAt || session.expiresAt > Date.now())
      && session.clinicId;
    if (valid) {
      return {
        clinicId: session.clinicId,
        role: 'support',
        supportToken: session.token,
        impersonatorEmail: session.adminEmail || user.email,
        supportExpiresAt: session.expiresAt,
      };
    }
    return userMeta;
  }, [supportSession, user, userMeta]);

  const closeSupportSession = async () => {
    const token = readSupportToken();
    if (!token || !user) return;
    try {
      const end = httpsCallable(functions, 'endSupportSession');
      await end({ token });
    } catch { /* session may already be ended */ }
    try { sessionStorage.removeItem(SUPPORT_TOKEN_KEY); } catch { /* ignore */ }
  };

  const logout = async () => {
    await closeSupportSession();
    return signOut(auth);
  };

  const endSupport = async () => {
    await closeSupportSession();
    window.location.href = '/login';
  };

  return (
    <AuthContext.Provider value={{
      user,
      userMeta: effectiveMeta,
      rawUserMeta: userMeta,
      supportSession,
      loading: loading || Boolean(supportToken && supportSession === undefined),
      logout,
      endSupport,
    }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
};

export { AuthProvider };
