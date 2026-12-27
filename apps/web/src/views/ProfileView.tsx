import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowUpRight,
  BookmarkSimple,
  Check,
  CheckCircle,
  Copy,
  Fingerprint,
  LinkSimple,
  Lock,
  PencilSimple,
  Plus,
  QrCode,
  SealCheck,
  ShareNetwork,
  SignOut,
  Star,
  Trash,
  Trophy,
  UserCircle,
  WechatLogo,
  X,
} from '@phosphor-icons/react';
import { ApiError, api } from '../lib/api.ts';
import { useAuth } from '../lib/auth.tsx';
import { useI18n, type AppLocale } from '../lib/i18n.tsx';
import { generateWhiteBackedQrDataUrl } from '../lib/posterGenerator.ts';
import {
  BEY_TYPE_LABELS,
  LINE_LABELS,
  PART_BY_ID,
  formatComboDisplay,
} from '../lib/partsHelpers.ts';
import type {
  AuthLinkCodeResponse,
  FinishRadar,
  GlickoHistoryPoint,
  PublicBladerProfile,
  SavedLoadout,
} from '../lib/types.ts';
import { TextDeckEditorModal } from '../components/TextDeckEditorModal.tsx';
import { PersonalCardSheet } from '../components/PersonalCardSheet.tsx';
import { ComboThumbStrip } from '../components/PartThumbnail.tsx';
import { getDefaultLoadoutId, setDefaultLoadoutId } from '../lib/partAssets.ts';

const WEBAUTHN_PASSKEY_ENABLED = import.meta.env.VITE_ENABLE_WEBAUTHN === 'true';

const PASSWORD_SECURITY_COPY: Record<
  AppLocale,
  {
    title: string;
    subtitle: string;
    statusSet: string;
    statusUnset: string;
    autoLoginBadge: string;
    currentLabel: string;
    newLabel: string;
    confirmLabel: string;
    placeholderMin: string;
    submitSet: string;
    submitChange: string;
    saving: string;
    errMin: string;
    errMismatch: string;
    errCurrentRequired: string;
    successSet: string;
    successChanged: string;
  }
> = {
  'zh-HK': {
    title: '登入密碼與同機免密續登',
    subtitle: '完成電郵驗證後可設定密碼，方便在其他手機或網頁快速登入；目前手機會自動保持 90 天活躍免密登入。',
    statusSet: '已設定密碼',
    statusUnset: '尚未設定密碼',
    autoLoginBadge: '同機免密續登已啟用（90 天滑動）',
    currentLabel: '目前密碼',
    newLabel: '新密碼（至少 8 位）',
    confirmLabel: '確認新密碼',
    placeholderMin: '至少 8 個字元',
    submitSet: '設定登入密碼',
    submitChange: '更新登入密碼',
    saving: '儲存中…',
    errMin: '新密碼至少需要 8 個字元。',
    errMismatch: '兩次輸入的新密碼不一致。',
    errCurrentRequired: '修改密碼時需輸入目前密碼（如忘記可在登入頁用電郵驗證碼重設）。',
    successSet: '密碼已設定！日後可用「電郵＋密碼」直接登入。',
    successChanged: '密碼已更新，並已自動登出其他裝置的舊登入階段。',
  },
  'zh-TW': {
    title: '登入密碼與同機免密續登',
    subtitle: '完成 Email 驗證後可設定密碼，方便更換手機或用網頁登入；同一支手機會自動維持 90 天活躍免密登入。',
    statusSet: '已設定密碼',
    statusUnset: '尚未設定密碼',
    autoLoginBadge: '同機免密續登已啟用（90 天自動續期）',
    currentLabel: '目前密碼',
    newLabel: '新密碼（至少 8 碼）',
    confirmLabel: '確認新密碼',
    placeholderMin: '至少 8 個字元',
    submitSet: '設定登入密碼',
    submitChange: '更新登入密碼',
    saving: '儲存中…',
    errMin: '新密碼至少需要 8 個字元。',
    errMismatch: '兩次輸入的新密碼不相符。',
    errCurrentRequired: '變更密碼需輸入目前密碼（若忘記可於登入頁透過 Email 驗證碼重設）。',
    successSet: '密碼設定完成！之後可直接用「Email＋密碼」登入。',
    successChanged: '密碼已更新，並自動登出其他裝置上的舊登入。',
  },
  'zh-CN': {
    title: '登录密码与同机免密登录',
    subtitle: '完成邮箱验证后可设置密码，方便换机或网页端快速登录；同一部手机将自动保持 90 天活跃免密登录。',
    statusSet: '已设置密码',
    statusUnset: '尚未设置密码',
    autoLoginBadge: '同机免密登录已开启（90 天自动续期）',
    currentLabel: '当前密码',
    newLabel: '新密码（至少 8 位）',
    confirmLabel: '确认新密码',
    placeholderMin: '至少 8 位字符',
    submitSet: '设置登录密码',
    submitChange: '更新登录密码',
    saving: '保存中…',
    errMin: '新密码至少需要 8 位字符。',
    errMismatch: '两次输入的新密码不一致。',
    errCurrentRequired: '修改密码需输入当前密码（忘记可在登录页用邮箱验证码重置）。',
    successSet: '密码已设置！之后可直接用「邮箱 + 密码」登录。',
    successChanged: '密码已更新，并已自动退出其他设备的旧会话。',
  },
  en: {
    title: 'Password & Same-Device Auto-Login',
    subtitle:
      'Set a password after verifying your email to sign in across devices; this phone stays signed in automatically with a 90-day sliding session.',
    statusSet: 'Password Set',
    statusUnset: 'No Password Yet',
    autoLoginBadge: 'Same-device auto-login active (90d sliding)',
    currentLabel: 'Current password',
    newLabel: 'New password (8+ chars)',
    confirmLabel: 'Confirm new password',
    placeholderMin: 'At least 8 characters',
    submitSet: 'Set Password',
    submitChange: 'Update Password',
    saving: 'Saving…',
    errMin: 'New password must be at least 8 characters.',
    errMismatch: 'New passwords do not match.',
    errCurrentRequired: 'Enter your current password (or reset via Email Code on the login modal).',
    successSet: 'Password saved! You can now sign in with Email + Password.',
    successChanged: 'Password updated and other device sessions were revoked.',
  },
  ja: {
    title: 'パスワード設定・同一端末自動ログイン',
    subtitle:
      'メール認証後にパスワードを設定すると別端末でもすぐログインできます。現在の端末は90日スライディングで自動ログインを維持します。',
    statusSet: 'パスワード設定済',
    statusUnset: '未設定',
    autoLoginBadge: '同一端末自動ログイン有効（90日）',
    currentLabel: '現在のパスワード',
    newLabel: '新しいパスワード（8文字以上）',
    confirmLabel: '新しいパスワード（確認）',
    placeholderMin: '8文字以上',
    submitSet: 'パスワードを設定',
    submitChange: 'パスワードを変更',
    saving: '保存中…',
    errMin: 'パスワードは8文字以上にしてください。',
    errMismatch: '確認用パスワードが一致しません。',
    errCurrentRequired: '現在のパスワードを入力してください。',
    successSet: 'パスワードを設定しました。次回からパスワードログインが可能です。',
    successChanged: 'パスワードを更新し、他端末のセッションを解除しました。',
  },
  th: {
    title: 'รหัสผ่านและล็อกอินอัตโนมัติบนเครื่องเดิม',
    subtitle:
      'ตั้งรหัสผ่านหลังยืนยันอีเมลเพื่อล็อกอินข้ามอุปกรณ์ได้สะดวก โดยเครื่องนี้จะล็อกอินอัตโนมัติต่อเนื่อง 90 วัน',
    statusSet: 'ตั้งรหัสผ่านแล้ว',
    statusUnset: 'ยังไม่ได้ตั้งรหัสผ่าน',
    autoLoginBadge: 'ล็อกอินอัตโนมัติบนเครื่องเดิมทำงานอยู่ (90 วัน)',
    currentLabel: 'รหัสผ่านปัจจุบัน',
    newLabel: 'รหัสผ่านใหม่ (อย่างน้อย 8 ตัว)',
    confirmLabel: 'ยืนยันรหัสผ่านใหม่',
    placeholderMin: 'อย่างน้อย 8 ตัวอักษร',
    submitSet: 'ตั้งรหัสผ่าน',
    submitChange: 'อัปเดตรหัสผ่าน',
    saving: 'กำลังบันทึก…',
    errMin: 'รหัสผ่านใหม่ต้องมีอย่างน้อย 8 ตัวอักษร',
    errMismatch: 'รหัสผ่านใหม่ทั้งสองช่องไม่ตรงกัน',
    errCurrentRequired: 'กรุณากรอกรหัสผ่านปัจจุบัน',
    successSet: 'ตั้งรหัสผ่านเรียบร้อยแล้ว สามารถใช้อีเมลและรหัสผ่านเข้าสู่ระบบได้ทันที',
    successChanged: 'อัปเดตรหัสผ่านแล้ว และออกจากระบบบนอุปกรณ์อื่นอัตโนมัติ',
  },
};

