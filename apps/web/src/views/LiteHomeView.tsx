import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowCounterClockwise,
  ArrowRight,
  CalendarCheck,
  Camera,
  CheckCircle,
  Compass,
  Crown,
  Lightning,
  ListChecks,
  Play,
  QrCode,
  SlidersHorizontal,
  Sparkle,
  Ticket,
  Users,
  X,
} from '@phosphor-icons/react';
import type {
  BracketFormat,
  DeckVisibilityPolicy,
  GrandFinalsPolicy,
  WizardEntryStage,
  WizardMatchFormat,
} from '@beyblade-x/domain';
import { api } from '../lib/api.ts';
import { useAuth } from '../lib/auth.tsx';
import { useI18n, type AppLocale } from '../lib/i18n.tsx';
import {
  loadLastHostConfig,
  saveLastHostConfig,
  useWorkspaceMode,
  type LastHostConfig,
} from '../lib/workspaceMode.tsx';
import type { InvitePosterInput } from '../lib/posterGenerator.ts';
import type { MyTournamentsHubResponse } from '../lib/types.ts';
import { QrPosterSheet } from '../components/QrPosterSheet.tsx';

interface LiteHomeViewProps {
  onNavigate: (path: string) => void;
  onOpenScanner: () => void;
}

interface QuickPresetSpec {
  id: 'quick8' | 'quick16' | 'quick35' | 'last';
  badge: string;
  title: string;
  subtitle: string;
  duration: string;
  defaultName: string;
  config: {
    entryStage: WizardEntryStage;
    matchFormat: WizardMatchFormat;
    playerCount: number;
    seatCap: number;
    swissRounds: number;
    stadiumCount: number;
    topCutFormat: BracketFormat;
    topCutUpperCount: number;
    topCutLowerCount: number;
    grandFinalsPolicy: GrandFinalsPolicy;
    includeThirdPlace?: boolean;
    deckVisibility: DeckVisibilityPolicy;
    city: string;
    countryCode: string;
    timezone: string;
    registrationMode: 'ADVANCE_SIGNUP' | 'ONSITE_WALKIN';
  };
}

interface LiteCopy {
  modeBadge: string;
  heroTitle: string;
  heroSub: string;
  switchToFullShort: string;
  resumeLiveLabel: string;
  resumeUpcomingLabel: string;
  resumeManageBtn: string;
  resumePlayerBtn: string;
  playersUnit: string;
  quickHostTitle: string;
  quickHostSub: string;
  reuseLastBadge: string;
  reuseLastPrefix: string;
  preset8Badge: string;
  preset8Title: string;
  preset8Sub: string;
  preset8Dur: string;
  preset8Name: string;
  preset16Badge: string;
  preset16Title: string;
  preset16Sub: string;
  preset16Dur: string;
  preset16Name: string;
  preset35Badge: string;
  preset35Title: string;
  preset35Sub: string;
  preset35Dur: string;
  preset35Name: string;
  wizardBtn: string;
  customBtn: string;
  scanTitle: string;
  scanSub: string;
  myEventsTitle: string;
  myEventsSub: (count: number) => string;
  myEventsSubGuest: string;
  codePlaceholder: string;
  codeJoinBtn: string;
  codeInvalidHint: string;
  fullBannerTitle: string;
  fullBannerSub: string;
  fullBannerBtn: string;
  modalTitle: string;
  modalNameLabel: string;
  modalModeLabel: string;
  modalModeAdvance: string;
  modalModeAdvanceDesc: string;
  modalModeInstant: string;
  modalModeInstantDesc: string;
  modalLaunchBtn: string;
  modalLaunching: string;
  modalTweakBtn: string;
  modalCreateError: string;
  authPromptTitle: string;
  authPromptSub: string;
  stageSwiss: string;
  stageRanked: string;
  stageRr: string;
  stageDirect: string;
  formatSplit: (u: number, l: number) => string;
  formatSingle: (n: number) => string;
  formatDouble: (n: number) => string;
  formatAfl: string;
  formatRrPure: string;
  checkInDefault: string;
}

