import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowRight,
  BookmarkSimple,
  CheckCircle,
  Clock,
  Lightning,
  MapPin,
  PencilSimple,
  QrCode,
  SealCheck,
  ShareNetwork,
  Star,
  Ticket,
  UsersThree,
  Warning,
} from '@phosphor-icons/react';
import type { BeyComboInput } from '@beyblade-x/domain';
import { api } from '../lib/api.ts';
import { useAuth } from '../lib/auth.tsx';
import { useI18n, type AppLocale } from '../lib/i18n.tsx';
import { generateWhiteBackedQrDataUrl } from '../lib/posterGenerator.ts';
import { formatComboDisplay } from '../lib/partsHelpers.ts';
import type { JoinPreviewResponse, SavedLoadout } from '../lib/types.ts';
import { TextDeckEditorModal } from '../components/TextDeckEditorModal.tsx';
import { PersonalCardSheet } from '../components/PersonalCardSheet.tsx';
import { ComboThumbStrip } from '../components/PartThumbnail.tsx';
import { getDefaultLoadoutId } from '../lib/partAssets.ts';

interface JoinTournamentViewProps {
  code: string;
  onNavigate: (path: string) => void;
}

const QUICK_STARTER_DECK: [BeyComboInput, BeyComboInput, BeyComboInput] = [
  { partIds: ['ux20-glory-valkyrie', 'bit-e'] },
  { partIds: ['ux03-wizard-rod', 'ratchet-9-60', 'bit-b'] },
  { partIds: ['ux14-shark-scale', 'bit-tr'] },
];

const JOIN_EXTRA_COPY: Record<
  AppLocale,
  {
    notFoundErr: string;
    authTitlePrefix: string;
    authSubtitle: string;
    submitFailed: string;
    oneTapBadge: string;
    oneTapTitle: string;
    oneTapBtn: string;
    oneTapWaitlistBtn: string;
    oneTapOtherBtn: string;
    defaultTag: string;
  }
> = {
  'zh-HK': {
    notFoundErr: '找不到此報名邀請碼對應的賽事',
    authTitlePrefix: '報名：',
    authSubtitle: '驗證你的電郵後將直接回到本頁，填寫 3on3 配置、一鍵套用陀螺組或先搶席位。',
    submitFailed: '報名提交失敗，請檢查欄位後再試。',
    oneTapBadge: '一鍵免填參賽',
    oneTapTitle: '直接套用我的陀螺組參賽',
    oneTapBtn: '一鍵套用直接報名',
    oneTapWaitlistBtn: '一鍵套用加入候補',
    oneTapOtherBtn: '更換配置 / 手動組裝',
    defaultTag: '主力組',
  },
  'zh-TW': {
    notFoundErr: '找不到此報名邀請碼對應的賽事',
    authTitlePrefix: '報名：',
    authSubtitle: '驗證你的電子郵件後將直接回到本頁，填寫 3on3 配置、一鍵套用陀螺組或先保留席位。',
    submitFailed: '報名送出失敗，請檢查欄位後再試。',
    oneTapBadge: '一鍵免填參賽',
    oneTapTitle: '直接套用我的陀螺組參賽',
    oneTapBtn: '一鍵套用直接報名',
    oneTapWaitlistBtn: '一鍵套用加入候補',
    oneTapOtherBtn: '更換配置 / 手動組裝',
    defaultTag: '主力組',
  },
  'zh-CN': {
    notFoundErr: '未找到此报名邀请码对应的赛事',
    authTitlePrefix: '报名：',
    authSubtitle: '验证你的邮箱后将直接回到本页，填写 3on3 配置、一键套用陀螺组或先占席位。',
    submitFailed: '报名提交失败，请检查后重试。',
    oneTapBadge: '一键免填参赛',
    oneTapTitle: '直接套用我的陀螺组参赛',
    oneTapBtn: '一键套用直接报名',
    oneTapWaitlistBtn: '一键套用加入候补',
    oneTapOtherBtn: '更换配置 / 手动组装',
    defaultTag: '主力组',
  },
  en: {
    notFoundErr: 'No tournament matches this invite code.',
    authTitlePrefix: 'Join: ',
    authSubtitle: 'Verify your email once to return here and submit your 3on3 deck or reserve your seat.',
    submitFailed: 'Registration failed. Please check your details and try again.',
    oneTapBadge: '1-Tap Fast Entry',
    oneTapTitle: 'Enter directly with My Saved Deck',
    oneTapBtn: '1-Tap Apply & Register',
    oneTapWaitlistBtn: '1-Tap Apply & Join Waitlist',
    oneTapOtherBtn: 'Customize / Pick Another Deck',
    defaultTag: 'Main',
  },
  ja: {
    notFoundErr: 'この招待コードに一致する大会が見つかりません。',
    authTitlePrefix: 'エントリー：',
    authSubtitle: 'メール認証後にこの画面へ戻り、3on3デッキ登録または席予約を完了できます。',
    submitFailed: 'エントリー送信に失敗しました。内容を確認して再試行してください。',
    oneTapBadge: 'ワンタップ登録',
    oneTapTitle: '保存済み3on3デッキでそのまま参戦',
    oneTapBtn: 'このデッキでワンタップ登録',
    oneTapWaitlistBtn: 'このデッキでキャンセル待ち登録',
    oneTapOtherBtn: '別のデッキを選ぶ / カスタム',
    defaultTag: 'メイン',
  },
  th: {
    notFoundErr: 'ไม่พบการแข่งขันสำหรับรหัสเชิญนี้',
    authTitlePrefix: 'สมัครแข่ง: ',
    authSubtitle: 'ยืนยันอีเมลเพื่อกลับมาส่งเด็ค 3on3 หรือจองที่นั่งในรายการนี้ทันที',
    submitFailed: 'ส่งใบสมัครไม่สำเร็จ กรุณาตรวจสอบข้อมูลแล้วลองใหม่',
    oneTapBadge: 'สมัครด่วนคลิกเดียว',
    oneTapTitle: 'ใช้เด็ค 3on3 ที่บันทึกไว้ลงแข่งทันที',
    oneTapBtn: 'ใช้เด็คนี้สมัครแข่งทันที',
    oneTapWaitlistBtn: 'ใช้เด็คนี้เข้าคิวสำรอง',
    oneTapOtherBtn: 'เปลี่ยนเด็ค / จัดเอง',
    defaultTag: 'ชุดหลัก',
  },
};

