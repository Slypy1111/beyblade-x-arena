import { useEffect, useState } from 'react';
import {
  ArrowRight,
  CheckCircle,
  EnvelopeSimple,
  Key,
  ShieldCheck,
  Sparkle,
  UserCircle,
  X,
} from '@phosphor-icons/react';
import { api } from '../lib/api.ts';
import { useI18n } from '../lib/i18n.tsx';
import type { AuthUserDto } from '../lib/types.ts';

interface AuthModalProps {
  open: boolean;
  title?: string;
  subtitle?: string;
  returnTo: string;
  demoLoginEnabled?: boolean;
  onClose: () => void;
  onVerified: (user: AuthUserDto, safeReturnTo: string) => void;
}

export function AuthModal({
  open,
  title,
  subtitle,
  returnTo,
  demoLoginEnabled = false,
  onClose,
  onVerified,
}: AuthModalProps) {
  const { t } = useI18n();
  const [step, setStep] = useState<'email' | 'code'>('email');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [devOtpPreview, setDevOtpPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [demoBusyHandle, setDemoBusyHandle] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setStep('email');
      setCode('');
      setDevOtpPreview(null);
      setError(null);
    }
  }, [open]);

  if (!open) return null;

  const demoBusy = demoBusyHandle !== null;

  const handleRequestOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const res = await api.requestEmailOtp({
        email: email.trim(),
        returnTo,
      });
      setDevOtpPreview(res.devOtpPreview ?? null);
      setStep('code');
    } catch (err) {
      setError(err instanceof Error ? err.message : t('auth.errRequestOtp'));
    } finally {
      setBusy(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = code.replace(/\D/g, '').slice(0, 6);
    if (cleaned.length !== 6) {
      setError(t('auth.errOtpLength'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await api.verifyEmailOtp({
        email: email.trim(),
        code: cleaned,
        displayName: displayName.trim() || undefined,
        returnTo,
      });
      onVerified(res.user, res.safeReturnTo);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('auth.errVerifyOtp'));
    } finally {
      setBusy(false);
    }
  };

  const handleDemoLogin = async (handle: 'benj_hk' | 'qa_player') => {
    if (!import.meta.env.DEV) return;
    setDemoBusyHandle(handle);
    setError(null);
    try {
      const res = await api.demoLogin(handle);
      onVerified(res.user, returnTo || res.safeReturnTo);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('auth.errDemoLogin'));
    } finally {
      setDemoBusyHandle(null);
    }
  };

  return (
    <div
      className="safe-modal-backdrop fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/75 backdrop-blur-md"
      role="dialog"
      aria-modal="true"
      aria-label={t('auth.dialogAria')}
    >
      <div className="bezel-outer my-auto w-full max-w-md">
        <div className="bezel-inner p-6 sm:p-7">
          <div className="flex items-start justify-between gap-3">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full border border-[#00D4FF]/30 bg-[#00D4FF]/10 px-2.5 py-1 text-[11px] font-semibold text-[#00D4FF]">
                <ShieldCheck size={14} weight="bold" />
                <span>{t('auth.badge')}</span>
              </div>
              <h2 className="font-display mt-3 text-xl font-bold text-[#F4F7FA]">
                {title ?? t('auth.defaultTitle')}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#A6B4C8]">
                {subtitle ?? t('auth.defaultSubtitle')}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label={t('auth.closeAria')}
              className="rounded-full border border-white/10 bg-[#0B0F17] p-2 text-[#A6B4C8] transition hover:border-white/25 hover:text-white"
            >
              <X size={16} />
            </button>
          </div>

          {error && (
            <div className="mt-4 rounded-xl border border-[#FF3B5C]/45 bg-[#FF3B5C]/12 px-3.5 py-2.5 text-xs text-[#FF8CA0]">
              {error}
            </div>
          )}

          {step === 'email' ? (
            <form onSubmit={handleRequestOtp} className="mt-5 space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="bxa-auth-email"
                  className="block text-xs font-semibold text-[#F4F7FA]"
                >
                  {t('auth.emailLabel')}
                </label>
                <div className="relative">
                  <EnvelopeSimple
                    size={16}
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6E7E94]"
                  />
                  <input
                    id="bxa-auth-email"
                    type="email"
                    autoComplete="email"
                    required
                    autoFocus
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={t('auth.emailPlaceholder')}
                    className="w-full rounded-xl border border-white/15 bg-[#05070B] py-3 pl-10 pr-4 text-sm text-[#F4F7FA] placeholder-[#6E7E94] focus:border-[#00D4FF] focus:outline-none focus:ring-2 focus:ring-[#00D4FF]/25"
                  />
                </div>
                <p className="text-[11px] text-[#6E7E94]">
                  {t('auth.returnToHint', { returnTo })}
                </p>
              </div>

              <button
                type="submit"
                disabled={busy || demoBusy || !email.trim()}
                className="group flex w-full items-center justify-between rounded-full bg-[#00D4FF] py-2.5 pl-6 pr-2.5 text-sm font-bold text-[#05070B] transition-all duration-300 ease-kinetic hover:bg-[#3CE0FF] active:scale-[0.98] disabled:opacity-50"
              >
                <span>{busy ? t('auth.sendingCode') : t('auth.sendCode')}</span>
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#05070B]/12 transition-transform duration-300 group-hover:translate-x-0.5">
                  <ArrowRight size={16} weight="bold" />
                </span>
              </button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="mt-5 space-y-4">
              <div className="rounded-xl border border-white/10 bg-[#0B0F17] px-3.5 py-2.5 text-xs text-[#A6B4C8]">
                {t('auth.otpSentTo')}{' '}
                <span className="font-semibold text-[#F4F7FA]">{email}</span>
                <button
                  type="button"
                  onClick={() => {
                    setStep('email');
                    setCode('');
                    setError(null);
                  }}
                  className="ml-2 text-[#00D4FF] underline-offset-2 hover:underline"
                >
                  {t('auth.changeEmail')}
                </button>
              </div>

              {import.meta.env.DEV && devOtpPreview && (
                <div className="flex items-center justify-between gap-2 rounded-xl border border-[#FFB020]/40 bg-[#FFB020]/10 px-3.5 py-2.5 text-xs">
                  <div className="flex items-center gap-2 text-[#FFB020]">
                    <Sparkle size={15} weight="fill" />
                    <span>
                      {t('auth.devOtpLabel')}
                      <strong className="ml-1 font-mono-num text-sm tracking-widest text-[#F4F7FA]">
                        {devOtpPreview}
                      </strong>
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCode(devOtpPreview)}
                    className="shrink-0 rounded-full bg-[#FFB020] px-2.5 py-1 text-[11px] font-bold text-[#05070B] hover:bg-[#FFC24D]"
                  >
                    {t('auth.autoFill')}
                  </button>
                </div>
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="bxa-auth-otp"
                  className="block text-xs font-semibold text-[#F4F7FA]"
                >
                  {t('auth.otpLabel')}
                </label>
                <div className="relative">
                  <Key
                    size={16}
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6E7E94]"
                  />
                  <input
                    id="bxa-auth-otp"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    pattern="[0-9]*"
                    maxLength={6}
                    required
                    autoFocus
                    value={code}
                    onChange={(e) => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="000000"
                    className="font-mono-num w-full rounded-xl border border-white/15 bg-[#05070B] py-3 pl-10 pr-4 text-center text-xl font-bold tracking-[0.42em] text-[#00D4FF] placeholder-[#6E7E94]/50 focus:border-[#00D4FF] focus:outline-none focus:ring-2 focus:ring-[#00D4FF]/25"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="bxa-auth-name"
                  className="block text-xs font-semibold text-[#A6B4C8]"
                >
                  {t('auth.displayNameLabel')}
                </label>
                <input
                  id="bxa-auth-name"
                  type="text"
                  maxLength={60}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder={t('auth.displayNamePlaceholder')}
                  className="w-full rounded-xl border border-white/12 bg-[#05070B] px-3.5 py-2.5 text-sm text-[#F4F7FA] placeholder-[#6E7E94] focus:border-[#00D4FF] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={busy || demoBusy || code.length < 6}
                className="group flex w-full items-center justify-between rounded-full bg-[#00D4FF] py-2.5 pl-6 pr-2.5 text-sm font-bold text-[#05070B] transition-all duration-300 ease-kinetic hover:bg-[#3CE0FF] active:scale-[0.98] disabled:opacity-50"
              >
                <span>{busy ? t('auth.verifying') : t('auth.verifyContinue')}</span>
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#05070B]/12">
                  <CheckCircle size={16} weight="bold" />
                </span>
              </button>
            </form>
          )}

          {/* Dev-Only Quick Persona Switcher (strictly gated behind DEV + server demoLoginEnabled) */}
          {import.meta.env.DEV && demoLoginEnabled && (
            <div className="mt-5 border-t border-white/10 pt-4 space-y-2.5">
              <div className="text-center font-mono-num text-[10px] font-bold uppercase tracking-wider text-[#8B97A8]">
                {t('auth.devSectionLabel')}
              </div>
              <div className="grid grid-cols-1 gap-2">
                <button
                  type="button"
                  data-testid="auth-demo-login-btn"
                  disabled={busy || demoBusy}
                  onClick={() => void handleDemoLogin('benj_hk')}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl border border-[#FFB020]/45 bg-[#FFB020]/12 px-4 py-2.5 text-xs font-bold text-[#FFB020] transition hover:bg-[#FFB020]/20 active:scale-[0.99] disabled:opacity-50"
                >
                  <Sparkle size={15} weight="fill" />
                  <span>
                    {demoBusyHandle === 'benj_hk'
                      ? t('auth.devSwitching')
                      : t('auth.devOrganizerBtn')}
                  </span>
                </button>
                <button
                  type="button"
                  data-testid="auth-demo-player-btn"
                  disabled={busy || demoBusy}
                  onClick={() => void handleDemoLogin('qa_player')}
                  className="flex w-full items-center justify-center gap-2 rounded-2xl border border-[#00D4FF]/45 bg-[#00D4FF]/12 px-4 py-2.5 text-xs font-bold text-[#00D4FF] transition hover:bg-[#00D4FF]/20 active:scale-[0.99] disabled:opacity-50"
                >
                  <UserCircle size={15} weight="fill" />
                  <span>
                    {demoBusyHandle === 'qa_player'
                      ? t('auth.devSwitching')
                      : t('auth.devPlayerBtn')}
                  </span>
                </button>
              </div>
              <p className="text-center text-[11px] leading-relaxed text-[#6E7E94]">
                {t('auth.devHint')}
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
