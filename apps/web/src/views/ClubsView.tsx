import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowSquareOut,
  ArrowsLeftRight,
  ChatCircleDots,
  Check,
  CheckCircle,
  Copy,
  Crown,
  Flag,
  LinkSimple,
  MagnifyingGlass,
  MapPin,
  Megaphone,
  PencilSimple,
  Plus,
  PlusCircle,
  PushPin,
  ShieldCheck,
  ShieldWarning,
  SignIn,
  SignOut,
  Star,
  Trash,
  UserPlus,
  UsersThree,
  Warning,
  X,
} from '@phosphor-icons/react';
import {
  CLUB_SOCIAL_DOMAIN_ALLOWLIST,
  canManageClub,
  canTransferFounder,
  validateClubSocialChannel,
  type ClubRole,
  type ClubSocialChannel,
  type ClubSocialChannelKind,
  type ClubSocialPlatform,
} from '@beyblade-x/domain';
import { useAuth } from '../lib/auth.tsx';
import { useI18n } from '../lib/i18n.tsx';
import {
  V5ApiError,
  v5Api,
  type ClubDetailResponse,
  type ClubSummaryItem,
  type MyClubsResponse,
  type V5RegionCode,
} from '../lib/v5Api.ts';

interface ClubsViewProps {
  initialClubId?: string;
  onNavigate: (path: string) => void;
}

type ClubMainTab = 'square' | 'mine' | 'create';

const REGION_PILLS: Array<{ id: 'ALL' | V5RegionCode; label: string }> = [
  { id: 'ALL', label: '全部地區' },
  { id: 'HK', label: '香港 HK' },
  { id: 'TW', label: '台灣 TW' },
  { id: 'JP', label: '日本 JP' },
  { id: 'SEA', label: '東南亞 SEA' },
  { id: 'CN', label: '大陸 CN' },
];

const REGION_LABELS: Record<V5RegionCode, string> = {
  HK: '香港 HK',
  TW: '台灣 TW',
  JP: '日本 JP',
  SEA: '東南亞 SEA',
  CN: '大陸 CN',
};

const PLATFORM_META: Record<
  ClubSocialPlatform,
  {
    label: string;
    short: string;
    badgeClass: string;
    placeholderUrl: string;
    placeholderId: string;
  }
> = {
  WHATSAPP: {
    label: 'WhatsApp',
    short: 'WhatsApp',
    badgeClass: 'border-[#10B981]/45 bg-[#10B981]/14 text-[#10B981]',
    placeholderUrl: 'https://chat.whatsapp.com/...',
    placeholderId: 'WhatsApp 群組名稱或管理員聯絡方式',
  },
  WECHAT: {
    label: 'WeChat 微信',
    short: 'WeChat',
    badgeClass: 'border-[#10B981]/45 bg-[#10B981]/12 text-[#10B981]',
    placeholderUrl: 'https://work.weixin.qq.com/...',
    placeholderId: '例如：KLN_Beyblade_HK',
  },
  LINE: {
    label: 'LINE',
    short: 'LINE',
    badgeClass: 'border-[#10B981]/45 bg-[#10B981]/14 text-[#10B981]',
    placeholderUrl: 'https://line.me/R/ti/g/...',
    placeholderId: '例如：@tpe_metal_bey',
  },
  FACEBOOK: {
    label: 'Facebook',
    short: 'FB',
    badgeClass: 'border-[#00D4FF]/45 bg-[#00D4FF]/12 text-[#00D4FF]',
    placeholderUrl: 'https://www.facebook.com/...',
    placeholderId: '例如：ktx.beybladex.hk',
  },
  INSTAGRAM: {
    label: 'Instagram',
    short: 'IG',
    badgeClass: 'border-[#FF3B5C]/45 bg-[#FF3B5C]/12 text-[#FF3B5C]',
    placeholderUrl: 'https://www.instagram.com/...',
    placeholderId: '例如：@kln_beyblade_hk',
  },
  DISCORD: {
    label: 'Discord',
    short: 'Discord',
    badgeClass:
      'border-indigo-400/45 bg-indigo-500/12 text-indigo-300 [[data-theme=light]_&]:border-indigo-600/35 [[data-theme=light]_&]:bg-indigo-600/10 [[data-theme=light]_&]:text-indigo-700',
    placeholderUrl: 'https://discord.gg/...',
    placeholderId: '例如：kln-beybladex',
  },
};

const PLATFORMS_LIST: ClubSocialPlatform[] = [
  'WHATSAPP',
  'WECHAT',
  'LINE',
  'FACEBOOK',
  'INSTAGRAM',
  'DISCORD',
];

const ROLE_META: Record<ClubRole, { label: string; className: string }> = {
  FOUNDER: {
    label: '創辦人 FOUNDER',
    className: 'border-[#FFB020]/50 bg-[#FFB020]/16 text-[#FFB020]',
  },
  OFFICER: {
    label: '幹事 OFFICER',
    className: 'border-[#00D4FF]/50 bg-[#00D4FF]/15 text-[#00D4FF]',
  },
  MEMBER: {
    label: '會員 MEMBER',
    className: 'border-white/15 bg-white/8 text-[#A6B4C8]',
  },
};

interface EditableSocialChannel {
  localKey: string;
  id?: string;
  platform: ClubSocialPlatform;
  kind: ClubSocialChannelKind;
  label: string;
  value: string;
}

