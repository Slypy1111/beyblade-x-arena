import { Share } from '@capacitor/share';
import { isNativeCapacitor } from './runtimeConfig.ts';

export type ShareLocale = 'zh-HK' | 'zh-TW' | 'zh-CN' | 'en' | 'ja' | 'th';

export interface ShareLocaleConfig {
  code: ShareLocale;
  hashtags: readonly string[];
  aspect45Label: string;
  aspect916Label: string;
  qrOnlyLabel: string;
  nativeShareImageLabel: string;
  nativeShareFallbackLabel: string;
  downloadPngLabel: string;
  copyTextLabel: string;
  copiedTextLabel: string;
  copyLinkLabel: string;
  copiedLinkLabel: string;
  wechatJielongLabel: string;
  copiedJielongLabel: string;
  whatsappLabel: string;
  lineLabel: string;
  lineDesktopHint: string;
  xLabel: string;
  sharedFileToast: string;
  sharedLinkToast: string;
  unsupportedShareToast: string;
  renderingLabel: string;
  inviteBadge: string;
  resultBadge: string;
  ticketBadge: string;
  profileBadge: string;
  posterInviteHeader: string;
  posterInviteStatus: string;
  posterInviteCodeLabel: string;
  posterInviteFooter: string;
  posterSpecFormat: string;
  posterSpecCapacity: string;
  posterSpecDuration: string;
  posterSpecVenueNote: string;
  posterResultHeader: string;
  posterPodiumLabels: readonly [string, string, string, string];
  posterPendingLabel: string;
  posterRankingsTitle: (players: number, matches: number) => string;
  posterResultFooterTitle: string;
  posterResultFooterSub: string;
  posterCardTicketTitle: string;
  posterCardResultTitle: string;
  posterCardProfileTitle: string;
  posterCardDeckHeading: string;
  posterCardScanHint: string;
  posterCardPlacementLabel: string;
  posterCardRecordLabel: string;
  posterCardPointDiffLabel: string;
}

const VALID_LOCALES: ReadonlySet<string> = new Set(['zh-HK', 'zh-TW', 'zh-CN', 'en', 'ja', 'th']);

export function normalizeShareLocale(raw?: string | null): ShareLocale | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (VALID_LOCALES.has(trimmed)) {
    return trimmed as ShareLocale;
  }
  const lower = trimmed.toLowerCase().replace(/_/g, '-');
  if (lower.startsWith('th')) return 'th';
  if (lower.startsWith('ja')) return 'ja';
  if (lower.startsWith('en')) return 'en';
  if (
    lower === 'zh-cn' ||
    lower === 'zh-sg' ||
    lower.startsWith('zh-hans') ||
    lower === 'zh'
  ) {
    return 'zh-CN';
  }
  if (lower === 'zh-tw' || lower.startsWith('zh-tw-') || lower === 'zh-hant-tw') {
    return 'zh-TW';
  }
  if (
    lower === 'zh-hk' ||
    lower === 'zh-mo' ||
    lower.startsWith('zh-hant')
  ) {
    return 'zh-HK';
  }
  return null;
}

export function resolveActiveLocale(explicit?: string | null): ShareLocale {
  const fromExplicit = normalizeShareLocale(explicit);
  if (fromExplicit) return fromExplicit;

  if (typeof document !== 'undefined') {
    const fromHtml = normalizeShareLocale(document.documentElement?.lang);
    if (fromHtml) return fromHtml;
  }

  if (typeof window !== 'undefined') {
    try {
      const stored = window.localStorage.getItem('bxa_locale');
      const fromStorage = normalizeShareLocale(stored);
      if (fromStorage) return fromStorage;
    } catch {
      // Storage unavailable
    }
    const fromNav = normalizeShareLocale(window.navigator?.language);
    if (fromNav) return fromNav;
  }

  return 'zh-HK';
}

