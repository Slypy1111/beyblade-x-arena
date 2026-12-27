import { ArrowLeft, EnvelopeSimple, ShieldCheck, Trash, WarningCircle } from '@phosphor-icons/react';
import { useI18n, type AppLocale } from '../lib/i18n.tsx';

interface LegalSupportViewProps {
  mode: 'privacy' | 'support';
  onNavigate: (path: string) => void;
}

const LEGAL_COPY: Record<
  AppLocale,
  {
    backHome: string;
    privacyTitle: string;
    p1Title: string;
    p1Body: string;
    p2Title: string;
    p2Body: string;
    p3Title: string;
    p3Body: string;
    p4Title: string;
    p4Body: string;
    disclaimer: string;
    supportTitle: string;
    supportIntro: string;
    emailSub: string;
    deleteTitle: string;
    deleteSub: string;
    ugcTitle: string;
    ugcBody: string;
    readPrivacy: string;
  }
> = {
  'zh-HK': {
    backHome: '返回首頁',
    privacyTitle: '私隱政策（Privacy Policy）',
    p1Title: '1. 我們收集的資料',
    p1Body:
      'BX Arena 僅收集營運陀螺賽事所需的最小資料：你主動提供的登入電郵（用於 6 位驗證碼登入）、自訂暱稱、地區、俱樂部與 3on3 陀螺配裝資料，以及由主辦方與裁判錄入的公開賽事比分紀錄。我們不出售個人資料，亦不接入第三方廣告追蹤 SDK。',
    p2Title: '2. 相機與定位權限用途',
    p2Body:
      '應用程式僅在你主動點擊「掃描賽事 QR 碼」時請求相機權限，影像僅於本機即時解碼報名邀請碼，絕不上傳或儲存。定位權限僅在你主動點擊門市頁「離我最近」時用於計算附近場館距離，絕不於背景追蹤位置。',
    p3Title: '3. 跨端資料同步與安全儲存',
    p3Body:
      '所有連線全程經 HTTPS/TLS 加密傳輸，登入憑證以雜湊方式儲存並透過 Cloudflare 邊緣網路及加密備份保存。',
    p4Title: '4. 自助刪除帳號與資料權利',
    p4Body:
      '你可隨時在 App 內前往「我的主頁 → 帳號安全 → 永久刪除帳號」即時刪除所有個人資料、登入工作階段與配裝庫（已完賽之歷史對陣僅保留匿名「Deleted Blader」以維持賽程完整性），或電郵至 support@bxarena.com 要求協助。',
    disclaimer:
      '獨立社群聲明：BX Arena 為獨立玩家社群賽事工具平台，與 Takara Tomy 或 Hasbro 並無官方關聯或背書。',
    supportTitle: '技術支援與社群安全中心',
    supportIntro:
      '如遇賽事同步、登入驗證碼、iOS / Android / 微信小程序帳號互通或內容舉報問題，請隨時聯絡我們：',
    emailSub: '一般技術支援與商戶認證（24 小時內回覆）',
    deleteTitle: '自助刪除帳號',
    deleteSub: '前往個人主頁立即永久刪除資料',
    ugcTitle: '社群舉報與濫用處理（24 小時 SLA）',
    ugcBody:
      '所有討論區貼文與俱樂部公告均內置一鍵「舉報 / 屏蔽作者」按鈕；屏蔽後相關內容立即於你的介面隱藏，我們將於 24 小時內人工覆核所有舉報並下架違規內容。',
    readPrivacy: '查閱私隱政策',
  },
  'zh-TW': {
    backHome: '返回首頁',
    privacyTitle: '隱私權政策（Privacy Policy）',
    p1Title: '1. 我們收集的資料',
    p1Body:
      'BX Arena 僅收集營運陀螺賽事所需的最小資料：你主動提供的登入電子郵件（用於 6 位驗證碼登入）、自訂暱稱、地區、俱樂部與 3on3 陀螺配裝資料，以及由主辦單位與裁判登錄的公開賽事比分紀錄。我們不出售個人資料，亦不接入第三方廣告追蹤 SDK。',
    p2Title: '2. 相機與定位權限用途',
    p2Body:
      '應用程式僅在你主動點擊「掃描賽事 QR Code」時請求相機權限，影像僅於本機即時解碼報名邀請碼，絕不上傳或儲存。定位權限僅在你主動點擊門市頁「離我最近」時用於計算附近場館距離，絕不於背景追蹤位置。',
    p3Title: '3. 跨端資料同步與安全儲存',
    p3Body:
      '所有連線全程經 HTTPS/TLS 加密傳輸，登入憑證以雜湊方式儲存並透過 Cloudflare 邊緣網路及加密備份保存。',
    p4Title: '4. 自助刪除帳號與資料權利',
    p4Body:
      '你可隨時在 App 內前往「個人主頁 → 帳號安全 → 永久刪除帳號」即時刪除所有個人資料、登入工作階段與配裝庫（已完賽之歷史對陣僅保留匿名「Deleted Blader」以維持賽程完整性），或寄信至 support@bxarena.com 要求協助。',
    disclaimer:
      '獨立社群聲明：BX Arena 為獨立玩家社群賽事工具平台，與 Takara Tomy 或 Hasbro 並無官方關聯或背書。',
    supportTitle: '技術支援與社群安全中心',
    supportIntro:
      '如遇賽事同步、登入驗證碼、iOS / Android / 微信小程序帳號互通或內容檢舉問題，請隨時聯絡我們：',
    emailSub: '一般技術支援與門市認證（24 小時內回覆）',
    deleteTitle: '自助刪除帳號',
    deleteSub: '前往個人主頁立即永久刪除資料',
    ugcTitle: '社群檢舉與濫用處理（24 小時 SLA）',
    ugcBody:
      '所有討論區貼文與俱樂部公告均內建一鍵「檢舉 / 封鎖作者」按鈕；封鎖後相關內容立即於你的介面隱藏，我們將於 24 小時內人工覆核所有檢舉並下架違規內容。',
    readPrivacy: '查閱隱私權政策',
  },
  'zh-CN': {
    backHome: '返回首页',
    privacyTitle: '隐私政策（Privacy Policy）',
    p1Title: '1. 我们收集的数据',
    p1Body:
      'BX Arena 仅收集运营陀螺赛事所需的最小数据：你主动提供的登录邮箱（用于 6 位验证码登录）、自定义昵称、地区、俱乐部与 3on3 陀螺配装数据，以及由主办方与裁判录入的公开赛事比分记录。我们不出售个人数据，也不接入第三方广告追踪 SDK。',
    p2Title: '2. 相机与定位权限用途',
    p2Body:
      '应用仅在你主动点击「扫码报名赛事」时请求相机权限，画面仅在本地实时解码报名邀请码，绝不上传或存储。定位权限仅在你主动点击门店页「离我最近」时用于计算附近场馆距离，绝不在后台追踪位置。',
    p3Title: '3. 跨端数据同步与安全存储',
    p3Body:
      '所有连接全程经 HTTPS/TLS 加密传输，登录凭证以哈希方式存储并通过 Cloudflare 边缘网络及加密备份保存。',
    p4Title: '4. 自助删除账号与数据权利',
    p4Body:
      '你可随时在 App 内前往「个人主页 → 账号安全 → 永久删除账号」即时删除所有个人数据、登录会话与配装库（已完赛历史对阵仅保留匿名「Deleted Blader」以维持赛程完整性），或发邮件至 support@bxarena.com 联系协助。',
    disclaimer:
      '独立社群声明：BX Arena 为独立玩家社群赛事工具平台，与 Takara Tomy 或 Hasbro 并无官方关联或背书。',
    supportTitle: '技术支持与社群安全中心',
    supportIntro:
      '如遇赛事同步、登录验证码、iOS / Android / 微信小程序账号互通或内容举报问题，请随时联系我们：',
    emailSub: '一般技术支持与商户认证（24 小时内回复）',
    deleteTitle: '自助删除账号',
    deleteSub: '前往个人主页立即永久删除数据',
    ugcTitle: '社群举报与滥用处理（24 小时 SLA）',
    ugcBody:
      '所有讨论区帖子与俱乐部公告均内置一键「举报 / 屏蔽作者」按钮；屏蔽后相关内容立即从你的界面隐藏，我们将在 24 小时内人工复核所有举报并下架违规内容。',
    readPrivacy: '查阅隐私政策',
  },
  en: {
    backHome: 'Back to Home',
    privacyTitle: 'Privacy Policy',
    p1Title: '1. Data We Collect',
    p1Body:
      'BX Arena collects only the minimum data needed to run live tournaments: your sign-in email (for 6-digit OTP verification), display name, handle, home district, saved 3on3 loadouts, club memberships, and match score records submitted by organizers and judges. We never sell personal data and embed zero third-party ad-tracking SDKs.',
    p2Title: '2. Camera & Location Access',
    p2Body:
      'Camera permission is requested strictly when you tap "Scan Tournament QR" and frames are decoded locally on-device with zero upload. Location permission is optional and requested only when you tap "Near Me" in the Shops directory to sort nearby venues by distance; location is never tracked in the background.',
    p3Title: '3. Data Storage & Security',
    p3Body:
      'All client-server traffic is encrypted via HTTPS/TLS. Session tokens are stored hashed, and tournament records are durably backed up on encrypted Cloudflare infrastructure.',
    p4Title: '4. Account Deletion & Your Rights',
    p4Body:
      'You can permanently delete your account at any time in-app via Profile → Account Safety → Delete Account. All sessions, link codes, email, and saved loadouts are immediately erased (completed historical brackets retain anonymized "Deleted Blader" entries for mathematical integrity). You may also email support@bxarena.com.',
    disclaimer:
      'Independent Community Disclaimer: BX Arena is an independent community tournament platform and is not affiliated with, sponsored, or endorsed by Takara Tomy Co., Ltd. or Hasbro, Inc.',
    supportTitle: 'Support & Community Safety',
    supportIntro:
      'Need help with live tournament sync, email login codes, cross-platform account linking, or content moderation? Reach our team directly:',
    emailSub: 'General support & organizer verification (24h SLA)',
    deleteTitle: 'Self-Service Account Deletion',
    deleteSub: 'Go to Profile to permanently erase your account',
    ugcTitle: 'UGC Reporting & Abuse Moderation (24h SLA)',
    ugcBody:
      'Every discussion post and club announcement includes a Report & Block button. Blocking immediately hides content from that author, and our moderation team reviews all reports within 24 hours.',
    readPrivacy: 'Read Privacy Policy',
  },
  ja: {
    backHome: 'ホームに戻る',
    privacyTitle: 'プライバシーポリシー',
    p1Title: '1. 収集するデータ',
    p1Body:
      'BX Arenaは大会運営に必要な最小限のデータのみ収集します：ログイン用メールアドレス（6桁OTP認証）、表示名、ハンドル、活動地域、保存済み3on3デッキ、クラブ所属、審判・主催者による試合スコア記録。個人データの販売や第三者広告トラッキングSDKの導入は一切行いません。',
    p2Title: '2. カメラ権限の利用目的',
    p2Body:
      'カメラ権限は「大会QRをスキャン」をタップした際にのみ要求され、映像は端末内でリアルタイムにQRコードを解析する目的のみに使用し、アップロードや保存は一切行いません。',
    p3Title: '3. データ保護とセキュリティ',
    p3Body:
      'すべての通信はHTTPS/TLSで暗号化され、セッショントークンはハッシュ化して安全に保管されます。',
    p4Title: '4. アカウント削除とデータ権利',
    p4Body:
      'アプリ内の「マイページ → アカウント安全 → アカウントを完全削除」からいつでも即時削除できます（完了済み大会の履歴のみ整合性維持のため「Deleted Blader」として匿名化されます）。support@bxarena.com へのお問い合わせも可能です。',
    disclaimer:
      '独立コミュニティ表記：BX Arenaは独立したプレイヤーコミュニティ向け大会ツールであり、株式会社タカラトミーまたはHasbro社とは公式な提携・関係はありません。',
    supportTitle: 'サポート＆コミュニティ安全センター',
    supportIntro:
      '大会同期、メール認証コード、クロスプラットフォーム連携、通報対応に関するお問い合わせはこちら：',
    emailSub: '一般サポート・店舗認証（24時間以内に返信）',
    deleteTitle: 'セルフアカウント削除',
    deleteSub: 'マイページから個人データを即時削除',
    ugcTitle: 'UGC通報とモデレーション対応（24時間SLA）',
    ugcBody:
      'すべての投稿・クラブお知らせに通報・ブロック機能を備えています。ブロック時は即時非表示となり、通報内容は24時間以内に確認・対応します。',
    readPrivacy: 'プライバシーポリシーを読む',
  },
  th: {
    backHome: 'กลับหน้าหลัก',
    privacyTitle: 'นโยบายความเป็นส่วนตัว (Privacy Policy)',
    p1Title: '1. ข้อมูลที่เราจัดเก็บ',
    p1Body:
      'BX Arena จัดเก็บเฉพาะข้อมูลขั้นต่ำที่จำเป็นต่อการจัดการแข่งขัน ได้แก่ อีเมลสำหรับยืนยันรหัส OTP 6 หลัก ชื่อแสดง แฮนเดิล พื้นที่ เด็ค 3on3 ที่บันทึก สมาชิกคลับ และบันทึกคะแนนการแข่งขัน เราไม่ขายข้อมูลส่วนบุคคลและไม่ใช้ SDK ติดตามโฆษณา',
    p2Title: '2. การเข้าถึงกล้อง',
    p2Body:
      'แอปจะขอสิทธิ์กล้องเฉพาะเมื่อคุณกด "สแกน QR สมัครแข่ง" ภาพจะถูกถอดรหัสบนอุปกรณ์ทันทีและไม่ถูกอัปโหลดหรือจัดเก็บใดๆ',
    p3Title: '3. ความปลอดภัยและการจัดเก็บข้อมูล',
    p3Body:
      'การเชื่อมต่อทั้งหมดเข้ารหัสผ่าน HTTPS/TLS และโทเค็นเซสชันถูกจัดเก็บแบบแฮชบนโครงสร้างพื้นฐานที่ปลอดภัย',
    p4Title: '4. การลบบัญชีด้วยตนเองและสิทธิ์ข้อมูล',
    p4Body:
      'คุณสามารถลบบัญชีถาวรได้ตลอดเวลาผ่านหน้า โปรไฟล์ → ความปลอดภัยบัญชี → ลบบัญชีถาวร หรือติดต่อ support@bxarena.com',
    disclaimer:
      'ข้อสงวนสิทธิ์คอมมูนิตี้อิสระ: BX Arena เป็นแพลตฟอร์มเครื่องมือแข่งขันอิสระ ไม่มีส่วนเกี่ยวข้องหรือได้รับการรับรองจาก Takara Tomy หรือ Hasbro',
    supportTitle: 'ศูนย์ช่วยเหลือและความปลอดภัยคอมมูนิตี้',
    supportIntro:
      'หากพบปัญหาด้านการซิงก์การแข่งขัน รหัส OTP การเชื่อมบัญชีข้ามแพลตฟอร์ม หรือการรายงานเนื้อหา ติดต่อทีมงานได้ที่:',
    emailSub: 'ช่วยเหลือทั่วไปและการรับรองร้านค้า (ตอบกลับภายใน 24 ชม.)',
    deleteTitle: 'ลบบัญชีด้วยตนเอง',
    deleteSub: 'ไปที่หน้าโปรไฟล์เพื่อลบข้อมูลถาวรทันที',
    ugcTitle: 'การรายงานและดูแลเนื้อหาชุมชน (SLA 24 ชม.)',
    ugcBody:
      'ทุกโพสต์และประกาศคลับมีปุ่มรายงาน/บล็อกผู้เขียน เมื่อบล็อกเนื้อหาจะถูกซ่อนทันที และทีมงานจะตรวจสอบภายใน 24 ชั่วโมง',
    readPrivacy: 'อ่านนโยบายความเป็นส่วนตัว',
  },
};