const LITE_COPY: Record<AppLocale, LiteCopy> = {
  'zh-CN': {
    modeBadge: '极简开赛版 · LITE',
    heroTitle: '10 秒开赛，单手直达赛场',
    heroSub: '收起复杂社区与地图，只留最常用的开赛、扫码与我的赛事。随时可一键切回完整版。',
    switchToFullShort: '切换完整版',
    resumeLiveLabel: '正在进行中',
    resumeUpcomingLabel: '待开赛',
    resumeManageBtn: '继续执裁 / 管理',
    resumePlayerBtn: '查看对阵与报到票',
    playersUnit: '人',
    quickHostTitle: '10 秒一键快开',
    quickHostSub: '点选规模，确认名字即刻生成报名二维码',
    reuseLastBadge: '上次配置',
    reuseLastPrefix: '复用上次',
    preset8Badge: '小型店赛',
    preset8Title: '8 人快打',
    preset8Sub: '3 轮瑞士 → 4 强单淘',
    preset8Dur: '约 35 分钟',
    preset8Name: '8人 店赛快打',
    preset16Badge: '最热门',
    preset16Title: '16 人复活甲',
    preset16Sub: '4 轮瑞士 → 8 强 4上+4下',
    preset16Dur: '约 85 分钟',
    preset16Name: '16人 复活甲公开赛',
    preset35Badge: '大型公开赛',
    preset35Title: '35 人公开赛',
    preset35Sub: '5 轮瑞士 → 8 强 4上+4下',
    preset35Dur: '约 180 分钟',
    preset35Name: '35人 周末公开赛',
    wizardBtn: '引导问卷开赛 (Q1–Q8)',
    customBtn: '自定义全部参数',
    scanTitle: '扫码报名 / 报到',
    scanSub: '打开相机扫赛事二维码',
    myEventsTitle: '我的赛事',
    myEventsSub: (n) => (n > 0 ? `${n} 场已报名 / 管理的比赛` : '查看已报名与执裁赛事'),
    myEventsSubGuest: '登录后同步你的赛事与战绩',
    codePlaceholder: '或直接输入邀请码（如 HK16-A8K2）',
    codeJoinBtn: '直达',
    codeInvalidHint: '请输入有效的赛事邀请码',
    fullBannerTitle: '想要逛完整社区与全球地图？',
    fullBannerSub: '包含 3D 全球赛事地球、630 家门店地图、俱乐部、裁判认证与排行榜，数据完全互通。',
    fullBannerBtn: '切换完整版',
    modalTitle: '确认名称，立即开赛',
    modalNameLabel: '赛事名称',
    modalModeLabel: '开赛方式',
    modalModeAdvance: '提前扫码报名',
    modalModeAdvanceDesc: '生成高对比二维码，选手扫码填牌表入场',
    modalModeInstant: '现场立即开打',
    modalModeInstantDesc: '立刻生成对战表，适合线下人齐马上开赛',
    modalLaunchBtn: '立即生成比赛与二维码',
    modalLaunching: '正在创建赛事...',
    modalTweakBtn: '需要修改轮数 / 赛道？去进阶设置',
    modalCreateError: '创建赛事失败，请稍后重试。',
    authPromptTitle: '登录即可一键开赛',
    authPromptSub: '验证邮箱后将为你保存主办权限与赛事记录。',
    stageSwiss: '瑞士轮',
    stageRanked: '限时排位',
    stageRr: '单循环',
    stageDirect: '直接淘汰',
    formatSplit: (u, l) => `${u + l}强复活甲 (${u}上+${l}下)`,
    formatSingle: (n) => `${n}强单淘`,
    formatDouble: (n) => `${n}强双败`,
    formatAfl: 'AFL 8强双败',
    formatRrPure: '纯循环决名次',
    checkInDefault: '赛前 15 分钟截止签到',
  },
  'zh-HK': {
    modeBadge: '極簡開賽版 · LITE',
    heroTitle: '10 秒開賽，單手直達賽場',
    heroSub: '收起複雜社區與地圖，只保留最常用的開賽、掃碼與我的賽事，隨時一鍵切回完整版。',
    switchToFullShort: '切換完整版',
    resumeLiveLabel: '正在進行中',
    resumeUpcomingLabel: '待開賽',
    resumeManageBtn: '繼續執裁 / 管理',
    resumePlayerBtn: '查看對陣與報到票',
    playersUnit: '人',
    quickHostTitle: '10 秒一鍵快開',
    quickHostSub: '點選規模，確認名稱即刻生成報名二維碼',
    reuseLastBadge: '上次配置',
    reuseLastPrefix: '重用上次',
    preset8Badge: '小型店賽',
    preset8Title: '8 人快打',
    preset8Sub: '3 輪瑞士 → 4 強單淘',
    preset8Dur: '約 35 分鐘',
    preset8Name: '8人 店賽快打',
    preset16Badge: '最熱門',
    preset16Title: '16 人復活甲',
    preset16Sub: '4 輪瑞士 → 8 強 4上+4下',
    preset16Dur: '約 85 分鐘',
    preset16Name: '16人 復活甲公開賽',
    preset35Badge: '大型公開賽',
    preset35Title: '35 人公開賽',
    preset35Sub: '5 輪瑞士 → 8 強 4上+4下',
    preset35Dur: '約 180 分鐘',
    preset35Name: '35人 週末公開賽',
    wizardBtn: '引導問卷開賽 (Q1–Q8)',
    customBtn: '自訂全部參數',
    scanTitle: '掃碼報名 / 報到',
    scanSub: '開啟相機掃描賽事二維碼',
    myEventsTitle: '我的賽事',
    myEventsSub: (n) => (n > 0 ? `${n} 場已報名 / 管理的比賽` : '查看已報名與執裁賽事'),
    myEventsSubGuest: '登入後同步你的賽事與戰績',
    codePlaceholder: '或直接輸入邀請碼（如 HK16-A8K2）',
    codeJoinBtn: '直達',
    codeInvalidHint: '請輸入有效的賽事邀請碼',
    fullBannerTitle: '想逛完整社區與全球地圖？',
    fullBannerSub: '包含 3D 全球賽事地球、630 家門店地圖、俱樂部、裁判認證與排行榜，資料完全互通。',
    fullBannerBtn: '切換完整版',
    modalTitle: '確認名稱，立即開賽',
    modalNameLabel: '賽事名稱',
    modalModeLabel: '開賽方式',
    modalModeAdvance: '提前掃碼報名',
    modalModeAdvanceDesc: '生成高對比二維碼，選手掃碼填牌表入場',
    modalModeInstant: '現場立即開打',
    modalModeInstantDesc: '立刻生成對戰表，適合線下人齊馬上開賽',
    modalLaunchBtn: '立即生成比賽與二維碼',
    modalLaunching: '正在建立賽事...',
    modalTweakBtn: '需要修改輪數 / 賽道？去進階設定',
    modalCreateError: '建立賽事失敗，請稍後重試。',
    authPromptTitle: '登入即可一鍵開賽',
    authPromptSub: '驗證電郵後將為你保留主辦權限與賽事紀錄。',
    stageSwiss: '瑞士輪',
    stageRanked: '限時排位',
    stageRr: '單循環',
    stageDirect: '直接淘汰',
    formatSplit: (u, l) => `${u + l}強復活甲 (${u}上+${l}下)`,
    formatSingle: (n) => `${n}強單淘`,
    formatDouble: (n) => `${n}強雙敗`,
    formatAfl: 'AFL 8強雙敗',
    formatRrPure: '純循環決名次',
    checkInDefault: '賽前 15 分鐘截止簽到',
  },
  'zh-TW': {
    modeBadge: '極簡開賽版 · LITE',
    heroTitle: '10 秒開賽，單手直達賽場',
    heroSub: '收起複雜社群與地圖，只保留最常用的開賽、掃 QR Code 與我的賽事，隨時一鍵切回完整版。',
    switchToFullShort: '切換完整版',
    resumeLiveLabel: '正在進行中',
    resumeUpcomingLabel: '待開賽',
    resumeManageBtn: '繼續執裁 / 管理',
    resumePlayerBtn: '查看對陣與報到票',
    playersUnit: '人',
    quickHostTitle: '10 秒一鍵快開',
    quickHostSub: '點選規模，確認名稱即刻生成報名 QR Code',
    reuseLastBadge: '上次配置',
    reuseLastPrefix: '重用上次',
    preset8Badge: '小型店賽',
    preset8Title: '8 人快打',
    preset8Sub: '3 輪瑞士 → 4 強單淘',
    preset8Dur: '約 35 分鐘',
    preset8Name: '8人 門市快打賽',
    preset16Badge: '最熱門',
    preset16Title: '16 人復活甲',
    preset16Sub: '4 輪瑞士 → 8 強 4上+4下',
    preset16Dur: '約 85 分鐘',
    preset16Name: '16人 復活甲公開賽',
    preset35Badge: '大型公開賽',
    preset35Title: '35 人公開賽',
    preset35Sub: '5 輪瑞士 → 8 強 4上+4下',
    preset35Dur: '約 180 分鐘',
    preset35Name: '35人 週末公開賽',
    wizardBtn: '引導問卷開賽 (Q1–Q8)',
    customBtn: '自訂全部參數',
    scanTitle: '掃描 QR 報名 / 報到',
    scanSub: '開啟相機掃描賽事 QR Code',
    myEventsTitle: '我的賽事',
    myEventsSub: (n) => (n > 0 ? `${n} 場已報名 / 管理的比賽` : '查看已報名與執裁賽事'),
    myEventsSubGuest: '登入後同步你的賽事與戰績',
    codePlaceholder: '或直接輸入邀請碼（如 TW16-A8K2）',
    codeJoinBtn: '直達',
    codeInvalidHint: '請輸入有效的賽事邀請碼',
    fullBannerTitle: '想逛完整社群與全球地圖？',
    fullBannerSub: '包含 3D 全球賽事地球、630 家門市地圖、俱樂部、裁判認證與排行榜，資料完全互通。',
    fullBannerBtn: '切換完整版',
    modalTitle: '確認名稱，立即開賽',
    modalNameLabel: '賽事名稱',
    modalModeLabel: '開賽方式',
    modalModeAdvance: '提前掃描 QR 報名',
    modalModeAdvanceDesc: '生成高對比 QR Code，選手掃碼填牌表入場',
    modalModeInstant: '現場立即開打',
    modalModeInstantDesc: '立刻生成對戰表，適合線下人齊馬上開賽',
    modalLaunchBtn: '立即建立比賽與 QR Code',
    modalLaunching: '正在建立賽事...',
    modalTweakBtn: '需要修改輪數 / 對戰盤？去進階設定',
    modalCreateError: '建立賽事失敗，請稍後重試。',
    authPromptTitle: '登入即可一鍵開賽',
    authPromptSub: '驗證電子郵件後將為你保留主辦權限與賽事紀錄。',
    stageSwiss: '瑞士輪',
    stageRanked: '限時排位',
    stageRr: '單循環',
    stageDirect: '直接淘汰',
    formatSplit: (u, l) => `${u + l}強復活甲 (${u}上+${l}下)`,
    formatSingle: (n) => `${n}強單淘`,
    formatDouble: (n) => `${n}強雙敗`,
    formatAfl: 'AFL 8強雙敗',
    formatRrPure: '純循環決名次',
    checkInDefault: '賽前 15 分鐘截止報到',
  },
  en: {
    modeBadge: 'LITE MATCH MODE',
    heroTitle: 'Host in 10 Seconds. Zero Clutter.',
    heroSub: 'Focused purely on hosting, QR check-in, and scoring. Switch to Full Edition anytime in one tap.',
    switchToFullShort: 'Full Edition',
    resumeLiveLabel: 'LIVE NOW',
    resumeUpcomingLabel: 'UPCOMING',
    resumeManageBtn: 'Resume Control Panel',
    resumePlayerBtn: 'View Match & Ticket',
    playersUnit: 'players',
    quickHostTitle: '10-Second Quick Host',
    quickHostSub: 'Pick a tournament size and launch straight to QR poster',
    reuseLastBadge: 'LAST USED',
    reuseLastPrefix: 'Reuse Last',
    preset8Badge: 'SHOP QUICK',
    preset8Title: '8P Shop Cup',
    preset8Sub: '3R Swiss → Top 4 Single Elim',
    preset8Dur: '~35 min',
    preset8Name: '8P Shop Quick Cup',
    preset16Badge: 'POPULAR',
    preset16Title: '16P Split Armor',
    preset16Sub: '4R Swiss → Top 8 (4U+4L)',
    preset16Dur: '~85 min',
    preset16Name: '16P Split-Armor Open',
    preset35Badge: 'REGIONAL',
    preset35Title: '35P Open Cup',
    preset35Sub: '5R Swiss → Top 8 (4U+4L)',
    preset35Dur: '~180 min',
    preset35Name: '35P Weekend Open',
    wizardBtn: 'Guided Wizard (Q1–Q8)',
    customBtn: 'Custom Setup',
    scanTitle: 'Scan QR to Join',
    scanSub: 'Camera scan for signup or check-in',
    myEventsTitle: 'My Events',
    myEventsSub: (n) => (n > 0 ? `${n} joined / hosted events` : 'Manage & view your tournaments'),
    myEventsSubGuest: 'Sign in to sync your events',
    codePlaceholder: 'Or enter join code (e.g. HK16-A8K2)',
    codeJoinBtn: 'Go',
    codeInvalidHint: 'Enter a valid tournament join code',
    fullBannerTitle: 'Want the Full Arena Experience?',
    fullBannerSub: 'Unlock the 3D Global Globe, 630 verified shops, Clubs, Referees & Leaderboards with the same account.',
    fullBannerBtn: 'Switch to Full Edition',
    modalTitle: 'Name It & Launch',
    modalNameLabel: 'Tournament Name',
    modalModeLabel: 'Start Mode',
    modalModeAdvance: 'QR Pre-Signup',
    modalModeAdvanceDesc: 'Generate QR poster so players scan & submit decks',
    modalModeInstant: 'Start Instantly',
    modalModeInstantDesc: 'Generate Round 1 pairings immediately on-site',
    modalLaunchBtn: 'Create Tournament & QR',
    modalLaunching: 'Creating...',
    modalTweakBtn: 'Need custom rounds or stadiums? Open full editor',
    modalCreateError: 'Failed to create tournament. Please try again.',
    authPromptTitle: 'Sign in to host',
    authPromptSub: 'Verify your email once to own and score your tournament.',
    stageSwiss: 'Swiss',
    stageRanked: 'Timed Ranked',
    stageRr: 'Round Robin',
    stageDirect: 'Direct Elim',
    formatSplit: (u, l) => `Top ${u + l} Split (${u}U+${l}L)`,
    formatSingle: (n) => `Top ${n} Single Elim`,
    formatDouble: (n) => `Top ${n} Double Elim`,
    formatAfl: 'AFL Final 8',
    formatRrPure: 'Pure Round Robin',
    checkInDefault: 'Check-in closes 15 min prior',
  },
  ja: {
    modeBadge: 'シンプル開催版 · LITE',
    heroTitle: '10 秒で大会作成、片手で進行',
    heroSub: '開催・QR受付・スコア進行だけに絞った軽量画面。ワンタップでフル機能版へ切替できます。',
    switchToFullShort: 'フル版へ切替',
    resumeLiveLabel: '開催中',
    resumeUpcomingLabel: '開催予定',
    resumeManageBtn: '運営パネルへ戻る',
    resumePlayerBtn: '対戦表・受付票を見る',
    playersUnit: '名',
    quickHostTitle: '10 秒クイック開催',
    quickHostSub: '規模を選んで大会名を確認するだけで QR を即時発行',
    reuseLastBadge: '前回の設定',
    reuseLastPrefix: '前回を再利用',
    preset8Badge: 'ショップ戦',
    preset8Title: '8 名クイック',
    preset8Sub: 'スイス 3R → Top 4',
    preset8Dur: '約 35 分',
    preset8Name: '8名 ショップ大会',
    preset16Badge: '定番',
    preset16Title: '16 名 復活戦',
    preset16Sub: 'スイス 4R → Top 8 (4U+4L)',
    preset16Dur: '約 85 分',
    preset16Name: '16名 オープン大会',
    preset35Badge: '大型大会',
    preset35Title: '35 名オープン',
    preset35Sub: 'スイス 5R → Top 8 (4U+4L)',
    preset35Dur: '約 180 分',
    preset35Name: '35名 週末オープン',
    wizardBtn: '質問ウィザード (Q1–Q8)',
    customBtn: '詳細カスタム設定',
    scanTitle: 'QR 参加 / チェックイン',
    scanSub: 'カメラで大会 QR を読み取る',
    myEventsTitle: 'マイ大会',
    myEventsSub: (n) => (n > 0 ? `${n} 件の参加・運営大会` : '参加・運営中の大会を確認'),
    myEventsSubGuest: 'ログインして大会データを同期',
    codePlaceholder: '招待コードを入力（例: HK16-A8K2）',
    codeJoinBtn: '開く',
    codeInvalidHint: '有効な招待コードを入力してください',
    fullBannerTitle: 'フル機能版でコミュニティを見る',
    fullBannerSub: '3D 世界地球儀・630 店舗マップ・クラブ・審判認定・ランキングへ同一アカウントで切替可能。',
    fullBannerBtn: 'フル版に切替',
    modalTitle: '大会名を決めてすぐ開始',
    modalNameLabel: '大会名',
    modalModeLabel: '開始方式',
    modalModeAdvance: 'QR 事前エントリー',
    modalModeAdvanceDesc: 'QR ポスターを発行し選手がデッキ登録',
    modalModeInstant: '今すぐ対戦開始',
    modalModeInstantDesc: 'その場で即座に 1 回戦の組み合わせを作成',
    modalLaunchBtn: '大会を作成して QR を表示',
    modalLaunching: '作成中...',
    modalTweakBtn: 'ラウンド数やスタジアム数を調整する',
    modalCreateError: '大会の作成に失敗しました。もう一度お試しください。',
    authPromptTitle: 'ログインして大会を開催',
    authPromptSub: 'メール認証後、大会運営権限が保存されます。',
    stageSwiss: 'スイスドロー',
    stageRanked: '時間制限ランク',
    stageRr: '総当たり戦',
    stageDirect: 'ダイレクト決勝',
    formatSplit: (u, l) => `Top ${u + l} 分割 (${u}U+${l}L)`,
    formatSingle: (n) => `Top ${n} トーナメント`,
    formatDouble: (n) => `Top ${n} ダブルエリミ`,
    formatAfl: 'AFL 8強方式',
    formatRrPure: '純粋総当たり',
    checkInDefault: '開始 15 分前チェックイン締切',
  },
  th: {
    modeBadge: 'โหมดจัดแข่งแบบย่อ · LITE',
    heroTitle: 'เปิดแข่งใน 10 วินาที ใช้งานมือเดียว',
    heroSub: 'ตัดเมนูที่ซับซ้อน เหลือเฉพาะเปิดแข่ง สแกน QR และรายการแข่งของคุณ สลับไปเวอร์ชันเต็มได้ในแตะเดียว',
    switchToFullShort: 'เวอร์ชันเต็ม',
    resumeLiveLabel: 'กำลังแข่งขัน',
    resumeUpcomingLabel: 'รอเริ่มแข่ง',
    resumeManageBtn: 'กลับไปคุมการแข่ง',
    resumePlayerBtn: 'ดูสายแข่งและบัตรเช็กอิน',
    playersUnit: 'คน',
    quickHostTitle: 'เปิดแข่งด่วนใน 10 วินาที',
    quickHostSub: 'เลือกจำนวนคน ตั้งชื่อ แล้วออก QR สมัครได้ทันที',
    reuseLastBadge: 'ค่าล่าสุด',
    reuseLastPrefix: 'ใช้ค่าเดิม',
    preset8Badge: 'ร้านค้า',
    preset8Title: '8 คน จบไว',
    preset8Sub: 'Swiss 3 รอบ → Top 4',
    preset8Dur: '~35 นาที',
    preset8Name: '8 คน แข่งร้านค้าด่วน',
    preset16Badge: 'ยอดนิยม',
    preset16Title: '16 คน เกราะชุบ',
    preset16Sub: 'Swiss 4 รอบ → Top 8 (4U+4L)',
    preset16Dur: '~85 นาที',
    preset16Name: '16 คน โอเพ่นคัพ',
    preset35Badge: 'งานใหญ่',
    preset35Title: '35 คน โอเพ่น',
    preset35Sub: 'Swiss 5 รอบ → Top 8 (4U+4L)',
    preset35Dur: '~180 นาที',
    preset35Name: '35 คน วีคเอนด์โอเพ่น',
    wizardBtn: 'ตัวช่วยจัดแข่ง (Q1–Q8)',
    customBtn: 'ตั้งค่าเองทั้งหมด',
    scanTitle: 'สแกน QR สมัคร / เช็กอิน',
    scanSub: 'เปิดกล้องสแกนโค้ดเข้าแข่ง',
    myEventsTitle: 'การแข่งของฉัน',
    myEventsSub: (n) => (n > 0 ? `${n} รายการที่สมัคร / ดูแลอยู่` : 'ดูรายการที่สมัครและคุมแข่ง'),
    myEventsSubGuest: 'เข้าสู่ระบบเพื่อซิงก์รายการแข่ง',
    codePlaceholder: 'หรือกรอกรหัสเชิญ (เช่น HK16-A8K2)',
    codeJoinBtn: 'เข้าเลย',
    codeInvalidHint: 'กรุณากรอกรหัสเชิญให้ถูกต้อง',
    fullBannerTitle: 'อยากดูแผนที่โลกและชุมชนทั้งหมด?',
    fullBannerSub: 'เปิดลูกโลก 3D แผนที่ร้านค้า 630 แห่ง คลับ ผู้ตัดสิน และอันดับโลกด้วยบัญชีเดิมทันที',
    fullBannerBtn: 'สลับไปเวอร์ชันเต็ม',
    modalTitle: 'ตั้งชื่อแล้วเปิดแข่งเลย',
    modalNameLabel: 'ชื่อรายการแข่งขัน',
    modalModeLabel: 'รูปแบบการเริ่ม',
    modalModeAdvance: 'สแกน QR สมัครล่วงหน้า',
    modalModeAdvanceDesc: 'ออกโปสเตอร์ QR ให้ผู้เล่นสแกนส่งเด็คเอง',
    modalModeInstant: 'เริ่มแข่งทันทีหน้างาน',
    modalModeInstantDesc: 'สุ่มคู่รอบแรกทันทีเมื่อผู้เล่นครบหน้างาน',
    modalLaunchBtn: 'สร้างรายการและออก QR ทันที',
    modalLaunching: 'กำลังสร้าง...',
    modalTweakBtn: 'ต้องการปรับจำนวนรอบหรือสนาม? ไปตั้งค่าละเอียด',
    modalCreateError: 'สร้างรายการแข่งไม่สำเร็จ กรุณาลองใหม่',
    authPromptTitle: 'เข้าสู่ระบบเพื่อเปิดแข่ง',
    authPromptSub: 'ยืนยันอีเมลครั้งเดียวเพื่อบันทึกสิทธิ์ผู้จัดงาน',
    stageSwiss: 'สวิส',
    stageRanked: 'จัดอันดับจำกัดเวลา',
    stageRr: 'พบกันหมด',
    stageDirect: 'แพ้คัดออกทันที',
    formatSplit: (u, l) => `Top ${u + l} แยกสาย (${u}U+${l}L)`,
    formatSingle: (n) => `Top ${n} แพ้คัดออก`,
    formatDouble: (n) => `Top ${n} แพ้สองครั้งคัดออก`,
    formatAfl: 'AFL 8 ทีม',
    formatRrPure: 'พบกันหมดตัดสินอันดับ',
    checkInDefault: 'ปิดเช็กอินก่อนเริ่ม 15 นาที',
  },
};