export const LOCALE_SHARE_CONFIG: Readonly<Record<ShareLocale, ShareLocaleConfig>> = {
  'zh-HK': {
    code: 'zh-HK',
    hashtags: ['爆旋陀螺X', 'BeybladeXHK'],
    aspect45Label: '4:5 群聊海報 (1080×1350)',
    aspect916Label: '9:16 限時動態 (1080×1920)',
    qrOnlyLabel: '純白底 QR 碼',
    nativeShareImageLabel: '一鍵分享圖片（手機原生）',
    nativeShareFallbackLabel: '系統分享連結與文案',
    downloadPngLabel: '下載 PNG',
    copyTextLabel: '複製群組文案',
    copiedTextLabel: '已複製文案',
    copyLinkLabel: '複製連結',
    copiedLinkLabel: '已複製連結',
    wechatJielongLabel: '複製群組接龍',
    copiedJielongLabel: '已複製接龍',
    whatsappLabel: 'WhatsApp',
    lineLabel: 'LINE',
    lineDesktopHint: '桌面版已同步複製文案，可直接貼上至 LINE 群組。',
    xLabel: 'X / Twitter',
    sharedFileToast: '已喚起系統原生分享圖片！',
    sharedLinkToast: '已喚起系統分享連結！',
    unsupportedShareToast: '此瀏覽器不支援原生傳圖，已自動複製群組文案並可按下載 PNG。',
    renderingLabel: '正在繪製高對比海報...',
    inviteBadge: '白底高對比 QR 群組海報已就緒',
    resultBadge: '高對比賽事戰報海報已就緒',
    ticketBadge: '個人參賽證卡已就緒',
    profileBadge: '個人榮譽名片卡已就緒',
    posterInviteHeader: 'BEYBLADE X ARENA',
    posterInviteStatus: '開放掃碼報名',
    posterInviteCodeLabel: '賽事報到邀請碼',
    posterInviteFooter: '掃描二維碼或長按儲存圖片轉發群組 · 免下載即時報名與配裝鎖定',
    posterSpecFormat: '賽制架構',
    posterSpecCapacity: '名額與賽道',
    posterSpecDuration: '預計總時長',
    posterSpecVenueNote: '現場資訊',
    posterResultHeader: 'BEYBLADE X ARENA · 賽事戰報',
    posterPodiumLabels: ['冠軍 1ST', '亞軍 2ND', '季軍 3RD', '殿軍 4TH'],
    posterPendingLabel: '待決出',
    posterRankingsTitle: (players, matches) =>
      `最終排名一覽（共 ${players} 位陀螺手 · ${matches} 場對局）`,
    posterResultFooterTitle: '掃碼查看完整淘汰樹與對戰紀錄',
    posterResultFooterSub: 'BEYBLADE X ARENA · 實時賽事數據與官方規範引擎',
    posterCardTicketTitle: 'OFFICIAL ENTRY PASS · 參賽證',
    posterCardResultTitle: 'TOURNAMENT HONOR CARD · 榮譽戰績卡',
    posterCardProfileTitle: 'BLADER PROFILE CARD · 陀螺手名片',
    posterCardDeckHeading: '3on3 鎖定配置單 (LOADOUT)',
    posterCardScanHint: '掃碼查看完整戰績與賽事主頁',
    posterCardPlacementLabel: '最終名次',
    posterCardRecordLabel: '勝負戰績',
    posterCardPointDiffLabel: '淨勝分差',
  },
  'zh-TW': {
    code: 'zh-TW',
    hashtags: ['戰鬥陀螺X', 'BeybladeXTW'],
    aspect45Label: '4:5 群組海報 (1080×1350)',
    aspect916Label: '9:16 限時動態 (1080×1920)',
    qrOnlyLabel: '純白底 QR Code',
    nativeShareImageLabel: '一鍵分享圖片（手機原生）',
    nativeShareFallbackLabel: '系統分享連結與文案',
    downloadPngLabel: '下載 PNG',
    copyTextLabel: '複製群組文案',
    copiedTextLabel: '已複製文案',
    copyLinkLabel: '複製連結',
    copiedLinkLabel: '已複製連結',
    wechatJielongLabel: '複製群組接龍',
    copiedJielongLabel: '已複製接龍',
    whatsappLabel: 'WhatsApp',
    lineLabel: 'LINE',
    lineDesktopHint: '桌面版已同步複製文案，可直接貼上至 LINE 群組。',
    xLabel: 'X / Twitter',
    sharedFileToast: '已開啟系統原生分享圖片！',
    sharedLinkToast: '已開啟系統分享連結！',
    unsupportedShareToast: '此瀏覽器不支援原生傳圖，已自動複製群組文案並可點下載 PNG。',
    renderingLabel: '正在繪製高對比海報...',
    inviteBadge: '白底高對比 QR Code 群組海報已就緒',
    resultBadge: '高對比賽事戰報海報已就緒',
    ticketBadge: '個人參賽證卡已就緒',
    profileBadge: '個人榮譽名片卡已就緒',
    posterInviteHeader: 'BEYBLADE X ARENA',
    posterInviteStatus: '開放掃描 QR 報名',
    posterInviteCodeLabel: '賽事報到邀請碼',
    posterInviteFooter: '掃描 QR Code 或長按儲存圖片轉發群組 · 免下載即時報名與配裝鎖定',
    posterSpecFormat: '賽制架構',
    posterSpecCapacity: '名額與對戰盤',
    posterSpecDuration: '預計總時長',
    posterSpecVenueNote: '現場資訊',
    posterResultHeader: 'BEYBLADE X ARENA · 賽事戰報',
    posterPodiumLabels: ['冠軍 1ST', '亞軍 2ND', '季軍 3RD', '殿軍 4TH'],
    posterPendingLabel: '待決出',
    posterRankingsTitle: (players, matches) =>
      `最終排名一覽（共 ${players} 位陀螺手 · ${matches} 場對局）`,
    posterResultFooterTitle: '掃描 QR Code 查看完整淘汰樹與對戰紀錄',
    posterResultFooterSub: 'BEYBLADE X ARENA · 即時賽事數據與官方規範引擎',
    posterCardTicketTitle: 'OFFICIAL ENTRY PASS · 參賽證',
    posterCardResultTitle: 'TOURNAMENT HONOR CARD · 榮譽戰績卡',
    posterCardProfileTitle: 'BLADER PROFILE CARD · 陀螺手名片',
    posterCardDeckHeading: '3on3 鎖定配置單 (LOADOUT)',
    posterCardScanHint: '掃描 QR Code 查看完整戰績與賽事主頁',
    posterCardPlacementLabel: '最終名次',
    posterCardRecordLabel: '勝負戰績',
    posterCardPointDiffLabel: '淨勝分差',
  },
  'zh-CN': {
    code: 'zh-CN',
    hashtags: ['爆旋陀螺X', '战斗陀螺X'],
    aspect45Label: '4:5 群聊海报 (1080×1350)',
    aspect916Label: '9:16 竖屏动态 (1080×1920)',
    qrOnlyLabel: '纯白底二维码',
    nativeShareImageLabel: '一键分享图片（手机原生）',
    nativeShareFallbackLabel: '系统分享链接与文案',
    downloadPngLabel: '下载 PNG',
    copyTextLabel: '复制群聊文案',
    copiedTextLabel: '已复制文案',
    copyLinkLabel: '复制链接',
    copiedLinkLabel: '已复制链接',
    wechatJielongLabel: '复制微信接龙',
    copiedJielongLabel: '已复制接龙',
    whatsappLabel: 'WhatsApp',
    lineLabel: 'LINE',
    lineDesktopHint: '桌面端已同步复制文案，可直接粘贴到聊天群。',
    xLabel: 'X / Twitter',
    sharedFileToast: '已唤起系统原生分享图片！',
    sharedLinkToast: '已唤起系统分享链接！',
    unsupportedShareToast: '当前浏览器不支持原生发图，已复制文案并可下载 PNG 转发。',
    renderingLabel: '正在生成高清对比海报...',
    inviteBadge: '纯白底高对比二维码海报已就绪',
    resultBadge: '高清赛事战报海报已就绪',
    ticketBadge: '个人参赛证卡已就绪',
    profileBadge: '个人荣誉战绩卡已就绪',
    posterInviteHeader: 'BEYBLADE X ARENA',
    posterInviteStatus: '开放扫码报名',
    posterInviteCodeLabel: '赛事报到邀请码',
    posterInviteFooter: '扫码或长按保存转发微信群 · 免下载在线报名与 3on3 锁定',
    posterSpecFormat: '赛制架构',
    posterSpecCapacity: '名额与赛道',
    posterSpecDuration: '预计总时长',
    posterSpecVenueNote: '现场说明',
    posterResultHeader: 'BEYBLADE X ARENA · 赛事战报',
    posterPodiumLabels: ['冠军 1ST', '亚军 2ND', '季军 3RD', '殿军 4TH'],
    posterPendingLabel: '待决出',
    posterRankingsTitle: (players, matches) =>
      `最终排名总览（共 ${players} 位陀螺手 · ${matches} 场对局）`,
    posterResultFooterTitle: '扫码查看完整淘汰树与逐局记录',
    posterResultFooterSub: 'BEYBLADE X ARENA · 实时赛事数据与官方规范引擎',
    posterCardTicketTitle: 'OFFICIAL ENTRY PASS · 参赛证',
    posterCardResultTitle: 'TOURNAMENT HONOR CARD · 荣誉战绩卡',
    posterCardProfileTitle: 'BLADER PROFILE CARD · 陀螺手名片',
    posterCardDeckHeading: '3on3 锁定配置单 (LOADOUT)',
    posterCardScanHint: '扫码查看完整战绩与赛事主页',
    posterCardPlacementLabel: '最终名次',
    posterCardRecordLabel: '胜负战绩',
    posterCardPointDiffLabel: '净胜分差',
  },
  en: {
    code: 'en',
    hashtags: ['BeybladeX', 'BeybladeXArena'],
    aspect45Label: '4:5 Feed Poster (1080×1350)',
    aspect916Label: '9:16 Story (1080×1920)',
    qrOnlyLabel: 'White-Pad QR',
    nativeShareImageLabel: 'Share Poster Image (Native)',
    nativeShareFallbackLabel: 'Share Link & Summary',
    downloadPngLabel: 'Download PNG',
    copyTextLabel: 'Copy Group Copy',
    copiedTextLabel: 'Copied Copy',
    copyLinkLabel: 'Copy Link',
    copiedLinkLabel: 'Link Copied',
    wechatJielongLabel: 'Copy Sign-up Roll',
    copiedJielongLabel: 'Roll Copied',
    whatsappLabel: 'WhatsApp',
    lineLabel: 'LINE',
    lineDesktopHint: 'Message also copied to clipboard for desktop LINE paste.',
    xLabel: 'Post on X',
    sharedFileToast: 'Native poster image share opened!',
    sharedLinkToast: 'Native link share opened!',
    unsupportedShareToast: 'Native image share unavailable here — copy saved to clipboard; use Download PNG.',
    renderingLabel: 'Rendering high-contrast poster...',
    inviteBadge: 'High-Contrast White-Pad QR Poster Ready',
    resultBadge: 'Championship Battle Report Poster Ready',
    ticketBadge: 'Official Entry Pass Ready',
    profileBadge: 'Blader Honor Card Ready',
    posterInviteHeader: 'BEYBLADE X ARENA',
    posterInviteStatus: 'OPEN FOR ENTRY',
    posterInviteCodeLabel: 'JOIN / CHECK-IN CODE',
    posterInviteFooter: 'Scan QR or save poster to share · Instant web registration & 3on3 deck lock',
    posterSpecFormat: 'FORMAT',
    posterSpecCapacity: 'CAPACITY & STADIUMS',
    posterSpecDuration: 'EST. DURATION',
    posterSpecVenueNote: 'VENUE INFO',
    posterResultHeader: 'BEYBLADE X ARENA · BATTLE REPORT',
    posterPodiumLabels: ['1ST CHAMPION', '2ND RUNNER-UP', '3RD PLACE', '4TH PLACE'],
    posterPendingLabel: 'TBD',
    posterRankingsTitle: (players, matches) =>
      `FINAL STANDINGS (${players} BLADERS · ${matches} MATCHES)`,
    posterResultFooterTitle: 'Scan for full bracket DAG & match ledger',
    posterResultFooterSub: 'BEYBLADE X ARENA · LIVE TELEMETRY & OFFICIAL RULES ENGINE',
    posterCardTicketTitle: 'OFFICIAL ENTRY PASS',
    posterCardResultTitle: 'TOURNAMENT HONOR CARD',
    posterCardProfileTitle: 'BLADER PROFILE CARD',
    posterCardDeckHeading: '3on3 LOCKED LOADOUT',
    posterCardScanHint: 'Scan QR to inspect full match timeline',
    posterCardPlacementLabel: 'PLACEMENT',
    posterCardRecordLabel: 'RECORD',
    posterCardPointDiffLabel: 'POINT DIFF',
  },
  ja: {
    code: 'ja',
    hashtags: ['ベイブレードX', 'BX大会'],
    aspect45Label: '4:5 投稿ポスター (1080×1350)',
    aspect916Label: '9:16 ストーリーズ (1080×1920)',
    qrOnlyLabel: '白地 QR コード',
    nativeShareImageLabel: '画像をそのまま共有（モバイル）',
    nativeShareFallbackLabel: 'リンクをシステム共有',
    downloadPngLabel: 'PNG を保存',
    copyTextLabel: '告知文をコピー',
    copiedTextLabel: 'コピー済み',
    copyLinkLabel: 'リンクをコピー',
    copiedLinkLabel: 'リンクコピー済み',
    wechatJielongLabel: '参加リスト文をコピー',
    copiedJielongLabel: 'リスト文コピー済み',
    whatsappLabel: 'WhatsApp',
    lineLabel: 'LINE',
    lineDesktopHint: 'PC版LINE向けに告知文をクリップボードにもコピーしました。',
    xLabel: 'X でポスト',
    sharedFileToast: 'ネイティブ画像共有を開きました！',
    sharedLinkToast: 'リンク共有を開きました！',
    unsupportedShareToast: 'このブラウザは直接画像共有に非対応です。文面をコピーしたので PNG 保存をご利用ください。',
    renderingLabel: '高コントラストポスターを描画中...',
    inviteBadge: '高コントラスト白地 QR ポスター生成完了',
    resultBadge: '大会リザルトポスター生成完了',
    ticketBadge: 'エントリーパス生成完了',
    profileBadge: 'ブレーダー実績カード生成完了',
    posterInviteHeader: 'BEYBLADE X ARENA',
    posterInviteStatus: 'エントリー受付中',
    posterInviteCodeLabel: '大会参加コード',
    posterInviteFooter: 'QR読取または画像保存で共有 · アプリ不要で参加登録＆3on3デッキ提出',
    posterSpecFormat: '大会形式',
    posterSpecCapacity: '定員・スタジアム数',
    posterSpecDuration: '想定所要時間',
    posterSpecVenueNote: '会場メモ',
    posterResultHeader: 'BEYBLADE X ARENA · 大会結果速報',
    posterPodiumLabels: ['優勝 1ST', '準優勝 2ND', '第3位 3RD', '第4位 4TH'],
    posterPendingLabel: '未定',
    posterRankingsTitle: (players, matches) =>
      `最終順位表（参加 ${players} 名 · 全 ${matches} 試合）`,
    posterResultFooterTitle: 'QRコードで全トーナメント表と戦績を確認',
    posterResultFooterSub: 'BEYBLADE X ARENA · リアルタイム大会運営エンジン',
    posterCardTicketTitle: 'OFFICIAL ENTRY PASS · 参加証',
    posterCardResultTitle: 'TOURNAMENT HONOR CARD · 戦績カード',
    posterCardProfileTitle: 'BLADER PROFILE CARD · 実績カード',
    posterCardDeckHeading: '3on3 登録デッキ (LOADOUT)',
    posterCardScanHint: 'QRから全試合タイムラインと詳細を確認',
    posterCardPlacementLabel: '最終順位',
    posterCardRecordLabel: '戦績',
    posterCardPointDiffLabel: '得失点差',
  },
  th: {
    code: 'th',
    hashtags: ['BeybladeXTH', 'เบย์เบลดX'],
    aspect45Label: '4:5 โปสเตอร์กลุ่ม (1080×1350)',
    aspect916Label: '9:16 สตอรี่ (1080×1920)',
    qrOnlyLabel: 'คิวอาร์พื้นขาว',
    nativeShareImageLabel: 'แชร์รูปภาพทันที (มือถือ)',
    nativeShareFallbackLabel: 'แชร์ลิงก์ผ่านระบบ',
    downloadPngLabel: 'ดาวน์โหลด PNG',
    copyTextLabel: 'คัดลอกข้อความกลุ่ม',
    copiedTextLabel: 'คัดลอกแล้ว',
    copyLinkLabel: 'คัดลอกลิงก์',
    copiedLinkLabel: 'คัดลอกลิงก์แล้ว',
    wechatJielongLabel: 'คัดลอกรายชื่อลงสมัคร',
    copiedJielongLabel: 'คัดลอกรายชื่อแล้ว',
    whatsappLabel: 'WhatsApp',
    lineLabel: 'LINE',
    lineDesktopHint: 'คัดลอกข้อความไว้ในคลิปบอร์ดแล้ว สำหรับวางใน LINE บนเดสก์ท็อป',
    xLabel: 'โพสต์บน X',
    sharedFileToast: 'เปิดหน้าต่างแชร์รูปภาพแล้ว!',
    sharedLinkToast: 'เปิดหน้าต่างแชร์ลิงก์แล้ว!',
    unsupportedShareToast: 'เบราว์เซอร์นี้ไม่รองรับการแชร์ไฟล์ตรง คัดลอกข้อความให้แล้ว สามารถดาวน์โหลด PNG ได้ทันที',
    renderingLabel: 'กำลังสร้างโปสเตอร์ความคมชัดสูง...',
    inviteBadge: 'โปสเตอร์ QR พื้นขาวความคมชัดสูงพร้อมใช้งาน',
    resultBadge: 'โปสเตอร์สรุปผลการแข่งขันพร้อมใช้งาน',
    ticketBadge: 'บัตรเข้าแข่งขันส่วนตัวพร้อมใช้งาน',
    profileBadge: 'การ์ดเกียรติยศเบลดเดอร์พร้อมใช้งาน',
    posterInviteHeader: 'BEYBLADE X ARENA',
    posterInviteStatus: 'เปิดรับสมัครแล้ว',
    posterInviteCodeLabel: 'รหัสเข้าร่วมการแข่งขัน',
    posterInviteFooter: 'สแกน QR หรือบันทึกรูปแชร์ลงกลุ่ม · สมัครและล็อกเด็ค 3on3 ได้ทันทีผ่านเว็บ',
    posterSpecFormat: 'รูปแบบการแข่ง',
    posterSpecCapacity: 'จำนวนรับและสนาม',
    posterSpecDuration: 'ระยะเวลาโดยประมาณ',
    posterSpecVenueNote: 'ข้อมูลหน้างาน',
    posterResultHeader: 'BEYBLADE X ARENA · สรุปผลการแข่งขัน',
    posterPodiumLabels: ['แชมป์ 1ST', 'รองอันดับ 1 2ND', 'อันดับ 3 3RD', 'อันดับ 4 4TH'],
    posterPendingLabel: 'รอผล',
    posterRankingsTitle: (players, matches) =>
      `อันดับสรุปทั้งหมด (${players} ผู้เข้าแข่งขัน · ${matches} แมตช์)`,
    posterResultFooterTitle: 'สแกนเพื่อดูสายแข่งและประวัติทุกแมตช์',
    posterResultFooterSub: 'BEYBLADE X ARENA · ระบบจัดการแข่งขันเรียลไทม์',
    posterCardTicketTitle: 'OFFICIAL ENTRY PASS · บัตรลงทะเบียน',
    posterCardResultTitle: 'TOURNAMENT HONOR CARD · การ์ดผลงาน',
    posterCardProfileTitle: 'BLADER PROFILE CARD · โปรไฟล์เบลดเดอร์',
    posterCardDeckHeading: 'ชุดเบย์ 3on3 ที่ล็อกไว้ (LOADOUT)',
    posterCardScanHint: 'สแกน QR เพื่อดูประวัติการแข่งทั้งหมด',
    posterCardPlacementLabel: 'อันดับที่ได้',
    posterCardRecordLabel: 'สถิติ ชนะ-แพ้',
    posterCardPointDiffLabel: 'ผลต่างคะแนน',
  },
};