const PROFILE_SAFETY_COPY: Record<
  AppLocale,
  {
    safetyTitle: string;
    safetyDesc: string;
    privacyBtn: string;
    supportBtn: string;
    deleteBtn: string;
    deleteModalTitle: string;
    deleteModalDesc: string;
    confirmDeleteBtn: string;
    deleteFailed: string;
    notFoundErr: string;
    updatedMsg: string;
    updateFailed: string;
  }
> = {
  'zh-HK': {
    safetyTitle: '帳號安全與私隱管理',
    safetyDesc: '你可隨時查閱私隱政策、聯絡支援團隊，或永久刪除你的 BX Arena 帳號與所有個人資料。',
    privacyBtn: '私隱政策',
    supportBtn: '技術支援',
    deleteBtn: '永久刪除帳號',
    deleteModalTitle: '確認永久刪除帳號？',
    deleteModalDesc:
      '此操作不可復原：系統將立即清除你的電郵、登入憑證、微信綁定、個人配裝庫與俱樂部會籍（歷史已完賽紀錄將匿名顯示為 Deleted Blader）。請在下方輸入 DELETE 確認：',
    confirmDeleteBtn: '確認永久刪除',
    deleteFailed: '刪除帳號失敗，請確認輸入 DELETE 並稍後再試。',
    notFoundErr: '找不到此陀螺手檔案',
    updatedMsg: '個人資料與 @handle 已更新！',
    updateFailed: '更新失敗',
  },
  'zh-TW': {
    safetyTitle: '帳號安全與隱私管理',
    safetyDesc: '你可隨時查閱隱私權政策、聯絡支援團隊，或永久刪除你的 BX Arena 帳號與所有個人資料。',
    privacyBtn: '隱私權政策',
    supportBtn: '技術支援',
    deleteBtn: '永久刪除帳號',
    deleteModalTitle: '確認永久刪除帳號？',
    deleteModalDesc:
      '此操作無法復原：系統將立即清除你的電子郵件、登入憑證、微信綁定、個人配裝庫與俱樂部會籍（歷史已完賽紀錄將匿名顯示為 Deleted Blader）。請在下方輸入 DELETE 確認：',
    confirmDeleteBtn: '確認永久刪除',
    deleteFailed: '刪除帳號失敗，請確認輸入 DELETE 後再試。',
    notFoundErr: '找不到此陀螺手檔案',
    updatedMsg: '個人資料與 @handle 已更新！',
    updateFailed: '更新失敗',
  },
  'zh-CN': {
    safetyTitle: '账号安全与隐私管理',
    safetyDesc: '你可随时查阅隐私政策、联系支持团队，或永久删除你的 BX Arena 账号与所有个人数据。',
    privacyBtn: '隐私政策',
    supportBtn: '技术支持',
    deleteBtn: '永久删除账号',
    deleteModalTitle: '确认永久删除账号？',
    deleteModalDesc:
      '此操作不可恢复：系统将立即清除你的邮箱、登录凭证、微信绑定、个人配装库与俱乐部会籍（历史已完赛记录将匿名显示为 Deleted Blader）。请在下方输入 DELETE 确认：',
    confirmDeleteBtn: '确认永久删除',
    deleteFailed: '删除账号失败，请确认输入 DELETE 后重试。',
    notFoundErr: '未找到该陀螺手档案',
    updatedMsg: '个人资料与 @handle 已更新！',
    updateFailed: '更新失败',
  },
  en: {
    safetyTitle: 'Account Safety & Privacy',
    safetyDesc: 'Review our Privacy Policy, contact support@bxarena.com, or permanently delete your BX Arena account and personal data.',
    privacyBtn: 'Privacy Policy',
    supportBtn: 'Support',
    deleteBtn: 'Delete Account',
    deleteModalTitle: 'Permanently Delete Account?',
    deleteModalDesc:
      'This cannot be undone. Your email, sessions, WeChat link, saved garage loadouts, and club memberships will be permanently erased (completed historical matches remain anonymized as "Deleted Blader"). Type DELETE to confirm:',
    confirmDeleteBtn: 'Confirm Permanent Delete',
    deleteFailed: 'Account deletion failed. Please type DELETE and try again.',
    notFoundErr: 'Blader profile not found',
    updatedMsg: 'Profile and @handle updated!',
    updateFailed: 'Failed to update profile',
  },
  ja: {
    safetyTitle: 'アカウント安全・プライバシー管理',
    safetyDesc: 'プライバシーポリシーの確認、サポート窓口への連絡、またはBX Arenaアカウントと個人データの完全削除が行えます。',
    privacyBtn: 'プライバシーポリシー',
    supportBtn: 'サポート',
    deleteBtn: 'アカウントを完全削除',
    deleteModalTitle: 'アカウントを完全に削除しますか？',
    deleteModalDesc:
      'この操作は取り消せません。メール・ログイン情報・保存済みデッキ・クラブ所属は即時削除されます（過去の完了済み試合記録は「Deleted Blader」として匿名保持されます）。確認のため下に DELETE と入力してください：',
    confirmDeleteBtn: '完全削除を確定',
    deleteFailed: 'アカウント削除に失敗しました。DELETE と入力して再試行してください。',
    notFoundErr: 'ブレーダープロフィールが見つかりません',
    updatedMsg: 'プロフィールと @handle を更新しました！',
    updateFailed: '更新に失敗しました',
  },
  th: {
    safetyTitle: 'ความปลอดภัยบัญชีและความเป็นส่วนตัว',
    safetyDesc: 'อ่านนโยบายความเป็นส่วนตัว ติดต่อทีมช่วยเหลือ หรือลบบัญชี BX Arena และข้อมูลส่วนตัวของคุณอย่างถาวร',
    privacyBtn: 'นโยบายความเป็นส่วนตัว',
    supportBtn: 'ช่วยเหลือ',
    deleteBtn: 'ลบบัญชีถาวร',
    deleteModalTitle: 'ยืนยันการลบบัญชีถาวร?',
    deleteModalDesc:
      'ไม่สามารถย้อนกลับได้ ระบบจะลบอีเมล เซสชัน เด็คที่บันทึก และสมาชิกคลับทั้งหมดทันที (ประวัติแมตช์ที่จบแล้วจะแสดงแบบไม่ระบุตัวตนเป็น Deleted Blader) พิมพ์ DELETE ด้านล่างเพื่อยืนยัน:',
    confirmDeleteBtn: 'ยืนยันลบบัญชีถาวร',
    deleteFailed: 'ลบบัญชีไม่สำเร็จ กรุณาพิมพ์ DELETE แล้วลองใหม่',
    notFoundErr: 'ไม่พบโปรไฟล์ผู้เล่นนี้',
    updatedMsg: 'อัปเดตโปรไฟล์และ @handle เรียบร้อยแล้ว!',
    updateFailed: 'อัปเดตไม่สำเร็จ',
  },
};

interface ProfileViewProps {
  mode: 'me' | 'public';
  handle?: string;
  onNavigate: (path: string) => void;
}

