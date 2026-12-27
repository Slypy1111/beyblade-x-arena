import { useEffect, useState } from 'react';
import {
  ArrowRight,
  CheckCircle,
  EnvelopeSimple,
  Eye,
  EyeSlash,
  Key,
  Lock,
  ShieldCheck,
  Sparkle,
  UserCircle,
  X,
} from '@phosphor-icons/react';
import { api } from '../lib/api.ts';
import { useI18n, type AppLocale } from '../lib/i18n.tsx';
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

type AuthTab = 'otp' | 'password';
type ModalStep = 'entry' | 'otp-code' | 'set-password' | 'reset-email' | 'reset-verify';

const MODAL_EXTRA_COPY: Record<
  AppLocale,
  {
    tabOtp: string;
    tabPassword: string;
    passwordLabel: string;
    passwordPlaceholder: string;
    newPasswordLabel: string;
    confirmPasswordLabel: string;
    confirmPasswordPlaceholder: string;
    passwordSignIn: string;
    signingIn: string;
    forgotPassword: string;
    backToPasswordLogin: string;
    autoLoginHint: string;
    setupPassBadge: string;
    setupPassTitle: string;
    setupPassSubtitle: string;
    setupPassCta: string;
    setupPassSaving: string;
    setupPassSkip: string;
    resetTitle: string;
    resetSubtitle: string;
    resetSendCode: string;
    resetSubmitCta: string;
    resetting: string;
    errPasswordMin: string;
    errPasswordMismatch: string;
    errPasswordLogin: string;
    errSetPassword: string;
    errResetPassword: string;
  }