export function buildAttributedUrl(
  baseUrl: string,
  opts: { refHandle?: string; channel?: string; locale?: ShareLocale } = {},
): string {
  const fallbackOrigin =
    typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://bxarena.com';

  try {
    const parsed = new URL(baseUrl, fallbackOrigin);
    const cleanRef = opts.refHandle?.trim().replace(/^@+/, '');
    if (cleanRef) {
      parsed.searchParams.set('ref', cleanRef);
    }
    if (opts.channel?.trim()) {
      parsed.searchParams.set('utm_source', opts.channel.trim());
    }
    if (opts.locale) {
      parsed.searchParams.set('lang', opts.locale);
    }
    return parsed.toString();
  } catch {
    const params = new URLSearchParams();
    const cleanRef = opts.refHandle?.trim().replace(/^@+/, '');
    if (cleanRef) params.set('ref', cleanRef);
    if (opts.channel?.trim()) params.set('utm_source', opts.channel.trim());
    if (opts.locale) params.set('lang', opts.locale);
    const qs = params.toString();
    if (!qs) return baseUrl;
    return `${baseUrl}${baseUrl.includes('?') ? '&' : '?'}${qs}`;
  }
}

export async function dataUrlToPngFile(dataUrl: string, filename: string): Promise<File> {
  const safeFilename = filename.toLowerCase().endsWith('.png') ? filename : `${filename}.png`;
  const commaIdx = dataUrl.indexOf(',');
  if (commaIdx > 0 && dataUrl.slice(0, commaIdx).includes(';base64')) {
    const base64 = dataUrl.slice(commaIdx + 1);
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new File([bytes], safeFilename, { type: 'image/png' });
  }
  const response = await fetch(dataUrl);
  const blob = await response.blob();
  return new File([blob], safeFilename, { type: 'image/png' });
}

