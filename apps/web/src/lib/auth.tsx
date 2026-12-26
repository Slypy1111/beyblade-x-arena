import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { api } from './api.ts';
import { sanitizeReturnTo } from './router.ts';
import type { AuthUserDto } from './types.ts';
import { AuthModal } from '../components/AuthModal.tsx';

export interface AuthPromptOptions {
  title?: string;
  subtitle?: string;
  returnTo?: string;
  onSuccess?: (user: AuthUserDto, safeReturnTo: string) => void;
}

interface AuthContextValue {
  user: AuthUserDto | null;
  loading: boolean;
  demoLoginEnabled: boolean;
  refreshUser: () => Promise<AuthUserDto | null>;
  demoLogin: (handle?: string) => Promise<AuthUserDto>;
  logout: () => Promise<void>;
  deleteAccount: (confirmPhrase: string) => Promise<void>;
  openAuthModal: (opts?: AuthPromptOptions) => void;
  requireAuth: (
    action: (user: AuthUserDto) => void | Promise<void>,
    opts?: Omit<AuthPromptOptions, 'onSuccess'>,
  ) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUserDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [demoLoginEnabled, setDemoLoginEnabled] = useState<boolean>(import.meta.env.DEV);
  const [modalState, setModalState] = useState<{
    open: boolean;
    title?: string;
    subtitle?: string;
    returnTo: string;
    onSuccess?: (user: AuthUserDto, safeReturnTo: string) => void;
  }>({
    open: false,
    returnTo: '/',
  });

  const refreshUser = useCallback(async () => {
    try {
      const res = await api.getAuthMe();
      const nextUser = res.authenticated && res.user ? res.user : null;
      if (typeof res.demoLoginEnabled === 'boolean') {
        setDemoLoginEnabled(res.demoLoginEnabled);
      }
      setUser(nextUser);
      return nextUser;
    } catch {
      setUser(null);
      return null;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshUser();
  }, [refreshUser]);

  const demoLogin = useCallback(async (handle = 'benj_hk') => {
    const res = await api.demoLogin(handle);
    setUser(res.user);
    return res.user;
  }, []);

  const logout = useCallback(async () => {
    try {
      await api.logout();
    } catch {
      // Clear local session regardless
    }
    setUser(null);
  }, []);

  const deleteAccount = useCallback(async (confirmPhrase: string) => {
    await api.deleteAccount(confirmPhrase);
    setUser(null);
  }, []);

  const openAuthModal = useCallback((opts?: AuthPromptOptions) => {
    const currentPath =
      typeof window !== 'undefined'
        ? `${window.location.pathname}${window.location.search}`
        : '/';
    setModalState({
      open: true,
      title: opts?.title,
      subtitle: opts?.subtitle,
      returnTo: sanitizeReturnTo(opts?.returnTo ?? currentPath),
      onSuccess: opts?.onSuccess,
    });
  }, []);

  const requireAuth = useCallback(
    (
      action: (verifiedUser: AuthUserDto) => void | Promise<void>,
      opts?: Omit<AuthPromptOptions, 'onSuccess'>,
    ) => {
      if (user) {
        void action(user);
        return;
      }
      openAuthModal({
        ...opts,
        onSuccess: (verifiedUser) => {
          void action(verifiedUser);
        },
      });
    },
    [user, openAuthModal],
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        demoLoginEnabled,
        refreshUser,
        demoLogin,
        logout,
        deleteAccount,
        openAuthModal,
        requireAuth,
      }}
    >
      {children}
      <AuthModal
        open={modalState.open}
        title={modalState.title}
        subtitle={modalState.subtitle}
        returnTo={modalState.returnTo}
        demoLoginEnabled={demoLoginEnabled}
        onClose={() => setModalState((prev) => ({ ...prev, open: false }))}
        onVerified={(verifiedUser, safeReturnTo) => {
          setUser(verifiedUser);
          const cb = modalState.onSuccess;
          setModalState((prev) => ({ ...prev, open: false, onSuccess: undefined }));
          if (cb) {
            cb(verifiedUser, safeReturnTo);
          }
        }}
      />
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
}
