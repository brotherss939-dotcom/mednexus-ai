import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { api, PUBLIC } from './api';
import { translate, type Lang } from './i18n';

type Theme = 'light' | 'dark';
type Toast = { id: number; message: string; kind: 'ok' | 'error' | 'info' };

interface AppCtx {
  data: any;
  loading: boolean;
  error: string;
  refresh: () => Promise<void>;
  lang: Lang;
  setLang: (l: Lang) => void;
  dir: 'ltr' | 'rtl';
  theme: Theme;
  setTheme: (t: Theme) => void;
  toggleTheme: () => void;
  t: (key: string, vars?: Record<string, string | number>) => string;
  toast: (message: string, kind?: Toast['kind']) => void;
  toasts: Toast[];
}

const Ctx = createContext<AppCtx | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastId = useRef(1);
  const [lang, setLangState] = useState<Lang>(() => (localStorage.getItem('mednexus.lang') === 'ar' ? 'ar' : 'en'));
  const [theme, setTheme] = useState<Theme>(() => {
    const saved = localStorage.getItem('mednexus.theme');
    if (saved === 'dark' || saved === 'light') return saved;
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });

  const toast = useCallback((message: string, kind: Toast['kind'] = 'info') => {
    const id = toastId.current++;
    setToasts((prev) => [...prev, { id, message, kind }]);
    window.setTimeout(() => setToasts((prev) => prev.filter((x) => x.id !== id)), 4200);
  }, []);

  const refresh = useCallback(async () => {
    try {
      const boot = await api(`${PUBLIC}/bootstrap`);
      setData(boot);
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load the demonstration data.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void refresh(); }, [refresh]);

  const setLang = useCallback((l: Lang) => {
    setLangState(l);
    localStorage.setItem('mednexus.lang', l);
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang]);

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    document.documentElement.style.colorScheme = theme;
    localStorage.setItem('mednexus.theme', theme);
  }, [theme]);

  const t = useCallback((key: string, vars?: Record<string, string | number>) => translate(lang, key, vars), [lang]);
  const dir = lang === 'ar' ? 'rtl' : 'ltr';

  const value = useMemo<AppCtx>(() => ({
    data, loading, error, refresh, lang, setLang, dir, theme,
    toggleTheme: () => setTheme((p) => (p === 'dark' ? 'light' : 'dark')),
    setTheme,
    t, toast, toasts,
  }), [data, loading, error, refresh, lang, setLang, dir, theme, t, toast, toasts]);

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