export async function shareNativePosterFile(opts: {
  pngFile: File | null;
  title: string;
  text: string;
  url: string;
}): Promise<'SHARED_FILE' | 'SHARED_LINK' | 'UNSUPPORTED' | 'CANCELLED'> {
  if (isNativeCapacitor()) {
    try {
      await Share.share({
        title: opts.title,
        text: opts.text,
        url: opts.url,
        dialogTitle: opts.title,
      });
      return 'SHARED_LINK';
    } catch (err) {
      const msg = err instanceof Error ? err.message.toLowerCase() : '';
      if (msg.includes('cancel') || msg.includes('dismiss')) {
        return 'CANCELLED';
      }
    }
  }

  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
    return 'UNSUPPORTED';
  }

  if (opts.pngFile && typeof navigator.canShare === 'function') {
    let canShareFiles = false;
    try {
      canShareFiles = navigator.canShare({ files: [opts.pngFile] });
    } catch {
      canShareFiles = false;
    }
    if (canShareFiles) {
      try {
        await navigator.share({
          files: [opts.pngFile],
          title: opts.title,
          text: opts.text,
          url: opts.url,
        });
        return 'SHARED_FILE';
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return 'CANCELLED';
        }
        // Some browsers advertise file support but reject combined files+url; retry files+text
        try {
          await navigator.share({
            files: [opts.pngFile],
            title: opts.title,
            text: opts.text,
          });
          return 'SHARED_FILE';
        } catch (retryErr) {
          if (retryErr instanceof DOMException && retryErr.name === 'AbortError') {
            return 'CANCELLED';
          }
        }
      }
    }
  }

  try {
    await navigator.share({
      title: opts.title,
      text: opts.text,
      url: opts.url,
    });
    return 'SHARED_LINK';
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      return 'CANCELLED';
    }
    return 'UNSUPPORTED';
  }
}