function makeEmptyChannel(platform: ClubSocialPlatform = 'WHATSAPP'): EditableSocialChannel {
  return {
    localKey: `ch-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    platform,
    kind: platform === 'WECHAT' ? 'HANDLE_OR_ID' : 'URL',
    label: '',
    value: '',
  };
}

function extractHostnameSafe(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

function formatDateShort(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('zh-HK', {
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
  } catch {
    return iso.slice(0, 10);
  }
}

function SocialChannelEditor({
  channels,
  onChange,
}: {
  channels: EditableSocialChannel[];
  onChange: (next: EditableSocialChannel[]) => void;
}) {
  const updateRow = (idx: number, patch: Partial<EditableSocialChannel>) => {
    const next = channels.map((row, i) => (i === idx ? { ...row, ...patch } : row));
    onChange(next);
  };

  const removeRow = (idx: number) => {
    onChange(channels.filter((_, i) => i !== idx));
  };

  const addRow = () => {
    if (channels.length >= 10) return;
    onChange([...channels, makeEmptyChannel('WHATSAPP')]);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-xs font-bold text-[#F4F7FA]">
            外部社群群聊連結 / 群組 ID（最多 10 組）
          </div>
          <p className="mt-0.5 text-[11px] text-[#8B97A8]">
            安全白名單規則：外部連結須為官方 <span className="font-mono-num">https://</span> 網域，禁止短網址（如{' '}
            <span className="font-mono-num">bit.ly / tinyurl.com / reurl.cc</span>），防釣魚更安心。
          </p>
        </div>
        <button
          type="button"
          onClick={addRow}
          disabled={channels.length >= 10}
          className="inline-flex items-center gap-1 rounded-full border border-[#00D4FF]/45 bg-[#00D4FF]/12 px-3 py-1.5 text-[11px] font-bold text-[#00D4FF] transition hover:bg-[#00D4FF]/20 disabled:opacity-45"
        >
          <Plus size={13} weight="bold" />
          <span>新增社群頻道</span>
        </button>
      </div>

      {channels.length === 0 && (
        <div className="rounded-2xl border border-dashed border-white/14 bg-[#05070B] px-4 py-5 text-center text-xs text-[#6E7E94]">
          尚未設定外部社群頻道。點擊「新增社群頻道」即可加入 WhatsApp、WeChat、LINE、Facebook、Instagram 或 Discord 入口。
        </div>
      )}

      <div className="space-y-2.5">
        {channels.map((row, idx) => {
          const meta = PLATFORM_META[row.platform];
          const allowlist = CLUB_SOCIAL_DOMAIN_ALLOWLIST[row.platform];
          const validation = row.value.trim()
            ? validateClubSocialChannel({
                platform: row.platform,
                kind: row.kind,
                label: row.label.trim() || undefined,
                value: row.value,
              })
            : null;

          return (
            <div
              key={row.localKey}
              className="rounded-2xl border border-white/10 bg-[#05070B] p-3.5 space-y-2.5"
            >
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                <div className="sm:col-span-3">
                  <label className="mb-1 block text-[10px] font-semibold text-[#8B97A8]">
                    平台
                  </label>
                  <select
                    value={row.platform}
                    onChange={(e) => {
                      const platform = e.target.value as ClubSocialPlatform;
                      updateRow(idx, {
                        platform,
                        kind: platform === 'WECHAT' ? 'HANDLE_OR_ID' : row.kind,
                      });
                    }}
                    className="w-full rounded-xl border border-white/14 bg-[#0B0F17] px-2.5 py-2 text-xs text-[#F4F7FA]"
                  >
                    {PLATFORMS_LIST.map((p) => (
                      <option key={p} value={p}>
                        {PLATFORM_META[p].label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-3">
                  <label className="mb-1 block text-[10px] font-semibold text-[#8B97A8]">
                    類型
                  </label>
                  <select
                    value={row.kind}
                    onChange={(e) =>
                      updateRow(idx, { kind: e.target.value as ClubSocialChannelKind })
                    }
                    className="w-full rounded-xl border border-white/14 bg-[#0B0F17] px-2.5 py-2 text-xs text-[#F4F7FA]"
                  >
                    <option value="URL">HTTPS 連結 (URL)</option>
                    <option value="HANDLE_OR_ID">帳號 / 群組 ID</option>
                  </select>
                </div>

                <div className="sm:col-span-5">
                  <label className="mb-1 block text-[10px] font-semibold text-[#8B97A8]">
                    顯示名稱（選填）
                  </label>
                  <input
                    value={row.label}
                    onChange={(e) => updateRow(idx, { label: e.target.value })}
                    placeholder={`例如：${meta.short} 團練約戰群`}
                    className="w-full rounded-xl border border-white/14 bg-[#0B0F17] px-3 py-2 text-xs text-[#F4F7FA] focus:border-[#00D4FF] focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-1 flex items-end justify-end">
                  <button
                    type="button"
                    onClick={() => removeRow(idx)}
                    aria-label="移除頻道"
                    className="rounded-xl border border-white/12 bg-[#0B0F17] p-2 text-[#8B97A8] transition hover:border-[#FF3B5C]/50 hover:text-[#FF3B5C]"
                  >
                    <Trash size={14} />
                  </button>
                </div>
              </div>

              <div>
                <input
                  value={row.value}
                  onChange={(e) => updateRow(idx, { value: e.target.value })}
                  placeholder={row.kind === 'URL' ? meta.placeholderUrl : meta.placeholderId}
                  className="font-mono-num w-full rounded-xl border border-white/14 bg-[#0B0F17] px-3 py-2 text-xs text-[#F4F7FA] focus:border-[#00D4FF] focus:outline-none"
                />
                <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="text-[#6E7E94]">
                    {row.kind === 'URL'
                      ? `允許網域：${allowlist.join(' / ')}`
                      : '2–64 字元純文字帳號或群組 ID（勿填寫網址）'}
                  </span>
                  {validation && (
                    <span
                      className={
                        validation.ok
                          ? 'inline-flex items-center gap-1 font-semibold text-[#10B981]'
                          : 'inline-flex items-center gap-1 font-semibold text-[#FF3B5C]'
                      }
                    >
                      {validation.ok ? (
                        <>
                          <CheckCircle size={12} weight="fill" />
                          <span>格式通過白名單校驗</span>
                        </>
                      ) : (
                        <>
                          <Warning size={12} weight="fill" />
                          <span>{validation.message}</span>
                        </>
                      )}
                    </span>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function ClubsView({ initialClubId, onNavigate }: ClubsViewProps) {
  const { user, openAuthModal, refreshUser } = useAuth();
  const { t, formatNumber } = useI18n();

  const [activeTab, setActiveTab] = useState<ClubMainTab>('square');
  const [selectedClubId, setSelectedClubId] = useState<string | null>(initialClubId ?? null);

  useEffect(() => {
    setSelectedClubId(initialClubId ?? null);
  }, [initialClubId]);

  // Tab 1: Club Square state
  const [searchQuery, setSearchQuery] = useState('');
  const [regionFilter, setRegionFilter] = useState<'ALL' | V5RegionCode>('ALL');
  const [recruitingOnly, setRecruitingOnly] = useState(false);
  const [clubsList, setClubsList] = useState<ClubSummaryItem[]>([]);
  const [squareLoading, setSquareLoading] = useState(true);
  const [squareError, setSquareError] = useState<string | null>(null);

  // Tab 2: My Clubs state
  const [myClubsData, setMyClubsData] = useState<MyClubsResponse | null>(null);
  const [myClubsLoading, setMyClubsLoading] = useState(false);
  const [myClubsError, setMyClubsError] = useState<string | null>(null);

  // Tab 3: Create Club form state
  const [createForm, setCreateForm] = useState({
    name: '',
    tag: '',
    region: 'HK' as V5RegionCode,
    city: 'Hong Kong',
    district: '旺角 Mong Kok',
    homeVenueName: '',
    bio: '',
    recruiting: true,
    recruitmentNote: '歡迎熱愛 Beyblade X 實戰切磋的陀螺手申請加入！',
  });
  const [createChannels, setCreateChannels] = useState<EditableSocialChannel[]>([
    makeEmptyChannel('WHATSAPP'),
  ]);
  const [creatingClub, setCreatingClub] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  // Selected Club Detail & Autonomy state
  const [clubDetail, setClubDetail] = useState<ClubDetailResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [actionBanner, setActionBanner] = useState<{
    tone: 'success' | 'error';
    text: string;
  } | null>(null);
  const [actionBusy, setActionBusy] = useState(false);

  // Detail sub-forms & modals
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [externalConfirm, setExternalConfirm] = useState<{
    platform: ClubSocialPlatform;
    label: string;
    url: string;
    hostname: string;
  } | null>(null);

  // Join Request modal/form
  const [showJoinModal, setShowJoinModal] = useState(false);
  const [joinMessage, setJoinMessage] = useState('');

  // New Announcement form
  const [annTitle, setAnnTitle] = useState('');
  const [annBody, setAnnBody] = useState('');
  const [annPinned, setAnnPinned] = useState(false);

  // Edit Club Drawer (Founder / Officer)
  const [showEditDrawer, setShowEditDrawer] = useState(false);
  const [editForm, setEditForm] = useState({
    district: '',
    homeVenueName: '',
    bio: '',
    recruiting: true,
    recruitmentNote: '',
  });
  const [editChannels, setEditChannels] = useState<EditableSocialChannel[]>([]);

  // Founder transfer confirmation
  const [transferTarget, setTransferTarget] = useState<{
    bladerId: string;
    displayName: string;
    handle: string;
  } | null>(null);

  // UGC Safety Report Modal
  const [showReportModal, setShowReportModal] = useState(false);
  const [reportReason, setReportReason] = useState('FRAUD_OR_SCAM');
  const [reportDetails, setReportDetails] = useState('');
  const [reportSubmittedId, setReportSubmittedId] = useState<string | null>(null);

  // Fetch Club Square
  const loadClubSquare = useCallback(async () => {
    setSquareLoading(true);
    setSquareError(null);
    try {
      const res = await v5Api.listClubs({
        q: searchQuery.trim() || undefined,
        region: regionFilter === 'ALL' ? undefined : regionFilter,
        recruiting: recruitingOnly ? true : undefined,
      });
      setClubsList(res.clubs);
    } catch (err) {
      setSquareError(err instanceof Error ? err.message : '讀取俱樂部廣場失敗');
    } finally {
      setSquareLoading(false);
    }
  }, [searchQuery, regionFilter, recruitingOnly]);

  // Fetch My Clubs
  const loadMyClubs = useCallback(async () => {
    if (!user) {
      setMyClubsData(null);
      return;
    }
    setMyClubsLoading(true);
    setMyClubsError(null);
    try {
      const res = await v5Api.getMyClubs();
      setMyClubsData(res);
    } catch (err) {
      setMyClubsError(err instanceof Error ? err.message : '讀取我的俱樂部失敗');
    } finally {
      setMyClubsLoading(false);
    }
  }, [user]);

  // Fetch Club Detail
  const loadClubDetail = useCallback(async (clubId: string) => {
    setDetailLoading(true);
    setDetailError(null);
    try {
      const res = await v5Api.getClubDetail(clubId);
      setClubDetail(res);
    } catch (err) {
      setDetailError(err instanceof Error ? err.message : '讀取俱樂部詳情失敗');
      setClubDetail(null);
    } finally {
      setDetailLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void loadClubSquare();
    }, 120);
    return () => clearTimeout(timer);
  }, [loadClubSquare, user?.bladerId]);

  useEffect(() => {
    if (activeTab === 'mine' && user) {
      void loadMyClubs();
    }
  }, [activeTab, user, loadMyClubs]);

  useEffect(() => {
    if (selectedClubId) {
      setActionBanner(null);
      setShowEditDrawer(false);
      void loadClubDetail(selectedClubId);
    } else {
      setClubDetail(null);
    }
  }, [selectedClubId, user?.bladerId, loadClubDetail]);

  const openClub = (clubId: string) => {
    setSelectedClubId(clubId);
    onNavigate(`/clubs/${clubId}`);
  };

  const closeClub = () => {
    setSelectedClubId(null);
    setClubDetail(null);
    setActionBanner(null);
    onNavigate('/clubs');
  };

  const handleCopyText = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const serializeChannels = (
    rows: EditableSocialChannel[],
  ): { ok: true; channels: ClubSocialChannel[] } | { ok: false; error: string } => {
    const nonEmpty = rows.filter((r) => r.value.trim().length > 0);
    const out: ClubSocialChannel[] = [];
    for (const row of nonEmpty) {
      const res = validateClubSocialChannel({
        platform: row.platform,
        kind: row.kind,
        label: row.label.trim() || undefined,
        value: row.value,
      });
      if (!res.ok) {
        return {
          ok: false,
          error: `${PLATFORM_META[row.platform].label} 頻道校驗失敗：${res.message}`,
        };
      }
      out.push({
        id: row.id,
        platform: row.platform,
        kind: row.kind,
        label: row.label.trim() || undefined,
        value: res.normalizedValue,
      });
    }
    return { ok: true, channels: out };
  };

  const handleCreateClub = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      openAuthModal({
        title: '登入以創辦俱樂部',
        subtitle: '驗證你的 Blader 身份即可創辦俱樂部、發布公告並審批新成員。',
      });
      return;
    }

    const name = createForm.name.trim();
    const cleanTag = createForm.tag
      .trim()
      .toUpperCase()
      .replace(/[^A-Z0-9]/g, '');
    if (name.length < 2) {
      setCreateError('請輸入至少 2 字元的俱樂部名稱。');
      return;
    }
    if (cleanTag.length < 2 || cleanTag.length > 5) {
      setCreateError('請輸入 2–5 碼英數大寫簡稱 TAG（例如 KLN / KTX / HKI）。');
      return;
    }

    const serialized = serializeChannels(createChannels);
    if (!serialized.ok) {
      setCreateError(serialized.error);
      return;
    }

    setCreatingClub(true);
    setCreateError(null);
    try {
      const created = await v5Api.createClub({
        name,
        tag: cleanTag,
        region: createForm.region,
        city: createForm.city.trim() || 'Hong Kong',
        district: createForm.district.trim() || '旺角 Mong Kok',
        homeVenueName: createForm.homeVenueName.trim() || null,
        bio: createForm.bio.trim(),
        recruiting: createForm.recruiting,
        recruitmentNote: createForm.recruitmentNote.trim(),
        socialChannels: serialized.channels,
      });
      await Promise.all([loadClubSquare(), loadMyClubs(), refreshUser()]);
      setCreateForm({
        name: '',
        tag: '',
        region: 'HK',
        city: 'Hong Kong',
        district: '旺角 Mong Kok',
        homeVenueName: '',
        bio: '',
        recruiting: true,
        recruitmentNote: '歡迎熱愛 Beyblade X 實戰切磋的陀螺手申請加入！',
      });
      setCreateChannels([makeEmptyChannel('WHATSAPP')]);
      openClub(created.club.clubId);
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : '創辦俱樂部失敗');
    } finally {
      setCreatingClub(false);
    }
  };

  const handleSetPrimaryClub = async (clubId: string) => {
    if (!user) {
      openAuthModal({ title: '登入以設定主俱樂部' });
      return;
    }
    setActionBusy(true);
    setActionBanner(null);
    try {
      await v5Api.setPrimaryClub(clubId);
      await Promise.all([
        loadMyClubs(),
        loadClubSquare(),
        refreshUser(),
        selectedClubId ? loadClubDetail(selectedClubId) : Promise.resolve(),
      ]);
      setActionBanner({
        tone: 'success',
        text: '已更新你的積分主俱樂部（Primary Club Lock 唯一綁定生效）。',
      });
    } catch (err) {
      setActionBanner({
        tone: 'error',
        text: err instanceof Error ? err.message : '設定主俱樂部失敗',
      });
    } finally {
      setActionBusy(false);
    }
  };

  const handleRequestJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clubDetail) return;
    if (!user) {
      openAuthModal({
        title: '登入以申請加入俱樂部',
        subtitle: `驗證 Blader 帳號後即可向 [${clubDetail.club.tag}] ${clubDetail.club.name} 送出入會申請。`,
      });
      return;
    }
    setActionBusy(true);
    setActionBanner(null);
    try {
      await v5Api.requestJoinClub(clubDetail.club.clubId, {
        message: joinMessage.trim() || undefined,
      });
      setShowJoinModal(false);
      setJoinMessage('');
      await Promise.all([loadClubDetail(clubDetail.club.clubId), loadMyClubs(), loadClubSquare()]);
      setActionBanner({
        tone: 'success',
        text: '入會申請已送出，等待俱樂部創辦人或幹事審批。',
      });
    } catch (err) {
      setActionBanner({
        tone: 'error',
        text: err instanceof Error ? err.message : '送出入會申請失敗',
      });
    } finally {
      setActionBusy(false);
    }
  };

  const handleReviewRequest = async (requestId: string, action: 'APPROVE' | 'REJECT') => {
    if (!clubDetail) return;
    setActionBusy(true);
    setActionBanner(null);
    try {
      await v5Api.reviewClubJoinRequest(clubDetail.club.clubId, requestId, action);
      await Promise.all([loadClubDetail(clubDetail.club.clubId), loadClubSquare()]);
      setActionBanner({
        tone: 'success',
        text: action === 'APPROVE' ? '已批准該成員加入俱樂部。' : '已婉拒該入會申請。',
      });
    } catch (err) {
      setActionBanner({
        tone: 'error',
        text: err instanceof Error ? err.message : '審批入會申請失敗',
      });
    } finally {
      setActionBusy(false);
    }
  };

  const handleCreateAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clubDetail || !annTitle.trim() || !annBody.trim()) return;
    setActionBusy(true);
    setActionBanner(null);
    try {
      await v5Api.createClubAnnouncement(clubDetail.club.clubId, {
        title: annTitle.trim(),
        body: annBody.trim(),
        pinned: annPinned,
      });
      setAnnTitle('');
      setAnnBody('');
      setAnnPinned(false);
      await Promise.all([loadClubDetail(clubDetail.club.clubId), loadClubSquare()]);
      setActionBanner({ tone: 'success', text: '俱樂部公告已發布。' });
    } catch (err) {
      setActionBanner({
        tone: 'error',
        text: err instanceof Error ? err.message : '發布公告失敗',
      });
    } finally {
      setActionBusy(false);
    }
  };

  const handleDeleteAnnouncement = async (annId: string) => {
    if (!clubDetail) return;
    setActionBusy(true);
    setActionBanner(null);
    try {
      await v5Api.deleteClubAnnouncement(clubDetail.club.clubId, annId);
      await Promise.all([loadClubDetail(clubDetail.club.clubId), loadClubSquare()]);
      setActionBanner({ tone: 'success', text: '公告已刪除。' });
    } catch (err) {
      setActionBanner({
        tone: 'error',
        text: err instanceof Error ? err.message : '刪除公告失敗',
      });
    } finally {
      setActionBusy(false);
    }
  };

  const handleReportAnnouncement = async (annId: string, blockAuthor: boolean) => {
    if (!clubDetail) return;
    if (!user) {
      openAuthModal({ returnTo: `/clubs/${clubDetail.club.clubId}` });
      return;
    }
    setActionBusy(true);
    setActionBanner(null);
    try {
      await v5Api.reportClubAnnouncement(clubDetail.club.clubId, annId, {
        reason: blockAuthor ? 'HARASSMENT_OR_HATE' : 'SPAM_OR_FAKE_EVENT',
        details: blockAuthor ? 'Author blocked by member' : 'Announcement flagged for moderation',
        blockAuthor,
      });
      await loadClubDetail(clubDetail.club.clubId);
      setActionBanner({
        tone: 'success',
        text: blockAuthor
          ? '已舉報並屏蔽該發布者，相關公告已從你的檢視中隱藏。'
          : '已收到你的內容舉報，我們將於 24 小時內覆核處理。',
      });
    } catch (err) {
      setActionBanner({
        tone: 'error',
        text: err instanceof Error ? err.message : '舉報提交失敗',
      });
    } finally {
      setActionBusy(false);
    }
  };

  const openEditDrawer = () => {
    if (!clubDetail) return;
    setEditForm({
      district: clubDetail.club.district,
      homeVenueName: clubDetail.club.homeVenueName ?? '',
      bio: clubDetail.club.bio,
      recruiting: clubDetail.club.recruiting,
      recruitmentNote: clubDetail.club.recruitmentNote,
    });
    setEditChannels(
      clubDetail.club.socialChannels.map((ch, idx) => ({
        localKey: ch.id ?? `existing-${idx}`,
        id: ch.id,
        platform: ch.platform,
        kind: ch.kind,
        label: ch.label ?? '',
        value: ch.value,
      })),
    );
    setShowEditDrawer(true);
  };

  const handleUpdateClub = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clubDetail) return;
    const serialized = serializeChannels(editChannels);
    if (!serialized.ok) {
      setActionBanner({ tone: 'error', text: serialized.error });
      return;
    }
    setActionBusy(true);
    setActionBanner(null);
    try {
      await v5Api.updateClub(clubDetail.club.clubId, {
        district: editForm.district.trim() || clubDetail.club.district,
        homeVenueName: editForm.homeVenueName.trim() || null,
        bio: editForm.bio.trim(),
        recruiting: editForm.recruiting,
        recruitmentNote: editForm.recruitmentNote.trim(),
        socialChannels: serialized.channels,
      });
      setShowEditDrawer(false);
      await Promise.all([loadClubDetail(clubDetail.club.clubId), loadClubSquare(), loadMyClubs()]);
      setActionBanner({ tone: 'success', text: '俱樂部資料、外鏈與招募設定已儲存。' });
    } catch (err) {
      setActionBanner({
        tone: 'error',
        text: err instanceof Error ? err.message : '更新俱樂部資料失敗',
      });
    } finally {
      setActionBusy(false);
    }
  };

  const handleConfirmTransferFounder = async () => {
    if (!clubDetail || !transferTarget) return;
    setActionBusy(true);
    setActionBanner(null);
    try {
      await v5Api.transferClubFounder(clubDetail.club.clubId, transferTarget.bladerId);
      const targetName = transferTarget.displayName;
      setTransferTarget(null);
      await Promise.all([loadClubDetail(clubDetail.club.clubId), loadMyClubs(), loadClubSquare()]);
      setActionBanner({
        tone: 'success',
        text: `已將創辦人身分轉讓予 ${targetName}，你的角色已更新為幹事 (OFFICER)。`,
      });
    } catch (err) {
      setActionBanner({
        tone: 'error',
        text: err instanceof Error ? err.message : '轉讓創辦人失敗',
      });
    } finally {
      setActionBusy(false);
    }
  };

  const handleLeaveClub = async () => {
    if (!clubDetail) return;
    setActionBusy(true);
    setActionBanner(null);
    try {
      await v5Api.leaveClub(clubDetail.club.clubId);
      await Promise.all([
        loadClubDetail(clubDetail.club.clubId),
        loadMyClubs(),
        loadClubSquare(),
        refreshUser(),
      ]);
      setActionBanner({ tone: 'success', text: '你已成功退出此俱樂部。' });
    } catch (err) {
      if (err instanceof V5ApiError && err.code === 'LAST_FOUNDER_TRANSFER_REQUIRED') {
        setActionBanner({
          tone: 'error',
          text: '退出受保護攔截（409 LAST_FOUNDER_TRANSFER_REQUIRED）：您是本俱樂部最後一位創辦人，請先於下方成員名單點選「轉讓創辦人」移交管理權限後，方可退出俱樂部。',
        });
      } else {
        setActionBanner({
          tone: 'error',
          text: err instanceof Error ? err.message : '退出俱樂部失敗',
        });
      }
    } finally {
      setActionBusy(false);
    }
  };

  const handleSubmitUgcReport = (e: React.FormEvent) => {
    e.preventDefault();
    const refId = `UGC-${Date.now().toString(36).toUpperCase().slice(-6)}`;
    setReportSubmittedId(refId);
  };

  const pendingJoinRequests = useMemo(
    () => (clubDetail?.joinRequests ?? []).filter((r) => r.status === 'PENDING'),
    [clubDetail],
  );

  // =========================================================================
  // CLUB DETAIL & SELF-GOVERNANCE PANEL
  // =========================================================================
  if (selectedClubId) {
    const club = clubDetail?.club;
    const isManager = clubDetail?.myRole ? canManageClub(clubDetail.myRole) : false;
    const isFounder = clubDetail?.myRole ? canTransferFounder(clubDetail.myRole) : false;

    return (
      <div className="mx-auto max-w-[1400px] px-4 py-8 sm:px-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={closeClub}
            className="inline-flex items-center gap-2 rounded-full border border-white/14 bg-[#05070B] px-4 py-2 text-xs font-bold text-[#F4F7FA] transition hover:border-[#00D4FF]/55 hover:text-[#00D4FF]"
          >
            <ArrowLeft size={14} weight="bold" />
            <span>{t('clubs.backToSquare')}</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('/leaderboard?tab=clubs')}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#FFB020]/40 bg-[#FFB020]/10 px-4 py-2 text-xs font-bold text-[#FFB020] transition hover:bg-[#FFB020]/20"
          >
            <Crown size={14} weight="fill" />
            <span>{t('clubs.viewAntiZergBtn')}</span>
          </button>
        </div>

        {detailLoading && (
          <div className="bezel-card rounded-3xl p-12 text-center font-mono-num text-xs text-[#00D4FF]">
            {t('clubs.detailLoading')}
          </div>
        )}

        {detailError && (
          <div className="rounded-2xl border border-[#FF3B5C]/45 bg-[#FF3B5C]/10 px-5 py-4 text-xs text-[#FF3B5C]">
            {detailError}
          </div>
        )}

        {actionBanner && (
          <div
            className={`flex items-start justify-between gap-3 rounded-2xl border px-4 py-3 text-xs font-semibold ${
              actionBanner.tone === 'success'
                ? 'border-[#10B981]/45 bg-[#10B981]/12 text-[#10B981]'
                : 'border-[#FF3B5C]/45 bg-[#FF3B5C]/12 text-[#FF3B5C]'
            }`}
          >
            <div className="flex items-start gap-2">
              {actionBanner.tone === 'success' ? (
                <CheckCircle size={16} weight="fill" className="mt-0.5 shrink-0" />
              ) : (
                <ShieldWarning size={16} weight="fill" className="mt-0.5 shrink-0" />
              )}
              <span className="leading-relaxed">{actionBanner.text}</span>
            </div>
            <button
              type="button"
              onClick={() => setActionBanner(null)}
              className="shrink-0 opacity-75 hover:opacity-100"
            >
              <X size={14} />
            </button>
          </div>
        )}

        {club && clubDetail && (
          <>
            {/* Club Hero Identity Header */}
            <div className="bezel-outer">
              <div className="bezel-inner p-6 sm:p-8 space-y-5">
                <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-num rounded-xl border border-[#00D4FF]/50 bg-[#00D4FF]/15 px-3 py-1 text-sm font-black text-[#00D4FF]">
                        [{club.tag}]
                      </span>
                      <span
                        className={`rounded-full border px-3 py-0.5 text-[11px] font-bold ${
                          club.recruiting
                            ? 'border-[#10B981]/45 bg-[#10B981]/14 text-[#10B981]'
                            : 'border-white/15 bg-white/6 text-[#8B97A8]'
                        }`}
                      >
                        {club.recruiting ? '公開招新中' : '暫停招新'}
                      </span>
                      {clubDetail.myRole && (
                        <span
                          className={`rounded-full border px-3 py-0.5 text-[11px] font-bold ${ROLE_META[clubDetail.myRole].className}`}
                        >
                          {ROLE_META[clubDetail.myRole].label}
                        </span>
                      )}
                      {clubDetail.myMembership?.isPrimaryClub && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-[#FFB020]/50 bg-[#FFB020]/15 px-3 py-0.5 text-[11px] font-bold text-[#FFB020]">
                          <Star size={12} weight="fill" />
                          <span>我的積分主俱樂部</span>
                        </span>
                      )}
                    </div>

                    <h1 className="font-display text-3xl font-extrabold tracking-tight text-[#F4F7FA]">
                      {club.name}
                    </h1>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#A6B4C8]">
                      <span className="inline-flex items-center gap-1">
                        <MapPin size={14} className="text-[#00D4FF]" />
                        <span>
                          {REGION_LABELS[club.region]} · {club.city} · {club.district}
                        </span>
                      </span>
                      {club.homeVenueName && (
                        <span className="text-[#8B97A8]">常駐據點：{club.homeVenueName}</span>
                      )}
                    </div>

                    {club.bio && (
                      <p className="max-w-3xl text-sm leading-relaxed text-[#A6B4C8]">{club.bio}</p>
                    )}
                  </div>

                  {/* Quick Metrics & Actions */}
                  <div className="flex flex-col gap-3 lg:items-end">
                    <div className="grid grid-cols-3 gap-2.5 font-mono-num">
                      <div className="rounded-2xl border border-white/10 bg-[#05070B] px-3.5 py-2.5 text-center">
                        <div className="text-lg font-black text-[#00D4FF]">
                          {club.weightedScore.toFixed(1)}
                        </div>
                        <div className="text-[10px] text-[#8B97A8]">{t('clubs.scoreLabel')}</div>
                      </div>
                      <div className="rounded-2xl border border-white/10 bg-[#05070B] px-3.5 py-2.5 text-center">
                        <div className="text-lg font-black text-[#FFB020]">
                          {club.clubRank ? `#${club.clubRank}` : '—'}
                        </div>
                        <div className="text-[10px] text-[#8B97A8]">{t('clubs.rankLabel')}</div>
                      </div>
                      <div className="rounded-2xl border border-white/10 bg-[#05070B] px-3.5 py-2.5 text-center">
                        <div className="text-lg font-black text-[#10B981]">
                          {formatNumber(club.memberCount)}
                        </div>
                        <div className="text-[10px] text-[#8B97A8]">
                          {t('clubs.membersLabel', { n: club.activeMembersCount })}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {isManager && (
                        <button
                          type="button"
                          onClick={openEditDrawer}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[#00D4FF]/50 bg-[#00D4FF]/12 px-4 py-2 text-xs font-bold text-[#00D4FF] transition hover:bg-[#00D4FF]/22"
                        >
                          <PencilSimple size={14} weight="bold" />
                          <span>編輯俱樂部資料 / 外鏈 / 招募</span>
                        </button>
                      )}

                      {clubDetail.myMembership && !clubDetail.myMembership.isPrimaryClub && (
                        <button
                          type="button"
                          disabled={actionBusy}
                          onClick={() => void handleSetPrimaryClub(club.clubId)}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[#FFB020]/50 bg-[#FFB020]/14 px-4 py-2 text-xs font-bold text-[#FFB020] transition hover:bg-[#FFB020]/22 disabled:opacity-50"
                        >
                          <Star size={14} weight="fill" />
                          <span>設為積分主俱樂部</span>
                        </button>
                      )}

                      {!clubDetail.myRole && !clubDetail.myPendingRequest && (
                        <button
                          type="button"
                          onClick={() => {
                            if (!user) {
                              openAuthModal({
                                title: '登入以申請加入俱樂部',
                                subtitle: `驗證身份後即可向 [${club.tag}] ${club.name} 提交入會申請。`,
                              });
                              return;
                            }
                            setShowJoinModal(true);
                          }}
                          className="inline-flex items-center gap-1.5 rounded-full bg-[#00D4FF] px-5 py-2 text-xs font-extrabold text-[#05070B] shadow-[0_8px_24px_rgba(0,212,255,0.28)] transition hover:bg-[#3CE0FF]"
                        >
                          <UserPlus size={15} weight="bold" />
                          <span>申請加入俱樂部</span>
                        </button>
                      )}

                      {!clubDetail.myRole && clubDetail.myPendingRequest && (
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-[#FFB020]/45 bg-[#FFB020]/12 px-4 py-2 text-xs font-bold text-[#FFB020]">
                          <CheckCircle size={14} weight="fill" />
                          <span>已提交入會申請 · 待審批</span>
                        </span>
                      )}

                      {clubDetail.myMembership && (
                        <button
                          type="button"
                          disabled={actionBusy}
                          onClick={() => void handleLeaveClub()}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[#FF3B5C]/45 bg-[#FF3B5C]/10 px-4 py-2 text-xs font-bold text-[#FF3B5C] transition hover:bg-[#FF3B5C]/20 disabled:opacity-50"
                        >
                          <SignOut size={14} weight="bold" />
                          <span>退出俱樂部</span>
                        </button>
                      )}
                    </div>
                  </div>
                </div>

                {/* Inline Edit Club Drawer (Founder / Officer) */}
                {showEditDrawer && isManager && (
                  <form
                    onSubmit={handleUpdateClub}
                    className="rounded-3xl border border-[#00D4FF]/40 bg-[#05070B] p-5 space-y-4"
                  >
                    <div className="flex items-center justify-between">
                      <h2 className="font-display text-base font-bold text-[#00D4FF]">
                        編輯俱樂部資料、外部群聊與招募設定
                      </h2>
                      <button
                        type="button"
                        onClick={() => setShowEditDrawer(false)}
                        className="rounded-full border border-white/12 p-1.5 text-[#8B97A8] hover:text-[#F4F7FA]"
                      >
                        <X size={14} />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <label className="text-xs font-semibold text-[#F4F7FA]">活動分區</label>
                        <input
                          value={editForm.district}
                          onChange={(e) => setEditForm((f) => ({ ...f, district: e.target.value }))}
                          className="w-full rounded-xl border border-white/14 bg-[#0B0F17] px-3 py-2 text-xs text-[#F4F7FA]"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs font-semibold text-[#F4F7FA]">
                          常駐道場 / 門店
                        </label>
                        <input
                          value={editForm.homeVenueName}
                          onChange={(e) =>
                            setEditForm((f) => ({ ...f, homeVenueName: e.target.value }))
                          }
                          className="w-full rounded-xl border border-white/14 bg-[#0B0F17] px-3 py-2 text-xs text-[#F4F7FA]"
                        />
                      </div>
                      <div className="sm:col-span-2 space-y-1">
                        <label className="text-xs font-semibold text-[#F4F7FA]">俱樂部簡介</label>
                        <textarea
                          rows={2}
                          value={editForm.bio}
                          onChange={(e) => setEditForm((f) => ({ ...f, bio: e.target.value }))}
                          className="w-full rounded-xl border border-white/14 bg-[#0B0F17] px-3 py-2 text-xs text-[#F4F7FA]"
                        />
                      </div>
                      <div className="sm:col-span-2 flex flex-wrap items-center gap-4">
                        <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-bold text-[#F4F7FA]">
                          <input
                            type="checkbox"
                            checked={editForm.recruiting}
                            onChange={(e) =>
                              setEditForm((f) => ({ ...f, recruiting: e.target.checked }))
                            }
                            className="accent-[#00D4FF]"
                          />
                          <span>開放對外公開招新</span>
                        </label>
                      </div>
                      <div className="sm:col-span-2 space-y-1">
                        <label className="text-xs font-semibold text-[#F4F7FA]">
                          招新要求說明
                        </label>
                        <input
                          value={editForm.recruitmentNote}
                          onChange={(e) =>
                            setEditForm((f) => ({ ...f, recruitmentNote: e.target.value }))
                          }
                          className="w-full rounded-xl border border-white/14 bg-[#0B0F17] px-3 py-2 text-xs text-[#F4F7FA]"
                        />
                      </div>
                    </div>

                    <SocialChannelEditor channels={editChannels} onChange={setEditChannels} />

                    <div className="flex items-center justify-end gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => setShowEditDrawer(false)}
                        className="rounded-full border border-white/14 px-4 py-2 text-xs text-[#A6B4C8]"
                      >
                        取消
                      </button>
                      <button
                        type="submit"
                        disabled={actionBusy}
                        className="rounded-full bg-[#00D4FF] px-5 py-2 text-xs font-extrabold text-[#05070B] hover:bg-[#3CE0FF] disabled:opacity-50"
                      >
                        {actionBusy ? '儲存中...' : '儲存俱樂部設定'}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>

            {/* 2-Column Club Autonomy Layout */}
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* LEFT COLUMN: External Social Channels + Announcements */}
              <div className="space-y-6 lg:col-span-7">
                {/* 1. External Social Channels */}
                <div className="bezel-card rounded-3xl p-6 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="flex items-center gap-2 font-display text-lg font-bold text-[#F4F7FA]">
                        <ChatCircleDots size={20} weight="fill" className="text-[#00D4FF]" />
                        <span>外部群聊入口區</span>
                      </h2>
                      <p className="mt-0.5 text-xs text-[#8B97A8]">
                        所有連結均經官方域名白名單校驗；點擊外部連結前將顯示安全域名確認提示。
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setReportSubmittedId(null);
                        setReportDetails('');
                        setShowReportModal(true);
                      }}
                      className="inline-flex items-center gap-1 rounded-full border border-white/12 bg-[#05070B] px-3 py-1.5 text-[11px] font-semibold text-[#8B97A8] transition hover:border-[#FF3B5C]/45 hover:text-[#FF3B5C]"
                    >
                      <Flag size={12} weight="bold" />
                      <span>檢舉違規外鏈/內容</span>
                    </button>
                  </div>

                  {club.socialChannels.length > 0 ? (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {club.socialChannels.map((ch, idx) => {
                        const meta = PLATFORM_META[ch.platform];
                        const copyId = `${club.clubId}-${ch.id ?? idx}`;
                        const isUrl = ch.kind === 'URL';
                        const hostname = isUrl ? extractHostnameSafe(ch.value) : null;
                        return (
                          <div
                            key={copyId}
                            className="flex flex-col justify-between gap-3 rounded-2xl border border-white/10 bg-[#05070B] p-4"
                          >
                            <div className="space-y-1.5">
                              <div className="flex items-center justify-between gap-2">
                                <span
                                  className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${meta.badgeClass}`}
                                >
                                  {meta.label}
                                </span>
                                <span className="font-mono-num text-[10px] text-[#6E7E94]">
                                  {isUrl ? '已核驗 HTTPS 域名' : '群組 / 聯絡 ID'}
                                </span>
                              </div>
                              <div className="text-sm font-bold text-[#F4F7FA]">
                                {ch.label || `${meta.label} 官方入口`}
                              </div>
                              <div className="truncate font-mono-num text-[11px] text-[#8B97A8]">
                                {isUrl ? hostname : ch.value}
                              </div>
                            </div>

                            {isUrl ? (
                              <button
                                type="button"
                                onClick={() =>
                                  setExternalConfirm({
                                    platform: ch.platform,
                                    label: ch.label || meta.label,
                                    url: ch.value,
                                    hostname: hostname ?? ch.value,
                                  })
                                }
                                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#00D4FF]/40 bg-[#00D4FF]/10 px-3 py-2 text-xs font-bold text-[#00D4FF] transition hover:bg-[#00D4FF]/20"
                              >
                                <ArrowSquareOut size={14} weight="bold" />
                                <span>安全前往外部群聊</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => void handleCopyText(copyId, ch.value)}
                                className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-[#10B981]/40 bg-[#10B981]/10 px-3 py-2 text-xs font-bold text-[#10B981] transition hover:bg-[#10B981]/20"
                              >
                                {copiedKey === copyId ? (
                                  <>
                                    <Check size={14} weight="bold" />
                                    <span>已複製 ID：{ch.value}</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy size={14} weight="bold" />
                                    <span>一鍵複製 ID</span>
                                  </>
                                )}
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="rounded-2xl border border-dashed border-white/12 bg-[#05070B] py-8 text-center text-xs text-[#6E7E94]">
                      此俱樂部尚未公開外部社群群聊連結。
                    </div>
                  )}
                </div>

                {/* 2. Club Announcements Board */}
                <div className="bezel-card rounded-3xl p-6 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="flex items-center gap-2 font-display text-lg font-bold text-[#F4F7FA]">
                      <Megaphone size={20} weight="fill" className="text-[#FFB020]" />
                      <span>俱樂部公告欄 ({clubDetail.announcements.length})</span>
                    </h2>
                  </div>

                  {isManager && (
                    <form
                      onSubmit={handleCreateAnnouncement}
                      className="rounded-2xl border border-[#00D4FF]/30 bg-[#05070B] p-4 space-y-3"
                    >
                      <div className="text-xs font-bold text-[#00D4FF]">發布新公告（創辦人 / 幹事權限）</div>
                      <input
                        required
                        value={annTitle}
                        onChange={(e) => setAnnTitle(e.target.value)}
                        placeholder="公告標題，例如：【本週五團練】信和 14/F 3on3 對戰集合"
                        className="w-full rounded-xl border border-white/14 bg-[#0B0F17] px-3 py-2 text-xs text-[#F4F7FA] focus:border-[#00D4FF] focus:outline-none"
                      />
                      <textarea
                        required
                        rows={3}
                        value={annBody}
                        onChange={(e) => setAnnBody(e.target.value)}
                        placeholder="輸入團練時間、場地、賽制或注意事項..."
                        className="w-full rounded-xl border border-white/14 bg-[#0B0F17] px-3 py-2 text-xs text-[#F4F7FA] focus:border-[#00D4FF] focus:outline-none"
                      />
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-[#A6B4C8]">
                          <input
                            type="checkbox"
                            checked={annPinned}
                            onChange={(e) => setAnnPinned(e.target.checked)}
                            className="accent-[#FFB020]"
                          />
                          <PushPin size={13} weight="fill" className="text-[#FFB020]" />
                          <span>置頂此公告</span>
                        </label>
                        <button
                          type="submit"
                          disabled={actionBusy}
                          className="rounded-full bg-[#00D4FF] px-4 py-1.5 text-xs font-extrabold text-[#05070B] hover:bg-[#3CE0FF] disabled:opacity-50"
                        >
                          發布公告
                        </button>
                      </div>
                    </form>
                  )}

                  <div className="space-y-3">
                    {clubDetail.announcements.map((ann) => (
                      <div
                        key={ann.announcementId}
                        className={`rounded-2xl border p-4 space-y-2 ${
                          ann.pinned
                            ? 'border-[#FFB020]/45 bg-[#FFB020]/8'
                            : 'border-white/10 bg-[#05070B]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex flex-wrap items-center gap-2">
                            {ann.pinned && (
                              <span className="inline-flex items-center gap-1 rounded-full border border-[#FFB020]/50 bg-[#FFB020]/16 px-2 py-0.5 text-[10px] font-bold text-[#FFB020]">
                                <PushPin size={11} weight="fill" />
                                <span>置頂</span>
                              </span>
                            )}
                            <h3 className="text-sm font-bold text-[#F4F7FA]">{ann.title}</h3>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {(!user || user.bladerId !== ann.authorBladerId) && (
                              <button
                                type="button"
                                disabled={actionBusy}
                                onClick={() => void handleReportAnnouncement(ann.announcementId, true)}
                                aria-label="舉報並屏蔽作者"
                                title="舉報並屏蔽作者"
                                className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-2 py-1 text-[10px] font-bold text-[#8B97A8] hover:border-[#FFB020]/50 hover:text-[#FFB020]"
                              >
                                <Flag size={11} />
                                <span>舉報/屏蔽</span>
                              </button>
                            )}
                            {isManager && (
                              <button
                                type="button"
                                disabled={actionBusy}
                                onClick={() => void handleDeleteAnnouncement(ann.announcementId)}
                                aria-label="刪除公告"
                                className="shrink-0 rounded-lg border border-white/10 p-1.5 text-[#8B97A8] hover:border-[#FF3B5C]/45 hover:text-[#FF3B5C]"
                              >
                                <Trash size={13} />
                              </button>
                            )}
                          </div>
                        </div>
                        <p className="text-xs leading-relaxed text-[#A6B4C8] whitespace-pre-line">
                          {ann.body}
                        </p>
                        <div className="font-mono-num text-[10px] text-[#6E7E94]">
                          發布者：{ann.authorDisplayName} · {formatDateShort(ann.createdAt)}
                        </div>
                      </div>
                    ))}

                    {clubDetail.announcements.length === 0 && (
                      <div className="rounded-2xl border border-dashed border-white/12 bg-[#05070B] py-8 text-center text-xs text-[#6E7E94]">
                        目前尚無俱樂部公告。
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* RIGHT COLUMN: Recruitment & Join Approval + Members & Governance */}
              <div className="space-y-6 lg:col-span-5">
                {/* 3. Recruitment Info & Pending Join Requests */}
                <div className="bezel-card rounded-3xl p-6 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-lg font-bold text-[#F4F7FA]">
                      對外招募與入會審批
                    </h2>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${
                        club.recruiting
                          ? 'border-[#10B981]/45 bg-[#10B981]/14 text-[#10B981]'
                          : 'border-white/15 bg-white/6 text-[#8B97A8]'
                      }`}
                    >
                      {club.recruiting ? '招募中' : '非招募期'}
                    </span>
                  </div>

                  <div className="rounded-2xl border border-white/10 bg-[#05070B] p-4 text-xs leading-relaxed text-[#A6B4C8]">
                    <div className="mb-1 font-bold text-[#F4F7FA]">招新條件說明</div>
                    <p>{club.recruitmentNote || '暫無特別限制，歡迎熱愛陀螺競技的玩家交流。'}</p>
                  </div>

                  {!clubDetail.myRole && (
                    <div className="pt-1">
                      {clubDetail.myPendingRequest ? (
                        <div className="rounded-2xl border border-[#FFB020]/40 bg-[#FFB020]/10 p-3.5 text-xs text-[#FFB020]">
                          <div className="font-bold">你的入會申請審批中</div>
                          {clubDetail.myPendingRequest.message && (
                            <p className="mt-1 text-[#A6B4C8]">
                              留言：「{clubDetail.myPendingRequest.message}」
                            </p>
                          )}
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            if (!user) {
                              openAuthModal({
                                title: '登入以申請加入俱樂部',
                                subtitle: `登入後即可向 [${club.tag}] ${club.name} 提交入會申請。`,
                              });
                              return;
                            }
                            setShowJoinModal(true);
                          }}
                          className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#00D4FF] py-2.5 text-xs font-extrabold text-[#05070B] hover:bg-[#3CE0FF]"
                        >
                          <UserPlus size={15} weight="bold" />
                          <span>立即申請加入 [{club.tag}]</span>
                        </button>
                      )}
                    </div>
                  )}

                  {/* Pending Join Requests Queue (Founder / Officer) */}
                  {isManager && (
                    <div className="space-y-3 border-t border-white/8 pt-4">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-extrabold text-[#FFB020]">
                          待審批入會申請 ({pendingJoinRequests.length})
                        </span>
                      </div>

                      {pendingJoinRequests.length > 0 ? (
                        <div className="space-y-2.5">
                          {pendingJoinRequests.map((req) => (
                            <div
                              key={req.requestId}
                              className="rounded-2xl border border-[#FFB020]/35 bg-[#05070B] p-3.5 space-y-2.5"
                            >
                              <div className="flex items-center justify-between gap-2">
                                <div>
                                  <button
                                    type="button"
                                    onClick={() => onNavigate(`/u/${req.handle}`)}
                                    className="text-xs font-bold text-[#F4F7FA] hover:text-[#00D4FF]"
                                  >
                                    {req.displayName}
                                  </button>
                                  <span className="ml-1.5 font-mono-num text-[11px] text-[#8B97A8]">
                                    @{req.handle}
                                  </span>
                                </div>
                                <span className="font-mono-num text-[10px] text-[#6E7E94]">
                                  {formatDateShort(req.createdAt)}
                                </span>
                              </div>
                              {req.message && (
                                <p className="text-xs text-[#A6B4C8]">「{req.message}」</p>
                              )}
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled={actionBusy}
                                  onClick={() => void handleReviewRequest(req.requestId, 'APPROVE')}
                                  className="flex-1 rounded-full bg-[#10B981] py-1.5 text-xs font-extrabold text-[#05070B] hover:opacity-90 disabled:opacity-50"
                                >
                                  批准加入
                                </button>
                                <button
                                  type="button"
                                  disabled={actionBusy}
                                  onClick={() => void handleReviewRequest(req.requestId, 'REJECT')}
                                  className="flex-1 rounded-full border border-[#FF3B5C]/45 bg-[#FF3B5C]/10 py-1.5 text-xs font-bold text-[#FF3B5C] hover:bg-[#FF3B5C]/20 disabled:opacity-50"
                                >
                                  拒絕
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      ) : (
                        <p className="rounded-2xl border border-dashed border-white/10 bg-[#05070B] py-5 text-center text-xs text-[#6E7E94]">
                          目前無待審批入會申請
                        </p>
                      )}
                    </div>
                  )}
                </div>

                {/* 4. Members & Founder Governance */}
                <div className="bezel-card rounded-3xl p-6 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="flex items-center gap-2 font-display text-lg font-bold text-[#F4F7FA]">
                      <UsersThree size={20} weight="fill" className="text-[#00D4FF]" />
                      <span>成員名單與創辦人治理 ({clubDetail.members.length})</span>
                    </h2>
                  </div>

                  <div className="max-h-[460px] space-y-2.5 overflow-y-auto pr-1">
                    {clubDetail.members.map((m) => {
                      const isSelf = user?.bladerId === m.bladerId;
                      return (
                        <div
                          key={m.membershipId}
                          className="rounded-2xl border border-white/10 bg-[#05070B] p-3.5 space-y-2"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => onNavigate(`/u/${m.handle}`)}
                                  className="truncate text-sm font-bold text-[#F4F7FA] hover:text-[#00D4FF]"
                                >
                                  {m.displayName}
                                </button>
                                <span
                                  className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${ROLE_META[m.role].className}`}
                                >
                                  {m.role === 'FOUNDER'
                                    ? '創辦人'
                                    : m.role === 'OFFICER'
                                      ? '幹事'
                                      : '會員'}
                                </span>
                                {m.isPrimaryClub && (
                                  <span className="inline-flex items-center gap-0.5 rounded-full border border-[#FFB020]/40 bg-[#FFB020]/12 px-2 py-0.5 text-[10px] font-bold text-[#FFB020]">
                                    <Star size={10} weight="fill" />
                                    <span>主俱樂部</span>
                                  </span>
                                )}
                              </div>
                              <div className="mt-0.5 font-mono-num text-[11px] text-[#6E7E94]">
                                @{m.handle} · {m.homeDistrict}
                              </div>
                            </div>
                            <div className="shrink-0 text-right font-mono-num">
                              <div className="text-sm font-extrabold text-[#00D4FF]">
                                {m.points} pts
                              </div>
                              <div className="text-[10px] text-[#8B97A8]">
                                近90天 {m.activeEventsLast90d} 場
                              </div>
                            </div>
                          </div>

                          {isFounder && !isSelf && (
                            <div className="flex justify-end border-t border-white/6 pt-2">
                              <button
                                type="button"
                                disabled={actionBusy}
                                onClick={() =>
                                  setTransferTarget({
                                    bladerId: m.bladerId,
                                    displayName: m.displayName,
                                    handle: m.handle,
                                  })
                                }
                                className="inline-flex items-center gap-1 rounded-full border border-[#FFB020]/45 bg-[#FFB020]/10 px-3 py-1 text-[11px] font-bold text-[#FFB020] transition hover:bg-[#FFB020]/20"
                              >
                                <ArrowsLeftRight size={12} weight="bold" />
                                <span>轉讓創辦人</span>
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </>
        )}

        {/* External Domain Safety Confirmation Modal */}
        {externalConfirm && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
            onClick={() => setExternalConfirm(null)}
          >
            <div
              className="bezel-outer w-full max-w-md"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="bezel-inner p-6 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-2 text-[#FFB020]">
                    <ShieldCheck size={22} weight="fill" />
                    <h3 className="font-display text-lg font-extrabold text-[#F4F7FA]">
                      即將前往外部社群連結
                    </h3>
                  </div>
                  <button
                    type="button"
                    onClick={() => setExternalConfirm(null)}
                    className="rounded-full border border-white/12 p-1.5 text-[#8B97A8]"
                  >
                    <X size={14} />
                  </button>
                </div>

                <div className="rounded-2xl border border-[#00D4FF]/35 bg-[#05070B] p-4 space-y-2 text-xs">
                  <div className="text-[#8B97A8]">目標頻道：{externalConfirm.label}</div>
                  <div className="font-mono-num text-sm font-bold text-[#00D4FF]">
                    核驗域名：{externalConfirm.hostname}
                  </div>
                  <div className="break-all font-mono-num text-[11px] text-[#6E7E94]">
                    {externalConfirm.url}
                  </div>
                </div>

                <p className="text-xs leading-relaxed text-[#A6B4C8]">
                  你將離開 Beyblade X Arena 並開啟第三方社群平台。本平台已驗證該連結屬官方白名單域名且非短網址，但請仍保持警覺，切勿於陌生群組隨意轉帳或洩露驗證碼。
                </p>

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setExternalConfirm(null)}
                    className="rounded-full border border-white/14 px-4 py-2 text-xs text-[#A6B4C8]"
                  >
                    返回取消
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const targetUrl = externalConfirm.url;
                      setExternalConfirm(null);
                      window.open(targetUrl, '_blank', 'noopener,noreferrer');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#00D4FF] px-5 py-2 text-xs font-extrabold text-[#05070B] hover:bg-[#3CE0FF]"
                  >
                    <ArrowSquareOut size={14} weight="bold" />
                    <span>確認前往外部連結</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Join Club Modal */}
        {showJoinModal && club && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
            onClick={() => setShowJoinModal(false)}
          >
            <div
              className="bezel-outer w-full max-w-md"
              onClick={(e) => e.stopPropagation()}
            >
              <form onSubmit={handleRequestJoin} className="bezel-inner p-6 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-display text-lg font-extrabold text-[#F4F7FA]">
                      申請加入 [{club.tag}] {club.name}
                    </h3>
                    <p className="mt-0.5 text-xs text-[#8B97A8]">
                      簡短介紹你的常駐活動分區或主力牌組，方便創辦人／幹事審批。
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowJoinModal(false)}
                    className="rounded-full border border-white/12 p-1.5 text-[#8B97A8]"
                  >
                    <X size={14} />
                  </button>
                </div>

                <textarea
                  rows={4}
                  value={joinMessage}
                  onChange={(e) => setJoinMessage(e.target.value)}
                  placeholder="例如：平時星期五晚都會到旺角信和練盤，主力 3on3 攻防平衡陣！"
                  className="w-full rounded-2xl border border-white/14 bg-[#05070B] p-3.5 text-xs text-[#F4F7FA] focus:border-[#00D4FF] focus:outline-none"
                />

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setShowJoinModal(false)}
                    className="rounded-full border border-white/14 px-4 py-2 text-xs text-[#A6B4C8]"
                  >
                    取消
                  </button>
                  <button
                    type="submit"
                    disabled={actionBusy}
                    className="rounded-full bg-[#00D4FF] px-5 py-2 text-xs font-extrabold text-[#05070B] hover:bg-[#3CE0FF] disabled:opacity-50"
                  >
                    {actionBusy ? '提交中...' : '送出入會申請'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Transfer Founder Confirmation Modal */}
        {transferTarget && club && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
            onClick={() => setTransferTarget(null)}
          >
            <div
              className="bezel-outer w-full max-w-md"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="bezel-inner p-6 space-y-4">
                <div className="flex items-center gap-2 text-[#FFB020]">
                  <Crown size={20} weight="fill" />
                  <h3 className="font-display text-lg font-extrabold text-[#F4F7FA]">
                    確認轉讓俱樂部創辦人權限
                  </h3>
                </div>
                <p className="text-xs leading-relaxed text-[#A6B4C8]">
                  你即將把 <strong className="text-[#F4F7FA]">[{club.tag}] {club.name}</strong> 的創辦人（FOUNDER）權限轉讓予{' '}
                  <strong className="text-[#00D4FF]">
                    {transferTarget.displayName} (@{transferTarget.handle})
                  </strong>
                  。轉讓完成後，你將轉為幹事（OFFICER），並可依需要自由退出俱樂部。
                </p>
                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setTransferTarget(null)}
                    className="rounded-full border border-white/14 px-4 py-2 text-xs text-[#A6B4C8]"
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => void handleConfirmTransferFounder()}
                    className="rounded-full bg-[#FFB020] px-5 py-2 text-xs font-extrabold text-[#05070B] hover:opacity-90 disabled:opacity-50"
                  >
                    {actionBusy ? '轉讓中...' : '確認轉讓創辦人'}
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* UGC Safety Report Modal */}
        {showReportModal && club && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-md"
            onClick={() => setShowReportModal(false)}
          >
            <div
              className="bezel-outer w-full max-w-md"
              onClick={(e) => e.stopPropagation()}
            >
              <form onSubmit={handleSubmitUgcReport} className="bezel-inner p-6 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h3 className="font-display text-lg font-extrabold text-[#F4F7FA]">
                      檢舉違規外鏈 / 俱樂部內容
                    </h3>
                    <p className="mt-0.5 text-xs text-[#8B97A8]">
                      對象：[{club.tag}] {club.name}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowReportModal(false)}
                    className="rounded-full border border-white/12 p-1.5 text-[#8B97A8]"
                  >
                    <X size={14} />
                  </button>
                </div>

                {reportSubmittedId ? (
                  <div className="space-y-4">
                    <div className="rounded-2xl border border-[#10B981]/45 bg-[#10B981]/12 p-4 text-xs text-[#10B981] space-y-1">
                      <div className="font-bold">已收到你的社群安全檢舉</div>
                      <div className="font-mono-num">案件編號：{reportSubmittedId}</div>
                      <p className="text-[#A6B4C8]">
                        審核團隊將於 24 小時內覆核該俱樂部之外部群聊連結與公開內容。
                      </p>
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => setShowReportModal(false)}
                        className="rounded-full bg-[#00D4FF] px-5 py-2 text-xs font-extrabold text-[#05070B]"
                      >
                        完成
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-[#F4F7FA]">檢舉原因</label>
                      <select
                        value={reportReason}
                        onChange={(e) => setReportReason(e.target.value)}
                        className="w-full rounded-xl border border-white/14 bg-[#05070B] px-3 py-2 text-xs text-[#F4F7FA]"
                      >
                        <option value="FRAUD_OR_SCAM">疑似詐騙、收費陷阱或釣魚外鏈</option>
                        <option value="SPAM_OR_FAKE_EVENT">垃圾廣告或虛假俱樂部</option>
                        <option value="HARASSMENT_OR_HATE">騷擾、人身攻擊或仇恨言論</option>
                        <option value="ILLEGAL_CONTENT">其他違反社群守則或違法內容</option>
                      </select>
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-semibold text-[#F4F7FA]">補充說明（選填）</label>
                      <textarea
                        rows={3}
                        value={reportDetails}
                        onChange={(e) => setReportDetails(e.target.value)}
                        placeholder="請提供問題連結或具體情況..."
                        className="w-full rounded-xl border border-white/14 bg-[#05070B] p-3 text-xs text-[#F4F7FA]"
                      />
                    </div>
                    <div className="flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowReportModal(false)}
                        className="rounded-full border border-white/14 px-4 py-2 text-xs text-[#A6B4C8]"
                      >
                        取消
                      </button>
                      <button
                        type="submit"
                        className="rounded-full bg-[#FF3B5C] px-5 py-2 text-xs font-extrabold text-white"
                      >
                        送出檢舉
                      </button>
                    </div>
                  </>
                )}
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  // =========================================================================
  // MAIN 3-TAB CLUBS HUB (Square / My Clubs / Create Club)
  // =========================================================================
  return (
    <div className="mx-auto max-w-[1400px] px-4 py-8 sm:px-8 space-y-6">
      {/* Header & 3 Top Tabs */}
      <div className="bezel-outer">
        <div className="bezel-inner p-6 sm:p-8 space-y-5">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full border border-[#00D4FF]/35 bg-[#00D4FF]/10 px-3 py-1 text-[11px] font-bold text-[#00D4FF]">
                <UsersThree size={14} weight="fill" />
                <span>BEYBLADE X COMMUNITY CLUBS &amp; AUTONOMY</span>
              </div>
              <h1 className="font-display mt-3 text-3xl font-extrabold tracking-tight text-[#F4F7FA] sm:text-4xl">
                {t('clubs.title')}
              </h1>
              <p className="mt-1.5 max-w-2xl text-sm text-[#A6B4C8]">
                {t('clubs.sub')}
              </p>
            </div>

            <button
              type="button"
              onClick={() => onNavigate('/leaderboard?tab=clubs')}
              className="inline-flex items-center gap-1.5 self-start lg:self-auto rounded-full border border-[#FFB020]/45 bg-[#FFB020]/12 px-4 py-2 text-xs font-bold text-[#FFB020] transition hover:bg-[#FFB020]/22"
            >
              <Crown size={15} weight="fill" />
              <span>{t('clubs.clubRanksBtn')}</span>
            </button>
          </div>

          {/* 3 Main Tabs */}
          <div className="flex flex-wrap gap-2 border-t border-white/8 pt-4">
            <button
              type="button"
              onClick={() => setActiveTab('square')}
              className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-extrabold transition ${
                activeTab === 'square'
                  ? 'border-[#00D4FF] bg-[#00D4FF] text-[#05070B] shadow-[0_6px_18px_rgba(0,212,255,0.28)]'
                  : 'border-white/12 bg-[#05070B] text-[#A6B4C8] hover:border-[#00D4FF]/50 hover:text-[#F4F7FA]'
              }`}
            >
              <UsersThree size={15} weight={activeTab === 'square' ? 'fill' : 'bold'} />
              <span>{t('clubs.tabSquare')}</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('mine')}
              className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-extrabold transition ${
                activeTab === 'mine'
                  ? 'border-[#00D4FF] bg-[#00D4FF] text-[#05070B] shadow-[0_6px_18px_rgba(0,212,255,0.28)]'
                  : 'border-white/12 bg-[#05070B] text-[#A6B4C8] hover:border-[#00D4FF]/50 hover:text-[#F4F7FA]'
              }`}
            >
              <Star size={15} weight={activeTab === 'mine' ? 'fill' : 'bold'} />
              <span>{t('clubs.tabMine')}</span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('create')}
              className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-extrabold transition ${
                activeTab === 'create'
                  ? 'border-[#10B981] bg-[#10B981] text-[#05070B] shadow-[0_6px_18px_rgba(16,185,129,0.28)]'
                  : 'border-white/12 bg-[#05070B] text-[#A6B4C8] hover:border-[#10B981]/50 hover:text-[#F4F7FA]'
              }`}
            >
              <PlusCircle size={15} weight={activeTab === 'create' ? 'fill' : 'bold'} />
              <span>{t('clubs.tabCreate')}</span>
            </button>
          </div>
        </div>
      </div>

      {actionBanner && (
        <div
          className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-xs font-semibold ${
            actionBanner.tone === 'success'
              ? 'border-[#10B981]/45 bg-[#10B981]/12 text-[#10B981]'
              : 'border-[#FF3B5C]/45 bg-[#FF3B5C]/12 text-[#FF3B5C]'
          }`}
        >
          <span>{actionBanner.text}</span>
          <button type="button" onClick={() => setActionBanner(null)}>
            <X size={14} />
          </button>
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 1: CLUB SQUARE                                                    */}
      {/* ===================================================================== */}
      {activeTab === 'square' && (
        <div className="space-y-5">
          {/* Search + Region + Recruiting Toggle */}
          <div className="bezel-card rounded-3xl p-5 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-1.5">
                {REGION_PILLS.map((pill) => (
                  <button
                    key={pill.id}
                    type="button"
                    onClick={() => setRegionFilter(pill.id)}
                    className={`rounded-full border px-3.5 py-1.5 text-xs font-bold transition ${
                      regionFilter === pill.id
                        ? 'border-[#00D4FF] bg-[#00D4FF] text-[#05070B]'
                        : 'border-white/12 bg-[#05070B] text-[#A6B4C8] hover:border-[#00D4FF]/50 hover:text-[#F4F7FA]'
                    }`}
                  >
                    {pill.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-white/12 bg-[#05070B] px-3.5 py-1.5 text-xs font-semibold text-[#F4F7FA]">
                  <input
                    type="checkbox"
                    checked={recruitingOnly}
                    onChange={(e) => setRecruitingOnly(e.target.checked)}
                    className="accent-[#10B981]"
                  />
                  <span>{t('clubs.recruitingOnly')}</span>
                </label>

                <div className="relative flex-1 sm:w-64 sm:flex-none">
                  <MagnifyingGlass
                    size={14}
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#6E7E94]"
                  />
                  <input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={t('clubs.searchPlaceholder')}
                    className="w-full rounded-full border border-white/14 bg-[#05070B] py-2 pl-9 pr-4 text-xs text-[#F4F7FA] placeholder:text-[#6E7E94] focus:border-[#00D4FF] focus:outline-none"
                  />
                </div>
              </div>
            </div>
          </div>

          {squareError && (
            <div className="rounded-2xl border border-[#FF3B5C]/45 bg-[#FF3B5C]/10 px-4 py-3 text-xs text-[#FF3B5C]">
              {squareError}
            </div>
          )}

          {squareLoading ? (
            <div className="bezel-card rounded-3xl py-12 text-center font-mono-num text-xs text-[#00D4FF]">
              {t('clubs.loadingSquare')}
            </div>
          ) : clubsList.length === 0 ? (
            <div className="bezel-card rounded-3xl py-14 text-center space-y-3">
              <p className="text-sm font-bold text-[#F4F7FA]">{t('clubs.emptySquare')}</p>
              <button
                type="button"
                onClick={() => setActiveTab('create')}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#00D4FF] px-5 py-2 text-xs font-extrabold text-[#05070B]"
              >
                <PlusCircle size={15} weight="fill" />
                <span>{t('clubs.createNowBtn')}</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
              {clubsList.map((club) => (
                <div
                  key={club.clubId}
                  className="bezel-card flex flex-col justify-between gap-4 rounded-3xl p-5 transition hover:-translate-y-0.5 hover:border-[#00D4FF]/40"
                >
                  <div className="space-y-3">
                    {/* Top badges */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono-num rounded-lg border border-[#00D4FF]/45 bg-[#00D4FF]/14 px-2 py-0.5 text-xs font-black text-[#00D4FF]">
                          [{club.tag}]
                        </span>
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${
                            club.recruiting
                              ? 'border-[#10B981]/45 bg-[#10B981]/14 text-[#10B981]'
                              : 'border-white/14 bg-white/5 text-[#8B97A8]'
                          }`}
                        >
                          {club.recruiting ? t('clubs.recruitingOpen') : t('clubs.recruitingClosed')}
                        </span>
                      </div>
                      <span className="font-mono-num text-xs font-bold text-[#FFB020]">
                        {club.clubRank ? `#${club.clubRank} · ` : ''}
                        {club.weightedScore.toFixed(1)} pts
                      </span>
                    </div>

                    {/* Club Name & Location */}
                    <div>
                      <h2 className="font-display text-xl font-extrabold text-[#F4F7FA]">
                        {club.name}
                      </h2>
                      <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-[#8B97A8]">
                        <span>{REGION_LABELS[club.region]}</span>
                        <span>·</span>
                        <span>{club.district}</span>
                        <span>·</span>
                        <span className="font-mono-num text-[#A6B4C8]">
                          {t('clubs.membersCount', { n: club.memberCount })}
                        </span>
                      </div>
                    </div>

                    {/* Recruitment requirement summary */}
                    <p className="line-clamp-2 text-xs leading-relaxed text-[#A6B4C8]">
                      {club.recruitmentNote || club.bio}
                    </p>

                    {/* Social Channel Badges */}
                    {club.socialChannels.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {club.socialChannels.map((ch, idx) => (
                          <span
                            key={`${club.clubId}-ch-${idx}`}
                            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${PLATFORM_META[ch.platform].badgeClass}`}
                          >
                            <LinkSimple size={10} weight="bold" />
                            <span>{PLATFORM_META[ch.platform].short}</span>
                          </span>
                        ))}
                      </div>
                    )}

                    {/* Latest Pinned Announcement Preview */}
                    {club.latestPinnedAnnouncement && (
                      <div className="rounded-2xl border border-white/8 bg-[#05070B] px-3.5 py-2.5 text-[11px]">
                        <div className="flex items-center gap-1.5 font-bold text-[#FFB020]">
                          <PushPin size={12} weight="fill" />
                          <span className="truncate">{club.latestPinnedAnnouncement.title}</span>
                        </div>
                        <p className="mt-1 line-clamp-2 text-[#8B97A8]">
                          {club.latestPinnedAnnouncement.body}
                        </p>
                      </div>
                    )}
                  </div>

                  {/* Card Footer Action */}
                  <div className="flex items-center justify-between gap-2 border-t border-white/8 pt-3.5">
                    {club.myRole ? (
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${ROLE_META[club.myRole].className}`}
                      >
                        已加入 · {club.myRole === 'FOUNDER' ? '創辦人' : club.myRole === 'OFFICER' ? '幹事' : '會員'}
                      </span>
                    ) : club.myJoinRequestStatus === 'PENDING' ? (
                      <span className="rounded-full border border-[#FFB020]/40 bg-[#FFB020]/12 px-2.5 py-0.5 text-[10px] font-bold text-[#FFB020]">
                        申請審批中
                      </span>
                    ) : (
                      <span className="text-[11px] text-[#6E7E94]">支援自治公告與外鏈群聊</span>
                    )}

                    <button
                      type="button"
                      onClick={() => openClub(club.clubId)}
                      className="rounded-full bg-[#00D4FF] px-4 py-1.5 text-xs font-extrabold text-[#05070B] transition hover:bg-[#3CE0FF]"
                    >
                      {t('clubs.viewDetailJoin')}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 2: MY CLUBS                                                       */}
      {/* ===================================================================== */}
      {activeTab === 'mine' && (
        <div className="space-y-6">
          {!user ? (
            <div className="bezel-card rounded-3xl p-10 text-center space-y-4">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-[#00D4FF]/40 bg-[#00D4FF]/12 text-[#00D4FF]">
                <SignIn size={24} weight="bold" />
              </div>
              <div className="space-y-1">
                <h2 className="font-display text-xl font-extrabold text-[#F4F7FA]">
                  {t('clubs.loggedOutTitle')}
                </h2>
                <p className="mx-auto max-w-md text-xs leading-relaxed text-[#A6B4C8]">
                  {t('clubs.loggedOutSub')}
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  openAuthModal({
                    title: t('clubs.loggedOutTitle'),
                    subtitle: t('clubs.loggedOutSub'),
                  })
                }
                className="inline-flex items-center gap-2 rounded-full bg-[#00D4FF] px-6 py-2.5 text-xs font-extrabold text-[#05070B] hover:bg-[#3CE0FF]"
              >
                <SignIn size={15} weight="bold" />
                <span>{t('clubs.loginNowBtn')}</span>
              </button>
            </div>
          ) : (
            <>
              {myClubsError && (
                <div className="rounded-2xl border border-[#FF3B5C]/45 bg-[#FF3B5C]/10 px-4 py-3 text-xs text-[#FF3B5C]">
                  {myClubsError}
                </div>
              )}

              {myClubsLoading ? (
                <div className="bezel-card rounded-3xl py-12 text-center font-mono-num text-xs text-[#00D4FF]">
                  {t('common.loading')}
                </div>
              ) : (
                <>
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="font-display text-lg font-bold text-[#F4F7FA]">
                        {t('clubs.myClubsTitle', { n: myClubsData?.myClubs.length ?? 0 })}
                      </h2>
                      <span className="text-xs text-[#8B97A8]">
                        {t('clubs.primaryLockHint')}
                      </span>
                    </div>

                    {myClubsData && myClubsData.myClubs.length > 0 ? (
                      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                        {myClubsData.myClubs.map((club) => (
                          <div
                            key={club.clubId}
                            className={`bezel-card rounded-3xl p-5 space-y-4 ${
                              club.myIsPrimaryClub ? 'border-[#FFB020]/55' : ''
                            }`}
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="font-mono-num rounded-lg border border-[#00D4FF]/45 bg-[#00D4FF]/14 px-2 py-0.5 text-xs font-black text-[#00D4FF]">
                                    [{club.tag}]
                                  </span>
                                  {club.myRole && (
                                    <span
                                      className={`rounded-full border px-2.5 py-0.5 text-[10px] font-bold ${ROLE_META[club.myRole].className}`}
                                    >
                                      {ROLE_META[club.myRole].label}
                                    </span>
                                  )}
                                  {club.myIsPrimaryClub && (
                                    <span className="inline-flex items-center gap-1 rounded-full border border-[#FFB020]/50 bg-[#FFB020]/16 px-2.5 py-0.5 text-[10px] font-bold text-[#FFB020]">
                                      <Star size={11} weight="fill" />
                                      <span>主俱樂部</span>
                                    </span>
                                  )}
                                </div>
                                <h3 className="mt-2 font-display text-xl font-extrabold text-[#F4F7FA]">
                                  {club.name}
                                </h3>
                                <div className="mt-0.5 text-xs text-[#8B97A8]">
                                  {REGION_LABELS[club.region]} · {club.district} · {club.memberCount}{' '}
                                  名成員
                                </div>
                              </div>

                              <div className="text-right font-mono-num">
                                <div className="text-xl font-black text-[#00D4FF]">
                                  {club.weightedScore.toFixed(1)}
                                </div>
                                <div className="text-[10px] text-[#8B97A8]">加權分</div>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/8 pt-3.5">
                              {!club.myIsPrimaryClub ? (
                                <button
                                  type="button"
                                  disabled={actionBusy}
                                  onClick={() => void handleSetPrimaryClub(club.clubId)}
                                  className="inline-flex items-center gap-1.5 rounded-full border border-[#FFB020]/50 bg-[#FFB020]/12 px-3.5 py-1.5 text-xs font-bold text-[#FFB020] hover:bg-[#FFB020]/22 disabled:opacity-50"
                                >
                                  <Star size={13} weight="fill" />
                                  <span>設為積分主俱樂部</span>
                                </button>
                              ) : (
                                <span className="text-xs font-semibold text-[#10B981]">
                                  目前積分歸屬此俱樂部
                                </span>
                              )}

                              <button
                                type="button"
                                onClick={() => openClub(club.clubId)}
                                className="rounded-full bg-[#00D4FF] px-4 py-1.5 text-xs font-extrabold text-[#05070B] hover:bg-[#3CE0FF]"
                              >
                                進入自治面板 →
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div className="bezel-card rounded-3xl py-10 text-center space-y-3">
                        <p className="text-xs text-[#8B97A8]">你尚未加入任何俱樂部。</p>
                        <div className="flex justify-center gap-2">
                          <button
                            type="button"
                            onClick={() => setActiveTab('square')}
                            className="rounded-full border border-[#00D4FF]/45 bg-[#00D4FF]/12 px-4 py-2 text-xs font-bold text-[#00D4FF]"
                          >
                            瀏覽俱樂部廣場
                          </button>
                          <button
                            type="button"
                            onClick={() => setActiveTab('create')}
                            className="rounded-full bg-[#00D4FF] px-4 py-2 text-xs font-extrabold text-[#05070B]"
                          >
                            創辦新俱樂部
                          </button>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* My Pending Join Requests */}
                  {myClubsData && myClubsData.pendingRequests.length > 0 && (
                    <div className="bezel-card rounded-3xl p-6 space-y-3">
                      <h3 className="font-display text-base font-bold text-[#FFB020]">
                        我提交的待審批入會申請 ({myClubsData.pendingRequests.length})
                      </h3>
                      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                        {myClubsData.pendingRequests.map((req) => (
                          <div
                            key={req.requestId}
                            className="flex items-center justify-between gap-3 rounded-2xl border border-[#FFB020]/30 bg-[#05070B] p-4"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="font-mono-num text-xs font-black text-[#00D4FF]">
                                  [{req.clubTag}]
                                </span>
                                <span className="truncate text-sm font-bold text-[#F4F7FA]">
                                  {req.clubName}
                                </span>
                              </div>
                              {req.message && (
                                <p className="mt-1 truncate text-xs text-[#8B97A8]">
                                  留言：{req.message}
                                </p>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => openClub(req.clubId)}
                              className="shrink-0 rounded-full border border-white/14 px-3 py-1 text-[11px] font-bold text-[#A6B4C8] hover:text-[#F4F7FA]"
                            >
                              查看
                            </button>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </div>
      )}

      {/* ===================================================================== */}
      {/* TAB 3: CREATE CLUB                                                    */}
      {/* ===================================================================== */}
      {activeTab === 'create' && (
        <div className="bezel-outer">
          <form onSubmit={handleCreateClub} className="bezel-inner p-6 sm:p-8 space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-2xl font-extrabold text-[#F4F7FA]">
                  創辦你的 Beyblade X 俱樂部
                </h2>
                <p className="mt-1 text-xs text-[#A6B4C8]">
                  免費建立俱樂部專頁，擁有公告欄、入會審批隊列與安全白名單外部群聊入口。創辦完成將自動進入俱樂部自治面板。
                </p>
              </div>
              {!user && (
                <button
                  type="button"
                  onClick={() =>
                    openAuthModal({
                      title: '登入以創辦俱樂部',
                      subtitle: '驗證你的 Blader 身份後即可完成建團。',
                    })
                  }
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#00D4FF]/50 bg-[#00D4FF]/12 px-4 py-2 text-xs font-bold text-[#00D4FF]"
                >
                  <SignIn size={14} weight="bold" />
                  <span>先登入帳號</span>
                </button>
              )}
            </div>

            {createError && (
              <div className="rounded-2xl border border-[#FF3B5C]/45 bg-[#FF3B5C]/12 px-4 py-3 text-xs text-[#FF3B5C]">
                {createError}
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div className="space-y-1.5 sm:col-span-2">
                <label className="text-xs font-semibold text-[#F4F7FA]">俱樂部名稱 *</label>
                <input
                  required
                  value={createForm.name}
                  onChange={(e) => setCreateForm((f) => ({ ...f, name: e.target.value }))}
                  placeholder="例如：尖沙咀極速陀螺社"
                  className="w-full rounded-xl border border-white/14 bg-[#05070B] px-3.5 py-2.5 text-xs text-[#F4F7FA] focus:border-[#00D4FF] focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#F4F7FA]">
                  簡稱 TAG（2–5 碼英數）*
                </label>
                <input
                  required
                  maxLength={5}
                  value={createForm.tag}
                  onChange={(e) =>
                    setCreateForm((f) => ({
                      ...f,
                      tag: e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''),
                    }))
                  }
                  placeholder="TST"
                  className="font-mono-num w-full rounded-xl border border-white/14 bg-[#05070B] px-3.5 py-2.5 text-xs font-bold uppercase text-[#00D4FF] focus:border-[#00D4FF] focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#F4F7FA]">地區 *</label>
                <select
                  value={createForm.region}
                  onChange={(e) =>
                    setCreateForm((f) => ({ ...f, region: e.target.value as V5RegionCode }))
                  }
                  className="w-full rounded-xl border border-white/14 bg-[#05070B] px-3.5 py-2.5 text-xs text-[#F4F7FA]"
                >
                  {(['HK', 'TW', 'JP', 'SEA', 'CN'] as V5RegionCode[]).map((r) => (
                    <option key={r} value={r}>
                      {REGION_LABELS[r]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#F4F7FA]">城市 *</label>
                <input
                  required
                  value={createForm.city}
                  onChange={(e) => setCreateForm((f) => ({ ...f, city: e.target.value }))}
                  placeholder="Hong Kong / Taipei / Tokyo"
                  className="w-full rounded-xl border border-white/14 bg-[#05070B] px-3.5 py-2.5 text-xs text-[#F4F7FA]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-[#F4F7FA]">分區 / 商圈 *</label>
                <input
                  required
                  value={createForm.district}
                  onChange={(e) => setCreateForm((f) => ({ ...f, district: e.target.value }))}
                  placeholder="例如：旺角 Mong Kok"
                  className="w-full rounded-xl border border-white/14 bg-[#05070B] px-3.5 py-2.5 text-xs text-[#F4F7FA]"
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2 lg:col-span-3">
                <label className="text-xs font-semibold text-[#F4F7FA]">
                  常駐道場 / 門店名稱（選填）
                </label>
                <input
                  value={createForm.homeVenueName}
                  onChange={(e) => setCreateForm((f) => ({ ...f, homeVenueName: e.target.value }))}
                  placeholder="例如：旺角信和中心 14/F BeyLab"
                  className="w-full rounded-xl border border-white/14 bg-[#05070B] px-3.5 py-2.5 text-xs text-[#F4F7FA]"
                />
              </div>

              <div className="space-y-1.5 sm:col-span-2 lg:col-span-3">
                <label className="text-xs font-semibold text-[#F4F7FA]">俱樂部簡介</label>
                <textarea
                  rows={3}
                  value={createForm.bio}
                  onChange={(e) => setCreateForm((f) => ({ ...f, bio: e.target.value }))}
                  placeholder="介紹俱樂部的團練頻率、主打賽制（3on3 / CX / 單循環）與社群氛圍..."
                  className="w-full rounded-xl border border-white/14 bg-[#05070B] p-3.5 text-xs text-[#F4F7FA] focus:border-[#00D4FF] focus:outline-none"
                />
              </div>

              <div className="sm:col-span-2 lg:col-span-3 rounded-2xl border border-white/10 bg-[#05070B] p-4 space-y-3">
                <label className="inline-flex cursor-pointer items-center gap-2.5 text-xs font-bold text-[#F4F7FA]">
                  <input
                    type="checkbox"
                    checked={createForm.recruiting}
                    onChange={(e) =>
                      setCreateForm((f) => ({ ...f, recruiting: e.target.checked }))
                    }
                    className="accent-[#10B981]"
                  />
                  <span>立即於「俱樂部廣場」開啟公開招新</span>
                </label>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-[#A6B4C8]">招新條件說明</label>
                  <input
                    value={createForm.recruitmentNote}
                    onChange={(e) =>
                      setCreateForm((f) => ({ ...f, recruitmentNote: e.target.value }))
                    }
                    placeholder="例如：不限資歷，每週五可出席旺角團練即可！"
                    className="w-full rounded-xl border border-white/14 bg-[#0B0F17] px-3.5 py-2 text-xs text-[#F4F7FA]"
                  />
                </div>
              </div>
            </div>

            {/* Dynamic External Social Channel Editor */}
            <div className="border-t border-white/8 pt-5">
              <SocialChannelEditor channels={createChannels} onChange={setCreateChannels} />
            </div>

            <div className="flex flex-wrap items-center justify-end gap-3 border-t border-white/8 pt-4">
              <button
                type="button"
                onClick={() => setActiveTab('square')}
                className="rounded-full border border-white/14 px-5 py-2.5 text-xs font-semibold text-[#A6B4C8]"
              >
                返回廣場
              </button>
              <button
                type="submit"
                disabled={creatingClub}
                className="inline-flex items-center gap-2 rounded-full bg-[#10B981] px-6 py-2.5 text-xs font-extrabold text-[#05070B] shadow-[0_8px_24px_rgba(16,185,129,0.28)] hover:opacity-95 disabled:opacity-50"
              >
                <PlusCircle size={16} weight="fill" />
                <span>{creatingClub ? '建立中...' : '創辦俱樂部並開啟自治面板'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