function GlickoSparkline({
  points,
  emptyLabel,
}: {
  points: GlickoHistoryPoint[];
  emptyLabel: string;
}) {
  if (points.length === 0) {
    return (
      <div className="flex h-28 items-center justify-center rounded-2xl border border-white/8 bg-[#05070B] text-xs text-[#6E7E94]">
        {emptyLabel}
      </div>
    );
  }
  const w = 320;
  const h = 104;
  const pad = 14;
  const ratings = points.map((p) => p.rating);
  const minR = Math.min(...ratings) - 25;
  const maxR = Math.max(...ratings) + 25;
  const span = Math.max(1, maxR - minR);

  const coords = points.map((p, idx) => {
    const x =
      points.length === 1
        ? w / 2
        : pad + (idx / (points.length - 1)) * (w - pad * 2);
    const y = h - pad - ((p.rating - minR) / span) * (h - pad * 2);
    return { x, y, p };
  });

  const polyline = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');

  return (
    <div className="rounded-2xl border border-white/8 bg-[#05070B] p-3">
      <svg viewBox={`0 0 ${w} ${h}`} className="h-28 w-full overflow-visible">
        <defs>
          <linearGradient id="glickoLine" x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#00D4FF" />
            <stop offset="100%" stopColor="#10B981" />
          </linearGradient>
        </defs>
        <polyline
          fill="none"
          stroke="url(#glickoLine)"
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={polyline}
        />
        {coords.map((c, idx) => (
          <g key={idx}>
            <circle cx={c.x} cy={c.y} r="4" fill="#05070B" stroke="#00D4FF" strokeWidth="2" />
            <text
              x={c.x}
              y={c.y - 8}
              textAnchor="middle"
              fill="#A6B4C8"
              fontSize="9"
              className="font-mono-num"
            >
              {Math.round(c.p.rating)}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}

function FinishRadarChart({ radar }: { radar: FinishRadar }) {
  const cx = 100;
  const cy = 96;
  const maxR = 62;
  const maxVal = Math.max(1, radar.spin, radar.over, radar.burst, radar.xtreme);

  const axes = [
    { label: `Xtreme (${radar.xtreme})`, val: radar.xtreme, dx: 0, dy: -1, color: '#FFB020' },
    { label: `Over (${radar.over})`, val: radar.over, dx: 1, dy: 0, color: '#00D4FF' },
    { label: `Spin (${radar.spin})`, val: radar.spin, dx: 0, dy: 1, color: '#10B981' },
    { label: `Burst (${radar.burst})`, val: radar.burst, dx: -1, dy: 0, color: '#FF3B5C' },
  ];

  const polyPoints = axes
    .map((a) => {
      const r = 10 + (a.val / maxVal) * (maxR - 10);
      return `${(cx + a.dx * r).toFixed(1)},${(cy + a.dy * r).toFixed(1)}`;
    })
    .join(' ');

  return (
    <div className="flex flex-col items-center rounded-2xl border border-white/8 bg-[#05070B] p-3">
      <svg viewBox="0 0 200 192" className="h-44 w-full max-w-[220px]">
        {[0.33, 0.66, 1].map((ring) => {
          const r = maxR * ring;
          return (
            <polygon
              key={ring}
              points={`${cx},${cy - r} ${cx + r},${cy} ${cx},${cy + r} ${cx - r},${cy}`}
              fill="none"
              stroke="rgba(255,255,255,0.1)"
              strokeWidth="1"
            />
          );
        })}
        <line x1={cx} y1={cy - maxR} x2={cx} y2={cy + maxR} stroke="rgba(255,255,255,0.08)" />
        <line x1={cx - maxR} y1={cy} x2={cx + maxR} y2={cy} stroke="rgba(255,255,255,0.08)" />

        <polygon
          points={polyPoints}
          fill="rgba(0, 212, 255, 0.22)"
          stroke="#00D4FF"
          strokeWidth="2"
        />

        <text x={cx} y={18} textAnchor="middle" fill="#FFB020" fontSize="10" fontWeight="700">
          {axes[0]!.label}
        </text>
        <text x={192} y={cy + 3} textAnchor="end" fill="#00D4FF" fontSize="10" fontWeight="700">
          {axes[1]!.label}
        </text>
        <text x={cx} y={182} textAnchor="middle" fill="#10B981" fontSize="10" fontWeight="700">
          {axes[2]!.label}
        </text>
        <text x={8} y={cy + 3} textAnchor="start" fill="#FF3B5C" fontSize="10" fontWeight="700">
          {axes[3]!.label}
        </text>
      </svg>
    </div>
  );
}

export function ProfileView({ mode, handle, onNavigate }: ProfileViewProps) {
  const { user, loading: authLoading, openAuthModal, refreshUser, logout, deleteAccount } = useAuth();
  const { locale, t, formatNumber, formatDate } = useI18n();
  const safetyCopy = PROFILE_SAFETY_COPY[locale] ?? PROFILE_SAFETY_COPY['zh-HK'];
  const saveBusyRef = useRef(false);
  const deleteBusyRef = useRef(false);
  const [profile, setProfile] = useState<PublicBladerProfile | null>(null);
  const [garage, setGarage] = useState<SavedLoadout[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [personalCardOpen, setPersonalCardOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleteConfirmInput, setDeleteConfirmInput] = useState('');
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  // Profile Edit State (self-only)
  const [editing, setEditing] = useState(false);
  const [editForm, setEditForm] = useState({
    displayName: '',
    handle: '',
    homeDistrict: '',
    bio: '',
  });
  const [saveBusy, setSaveBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Inline Visual 3on3 Loadout Editor Modal & Default Main Deck
  const [deckModalOpen, setDeckModalOpen] = useState(false);
  const [editingLoadout, setEditingLoadout] = useState<SavedLoadout | null>(null);
  const [defaultLoadoutId, setDefaultLoadoutIdState] = useState<string | null>(() =>
    getDefaultLoadoutId(),
  );

  const handleSetDefaultLoadout = (loadoutId: string) => {
    setDefaultLoadoutId(loadoutId);
    setDefaultLoadoutIdState(loadoutId);
  };

  // Passkey & Ticket QR Modal
  const [passkeyStatus, setPasskeyStatus] = useState<string | null>(null);
  const [qrTicketModal, setQrTicketModal] = useState<{
    title: string;
    code: string;
    qrDataUrl: string;
  } | null>(null);

  // v9 Cross-Platform Account Linking (Web / iPhone / Android / WeChat)
  const [linkCodeData, setLinkCodeData] = useState<AuthLinkCodeResponse | null>(null);
  const [linkGenerating, setLinkGenerating] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [claimCodeInput, setClaimCodeInput] = useState('');
  const [claimBusy, setClaimBusy] = useState(false);
  const [linkFeedback, setLinkFeedback] = useState<{
    kind: 'success' | 'error';
    message: string;
  } | null>(null);

  // v12 Password Enrollment / Change state
  const [pwCurrent, setPwCurrent] = useState('');
  const [pwNew, setPwNew] = useState('');
  const [pwConfirm, setPwConfirm] = useState('');
  const [pwBusy, setPwBusy] = useState(false);
  const [pwFeedback, setPwFeedback] = useState<{
    kind: 'success' | 'error';
    message: string;
  } | null>(null);
  const pwCopy = PASSWORD_SECURITY_COPY[locale] ?? PASSWORD_SECURITY_COPY['zh-HK'];

  const handleSaveAccountPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (user.hasPassword && !pwCurrent) {
      setPwFeedback({ kind: 'error', message: pwCopy.errCurrentRequired });
      return;
    }
    if (pwNew.length < 8) {
      setPwFeedback({ kind: 'error', message: pwCopy.errMin });
      return;
    }
    if (pwNew !== pwConfirm) {
      setPwFeedback({ kind: 'error', message: pwCopy.errMismatch });
      return;
    }
    setPwBusy(true);
    setPwFeedback(null);
    try {
      const hadPassword = Boolean(user.hasPassword);
      await api.setAccountPassword({
        newPassword: pwNew,
        currentPassword: hadPassword ? pwCurrent : undefined,
      });
      setPwCurrent('');
      setPwNew('');
      setPwConfirm('');
      await refreshUser();
      setPwFeedback({
        kind: 'success',
        message: hadPassword ? pwCopy.successChanged : pwCopy.successSet,
      });
    } catch (err) {
      setPwFeedback({
        kind: 'error',
        message: err instanceof Error ? err.message : pwCopy.errMin,
      });
    } finally {
      setPwBusy(false);
    }
  };

  const isSelf =
    mode === 'me' || (Boolean(user) && user?.handle.toLowerCase() === handle?.toLowerCase());
  const targetHandle = mode === 'me' ? user?.handle : handle;

  const loadProfileData = useCallback(async () => {
    if (!targetHandle) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const pub = await api.getPublicProfile(targetHandle);
      setProfile(pub);
      if (isSelf && user) {
        setEditForm({
          displayName: user.displayName,
          handle: user.handle,
          homeDistrict: user.homeDistrict,
          bio: user.bio,
        });
        const gRes = await api.listGarage();
        setGarage(gRes.loadouts);
      } else {
        setGarage(pub.publicLoadouts);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : safetyCopy.notFoundErr);
    } finally {
      setLoading(false);
    }
  }, [targetHandle, isSelf, user]);

  useEffect(() => {
    void loadProfileData();
  }, [loadProfileData]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saveBusyRef.current) return;
    saveBusyRef.current = true;
    setSaveBusy(true);
    setStatusMsg(null);
    try {
      await api.updateAuthProfile(editForm);
      await refreshUser();
      setEditing(false);
      setStatusMsg(safetyCopy.updatedMsg);
      await loadProfileData();
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : safetyCopy.updateFailed);
    } finally {
      saveBusyRef.current = false;
      setSaveBusy(false);
    }
  };

  const handleDeleteLoadout = async (loadoutId: string) => {
    try {
      await api.deleteGarageLoadout(loadoutId);
      setGarage((prev) => {
        const next = prev.filter((l) => l.loadoutId !== loadoutId);
        if (defaultLoadoutId === loadoutId) {
          const fallback = next[0]?.loadoutId ?? null;
          setDefaultLoadoutId(fallback);
          setDefaultLoadoutIdState(fallback);
        }
        return next;
      });
    } catch {
      // ignore
    }
  };

  const handlePasskeyUpgrade = async () => {
    setPasskeyStatus(null);
    try {
      const challenge = await api.createPasskeyChallenge();
      setPasskeyStatus(
        `已成功向伺服器簽發 WebAuthn Passkey 挑戰 (RP: ${challenge.rp?.id ?? challenge.rpId ?? 'localhost'} · Challenge ${challenge.challenge.slice(0, 12)}...)，支援 Face ID / Touch ID 綁定。`,
      );
    } catch (err) {
      setPasskeyStatus(err instanceof Error ? err.message : 'Passkey 挑戰建立失敗');
    }
  };

  const openTicketQr = async (title: string, code: string) => {
    const qrDataUrl = await generateWhiteBackedQrDataUrl(code, 300);
    setQrTicketModal({ title, code, qrDataUrl });
  };

  const handleGenerateLinkCode = async () => {
    setLinkGenerating(true);
    setLinkFeedback(null);
    try {
      const res = await api.createAuthLinkCode();
      setLinkCodeData(res);
      setLinkCopied(false);
    } catch (err) {
      setLinkFeedback({
        kind: 'error',
        message: err instanceof Error ? err.message : t('accountLink.errGeneric'),
      });
    } finally {
      setLinkGenerating(false);
    }
  };

  const handleCopyLinkCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setLinkCopied(true);
      window.setTimeout(() => setLinkCopied(false), 2400);
    } catch {
      // Clipboard unavailable in restricted context
    }
  };

  const handleClaimLinkCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = claimCodeInput.replace(/\D/g, '').trim();
    if (cleaned.length !== 6) {
      setLinkFeedback({ kind: 'error', message: t('accountLink.errCodeLength') });
      return;
    }
    setClaimBusy(true);
    setLinkFeedback(null);
    try {
      const res = await api.claimAuthLinkCode({ code: cleaned });
      setClaimCodeInput('');
      setLinkCodeData(null);
      await refreshUser();
      setLinkFeedback({
        kind: 'success',
        message: t('accountLink.claimSuccess', { handle: res.user.handle }),
      });
    } catch (err) {
      let msg = t('accountLink.errGeneric');
      if (err instanceof ApiError) {
        if (err.errorCode === 'INVALID_LINK_CODE') msg = t('accountLink.errInvalid');
        else if (err.errorCode === 'LINK_CODE_EXPIRED') msg = t('accountLink.errExpired');
        else if (err.errorCode === 'CANNOT_LINK_SELF') msg = t('accountLink.errSelf');
        else if (err.errorCode === 'WECHAT_ALREADY_BOUND') msg = t('accountLink.errAlreadyBound');
        else if (err.message) msg = err.message;
      } else if (err instanceof Error && err.message) {
        msg = err.message;
      }
      setLinkFeedback({ kind: 'error', message: msg });
    } finally {
      setClaimBusy(false);
    }
  };

  if (mode === 'me' && !authLoading && !user) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16">
        <div className="bezel-outer">
          <div className="bezel-inner p-8 text-center space-y-4">
            <UserCircle size={48} className="mx-auto text-[#00D4FF]" />
            <h1 className="font-display text-2xl font-bold text-[#F4F7FA]">
              {t('profile.loggedOutTitle')}
            </h1>
            <p className="text-sm text-[#A6B4C8]">{t('profile.loggedOutSub')}</p>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => openAuthModal({ returnTo: '/me' })}
                className="rounded-full bg-[#00D4FF] px-6 py-3 text-sm font-bold text-[#05070B] hover:bg-[#3CE0FF]"
              >
                {t('profile.emailLoginBtn')}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/leaderboard')}
                className="rounded-full border border-white/15 bg-[#05070B] px-5 py-3 text-xs font-bold text-[#F4F7FA]"
              >
                {t('nav.leaderboard')}
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (loading || authLoading) {
    return (
      <div className="mx-auto max-w-5xl px-4 py-10 space-y-4">
        <div className="h-44 animate-pulse rounded-3xl bg-white/5" />
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <div className="h-56 animate-pulse rounded-3xl bg-white/5" />
          <div className="h-56 animate-pulse rounded-3xl bg-white/5" />
        </div>
      </div>
    );
  }

  if (error || !profile) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold text-[#F4F7FA]">
          {t('profile.notFoundTitle', { handle: handle ?? '' })}
        </h1>
        <p className="text-sm text-[#A6B4C8]">{error}</p>
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="rounded-full bg-[#00D4FF] px-5 py-2.5 text-xs font-bold text-[#05070B]"
        >
          {t('common.backHome')}
        </button>
      </div>
    );
  }

  const totalWins = profile.tournamentsJoined.reduce((s, item) => s + item.wins, 0);
  const totalLosses = profile.tournamentsJoined.reduce((s, item) => s + item.losses, 0);
  const shareOrigin =
    typeof window !== 'undefined' ? window.location.origin : 'https://bxarena.com';
  const profileShareUrl = `${shareOrigin}/u/${encodeURIComponent(profile.handle)}?ref=${encodeURIComponent(profile.handle)}`;
  const profileDeckLines = garage[0]?.slots.map(
    (s, idx) => `#${idx + 1} ${formatComboDisplay(s.partIds, locale)}`,
  );

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-8 sm:px-8 space-y-6">
      {/* Top Identity Card */}
      <div className="bezel-outer">
        <div className="bezel-inner p-6 sm:p-8 space-y-5">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between">
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono-num rounded-full border border-[#00D4FF]/35 bg-[#00D4FF]/10 px-3 py-0.5 text-xs font-bold text-[#00D4FF]">
                  {profile.bladerId}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full border border-[#10B981]/40 bg-[#10B981]/12 px-2.5 py-0.5 text-[11px] font-bold text-[#10B981]">
                  <SealCheck size={13} weight="fill" />
                  <span>{t('profile.verifiedBlader')}</span>
                </span>
                <span className="rounded-full bg-white/8 px-2.5 py-0.5 font-mono-num text-[11px] text-[#A6B4C8]">
                  {profile.trustTier}
                </span>
              </div>

              <h1 className="font-display text-3xl font-extrabold text-[#F4F7FA]">
                {profile.displayName}
                <span className="ml-2.5 font-mono-num text-base font-medium text-[#8B97A8]">
                  @{profile.handle}
                </span>
              </h1>
              <p className="max-w-2xl text-sm text-[#A6B4C8]">
                {profile.bio || profile.homeDistrict}
              </p>
              <div className="text-xs text-[#6E7E94]">
                {t('profile.homeDistrict', { district: profile.homeDistrict })}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="share-profile-card-btn"
                onClick={() => setPersonalCardOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#FFB020] px-4 py-2 text-xs font-extrabold text-[#05070B] shadow-[0_8px_24px_rgba(255,176,32,0.28)] transition hover:bg-[#FFC24D] active:scale-[0.98]"
              >
                <ShareNetwork size={14} weight="bold" />
                <span>{t('profile.shareCard')}</span>
              </button>

              {isSelf && (
                <>
                  <button
                    type="button"
                    onClick={() => setEditing((v) => !v)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/14 bg-[#05070B] px-4 py-2 text-xs font-bold text-[#F4F7FA] hover:border-[#00D4FF]/50"
                  >
                    <PencilSimple size={14} weight="bold" />
                    <span>{t('profile.editProfile')}</span>
                  </button>
                  {WEBAUTHN_PASSKEY_ENABLED && (
                    <button
                      type="button"
                      onClick={() => void handlePasskeyUpgrade()}
                      className="inline-flex items-center gap-1.5 rounded-full border border-[#00D4FF]/40 bg-[#00D4FF]/12 px-4 py-2 text-xs font-bold text-[#00D4FF] hover:bg-[#00D4FF]/20"
                    >
                      <Fingerprint size={15} weight="bold" />
                      <span>Passkey</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={async () => {
                      await logout();
                      onNavigate('/');
                    }}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-[#05070B] px-3.5 py-2 text-xs text-[#8B97A8] hover:text-[#FF3B5C]"
                  >
                    <SignOut size={14} />
                    <span>{t('profile.signOut')}</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {statusMsg && (
            <div className="rounded-2xl border border-[#10B981]/40 bg-[#10B981]/12 px-4 py-2.5 text-xs text-[#10B981]">
              {statusMsg}
            </div>
          )}

          {WEBAUTHN_PASSKEY_ENABLED && passkeyStatus && (
            <div className="rounded-2xl border border-[#00D4FF]/35 bg-[#00D4FF]/10 px-4 py-2.5 text-xs text-[#A6E8FF]">
              {passkeyStatus}
            </div>
          )}

          {editing && isSelf && (
            <form
              onSubmit={handleSaveProfile}
              className="grid grid-cols-1 gap-3 border-t border-white/8 pt-5 sm:grid-cols-2"
            >
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#F4F7FA]">
                  {t('profile.displayNameLabel')}
                </label>
                <input
                  value={editForm.displayName}
                  onChange={(e) => setEditForm((f) => ({ ...f, displayName: e.target.value }))}
                  className="w-full rounded-xl border border-white/14 bg-[#05070B] px-3.5 py-2 text-sm text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#F4F7FA]">
                  {t('profile.handleLabel')}
                </label>
                <input
                  value={editForm.handle}
                  onChange={(e) => setEditForm((f) => ({ ...f, handle: e.target.value }))}
                  className="font-mono-num w-full rounded-xl border border-white/14 bg-[#05070B] px-3.5 py-2 text-sm text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#F4F7FA]">
                  {t('profile.districtLabel')}
                </label>
                <input
                  value={editForm.homeDistrict}
                  onChange={(e) => setEditForm((f) => ({ ...f, homeDistrict: e.target.value }))}
                  className="w-full rounded-xl border border-white/14 bg-[#05070B] px-3.5 py-2 text-sm text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#F4F7FA]">
                  {t('profile.bioLabel')}
                </label>
                <input
                  value={editForm.bio}
                  onChange={(e) => setEditForm((f) => ({ ...f, bio: e.target.value }))}
                  className="w-full rounded-xl border border-white/14 bg-[#05070B] px-3.5 py-2 text-sm text-white"
                />
              </div>
              <div className="sm:col-span-2 flex gap-2">
                <button
                  type="submit"
                  disabled={saveBusy}
                  className="rounded-full bg-[#00D4FF] px-5 py-2 text-xs font-bold text-[#05070B]"
                >
                  {saveBusy ? t('common.saving') : t('profile.saveChanges')}
                </button>
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="rounded-full border border-white/14 px-4 py-2 text-xs text-[#A6B4C8]"
                >
                  {t('common.cancel')}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      {/* v12 Password Login & Same-Device Persistence Card (Self-only) */}
      {isSelf && user && (
        <div
          className="bezel-card rounded-3xl p-6 space-y-4"
          data-testid="account-password-security-card"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <Lock size={18} weight="bold" className="text-[#00D4FF]" />
                <h2 className="text-base font-bold text-[#F4F7FA]">{pwCopy.title}</h2>
                <span
                  data-testid="password-status-badge"
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                    user.hasPassword
                      ? 'border border-[#10B981]/40 bg-[#10B981]/12 text-[#10B981]'
                      : 'border border-[#FFB020]/40 bg-[#FFB020]/12 text-[#FFB020]'
                  }`}
                >
                  {user.hasPassword ? pwCopy.statusSet : pwCopy.statusUnset}
                </span>
              </div>
              <p className="text-xs leading-relaxed text-[#A6B4C8]">{pwCopy.subtitle}</p>
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-[#00D4FF]/30 bg-[#00D4FF]/10 px-3 py-1 text-[11px] font-semibold text-[#00D4FF]">
              <CheckCircle size={13} weight="fill" />
              <span>{pwCopy.autoLoginBadge}</span>
            </span>
          </div>

          {pwFeedback && (
            <div
              className={`rounded-2xl px-4 py-2.5 text-xs ${
                pwFeedback.kind === 'success'
                  ? 'border border-[#10B981]/40 bg-[#10B981]/12 text-[#10B981]'
                  : 'border border-[#FF3B5C]/45 bg-[#FF3B5C]/12 text-[#FF8CA0]'
              }`}
            >
              {pwFeedback.message}
            </div>
          )}

          <form
            onSubmit={handleSaveAccountPassword}
            className="grid grid-cols-1 gap-3 sm:grid-cols-3"
          >
            {user.hasPassword && (
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#F4F7FA]">
                  {pwCopy.currentLabel}
                </label>
                <input
                  type="password"
                  autoComplete="current-password"
                  value={pwCurrent}
                  onChange={(e) => setPwCurrent(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-xl border border-white/14 bg-[#05070B] px-3.5 py-2 text-sm text-white focus:border-[#00D4FF] focus:outline-none"
                />
              </div>
            )}
            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#F4F7FA]">{pwCopy.newLabel}</label>
              <input
                type="password"
                autoComplete="new-password"
                minLength={8}
                maxLength={128}
                value={pwNew}
                onChange={(e) => setPwNew(e.target.value)}
                placeholder={pwCopy.placeholderMin}
                className="w-full rounded-xl border border-white/14 bg-[#05070B] px-3.5 py-2 text-sm text-white focus:border-[#00D4FF] focus:outline-none"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs font-semibold text-[#F4F7FA]">{pwCopy.confirmLabel}</label>
              <input
                type="password"
                autoComplete="new-password"
                minLength={8}
                maxLength={128}
                value={pwConfirm}
                onChange={(e) => setPwConfirm(e.target.value)}
                placeholder={pwCopy.placeholderMin}
                className="w-full rounded-xl border border-white/14 bg-[#05070B] px-3.5 py-2 text-sm text-white focus:border-[#00D4FF] focus:outline-none"
              />
            </div>
            <div className="sm:col-span-3 flex items-center justify-end">
              <button
                type="submit"
                data-testid="profile-save-password-btn"
                disabled={pwBusy || pwNew.length < 8 || pwConfirm.length < 8}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#00D4FF] px-5 py-2 text-xs font-bold text-[#05070B] transition hover:bg-[#3CE0FF] disabled:opacity-50"
              >
                <Lock size={14} weight="bold" />
                <span>
                  {pwBusy
                    ? pwCopy.saving
                    : user.hasPassword
                      ? pwCopy.submitChange
                      : pwCopy.submitSet}
                </span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* v9 Cross-Platform Account Linking Card (Self-only) */}
      {isSelf && user && (
        <div
          className="bezel-card rounded-3xl p-6 space-y-5"
          data-testid="cross-platform-account-link-card"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <LinkSimple size={18} weight="bold" className="text-[#00D4FF]" />
                <h2 className="text-base font-bold text-[#F4F7FA]">{t('accountLink.title')}</h2>
                {Boolean(user.hasWechatBound || linkCodeData?.hasWechatBound) ? (
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#10B981]/45 bg-[#10B981]/14 px-2.5 py-0.5 text-[11px] font-bold text-[#10B981]">
                    <CheckCircle size={12} weight="fill" />
                    <span>{t('accountLink.boundBadge')}</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#FFB020]/40 bg-[#FFB020]/12 px-2.5 py-0.5 text-[11px] font-bold text-[#FFB020]">
                    <WechatLogo size={12} weight="fill" />
                    <span>{t('accountLink.unboundBadge')}</span>
                  </span>
                )}
              </div>
              <p className="text-xs text-[#8B97A8]">{t('accountLink.subtitle')}</p>
            </div>
          </div>

          {user.isWechatSyntheticEmail && (
            <div className="rounded-2xl border border-[#FFB020]/35 bg-[#FFB020]/10 px-4 py-2.5 text-xs text-[#FDE68A]">
              {t('accountLink.syntheticHint')}
            </div>
          )}

          {linkFeedback && (
            <div
              className={`rounded-2xl border px-4 py-2.5 text-xs font-semibold ${
                linkFeedback.kind === 'success'
                  ? 'border-[#10B981]/45 bg-[#10B981]/12 text-[#10B981]'
                  : 'border-[#FF3B5C]/45 bg-[#FF3B5C]/12 text-[#FF8CA0]'
              }`}
            >
              {linkFeedback.message}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {/* Option A: Generate 6-Digit Link Code */}
            <div className="rounded-2xl border border-white/10 bg-[#05070B] p-4 space-y-3">
              <div className="space-y-1">
                <div className="text-xs font-extrabold text-[#F4F7FA]">
                  {t('accountLink.generateSectionTitle')}
                </div>
                <p className="text-[11px] leading-relaxed text-[#8B97A8]">
                  {t('accountLink.generateSectionDesc')}
                </p>
              </div>

              {linkCodeData ? (
                <div className="space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#00D4FF]/45 bg-[#09121B] px-4 py-3">
                    <span
                      data-testid="generated-link-code"
                      className="font-mono-num text-2xl sm:text-3xl font-black tracking-[0.26em] text-[#00D4FF]"
                    >
                      {linkCodeData.code}
                    </span>
                    <button
                      type="button"
                      onClick={() => void handleCopyLinkCode(linkCodeData.code)}
                      className="inline-flex items-center gap-1 rounded-full bg-[#00D4FF] px-3 py-1.5 text-xs font-extrabold text-[#05070B] hover:bg-[#3CE0FF]"
                    >
                      {linkCopied ? <Check size={13} weight="bold" /> : <Copy size={13} weight="bold" />}
                      <span>{linkCopied ? t('common.copied') : t('accountLink.copyCodeBtn')}</span>
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#8B97A8]">
                    <span>
                      {t('accountLink.expiryNote', {
                        time: formatDate(linkCodeData.expiresAt, {
                          hour: '2-digit',
                          minute: '2-digit',
                        }),
                      })}
                    </span>
                    <button
                      type="button"
                      disabled={linkGenerating}
                      onClick={() => void handleGenerateLinkCode()}
                      className="font-semibold text-[#00D4FF] hover:underline disabled:opacity-45"
                    >
                      {linkGenerating
                        ? t('accountLink.generatingBtn')
                        : t('accountLink.regenerateBtn')}
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  data-testid="generate-link-code-btn"
                  disabled={linkGenerating}
                  onClick={() => void handleGenerateLinkCode()}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#00D4FF] px-4 py-2 text-xs font-extrabold text-[#05070B] transition hover:bg-[#3CE0FF] disabled:opacity-45"
                >
                  <LinkSimple size={14} weight="bold" />
                  <span>
                    {linkGenerating
                      ? t('accountLink.generatingBtn')
                      : t('accountLink.generateBtn')}
                  </span>
                </button>
              )}
            </div>

            {/* Option B: Claim 6-Digit Link Code */}
            <form
              onSubmit={handleClaimLinkCode}
              className="rounded-2xl border border-white/10 bg-[#05070B] p-4 space-y-3"
            >
              <div className="space-y-1">
                <div className="text-xs font-extrabold text-[#F4F7FA]">
                  {t('accountLink.claimSectionTitle')}
                </div>
                <p className="text-[11px] leading-relaxed text-[#8B97A8]">
                  {t('accountLink.claimSectionDesc')}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  data-testid="claim-link-code-input"
                  value={claimCodeInput}
                  onChange={(e) => setClaimCodeInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder={t('accountLink.codePlaceholder')}
                  className="font-mono-num min-w-[140px] flex-1 rounded-xl border border-white/14 bg-[#0B0F17] px-3.5 py-2 text-center text-base font-extrabold tracking-[0.24em] text-white placeholder:tracking-normal placeholder:text-xs placeholder:font-normal placeholder:text-[#6E7E94] focus:border-[#10B981] focus:outline-none"
                />
                <button
                  type="submit"
                  data-testid="claim-link-code-submit"
                  disabled={claimBusy || claimCodeInput.length !== 6}
                  className="inline-flex items-center gap-1.5 rounded-full bg-[#10B981] px-4 py-2 text-xs font-extrabold text-[#05070B] transition hover:bg-[#34D399] disabled:opacity-40"
                >
                  <CheckCircle size={14} weight="bold" />
                  <span>{claimBusy ? t('accountLink.claimingBtn') : t('accountLink.claimBtn')}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Glicko-2 Sparkline + Finish-Type Radar */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="bezel-card rounded-3xl p-6 lg:col-span-7 space-y-4">
          <div className="flex items-end justify-between">
            <div>
              <div className="text-xs font-semibold text-[#8B97A8]">{t('profile.glickoTitle')}</div>
              <div className="font-mono-num mt-1 text-3xl font-extrabold text-[#00D4FF]">
                {formatNumber(Math.round(profile.glickoRating.rating))}
                <span className="ml-2 text-sm font-medium text-[#8B97A8]">
                  ± {Math.round(profile.glickoRating.rd)} RD
                </span>
              </div>
            </div>
            <div className="text-right font-mono-num text-xs text-[#A6B4C8]">
              {t('profile.glickoMatches', { n: formatNumber(profile.glickoRating.matchesPlayed) })}
            </div>
          </div>
          <GlickoSparkline
            points={profile.glickoRatingHistory}
            emptyLabel={t('profile.glickoEmpty')}
          />
        </div>

        <div className="bezel-card rounded-3xl p-6 lg:col-span-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#F4F7FA]">{t('profile.radarTitle')}</h2>
            <span className="font-mono-num text-xs text-[#6E7E94]">
              {t('profile.radarTotal', {
                n: formatNumber(
                  profile.finishRadar.spin +
                    profile.finishRadar.over +
                    profile.finishRadar.burst +
                    profile.finishRadar.xtreme,
                ),
              })}
            </span>
          </div>
          <FinishRadarChart radar={profile.finishRadar} />
        </div>
      </div>

      {/* Saved 3on3 Loadout Garage */}
      <div className="bezel-card rounded-3xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-base font-bold text-[#F4F7FA]">
            <BookmarkSimple size={18} weight="bold" className="text-[#00D4FF]" />
            <span>{isSelf ? t('profile.garageMyTitle') : t('profile.garagePublicTitle')}</span>
          </div>
          {isSelf && (
            <button
              type="button"
              onClick={() => {
                setEditingLoadout(null);
                setDeckModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#00D4FF] px-4 py-1.5 text-xs font-extrabold text-[#05070B] transition hover:bg-[#3CE0FF]"
            >
              <Plus size={14} weight="bold" />
              <span>{t('profile.addLoadout')}</span>
            </button>
          )}
        </div>

        {garage.length > 0 ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {garage.map((item, itemIdx) => {
              const isDefaultDeck = defaultLoadoutId
                ? defaultLoadoutId === item.loadoutId
                : itemIdx === 0;
              const isCN = locale === 'zh-CN';
              const isEN = locale === 'en' || locale === 'ja' || locale === 'th';
              return (
                <div
                  key={item.loadoutId}
                  data-testid={`garage-loadout-card-${itemIdx}`}
                  className={`rounded-2xl border bg-[#05070B] p-4 space-y-3 transition ${
                    isDefaultDeck
                      ? 'border-[#FFB020]/55 shadow-[0_0_24px_rgba(255,176,32,0.08)]'
                      : 'border-white/10'
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-[#F4F7FA]">{item.name}</span>
                        {isDefaultDeck && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-[#FFB020]/50 bg-[#FFB020]/15 px-2 py-0.5 text-[10px] font-extrabold text-[#FFB020]">
                            <Star size={11} weight="fill" />
                            <span>
                              {isEN
                                ? 'Default Entry Deck'
                                : isCN
                                  ? '默认参赛主力组'
                                  : '預設參賽主力組'}
                            </span>
                          </span>
                        )}
                      </div>
                      {item.notes && (
                        <div className="mt-0.5 text-xs text-[#8B97A8]">{item.notes}</div>
                      )}
                    </div>
                    {isSelf && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {!isDefaultDeck && (
                          <button
                            type="button"
                            data-testid="set-default-loadout-btn"
                            onClick={() => handleSetDefaultLoadout(item.loadoutId)}
                            className="inline-flex items-center gap-1 rounded-full border border-[#FFB020]/40 bg-[#FFB020]/10 px-2.5 py-1 text-[11px] font-bold text-[#FFB020] hover:bg-[#FFB020]/20"
                          >
                            <Star size={12} weight="bold" />
                            <span>
                              {isEN ? 'Set Main' : isCN ? '设为主力组' : '設為主力組'}
                            </span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setEditingLoadout(item);
                            setDeckModalOpen(true);
                          }}
                          className="inline-flex items-center gap-1 rounded-full border border-[#00D4FF]/40 bg-[#00D4FF]/10 px-2.5 py-1 text-[11px] font-bold text-[#00D4FF] hover:bg-[#00D4FF]/20"
                        >
                          <PencilSimple size={12} weight="bold" />
                          <span>{t('common.edit')}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDeleteLoadout(item.loadoutId)}
                          className="rounded-full border border-white/10 p-1.5 text-[#8B97A8] hover:text-[#FF3B5C]"
                          title={t('common.delete')}
                        >
                          <Trash size={14} />
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    {item.slots.map((slot, idx) => {
                      const primaryPart = slot.partIds
                        .map((id) => PART_BY_ID.get(id))
                        .find(
                          (p) =>
                            p &&
                            (p.providesSlots.includes('BLADE_BODY') ||
                              p.category === 'CX_MAIN_BLADE' ||
                              p.category === 'CX_METAL_BLADE'),
                        );
                      const typeInfo = primaryPart ? BEY_TYPE_LABELS[primaryPart.beyType] : null;
                      const lineInfo = primaryPart ? LINE_LABELS[primaryPart.line] : null;
                      return (
                        <div
                          key={idx}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/6 bg-[#0B0F17] px-3 py-2 text-xs"
                        >
                          <div className="flex min-w-0 flex-1 items-center gap-2">
                            <span className="font-mono-num text-[10px] font-bold text-[#00D4FF]">
                              #{idx + 1}
                            </span>
                            <ComboThumbStrip partIds={slot.partIds} size="xs" />
                            {typeInfo && (
                              <span
                                className="h-2 w-2 shrink-0 rounded-full"
                                style={{ backgroundColor: typeInfo.color }}
                              />
                            )}
                            <span className="truncate font-medium text-[#F4F7FA]">
                              {formatComboDisplay(slot.partIds, locale)}
                            </span>
                          </div>
                          {lineInfo && (
                            <span
                              className={`shrink-0 rounded border px-1.5 py-0.5 font-mono-num text-[10px] font-bold ${lineInfo.badgeClass}`}
                            >
                              {lineInfo.short}
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Personal Garage Combat Telemetry Badge Bar */}
                  {(() => {
                    const stats = item.combatStats;
                    if (!stats || (stats.tournamentsEntered === 0 && stats.matchesPlayed === 0)) {
                      return (
                        <div
                          data-testid={`garage-combat-stats-${itemIdx}`}
                          className="flex items-center justify-between gap-2 rounded-xl border border-dashed border-white/10 bg-[#070B13] px-3 py-2 text-[11px] text-[#6E7E94]"
                        >
                          <span>
                            {isEN
                              ? 'Unplayed in tournaments · Equip when joining to auto-track win rate'
                              : isCN
                                ? '尚未上阵实战 · 报名参赛一键套用后自动记录出赛与胜率'
                                : '尚未上陣實戰 · 報名參賽一鍵套用後自動記錄出賽與勝率'}
                          </span>
                        </div>
                      );
                    }
                    const wrPct = (stats.matchWinRate * 100).toFixed(1);
                    const wrColor =
                      stats.matchWinRate >= 0.55
                        ? 'text-[#10B981]'
                        : stats.matchWinRate >= 0.45
                          ? 'text-[#00D4FF]'
                          : 'text-[#FF8CA0]';
                    return (
                      <div
                        data-testid={`garage-combat-stats-${itemIdx}`}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#00D4FF]/25 bg-gradient-to-r from-[#00D4FF]/8 via-[#070C16] to-[#FFB020]/6 px-3 py-2 text-[11px]"
                      >
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-mono-num">
                          <span className="text-[#A6B4C8]">
                            {isEN ? 'Events' : isCN ? '参战' : '參戰'}{' '}
                            <strong className="text-[#F4F7FA]">{stats.tournamentsEntered}</strong>
                          </span>
                          {stats.matchesPlayed > 0 ? (
                            <span className={`font-extrabold ${wrColor}`}>
                              {stats.matchWins}W-{stats.matchLosses}L ({wrPct}%)
                            </span>
                          ) : (
                            <span className="text-[#8B97A8]">
                              {isEN ? 'Awaiting match results' : isCN ? '等待首场对局结算' : '等待首場對局結算'}
                            </span>
                          )}
                          {stats.verifiedBoutWins > 0 && stats.topFinishType && (
                            <span className="rounded bg-[#FFB020]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#FFB020]">
                              {stats.topFinishType} · {stats.verifiedBoutWins}
                              {isEN ? ' bouts W' : isCN ? ' 小局胜' : ' 小局勝'}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5">
                          {stats.bestPlacement && (
                            <span className="inline-flex items-center gap-1 rounded-full border border-[#FFB020]/45 bg-[#FFB020]/15 px-2 py-0.5 text-[10px] font-extrabold text-[#FFB020]">
                              <Trophy size={11} weight="fill" />
                              <span>{stats.bestPlacement}</span>
                            </span>
                          )}
                          {stats.matchMode === 'PARTIAL_COMBO' && (
                            <span className="rounded-full border border-white/15 bg-white/5 px-1.5 py-0.5 text-[9px] text-[#8B97A8]">
                              {isEN ? 'Core Match' : isCN ? '核心组合实绩' : '核心組合實績'}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })()}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="rounded-2xl border border-white/6 bg-[#05070B] py-10 text-center text-xs text-[#6E7E94]">
            {t('profile.garageEmpty')}
          </div>
        )}
      </div>

      {/* Joined & Organized Tournaments + Check-in Tickets */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="bezel-card rounded-3xl p-6 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-[#F4F7FA]">
            <Trophy size={17} className="text-[#FFB020]" />
            <span>{t('profile.joinedTitle', { n: profile.tournamentsJoined.length })}</span>
          </div>
          {profile.tournamentsJoined.length > 0 ? (
            <div className="space-y-2.5">
              {profile.tournamentsJoined.map((item) => (
                <div
                  key={`${item.tournamentId}-${item.playerId}`}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/8 bg-[#05070B] p-3.5 text-xs"
                >
                  <div>
                    <div className="font-bold text-[#F4F7FA]">{item.name}</div>
                    <div className="mt-0.5 font-mono-num text-[11px] text-[#8B97A8]">
                      {item.city} · {item.wins}W-{item.losses}L · {item.placement}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {isSelf && (
                      <button
                        type="button"
                        onClick={() => void openTicketQr(item.name, `${item.joinCode}-${item.playerId}`)}
                        className="inline-flex items-center gap-1 rounded-full border border-[#10B981]/35 bg-[#10B981]/10 px-3 py-1 text-[11px] font-bold text-[#10B981]"
                      >
                        <QrCode size={13} />
                        <span>{t('profile.checkInCode')}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => onNavigate(`/tournaments/${item.tournamentId}`)}
                      className="inline-flex items-center gap-1 rounded-full border border-white/12 px-3 py-1 text-[11px] font-semibold text-[#00D4FF]"
                    >
                      <span>{t('profile.liveBtn')}</span>
                      <ArrowUpRight size={12} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-[#6E7E94]">{t('profile.joinedEmpty')}</p>
          )}
        </div>

        <div className="bezel-card rounded-3xl p-6 space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-[#F4F7FA]">
            <QrCode size={17} className="text-[#00D4FF]" />
            <span>{t('profile.organizedTitle', { n: profile.tournamentsOrganized.length })}</span>
          </div>
          {profile.tournamentsOrganized.length > 0 ? (
            <div className="space-y-2.5">
              {profile.tournamentsOrganized.map((item) => (
                <div
                  key={item.tournamentId}
                  className="flex items-center justify-between gap-2 rounded-2xl border border-white/8 bg-[#05070B] p-3.5 text-xs"
                >
                  <div>
                    <div className="font-bold text-[#F4F7FA]">{item.name}</div>
                    <div className="mt-0.5 font-mono-num text-[11px] text-[#8B97A8]">
                      {item.city} · {item.playerCount}/{item.seatCap} {t('common.playersUnit')} · {item.joinCode}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate(`/tournaments/${item.tournamentId}`)}
                    className="rounded-full bg-[#00D4FF]/14 border border-[#00D4FF]/35 px-3 py-1 text-[11px] font-bold text-[#00D4FF]"
                  >
                    {t('profile.manageEvent')}
                  </button>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-xs text-[#6E7E94]">{t('profile.organizedEmpty')}</p>
          )}
        </div>
      </div>

      {/* Apple Guideline 5.1.1(v) Account Safety, Privacy & Permanent Account Deletion */}
      {isSelf && (
        <div
          data-testid="profile-account-safety-card"
          className="bezel-card rounded-3xl p-6 space-y-4 border border-white/10"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="font-display text-sm font-bold text-[#F4F7FA]">
                {safetyCopy.safetyTitle}
              </h3>
              <p className="mt-1 text-xs text-[#8B97A8]">
                {safetyCopy.safetyDesc}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigate('/privacy')}
                className="rounded-full border border-white/12 bg-[#05070B] px-3.5 py-1.5 text-xs font-bold text-[#A6B4C8] hover:border-[#00D4FF]/50 hover:text-white transition"
              >
                {safetyCopy.privacyBtn}
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/support')}
                className="rounded-full border border-white/12 bg-[#05070B] px-3.5 py-1.5 text-xs font-bold text-[#A6B4C8] hover:border-[#00D4FF]/50 hover:text-white transition"
              >
                {safetyCopy.supportBtn}
              </button>
              <button
                type="button"
                data-testid="open-delete-account-btn"
                onClick={() => {
                  setDeleteConfirmInput('');
                  setDeleteError(null);
                  setDeleteDialogOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-full border border-[#FF3B5C]/45 bg-[#FF3B5C]/12 px-3.5 py-1.5 text-xs font-bold text-[#FF3B5C] hover:bg-[#FF3B5C]/22 transition"
              >
                <Trash size={13} weight="bold" />
                <span>{safetyCopy.deleteBtn}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {deleteDialogOpen && (
        <div
          className="safe-modal-backdrop fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/80 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          onClick={() => !deleteBusy && setDeleteDialogOpen(false)}
        >
          <div className="bezel-outer my-auto w-full max-w-md" onClick={(e) => e.stopPropagation()}>
            <div className="bezel-inner p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="font-display text-base font-extrabold text-[#FF3B5C]">
                  {safetyCopy.deleteModalTitle}
                </h3>
                <button
                  type="button"
                  disabled={deleteBusy}
                  onClick={() => setDeleteDialogOpen(false)}
                  className="rounded-full border border-white/10 p-1.5 text-[#A6B4C8]"
                >
                  <X size={14} />
                </button>
              </div>
              <p className="text-xs leading-relaxed text-[#CBD5E1]">
                {safetyCopy.deleteModalDesc}
              </p>
              <input
                type="text"
                data-testid="delete-account-confirm-input"
                value={deleteConfirmInput}
                onChange={(e) => {
                  setDeleteError(null);
                  setDeleteConfirmInput(e.target.value);
                }}
                placeholder="DELETE"
                className="w-full rounded-xl border border-[#FF3B5C]/40 bg-[#05070B] px-3.5 py-2.5 font-mono-num text-sm uppercase text-[#F4F7FA] focus:border-[#FF3B5C] focus:outline-none"
              />
              {deleteError && (
                <div className="rounded-xl border border-[#FF3B5C]/40 bg-[#FF3B5C]/12 px-3 py-2 text-xs text-[#FF3B5C]">
                  {deleteError}
                </div>
              )}
              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  disabled={deleteBusy}
                  onClick={() => setDeleteDialogOpen(false)}
                  className="rounded-full border border-white/12 px-4 py-2 text-xs font-bold text-[#A6B4C8]"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="button"
                  data-testid="confirm-delete-account-btn"
                  disabled={deleteBusy || deleteConfirmInput.trim().toUpperCase() !== 'DELETE'}
                  onClick={async () => {
                    if (deleteBusyRef.current) return;
                    deleteBusyRef.current = true;
                    setDeleteBusy(true);
                    setDeleteError(null);
                    try {
                      await deleteAccount(deleteConfirmInput);
                      setDeleteDialogOpen(false);
                      onNavigate('/');
                    } catch (err) {
                      setDeleteError(
                        err instanceof Error ? err.message : safetyCopy.deleteFailed,
                      );
                    } finally {
                      deleteBusyRef.current = false;
                      setDeleteBusy(false);
                    }
                  }}
                  className="rounded-full bg-[#FF3B5C] px-5 py-2 text-xs font-extrabold text-white disabled:opacity-40"
                >
                  {deleteBusy ? '...' : safetyCopy.confirmDeleteBtn}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Inline Pure-Text 3on3 Loadout Editor Modal */}
      <TextDeckEditorModal
        open={deckModalOpen}
        title={editingLoadout ? `${t('common.edit')}: ${editingLoadout.name}` : t('profile.addLoadout')}
        subtitle={t('join.modeCustomSub')}
        showLoadoutMetadata
        initialSlots={editingLoadout?.slots ?? null}
        initialLoadoutName={editingLoadout?.name ?? ''}
        initialLoadoutNotes={editingLoadout?.notes ?? ''}
        initialIsPublic={editingLoadout?.isPublic ?? true}
        confirmLabel={t('common.save')}
        onClose={() => {
          setDeckModalOpen(false);
          setEditingLoadout(null);
        }}
        onSave={async ({ slots, name, notes, isPublic }) => {
          await api.saveGarageLoadout({
            name: name || '3on3 Deck',
            notes,
            isPublic,
            slots,
          });
          if (editingLoadout) {
            await api.deleteGarageLoadout(editingLoadout.loadoutId).catch(() => {});
          }
          const gRes = await api.listGarage();
          setGarage(gRes.loadouts);
          setStatusMsg(`${name || '3on3 Deck'} — ${t('common.save')}`);
        }}
      />

      {/* Personal Blader Profile Share Card */}
      <PersonalCardSheet
        open={personalCardOpen}
        onClose={() => setPersonalCardOpen(false)}
        mode="PROFILE"
        bladerName={profile.displayName}
        bladerHandle={profile.handle}
        tournamentName={profile.homeDistrict}
        placementLabel={`Glicko-2 ${Math.round(profile.glickoRating.rating)}`}
        recordLabel={`${totalWins}W-${totalLosses}L · ${profile.glickoRating.matchesPlayed} ${t('profile.matchesUnit')}`}
        deckLines={profileDeckLines}
        shareUrl={profileShareUrl}
        locale={locale}
      />

      {/* White-Backed Check-In QR Ticket Modal */}
      {qrTicketModal && (
        <div
          className="safe-modal-backdrop fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/80 backdrop-blur-md"
          onClick={() => setQrTicketModal(null)}
        >
          <div className="bezel-outer my-auto w-full max-w-xs" onClick={(e) => e.stopPropagation()}>
            <div className="bezel-inner p-6 text-center space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-[#F4F7FA]">
                  {t('profile.ticketModalTitle')}
                </span>
                <button
                  type="button"
                  onClick={() => setQrTicketModal(null)}
                  className="rounded-full border border-white/10 p-1 text-[#A6B4C8]"
                >
                  <X size={14} />
                </button>
              </div>
              <div className="text-sm font-bold text-[#00D4FF]">{qrTicketModal.title}</div>
              <div className="flex flex-col items-center rounded-2xl bg-white p-4">
                <img src={qrTicketModal.qrDataUrl} alt="QR" className="h-44 w-44" />
                <div className="mt-2 font-mono-num text-xs font-bold text-[#05070B]">
                  {qrTicketModal.code}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