export function buildWhatsAppShareUrl(text: string): string {
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function buildLineShareUrl(text: string): string {
  return `https://line.me/R/share?text=${encodeURIComponent(text)}`;
}

export function buildXShareUrl(opts: {
  text: string;
  url?: string;
  hashtags?: readonly string[];
}): string {
  const params = new URLSearchParams();
  params.set('text', opts.text);
  if (opts.url) {
    params.set('url', opts.url);
  }
  if (opts.hashtags && opts.hashtags.length > 0) {
    const cleanTags = opts.hashtags
      .map((tag) => tag.replace(/^#+/, '').trim())
      .filter(Boolean);
    if (cleanTags.length > 0) {
      params.set('hashtags', cleanTags.join(','));
    }
  }
  return `https://x.com/intent/post?${params.toString()}`;
}

export function isLikelyDesktopBrowser(): boolean {
  if (typeof navigator === 'undefined') return false;
  return !/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
}

export function buildWeChatJielongCopy(opts: {
  tournamentName: string;
  city: string;
  venueAddress?: string | null;
  formatLabel: string;
  joinCode: string;
  joinUrl: string;
  seatCap: number;
  locale: ShareLocale;
}): string {
  const venue = opts.venueAddress ? `${opts.city} · ${opts.venueAddress}` : opts.city;
  if (opts.locale === 'zh-CN') {
    return [
      `#接龙 【${opts.tournamentName}】报名接龙（限 ${opts.seatCap} 人）`,
      `地点：${venue}`,
      `赛制：${opts.formatLabel}`,
      `报到码：${opts.joinCode}`,
      `在线锁定 3on3 配置：${opts.joinUrl}`,
      '',
      '1. ',
    ].join('\n');
  }
  if (opts.locale === 'en') {
    return [
      `[${opts.tournamentName}] Sign-Up Roll (Cap: ${opts.seatCap})`,
      `Venue: ${venue}`,
      `Format: ${opts.formatLabel}`,
      `Code: ${opts.joinCode}`,
      `Register & lock 3on3 online: ${opts.joinUrl}`,
      '',
      '1. ',
    ].join('\n');
  }
  if (opts.locale === 'ja') {
    return [
      `【${opts.tournamentName}】参加エントリー募集（定員 ${opts.seatCap} 名）`,
      `会場：${venue}`,
      `形式：${opts.formatLabel}`,
      `参加コード：${opts.joinCode}`,
      `オンライン参加登録：${opts.joinUrl}`,
      '',
      '1. ',
    ].join('\n');
  }
  if (opts.locale === 'th') {
    return [
      `ลงชื่อแข่ง [${opts.tournamentName}] (รับสูงสุด ${opts.seatCap} คน)`,
      `สถานที่: ${venue}`,
      `รูปแบบ: ${opts.formatLabel}`,
      `รหัสเข้าร่วม: ${opts.joinCode}`,
      `ลงทะเบียนและล็อกเด็ค 3on3: ${opts.joinUrl}`,
      '',
      '1. ',
    ].join('\n');
  }
  return [
    `#接龍 【${opts.tournamentName}】報名接龍（上限 ${opts.seatCap} 人）`,
    `地點：${venue}`,
    `賽制：${opts.formatLabel}`,
    `報到邀請碼：${opts.joinCode}`,
    `即時鎖定 3on3 配置：${opts.joinUrl}`,
    '',
    '1. ',
  ].join('\n');
}