> = {
  'zh-HK': {
    tabOtp: '電郵驗證碼',
    tabPassword: '密碼登入',
    passwordLabel: '登入密碼',
    passwordPlaceholder: '請輸入密碼（至少 8 位）',
    newPasswordLabel: '設定新密碼（至少 8 位）',
    confirmPasswordLabel: '再次確認密碼',
    confirmPasswordPlaceholder: '請再輸入一次新密碼',
    passwordSignIn: '密碼登入',
    signingIn: '登入中…',
    forgotPassword: '忘記密碼？用電郵驗證碼重設',
    backToPasswordLogin: '返回密碼登入',
    autoLoginHint: '登入成功後，同一部手機再次打開將自動免密續登（90 天活躍滑動有效）。',
    setupPassBadge: '驗證成功 · 可選步驟',
    setupPassTitle: '設定專屬登入密碼',
    setupPassSubtitle: '日後切換新手機或網頁時，可直接以「電郵＋密碼」快速登入，無需每次收驗證碼。',
    setupPassCta: '儲存密碼並進入',
    setupPassSaving: '設定密碼中…',
    setupPassSkip: '暫時略過，直接進入',
    resetTitle: '重設登入密碼',
    resetSubtitle: '透過已綁定電郵收取 6 位驗證碼，即可重新設定密碼並自動登出其他舊裝置。',
    resetSendCode: '發送重設驗證碼',
    resetSubmitCta: '確認重設並登入',
    resetting: '重設密碼中…',
    errPasswordMin: '密碼長度至少需要 8 個字元。',
    errPasswordMismatch: '兩次輸入的密碼不一致，請重新確認。',
    errPasswordLogin: '電郵或密碼錯誤；若尚未設定密碼，請改用電郵驗證碼登入。',
    errSetPassword: '設定密碼失敗，請重試。',
    errResetPassword: '重設密碼失敗，請確認 6 位驗證碼是否正確。',
  },
  'zh-TW': {
    tabOtp: 'Email 驗證碼',
    tabPassword: '密碼登入',
    passwordLabel: '登入密碼',
    passwordPlaceholder: '請輸入密碼（至少 8 碼）',
    newPasswordLabel: '設定新密碼（至少 8 碼）',
    confirmPasswordLabel: '再次確認密碼',
    confirmPasswordPlaceholder: '請再輸入一次新密碼',
    passwordSignIn: '密碼登入',
    signingIn: '登入中…',
    forgotPassword: '忘記密碼？用 Email 驗證碼重設',
    backToPasswordLogin: '返回密碼登入',
    autoLoginHint: '登入成功後，同一支手機再次開啟將自動免密續登（90 天活躍自動續期）。',
    setupPassBadge: '驗證成功 · 建議設定',
    setupPassTitle: '設定專屬登入密碼',
    setupPassSubtitle: '日後更換手機或用網頁開啟時，可直接以「Email＋密碼」快速登入，不必每次收驗證碼。',
    setupPassCta: '儲存密碼並進入',
    setupPassSaving: '設定密碼中…',
    setupPassSkip: '先略過，直接進入',
    resetTitle: '重設登入密碼',
    resetSubtitle: '以註冊信箱收取 6 位驗證碼即可重設密碼，並自動登出其他裝置的舊登入。',
    resetSendCode: '寄送重設驗證碼',
    resetSubmitCta: '確認重設並登入',
    resetting: '重設密碼中…',
    errPasswordMin: '密碼長度至少需要 8 個字元。',
    errPasswordMismatch: '兩次輸入的密碼不相符，請重新檢查。',
    errPasswordLogin: 'Email 或密碼錯誤；若尚未設定密碼，請切換為驗證碼登入。',
    errSetPassword: '設定密碼失敗，請稍後再試。',
    errResetPassword: '重設密碼失敗，請確認 6 位驗證碼是否正確。',
  },
  'zh-CN': {
    tabOtp: '邮箱验证码',
    tabPassword: '密码登录',
    passwordLabel: '登录密码',
    passwordPlaceholder: '请输入密码（至少 8 位）',
    newPasswordLabel: '设置新密码（至少 8 位）',
    confirmPasswordLabel: '再次确认密码',
    confirmPasswordPlaceholder: '请再输入一次新密码',
    passwordSignIn: '密码登录',
    signingIn: '登录中…',
    forgotPassword: '忘记密码？用邮箱验证码重置',
    backToPasswordLogin: '返回密码登录',
    autoLoginHint: '登录成功后，同一部手机再次打开将自动免密登录（90 天活跃自动续期）。',
    setupPassBadge: '邮箱已验证 · 建议设置',
    setupPassTitle: '设置登录密码',
    setupPassSubtitle: '以后换设备或网页登录时可直接用「邮箱 + 密码」登录，无需每次查收验证码。',
    setupPassCta: '保存密码并进入',
    setupPassSaving: '正在设置密码…',
    setupPassSkip: '暂时跳过，直接进入',
    resetTitle: '重置登录密码',
    resetSubtitle: '通过邮箱接收 6 位验证码即可重设密码，并自动吊销其他设备的旧登录态。',
    resetSendCode: '发送重置验证码',
    resetSubmitCta: '确认重置并登录',
    resetting: '正在重置密码…',
    errPasswordMin: '密码长度至少需要 8 位字符。',
    errPasswordMismatch: '两次输入的密码不一致，请重新确认。',
    errPasswordLogin: '邮箱或密码错误；如果尚未设置密码，请先使用邮箱验证码登录。',
    errSetPassword: '设置密码失败，请重试。',
    errResetPassword: '重置密码失败，请确认 6 位验证码是否正确。',
  },
  en: {
    tabOtp: 'Email Code',
    tabPassword: 'Password',
    passwordLabel: 'Password',
    passwordPlaceholder: 'Enter password (8+ characters)',
    newPasswordLabel: 'New password (8+ characters)',
    confirmPasswordLabel: 'Confirm password',
    confirmPasswordPlaceholder: 'Re-enter new password',
    passwordSignIn: 'Sign In with Password',
    signingIn: 'Signing in…',
    forgotPassword: 'Forgot password? Reset with email code',
    backToPasswordLogin: 'Back to password sign-in',
    autoLoginHint: 'Same device stays signed in automatically (90-day sliding session).',
    setupPassBadge: 'Email Verified · Optional',
    setupPassTitle: 'Set a Login Password',
    setupPassSubtitle:
      'Use Email + Password next time you sign in on another phone or browser without waiting for an email code.',
    setupPassCta: 'Save Password & Continue',
    setupPassSaving: 'Saving password…',
    setupPassSkip: 'Skip for now',
    resetTitle: 'Reset Password',
    resetSubtitle:
      'Receive a 6-digit verification code by email to set a new password and sign out old sessions.',
    resetSendCode: 'Send Reset Code',
    resetSubmitCta: 'Reset Password & Sign In',
    resetting: 'Resetting password…',
    errPasswordMin: 'Password must be at least 8 characters long.',
    errPasswordMismatch: 'Passwords do not match.',
    errPasswordLogin: 'Invalid email or password. Use Email Code if you have not set a password yet.',
    errSetPassword: 'Could not save password. Please try again.',
    errResetPassword: 'Password reset failed. Check your 6-digit code and try again.',
  },
  ja: {
    tabOtp: 'メール認証コード',
    tabPassword: 'パスワードログイン',
    passwordLabel: 'パスワード',
    passwordPlaceholder: 'パスワードを入力（8文字以上）',
    newPasswordLabel: '新しいパスワード（8文字以上）',
    confirmPasswordLabel: 'パスワード確認',
    confirmPasswordPlaceholder: 'もう一度入力してください',
    passwordSignIn: 'パスワードでログイン',
    signingIn: 'ログイン中…',
    forgotPassword: 'パスワードをお忘れですか？メールコードで再設定',
    backToPasswordLogin: 'パスワードログインへ戻る',
    autoLoginHint: '同じ端末では次回から自動ログインされます（90日間スライディング有効）。',
    setupPassBadge: 'メール認証完了 · 任意設定',
    setupPassTitle: 'ログインパスワードを設定',
    setupPassSubtitle:
      '別端末やブラウザでもメール＋パスワードですぐログインできるようになります。',
    setupPassCta: 'パスワードを保存して進む',
    setupPassSaving: '保存中…',
    setupPassSkip: '今はスキップして進む',
    resetTitle: 'パスワードを再設定',
    resetSubtitle: '6桁のメール認証コードで新しいパスワードを設定し、他端末セッションを解除します。',
    resetSendCode: '再設定コードを送信',
    resetSubmitCta: '再設定してログイン',
    resetting: '再設定中…',
    errPasswordMin: 'パスワードは8文字以上にしてください。',
    errPasswordMismatch: '確認用パスワードが一致しません。',
    errPasswordLogin: 'メールアドレスまたはパスワードが正しくありません。未設定の場合は認証コードをご利用ください。',
    errSetPassword: 'パスワード設定に失敗しました。',
    errResetPassword: '再設定に失敗しました。6桁コードをご確認ください。',
  },
  th: {
    tabOtp: 'รหัสอีเมล OTP',
    tabPassword: 'รหัสผ่าน',
    passwordLabel: 'รหัสผ่าน',
    passwordPlaceholder: 'กรอกรหัสผ่าน (อย่างน้อย 8 ตัวอักษร)',
    newPasswordLabel: 'ตั้งรหัสผ่านใหม่ (อย่างน้อย 8 ตัวอักษร)',
    confirmPasswordLabel: 'ยืนยันรหัสผ่านอีกครั้ง',
    confirmPasswordPlaceholder: 'กรอกรหัสผ่านใหม่อีกครั้ง',
    passwordSignIn: 'เข้าสู่ระบบด้วยรหัสผ่าน',
    signingIn: 'กำลังเข้าสู่ระบบ…',
    forgotPassword: 'ลืมรหัสผ่าน? รีเซ็ตด้วยรหัสอีเมล',
    backToPasswordLogin: 'กลับไปเข้าสู่ระบบด้วยรหัสผ่าน',
    autoLoginHint: 'เครื่องเดิมจะล็อกอินอัตโนมัติในครั้งถัดไป (ต่ออายุอัตโนมัติ 90 วัน)',
    setupPassBadge: 'ยืนยันอีเมลแล้ว · แนะนำ',
    setupPassTitle: 'ตั้งรหัสผ่านสำหรับครั้งถัดไป',
    setupPassSubtitle:
      'ช่วยให้คุณเข้าสู่ระบบบนมือถือเครื่องใหม่หรือเว็บได้ทันทีโดยไม่ต้องรอรับรหัสทุกครั้ง',
    setupPassCta: 'บันทึกรหัสผ่านและเข้าใช้งาน',
    setupPassSaving: 'กำลังบันทึก…',
    setupPassSkip: 'ข้ามไปก่อน เข้าใช้งานเลย',
    resetTitle: 'ตั้งรหัสผ่านใหม่',
    resetSubtitle: 'รับรหัส 6 หลักทางอีเมลเพื่อตั้งรหัสผ่านใหม่และออกจากระบบอุปกรณ์เก่า',
    resetSendCode: 'ส่งรหัสรีเซ็ต',
    resetSubmitCta: 'ยืนยันรหัสผ่านใหม่และเข้าสู่ระบบ',
    resetting: 'กำลังรีเซ็ต…',
    errPasswordMin: 'รหัสผ่านต้องมีอย่างน้อย 8 ตัวอักษร',
    errPasswordMismatch: 'รหัสผ่านทั้งสองช่องไม่ตรงกัน',
    errPasswordLogin: 'อีเมลหรือรหัสผ่านไม่ถูกต้อง หากยังไม่เคยตั้งรหัสผ่านให้ใช้รหัสอีเมล OTP',
    errSetPassword: 'ไม่สามารถตั้งรหัสผ่านได้ กรุณาลองใหม่',
    errResetPassword: 'รีเซ็ตรหัสผ่านไม่สำเร็จ กรุณาตรวจสอบรหัส 6 หลัก',
  },
};

