const STORAGE_KEY = 'dashboard-theme';

/** Only an explicit user choice counts; the OS preference is not persisted. */
export function readDashboardThemeDark() {
  if (typeof window === 'undefined') return false;
  return window.localStorage.getItem(STORAGE_KEY) === 'dark';
}

/** Apply the class immediately; persist only when the user toggles the theme. */
export function applyDashboardTheme(isDark, persist = false) {
  const root = document.documentElement;
  if (isDark) root.classList.add('dark');
  else root.classList.remove('dark');
  if (persist) window.localStorage.setItem(STORAGE_KEY, isDark ? 'dark' : 'light');
}

/** Apply a previously saved choice as early as possible, without writing one. */
export function initDashboardTheme() {
  if (typeof window === 'undefined') return;
  applyDashboardTheme(readDashboardThemeDark(), false);
}