export function JoinTournamentView({ code, onNavigate }: JoinTournamentViewProps) {
  const { user, requireAuth } = useAuth();
  const { locale, t, formatNumber, formatDate } = useI18n();
  const extraCopy = JOIN_EXTRA_COPY[locale] ?? JOIN_EXTRA_COPY['zh-HK'];
  const savedDefaultId = getDefaultLoadoutId();
  const [preview, setPreview] = useState<JoinPreviewResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [showRegisterPanel, setShowRegisterPanel] = useState(false);
  const [garage, setGarage] = useState<SavedLoadout[]>([]);
  const [registerMode, setRegisterMode] = useState<'custom' | 'garage' | 'starter' | 'reserve'>(
    'custom',
  );
  const [selectedLoadoutId, setSelectedLoadoutId] = useState<string>('');
  const [customSlots, setCustomSlots] =
    useState<[BeyComboInput, BeyComboInput, BeyComboInput]>(QUICK_STARTER_DECK);
  const [showDeckEditor, setShowDeckEditor] = useState(false);
  const [personalCardOpen, setPersonalCardOpen] = useState(false);

  const [displayName, setDisplayName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [regError, setRegError] = useState<string | null>(null);
  const [ticketQr, setTicketQr] = useState<string>('');

  const loadPreview = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getJoinPreview(code);
      setPreview(data);
      if (data.myRegistration?.checkInTicketCode) {
        const qr = await generateWhiteBackedQrDataUrl(data.myRegistration.checkInTicketCode, 300);
        setTicketQr(qr);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : extraCopy.notFoundErr);
    } finally {
      setLoading(false);
    }
  }, [code, extraCopy.notFoundErr]);

  useEffect(() => {
    void loadPreview();
  }, [loadPreview]);

  useEffect(() => {
    if (!user) return;
    setDisplayName((prev) => prev || user.displayName);
    void api
      .listGarage()
      .then((res) => {
        setGarage(res.loadouts);
        if (res.loadouts.length > 0) {
          const prefId = getDefaultLoadoutId();
          const preferred =
            (prefId ? res.loadouts.find((g) => g.loadoutId === prefId) : undefined) ??
            res.loadouts[0]!;
          setSelectedLoadoutId(preferred.loadoutId);
          setRegisterMode('garage');
        } else {
          setRegisterMode('custom');
        }
      })
      .catch(() => {
        setRegisterMode('custom');
      });
  }, [user]);

  const handleStartRegister = () => {
    requireAuth(
      () => {
        setRegError(null);
        setShowRegisterPanel(true);
      },
      {
        title: `${extraCopy.authTitlePrefix}${preview?.name ?? code}`,
        subtitle: extraCopy.authSubtitle,
        returnTo: `/join/${code}`,
      },
    );
  };

  const defaultGarageLoadout =
    (savedDefaultId ? garage.find((g) => g.loadoutId === savedDefaultId) : undefined) ??
    garage[0] ??
    null;

  const handleOneTapGarageRegister = async (loadout: SavedLoadout) => {
    if (submittingRef.current || submitting) return;
    submittingRef.current = true;
    setSubmitting(true);
    setRegError(null);
    try {
      const res = await api.registerByJoinCode(code, {
        displayName: displayName.trim() || user?.displayName || undefined,
        loadoutId: loadout.loadoutId,
      });
      if (res.checkInTicketCode) {
        const qr = await generateWhiteBackedQrDataUrl(res.checkInTicketCode, 300);
        setTicketQr(qr);
      }
      setShowRegisterPanel(false);
      await loadPreview();
    } catch (err) {
      setRegError(err instanceof Error ? err.message : extraCopy.submitFailed);
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const handleConfirmRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current || submitting) return;
    submittingRef.current = true;
    setSubmitting(true);
    setRegError(null);
    try {
      const payload =
        registerMode === 'garage' && selectedLoadoutId
          ? { displayName: displayName.trim() || undefined, loadoutId: selectedLoadoutId }
          : registerMode === 'custom'
            ? { displayName: displayName.trim() || undefined, slots: customSlots }
            : registerMode === 'starter'
              ? { displayName: displayName.trim() || undefined, slots: QUICK_STARTER_DECK }
              : { displayName: displayName.trim() || undefined, reserveSeatWithoutDeck: true };

      const res = await api.registerByJoinCode(code, payload);
      if (res.checkInTicketCode) {
        const qr = await generateWhiteBackedQrDataUrl(res.checkInTicketCode, 300);
        setTicketQr(qr);
      }
      setShowRegisterPanel(false);
      await loadPreview();
    } catch (err) {
      setRegError(err instanceof Error ? err.message : extraCopy.submitFailed);
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-12">
        <div className="h-72 animate-pulse rounded-3xl bg-white/5" />
      </div>
    );
  }

  if (error || !preview) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center space-y-4">
        <Warning size={40} className="mx-auto text-[#FF3B5C]" />
        <h1 className="font-display text-2xl font-bold text-[#F4F7FA]">
          {t('join.invalidTitle', { code })}
        </h1>
        <p className="text-sm text-[#A6B4C8]">{error}</p>
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="rounded-full bg-[#00D4FF] px-6 py-2.5 text-xs font-bold text-[#05070B]"
        >
          {t('join.backHomeBtn')}
        </button>
      </div>
    );
  }

  const occupancyPct = Math.min(
    100,
    Math.round((preview.registeredCount / Math.max(1, preview.seatCap)) * 100),
  );
  const myReg = preview.myRegistration;

  const formatStageSummary = () => {
    if (preview.entryStage === 'ROUND_ROBIN') return t('events.stageRoundRobin');
    if (preview.entryStage === 'TIMED_RANKED_TO_TOPCUT') return t('events.stageTimedRanked');
    const cutTotal = preview.topCutConfig.upperCount + preview.topCutConfig.lowerCount;
    return `${preview.swissRounds} ${t('common.roundsUnit')} · Top ${cutTotal}`;
  };

  const shareOrigin =
    typeof window !== 'undefined' ? window.location.origin : 'https://bxarena.com';
  const ticketShareUrl = `${shareOrigin}/join/${encodeURIComponent(preview.joinCode)}${
    user?.handle ? `?ref=${encodeURIComponent(user.handle)}` : ''
  }`;
  const selectedDeckSlots =
    registerMode === 'garage'
      ? garage.find((g) => g.loadoutId === selectedLoadoutId)?.slots
      : registerMode === 'custom'
        ? customSlots
        : registerMode === 'starter'
          ? QUICK_STARTER_DECK
          : undefined;
  const ticketDeckLines = selectedDeckSlots?.map(
    (s, idx) => `#${idx + 1} ${formatComboDisplay(s.partIds, locale)}`,
  );

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-8 space-y-6">
      {/* Public Event Preview Card */}
      <div className="bezel-outer">
        <div className="bezel-inner p-6 sm:p-8 space-y-6">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full border border-[#00D4FF]/40 bg-[#00D4FF]/12 px-3 py-1 font-mono-num text-xs font-bold text-[#00D4FF]">
                  {preview.joinCode}
                </span>
                <span
                  className={`rounded-full px-3 py-1 text-xs font-bold ${
                    preview.canRegister
                      ? 'bg-[#10B981]/16 text-[#10B981]'
                      : 'bg-white/10 text-[#A6B4C8]'
                  }`}
                >
                  {preview.status === 'REGISTRATION_OPEN'
                    ? t('join.statusOpen')
                    : preview.status === 'CHECK_IN'
                      ? t('join.statusCheckIn')
                      : t('join.statusLive')}
                </span>
              </div>

              <h1 className="font-display mt-3 text-2xl font-extrabold tracking-tight text-[#F4F7FA] sm:text-3xl">
                {preview.name}
              </h1>

              <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-[#A6B4C8]">
                <span className="inline-flex items-center gap-1">
                  <MapPin size={14} className="text-[#00D4FF]" />
                  {preview.city}
                  {preview.venueAddress ? ` · ${preview.venueAddress}` : ''}
                </span>
                <span className="inline-flex items-center gap-1">
                  <SealCheck size={14} weight="fill" className="text-[#10B981]" />
                  {t('join.organizerPrefix', { name: preview.organizerName })}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onNavigate(`/tournaments/${preview.tournamentId}`)}
              className="rounded-full border border-white/14 bg-[#05070B] px-4 py-2 text-xs font-bold text-[#A6B4C8] transition hover:border-[#00D4FF]/50 hover:text-[#00D4FF]"
            >
              {t('join.viewLivePage')}
            </button>
          </div>

          {/* Seat Occupancy Bar */}
          <div className="rounded-2xl border border-white/8 bg-[#05070B] p-4 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#F4F7FA]">
                {t('join.seatQuota', {
                  registered: formatNumber(preview.registeredCount),
                  cap: formatNumber(preview.seatCap),
                })}
              </span>
              <span className="font-mono-num text-[#00D4FF]">
                {preview.seatsRemaining > 0
                  ? t('join.seatsLeft', { n: preview.seatsRemaining })
                  : t('join.seatsFull', { n: preview.waitlistCount })}
              </span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-white/10">
              <div
                className={`h-full rounded-full transition-all duration-500 ${
                  preview.seatsRemaining === 0 ? 'bg-[#FFB020]' : 'bg-[#00D4FF]'
                }`}
                style={{ width: `${occupancyPct}%` }}
              />
            </div>
          </div>

          {/* Key Info Grid */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 text-xs">
            <div className="rounded-2xl border border-white/8 bg-[#05070B] p-3.5">
              <div className="text-[#6E7E94]">{t('join.infoFormat')}</div>
              <div className="mt-1 font-bold text-[#F4F7FA]">{formatStageSummary()}</div>
            </div>
            <div className="rounded-2xl border border-white/8 bg-[#05070B] p-3.5">
              <div className="text-[#6E7E94]">{t('join.infoStadiums')}</div>
              <div className="font-mono-num mt-1 font-bold text-[#00D4FF]">
                {preview.stadiumCount} {t('common.stadiumsUnit')}
              </div>
            </div>
            <div className="rounded-2xl border border-white/8 bg-[#05070B] p-3.5">
              <div className="text-[#6E7E94]">{t('join.infoStartCheckIn')}</div>
              <div className="mt-1 font-semibold text-[#F4F7FA]">
                {preview.startsAt
                  ? formatDate(preview.startsAt, {
                      year: 'numeric',
                      month: 'numeric',
                      day: 'numeric',
                      weekday: 'short',
                      hour: '2-digit',
                      minute: '2-digit',
                      hour12: false,
                    })
                  : preview.checkInDeadline || t('join.onsiteAnnounce')}
              </div>
            </div>
            <div className="rounded-2xl border border-white/8 bg-[#05070B] p-3.5">
              <div className="text-[#6E7E94]">{t('join.infoFee')}</div>
              <div className="mt-1 font-semibold text-[#F4F7FA]">
                {preview.onSiteFeeNote || t('common.freeOrOnsite')}
              </div>
            </div>
          </div>

          {/* Confirmed Seat & High-Contrast White-Backed Check-In QR Ticket */}
          {myReg ? (
            <div className="rounded-3xl border border-[#10B981]/45 bg-[#10B981]/10 p-6">
              <div className="grid grid-cols-1 items-center gap-6 md:grid-cols-12">
                <div className="md:col-span-7 space-y-3">
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-[#10B981]/20 px-3 py-1 text-xs font-bold text-[#10B981]">
                    <CheckCircle size={15} weight="fill" />
                    <span>
                      {myReg.status === 'CONFIRMED'
                        ? myReg.checkedIn
                          ? t('join.checkedIn')
                          : t('join.confirmedBadge')
                        : t('join.waitlistQueue', { pos: myReg.waitlistPosition ?? 1 })}
                    </span>
                  </div>
                  <h2 className="font-display text-xl font-bold text-[#F4F7FA]">
                    {myReg.status === 'CONFIRMED'
                      ? t('join.ticketReadyTitle')
                      : t('join.waitlistReadyTitle')}
                  </h2>
                  <p className="text-xs leading-relaxed text-[#A6B4C8]">
                    {myReg.status === 'CONFIRMED'
                      ? t('join.ticketReadyDesc')
                      : t('join.waitlistReadyDesc')}
                  </p>
                  {myReg.checkInTicketCode && (
                    <div className="inline-flex items-center gap-2 rounded-xl border border-white/12 bg-[#05070B] px-3.5 py-2 font-mono-num text-sm font-bold text-[#00D4FF]">
                      <Ticket size={16} />
                      <span>{myReg.checkInTicketCode}</span>
                    </div>
                  )}
                  <div className="flex flex-wrap gap-2.5 pt-2">
                    {myReg.status === 'CONFIRMED' && (
                      <button
                        type="button"
                        data-testid="share-ticket-card-btn"
                        onClick={() => setPersonalCardOpen(true)}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#FFB020] px-5 py-2.5 text-xs font-extrabold text-[#05070B] shadow-[0_8px_24px_rgba(255,176,32,0.28)] transition hover:bg-[#FFC24D] active:scale-[0.98]"
                      >
                        <ShareNetwork size={15} weight="bold" />
                        <span>{t('join.shareTicketCard')}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onNavigate(`/tournaments/${preview.tournamentId}`)}
                      className="rounded-full bg-[#00D4FF] px-5 py-2.5 text-xs font-bold text-[#05070B] hover:bg-[#3CE0FF]"
                    >
                      {t('join.enterTournament')}
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('/me')}
                      className="rounded-full border border-white/15 bg-[#05070B] px-4 py-2.5 text-xs font-bold text-[#F4F7FA]"
                    >
                      {t('join.goMyProfile')}
                    </button>
                  </div>
                </div>

                {myReg.checkInTicketCode && (
                  <div className="md:col-span-5 flex justify-center">
                    <div className="flex flex-col items-center rounded-3xl bg-white p-5 shadow-[0_18px_48px_rgba(0,0,0,0.55)]">
                      {ticketQr ? (
                        <img
                          src={ticketQr}
                          alt={`QR ${myReg.checkInTicketCode}`}
                          className="h-44 w-44"
                        />
                      ) : (
                        <QrCode size={120} className="text-[#05070B]" />
                      )}
                      <div className="mt-2 font-mono-num text-sm font-bold text-[#05070B]">
                        {myReg.checkInTicketCode}
                      </div>
                      <div className="text-[11px] text-slate-600">{t('join.ticketQrCaption')}</div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          ) : preview.canRegister ? (
            <div className="border-t border-white/8 pt-5">
              {!showRegisterPanel ? (
                <div className="space-y-4">
                  {/* Prominent 1-Tap Apply My Saved Deck Hero Card */}
                  {user && defaultGarageLoadout && (
                    <div
                      data-testid="one-tap-garage-card"
                      className="rounded-3xl border border-[#FFB020]/45 bg-gradient-to-br from-[#FFB020]/12 via-[#09101C] to-[#05070B] p-5 space-y-4 shadow-[0_14px_36px_rgba(255,176,32,0.08)]"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#FFB020] px-2.5 py-0.5 text-[11px] font-black text-[#05070B]">
                            <Lightning size={12} weight="fill" />
                            <span>{extraCopy.oneTapBadge}</span>
                          </span>
                          <span className="text-sm font-extrabold text-[#F4F7FA]">
                            {extraCopy.oneTapTitle}：{defaultGarageLoadout.name}
                          </span>
                        </div>
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#FFB020]/40 bg-[#FFB020]/10 px-2.5 py-0.5 text-[10px] font-bold text-[#FFB020]">
                          <Star size={11} weight="fill" />
                          <span>{extraCopy.defaultTag}</span>
                        </span>
                      </div>

                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                        {defaultGarageLoadout.slots.map((s, idx) => (
                          <div
                            key={idx}
                            className="flex flex-col gap-1.5 rounded-2xl border border-white/10 bg-[#05070B]/90 px-3 py-2.5 text-xs"
                          >
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-mono-num text-[10px] font-bold text-[#00D4FF]">
                                BEY #{idx + 1}
                              </span>
                            </div>
                            <ComboThumbStrip partIds={s.partIds} size="xs" />
                            <div className="truncate font-semibold text-[#F4F7FA]">
                              {formatComboDisplay(s.partIds, locale)}
                            </div>
                          </div>
                        ))}
                      </div>

                      {regError && (
                        <div className="rounded-xl border border-[#FF3B5C]/45 bg-[#FF3B5C]/12 p-3 text-xs text-[#FF8CA0]">
                          {regError}
                        </div>
                      )}

                      <div className="flex flex-wrap items-center gap-3">
                        <button
                          type="button"
                          data-testid="one-tap-garage-register-btn"
                          disabled={submitting}
                          onClick={() => void handleOneTapGarageRegister(defaultGarageLoadout)}
                          className="inline-flex items-center gap-2 rounded-full bg-[#FFB020] px-6 py-3 text-sm font-extrabold text-[#05070B] shadow-[0_10px_28px_rgba(255,176,32,0.32)] transition hover:bg-[#FFC24D] active:scale-[0.98] disabled:opacity-50"
                        >
                          <Lightning size={16} weight="fill" />
                          <span>
                            {submitting
                              ? t('join.submittingRegister')
                              : preview.seatsRemaining > 0
                                ? extraCopy.oneTapBtn
                                : extraCopy.oneTapWaitlistBtn}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={handleStartRegister}
                          className="inline-flex items-center gap-1.5 rounded-full border border-white/16 bg-[#05070B] px-4 py-2.5 text-xs font-bold text-[#A6B4C8] transition hover:border-[#00D4FF]/50 hover:text-[#F4F7FA]"
                        >
                          <PencilSimple size={14} weight="bold" />
                          <span>{extraCopy.oneTapOtherBtn}</span>
                        </button>
                      </div>
                    </div>
                  )}

                  {!(user && defaultGarageLoadout) && (
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div className="text-xs text-[#A6B4C8]">
                        {user
                          ? t('join.loggedInHint', { name: user.displayName, handle: user.handle })
                          : t('join.guestHint')}
                      </div>
                      <button
                        type="button"
                        onClick={handleStartRegister}
                        className="group inline-flex items-center gap-3 rounded-full bg-[#00D4FF] py-2 pl-6 pr-2 text-sm font-bold text-[#05070B] transition hover:bg-[#3CE0FF] active:scale-[0.98]"
                      >
                        <span>
                          {preview.seatsRemaining > 0 ? t('join.registerNow') : t('join.joinWaitlist')}
                        </span>
                        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#05070B]/14">
                          <ArrowRight size={16} weight="bold" />
                        </span>
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <form onSubmit={handleConfirmRegister} className="space-y-4">
                  <h2 className="font-display text-lg font-bold text-[#F4F7FA]">
                    {t('join.chooseDeckTitle')}
                  </h2>

                  {regError && (
                    <div className="rounded-xl border border-[#FF3B5C]/45 bg-[#FF3B5C]/12 p-3 text-xs text-[#FF8CA0]">
                      {regError}
                    </div>
                  )}

                  <div className="max-w-sm space-y-1">
                    <label className="text-xs font-semibold text-[#F4F7FA]">
                      {t('join.displayNameLabel')}
                    </label>
                    <input
                      value={displayName}
                      onChange={(e) => {
                        setRegError(null);
                        setDisplayName(e.target.value);
                      }}
                      placeholder={t('join.displayNamePlaceholder')}
                      className="w-full rounded-xl border border-white/14 bg-[#05070B] px-3.5 py-2 text-sm text-white"
                    />
                  </div>

                  {/* 4 Registration Deck Options */}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <button
                      type="button"
                      onClick={() => setRegisterMode('custom')}
                      className={`rounded-2xl border p-4 text-left transition ${
                        registerMode === 'custom'
                          ? 'border-[#00D4FF] bg-[#00D4FF]/12'
                          : 'border-white/10 bg-[#05070B]'
                      }`}
                    >
                      <PencilSimple size={18} className="text-[#00D4FF]" />
                      <div className="mt-2 text-xs font-bold text-[#F4F7FA]">
                        {t('join.modeCustom')}
                      </div>
                      <div className="mt-1 text-[11px] text-[#8B97A8]">
                        {t('join.modeCustomSub')}
                      </div>
                    </button>

                    <button
                      type="button"
                      disabled={garage.length === 0}
                      onClick={() => setRegisterMode('garage')}
                      className={`rounded-2xl border p-4 text-left transition disabled:opacity-45 ${
                        registerMode === 'garage'
                          ? 'border-[#00D4FF] bg-[#00D4FF]/12'
                          : 'border-white/10 bg-[#05070B]'
                      }`}
                    >
                      <BookmarkSimple size={18} className="text-[#00D4FF]" />
                      <div className="mt-2 text-xs font-bold text-[#F4F7FA]">
                        {t('join.modeGarage', { n: garage.length })}
                      </div>
                      <div className="mt-1 text-[11px] text-[#8B97A8]">
                        {t('join.modeGarageSub')}
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setRegisterMode('starter')}
                      className={`rounded-2xl border p-4 text-left transition ${
                        registerMode === 'starter'
                          ? 'border-[#00D4FF] bg-[#00D4FF]/12'
                          : 'border-white/10 bg-[#05070B]'
                      }`}
                    >
                      <CheckCircle size={18} className="text-[#10B981]" />
                      <div className="mt-2 text-xs font-bold text-[#F4F7FA]">
                        {t('join.modeStarter')}
                      </div>
                      <div className="mt-1 text-[11px] text-[#8B97A8]">
                        {t('join.modeStarterSub')}
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setRegisterMode('reserve')}
                      className={`rounded-2xl border p-4 text-left transition ${
                        registerMode === 'reserve'
                          ? 'border-[#00D4FF] bg-[#00D4FF]/12'
                          : 'border-white/10 bg-[#05070B]'
                      }`}
                    >
                      <Clock size={18} className="text-[#FFB020]" />
                      <div className="mt-2 text-xs font-bold text-[#F4F7FA]">
                        {t('join.modeReserve')}
                      </div>
                      <div className="mt-1 text-[11px] text-[#8B97A8]">
                        {t('join.modeReserveSub')}
                      </div>
                    </button>
                  </div>

                  {/* Custom Inline Pure-Text 3on3 Summary + Modal Trigger */}
                  {registerMode === 'custom' && (
                    <div className="rounded-2xl border border-[#00D4FF]/35 bg-[#05070B] p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#F4F7FA]">
                          {t('join.currentDeckValid')}
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowDeckEditor(true)}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[#00D4FF]/50 bg-[#00D4FF]/14 px-3.5 py-1.5 text-xs font-bold text-[#00D4FF] hover:bg-[#00D4FF] hover:text-[#05070B]"
                        >
                          <PencilSimple size={13} weight="bold" />
                          <span>{t('join.editDeckBtn')}</span>
                        </button>
                      </div>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                        {customSlots.map((slot, idx) => (
                          <div
                            key={idx}
                            className="space-y-1.5 rounded-xl border border-white/8 bg-[#0B0F17] px-3 py-2 text-xs"
                          >
                            <div className="font-mono-num text-[10px] font-bold text-[#00D4FF]">
                              BEY #{idx + 1}
                            </div>
                            <ComboThumbStrip partIds={slot.partIds} size="xs" />
                            <div className="truncate font-semibold text-[#F4F7FA]">
                              {formatComboDisplay(slot.partIds, locale)}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Visual Garage Picker */}
                  {registerMode === 'garage' && garage.length > 0 && (
                    <div className="space-y-2">
                      {garage.map((item) => (
                        <button
                          key={item.loadoutId}
                          type="button"
                          onClick={() => setSelectedLoadoutId(item.loadoutId)}
                          className={`flex w-full flex-col gap-2 rounded-2xl border p-3.5 text-left transition ${
                            selectedLoadoutId === item.loadoutId
                              ? 'border-[#00D4FF] bg-[#00D4FF]/10'
                              : 'border-white/10 bg-[#05070B]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              <span className="text-xs font-bold text-[#F4F7FA]">{item.name}</span>
                              {defaultGarageLoadout?.loadoutId === item.loadoutId && (
                                <span className="inline-flex items-center gap-0.5 rounded-full bg-[#FFB020]/15 px-2 py-0.5 text-[10px] font-bold text-[#FFB020]">
                                  <Star size={10} weight="fill" />
                                  {extraCopy.defaultTag}
                                </span>
                              )}
                            </div>
                            {selectedLoadoutId === item.loadoutId && (
                              <span className="rounded-full bg-[#00D4FF]/20 px-2 py-0.5 text-[10px] font-bold text-[#00D4FF]">
                                {t('join.selectedBadge')}
                              </span>
                            )}
                          </div>
                          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-3 text-[11px] text-[#A6B4C8]">
                            {item.slots.map((s, idx) => (
                              <div
                                key={idx}
                                className="flex flex-col gap-1 rounded-xl border border-white/8 bg-[#0B0F17] px-2.5 py-1.5"
                              >
                                <div className="flex items-center gap-1.5">
                                  <span className="font-mono-num text-[10px] font-bold text-[#00D4FF]">
                                    #{idx + 1}
                                  </span>
                                  <ComboThumbStrip partIds={s.partIds} size="xs" maxItems={5} />
                                </div>
                                <span className="truncate text-[#F4F7FA]">
                                  {formatComboDisplay(s.partIds, locale)}
                                </span>
                              </div>
                            ))}
                          </div>
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-3 pt-2">
                    <button
                      type="submit"
                      disabled={submitting}
                      className="rounded-full bg-[#00D4FF] px-6 py-3 text-sm font-bold text-[#05070B] hover:bg-[#3CE0FF] disabled:opacity-50"
                    >
                      {submitting ? t('join.submittingRegister') : t('join.submitRegister')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowRegisterPanel(false)}
                      className="rounded-full border border-white/12 px-4 py-2.5 text-xs text-[#A6B4C8]"
                    >
                      {t('common.cancel')}
                    </button>
                  </div>
                </form>
              )}
            </div>
          ) : (
            <div className="rounded-2xl border border-white/10 bg-[#05070B] p-4 text-xs text-[#A6B4C8]">
              {t('join.registrationClosed')}
            </div>
          )}
        </div>
      </div>

      {/* Privacy-Aware Roster Preview */}
      <div className="bezel-card rounded-3xl p-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-bold text-[#F4F7FA]">
            <UsersThree size={18} className="text-[#00D4FF]" />
            <span>{t('join.rosterTitle', { n: preview.registeredCount })}</span>
          </div>
          {preview.rosterHiddenForPrivacy && (
            <span className="text-xs text-[#8B97A8]">{t('join.rosterPrivacyHint')}</span>
          )}
        </div>

        {preview.rosterPreview.length > 0 ? (
          <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
            {preview.rosterPreview.map((r) => (
              <button
                key={r.handle}
                type="button"
                onClick={() => onNavigate(`/u/${r.handle}`)}
                className="flex items-center justify-between rounded-xl border border-white/8 bg-[#05070B] px-3 py-2 text-left text-xs hover:border-[#00D4FF]/45"
              >
                <div className="min-w-0">
                  <div className="truncate font-semibold text-[#F4F7FA]">{r.displayName}</div>
                  <div className="font-mono-num truncate text-[10px] text-[#8B97A8]">
                    @{r.handle}
                  </div>
                </div>
                {r.checkedIn && (
                  <CheckCircle size={14} weight="fill" className="shrink-0 text-[#10B981]" />
                )}
              </button>
            ))}
          </div>
        ) : (
          <p className="mt-3 text-xs text-[#6E7E94]">
            {preview.rosterHiddenForPrivacy ? t('join.rosterPrivacyEmpty') : t('join.rosterEmpty')}
          </p>
        )}
      </div>

      {/* Pure-Text 3on3 Deck Editor Modal */}
      <TextDeckEditorModal
        open={showDeckEditor}
        title={t('join.deckEditorTitle')}
        subtitle={preview.name}
        initialSlots={customSlots}
        confirmLabel={t('join.deckEditorConfirm')}
        onClose={() => setShowDeckEditor(false)}
        onSave={({ slots }) => {
          setRegError(null);
          setCustomSlots(slots);
          setRegisterMode('custom');
        }}
      />

      {/* Personal "I'm In!" Entry Ticket Share Card */}
      <PersonalCardSheet
        open={personalCardOpen}
        onClose={() => setPersonalCardOpen(false)}
        mode="TICKET"
        bladerName={user?.displayName || displayName || 'Blader'}
        bladerHandle={user?.handle}
        tournamentName={preview.name}
        placementLabel={myReg?.checkedIn ? t('join.checkedIn') : t('join.confirmedBadge')}
        recordLabel={
          myReg?.checkInTicketCode
            ? `TICKET ${myReg.checkInTicketCode}`
            : `CODE ${preview.joinCode}`
        }
        deckLines={ticketDeckLines}
        shareUrl={ticketShareUrl}
        locale={locale}
      />
    </div>
  );
}