export function AuthModal({
  open,
  title,
  subtitle,
  returnTo,
  demoLoginEnabled = false,
  onClose,
  onVerified,
}: AuthModalProps) {
  const { locale, t } = useI18n();
  const extra = MODAL_EXTRA_COPY[locale] ?? MODAL_EXTRA_COPY['zh-HK'];
  const [tab, setTab] = useState<AuthTab>('otp');
  const [step, setStep] = useState<ModalStep>('entry');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [devOtpPreview, setDevOtpPreview] = useState<string | null>(null);
  const [pendingSession, setPendingSession] = useState<{
    user: AuthUserDto;
    safeReturnTo: string;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [demoBusyHandle, setDemoBusyHandle] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setStep('entry');
      setCode('');
      setPassword('');
      setConfirmPassword('');
      setShowPassword(false);
      setDevOtpPreview(null);
      setPendingSession(null);
      setError(null);
    }
  }, [open]);

  if (!open) return null;

  const demoBusy = demoBusyHandle !== null;

  const finishPendingSession = () => {
    if (pendingSession) {
      onVerified(pendingSession.user, pendingSession.safeReturnTo);
      setPendingSession(null);
    } else {
      onClose();
    }
  };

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
      setStep('otp-code');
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
      // First-time OTP enrollment: offer optional password creation right after email verify
      if (!res.user.hasPassword) {
        setPendingSession({ user: res.user, safeReturnTo: res.safeReturnTo });
        setPassword('');
        setConfirmPassword('');
        setStep('set-password');
        return;
      }
      onVerified(res.user, res.safeReturnTo);
    } catch (err) {
      setError(err instanceof Error ? err.message : t('auth.errVerifyOtp'));
    } finally {
      setBusy(false);
    }
  };

  const handleSaveInitialPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 8) {
      setError(extra.errPasswordMin);
      return;
    }
    if (password !== confirmPassword) {
      setError(extra.errPasswordMismatch);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await api.setAccountPassword({ newPassword: password });
      const targetReturnTo = pendingSession?.safeReturnTo ?? returnTo;
      setPendingSession(null);
      onVerified(res.user, targetReturnTo);
    } catch (err) {
      setError(err instanceof Error ? err.message : extra.errSetPassword);
    } finally {
      setBusy(false);
    }
  };

  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) return;
    setBusy(true);
    setError(null);
    try {
      const res = await api.loginWithPassword({
        email: email.trim(),
        password,
        returnTo,
      });
      onVerified(res.user, res.safeReturnTo);
    } catch (err) {
      setError(err instanceof Error ? err.message : extra.errPasswordLogin);
    } finally {
      setBusy(false);
    }
  };

  const handleRequestResetOtp = async (e: React.FormEvent) => {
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
      setCode('');
      setPassword('');
      setConfirmPassword('');
      setStep('reset-verify');
    } catch (err) {
      setError(err instanceof Error ? err.message : t('auth.errRequestOtp'));
    } finally {
      setBusy(false);
    }
  };

  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = code.replace(/\D/g, '').slice(0, 6);
    if (cleaned.length !== 6) {
      setError(t('auth.errOtpLength'));
      return;
    }
    if (password.length < 8) {
      setError(extra.errPasswordMin);
      return;
    }
    if (password !== confirmPassword) {
      setError(extra.errPasswordMismatch);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await api.resetPasswordWithOtp({
        email: email.trim(),
        code: cleaned,
        newPassword: password,
        returnTo,
      });
      onVerified(res.user, res.safeReturnTo);
    } catch (err) {
      setError(err instanceof Error ? err.message : extra.errResetPassword);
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
                <span>
                  {step === 'set-password'
                    ? extra.setupPassBadge
                    : step === 'reset-email' || step === 'reset-verify'
                      ? extra.resetTitle
                      : tab === 'password' && step === 'entry'
                        ? extra.tabPassword
                        : t('auth.badge')}
                </span>
              </div>
              <h2 className="font-display mt-3 text-xl font-bold text-[#F4F7FA]">
                {step === 'set-password'
                  ? extra.setupPassTitle
                  : step === 'reset-email' || step === 'reset-verify'
                    ? extra.resetTitle
                    : (title ?? t('auth.defaultTitle'))}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-[#A6B4C8]">
                {step === 'set-password'
                  ? extra.setupPassSubtitle
                  : step === 'reset-email' || step === 'reset-verify'
                    ? extra.resetSubtitle
                    : (subtitle ?? t('auth.defaultSubtitle'))}
              </p>
            </div>
            <button
              type="button"
              onClick={step === 'set-password' ? finishPendingSession : onClose}
              aria-label={t('auth.closeAria')}
              className="rounded-full border border-white/10 bg-[#0B0F17] p-2 text-[#A6B4C8] transition hover:border-white/25 hover:text-white"
            >
              <X size={16} />
            </button>
          </div>

          {step === 'entry' && (
            <div
              role="tablist"
              className="mt-4 grid grid-cols-2 gap-1 rounded-2xl border border-white/10 bg-[#05070B] p-1"
            >
              <button
                type="button"
                role="tab"
                data-testid="auth-tab-otp"
                aria-selected={tab === 'otp'}
                onClick={() => {
                  setTab('otp');
                  setError(null);
                }}
                className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition ${
                  tab === 'otp'
                    ? 'bg-[#00D4FF] text-[#05070B] shadow-sm'
                    : 'text-[#A6B4C8] hover:text-white'
                }`}
              >
                <EnvelopeSimple size={14} weight="bold" />
                <span>{extra.tabOtp}</span>
              </button>
              <button
                type="button"
                role="tab"
                data-testid="auth-tab-password"
                aria-selected={tab === 'password'}
                onClick={() => {
                  setTab('password');
                  setError(null);
                }}
                className={`inline-flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition ${
                  tab === 'password'
                    ? 'bg-[#00D4FF] text-[#05070B] shadow-sm'
                    : 'text-[#A6B4C8] hover:text-white'
                }`}
              >
                <Lock size={14} weight="bold" />
                <span>{extra.tabPassword}</span>
              </button>
            </div>
          )}

          {error && (
            <div className="mt-4 rounded-xl border border-[#FF3B5C]/45 bg-[#FF3B5C]/12 px-3.5 py-2.5 text-xs text-[#FF8CA0]">
              {error}
            </div>
          )}

          {step === 'entry' && tab === 'otp' && (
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
                <p className="text-[11px] leading-relaxed text-[#6E7E94]">
                  {extra.autoLoginHint}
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
          )}

          {step === 'entry' && tab === 'password' && (
            <form onSubmit={handlePasswordLogin} className="mt-5 space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="bxa-auth-email-pw"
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
                    id="bxa-auth-email-pw"
                    type="email"
                    autoComplete="username"
                    required
                    autoFocus
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder={t('auth.emailPlaceholder')}
                    className="w-full rounded-xl border border-white/15 bg-[#05070B] py-3 pl-10 pr-4 text-sm text-[#F4F7FA] placeholder-[#6E7E94] focus:border-[#00D4FF] focus:outline-none focus:ring-2 focus:ring-[#00D4FF]/25"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="bxa-auth-password"
                  className="block text-xs font-semibold text-[#F4F7FA]"
                >
                  {extra.passwordLabel}
                </label>
                <div className="relative">
                  <Lock
                    size={16}
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6E7E94]"
                  />
                  <input
                    id="bxa-auth-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={extra.passwordPlaceholder}
                    className="w-full rounded-xl border border-white/15 bg-[#05070B] py-3 pl-10 pr-11 text-sm text-[#F4F7FA] placeholder-[#6E7E94] focus:border-[#00D4FF] focus:outline-none focus:ring-2 focus:ring-[#00D4FF]/25"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label="Toggle password visibility"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6E7E94] hover:text-[#F4F7FA]"
                  >
                    {showPassword ? <EyeSlash size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                <div className="flex items-center justify-between pt-0.5">
                  <span className="text-[11px] text-[#6E7E94]">{extra.autoLoginHint}</span>
                </div>
              </div>

              <button
                type="submit"
                data-testid="auth-password-submit"
                disabled={busy || demoBusy || !email.trim() || !password}
                className="group flex w-full items-center justify-between rounded-full bg-[#00D4FF] py-2.5 pl-6 pr-2.5 text-sm font-bold text-[#05070B] transition-all duration-300 ease-kinetic hover:bg-[#3CE0FF] active:scale-[0.98] disabled:opacity-50"
              >
                <span>{busy ? extra.signingIn : extra.passwordSignIn}</span>
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#05070B]/12 transition-transform duration-300 group-hover:translate-x-0.5">
                  <ArrowRight size={16} weight="bold" />
                </span>
              </button>

              <div className="text-center">
                <button
                  type="button"
                  data-testid="auth-forgot-password-btn"
                  onClick={() => {
                    setStep('reset-email');
                    setError(null);
                  }}
                  className="text-xs font-semibold text-[#00D4FF] underline-offset-2 hover:underline"
                >
                  {extra.forgotPassword}
                </button>
              </div>
            </form>
          )}

          {step === 'otp-code' && (
            <form onSubmit={handleVerifyOtp} className="mt-5 space-y-4">
              <div className="rounded-xl border border-white/10 bg-[#0B0F17] px-3.5 py-2.5 text-xs text-[#A6B4C8]">
                {t('auth.otpSentTo')}{' '}
                <span className="font-semibold text-[#F4F7FA]">{email}</span>
                <button
                  type="button"
                  onClick={() => {
                    setStep('entry');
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

          {step === 'set-password' && (
            <form onSubmit={handleSaveInitialPassword} className="mt-5 space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="bxa-setup-password"
                  className="block text-xs font-semibold text-[#F4F7FA]"
                >
                  {extra.newPasswordLabel}
                </label>
                <div className="relative">
                  <Lock
                    size={16}
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6E7E94]"
                  />
                  <input
                    id="bxa-setup-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    minLength={8}
                    maxLength={128}
                    required
                    autoFocus
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={extra.passwordPlaceholder}
                    className="w-full rounded-xl border border-white/15 bg-[#05070B] py-3 pl-10 pr-11 text-sm text-[#F4F7FA] placeholder-[#6E7E94] focus:border-[#00D4FF] focus:outline-none focus:ring-2 focus:ring-[#00D4FF]/25"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label="Toggle password visibility"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6E7E94] hover:text-[#F4F7FA]"
                  >
                    {showPassword ? <EyeSlash size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="bxa-setup-password-confirm"
                  className="block text-xs font-semibold text-[#F4F7FA]"
                >
                  {extra.confirmPasswordLabel}
                </label>
                <input
                  id="bxa-setup-password-confirm"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  minLength={8}
                  maxLength={128}
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder={extra.confirmPasswordPlaceholder}
                  className="w-full rounded-xl border border-white/15 bg-[#05070B] px-3.5 py-3 text-sm text-[#F4F7FA] placeholder-[#6E7E94] focus:border-[#00D4FF] focus:outline-none focus:ring-2 focus:ring-[#00D4FF]/25"
                />
              </div>

              <button
                type="submit"
                data-testid="auth-save-initial-password-btn"
                disabled={busy || password.length < 8 || confirmPassword.length < 8}
                className="group flex w-full items-center justify-between rounded-full bg-[#00D4FF] py-2.5 pl-6 pr-2.5 text-sm font-bold text-[#05070B] transition-all duration-300 ease-kinetic hover:bg-[#3CE0FF] active:scale-[0.98] disabled:opacity-50"
              >
                <span>{busy ? extra.setupPassSaving : extra.setupPassCta}</span>
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#05070B]/12">
                  <CheckCircle size={16} weight="bold" />
                </span>
              </button>

              <button
                type="button"
                data-testid="auth-skip-password-btn"
                disabled={busy}
                onClick={finishPendingSession}
                className="w-full rounded-full border border-white/12 py-2.5 text-xs font-semibold text-[#A6B4C8] transition hover:border-white/25 hover:text-white"
              >
                {extra.setupPassSkip}
              </button>
            </form>
          )}

          {step === 'reset-email' && (
            <form onSubmit={handleRequestResetOtp} className="mt-5 space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="bxa-reset-email"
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
                    id="bxa-reset-email"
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
              </div>

              <button
                type="submit"
                disabled={busy || !email.trim()}
                className="group flex w-full items-center justify-between rounded-full bg-[#00D4FF] py-2.5 pl-6 pr-2.5 text-sm font-bold text-[#05070B] transition-all duration-300 ease-kinetic hover:bg-[#3CE0FF] disabled:opacity-50"
              >
                <span>{busy ? t('auth.sendingCode') : extra.resetSendCode}</span>
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#05070B]/12">
                  <ArrowRight size={16} weight="bold" />
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setStep('entry');
                  setTab('password');
                  setError(null);
                }}
                className="w-full text-center text-xs font-semibold text-[#A6B4C8] hover:text-white"
              >
                {extra.backToPasswordLogin}
              </button>
            </form>
          )}

          {step === 'reset-verify' && (
            <form onSubmit={handleResetPasswordSubmit} className="mt-5 space-y-4">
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
                  htmlFor="bxa-reset-otp"
                  className="block text-xs font-semibold text-[#F4F7FA]"
                >
                  {t('auth.otpLabel')}
                </label>
                <input
                  id="bxa-reset-otp"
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
                  className="font-mono-num w-full rounded-xl border border-white/15 bg-[#05070B] py-2.5 px-4 text-center text-lg font-bold tracking-[0.42em] text-[#00D4FF] placeholder-[#6E7E94]/50 focus:border-[#00D4FF] focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="bxa-reset-password"
                  className="block text-xs font-semibold text-[#F4F7FA]"
                >
                  {extra.newPasswordLabel}
                </label>
                <input
                  id="bxa-reset-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  minLength={8}
                  maxLength={128}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={extra.passwordPlaceholder}
                  className="w-full rounded-xl border border-white/15 bg-[#05070B] px-3.5 py-2.5 text-sm text-[#F4F7FA] placeholder-[#6E7E94] focus:border-[#00D4FF] focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="bxa-reset-password-confirm"
                  className="block text-xs font-semibold text-[#F4F7FA]"
                >
                  {extra.confirmPasswordLabel}
                </label>
                <input
                  id="bxa-reset-password-confirm"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  minLength={8}
                  maxLength={128}
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder={extra.confirmPasswordPlaceholder}
                  className="w-full rounded-xl border border-white/15 bg-[#05070B] px-3.5 py-2.5 text-sm text-[#F4F7FA] placeholder-[#6E7E94] focus:border-[#00D4FF] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                data-testid="auth-reset-submit-btn"
                disabled={busy || code.length < 6 || password.length < 8}
                className="group flex w-full items-center justify-between rounded-full bg-[#00D4FF] py-2.5 pl-6 pr-2.5 text-sm font-bold text-[#05070B] transition-all duration-300 ease-kinetic hover:bg-[#3CE0FF] disabled:opacity-50"
              >
                <span>{busy ? extra.resetting : extra.resetSubmitCta}</span>
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#05070B]/12">
                  <CheckCircle size={16} weight="bold" />
                </span>
              </button>
            </form>
          )}

          {/* Dev-Only Quick Persona Switcher (strictly gated behind DEV + server demoLoginEnabled) */}
          {import.meta.env.DEV && demoLoginEnabled && step === 'entry' && (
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