function describeConfigShort(cfg: LastHostConfig, copy: LiteCopy): string {
  const stage =
    cfg.entryStage === 'ROUND_ROBIN'
      ? copy.stageRr
      : cfg.entryStage === 'TIMED_RANKED_TO_TOPCUT'
        ? copy.stageRanked
        : cfg.entryStage === 'DIRECT_ELIM'
          ? copy.stageDirect
          : `${cfg.swissRounds}R ${copy.stageSwiss}`;
  const cut =
    cfg.topCutUpperCount + cfg.topCutLowerCount === 0
      ? copy.formatRrPure
      : cfg.topCutFormat === 'SPLIT_START_DE'
        ? copy.formatSplit(cfg.topCutUpperCount, cfg.topCutLowerCount)
        : cfg.topCutFormat === 'AFL_FINAL_EIGHT'
          ? copy.formatAfl
          : cfg.topCutFormat === 'DOUBLE_ELIM'
            ? copy.formatDouble(cfg.topCutUpperCount)
            : copy.formatSingle(cfg.topCutUpperCount);
  return `${cfg.playerCount}${copy.playersUnit} · ${stage} → ${cut}`;
}

export function LiteHomeView({ onNavigate, onOpenScanner }: LiteHomeViewProps) {
  const { user, requireAuth } = useAuth();
  const { locale } = useI18n();
  const { setWorkspaceMode } = useWorkspaceMode();
  const copy = LITE_COPY[locale] ?? LITE_COPY['zh-CN'];

  const [hub, setHub] = useState<MyTournamentsHubResponse | null>(null);
  const [lastConfig, setLastConfig] = useState<LastHostConfig | null>(() => loadLastHostConfig());
  const [joinCodeInput, setJoinCodeInput] = useState('');
  const [joinCodeErr, setJoinCodeErr] = useState<string | null>(null);

  // 1-step Quick Launch modal state
  const [activePreset, setActivePreset] = useState<QuickPresetSpec | null>(null);
  const [eventName, setEventName] = useState('');
  const [startMode, setStartMode] = useState<'REGISTRATION_OPEN' | 'IMMEDIATE_DEMO'>('REGISTRATION_OPEN');
  const [launching, setLaunching] = useState(false);
  const [launchError, setLaunchError] = useState<string | null>(null);
  const launchingRef = useRef(false);
  const [createdPoster, setCreatedPoster] = useState<{
    tournamentId: string;
    posterInput: InvitePosterInput;
  } | null>(null);

  useEffect(() => {
    setLastConfig(loadLastHostConfig());
  }, []);

  useEffect(() => {
    if (!user) {
      setHub(null);
      return;
    }
    let active = true;
    void api
      .getMyTournaments()
      .then((res) => {
        if (active) setHub(res);
      })
      .catch(() => {
        // Silent fallback on transient network issue
      });
    return () => {
      active = false;
    };
  }, [user]);

  const resumeItem = useMemo(() => {
    if (!hub) return null;
    const liveManaged = hub.managed.find((m) => m.lifecycleBucket === 'IN_PROGRESS');
    if (liveManaged) {
      return {
        kind: 'managed' as const,
        live: true,
        id: liveManaged.tournament.id,
        name: liveManaged.tournament.name,
        joinCode: liveManaged.tournament.joinCode,
        playerCount: liveManaged.registeredCount || liveManaged.tournament.playerCount,
        seatCap: liveManaged.seatCap,
      };
    }
    const liveReg = hub.registered.find((r) => r.lifecycleBucket === 'IN_PROGRESS');
    if (liveReg) {
      return {
        kind: 'registered' as const,
        live: true,
        id: liveReg.tournament.id,
        name: liveReg.tournament.name,
        joinCode: liveReg.tournament.joinCode,
        playerCount: liveReg.tournament.playerCount,
        seatCap: liveReg.tournament.seatCap ?? liveReg.tournament.playerCount,
      };
    }
    const upcomingManaged = hub.managed.find((m) => m.lifecycleBucket === 'UPCOMING_PREP');
    if (upcomingManaged) {
      return {
        kind: 'managed' as const,
        live: false,
        id: upcomingManaged.tournament.id,
        name: upcomingManaged.tournament.name,
        joinCode: upcomingManaged.tournament.joinCode,
        playerCount: upcomingManaged.registeredCount || upcomingManaged.tournament.playerCount,
        seatCap: upcomingManaged.seatCap,
      };
    }
    const upcomingReg = hub.registered.find((r) => r.lifecycleBucket === 'UPCOMING_PREP');
    if (upcomingReg) {
      return {
        kind: 'registered' as const,
        live: false,
        id: upcomingReg.tournament.id,
        name: upcomingReg.tournament.name,
        joinCode: upcomingReg.tournament.joinCode,
        playerCount: upcomingReg.tournament.playerCount,
        seatCap: upcomingReg.tournament.seatCap ?? upcomingReg.tournament.playerCount,
      };
    }
    return null;
  }, [hub]);

  const myEventsCount = (hub?.counts.managed ?? 0) + (hub?.counts.registered ?? 0);

  const defaultGeo = useMemo(
    () =>
      locale === 'zh-TW'
        ? { city: 'Taipei', countryCode: 'TW', timezone: 'Asia/Taipei', lat: 25.0478, lng: 121.517 }
        : { city: 'Hong Kong', countryCode: 'HK', timezone: 'Asia/Hong_Kong', lat: 22.3193, lng: 114.1694 },
    [locale],
  );

  const presets = useMemo<QuickPresetSpec[]>(
    () => [
      {
        id: 'quick8',
        badge: copy.preset8Badge,
        title: copy.preset8Title,
        subtitle: copy.preset8Sub,
        duration: copy.preset8Dur,
        defaultName: copy.preset8Name,
        config: {
          entryStage: 'SWISS_TO_TOPCUT',
          matchFormat: '3ON3_4_7',
          playerCount: 8,
          seatCap: 8,
          swissRounds: 3,
          stadiumCount: 2,
          topCutFormat: 'SINGLE_ELIM',
          topCutUpperCount: 4,
          topCutLowerCount: 0,
          grandFinalsPolicy: 'SINGLE_SET_ADVANTAGE',
          includeThirdPlace: true,
          deckVisibility: 'CLOSED_SWISS_OPEN_TOPCUT',
          city: defaultGeo.city,
          countryCode: defaultGeo.countryCode,
          timezone: defaultGeo.timezone,
          registrationMode: 'ADVANCE_SIGNUP',
        },
      },
      {
        id: 'quick16',
        badge: copy.preset16Badge,
        title: copy.preset16Title,
        subtitle: copy.preset16Sub,
        duration: copy.preset16Dur,
        defaultName: copy.preset16Name,
        config: {
          entryStage: 'SWISS_TO_TOPCUT',
          matchFormat: '3ON3_4_7',
          playerCount: 16,
          seatCap: 16,
          swissRounds: 4,
          stadiumCount: 4,
          topCutFormat: 'SPLIT_START_DE',
          topCutUpperCount: 4,
          topCutLowerCount: 4,
          grandFinalsPolicy: 'SINGLE_SET_ADVANTAGE',
          deckVisibility: 'CLOSED_SWISS_OPEN_TOPCUT',
          city: defaultGeo.city,
          countryCode: defaultGeo.countryCode,
          timezone: defaultGeo.timezone,
          registrationMode: 'ADVANCE_SIGNUP',
        },
      },
      {
        id: 'quick35',
        badge: copy.preset35Badge,
        title: copy.preset35Title,
        subtitle: copy.preset35Sub,
        duration: copy.preset35Dur,
        defaultName: copy.preset35Name,
        config: {
          entryStage: 'SWISS_TO_TOPCUT',
          matchFormat: '3ON3_4_7',
          playerCount: 35,
          seatCap: 35,
          swissRounds: 5,
          stadiumCount: 4,
          topCutFormat: 'SPLIT_START_DE',
          topCutUpperCount: 4,
          topCutLowerCount: 4,
          grandFinalsPolicy: 'SINGLE_SET_ADVANTAGE',
          deckVisibility: 'CLOSED_SWISS_OPEN_TOPCUT',
          city: defaultGeo.city,
          countryCode: defaultGeo.countryCode,
          timezone: defaultGeo.timezone,
          registrationMode: 'ADVANCE_SIGNUP',
        },
      },
    ],
    [copy, defaultGeo],
  );

  const openQuickModal = (preset: QuickPresetSpec) => {
    setLaunchError(null);
    setActivePreset(preset);
    setEventName(preset.defaultName);
    setStartMode('REGISTRATION_OPEN');
  };

  const openReuseLastModal = () => {
    if (!lastConfig) return;
    openQuickModal({
      id: 'last',
      badge: copy.reuseLastBadge,
      title: `${copy.reuseLastPrefix} (${lastConfig.playerCount}${copy.playersUnit})`,
      subtitle: describeConfigShort(lastConfig, copy),
      duration: '',
      defaultName: lastConfig.name || copy.preset16Name,
      config: {
        entryStage: lastConfig.entryStage,
        matchFormat: lastConfig.matchFormat,
        playerCount: lastConfig.playerCount,
        seatCap: lastConfig.seatCap,
        swissRounds: lastConfig.swissRounds,
        stadiumCount: lastConfig.stadiumCount,
        topCutFormat: lastConfig.topCutFormat,
        topCutUpperCount: lastConfig.topCutUpperCount,
        topCutLowerCount: lastConfig.topCutLowerCount,
        grandFinalsPolicy: lastConfig.grandFinalsPolicy,
        includeThirdPlace: lastConfig.includeThirdPlace,
        deckVisibility: lastConfig.deckVisibility,
        city: lastConfig.city,
        countryCode: lastConfig.countryCode,
        timezone: lastConfig.timezone,
        registrationMode: lastConfig.registrationMode,
      },
    });
  };

  const handleQuickLaunch = () => {
    if (!activePreset || launchingRef.current || launching) return;
    const preset = activePreset;
    requireAuth(
      async () => {
        if (launchingRef.current) return;
        launchingRef.current = true;
        setLaunching(true);
        setLaunchError(null);
        try {
          const cfg = preset.config;
          const cleanName = eventName.trim() || preset.defaultName;
          const res = await api.createTournament({
            name: cleanName,
            city: cfg.city,
            countryCode: cfg.countryCode,
            timezone: cfg.timezone,
            lat: cfg.countryCode === 'TW' ? 25.0478 : defaultGeo.lat,
            lng: cfg.countryCode === 'TW' ? 121.517 : defaultGeo.lng,
            stadiumCount: cfg.stadiumCount,
            playerCount: cfg.playerCount,
            seatCap: cfg.seatCap,
            swissRounds: cfg.entryStage === 'ROUND_ROBIN' ? 0 : cfg.swissRounds,
            topCutFormat: cfg.topCutFormat,
            topCutUpperCount: cfg.topCutUpperCount,
            topCutLowerCount: cfg.topCutLowerCount,
            grandFinalsPolicy: cfg.grandFinalsPolicy,
            advantageType: 'POINT_PLUS_ONE',
            includeThirdPlace:
              cfg.topCutFormat === 'SINGLE_ELIM' ? cfg.includeThirdPlace : undefined,
            deckVisibility: cfg.deckVisibility,
            startMode,
            visibility: 'PUBLIC_GLOBE',
            checkInDeadline: copy.checkInDefault,
            startsAt: new Date(Date.now() + 30 * 60_000).toISOString(),
            creationMode: 'CUSTOM',
            registrationMode: startMode === 'IMMEDIATE_DEMO' ? 'ONSITE_WALKIN' : 'ADVANCE_SIGNUP',
            entryStage: cfg.entryStage,
            matchFormat: cfg.matchFormat,
          });

          const saved: LastHostConfig = {
            savedAt: new Date().toISOString(),
            name: cleanName,
            city: cfg.city,
            countryCode: cfg.countryCode,
            timezone: cfg.timezone,
            entryStage: cfg.entryStage,
            matchFormat: cfg.matchFormat,
            playerCount: cfg.playerCount,
            seatCap: cfg.seatCap,
            swissRounds: cfg.swissRounds,
            stadiumCount: cfg.stadiumCount,
            topCutFormat: cfg.topCutFormat,
            topCutUpperCount: cfg.topCutUpperCount,
            topCutLowerCount: cfg.topCutLowerCount,
            grandFinalsPolicy: cfg.grandFinalsPolicy,
            includeThirdPlace: cfg.includeThirdPlace,
            deckVisibility: cfg.deckVisibility,
            registrationMode: startMode === 'IMMEDIATE_DEMO' ? 'ONSITE_WALKIN' : 'ADVANCE_SIGNUP',
          };
          saveLastHostConfig(saved);
          setLastConfig(saved);

          const created = res.tournament;
          setActivePreset(null);

          if (startMode === 'IMMEDIATE_DEMO') {
            onNavigate(`/tournaments/${created.id}`);
            return;
          }

          const joinCode = created.joinCode ?? 'BX26-OPEN';
          const origin =
            typeof window !== 'undefined' ? window.location.origin : 'https://bxarena.com';
          setCreatedPoster({
            tournamentId: created.id,
            posterInput: {
              tournamentName: created.name,
              joinCode,
              joinUrl: `${origin}/join/${joinCode}`,
              city: created.city,
              venueAddress: created.venueAddress ?? cfg.city,
              entryStageLabel: preset.subtitle,
              formatLabel: preset.title,
              stadiumCount: cfg.stadiumCount,
              seatCap: cfg.seatCap,
              durationLabel: preset.duration || undefined,
              checkInDeadline: copy.checkInDefault,
            },
          });
        } catch (err) {
          setLaunchError(err instanceof Error ? err.message : copy.modalCreateError);
        } finally {
          launchingRef.current = false;
          setLaunching(false);
        }
      },
      {
        title: copy.authPromptTitle,
        subtitle: copy.authPromptSub,
        returnTo: '/',
      },
    );
  };

  const handleJoinCodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = joinCodeInput.trim().toUpperCase().replace(/[^A-Z0-9-]/g, '');
    if (cleaned.length < 4) {
      setJoinCodeErr(copy.codeInvalidHint);
      return;
    }
    setJoinCodeErr(null);
    onNavigate(`/join/${encodeURIComponent(cleaned)}`);
  };

  return (
    <div
      data-testid="lite-home-view"
      className="mx-auto w-full max-w-2xl space-y-5 px-4 pb-8 sm:px-6"
    >
      {/* Clean Lite Masthead */}
      <div className="flex items-start justify-between gap-3 pt-1">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-1.5 rounded-full border border-[#F5B942]/40 bg-[#F5B942]/12 px-3 py-1 text-[11px] font-extrabold tracking-wider text-[#F5B942]">
            <Lightning size={13} weight="fill" />
            <span>{copy.modeBadge}</span>
          </div>
          <h1 className="font-display text-2xl font-extrabold tracking-tight text-[#F4F7FA] sm:text-3xl">
            {copy.heroTitle}
          </h1>
          <p className="text-xs leading-relaxed text-[#94A3B8] sm:text-sm">{copy.heroSub}</p>
        </div>
      </div>

      {/* Contextual Resume Card (auto-surfaces active/upcoming match so user taps once to resume) */}
      {resumeItem && (
        <div
          data-testid="lite-resume-card"
          className="bezel-card-elevated rounded-3xl border border-[#10B981]/40 bg-gradient-to-br from-[#10B981]/14 via-[#0E1525] to-[#0E1525] p-4 sm:p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-extrabold ${
                resumeItem.live
                  ? 'border border-[#10B981]/45 bg-[#10B981]/16 text-[#10B981]'
                  : 'border border-[#38BDF8]/40 bg-[#38BDF8]/15 text-[#38BDF8]'
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  resumeItem.live ? 'bg-[#10B981] animate-pulse' : 'bg-[#38BDF8]'
                }`}
              />
              {resumeItem.live ? copy.resumeLiveLabel : copy.resumeUpcomingLabel}
            </span>
            {resumeItem.joinCode && (
              <span className="font-mono-num rounded-lg border border-white/12 bg-[#05070B]/70 px-2 py-0.5 text-[11px] font-bold text-[#CBD5E1]">
                {resumeItem.joinCode}
              </span>
            )}
          </div>
          <div className="mt-2.5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <div className="truncate font-display text-lg font-extrabold text-[#F4F7FA]">
                {resumeItem.name}
              </div>
              <div className="mt-0.5 inline-flex items-center gap-1.5 text-xs text-[#94A3B8]">
                <Users size={13} />
                <span className="font-mono-num">
                  {resumeItem.playerCount} / {resumeItem.seatCap} {copy.playersUnit}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => onNavigate(`/tournaments/${resumeItem.id}`)}
              className="inline-flex min-h-[46px] shrink-0 items-center justify-center gap-2 rounded-2xl bg-[#10B981] px-4 py-2.5 text-sm font-extrabold text-[#05070B] shadow-[0_8px_24px_rgba(16,185,129,0.28)] transition hover:bg-[#34D399] active:scale-[0.98]"
            >
              <Play size={16} weight="fill" />
              <span>{resumeItem.kind === 'managed' ? copy.resumeManageBtn : copy.resumePlayerBtn}</span>
            </button>
          </div>
        </div>
      )}

      {/* Primary Card 1: 10-Second Quick Host (Hick's Law — max 3 presets + optional Reuse Last) */}
      <section className="bezel-card-elevated rounded-3xl p-4 sm:p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 font-display text-lg font-extrabold text-[#F4F7FA]">
              <Crown size={19} weight="fill" className="text-[#F5B942]" />
              <span>{copy.quickHostTitle}</span>
            </h2>
            <p className="mt-0.5 text-xs text-[#94A3B8]">{copy.quickHostSub}</p>
          </div>
        </div>

        {/* Optional 1-Tap Reuse Last Config Pill */}
        {lastConfig && (
          <button
            type="button"
            data-testid="lite-reuse-last-btn"
            onClick={openReuseLastModal}
            className="flex w-full items-center justify-between gap-3 rounded-2xl border border-[#F5B942]/45 bg-[#F5B942]/10 px-4 py-3 text-left transition hover:border-[#F5B942] hover:bg-[#F5B942]/16 active:scale-[0.99]"
          >
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] font-extrabold text-[#F5B942]">
                <ArrowCounterClockwise size={13} weight="bold" />
                <span>{copy.reuseLastBadge}</span>
              </div>
              <div className="mt-0.5 truncate text-sm font-bold text-[#F4F7FA]">
                {describeConfigShort(lastConfig, copy)}
              </div>
            </div>
            <ArrowRight size={17} weight="bold" className="shrink-0 text-[#F5B942]" />
          </button>
        )}

        {/* 3 Zero-Decision Presets */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          {presets.map((preset) => (
            <button
              key={preset.id}
              type="button"
              data-testid={`lite-preset-${preset.id}`}
              onClick={() => openQuickModal(preset)}
              className={`group flex min-h-[96px] flex-col justify-between rounded-2xl border p-3.5 text-left transition active:scale-[0.98] ${
                preset.id === 'quick16'
                  ? 'border-[#00D4FF]/55 bg-[#00D4FF]/10 hover:border-[#00D4FF] hover:bg-[#00D4FF]/16'
                  : 'border-white/12 bg-[#05070B]/75 hover:border-[#00D4FF]/50 hover:bg-[#111A2E]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${
                    preset.id === 'quick16'
                      ? 'bg-[#00D4FF] text-[#05070B]'
                      : 'border border-white/14 bg-white/6 text-[#CBD5E1]'
                  }`}
                >
                  {preset.badge}
                </span>
                <span className="font-mono-num text-[10px] text-[#8B97A8]">{preset.duration}</span>
              </div>
              <div className="mt-2">
                <div className="font-display text-base font-extrabold text-[#F4F7FA] group-hover:text-[#00D4FF]">
                  {preset.title}
                </div>
                <div className="mt-0.5 text-[11px] leading-snug text-[#94A3B8]">
                  {preset.subtitle}
                </div>
              </div>
            </button>
          ))}
        </div>

        {/* Progressive Disclosure: Advanced Wizard / Custom Shortcuts */}
        <div className="grid grid-cols-2 gap-2 pt-1">
          <button
            type="button"
            data-testid="lite-open-wizard-btn"
            onClick={() => onNavigate('/host?mode=wizard')}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-white/12 bg-[#05070B]/70 px-3 py-2 text-xs font-bold text-[#CBD5E1] transition hover:border-[#00D4FF]/50 hover:text-[#00D4FF]"
          >
            <ListChecks size={15} weight="bold" />
            <span className="truncate">{copy.wizardBtn}</span>
          </button>
          <button
            type="button"
            data-testid="lite-open-custom-btn"
            onClick={() => onNavigate('/host?mode=custom')}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-white/12 bg-[#05070B]/70 px-3 py-2 text-xs font-bold text-[#CBD5E1] transition hover:border-[#00D4FF]/50 hover:text-[#00D4FF]"
          >
            <SlidersHorizontal size={15} weight="bold" />
            <span className="truncate">{copy.customBtn}</span>
          </button>
        </div>
      </section>

      {/* Primary Card 2: Scan QR & My Events (Big Thumb-Zone Targets) */}
      <section className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            data-testid="lite-scan-qr-btn"
            onClick={onOpenScanner}
            className="bezel-card flex min-h-[104px] flex-col justify-between rounded-3xl p-4 text-left transition hover:border-[#00D4FF]/55 active:scale-[0.98]"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#00D4FF]/16 text-[#00D4FF]">
              <Camera size={21} weight="fill" />
            </div>
            <div className="mt-3">
              <div className="font-display text-sm font-extrabold text-[#F4F7FA] sm:text-base">
                {copy.scanTitle}
              </div>
              <div className="mt-0.5 text-[11px] text-[#94A3B8]">{copy.scanSub}</div>
            </div>
          </button>

          <button
            type="button"
            data-testid="lite-my-events-btn"
            onClick={() => onNavigate('/events')}
            className="bezel-card flex min-h-[104px] flex-col justify-between rounded-3xl p-4 text-left transition hover:border-[#00D4FF]/55 active:scale-[0.98]"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[#F5B942]/16 text-[#F5B942]">
                <CalendarCheck size={21} weight="fill" />
              </div>
              {user && myEventsCount > 0 && (
                <span className="font-mono-num rounded-full border border-[#F5B942]/45 bg-[#F5B942]/14 px-2.5 py-0.5 text-xs font-extrabold text-[#F5B942]">
                  {myEventsCount}
                </span>
              )}
            </div>
            <div className="mt-3">
              <div className="font-display text-sm font-extrabold text-[#F4F7FA] sm:text-base">
                {copy.myEventsTitle}
              </div>
              <div className="mt-0.5 text-[11px] text-[#94A3B8]">
                {user ? copy.myEventsSub(myEventsCount) : copy.myEventsSubGuest}
              </div>
            </div>
          </button>
        </div>

        {/* Direct Join Code Input Bar */}
        <form
          onSubmit={handleJoinCodeSubmit}
          className="bezel-card flex items-center gap-2 rounded-2xl p-2 pl-3.5"
        >
          <Ticket size={18} className="shrink-0 text-[#8B97A8]" />
          <input
            type="text"
            data-testid="lite-join-code-input"
            value={joinCodeInput}
            onChange={(e) => {
              setJoinCodeErr(null);
              setJoinCodeInput(e.target.value);
            }}
            placeholder={copy.codePlaceholder}
            className="font-mono-num min-w-0 flex-1 bg-transparent py-2 text-sm text-[#F4F7FA] placeholder:font-sans placeholder:text-xs placeholder:text-[#64748B] focus:outline-none"
          />
          <button
            type="submit"
            data-testid="lite-join-code-submit"
            className="inline-flex min-h-[40px] shrink-0 items-center gap-1 rounded-xl bg-white/10 px-4 text-xs font-extrabold text-[#F4F7FA] transition hover:bg-[#00D4FF] hover:text-[#05070B]"
          >
            <span>{copy.codeJoinBtn}</span>
            <ArrowRight size={13} weight="bold" />
          </button>
        </form>
        {joinCodeErr && <p className="px-2 text-xs text-[#FF6B81]">{joinCodeErr}</p>}
      </section>

      {/* Seamless 1-Tap Switch to Full Edition */}
      <section className="rounded-3xl border border-white/10 bg-[#0B1221]/85 p-4 sm:p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl border border-[#00D4FF]/30 bg-[#00D4FF]/10 text-[#00D4FF]">
              <Compass size={19} weight="fill" />
            </div>
            <div>
              <div className="text-sm font-extrabold text-[#F4F7FA]">{copy.fullBannerTitle}</div>
              <p className="mt-0.5 text-xs leading-relaxed text-[#8B97A8]">{copy.fullBannerSub}</p>
            </div>
          </div>
          <button
            type="button"
            data-testid="lite-switch-to-full-btn"
            onClick={() => setWorkspaceMode('full')}
            className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-full border border-[#00D4FF]/55 bg-[#00D4FF]/12 px-4 py-2 text-xs font-extrabold text-[#00D4FF] transition hover:bg-[#00D4FF] hover:text-[#05070B] active:scale-[0.98]"
          >
            <Sparkle size={14} weight="fill" />
            <span>{copy.fullBannerBtn}</span>
          </button>
        </div>
      </section>

      {/* 1-Step Quick Launch Modal */}
      {activePreset && (
        <div
          className="safe-modal-backdrop fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 backdrop-blur-sm sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-label={copy.modalTitle}
        >
          <div className="bezel-card-elevated w-full max-w-md space-y-4 rounded-3xl border border-white/15 p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="inline-flex items-center gap-1.5 rounded-full border border-[#00D4FF]/40 bg-[#00D4FF]/12 px-2.5 py-0.5 text-[10px] font-extrabold text-[#00D4FF]">
                  <QrCode size={12} weight="bold" />
                  <span>{activePreset.title}</span>
                </div>
                <h3 className="mt-1.5 font-display text-lg font-extrabold text-[#F4F7FA]">
                  {copy.modalTitle}
                </h3>
                <p className="mt-0.5 text-xs text-[#94A3B8]">{activePreset.subtitle}</p>
              </div>
              <button
                type="button"
                onClick={() => setActivePreset(null)}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-white/14 bg-white/5 text-[#CBD5E1] hover:text-white"
              >
                <X size={15} weight="bold" />
              </button>
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="lite-quick-name"
                className="block text-xs font-bold text-[#CBD5E1]"
              >
                {copy.modalNameLabel}
              </label>
              <input
                id="lite-quick-name"
                data-testid="lite-quick-name-input"
                type="text"
                value={eventName}
                onChange={(e) => {
                  setLaunchError(null);
                  setEventName(e.target.value);
                }}
                className="w-full rounded-2xl border border-white/15 bg-[#05070B] px-3.5 py-3 text-sm font-semibold text-white focus:border-[#00D4FF] focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <div className="text-xs font-bold text-[#CBD5E1]">{copy.modalModeLabel}</div>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    {
                      mode: 'REGISTRATION_OPEN' as const,
                      title: copy.modalModeAdvance,
                      desc: copy.modalModeAdvanceDesc,
                    },
                    {
                      mode: 'IMMEDIATE_DEMO' as const,
                      title: copy.modalModeInstant,
                      desc: copy.modalModeInstantDesc,
                    },
                  ] as const
                ).map((opt) => {
                  const selected = startMode === opt.mode;
                  return (
                    <button
                      key={opt.mode}
                      type="button"
                      onClick={() => setStartMode(opt.mode)}
                      className={`rounded-2xl border p-3 text-left transition ${
                        selected
                          ? 'border-[#00D4FF] bg-[#00D4FF]/14'
                          : 'border-white/12 bg-[#05070B]/70 hover:border-white/25'
                      }`}
                    >
                      <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#F4F7FA]">
                        {selected && (
                          <CheckCircle size={14} weight="fill" className="shrink-0 text-[#00D4FF]" />
                        )}
                        <span>{opt.title}</span>
                      </div>
                      <div className="mt-1 text-[10px] leading-snug text-[#94A3B8]">{opt.desc}</div>
                    </button>
                  );
                })}
              </div>
            </div>

            {launchError && (
              <div className="rounded-xl border border-[#FF3B5C]/45 bg-[#FF3B5C]/12 px-3 py-2 text-xs text-[#FF8CA0]">
                {launchError}
              </div>
            )}

            <button
              type="button"
              data-testid="lite-quick-launch-submit"
              disabled={launching}
              onClick={handleQuickLaunch}
              className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#00D4FF] px-4 py-3 text-sm font-extrabold text-[#05070B] shadow-[0_10px_28px_rgba(0,212,255,0.28)] transition hover:bg-[#3CE0FF] disabled:opacity-60"
            >
              <Lightning size={17} weight="fill" />
              <span>{launching ? copy.modalLaunching : copy.modalLaunchBtn}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setActivePreset(null);
                onNavigate('/host?mode=custom');
              }}
              className="w-full py-1 text-center text-xs font-semibold text-[#8B97A8] transition hover:text-[#00D4FF]"
            >
              {copy.modalTweakBtn}
            </button>
          </div>
        </div>
      )}

      {/* Instant QR Poster Sheet right after quick creation */}
      {createdPoster && (
        <QrPosterSheet
          open={true}
          posterInput={createdPoster.posterInput}
          tournamentId={createdPoster.tournamentId}
          onClose={() => setCreatedPoster(null)}
          onOpenTournamentControl={(tid) => {
            setCreatedPoster(null);
            onNavigate(`/tournaments/${tid}`);
          }}
          onOpenJoinPage={(code) => {
            setCreatedPoster(null);
            onNavigate(`/join/${code}`);
          }}
        />
      )}
    </div>
  );
}
