import { ArrowLeft, EnvelopeSimple, ShieldCheck, Trash, WarningCircle } from '@phosphor-icons/react';
import { useI18n } from '../lib/i18n.tsx';

interface LegalSupportViewProps {
  mode: 'privacy' | 'support';
  onNavigate: (path: string) => void;
}

export function LegalSupportView({ mode, onNavigate }: LegalSupportViewProps) {
  const { locale } = useI18n();
  const isZh = locale === 'zh-HK' || locale === 'zh-CN';

  if (mode === 'privacy') {
    return (
      <div className="mx-auto max-w-3xl px-5 py-10 space-y-6">
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="inline-flex items-center gap-2 rounded-full border border-white/12 bg-[#0B0F17] px-4 py-2 text-xs font-bold text-[#A6B4C8] hover:border-[#00D4FF]/50 hover:text-white transition"
        >
          <ArrowLeft size={14} weight="bold" />
          <span>{isZh ? '返回首頁' : 'Back to Home'}</span>
        </button>

        <section className="bezel-card rounded-3xl p-6 sm:p-8 space-y-5">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#00D4FF]/35 bg-[#00D4FF]/10 px-3 py-1 text-[11px] font-bold text-[#00D4FF]">
            <ShieldCheck size={14} weight="fill" />
            <span>BX ARENA · PRIVACY POLICY</span>
          </div>
          <h1 className="font-display text-2xl font-extrabold text-[#F4F7FA]">
            {isZh ? '私隱政策（Privacy Policy）' : 'Privacy Policy'}
          </h1>
          <p className="text-xs text-[#8B97A8]">
            Effective Date: 2026-12-26 · Domain: https://bxarena.com · Contact: support@bxarena.com
          </p>

          <div className="space-y-4 text-sm leading-relaxed text-[#CBD5E1]">
            <div className="space-y-1.5">
              <h2 className="font-bold text-[#F4F7FA]">
                {isZh ? '1. 我們收集的資料' : '1. Data We Collect'}
              </h2>
              <p>
                {isZh
                  ? 'BX Arena 僅收集營運陀螺賽事所需的最小資料：你主動提供的登入電郵（用於 6 位驗證碼登入）、自訂暱稱、地區、俱樂部與 3on3 陀螺配裝資料，以及由主辦方與裁判錄入的公開賽事比分紀錄。我們不出售個人資料，亦不接入第三方廣告追蹤 SDK。'
                  : 'BX Arena collects only the minimum data needed to run live tournaments: your sign-in email (for 6-digit OTP verification), display name, handle, home district, saved 3on3 loadouts, club memberships, and match score records submitted by organizers and judges. We never sell personal data and embed zero third-party ad-tracking SDKs.'}
              </p>
            </div>

            <div className="space-y-1.5">
              <h2 className="font-bold text-[#F4F7FA]">
                {isZh ? '2. 相機權限用途' : '2. Camera Access'}
              </h2>
              <p>
                {isZh
                  ? '應用程式僅在你主動點擊「掃描賽事 QR 碼」時請求相機權限，影像僅於本機即時解碼報名邀請碼，絕不上傳或儲存任何相機畫面。'
                  : 'Camera permission is requested strictly when you tap "Scan Tournament QR". Frames are decoded locally on-device for tournament join codes and are never uploaded or stored.'}
              </p>
            </div>

            <div className="space-y-1.5">
              <h2 className="font-bold text-[#F4F7FA]">
                {isZh ? '3. 跨端資料同步與安全儲存' : '3. Data Storage & Security'}
              </h2>
              <p>
                {isZh
                  ? '所有連線全程經 HTTPS/TLS 加密傳輸，登入憑證以雜湊方式儲存並透過 Cloudflare 邊緣網路及加密備份保存。'
                  : 'All client-server traffic is encrypted via HTTPS/TLS. Session tokens are stored hashed, and tournament records are durably backed up on encrypted Cloudflare infrastructure.'}
              </p>
            </div>

            <div className="space-y-1.5">
              <h2 className="font-bold text-[#F4F7FA]">
                {isZh ? '4. 自助刪除帳號與資料權利' : '4. Account Deletion & Your Rights'}
              </h2>
              <p>
                {isZh
                  ? '你可隨時在 App 內前往「我的主頁 → 帳號安全 → 永久刪除帳號」即時刪除所有個人資料、登入工作階段與配裝庫（已完賽之歷史對陣僅保留匿名「Deleted Blader」以維持賽程完整性），或電郵至 support@bxarena.com 要求協助。'
                  : 'You can permanently delete your account at any time in-app via Profile → Account Safety → Delete Account. All sessions, link codes, email, and saved loadouts are immediately erased (completed historical brackets retain anonymized "Deleted Blader" entries for mathematical integrity). You may also email support@bxarena.com.'}
              </p>
            </div>

            <div className="rounded-2xl border border-white/10 bg-[#05070B] p-4 text-xs text-[#94A3B8]">
              {isZh
                ? '獨立社群聲明：BX Arena 為獨立玩家社群賽事工具平台，與 Takara Tomy 或 Hasbro 並無官方關聯或背書。'
                : 'Independent Community Disclaimer: BX Arena is an independent community tournament platform and is not affiliated with, sponsored, or endorsed by Takara Tomy Co., Ltd. or Hasbro, Inc.'}
            </div>
          </div>
        </section>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-3xl px-5 py-10 space-y-6">
      <button
        type="button"
        onClick={() => onNavigate('/')}
        className="inline-flex items-center gap-2 rounded-full border border-white/12 bg-[#0B0F17] px-4 py-2 text-xs font-bold text-[#A6B4C8] hover:border-[#00D4FF]/50 hover:text-white transition"
      >
        <ArrowLeft size={14} weight="bold" />
        <span>{isZh ? '返回首頁' : 'Back to Home'}</span>
      </button>

      <section className="bezel-card rounded-3xl p-6 sm:p-8 space-y-5">
        <div className="inline-flex items-center gap-2 rounded-full border border-[#10B981]/35 bg-[#10B981]/10 px-3 py-1 text-[11px] font-bold text-[#10B981]">
          <EnvelopeSimple size={14} weight="fill" />
          <span>BX ARENA · SUPPORT & SAFETY</span>
        </div>
        <h1 className="font-display text-2xl font-extrabold text-[#F4F7FA]">
          {isZh ? '技術支援與社群安全中心' : 'Support & Community Safety'}
        </h1>
        <p className="text-sm leading-relaxed text-[#CBD5E1]">
          {isZh
            ? '如遇賽事同步、登入驗證碼、iOS / Android / 微信小程序帳號互通或內容舉報問題，請隨時聯絡我們：'
            : 'Need help with live tournament sync, email login codes, cross-platform account linking, or content moderation? Reach our team directly:'}
        </p>

        <div className="grid gap-3 sm:grid-cols-2">
          <a
            href="mailto:support@bxarena.com"
            className="flex items-center gap-3 rounded-2xl border border-[#00D4FF]/35 bg-[#00D4FF]/10 p-4 text-sm font-bold text-[#00D4FF] hover:bg-[#00D4FF]/18 transition"
          >
            <EnvelopeSimple size={20} weight="fill" />
            <div>
              <div>support@bxarena.com</div>
              <div className="text-[11px] font-normal text-[#A6B4C8]">
                {isZh ? '一般技術支援與商戶認證（24 小時內回覆）' : 'General support & organizer verification (24h SLA)'}
              </div>
            </div>
          </a>

          <button
            type="button"
            onClick={() => onNavigate('/me')}
            className="flex items-center gap-3 rounded-2xl border border-[#FF3B5C]/35 bg-[#FF3B5C]/10 p-4 text-left text-sm font-bold text-[#FF3B5C] hover:bg-[#FF3B5C]/18 transition"
          >
            <Trash size={20} weight="fill" />
            <div>
              <div>{isZh ? '自助刪除帳號' : 'Self-Service Account Deletion'}</div>
              <div className="text-[11px] font-normal text-[#A6B4C8]">
                {isZh ? '前往個人主頁立即永久刪除資料' : 'Go to Profile to permanently erase your account'}
              </div>
            </div>
          </button>
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#05070B] p-4 space-y-2 text-xs text-[#A6B4C8]">
          <div className="flex items-center gap-2 font-bold text-[#F4F7FA]">
            <WarningCircle size={15} className="text-[#FFB020]" />
            <span>{isZh ? '社群舉報與濫用處理（24 小時 SLA）' : 'UGC Reporting & Abuse Moderation (24h SLA)'}</span>
          </div>
          <p>
            {isZh
              ? '所有討論區貼文與俱樂部公告均內置一鍵「舉報 / 屏蔽作者」按鈕；屏蔽後相關內容立即於你的介面隱藏，我們將於 24 小時內人工覆核所有舉報並下架違規內容。'
              : 'Every discussion post and club announcement includes a Report & Block button. Blocking immediately hides content from that author, and our moderation team reviews all reports within 24 hours.'}
          </p>
        </div>

        <div className="flex flex-wrap gap-3 pt-2 text-xs">
          <button
            type="button"
            onClick={() => onNavigate('/privacy')}
            className="font-bold text-[#00D4FF] underline underline-offset-4"
          >
            {isZh ? '查閱私隱政策' : 'Read Privacy Policy'}
          </button>
          <span className="text-[#475569]">·</span>
          <span className="font-mono-num text-[#6E7E94]">BX Arena v1.0.0 · https://bxarena.com</span>
        </div>
      </section>
    </div>
  );
}