export function LegalSupportView({ mode, onNavigate }: LegalSupportViewProps) {
  const { locale } = useI18n();
  const copy = LEGAL_COPY[locale] ?? LEGAL_COPY['zh-HK'];

  if (mode === 'privacy') {
    return (
      <div className="mx-auto max-w-3xl px-5 py-10 space-y-6">
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="inline-flex items-center gap-2 rounded-full border border-white/12 bg-[#0B0F17] px-4 py-2 text-xs font-bold text-[#A6B4C8] hover:border-[#00D4FF]/50 hover:text-white transition"
        >
          <ArrowLeft size={14} weight="bold" />
          <span>{copy.backHome}</span>
        </button>

        <section className="bezel-card rounded-3xl p-6 sm:p-8 space-y-5">
          <div className="inline-flex items-center gap-2 rounded-full border border-[#00D4FF]/35 bg-[#00D4FF]/10 px-3 py-1 text-[11px] font-bold text-[#00D4FF]">
            <ShieldCheck size={14} weight="fill" />
            <span>BX ARENA · PRIVACY POLICY</span>
          </div>
          <h1 className="font-display text-2xl font-extrabold text-[#F4F7FA]">
            {copy.privacyTitle}
          </h1>
          <p className="text-xs text-[#8B97A8]">
            Effective Date: 2026-12-26 · Domain: https://bxarena.com · Contact: support@bxarena.com
          </p>

          <div className="space-y-4 text-sm leading-relaxed text-[#CBD5E1]">
            <div className="space-y-1.5">
              <h2 className="font-bold text-[#F4F7FA]">{copy.p1Title}</h2>
              <p>{copy.p1Body}</p>
            </div>

            <div className="space-y-1.5">
              <h2 className="font-bold text-[#F4F7FA]">{copy.p2Title}</h2>
              <p>{copy.p2Body}</p>
            </div>

            <div className="space-y-1.5">
              <h2 className="font-bold text-[#F4F7FA]">{copy.p3Title}</h2>
              <p>{copy.p3Body}</p>
            </div>

            <div className="space-y-1.5">
              <h2 className="font-bold text-[#F4F7FA]">{copy.p4Title}</h2>
              <p>{copy.p4Body}</p>
            </div>

            <div className="rounded-2xl border border-white/10 bg-[#05070B] p-4 text-xs text-[#94A3B8]">
              {copy.disclaimer}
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
        <span>{copy.backHome}</span>
      </button>

      <section className="bezel-card rounded-3xl p-6 sm:p-8 space-y-5">
        <div className="inline-flex items-center gap-2 rounded-full border border-[#10B981]/35 bg-[#10B981]/10 px-3 py-1 text-[11px] font-bold text-[#10B981]">
          <EnvelopeSimple size={14} weight="fill" />
          <span>BX ARENA · SUPPORT & SAFETY</span>
        </div>
        <h1 className="font-display text-2xl font-extrabold text-[#F4F7FA]">
          {copy.supportTitle}
        </h1>
        <p className="text-sm leading-relaxed text-[#CBD5E1]">{copy.supportIntro}</p>

        <div className="grid gap-3 sm:grid-cols-2">
          <a
            href="mailto:support@bxarena.com"
            className="flex items-center gap-3 rounded-2xl border border-[#00D4FF]/35 bg-[#00D4FF]/10 p-4 text-sm font-bold text-[#00D4FF] hover:bg-[#00D4FF]/18 transition"
          >
            <EnvelopeSimple size={20} weight="fill" />
            <div>
              <div>support@bxarena.com</div>
              <div className="text-[11px] font-normal text-[#A6B4C8]">{copy.emailSub}</div>
            </div>
          </a>

          <button
            type="button"
            onClick={() => onNavigate('/me')}
            className="flex items-center gap-3 rounded-2xl border border-[#FF3B5C]/35 bg-[#FF3B5C]/10 p-4 text-left text-sm font-bold text-[#FF3B5C] hover:bg-[#FF3B5C]/18 transition"
          >
            <Trash size={20} weight="fill" />
            <div>
              <div>{copy.deleteTitle}</div>
              <div className="text-[11px] font-normal text-[#A6B4C8]">{copy.deleteSub}</div>
            </div>
          </button>
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#05070B] p-4 space-y-2 text-xs text-[#A6B4C8]">
          <div className="flex items-center gap-2 font-bold text-[#F4F7FA]">
            <WarningCircle size={15} className="text-[#FFB020]" />
            <span>{copy.ugcTitle}</span>
          </div>
          <p>{copy.ugcBody}</p>
        </div>

        <div className="flex flex-wrap gap-3 pt-2 text-xs">
          <button
            type="button"
            onClick={() => onNavigate('/privacy')}
            className="font-bold text-[#00D4FF] underline underline-offset-4"
          >
            {copy.readPrivacy}
          </button>
          <span className="text-[#475569]">·</span>
          <span className="font-mono-num text-[#6E7E94]">BX Arena v1.0.0 · https://bxarena.com</span>
        </div>
      </section>
    </div>
  );
}
