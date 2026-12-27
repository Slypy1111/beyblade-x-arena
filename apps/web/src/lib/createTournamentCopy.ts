import type {
  DirectElimByeWarning,
  GrandFinalsPolicy,
  MakespanEstimate,
  MakespanMitigation,
  WizardAdjustment,
  WizardAnswers,
  WizardEntryStage,
  WizardMatchFormat,
  WizardRecommendationResult,
  WizardSeedingMode,
  WizardTopCutFormat,
} from '@beyblade-x/domain';
import type { AppLocale } from './i18n.tsx';

export interface OrganizerPresetLocalized {
  id: string;
  label: string;
  badge: string;
  defaultName: string;
  patch: Partial<WizardAnswers>;
}

export interface HostUiCopy {
  defaultEventName: string;
  defaultVenueAddress: string;
  defaultCity: string;
  fallbackEventSuffix: string;
  checkInDeadlineFmt: (mins: number) => string;
  checkInShortFmt: (mins: number) => string;
  durationRangeFmt: (min: number, max: number) => string;
  authPromptTitle: string;
  authPromptSubtitle: string;
  createFailed: string;
  invalidNameErr: string;
  presetAppliedFmt: (label: string) => string;
  storeAppliedFmt: (name: string, city: string, stadiums: number, lat: number, lng: number) => string;
  rrCapAdjustedTo6: string;
  rrCapSwitchedToSwissFmt: (n: number) => string;
  autoAlignedSwissFmt: (n: number, rounds: number, cut: number) => string;
  autoAlignedTimedFmt: (n: number, cut: number) => string;
  autoAlignedDirectFmt: (n: number) => string;
  autoAlignedRrFmt: (n: number) => string;
  closeToastAria: string;
  systemValidationPrefix: string;
  // Registration mode & logistics
  regModeAdvanceLabel: string;
  regModeAdvanceDesc: string;
  regModeWalkinLabel: string;
  regModeWalkinDesc: string;
  storePickerLabel: string;
  storePickerClear: string;
  storePickerPlaceholder: string;
  storePickerCloseAria: string;
  storePickerLoading: string;
  storePickerEmpty: string;
  storeTierArena: string;
  storeTierRetail: string;
  cityLabel: string;
  venueAddressLabel: string;
  coordsPrefix: string;
  lockedStorePrefix: string;
  clubSelectLabel: string;
  clubSelectNone: string;
  tierSelectLabel: string;
  tierSelectNone: string;
  tierOptionSuffix: string;
  feeNoteLabel: string;
  feeNotePlaceholder: string;
  // Q1 - Q8
  q1Title: string;
  q1Desc: string;
  q2Title: string;
  q2DescDirect: string;
  q2DescRr: string;
  q2DescSwiss: string;
  q2CustomCountLabel: (min: number, max: number) => string;
  q2CountRangeHint: (min: number, max: number) => string;
  q2ByeWarnTitle: string;
  q2ByeWarnMsg: (w: DirectElimByeWarning) => string;
  q2ByeBracketSize: string;
  q2ByeR1Byes: string;
  q2ByeR1Real: string;
  q2ByeRerouteHeading: string;
  q2ByeSlotsUnit: string;
  q2RrPreviewHeader: (n: number) => string;
  q2RrOddByeBadge: string;
  q2RrTotalRounds: string;
  q2RrMatchesPerRound: string;
  q2RrTotalMatches: string;
  q2RrEstCmax: string;
  q2RrOver12Warn: (n: number, totalMatches: number) => string;
  q3Title: string;
  q3Desc: (n: number) => string;
  q3RrFinishLabel: string;
  q3RrPureTitle: string;
  q3RrPureDesc: string;
  q3RrTop4Title: string;
  q3RrTop4Desc: string;
  q3StandardCutsLabel: string;
  q3NoTopCut: string;
  q3TopCutChip: (k: number) => string;
  q3FlagshipBadge: string;
  q3AdvancedTop12Summary: string;
  q3AdvancedTop12Desc: string;
  q3AdvancedTop12Btn: string;
  q3FormatArchLabel: string;
  q3FormatUpperLowerFmt: (u: number, l: number) => string;
  q3FormatTotalFmt: (u: number) => string;
  q3ThirdPlaceTitle: string;
  q3ThirdPlaceDesc: string;
  q3GfPolicyLabel: string;
  q3SeedingLabel: string;
  q4TitleTimed: string;
  q4TitleSwiss: string;
  q4TimedMinsLabel: string;
  q4MinMatchesLabel: string;
  q4SwissDesc: (n: number, cut: number) => string;
  q4TieRiskTitle: string;
  q4TieRiskDesc: (n: number, rounds: number, cut: number, minCut: number, maxCut: number) => string;
  q5Title: string;
  q5BanlistText: string;
  q6Title: string;
  q6VisibilityLabel: string;
  q6VisClosedOpen: string;
  q6VisOpenAll: string;
  q6VisJudgeOnly: string;
  q6Phase2Resubmit: string;
  q7Title: string;
  q7Desc: string;
  q7StadiumChip: (s: number) => string;
  q7VenueCapLabel: string;
  q7VenueCapPlaceholder: string;
  q7MitigationTitle: string;
  q7MitigationSavedFmt: (minS: number, maxS: number, desc: string) => string;
  q7MitigationApplyBtn: string;
  q8Title: string;
  // Summary & Backtracking
  summaryBackToEditBtn: string;
  summaryDiffsFound: (count: number) => string;
  // Custom Single Screen extra strings
  customRrSummaryFmt: (total: number, isOdd: boolean) => string;
  // Split-start schematic
  schematicTitle: (total: number, upper: number, lower: number) => string;
  schematicBadge8u8l: string;
  schematicBadgeDefault: string;
  schematicUpperTitle: string;
  schematicUpperSeeds: (upper: number) => string;
  schematicUpperDesc: string;
  schematicLowerTitle: string;
  schematicLowerSeeds: (start: number, end: number) => string;
  schematicLowerDesc: string;
  schematicRoutingTitle: string;
  schematicUqfLoser: string;
  schematicUqfNote: string;
  schematicUsCross: string;
  schematicUsCrossNote: string;
  schematicUfLoser: string;
  schematicLfLabel: string;
  schematicLfNote: string;
  schematic4u4lUsLoser: string;
  schematic4u4lNote: string;
  schematic4u4lLfNote: string;
  schematic4u8lNote: string;
  schematic2u2lUfLoser: string;
  schematic2u2lNote: string;
}

const ENTRY_STAGE_BY_LOCALE: Record<
  AppLocale,
  Record<WizardEntryStage, { title: string; desc: string }>
> = {
  'zh-HK': {
    SWISS_TO_TOPCUT: {
      title: '瑞士輪晉級淘汰賽',
      desc: '標準多輪瑞士積分，取上位種子晉級淘汰賽決出冠軍。',
    },
    TIMED_RANKED_TO_TOPCUT: {
      title: '限時積分排位賽',
      desc: '於限定時間內自由配對累計 ELO 積分，取前段班進入淘汰賽。',
    },
    DIRECT_ELIM: {
      title: '直接單敗 / 雙敗淘汰',
      desc: '免預賽立即開打淘汰樹，建議使用 2 的次方人數以達零輪空。',
    },
    ROUND_ROBIN: {
      title: '單循環賽 (3–16 人 · 每人互打一次)',
      desc: '3–16 人門店交流與親友聚會首選，Berger 循環配對保證每人互打一次、零重複對局。',
    },
  },
  'zh-TW': {
    SWISS_TO_TOPCUT: {
      title: '瑞士輪晉級淘汰賽',
      desc: '標準多輪瑞士積分，取上位種子晉級淘汰賽決出冠軍。',
    },
    TIMED_RANKED_TO_TOPCUT: {
      title: '限時積分排位賽',
      desc: '於限定時間內自由配對累計 ELO 積分，取前段班進入淘汰賽。',
    },
    DIRECT_ELIM: {
      title: '直接單敗 / 雙敗淘汰',
      desc: '免預賽立即開打淘汰樹，建議使用 2 的次方人數以達零輪空。',
    },
    ROUND_ROBIN: {
      title: '單循環賽 (3–16 人 · 每人互打一次)',
      desc: '3–16 人門市交流與親友聚會首選，Berger 循環配對保證每人互打一次、零重複對局。',
    },
  },
  'zh-CN': {
    SWISS_TO_TOPCUT: {
      title: '瑞士轮晋级淘汰赛',
      desc: '标准多轮瑞士积分，取上位种子晋级淘汰赛决出冠军。',
    },
    TIMED_RANKED_TO_TOPCUT: {
      title: '限时积分排位赛',
      desc: '在限定时间内自由配对累计 ELO 积分，取前列选手进入淘汰赛。',
    },
    DIRECT_ELIM: {
      title: '直接单败 / 双败淘汰',
      desc: '免预赛立即开打淘汰树，建议使用 2 的次方人数以实现零轮空。',
    },
    ROUND_ROBIN: {
      title: '单循环赛 (3–16 人 · 每人互打一次)',
      desc: '3–16 人门店交流与好友聚会首选，Berger 循环配对保证每人互打一次、零重复对局。',
    },
  },
  en: {
    SWISS_TO_TOPCUT: {
      title: 'Swiss → Top Cut Bracket',
      desc: 'Standard multi-round Swiss standings advancing top seeds into an elimination bracket.',
    },
    TIMED_RANKED_TO_TOPCUT: {
      title: 'Timed Ranked Queue → Top Cut',
      desc: 'Open matchmaking pool within a time limit accumulating ELO ratings before Top Cut.',
    },
    DIRECT_ELIM: {
      title: 'Direct Single / Double Elimination',
      desc: 'Jump straight into the bracket without prelims; power-of-2 counts avoid R1 byes.',
    },
    ROUND_ROBIN: {
      title: 'Round Robin (3–16 Players · All-Play-All)',
      desc: 'Ideal for 3–16 player shop meetups; Berger pairings ensure every player meets once.',
    },
  },
  ja: {
    SWISS_TO_TOPCUT: {
      title: 'スイスドロー → 決勝トーナメント',
      desc: '規定ラウンドのスイス予選後、上位シードが決勝トーナメントへ進出します。',
    },
    TIMED_RANKED_TO_TOPCUT: {
      title: '時間制ランクマッチ → 決勝T',
      desc: '制限時間内のフリー対戦でレートを競い、上位選手が決勝へ進出します。',
    },
    DIRECT_ELIM: {
      title: 'ダイレクト淘汰トーナメント',
      desc: '予選なしで即トーナメント開始。2の累乗人数なら1回戦シード（不戦勝）ゼロ。',
    },
    ROUND_ROBIN: {
      title: '総当たりリーグ戦 (3–16人)',
      desc: '3–16人の店舗大会に最適。ベルガー方式で全員と重複なく1回ずつ対戦します。',
    },
  },
  th: {
    SWISS_TO_TOPCUT: {
      title: 'Swiss → รอบคัดออก Top Cut',
      desc: 'แข่งเก็บคะแนน Swiss หลายรอบแล้วคัดอันดับต้นเข้าสู่สายแพ้คัดออก',
    },
    TIMED_RANKED_TO_TOPCUT: {
      title: 'จัดอันดับจับเวลา → Top Cut',
      desc: 'จับคู่แข่งสะสมคะแนน ELO ภายในเวลาที่กำหนดแล้วคัดอันดับต้นเข้ารอบชิง',
    },
    DIRECT_ELIM: {
      title: 'แพ้คัดออกโดยตรง (Single / Double Elim)',
      desc: 'เข้าสายแพ้คัดออกทันที แนะนำจำนวนผู้เล่นกำลังสองเพื่อลดบายรอบแรก',
    },
    ROUND_ROBIN: {
      title: 'พบกันหมด Round Robin (3–16 คน)',
      desc: 'เหมาะสำหรับแข่งร้าน 3–16 คน ตาราง Berger ให้ทุกคนเจอกันครบไม่ซ้ำคู่',
    },
  },
};

const FORMAT_LABELS_BY_LOCALE: Record<AppLocale, Record<WizardTopCutFormat, string>> = {
  'zh-HK': {
    SPLIT_START_DE: '分層雙敗復活甲（上位復活甲 + 下位單敗）',
    DOUBLE_ELIM: '標準雙敗淘汰（全員復活甲）',
    SINGLE_ELIM: '單敗淘汰',
    AFL_FINAL_EIGHT: '澳洲 AFL 八強賽制（4上4下無重賽）',
    NONE: '純循環積分賽（無淘汰樹）',
  },
  'zh-TW': {
    SPLIT_START_DE: '分層雙敗復活甲（上位復活甲 + 下位單敗）',
    DOUBLE_ELIM: '標準雙敗淘汰（全員復活甲）',
    SINGLE_ELIM: '單敗淘汰',
    AFL_FINAL_EIGHT: '澳洲 AFL 八強賽制（4上4下無重賽）',
    NONE: '純循環積分賽（無淘汰樹）',
  },
  'zh-CN': {
    SPLIT_START_DE: '分层双败复活甲（上位复活甲 + 下位单败）',
    DOUBLE_ELIM: '标准双败淘汰（全员复活甲）',
    SINGLE_ELIM: '单败淘汰',
    AFL_FINAL_EIGHT: '澳洲 AFL 八强赛制（4上4下无重赛）',
    NONE: '纯循环积分赛（无淘汰树）',
  },
  en: {
    SPLIT_START_DE: 'Split-Start Double Elim (Upper Shield + Lower Single Elim)',
    DOUBLE_ELIM: 'Standard Double Elimination (Full Resurrection Shield)',
    SINGLE_ELIM: 'Single Elimination',
    AFL_FINAL_EIGHT: 'AFL Final Eight (4U+4L · Zero Rematch)',
    NONE: 'Pure Round-Robin Standings (No Top Cut)',
  },
  ja: {
    SPLIT_START_DE: 'スプリットDE復活甲（上位ダブル＋下位シングル）',
    DOUBLE_ELIM: '標準ダブルエリミネーション（全員復活甲）',
    SINGLE_ELIM: 'シングルエリミネーション',
    AFL_FINAL_EIGHT: 'AFL ファイナル8（4上位＋4下位・再戦なし）',
    NONE: '総当たりリーグ戦のみ（決勝Tなし）',
  },
  th: {
    SPLIT_START_DE: 'Split-Start Double Elim (สายบนมีเกราะ + สายล่างแพ้คัดออก)',
    DOUBLE_ELIM: 'Double Elimination มาตรฐาน (ทุกคนมีสิทธิ์แก้ตัว)',
    SINGLE_ELIM: 'Single Elimination แพ้คัดออก',
    AFL_FINAL_EIGHT: 'AFL Final Eight (4 บน + 4 ล่าง ไม่รีแมตช์)',
    NONE: 'พบกันหมดล้วน (ไม่มีสาย Top Cut)',
  },
};

const FORMAT_SHORT_BY_LOCALE: Record<AppLocale, Record<WizardTopCutFormat, string>> = {
  'zh-HK': {
    SPLIT_START_DE: '分層雙敗復活甲',
    DOUBLE_ELIM: '標準雙敗淘汰',
    SINGLE_ELIM: '單敗淘汰',
    AFL_FINAL_EIGHT: '澳洲 AFL 八強',
    NONE: '純循環積分賽',
  },
  'zh-TW': {
    SPLIT_START_DE: '分層雙敗復活甲',
    DOUBLE_ELIM: '標準雙敗淘汰',
    SINGLE_ELIM: '單敗淘汰',
    AFL_FINAL_EIGHT: '澳洲 AFL 八強',
    NONE: '純循環積分賽',
  },
  'zh-CN': {
    SPLIT_START_DE: '分层双败复活甲',
    DOUBLE_ELIM: '标准双败淘汰',
    SINGLE_ELIM: '单败淘汰',
    AFL_FINAL_EIGHT: '澳洲 AFL 八强',
    NONE: '纯循环积分赛',
  },
  en: {
    SPLIT_START_DE: 'Split-Start DE',
    DOUBLE_ELIM: 'Double Elim',
    SINGLE_ELIM: 'Single Elim',
    AFL_FINAL_EIGHT: 'AFL Final 8',
    NONE: 'Pure Round Robin',
  },
  ja: {
    SPLIT_START_DE: 'スプリットDE復活甲',
    DOUBLE_ELIM: 'ダブルエリミ',
    SINGLE_ELIM: 'シングルエリミ',
    AFL_FINAL_EIGHT: 'AFL ファイナル8',
    NONE: '純総当たり戦',
  },
  th: {
    SPLIT_START_DE: 'Split-Start DE',
    DOUBLE_ELIM: 'Double Elim',
    SINGLE_ELIM: 'Single Elim',
    AFL_FINAL_EIGHT: 'AFL Final 8',
    NONE: 'Round Robin ล้วน',
  },
};

const GRAND_FINALS_BY_LOCALE: Record<AppLocale, Record<GrandFinalsPolicy, string>> = {
  'zh-HK': {
    BRACKET_RESET: '完整復活甲重置戰（下位勝者需贏兩盤）',
    SINGLE_SET_ADVANTAGE: '單局總決賽（上位冠軍先手 +1 分優勢）',
  },
  'zh-TW': {
    BRACKET_RESET: '完整復活甲重置戰（下位勝者需贏兩盤）',
    SINGLE_SET_ADVANTAGE: '單局總決賽（上位冠軍先手 +1 分優勢）',
  },
  'zh-CN': {
    BRACKET_RESET: '完整复活甲重置战（下位胜者需赢两盘）',
    SINGLE_SET_ADVANTAGE: '单局总决赛（上位冠军先手 +1 分优势）',
  },
  en: {
    BRACKET_RESET: 'Full Bracket Reset (Lower winner must win 2 sets)',
    SINGLE_SET_ADVANTAGE: 'Single-Set Finals (Upper champion starts +1 pt)',
  },
  ja: {
    BRACKET_RESET: 'フルリセット戦（下位勝者は2セット勝利が必要）',
    SINGLE_SET_ADVANTAGE: '1セット決勝（上位勝者に +1点アドバンテージ）',
  },
  th: {
    BRACKET_RESET: 'รีเซ็ตสายเต็มรูปแบบ (ผู้ชนะสายล่างต้องชนะ 2 เซต)',
    SINGLE_SET_ADVANTAGE: 'ชิงเซตเดียว (แชมป์สายบนนำก่อน +1 แต้ม)',
  },
};

const SEEDING_BY_LOCALE: Record<AppLocale, Record<WizardSeedingMode, string>> = {
  'zh-HK': {
    STANDINGS: '依預賽排名自動排種',
    RANDOM: '隨機抽籤排種',
    GLICKO2: '依 Glicko-2 實力分排種',
  },
  'zh-TW': {
    STANDINGS: '依預賽排名自動排種',
    RANDOM: '隨機抽籤排種',
    GLICKO2: '依 Glicko-2 實力分排種',
  },
  'zh-CN': {
    STANDINGS: '按预赛排名自动排种',
    RANDOM: '随机抽签排种',
    GLICKO2: '按 Glicko-2 实力分排种',
  },
  en: {
    STANDINGS: 'Seed by Prelim Standings',
    RANDOM: 'Random Draw Seeding',
    GLICKO2: 'Seed by Glicko-2 Rating',
  },
  ja: {
    STANDINGS: '予選順位で自動シード',
    RANDOM: 'ランダム抽選シード',
    GLICKO2: 'Glicko-2 レート順シード',
  },
  th: {
    STANDINGS: 'จัดมือวางตามอันดับรอบคัดเลือก',
    RANDOM: 'สุ่มจับสลากจัดสาย',
    GLICKO2: 'จัดมือวางตามเรตติ้ง Glicko-2',
  },
};

const MATCH_FORMAT_OPTIONS_BY_LOCALE: Record<
  AppLocale,
  Array<{ value: WizardMatchFormat; label: string; desc: string }>
> = {
  'zh-HK': [
    { value: '3ON3_4_7', label: '3on3 預賽 4 分 / 淘汰賽 7 分', desc: '官方大賽標準節奏' },
    { value: '3ON3_4_4', label: '3on3 全程 4 分制', desc: '緊湊快速，節省場地時間' },
    { value: '1ON1_4', label: '1on1 單顆 4 分制', desc: '新手友好，高週轉率' },
    { value: 'TEAM_2HP_RELAY', label: '團隊接力賽 (2HP)', desc: '社群團戰娛樂賽制' },
  ],
  'zh-TW': [
    { value: '3ON3_4_7', label: '3on3 預賽 4 分 / 淘汰賽 7 分', desc: '官方大賽標準節奏' },
    { value: '3ON3_4_4', label: '3on3 全程 4 分制', desc: '緊湊快速，節省場地時間' },
    { value: '1ON1_4', label: '1on1 單顆 4 分制', desc: '新手友善，高週轉率' },
    { value: 'TEAM_2HP_RELAY', label: '團隊接力賽 (2HP)', desc: '社群團戰娛樂賽制' },
  ],
  'zh-CN': [
    { value: '3ON3_4_7', label: '3on3 预赛 4 分 / 淘汰赛 7 分', desc: '官方大赛标准节奏' },
    { value: '3ON3_4_4', label: '3on3 全程 4 分制', desc: '紧凑快速，节省场地时间' },
    { value: '1ON1_4', label: '1on1 单颗 4 分制', desc: '新手友好，高周转率' },
    { value: 'TEAM_2HP_RELAY', label: '团队接力赛 (2HP)', desc: '社群团战娱乐赛制' },
  ],
  en: [
    { value: '3ON3_4_7', label: '3on3: 4 pts Prelims / 7 pts Top Cut', desc: 'Official major championship pacing' },
    { value: '3ON3_4_4', label: '3on3: 4 pts All Phases', desc: 'Fast & compact to save venue time' },
    { value: '1ON1_4', label: '1on1 Single Bey (4 pts)', desc: 'Beginner-friendly high turnover' },
    { value: 'TEAM_2HP_RELAY', label: 'Team Relay (2HP)', desc: 'Community squad format' },
  ],
  ja: [
    { value: '3ON3_4_7', label: '3on3 予選4点 / 決勝7点先取', desc: '公式大会スタンダード' },
    { value: '3ON3_4_4', label: '3on3 全試合4点先取', desc: 'テンポ重視・時間短縮' },
    { value: '1ON1_4', label: '1on1 単機4点先取', desc: '初心者向け・高回転' },
    { value: 'TEAM_2HP_RELAY', label: 'チームリレー (2HP)', desc: 'コミュニティ団体戦' },
  ],
  th: [
    { value: '3ON3_4_7', label: '3on3 คัดเลือก 4 แต้ม / Top Cut 7 แต้ม', desc: 'มาตรฐานทัวร์นาเมนต์ทางการ' },
    { value: '3ON3_4_4', label: '3on3 4 แต้มตลอดรายการ', desc: 'กระชับรวดเร็ว ประหยัดเวลาสนาม' },
    { value: '1ON1_4', label: '1on1 ลูกเดียว 4 แต้ม', desc: 'เหมาะกับมือใหม่ รอบไว' },
    { value: 'TEAM_2HP_RELAY', label: 'ทีมผลัด (2HP)', desc: 'รูปแบบทีมคอมมูนิตี้' },
  ],
};

const MATCH_FORMAT_SHORT_BY_LOCALE: Record<AppLocale, Record<WizardMatchFormat, string>> = {
  'zh-HK': {
    '3ON3_4_7': '3on3（4分 / 7分）',
    '3ON3_4_4': '3on3 全程 4 分',
    '1ON1_4': '1on1 單顆 4 分',
    TEAM_2HP_RELAY: '團隊接力賽',
  },
  'zh-TW': {
    '3ON3_4_7': '3on3（4分 / 7分）',
    '3ON3_4_4': '3on3 全程 4 分',
    '1ON1_4': '1on1 單顆 4 分',
    TEAM_2HP_RELAY: '團隊接力賽',
  },
  'zh-CN': {
    '3ON3_4_7': '3on3（4分 / 7分）',
    '3ON3_4_4': '3on3 全程 4 分',
    '1ON1_4': '1on1 单颗 4 分',
    TEAM_2HP_RELAY: '团队接力赛',
  },
  en: {
    '3ON3_4_7': '3on3 (4 / 7 pts)',
    '3ON3_4_4': '3on3 (4 pts all)',
    '1ON1_4': '1on1 (4 pts)',
    TEAM_2HP_RELAY: 'Team Relay',
  },
  ja: {
    '3ON3_4_7': '3on3（4点 / 7点）',
    '3ON3_4_4': '3on3 全程4点',
    '1ON1_4': '1on1 単機4点',
    TEAM_2HP_RELAY: 'チームリレー',
  },
  th: {
    '3ON3_4_7': '3on3 (4 / 7 แต้ม)',
    '3ON3_4_4': '3on3 4 แต้มทุกรอบ',
    '1ON1_4': '1on1 4 แต้ม',
    TEAM_2HP_RELAY: 'ทีมผลัด',
  },
};

const PRESETS_BASE: ReadonlyArray<{
  id: string;
  patch: Partial<WizardAnswers>;
}> = [
  {
    id: 'rr-6',
    patch: {
      entryStage: 'ROUND_ROBIN',
      playerCount: 6,
      seatCap: 6,
      topCutSize: 0,
      topCutFormat: 'NONE',
      stadiumCount: 2,
      matchFormat: '3ON3_4_4',
    },
  },
  {
    id: 'shop-16',
    patch: {
      entryStage: 'SWISS_TO_TOPCUT',
      playerCount: 16,
      seatCap: 16,
      swissRounds: 4,
      topCutSize: 8,
      topCutFormat: 'SPLIT_START_DE',
      grandFinalsPolicy: 'BRACKET_RESET',
      includeAdvancedCuts: false,
      stadiumCount: 4,
      matchFormat: '3ON3_4_7',
    },
  },
  {
    id: 'flagship-32',
    patch: {
      entryStage: 'SWISS_TO_TOPCUT',
      playerCount: 32,
      seatCap: 32,
      swissRounds: 5,
      topCutSize: 16,
      topCutFormat: 'SPLIT_START_DE',
      grandFinalsPolicy: 'BRACKET_RESET',
      includeAdvancedCuts: false,
      stadiumCount: 6,
      matchFormat: '3ON3_4_7',
    },
  },
  {
    id: 'classic-35',
    patch: {
      entryStage: 'SWISS_TO_TOPCUT',
      playerCount: 35,
      seatCap: 35,
      swissRounds: 5,
      topCutSize: 8,
      topCutFormat: 'SPLIT_START_DE',
      grandFinalsPolicy: 'BRACKET_RESET',
      includeAdvancedCuts: false,
      stadiumCount: 4,
      matchFormat: '3ON3_4_7',
    },
  },
  {
    id: 'regional-64',
    patch: {
      entryStage: 'SWISS_TO_TOPCUT',
      playerCount: 64,
      seatCap: 64,
      swissRounds: 5,
      topCutSize: 16,
      topCutFormat: 'SPLIT_START_DE',
      grandFinalsPolicy: 'BRACKET_RESET',
      includeAdvancedCuts: false,
      stadiumCount: 8,
      matchFormat: '3ON3_4_7',
    },
  },
];

const PRESET_TEXT_BY_LOCALE: Record<
  AppLocale,
  Record<string, { label: string; badge: string; defaultName: string }>
> = {
  'zh-HK': {
    'rr-6': {
      label: '6人 門店單循環 (5R · 15場)',
      badge: '單循環',
      defaultName: '觀塘 6 人單循環交流賽',
    },
    'shop-16': {
      label: '16人 門店快打 (4R→8強)',
      badge: '4上+4下',
      defaultName: '週末 16 人門店快打賽',
    },
    'flagship-32': {
      label: '32人 旗艦復活甲 (5R→16強 8U+8L)',
      badge: '旗艦推薦',
      defaultName: '32 人旗艦復活甲公開賽',
    },
    'classic-35': {
      label: '35人 經典公開賽 (5R→8強 4U+4L)',
      badge: '經典標準',
      defaultName: '旺角週六 35 人公開賽',
    },
    'regional-64': {
      label: '64人 區域大賽 (5R→16強 8U+8L)',
      badge: '大型錦標',
      defaultName: '64 人區域錦標大賽',
    },
  },
  'zh-TW': {
    'rr-6': {
      label: '6人 門市單循環 (5R · 15場)',
      badge: '單循環',
      defaultName: '台北 6 人單循環交流賽',
    },
    'shop-16': {
      label: '16人 門市快打 (4R→8強)',
      badge: '4上+4下',
      defaultName: '週末 16 人門市快打賽',
    },
    'flagship-32': {
      label: '32人 旗艦復活甲 (5R→16強 8U+8L)',
      badge: '旗艦推薦',
      defaultName: '32 人旗艦復活甲公開賽',
    },
    'classic-35': {
      label: '35人 經典公開賽 (5R→8強 4U+4L)',
      badge: '經典標準',
      defaultName: '台北週末 35 人公開賽',
    },
    'regional-64': {
      label: '64人 區域大賽 (5R→16強 8U+8L)',
      badge: '大型錦標',
      defaultName: '64 人區域錦標大賽',
    },
  },
  'zh-CN': {
    'rr-6': {
      label: '6人 门店单循环 (5R · 15场)',
      badge: '单循环',
      defaultName: '周末 6 人单循环交流赛',
    },
    'shop-16': {
      label: '16人 门店快打 (4R→8强)',
      badge: '4上+4下',
      defaultName: '周末 16 人门店快打赛',
    },
    'flagship-32': {
      label: '32人 旗舰复活甲 (5R→16强 8U+8L)',
      badge: '旗舰推荐',
      defaultName: '32 人旗舰复活甲公开赛',
    },
    'classic-35': {
      label: '35人 经典公开赛 (5R→8强 4U+4L)',
      badge: '经典标准',
      defaultName: '周六 35 人公开赛',
    },
    'regional-64': {
      label: '64人 区域大赛 (5R→16强 8U+8L)',
      badge: '大型锦标',
      defaultName: '64 人区域锦标大赛',
    },
  },
  en: {
    'rr-6': {
      label: '6P Shop Round Robin (5R · 15M)',
      badge: 'Round Robin',
      defaultName: '6-Player Shop Round Robin',
    },
    'shop-16': {
      label: '16P Shop Quick (4R → Top 8)',
      badge: '4U+4L',
      defaultName: 'Weekend 16P Shop Open',
    },
    'flagship-32': {
      label: '32P Flagship DE (5R → Top 16 8U+8L)',
      badge: 'Flagship',
      defaultName: '32P Flagship Shield Open',
    },
    'classic-35': {
      label: '35P Classic Open (5R → Top 8 4U+4L)',
      badge: 'Classic',
      defaultName: 'Saturday 35P Arena Open',
    },
    'regional-64': {
      label: '64P Regional Major (5R → Top 16 8U+8L)',
      badge: 'Major',
      defaultName: '64P Regional Championship',
    },
  },
  ja: {
    'rr-6': {
      label: '6人 店舗総当たり (5R・15試合)',
      badge: '総当たり',
      defaultName: '6人 店舗総当たり交流会',
    },
    'shop-16': {
      label: '16人 店舗クイック (4R→Top8)',
      badge: '4上+4下',
      defaultName: '週末16人 店舗オープン戦',
    },
    'flagship-32': {
      label: '32人 旗艦復活甲 (5R→Top16 8U+8L)',
      badge: 'おすすめ',
      defaultName: '32人 旗艦復活甲オープン',
    },
    'classic-35': {
      label: '35人 定番オープン (5R→Top8 4U+4L)',
      badge: '定番',
      defaultName: '土曜35人 オープン大会',
    },
    'regional-64': {
      label: '64人 地域大型大会 (5R→Top16 8U+8L)',
      badge: '大型大会',
      defaultName: '64人 地域チャンピオンシップ',
    },
  },
  th: {
    'rr-6': {
      label: '6 คน พบกันหมดที่ร้าน (5R · 15 แมตช์)',
      badge: 'พบกันหมด',
      defaultName: 'ศึกพบกันหมด 6 คนประจำร้าน',
    },
    'shop-16': {
      label: '16 คน แข่งไวที่ร้าน (4R→Top 8)',
      badge: '4U+4L',
      defaultName: 'ศึกสุดสัปดาห์ 16 คน',
    },
    'flagship-32': {
      label: '32 คน ฟอร์แมตเรือธง (5R→Top 16 8U+8L)',
      badge: 'แนะนำ',
      defaultName: 'โอเพ่น 32 คน เกราะแก้ตัว',
    },
    'classic-35': {
      label: '35 คน โอเพ่นคลาสสิก (5R→Top 8 4U+4L)',
      badge: 'มาตรฐาน',
      defaultName: 'โอเพ่นวันเสาร์ 35 คน',
    },
    'regional-64': {
      label: '64 คน ชิงแชมป์ภูมิภาค (5R→Top 16 8U+8L)',
      badge: 'รายการใหญ่',
      defaultName: 'ชิงแชมป์ภูมิภาค 64 คน',
    },
  },
};

const DIFF_FIELD_LABELS_BY_LOCALE: Record<AppLocale, Partial<Record<keyof WizardAnswers, string>>> = {
  'zh-HK': {
    entryStage: '初賽賽程結構',
    swissRounds: '瑞士輪數',
    timedMinutes: '限時排位時長',
    minMatchesToQualify: '最低晉級完賽場數',
    topCutSize: '晉級淘汰人數',
    topCutFormat: '淘汰樹賽制',
    grandFinalsPolicy: '總決賽復活甲政策',
    matchFormat: '單場計分制',
    seedingMode: '初始排種方式',
    allowPhase2Resubmit: '淘汰賽第二階段換裝',
    includeThirdPlace: '季軍賽設定',
  },
  'zh-TW': {
    entryStage: '初賽賽程結構',
    swissRounds: '瑞士輪數',
    timedMinutes: '限時排位時長',
    minMatchesToQualify: '最低晉級完賽場數',
    topCutSize: '晉級淘汰人數',
    topCutFormat: '淘汰樹賽制',
    grandFinalsPolicy: '總決賽復活甲政策',
    matchFormat: '單場計分制',
    seedingMode: '初始排種方式',
    allowPhase2Resubmit: '淘汰賽第二階段換裝',
    includeThirdPlace: '季軍賽設定',
  },
  'zh-CN': {
    entryStage: '初赛赛程结构',
    swissRounds: '瑞士轮数',
    timedMinutes: '限时排位时长',
    minMatchesToQualify: '最低晋级完赛场数',
    topCutSize: '晋级淘汰人数',
    topCutFormat: '淘汰树赛制',
    grandFinalsPolicy: '总决赛复活甲政策',
    matchFormat: '单场计分制',
    seedingMode: '初始排种方式',
    allowPhase2Resubmit: '淘汰赛第二阶段换装',
    includeThirdPlace: '季军赛设置',
  },
  en: {
    entryStage: 'Preliminary Structure',
    swissRounds: 'Swiss Rounds',
    timedMinutes: 'Timed Window',
    minMatchesToQualify: 'Min Matches to Qualify',
    topCutSize: 'Top Cut Size',
    topCutFormat: 'Bracket Format',
    grandFinalsPolicy: 'Grand Finals Policy',
    matchFormat: 'Match Scoring Format',
    seedingMode: 'Initial Seeding Mode',
    allowPhase2Resubmit: 'Phase 2 Deck Resubmission',
    includeThirdPlace: '3rd Place Playoff',
  },
  ja: {
    entryStage: '予選形式',
    swissRounds: 'スイスラウンド数',
    timedMinutes: '制限時間',
    minMatchesToQualify: '最低試合数',
    topCutSize: '決勝進出人数',
    topCutFormat: 'トーナメント方式',
    grandFinalsPolicy: '決勝リセット規定',
    matchFormat: '試合スコア形式',
    seedingMode: '初期シード方式',
    allowPhase2Resubmit: 'Phase 2 デッキ変更',
    includeThirdPlace: '3位決定戦',
  },
  th: {
    entryStage: 'โครงสร้างรอบคัดเลือก',
    swissRounds: 'จำนวนรอบ Swiss',
    timedMinutes: 'เวลาจัดอันดับ',
    minMatchesToQualify: 'จำนวนแมตช์ขั้นต่ำ',
    topCutSize: 'จำนวนเข้ารอบ Top Cut',
    topCutFormat: 'รูปแบบสายแข่ง',
    grandFinalsPolicy: 'กติการอบชิงชนะเลิศ',
    matchFormat: 'กติกาคะแนนต่อแมตช์',
    seedingMode: 'การจัดมือวางเริ่มต้น',
    allowPhase2Resubmit: 'เปลี่ยนเด็คก่อนรอบ Top Cut',
    includeThirdPlace: 'รอบชิงอันดับ 3',
  },
};

export const HOST_UI_COPY: Record<AppLocale, HostUiCopy> = {
  'zh-HK': {
    defaultEventName: '旺角週六 35 人公開賽',
    defaultVenueAddress: '旺角信和中心對戰卡店',
    defaultCity: 'Hong Kong',
    fallbackEventSuffix: 'Beyblade X 公開賽',
    checkInDeadlineFmt: (m) => `開賽前 ${m} 分鐘停止檢錄`,
    checkInShortFmt: (m) => `開賽前 ${m} 分鐘檢錄`,
    durationRangeFmt: (min, max) => `${min}–${max} 分鐘`,
    authPromptTitle: '驗證身份並發佈賽事',
    authPromptSubtitle: '請完成一次 6 位數電郵驗證，立即開啟賽事報名並生成純白底 QR 海報。',
    createFailed: '建立賽事失敗，請稍後再試或檢查輸入參數。',
    invalidNameErr: '請輸入有效的賽事名稱。',
    presetAppliedFmt: (l) => `已套用主辦範本：${l}`,
    storeAppliedFmt: (name, city, s, lat, lng) =>
      `已套用認證門店「${name}」（${city} · ${s > 0 ? `${s} 座賽道 · ` : ''}${lat.toFixed(4)}, ${lng.toFixed(4)}）`,
    rrCapAdjustedTo6: '單循環賽上限為 16 人，已自動將預設人數調整為 6 人（可於 3–16 人間自由微調）。',
    rrCapSwitchedToSwissFmt: (n) =>
      `單循環僅支援 3–16 人（已設為 ${n} 人），已自動切換為「瑞士輪晉級淘汰賽」並對齊標準輪數與淘汰名額。`,
    autoAlignedSwissFmt: (n, r, c) => `已自動對齊 ${n} 人標準：${r} 輪瑞士 → Top ${c}`,
    autoAlignedTimedFmt: (n, c) => `已自動對齊 ${n} 人標準：限時排位賽 → Top ${c}`,
    autoAlignedDirectFmt: (n) => `已自動對齊 ${n} 人直接淘汰樹結構`,
    autoAlignedRrFmt: (n) => `已自動對齊 ${n} 人單循環賽程`,
    closeToastAria: '關閉自動對齊提示',
    systemValidationPrefix: '系統自動校驗：',
    regModeAdvanceLabel: '提前報名賽',
    regModeAdvanceDesc: '開放線上掃碼預報、候補隊列與開賽前檢錄',
    regModeWalkinLabel: '現場開賽',
    regModeWalkinDesc: '適合門店即時集合、即報即打快節奏交流',
    storePickerLabel: '認證門店場地快選（自動帶入座標、城市、時區與賽道數）',
    storePickerClear: '清除已選門店',
    storePickerPlaceholder: '搜尋 630+ 認證門店（例如：旺角、秋葉原、台北、觀塘、深水埗）...',
    storePickerCloseAria: '關閉門店選單',
    storePickerLoading: '正在搜尋認證門店...',
    storePickerEmpty: '查無符合關鍵字的門店，可直接於下方手動輸入場地地址。',
    storeTierArena: '認證館',
    storeTierRetail: '零售點',
    cityLabel: '城市',
    venueAddressLabel: '場地地址 / 門店',
    coordsPrefix: '座標',
    lockedStorePrefix: '已鎖定認證門店：',
    clubSelectLabel: '主辦俱樂部（選填）',
    clubSelectNone: '不關聯俱樂部（獨立賽事）',
    tierSelectLabel: '積分賽等級（選填）',
    tierSelectNone: '不計入民間積分等級',
    tierOptionSuffix: '級賽事',
    feeNoteLabel: '現場報名費備註（選填）',
    feeNotePlaceholder: '例如：現場現金 HK$60',
    q1Title: 'Q1. 選擇初賽與賽程結構',
    q1Desc: '後續步驟會依你的選擇自動剪枝，確保不會出現無法開賽的非法組合。',
    q2Title: 'Q2. 預計參賽人數 (N)',
    q2DescDirect: '直接淘汰賽建議選用標準 2 的次方人數（4 / 8 / 16 / 32 / 64 / 128），可達零首輪輪空。',
    q2DescRr: '單循環賽支援 3–16 人（推薦 4 / 6 / 8 / 12 人），每位選手與其餘對手各交手一次，單數人數自動輪轉輪空。',
    q2DescSwiss: '選擇常見門店規模或輸入自訂人數，系統將自動對齊最合適的瑞士輪數與標準淘汰名額。',
    q2CustomCountLabel: (min, max) => `自訂參賽人數 (${min} - ${max})`,
    q2CountRangeHint: (min, max) => `請輸入 ${min} 至 ${max} 之間的整數人數`,
    q2ByeWarnTitle: '輪空與一輪遊警示',
    q2ByeWarnMsg: (w) =>
      `${w.playerCount} 人直接淘汰將自動擴展至 ${w.bracketSize} 籤，造成 ${w.r1Byes} 人首輪輪空、僅有 ${w.r1RealMatches} 場實戰對局，建議改用瑞士輪或限時排位賽更公平。`,
    q2ByeBracketSize: '淘汰籤表規模',
    q2ByeR1Byes: '首輪輪空數',
    q2ByeR1Real: '首輪實戰場數',
    q2ByeRerouteHeading: '一鍵改採更公平的預賽晉級制：',
    q2ByeSlotsUnit: '籤',
    q2RrPreviewHeader: (n) => `單循環賽程即時試算（Berger 循環法 · ${n} 人）`,
    q2RrOddByeBadge: '單數人數 · 每人輪轉輪空 1 次',
    q2RrTotalRounds: '總輪數',
    q2RrMatchesPerRound: '每輪場數',
    q2RrTotalMatches: '總比賽數',
    q2RrEstCmax: '預估完賽 Cmax',
    q2RrOver12Warn: (n, total) =>
      `${n} 人單循環需要進行 ${total} 場預賽，容易超時；建議改選「瑞士輪晉級淘汰賽」。`,
    q3Title: 'Q3. 淘汰名額、復活甲與決賽賽制',
    q3Desc: (n) => `僅顯示與當前 ${n} 人完全相容的標準晉級結構。`,
    q3RrFinishLabel: '循環賽完結方式',
    q3RrPureTitle: '純單循環依積分決名次',
    q3RrPureDesc: '全部循環對局結束後直接頒發冠亞季軍。',
    q3RrTop4Title: '循環賽後加開前 4 強單敗決賽',
    q3RrTop4Desc: '前四名晉級準決賽、季軍賽與總決賽。',
    q3StandardCutsLabel: '標準 2 的次方晉級人數',
    q3NoTopCut: '無淘汰賽',
    q3TopCutChip: (k) => `${k} 強 (Top ${k})`,
    q3FlagshipBadge: '旗艦復活甲',
    q3AdvancedTop12Summary: '進階切線（非 2 的次方特規：12 強 4上+8下）',
    q3AdvancedTop12Desc:
      '當報名人數介於 24–31 人且希望擴大晉級面時，可啟用 12 強分層復活甲（前 4 名持復活甲、第 5–12 名自下位首輪開打）。',
    q3AdvancedTop12Btn: '啟用 12 強 (4上+8下)',
    q3FormatArchLabel: '淘汰樹架構',
    q3FormatUpperLowerFmt: (u, l) => `上位 ${u} 人（復活甲）· 下位 ${l} 人（單敗）`,
    q3FormatTotalFmt: (u) => `共 ${u} 人入樹`,
    q3ThirdPlaceTitle: '加開季軍賽 (第 3 / 4 名決賽)',
    q3ThirdPlaceDesc: '準決賽兩位敗者將進行季軍戰，完整決出明確的季軍與殿軍頒獎名次並同步計入戰報海報。',
    q3GfPolicyLabel: '總決賽復活甲政策',
    q3SeedingLabel: '初始種子排序方式',
    q4TitleTimed: 'Q4. 設定限時積分排位窗口',
    q4TitleSwiss: 'Q4. 設定瑞士積分輪數',
    q4TimedMinsLabel: '限時長度（分鐘）',
    q4MinMatchesLabel: '最低晉級完賽場數',
    q4SwissDesc: (n, cut) =>
      `當前配置為 ${n} 人取 ${cut} 強：足夠的瑞士輪數可拉開勝場分層，避免大量僅一敗的選手單靠小分遺憾止步。`,
    q4TieRiskTitle: '同分淘汰風險提示',
    q4TieRiskDesc: (n, r, cut, minC, maxC) =>
      `以 ${n} 人打 ${r} 輪瑞士積分取 ${cut} 強，預計可能有 ${minC}–${maxC} 位僅 1 敗以內選手因小分落榜；建議增加瑞士輪數或放大淘汰名額至 16 強。`,
    q5Title: 'Q5. 單場計分賽制與官方禁表',
    q5BanlistText: '啟用 2026 官方環境平衡禁限表（系統於配裝驗證時自動標示）',
    q6Title: 'Q6. 牌表提交、可視性與第二階段換裝窗口',
    q6VisibilityLabel: '牌表公開政策',
    q6VisClosedOpen: '預賽隱藏 · 淘汰賽公開',
    q6VisOpenAll: '全程公開牌表',
    q6VisJudgeOnly: '全程僅裁判可見',
    q6Phase2Resubmit: '允許淘汰賽晉級選手於第二階段窗口微調 3on3 配裝（自動記錄換裝對比）',
    q7Title: 'Q7. 現場對戰盤數量與場地時限',
    q7Desc: '增加賽道可大幅壓縮預賽與淘汰賽總時長，右側將即時更新完賽分鐘區間。',
    q7StadiumChip: (s) => `${s} 座賽道`,
    q7VenueCapLabel: '場地租借時限（分鐘，選填）',
    q7VenueCapPlaceholder: '例如：240',
    q7MitigationTitle: '一鍵省時建議',
    q7MitigationSavedFmt: (minS, maxS, desc) => `預計節省 ${minS}–${maxS} 分鐘 · ${desc}`,
    q7MitigationApplyBtn: '套用省時方案',
    q8Title: 'Q8. 報名可見度、認證場地與開賽資訊',
    summaryBackToEditBtn: '返回修改步驟',
    summaryDiffsFound: (c) => `發現 ${c} 項可優化項目（推薦一鍵採納）`,
    customRrSummaryFmt: (total, odd) =>
      `單循環共 ${total} 場交手${odd ? '（單數人數自動輪空）' : ''}`,
    schematicTitle: (tot, u, l) => `${tot} 強分層雙敗復活甲結構示意圖（${u} 上位 + ${l} 下位）`,
    schematicBadge8u8l: '單次交叉反轉 · 零重賽保證',
    schematicBadgeDefault: '種子均衡對陣 · 零輪空',
    schematicUpperTitle: '上位區 (U · 復活甲護盾)',
    schematicUpperSeeds: (u) => `種子 #1–#${u}`,
    schematicUpperDesc: '開局持有復活甲，首敗不會淘汰，將轉入下位區爭奪復活晉級機會。',
    schematicLowerTitle: '下位區 (L · 單敗淘汰)',
    schematicLowerSeeds: (s, e) => `種子 #${s}–#${e}`,
    schematicLowerDesc: '無復活甲保護，首輪起每戰皆為背水一戰，勝者迎戰上位區墜落選手。',
    schematicRoutingTitle: '跨區墜落對陣路徑',
    schematicUqfLoser: 'UQF1–4 敗者',
    schematicUqfNote: '直落對陣下位首輪勝者（均衡配對）',
    schematicUsCross: 'US1 / US2 敗者交叉',
    schematicUsCrossNote: '單次反轉交叉 · 零重賽保證',
    schematicUfLoser: '上位決賽 UF 敗者',
    schematicLfLabel: '下位決賽 LF',
    schematicLfNote: '勝者晉級總決賽',
    schematic4u4lUsLoser: 'US1 / US2 敗者',
    schematic4u4lNote: '對陣下位首輪勝者（#4v#5、#3v#6 均衡對陣）',
    schematic4u4lLfNote: '勝者進入總決賽挑戰上位冠軍',
    schematic4u8lNote: '迎戰下位前兩輪突圍勝者',
    schematic2u2lUfLoser: '上位決賽 UF (#1 vs #2) 敗者',
    schematic2u2lNote: '迎戰下位首輪 (#3 vs #4) 勝者',
  },
  'zh-TW': {
    defaultEventName: '台北週末 35 人公開賽',
    defaultVenueAddress: '台北地下街對戰卡店',
    defaultCity: 'Taipei',
    fallbackEventSuffix: 'Beyblade X 公開賽',
    checkInDeadlineFmt: (m) => `開賽前 ${m} 分鐘停止報到`,
    checkInShortFmt: (m) => `開賽前 ${m} 分鐘報到`,
    durationRangeFmt: (min, max) => `${min}–${max} 分鐘`,
    authPromptTitle: '驗證身分並發布賽事',
    authPromptSubtitle: '請完成一次 6 位數電子郵件驗證，立即開啟賽事報名並產生純白底 QR Code 海報。',
    createFailed: '建立賽事失敗，請稍後再試或檢查輸入參數。',
    invalidNameErr: '請輸入有效的賽事名稱。',
    presetAppliedFmt: (l) => `已套用主辦範本：${l}`,
    storeAppliedFmt: (name, city, s, lat, lng) =>
      `已套用認證門市「${name}」（${city} · ${s > 0 ? `${s} 座對戰盤 · ` : ''}${lat.toFixed(4)}, ${lng.toFixed(4)}）`,
    rrCapAdjustedTo6: '單循環賽上限為 16 人，已自動將預設人數調整為 6 人（可於 3–16 人間自由微調）。',
    rrCapSwitchedToSwissFmt: (n) =>
      `單循環僅支援 3–16 人（已設為 ${n} 人），已自動切換為「瑞士輪晉級淘汰賽」並對齊標準輪數與淘汰名額。`,
    autoAlignedSwissFmt: (n, r, c) => `已自動對齊 ${n} 人標準：${r} 輪瑞士 → Top ${c}`,
    autoAlignedTimedFmt: (n, c) => `已自動對齊 ${n} 人標準：限時排位賽 → Top ${c}`,
    autoAlignedDirectFmt: (n) => `已自動對齊 ${n} 人直接淘汰樹結構`,
    autoAlignedRrFmt: (n) => `已自動對齊 ${n} 人單循環賽程`,
    closeToastAria: '關閉自動對齊提示',
    systemValidationPrefix: '系統自動校驗：',
    regModeAdvanceLabel: '提前報名賽',
    regModeAdvanceDesc: '開放線上掃描 QR Code 預報、候補名單與開賽前報到',
    regModeWalkinLabel: '現場開賽',
    regModeWalkinDesc: '適合門市即時集合、即報即打快節奏交流',
    storePickerLabel: '認證門市場地快選（自動帶入座標、城市、時區與對戰盤數）',
    storePickerClear: '清除已選門市',
    storePickerPlaceholder: '搜尋 630+ 認證門市（例如：台北、台中、高雄、旺角、秋葉原）...',
    storePickerCloseAria: '關閉門市選單',
    storePickerLoading: '正在搜尋認證門市...',
    storePickerEmpty: '查無符合關鍵字的門市，可直接於下方手動輸入場地地址。',
    storeTierArena: '認證館',
    storeTierRetail: '零售點',
    cityLabel: '城市',
    venueAddressLabel: '場地地址 / 門市',
    coordsPrefix: '座標',
    lockedStorePrefix: '已鎖定認證門市：',
    clubSelectLabel: '主辦俱樂部（選填）',
    clubSelectNone: '不關聯俱樂部（獨立賽事）',
    tierSelectLabel: '積分賽等級（選填）',
    tierSelectNone: '不計入民間積分等級',
    tierOptionSuffix: '級賽事',
    feeNoteLabel: '現場報名費備註（選填）',
    feeNotePlaceholder: '例如：現場現金 NT$200',
    q1Title: 'Q1. 選擇初賽與賽程結構',
    q1Desc: '後續步驟會依你的選擇自動剪枝，確保不會出現無法開賽的非法組合。',
    q2Title: 'Q2. 預計參賽人數 (N)',
    q2DescDirect: '直接淘汰賽建議選用標準 2 的次方人數（4 / 8 / 16 / 32 / 64 / 128），可達零首輪輪空。',
    q2DescRr: '單循環賽支援 3–16 人（推薦 4 / 6 / 8 / 12 人），每位選手與其餘對手各交手一次，單數人數自動輪轉輪空。',
    q2DescSwiss: '選擇常見門市規模或輸入自訂人數，系統將自動對齊最合適的瑞士輪數與標準淘汰名額。',
    q2CustomCountLabel: (min, max) => `自訂參賽人數 (${min} - ${max})`,
    q2CountRangeHint: (min, max) => `請輸入 ${min} 至 ${max} 之間的整數人數`,
    q2ByeWarnTitle: '輪空與一輪遊警示',
    q2ByeWarnMsg: (w) =>
      `${w.playerCount} 人直接淘汰將自動擴展至 ${w.bracketSize} 籤，造成 ${w.r1Byes} 人首輪輪空、僅有 ${w.r1RealMatches} 場實戰對局，建議改用瑞士輪或限時排位賽更公平。`,
    q2ByeBracketSize: '淘汰籤表規模',
    q2ByeR1Byes: '首輪輪空數',
    q2ByeR1Real: '首輪實戰場數',
    q2ByeRerouteHeading: '一鍵改採更公平的預賽晉級制：',
    q2ByeSlotsUnit: '籤',
    q2RrPreviewHeader: (n) => `單循環賽程即時試算（Berger 循環法 · ${n} 人）`,
    q2RrOddByeBadge: '單數人數 · 每人輪轉輪空 1 次',
    q2RrTotalRounds: '總輪數',
    q2RrMatchesPerRound: '每輪場數',
    q2RrTotalMatches: '總比賽數',
    q2RrEstCmax: '預估完賽 Cmax',
    q2RrOver12Warn: (n, total) =>
      `${n} 人單循環需要進行 ${total} 場預賽，容易超時；建議改選「瑞士輪晉級淘汰賽」。`,
    q3Title: 'Q3. 淘汰名額、復活甲與決賽賽制',
    q3Desc: (n) => `僅顯示與目前 ${n} 人完全相容的標準晉級結構。`,
    q3RrFinishLabel: '循環賽完結方式',
    q3RrPureTitle: '純單循環依積分決名次',
    q3RrPureDesc: '全部循環對局結束後直接頒發冠亞季軍。',
    q3RrTop4Title: '循環賽後加開前 4 強單敗決賽',
    q3RrTop4Desc: '前四名晉級準決賽、季軍賽與總決賽。',
    q3StandardCutsLabel: '標準 2 的次方晉級人數',
    q3NoTopCut: '無淘汰賽',
    q3TopCutChip: (k) => `${k} 強 (Top ${k})`,
    q3FlagshipBadge: '旗艦復活甲',
    q3AdvancedTop12Summary: '進階切線（非 2 的次方特規：12 強 4上+8下）',
    q3AdvancedTop12Desc:
      '當報名人數介於 24–31 人且希望擴大晉級面時，可啟用 12 強分層復活甲（前 4 名持復活甲、第 5–12 名自下位首輪開打）。',
    q3AdvancedTop12Btn: '啟用 12 強 (4上+8下)',
    q3FormatArchLabel: '淘汰樹架構',
    q3FormatUpperLowerFmt: (u, l) => `上位 ${u} 人（復活甲）· 下位 ${l} 人（單敗）`,
    q3FormatTotalFmt: (u) => `共 ${u} 人入樹`,
    q3ThirdPlaceTitle: '加開季軍賽 (第 3 / 4 名決賽)',
    q3ThirdPlaceDesc: '準決賽兩位敗者將進行季軍戰，完整決出明確的季軍與殿軍頒獎名次並同步計入戰報海報。',
    q3GfPolicyLabel: '總決賽復活甲政策',
    q3SeedingLabel: '初始種子排序方式',
    q4TitleTimed: 'Q4. 設定限時積分排位窗口',
    q4TitleSwiss: 'Q4. 設定瑞士積分輪數',
    q4TimedMinsLabel: '限時長度（分鐘）',
    q4MinMatchesLabel: '最低晉級完賽場數',
    q4SwissDesc: (n, cut) =>
      `目前配置為 ${n} 人取 ${cut} 強：足夠的瑞士輪數可拉開勝場分層，避免大量僅一敗的選手單靠小分遺憾止步。`,
    q4TieRiskTitle: '同分淘汰風險提示',
    q4TieRiskDesc: (n, r, cut, minC, maxC) =>
      `以 ${n} 人打 ${r} 輪瑞士積分取 ${cut} 強，預計可能有 ${minC}–${maxC} 位僅 1 敗以內選手因小分落榜；建議增加瑞士輪數或放大淘汰名額至 16 強。`,
    q5Title: 'Q5. 單場計分賽制與官方禁表',
    q5BanlistText: '啟用 2026 官方環境平衡禁限表（系統於配裝驗證時自動標示）',
    q6Title: 'Q6. 牌表提交、可視性與第二階段換裝窗口',
    q6VisibilityLabel: '牌表公開政策',
    q6VisClosedOpen: '預賽隱藏 · 淘汰賽公開',
    q6VisOpenAll: '全程公開牌表',
    q6VisJudgeOnly: '全程僅裁判可見',
    q6Phase2Resubmit: '允許淘汰賽晉級選手於第二階段窗口微調 3on3 配裝（自動記錄換裝對比）',
    q7Title: 'Q7. 現場對戰盤數量與場地時限',
    q7Desc: '增加對戰盤可大幅壓縮預賽與淘汰賽總時長，右側將即時更新完賽分鐘區間。',
    q7StadiumChip: (s) => `${s} 座對戰盤`,
    q7VenueCapLabel: '場地租借時限（分鐘，選填）',
    q7VenueCapPlaceholder: '例如：240',
    q7MitigationTitle: '一鍵省時建議',
    q7MitigationSavedFmt: (minS, maxS, desc) => `預計節省 ${minS}–${maxS} 分鐘 · ${desc}`,
    q7MitigationApplyBtn: '套用省時方案',
    q8Title: 'Q8. 報名可見度、認證場地與開賽資訊',
    summaryBackToEditBtn: '返回修改步驟',
    summaryDiffsFound: (c) => `發現 ${c} 項可最佳化項目（推薦一鍵採納）`,
    customRrSummaryFmt: (total, odd) =>
      `單循環共 ${total} 場交手${odd ? '（單數人數自動輪空）' : ''}`,
    schematicTitle: (tot, u, l) => `${tot} 強分層雙敗復活甲結構示意圖（${u} 上位 + ${l} 下位）`,
    schematicBadge8u8l: '單次交叉反轉 · 零重賽保證',
    schematicBadgeDefault: '種子均衡對陣 · 零輪空',
    schematicUpperTitle: '上位區 (U · 復活甲護盾)',
    schematicUpperSeeds: (u) => `種子 #1–#${u}`,
    schematicUpperDesc: '開局持有復活甲，首敗不會淘汰，將轉入下位區爭奪復活晉級機會。',
    schematicLowerTitle: '下位區 (L · 單敗淘汰)',
    schematicLowerSeeds: (s, e) => `種子 #${s}–#${e}`,
    schematicLowerDesc: '無復活甲保護，首輪起每戰皆為背水一戰，勝者迎戰上位區墜落選手。',
    schematicRoutingTitle: '跨區墜落對陣路徑',
    schematicUqfLoser: 'UQF1–4 敗者',
    schematicUqfNote: '直落對陣下位首輪勝者（均衡配對）',
    schematicUsCross: 'US1 / US2 敗者交叉',
    schematicUsCrossNote: '單次反轉交叉 · 零重賽保證',
    schematicUfLoser: '上位決賽 UF 敗者',
    schematicLfLabel: '下位決賽 LF',
    schematicLfNote: '勝者晉級總決賽',
    schematic4u4lUsLoser: 'US1 / US2 敗者',
    schematic4u4lNote: '對陣下位首輪勝者（#4v#5、#3v#6 均衡對陣）',
    schematic4u4lLfNote: '勝者進入總決賽挑戰上位冠軍',
    schematic4u8lNote: '迎戰下位前兩輪突圍勝者',
    schematic2u2lUfLoser: '上位決賽 UF (#1 vs #2) 敗者',
    schematic2u2lNote: '迎戰下位首輪 (#3 vs #4) 勝者',
  },
  'zh-CN': {
    defaultEventName: '周六 35 人公开赛',
    defaultVenueAddress: '认证对战卡店 / 线下赛场',
    defaultCity: 'Hong Kong',
    fallbackEventSuffix: 'Beyblade X 公开赛',
    checkInDeadlineFmt: (m) => `开赛前 ${m} 分钟停止检录`,
    checkInShortFmt: (m) => `开赛前 ${m} 分钟检录`,
    durationRangeFmt: (min, max) => `${min}–${max} 分钟`,
    authPromptTitle: '验证身份并发布赛事',
    authPromptSubtitle: '请完成一次 6 位数邮箱验证，立即开启赛事报名并生成纯白底 QR 海报。',
    createFailed: '创建赛事失败，请稍后重试或检查输入参数。',
    invalidNameErr: '请输入有效的赛事名称。',
    presetAppliedFmt: (l) => `已套用主办模板：${l}`,
    storeAppliedFmt: (name, city, s, lat, lng) =>
      `已套用认证门店「${name}」（${city} · ${s > 0 ? `${s} 座赛道 · ` : ''}${lat.toFixed(4)}, ${lng.toFixed(4)}）`,
    rrCapAdjustedTo6: '单循环赛上限为 16 人，已自动将默认人数调整为 6 人（可在 3–16 人间自由微调）。',
    rrCapSwitchedToSwissFmt: (n) =>
      `单循环仅支持 3–16 人（已设为 ${n} 人），已自动切换为「瑞士轮晋级淘汰赛」并对齐标准轮数与淘汰名额。`,
    autoAlignedSwissFmt: (n, r, c) => `已自动对齐 ${n} 人标准：${r} 轮瑞士 → Top ${c}`,
    autoAlignedTimedFmt: (n, c) => `已自动对齐 ${n} 人标准：限时排位赛 → Top ${c}`,
    autoAlignedDirectFmt: (n) => `已自动对齐 ${n} 人直接淘汰树结构`,
    autoAlignedRrFmt: (n) => `已自动对齐 ${n} 人单循环赛程`,
    closeToastAria: '关闭自动对齐提示',
    systemValidationPrefix: '系统自动校验：',
    regModeAdvanceLabel: '提前报名赛',
    regModeAdvanceDesc: '开放线上扫码预报名、候补队列与开赛前检录',
    regModeWalkinLabel: '现场开赛',
    regModeWalkinDesc: '适合门店即时集合、即报即打快节奏交流',
    storePickerLabel: '认证门店场地快选（自动带入坐标、城市、时区与赛道数）',
    storePickerClear: '清除已选门店',
    storePickerPlaceholder: '搜索 630+ 认证门店（例如：旺角、秋叶原、台北、观塘、深圳）...',
    storePickerCloseAria: '关闭门店菜单',
    storePickerLoading: '正在搜索认证门店...',
    storePickerEmpty: '未找到匹配门店，可直接在下方手动输入场地地址。',
    storeTierArena: '认证馆',
    storeTierRetail: '零售点',
    cityLabel: '城市',
    venueAddressLabel: '场地地址 / 门店',
    coordsPrefix: '坐标',
    lockedStorePrefix: '已锁定认证门店：',
    clubSelectLabel: '主办俱乐部（选填）',
    clubSelectNone: '不关联俱乐部（独立赛事）',
    tierSelectLabel: '积分赛等级（选填）',
    tierSelectNone: '不计入民间积分等级',
    tierOptionSuffix: '级赛事',
    feeNoteLabel: '现场报名费备注（选填）',
    feeNotePlaceholder: '例如：现场支付 ¥50 / HK$60',
    q1Title: 'Q1. 选择初赛与赛程结构',
    q1Desc: '后续步骤将按你的选择自动剪枝，确保不会出现无法开赛的非法组合。',
    q2Title: 'Q2. 预计参赛人数 (N)',
    q2DescDirect: '直接淘汰赛建议选用标准 2 的次方人数（4 / 8 / 16 / 32 / 64 / 128），实现零首轮轮空。',
    q2DescRr: '单循环赛支持 3–16 人（推荐 4 / 6 / 8 / 12 人），每位选手与其余对手各交手一次，单数人数自动轮转轮空。',
    q2DescSwiss: '选择常见门店规模或输入自定义人数，系统将自动对齐最合适的瑞士轮数与标准淘汰名额。',
    q2CustomCountLabel: (min, max) => `自定义参赛人数 (${min} - ${max})`,
    q2CountRangeHint: (min, max) => `请输入 ${min} 至 ${max} 之间的整数人数`,
    q2ByeWarnTitle: '轮空与一轮游警示',
    q2ByeWarnMsg: (w) =>
      `${w.playerCount} 人直接淘汰将自动扩展至 ${w.bracketSize} 签，导致 ${w.r1Byes} 人首轮轮空、仅有 ${w.r1RealMatches} 场实战对局，建议改用瑞士轮或限时排位赛更公平。`,
    q2ByeBracketSize: '淘汰签表规模',
    q2ByeR1Byes: '首轮轮空数',
    q2ByeR1Real: '首轮实战场数',
    q2ByeRerouteHeading: '一键改用更公平的预赛晋级制：',
    q2ByeSlotsUnit: '签',
    q2RrPreviewHeader: (n) => `单循环赛程实时试算（Berger 循环法 · ${n} 人）`,
    q2RrOddByeBadge: '单数人数 · 每人轮转轮空 1 次',
    q2RrTotalRounds: '总轮数',
    q2RrMatchesPerRound: '每轮场数',
    q2RrTotalMatches: '总比赛数',
    q2RrEstCmax: '预估完赛 Cmax',
    q2RrOver12Warn: (n, total) =>
      `${n} 人单循环需要进行 ${total} 场预赛，容易超时；建议改选「瑞士轮晋级淘汰赛」。`,
    q3Title: 'Q3. 淘汰名额、复活甲与决赛赛制',
    q3Desc: (n) => `仅显示与当前 ${n} 人完全兼容的标准晋级结构。`,
    q3RrFinishLabel: '循环赛完结方式',
    q3RrPureTitle: '纯单循环按积分决名次',
    q3RrPureDesc: '全部循环对局结束后直接颁发冠亚季军。',
    q3RrTop4Title: '循环赛后加开前 4 强单败决赛',
    q3RrTop4Desc: '前四名晋级半决赛、季军赛与总决赛。',
    q3StandardCutsLabel: '标准 2 的次方晋级人数',
    q3NoTopCut: '无淘汰赛',
    q3TopCutChip: (k) => `${k} 强 (Top ${k})`,
    q3FlagshipBadge: '旗舰复活甲',
    q3AdvancedTop12Summary: '进阶切线（非 2 的次方特规：12 强 4上+8下）',
    q3AdvancedTop12Desc:
      '当报名人数介于 24–31 人且希望扩大晋级面时，可启用 12 强分层复活甲（前 4 名持复活甲、第 5–12 名从下位首轮开打）。',
    q3AdvancedTop12Btn: '启用 12 强 (4上+8下)',
    q3FormatArchLabel: '淘汰树架构',
    q3FormatUpperLowerFmt: (u, l) => `上位 ${u} 人（复活甲）· 下位 ${l} 人（单败）`,
    q3FormatTotalFmt: (u) => `共 ${u} 人入树`,
    q3ThirdPlaceTitle: '加开季军赛 (第 3 / 4 名决赛)',
    q3ThirdPlaceDesc: '半决赛两位败者将进行季军战，完整决出明确的季军与殿军名次并同步计入战报海报。',
    q3GfPolicyLabel: '总决赛复活甲政策',
    q3SeedingLabel: '初始种子排序方式',
    q4TitleTimed: 'Q4. 设置限时积分排位窗口',
    q4TitleSwiss: 'Q4. 设置瑞士积分轮数',
    q4TimedMinsLabel: '限时长度（分钟）',
    q4MinMatchesLabel: '最低晋级完赛场数',
    q4SwissDesc: (n, cut) =>
      `当前配置为 ${n} 人取 ${cut} 强：足够的瑞士轮数可拉开胜场分层，避免大量仅一败的选手仅靠小分遗憾止步。`,
    q4TieRiskTitle: '同分淘汰风险提示',
    q4TieRiskDesc: (n, r, cut, minC, maxC) =>
      `以 ${n} 人打 ${r} 轮瑞士积分取 ${cut} 强，预计可能有 ${minC}–${maxC} 位仅 1 败以内选手因小分落榜；建议增加瑞士轮数或放大淘汰名额至 16 强。`,
    q5Title: 'Q5. 单场计分赛制与官方禁表',
    q5BanlistText: '启用 2026 官方环境平衡禁限表（系统在配装验证时自动标示）',
    q6Title: 'Q6. 牌表提交、可见性与第二阶段换装窗口',
    q6VisibilityLabel: '牌表公开政策',
    q6VisClosedOpen: '预赛隐藏 · 淘汰赛公开',
    q6VisOpenAll: '全程公开牌表',
    q6VisJudgeOnly: '全程仅裁判可见',
    q6Phase2Resubmit: '允许淘汰赛晋级选手在第二阶段窗口微调 3on3 配装（自动记录换装对比）',
    q7Title: 'Q7. 现场对战盘数量与场地时限',
    q7Desc: '增加赛道可大幅压缩预赛与淘汰赛总时长，右侧将实时更新完赛分钟区间。',
    q7StadiumChip: (s) => `${s} 座赛道`,
    q7VenueCapLabel: '场地租借时限（分钟，选填）',
    q7VenueCapPlaceholder: '例如：240',
    q7MitigationTitle: '一键省时建议',
    q7MitigationSavedFmt: (minS, maxS, desc) => `预计节省 ${minS}–${maxS} 分钟 · ${desc}`,
    q7MitigationApplyBtn: '套用省时方案',
    q8Title: 'Q8. 报名可见度、认证场地与开赛信息',
    summaryBackToEditBtn: '返回修改步骤',
    summaryDiffsFound: (c) => `发现 ${c} 项可优化项目（推荐一键采纳）`,
    customRrSummaryFmt: (total, odd) =>
      `单循环共 ${total} 场交手${odd ? '（单数人数自动轮空）' : ''}`,
    schematicTitle: (tot, u, l) => `${tot} 强分层双败复活甲结构示意图（${u} 上位 + ${l} 下位）`,
    schematicBadge8u8l: '单次交叉反转 · 零重赛保证',
    schematicBadgeDefault: '种子均衡对阵 · 零轮空',
    schematicUpperTitle: '上位区 (U · 复活甲护盾)',
    schematicUpperSeeds: (u) => `种子 #1–#${u}`,
    schematicUpperDesc: '开局持有复活甲，首败不会淘汰，将转入下位区争夺复活晋级机会。',
    schematicLowerTitle: '下位区 (L · 单败淘汰)',
    schematicLowerSeeds: (s, e) => `种子 #${s}–#${e}`,
    schematicLowerDesc: '无复活甲保护，首轮起每战皆为背水一战，胜者迎战上位区坠落选手。',
    schematicRoutingTitle: '跨区坠落对阵路径',
    schematicUqfLoser: 'UQF1–4 败者',
    schematicUqfNote: '直落对阵下位首轮胜者（均衡配对）',
    schematicUsCross: 'US1 / US2 败者交叉',
    schematicUsCrossNote: '单次反转交叉 · 零重赛保证',
    schematicUfLoser: '上位决赛 UF 败者',
    schematicLfLabel: '下位决赛 LF',
    schematicLfNote: '胜者晋级总决赛',
    schematic4u4lUsLoser: 'US1 / US2 败者',
    schematic4u4lNote: '对阵下位首轮胜者（#4v#5、#3v#6 均衡对阵）',
    schematic4u4lLfNote: '胜者进入总决赛挑战上位冠军',
    schematic4u8lNote: '迎战下位前两轮突围胜者',
    schematic2u2lUfLoser: '上位决赛 UF (#1 vs #2) 败者',
    schematic2u2lNote: '迎战下位首轮 (#3 vs #4) 胜者',
  },
  en: {
    defaultEventName: 'Saturday 35P Arena Open',
    defaultVenueAddress: 'Verified Local Card Shop Arena',
    defaultCity: 'Hong Kong',
    fallbackEventSuffix: 'Beyblade X Open',
    checkInDeadlineFmt: (m) => `Check-in closes ${m} min before start`,
    checkInShortFmt: (m) => `Check-in ${m} min prior`,
    durationRangeFmt: (min, max) => `${min}–${max} min`,
    authPromptTitle: 'Verify Account to Publish Event',
    authPromptSubtitle: 'Complete a quick 6-digit email verification to open registration and generate your QR poster.',
    createFailed: 'Failed to create tournament. Please review your settings and try again.',
    invalidNameErr: 'Please enter a valid tournament name.',
    presetAppliedFmt: (l) => `Applied organizer preset: ${l}`,
    storeAppliedFmt: (name, city, s, lat, lng) =>
      `Applied verified store "${name}" (${city}${s > 0 ? ` · ${s} stadiums` : ''} · ${lat.toFixed(4)}, ${lng.toFixed(4)})`,
    rrCapAdjustedTo6: 'Round Robin supports 3–16 players; player count adjusted to 6 (editable within 3–16).',
    rrCapSwitchedToSwissFmt: (n) =>
      `Round Robin is capped at 16 players (${n} selected); switched automatically to Swiss → Top Cut.`,
    autoAlignedSwissFmt: (n, r, c) => `Auto-aligned for ${n} players: ${r}R Swiss → Top ${c}`,
    autoAlignedTimedFmt: (n, c) => `Auto-aligned for ${n} players: Timed Ranked → Top ${c}`,
    autoAlignedDirectFmt: (n) => `Auto-aligned for ${n}-player Direct Elimination`,
    autoAlignedRrFmt: (n) => `Auto-aligned for ${n}-player Round Robin`,
    closeToastAria: 'Dismiss auto-sync notice',
    systemValidationPrefix: 'Auto-validated: ',
    regModeAdvanceLabel: 'Advance Signup',
    regModeAdvanceDesc: 'Online QR pre-registration, waitlist & pre-event check-in',
    regModeWalkinLabel: 'On-Site Walk-In',
    regModeWalkinDesc: 'Fast walk-in shop gathering & immediate check-in',
    storePickerLabel: 'Verified Store Quick Picker (auto-fills coords, city, timezone & stadiums)',
    storePickerClear: 'Clear selected store',
    storePickerPlaceholder: 'Search 630+ verified stores (e.g. Mong Kok, Akihabara, Taipei, Bangkok)...',
    storePickerCloseAria: 'Close store picker',
    storePickerLoading: 'Searching verified stores...',
    storePickerEmpty: 'No matching store found. Enter your venue address manually below.',
    storeTierArena: 'Verified Arena',
    storeTierRetail: 'Retail Shop',
    cityLabel: 'City',
    venueAddressLabel: 'Venue Address / Shop',
    coordsPrefix: 'Coords',
    lockedStorePrefix: 'Verified store linked: ',
    clubSelectLabel: 'Host Club (Optional)',
    clubSelectNone: 'Independent event (no club)',
    tierSelectLabel: 'Community Tier (Optional)',
    tierSelectNone: 'Unranked community event',
    tierOptionSuffix: 'Tier Event',
    feeNoteLabel: 'On-Site Entry Fee Note (Optional)',
    feeNotePlaceholder: 'e.g. Cash HK$60 at venue',
    q1Title: 'Q1. Select Preliminary & Bracket Structure',
    q1Desc: 'Subsequent steps adapt automatically to keep every format mathematically legal.',
    q2Title: 'Q2. Expected Player Count (N)',
    q2DescDirect: 'Power-of-2 counts (4 / 8 / 16 / 32 / 64 / 128) guarantee zero Round 1 byes.',
    q2DescRr: 'Round Robin supports 3–16 players (4 / 6 / 8 / 12 recommended); odd counts rotate 1 bye per player.',
    q2DescSwiss: 'Pick a common size or type a custom count to auto-align Swiss rounds and Top Cut size.',
    q2CustomCountLabel: (min, max) => `Custom Player Count (${min} - ${max})`,
    q2CountRangeHint: (min, max) => `Enter a whole number between ${min} and ${max}`,
    q2ByeWarnTitle: 'Bye & First-Round Exit Warning',
    q2ByeWarnMsg: (w) =>
      `${w.playerCount} players in Direct Elimination expands to a ${w.bracketSize}-slot bracket with ${w.r1Byes} R1 byes and only ${w.r1RealMatches} R1 matches. Consider Swiss or Timed Ranked for fairer play.`,
    q2ByeBracketSize: 'Bracket Size',
    q2ByeR1Byes: 'R1 Byes',
    q2ByeR1Real: 'R1 Matches',
    q2ByeRerouteHeading: '1-click switch to fairer prelim format:',
    q2ByeSlotsUnit: 'slots',
    q2RrPreviewHeader: (n) => `Live Round-Robin Schedule (Berger Method · ${n} Players)`,
    q2RrOddByeBadge: 'Odd count · 1 rotating bye each',
    q2RrTotalRounds: 'Rounds',
    q2RrMatchesPerRound: 'Matches / Rnd',
    q2RrTotalMatches: 'Total Matches',
    q2RrEstCmax: 'Est. Cmax',
    q2RrOver12Warn: (n, total) =>
      `A ${n}-player Round Robin requires ${total} matches and risks severe overtime; Swiss → Top Cut is recommended.`,
    q3Title: 'Q3. Top Cut Size, Resurrection Shield & Finals Format',
    q3Desc: (n) => `Showing only legal cut structures compatible with ${n} players.`,
    q3RrFinishLabel: 'Round Robin Finish Mode',
    q3RrPureTitle: 'Pure Round-Robin Standings',
    q3RrPureDesc: 'Award podium directly from final round-robin standings.',
    q3RrTop4Title: 'Add Top 4 Single-Elim Playoffs',
    q3RrTop4Desc: 'Top 4 advance to Semifinals, 3rd Place Match, and Finals.',
    q3StandardCutsLabel: 'Standard Power-of-2 Top Cut',
    q3NoTopCut: 'No Top Cut',
    q3TopCutChip: (k) => `Top ${k}`,
    q3FlagshipBadge: 'Flagship Shield',
    q3AdvancedTop12Summary: 'Advanced Cut (Non-power-of-2: Top 12 · 4U+8L)',
    q3AdvancedTop12Desc:
      'For 24–31 players wanting a wider cut: Top 4 start in Upper with Shield, #5–#12 start in Lower R1.',
    q3AdvancedTop12Btn: 'Enable Top 12 (4U+8L)',
    q3FormatArchLabel: 'Bracket Architecture',
    q3FormatUpperLowerFmt: (u, l) => `Upper ${u} (Shield) · Lower ${l} (Single Elim)`,
    q3FormatTotalFmt: (u) => `${u} players in bracket`,
    q3ThirdPlaceTitle: 'Include 3rd Place Match (3rd / 4th Playoff)',
    q3ThirdPlaceDesc: 'Semifinal losers play for an explicit 3rd/4th podium finish on result posters.',
    q3GfPolicyLabel: 'Grand Finals Resurrection Policy',
    q3SeedingLabel: 'Initial Seeding Mode',
    q4TitleTimed: 'Q4. Timed Ranked Queue Window',
    q4TitleSwiss: 'Q4. Swiss Preliminary Rounds',
    q4TimedMinsLabel: 'Time Window (minutes)',
    q4MinMatchesLabel: 'Min Matches to Qualify',
    q4SwissDesc: (n, cut) =>
      `${n} players cutting to Top ${cut}: enough Swiss rounds cleanly separate records and reduce tiebreaker heartbreak.`,
    q4TieRiskTitle: 'Tiebreaker Bubble Risk',
    q4TieRiskDesc: (n, r, cut, minC, maxC) =>
      `With ${n} players in ${r}R Swiss cutting to Top ${cut}, ${minC}–${maxC} 1-loss players may miss Top Cut on tiebreakers. Consider adding a round or expanding to Top 16.`,
    q5Title: 'Q5. Match Scoring Format & Official Banlist',
    q5BanlistText: 'Enable 2026 official balance banlist (auto-checked on deck submission)',
    q6Title: 'Q6. Deck Visibility & Phase 2 Resubmission',
    q6VisibilityLabel: 'Deck Visibility Policy',
    q6VisClosedOpen: 'Closed Swiss · Open Top Cut',
    q6VisOpenAll: 'Open All Phases',
    q6VisJudgeOnly: 'Judges Only',
    q6Phase2Resubmit: 'Allow Top Cut qualifiers to tweak 3on3 decks in Phase 2 unlock window',
    q7Title: 'Q7. Stadium Count & Venue Time Limit',
    q7Desc: 'More stadiums compress round waves and live makespan estimates on the right.',
    q7StadiumChip: (s) => `${s} Stadiums`,
    q7VenueCapLabel: 'Venue Time Cap (minutes, optional)',
    q7VenueCapPlaceholder: 'e.g. 240',
    q7MitigationTitle: '1-Click Time-Saving Suggestions',
    q7MitigationSavedFmt: (minS, maxS, desc) => `Saves ~${minS}–${maxS} min · ${desc}`,
    q7MitigationApplyBtn: 'Apply Fix',
    q8Title: 'Q8. Visibility, Verified Venue & Start Time',
    summaryBackToEditBtn: 'Back to Edit Steps',
    summaryDiffsFound: (c) => `${c} optimization(s) suggested (1-click apply available)`,
    customRrSummaryFmt: (total, odd) =>
      `${total} total round-robin matches${odd ? ' (rotating bye for odd count)' : ''}`,
    schematicTitle: (tot, u, l) => `Top ${tot} Split-Start Double Elim Schematic (${u}U + ${l}L)`,
    schematicBadge8u8l: 'Single Cross-Flip · Zero Rematch',
    schematicBadgeDefault: 'Balanced Seeding · Zero Byes',
    schematicUpperTitle: 'Upper Bracket (U · Shield)',
    schematicUpperSeeds: (u) => `Seeds #1–#${u}`,
    schematicUpperDesc: 'Starts with Resurrection Shield; first loss drops to Lower instead of elimination.',
    schematicLowerTitle: 'Lower Bracket (L · Single Elim)',
    schematicLowerSeeds: (s, e) => `Seeds #${s}–#${e}`,
    schematicLowerDesc: 'No shield protection; every match is win-or-go-home against Upper drop-downs.',
    schematicRoutingTitle: 'Cross-Zone Drop Routing',
    schematicUqfLoser: 'UQF1–4 Losers',
    schematicUqfNote: 'Drop straight against Lower R1 winners',
    schematicUsCross: 'US1 / US2 Cross-Drop',
    schematicUsCrossNote: 'Single inversion cross · Zero rematch guarantee',
    schematicUfLoser: 'Upper Final (UF) Loser',
    schematicLfLabel: 'Lower Final (LF)',
    schematicLfNote: 'Winner advances to Grand Finals',
    schematic4u4lUsLoser: 'US1 / US2 Losers',
    schematic4u4lNote: 'Face Lower R1 winners (#4v#5, #3v#6 balanced)',
    schematic4u4lLfNote: 'Winner challenges Upper Champion in Grand Finals',
    schematic4u8lNote: 'Face survivors of Lower R1–R2',
    schematic2u2lUfLoser: 'UF (#1 vs #2) Loser',
    schematic2u2lNote: 'Faces Lower R1 (#3 vs #4) winner',
  },
  ja: {
    defaultEventName: '土曜35人 オープン大会',
    defaultVenueAddress: '公認対戦ショップ / 会場',
    defaultCity: 'Tokyo',
    fallbackEventSuffix: 'Beyblade X オープン',
    checkInDeadlineFmt: (m) => `開始 ${m} 分前にチェックイン締切`,
    checkInShortFmt: (m) => `開始 ${m} 分前受付`,
    durationRangeFmt: (min, max) => `${min}–${max} 分`,
    authPromptTitle: '本人認証して大会を公開',
    authPromptSubtitle: '6桁メール認証を完了すると、即座に受付開始＆白背景QRポスターを生成できます。',
    createFailed: '大会の作成に失敗しました。設定を確認して再試行してください。',
    invalidNameErr: '有効な大会名を入力してください。',
    presetAppliedFmt: (l) => `主催テンプレートを適用：${l}`,
    storeAppliedFmt: (name, city, s, lat, lng) =>
      `公認店舗「${name}」を適用（${city}${s > 0 ? `・${s}卓` : ''}・${lat.toFixed(4)}, ${lng.toFixed(4)}）`,
    rrCapAdjustedTo6: '総当たり戦の上限は16人のため、人数を6人に自動調整しました（3–16人で変更可能）。',
    rrCapSwitchedToSwissFmt: (n) =>
      `総当たり戦は3–16人対応です（${n}人設定）。スイスドロー→決勝Tへ自動切替しました。`,
    autoAlignedSwissFmt: (n, r, c) => `${n}人標準に自動調整：スイス${r}R → Top ${c}`,
    autoAlignedTimedFmt: (n, c) => `${n}人標準に自動調整：時間制ランク → Top ${c}`,
    autoAlignedDirectFmt: (n) => `${n}人ダイレクトトーナメントに自動調整`,
    autoAlignedRrFmt: (n) => `${n}人総当たりリーグ戦に自動調整`,
    closeToastAria: '通知を閉じる',
    systemValidationPrefix: '自動調整：',
    regModeAdvanceLabel: '事前エントリー',
    regModeAdvanceDesc: 'オンラインQR事前申込・キャンセル待ち・開始前チェックイン',
    regModeWalkinLabel: '当日受付',
    regModeWalkinDesc: '店舗集合・即受付でテンポよく開催',
    storePickerLabel: '公認店舗クイック選択（座標・都市・タイムゾーン・卓数を自動入力）',
    storePickerClear: '選択を解除',
    storePickerPlaceholder: '630+公認店舗を検索（例：秋葉原、旺角、台北、大阪）...',
    storePickerCloseAria: '店舗リストを閉じる',
    storePickerLoading: '公認店舗を検索中...',
    storePickerEmpty: '一致する店舗がありません。下の住所欄へ直接入力できます。',
    storeTierArena: '公認会場',
    storeTierRetail: '取扱店',
    cityLabel: '都市',
    venueAddressLabel: '会場住所 / 店舗名',
    coordsPrefix: '座標',
    lockedStorePrefix: '公認店舗連携済み：',
    clubSelectLabel: '主催クラブ（任意）',
    clubSelectNone: 'クラブ未連携（独立大会）',
    tierSelectLabel: 'ポイントランク（任意）',
    tierSelectNone: 'ポイント集計対象外',
    tierOptionSuffix: 'ランク大会',
    feeNoteLabel: '現地参加費メモ（任意）',
    feeNotePlaceholder: '例：現地現金 500円',
    q1Title: 'Q1. 予選・大会形式を選択',
    q1Desc: '選択内容に応じて後続ステップを自動最適化し、破綻しない構成を保証します。',
    q2Title: 'Q2. 想定参加人数 (N)',
    q2DescDirect: '2の累乗人数（4 / 8 / 16 / 32 / 64 / 128）で1回戦シードなしになります。',
    q2DescRr: '総当たり戦は3–16人対応（4 / 6 / 8 / 12人推奨）。奇数人数は自動で不戦勝ローテーション。',
    q2DescSwiss: '人数を選ぶと最適なスイスラウンド数と決勝進出枠を自動調整します。',
    q2CustomCountLabel: (min, max) => `カスタム人数 (${min} - ${max})`,
    q2CountRangeHint: (min, max) => `${min}〜${max} の整数を入力してください`,
    q2ByeWarnTitle: '1回戦不戦勝（BYE）警告',
    q2ByeWarnMsg: (w) =>
      `${w.playerCount}人の直接淘汰は${w.bracketSize}枠に拡張され、1回戦不戦勝が${w.r1Byes}人・実戦が${w.r1RealMatches}試合のみになります。スイス予選への変更を推奨します。`,
    q2ByeBracketSize: '枠サイズ',
    q2ByeR1Byes: '1回戦BYE',
    q2ByeR1Real: '1回戦実戦',
    q2ByeRerouteHeading: '公平な予選方式へワンクリック切替：',
    q2ByeSlotsUnit: '枠',
    q2RrPreviewHeader: (n) => `総当たり戦リアルタイム試算（ベルガー方式・${n}人）`,
    q2RrOddByeBadge: '奇数人数・全員1回不戦勝',
    q2RrTotalRounds: '総ラウンド',
    q2RrMatchesPerRound: '1R試合数',
    q2RrTotalMatches: '総試合数',
    q2RrEstCmax: '想定時間',
    q2RrOver12Warn: (n, total) =>
      `${n}人総当たりは全${total}試合となり時間超過の恐れがあります。スイスドローを推奨します。`,
    q3Title: 'Q3. 決勝進出枠・復活甲・決勝形式',
    q3Desc: (n) => `現在の ${n} 人と完全に整合する進出枠のみ表示しています。`,
    q3RrFinishLabel: '総当たり戦の決着方式',
    q3RrPureTitle: 'リーグ順位のみで確定',
    q3RrPureDesc: '全試合終了後に順位表で優勝〜3位を確定します。',
    q3RrTop4Title: '上位4名で決勝トーナメントを追加',
    q3RrTop4Desc: '上位4名で準決勝・3位決定戦・決勝を実施します。',
    q3StandardCutsLabel: '標準 2の累乗 決勝進出枠',
    q3NoTopCut: '決勝Tなし',
    q3TopCutChip: (k) => `Top ${k}`,
    q3FlagshipBadge: '推奨復活甲',
    q3AdvancedTop12Summary: '上級設定（12強 4上位+8下位）',
    q3AdvancedTop12Desc: '24–31人大会で進出枠を広げたい場合、上位4名に復活甲・5–12位を下位開始に設定できます。',
    q3AdvancedTop12Btn: 'Top 12 (4U+8L) を有効化',
    q3FormatArchLabel: 'トーナメント方式',
    q3FormatUpperLowerFmt: (u, l) => `上位 ${u}人（復活甲）・下位 ${l}人（シングル）`,
    q3FormatTotalFmt: (u) => `計 ${u}人進出`,
    q3ThirdPlaceTitle: '3位決定戦を実施',
    q3ThirdPlaceDesc: '準決勝敗者同士で3位/4位を明確に決定し結果ポスターへ反映します。',
    q3GfPolicyLabel: 'グランドファイナル規定',
    q3SeedingLabel: '初期シード方式',
    q4TitleTimed: 'Q4. 時間制ランクマッチ設定',
    q4TitleSwiss: 'Q4. スイス予選ラウンド数',
    q4TimedMinsLabel: '制限時間（分）',
    q4MinMatchesLabel: '最低必要試合数',
    q4SwissDesc: (n, cut) =>
      `${n}人からTop ${cut}進出：適切なラウンド数で1敗ラインのタイブレーク落選を抑えます。`,
    q4TieRiskTitle: '同点落選リスク',
    q4TieRiskDesc: (n, r, cut, minC, maxC) =>
      `${n}人・スイス${r}R・Top ${cut}では、1敗以下の選手が${minC}〜${maxC}名オポネント差で落選する可能性があります。`,
    q5Title: 'Q5. 試合スコア方式と公式制限リスト',
    q5BanlistText: '2026 公式バランス制限リストを有効化（デッキ検証時に自動チェック）',
    q6Title: 'Q6. デッキ公開設定とPhase 2変更',
    q6VisibilityLabel: 'デッキ公開ポリシー',
    q6VisClosedOpen: '予選非公開・決勝公開',
    q6VisOpenAll: '全試合公開',
    q6VisJudgeOnly: '審判のみ閲覧可',
    q6Phase2Resubmit: '決勝進出者のPhase 2デッキ再提出を許可',
    q7Title: 'Q7. 稼働スタジアム卓数と会場時間上限',
    q7Desc: '卓数を増やすと待機時間を短縮でき、右側の所要時間試算が即時更新されます。',
    q7StadiumChip: (s) => `${s} 卓`,
    q7VenueCapLabel: '会場利用上限（分・任意）',
    q7VenueCapPlaceholder: '例：240',
    q7MitigationTitle: 'ワンクリック時短提案',
    q7MitigationSavedFmt: (minS, maxS, desc) => `約 ${minS}–${maxS} 分短縮・${desc}`,
    q7MitigationApplyBtn: '適用',
    q8Title: 'Q8. 公開範囲・会場・開始日時',
    summaryBackToEditBtn: 'ステップへ戻って修正',
    summaryDiffsFound: (c) => `${c} 件の最適化提案があります`,
    customRrSummaryFmt: (total, odd) =>
      `総当たり全 ${total} 試合${odd ? '（奇数人数・自動不戦勝）' : ''}`,
    schematicTitle: (tot, u, l) => `Top ${tot} スプリットDE構造図（上位${u}＋下位${l}）`,
    schematicBadge8u8l: '単一クロス反転・再戦ゼロ保証',
    schematicBadgeDefault: '均衡シード・不戦勝ゼロ',
    schematicUpperTitle: '上位ブロック (U・復活甲)',
    schematicUpperSeeds: (u) => `シード #1–#${u}`,
    schematicUpperDesc: '復活甲を保持して開始。初敗北時は下位ブロックへ合流します。',
    schematicLowerTitle: '下位ブロック (L・シングル)',
    schematicLowerSeeds: (s, e) => `シード #${s}–#${e}`,
    schematicLowerDesc: '1敗即敗退。上位からの降格選手を迎え撃ちます。',
    schematicRoutingTitle: 'ブロック間ドロップ経路',
    schematicUqfLoser: 'UQF1–4 敗者',
    schematicUqfNote: '下位1回戦勝者と対戦',
    schematicUsCross: 'US1 / US2 クロス降格',
    schematicUsCrossNote: '単一反転クロス・再戦ゼロ保証',
    schematicUfLoser: '上位決勝 UF 敗者',
    schematicLfLabel: '下位決勝 LF',
    schematicLfNote: '勝者がグランドファイナル進出',
    schematic4u4lUsLoser: 'US1 / US2 敗者',
    schematic4u4lNote: '下位1回戦勝者と対戦',
    schematic4u4lLfNote: '勝者がグランドファイナルで上位勝者へ挑戦',
    schematic4u8lNote: '下位1–2回戦突破者と対戦',
    schematic2u2lUfLoser: 'UF (#1 vs #2) 敗者',
    schematic2u2lNote: '下位1回戦 (#3 vs #4) 勝者と対戦',
  },
  th: {
    defaultEventName: 'โอเพ่นวันเสาร์ 35 คน',
    defaultVenueAddress: 'ร้านการ์ด/สนามแข่งขันที่รับรอง',
    defaultCity: 'Bangkok',
    fallbackEventSuffix: 'Beyblade X Open',
    checkInDeadlineFmt: (m) => `ปิดเช็กอินก่อนเริ่ม ${m} นาที`,
    checkInShortFmt: (m) => `เช็กอินก่อน ${m} นาที`,
    durationRangeFmt: (min, max) => `${min}–${max} นาที`,
    authPromptTitle: 'ยืนยันตัวตนเพื่อเปิดการแข่งขัน',
    authPromptSubtitle: 'ยืนยันอีเมล OTP 6 หลักเพื่อเปิดรับสมัครและสร้างโปสเตอร์ QR ทันที',
    createFailed: 'สร้างรายการแข่งขันไม่สำเร็จ กรุณาตรวจสอบข้อมูลแล้วลองอีกครั้ง',
    invalidNameErr: 'กรุณากรอกชื่อรายการแข่งขันให้ถูกต้อง',
    presetAppliedFmt: (l) => `ใช้เทมเพลตผู้จัด: ${l}`,
    storeAppliedFmt: (name, city, s, lat, lng) =>
      `เลือกร้านรับรอง "${name}" (${city}${s > 0 ? ` · ${s} สนาม` : ''} · ${lat.toFixed(4)}, ${lng.toFixed(4)})`,
    rrCapAdjustedTo6: 'พบกันหมดรองรับ 3–16 คน ระบบปรับเป็น 6 คนให้อัตโนมัติ (ปรับได้ในช่วง 3–16)',
    rrCapSwitchedToSwissFmt: (n) =>
      `พบกันหมดรองรับสูงสุด 16 คน (ตั้งไว้ ${n} คน) ระบบสลับเป็น Swiss → Top Cut ให้อัตโนมัติ`,
    autoAlignedSwissFmt: (n, r, c) => `ปรับอัตโนมัติสำหรับ ${n} คน: Swiss ${r} รอบ → Top ${c}`,
    autoAlignedTimedFmt: (n, c) => `ปรับอัตโนมัติสำหรับ ${n} คน: จัดอันดับจับเวลา → Top ${c}`,
    autoAlignedDirectFmt: (n) => `ปรับอัตโนมัติสำหรับสายแพ้คัดออก ${n} คน`,
    autoAlignedRrFmt: (n) => `ปรับอัตโนมัติสำหรับพบกันหมด ${n} คน`,
    closeToastAria: 'ปิดการแจ้งเตือน',
    systemValidationPrefix: 'ตรวจสอบอัตโนมัติ: ',
    regModeAdvanceLabel: 'เปิดรับสมัครล่วงหน้า',
    regModeAdvanceDesc: 'สแกน QR ลงทะเบียนล่วงหน้า มีคิวสำรองและเช็กอินก่อนแข่ง',
    regModeWalkinLabel: 'สมัครหน้างาน',
    regModeWalkinDesc: 'เหมาะสำหรับรวมตัวหน้าร้านแล้วเริ่มแข่งทันที',
    storePickerLabel: 'เลือกร้านรับรองด่วน (กรอกพิกัด เมือง ไทม์โซน และจำนวนสนามอัตโนมัติ)',
    storePickerClear: 'ล้างร้านที่เลือก',
    storePickerPlaceholder: 'ค้นหาร้านรับรอง 630+ แห่ง (เช่น Bangkok, Mong Kok, Tokyo)...',
    storePickerCloseAria: 'ปิดรายการร้าน',
    storePickerLoading: 'กำลังค้นหาร้านรับรอง...',
    storePickerEmpty: 'ไม่พบร้านที่ตรงคำค้น สามารถกรอกที่อยู่สนามด้านล่างได้เอง',
    storeTierArena: 'สนามรับรอง',
    storeTierRetail: 'ร้านค้าปลีก',
    cityLabel: 'เมือง',
    venueAddressLabel: 'ที่อยู่สนาม / ร้าน',
    coordsPrefix: 'พิกัด',
    lockedStorePrefix: 'เชื่อมร้านรับรองแล้ว: ',
    clubSelectLabel: 'คลับผู้จัด (ไม่บังคับ)',
    clubSelectNone: 'รายการอิสระ (ไม่ผูกคลับ)',
    tierSelectLabel: 'ระดับคะแนนสะสม (ไม่บังคับ)',
    tierSelectNone: 'ไม่คิดคะแนนจัดอันดับ',
    tierOptionSuffix: 'ระดับรายการ',
    feeNoteLabel: 'หมายเหตุค่าสมัครหน้างาน (ไม่บังคับ)',
    feeNotePlaceholder: 'เช่น ชำระหน้างาน 150 บาท',
    q1Title: 'Q1. เลือกโครงสร้างรอบคัดเลือกและสายแข่ง',
    q1Desc: 'ขั้นตอนถัดไปจะปรับตามโครงสร้างที่เลือกโดยอัตโนมัติเพื่อป้องกันรูปแบบที่ผิดกติกา',
    q2Title: 'Q2. จำนวนผู้เข้าแข่งขันที่คาดไว้ (N)',
    q2DescDirect: 'แนะนำจำนวนกำลังสอง (4 / 8 / 16 / 32 / 64 / 128) เพื่อไม่ให้มีบายรอบแรก',
    q2DescRr: 'พบกันหมดรองรับ 3–16 คน (แนะนำ 4 / 6 / 8 / 12) จำนวนคี่จะวนบายให้อัตโนมัติ',
    q2DescSwiss: 'เลือกขนาดยอดนิยมหรือกรอกเอง ระบบจะปรับรอบ Swiss และ Top Cut ที่เหมาะสมให้อัตโนมัติ',
    q2CustomCountLabel: (min, max) => `กำหนดจำนวนผู้เล่นเอง (${min} - ${max})`,
    q2CountRangeHint: (min, max) => `กรุณากรอกจำนวนเต็มระหว่าง ${min} ถึง ${max}`,
    q2ByeWarnTitle: 'คำเตือนบายรอบแรก',
    q2ByeWarnMsg: (w) =>
      `แข่งแพ้คัดออกทันที ${w.playerCount} คนจะขยายเป็นสาย ${w.bracketSize} ช่อง ทำให้มีบายรอบแรก ${w.r1Byes} คนและแข่งจริงเพียง ${w.r1RealMatches} คู่ แนะนำเปลี่ยนเป็น Swiss หรือจัดอันดับจับเวลา`,
    q2ByeBracketSize: 'ขนาดสายแข่ง',
    q2ByeR1Byes: 'บายรอบแรก',
    q2ByeR1Real: 'แข่งจริงรอบแรก',
    q2ByeRerouteHeading: 'สลับเป็นรอบคัดเลือกที่ยุติธรรมกว่าในคลิกเดียว:',
    q2ByeSlotsUnit: 'ช่อง',
    q2RrPreviewHeader: (n) => `คำนวณตารางพบกันหมดสด (Berger · ${n} คน)`,
    q2RrOddByeBadge: 'จำนวนคี่ · วนบายคนละ 1 รอบ',
    q2RrTotalRounds: 'จำนวนรอบ',
    q2RrMatchesPerRound: 'แมตช์ต่อรอบ',
    q2RrTotalMatches: 'แมตช์ทั้งหมด',
    q2RrEstCmax: 'เวลาโดยประมาณ',
    q2RrOver12Warn: (n, total) =>
      `พบกันหมด ${n} คนมีมากถึง ${total} แมตช์ เสี่ยงเกินเวลา แนะนำเปลี่ยนเป็น Swiss → Top Cut`,
    q3Title: 'Q3. จำนวน Top Cut, เกราะแก้ตัว และรอบชิง',
    q3Desc: (n) => `แสดงเฉพาะรูปแบบที่รองรับจำนวนผู้เล่น ${n} คนอย่างถูกต้อง`,
    q3RrFinishLabel: 'วิธีตัดสินรอบพบกันหมด',
    q3RrPureTitle: 'ตัดสินจากอันดับตารางพบกันหมดล้วน',
    q3RrPureDesc: 'มอบรางวัลตามคะแนนสะสมทันทีหลังจบทุกคู่',
    q3RrTop4Title: 'เพิ่มรอบรองและชิง 4 คนสุดท้าย',
    q3RrTop4Desc: '4 อันดับแรกแข่งต่อรอบรอง ชิงที่ 3 และชิงชนะเลิศ',
    q3StandardCutsLabel: 'จำนวนเข้ารอบกำลังสองมาตรฐาน',
    q3NoTopCut: 'ไม่มี Top Cut',
    q3TopCutChip: (k) => `Top ${k}`,
    q3FlagshipBadge: 'เรือธงแนะนำ',
    q3AdvancedTop12Summary: 'ตัวเลือกขั้นสูง (Top 12 · 4U+8L)',
    q3AdvancedTop12Desc: 'สำหรับ 24–31 คนที่ต้องการขยายโควต้า Top Cut: อันดับ 1–4 อยู่สายบนมีเกราะ อันดับ 5–12 เริ่มสายล่าง',
    q3AdvancedTop12Btn: 'เปิดใช้ Top 12 (4U+8L)',
    q3FormatArchLabel: 'โครงสร้างสายแพ้คัดออก',
    q3FormatUpperLowerFmt: (u, l) => `สายบน ${u} คน (เกราะ) · สายล่าง ${l} คน (แพ้คัดออก)`,
    q3FormatTotalFmt: (u) => `รวม ${u} คนเข้าสาย`,
    q3ThirdPlaceTitle: 'เพิ่มรอบชิงอันดับ 3 (อันดับ 3 / 4)',
    q3ThirdPlaceDesc: 'ผู้แพ้รอบรองชิงอันดับ 3 อย่างชัดเจนพร้อมบันทึกบนโปสเตอร์ผลแข่ง',
    q3GfPolicyLabel: 'กติกาเกราะแก้ตัวรอบชิงชนะเลิศ',
    q3SeedingLabel: 'วิธีจัดมือวางเริ่มต้น',
    q4TitleTimed: 'Q4. ตั้งค่าช่วงเวลาจัดอันดับ',
    q4TitleSwiss: 'Q4. ตั้งค่าจำนวนรอบ Swiss',
    q4TimedMinsLabel: 'ระยะเวลา (นาที)',
    q4MinMatchesLabel: 'จำนวนแมตช์ขั้นต่ำ',
    q4SwissDesc: (n, cut) =>
      `${n} คนคัดเข้า Top ${cut}: จำนวนรอบ Swiss ที่เพียงพอช่วยลดความเสี่ยงตกรอบเพราะคะแนนไทเบรก`,
    q4TieRiskTitle: 'ความเสี่ยงตกรอบจากคะแนนเท่ากัน',
    q4TieRiskDesc: (n, r, cut, minC, maxC) =>
      `${n} คนแข่ง Swiss ${r} รอบคัด Top ${cut} อาจมีผู้เล่นแพ้ 1 ครั้งราว ${minC}–${maxC} คนหลุดรอบเพราะไทเบรก แนะนำเพิ่มรอบหรือขยายเป็น Top 16`,
    q5Title: 'Q5. กติกาคะแนนและแบนลิสต์ทางการ',
    q5BanlistText: 'เปิดใช้แบนลิสต์สมดุลทางการปี 2026 (ตรวจสอบอัตโนมัติตอนส่งเด็ค)',
    q6Title: 'Q6. การเปิดเผยเด็คและปรับเด็ค Phase 2',
    q6VisibilityLabel: 'นโยบายการเปิดเผยเด็ค',
    q6VisClosedOpen: 'ปิดรอบคัดเลือก · เปิดรอบ Top Cut',
    q6VisOpenAll: 'เปิดเผยทุกรอบ',
    q6VisJudgeOnly: 'เฉพาะกรรมการเห็น',
    q6Phase2Resubmit: 'อนุญาตผู้เข้ารอบ Top Cut ปรับเด็ค 3on3 ในช่วง Phase 2',
    q7Title: 'Q7. จำนวนสนามแข่งและเวลาจำกัดสถานที่',
    q7Desc: 'การเพิ่มจำนวนสนามช่วยลดเวลาแข่งรวม และอัปเดตเวลาคาดการณ์ด้านขวาทันที',
    q7StadiumChip: (s) => `${s} สนาม`,
    q7VenueCapLabel: 'เวลาจำกัดของสถานที่ (นาที, ไม่บังคับ)',
    q7VenueCapPlaceholder: 'เช่น 240',
    q7MitigationTitle: 'คำแนะนำประหยัดเวลาในคลิกเดียว',
    q7MitigationSavedFmt: (minS, maxS, desc) => `ประหยัด ~${minS}–${maxS} นาที · ${desc}`,
    q7MitigationApplyBtn: 'ใช้คำแนะนำ',
    q8Title: 'Q8. การมองเห็น สถานที่รับรอง และเวลาเริ่ม',
    summaryBackToEditBtn: 'กลับไปแก้ไขขั้นตอน',
    summaryDiffsFound: (c) => `พบ ${c} รายการที่ปรับให้ดีขึ้นได้`,
    customRrSummaryFmt: (total, odd) =>
      `พบกันหมดทั้งหมด ${total} แมตช์${odd ? ' (จำนวนคี่วนบายอัตโนมัติ)' : ''}`,
    schematicTitle: (tot, u, l) => `แผนผัง Split-Start DE Top ${tot} (${u} สายบน + ${l} สายล่าง)`,
    schematicBadge8u8l: 'ไขว้ครั้งเดียว · ไม่รีแมตช์แน่นอน',
    schematicBadgeDefault: 'จัดมือวางสมดุล · ไม่มีบาย',
    schematicUpperTitle: 'สายบน (U · เกราะแก้ตัว)',
    schematicUpperSeeds: (u) => `มือวาง #1–#${u}`,
    schematicUpperDesc: 'เริ่มพร้อมเกราะแก้ตัว แพ้ครั้งแรกหล่นไปสายล่างยังไม่ตกรอบ',
    schematicLowerTitle: 'สายล่าง (L · แพ้คัดออก)',
    schematicLowerSeeds: (s, e) => `มือวาง #${s}–#${e}`,
    schematicLowerDesc: 'ไม่มีเกราะ แพ้คือตกรอบทันที ผู้ชนะรอพบผู้หล่นจากสายบน',
    schematicRoutingTitle: 'เส้นทางหล่นข้ามสาย',
    schematicUqfLoser: 'ผู้แพ้ UQF1–4',
    schematicUqfNote: 'หล่นเจอผู้ชนะสายล่างรอบแรก',
    schematicUsCross: 'ผู้แพ้ US1 / US2 ไขว้ฝั่ง',
    schematicUsCrossNote: 'สลับฝั่งครั้งเดียว · ไม่เจอกันซ้ำแน่นอน',
    schematicUfLoser: 'ผู้แพ้ชิงสายบน UF',
    schematicLfLabel: 'ชิงสายล่าง LF',
    schematicLfNote: 'ผู้ชนะเข้าสู่รอบชิงชนะเลิศ',
    schematic4u4lUsLoser: 'ผู้แพ้ US1 / US2',
    schematic4u4lNote: 'พบผู้ชนะสายล่างรอบแรก (#4v#5, #3v#6)',
    schematic4u4lLfNote: 'ผู้ชนะเข้าชิงกับแชมป์สายบน',
    schematic4u8lNote: 'พบผู้ชนะสายล่างรอบ 1–2',
    schematic2u2lUfLoser: 'ผู้แพ้ UF (#1 vs #2)',
    schematic2u2lNote: 'พบผู้ชนะสายล่างรอบแรก (#3 vs #4)',
  },
};

export function getEntryStageLabels(locale: AppLocale) {
  return ENTRY_STAGE_BY_LOCALE[locale] ?? ENTRY_STAGE_BY_LOCALE['zh-HK'];
}

export function getFormatLabels(locale: AppLocale) {
  return FORMAT_LABELS_BY_LOCALE[locale] ?? FORMAT_LABELS_BY_LOCALE['zh-HK'];
}

export function getFormatShortLabels(locale: AppLocale) {
  return FORMAT_SHORT_BY_LOCALE[locale] ?? FORMAT_SHORT_BY_LOCALE['zh-HK'];
}

export function getGrandFinalsLabels(locale: AppLocale) {
  return GRAND_FINALS_BY_LOCALE[locale] ?? GRAND_FINALS_BY_LOCALE['zh-HK'];
}

export function getSeedingLabels(locale: AppLocale) {
  return SEEDING_BY_LOCALE[locale] ?? SEEDING_BY_LOCALE['zh-HK'];
}

export function getMatchFormatOptions(locale: AppLocale) {
  return MATCH_FORMAT_OPTIONS_BY_LOCALE[locale] ?? MATCH_FORMAT_OPTIONS_BY_LOCALE['zh-HK'];
}

export function getMatchFormatShort(locale: AppLocale) {
  return MATCH_FORMAT_SHORT_BY_LOCALE[locale] ?? MATCH_FORMAT_SHORT_BY_LOCALE['zh-HK'];
}

export function getOrganizerPresets(locale: AppLocale): OrganizerPresetLocalized[] {
  const texts = PRESET_TEXT_BY_LOCALE[locale] ?? PRESET_TEXT_BY_LOCALE['zh-HK'];
  return PRESETS_BASE.map((base) => {
    const meta = texts[base.id] ?? PRESET_TEXT_BY_LOCALE['zh-HK'][base.id]!;
    return {
      id: base.id,
      patch: base.patch,
      label: meta.label,
      badge: meta.badge,
      defaultName: meta.defaultName,
    };
  });
}

export function getAllDefaultPresetNames(): string[] {
  const names: string[] = [];
  for (const loc of Object.keys(PRESET_TEXT_BY_LOCALE) as AppLocale[]) {
    for (const item of Object.values(PRESET_TEXT_BY_LOCALE[loc])) {
      names.push(item.defaultName);
    }
    names.push(HOST_UI_COPY[loc].defaultEventName);
  }
  return names;
}

export function getDiffFieldLabel(field: keyof WizardAnswers, locale: AppLocale): string {
  const map = DIFF_FIELD_LABELS_BY_LOCALE[locale] ?? DIFF_FIELD_LABELS_BY_LOCALE['zh-HK'];
  return map[field] ?? (locale === 'en' ? 'Setting' : locale === 'ja' ? '設定' : locale === 'th' ? 'การตั้งค่า' : locale === 'zh-CN' ? '赛事参数' : '賽事參數');
}

function isZhTrad(locale: AppLocale): boolean {
  return locale === 'zh-HK' || locale === 'zh-TW';
}

export function formatFieldValue(
  field: keyof WizardAnswers,
  value: unknown,
  locale: AppLocale,
): string {
  const entryLabels = getEntryStageLabels(locale);
  const formatShorts = getFormatShortLabels(locale);
  const gfLabels = getGrandFinalsLabels(locale);
  const matchShorts = getMatchFormatShort(locale);
  const seedLabels = getSeedingLabels(locale);

  if (field === 'entryStage' && typeof value === 'string' && value in entryLabels) {
    return entryLabels[value as WizardEntryStage].title;
  }
  if (field === 'topCutFormat' && typeof value === 'string' && value in formatShorts) {
    return formatShorts[value as WizardTopCutFormat];
  }
  if (field === 'grandFinalsPolicy' && typeof value === 'string' && value in gfLabels) {
    return gfLabels[value as GrandFinalsPolicy];
  }
  if (field === 'matchFormat' && typeof value === 'string' && value in matchShorts) {
    return matchShorts[value as WizardMatchFormat];
  }
  if (field === 'seedingMode' && typeof value === 'string' && value in seedLabels) {
    return seedLabels[value as WizardSeedingMode];
  }
  if (field === 'swissRounds' && typeof value === 'number') {
    if (isZhTrad(locale)) return `${value} 輪`;
    if (locale === 'zh-CN') return `${value} 轮`;
    if (locale === 'ja') return `${value} ラウンド`;
    if (locale === 'th') return `${value} รอบ`;
    return `${value} rounds`;
  }
  if (field === 'topCutSize' && typeof value === 'number') {
    if (value === 0) return HOST_UI_COPY[locale].q3NoTopCut;
    if (isZhTrad(locale)) return `${value} 強`;
    if (locale === 'zh-CN') return `${value} 强`;
    return `Top ${value}`;
  }
  if (field === 'timedMinutes' && typeof value === 'number') {
    if (isZhTrad(locale)) return `${value} 分鐘`;
    if (locale === 'zh-CN') return `${value} 分钟`;
    if (locale === 'ja') return `${value} 分`;
    if (locale === 'th') return `${value} นาที`;
    return `${value} min`;
  }
  if (field === 'minMatchesToQualify' && typeof value === 'number') {
    if (isZhTrad(locale)) return `至少 ${value} 場`;
    if (locale === 'zh-CN') return `至少 ${value} 场`;
    if (locale === 'ja') return `最低 ${value} 試合`;
    if (locale === 'th') return `อย่างน้อย ${value} แมตช์`;
    return `At least ${value} matches`;
  }
  if (typeof value === 'boolean') {
    if (isZhTrad(locale)) return value ? '開啟' : '關閉';
    if (locale === 'zh-CN') return value ? '开启' : '关闭';
    if (locale === 'ja') return value ? 'オン' : 'オフ';
    if (locale === 'th') return value ? 'เปิด' : 'ปิด';
    return value ? 'On' : 'Off';
  }
  return String(value ?? '—');
}

export function formatFormatDisplayWithSplit(answers: WizardAnswers, locale: AppLocale): string {
  const shortLabels = getFormatShortLabels(locale);
  if (answers.topCutFormat === 'NONE' || answers.topCutSize === 0) {
    return shortLabels.NONE;
  }
  const formatName = shortLabels[answers.topCutFormat];
  const isZhHK = isZhTrad(locale);
  const isZhCN = locale === 'zh-CN';
  const isZh = isZhHK || isZhCN;

  if (answers.topCutFormat === 'SPLIT_START_DE') {
    const split =
      answers.topCutSize === 16
        ? isZh
          ? '8上+8下'
          : '8U+8L'
        : answers.topCutSize === 12
          ? isZh
            ? '4上+8下'
            : '4U+8L'
          : answers.topCutSize === 8
            ? isZh
              ? '4上+4下'
              : '4U+4L'
            : isZh
              ? '2上+2下'
              : '2U+2L';
    if (isZhHK) return `${answers.topCutSize} 強${formatName} (${split})`;
    if (isZhCN) return `${answers.topCutSize} 强${formatName} (${split})`;
    return `Top ${answers.topCutSize} ${formatName} (${split})`;
  }
  if (answers.topCutFormat === 'SINGLE_ELIM' && answers.topCutSize >= 4 && answers.includeThirdPlace) {
    if (isZhHK) return `${answers.topCutSize} 強${formatName}（含季軍賽）`;
    if (isZhCN) return `${answers.topCutSize} 强${formatName}（含季军赛）`;
    if (locale === 'ja') return `Top ${answers.topCutSize} ${formatName}（3位決定戦あり）`;
    if (locale === 'th') return `Top ${answers.topCutSize} ${formatName} (มีชิงที่ 3)`;
    return `Top ${answers.topCutSize} ${formatName} (+ 3rd Place)`;
  }
  if (answers.topCutFormat === 'AFL_FINAL_EIGHT') {
    if (isZhHK) return '8 強澳洲 AFL 賽制（4上+4下）';
    if (isZhCN) return '8 强澳洲 AFL 赛制（4上+4下）';
    return 'Top 8 AFL Final Eight (4U+4L)';
  }
  if (isZhHK) return `${answers.topCutSize} 強${formatName}`;
  if (isZhCN) return `${answers.topCutSize} 强${formatName}`;
  return `Top ${answers.topCutSize} ${formatName}`;
}

export function formatAdjustment(adj: WizardAdjustment, locale: AppLocale): string {
  const label = getDiffFieldLabel(adj.field, locale);
  const toText = formatFieldValue(adj.field, adj.to, locale);
  if (isZhTrad(locale)) return `已自動將「${label}」對齊為 ${toText}，以維持合法賽制結構。`;
  if (locale === 'zh-CN') return `已自动将「${label}」对齐为 ${toText}，以维持合法赛制结构。`;
  if (locale === 'ja') return `「${label}」を ${toText} に自動調整し、適正な大会構成を維持しました。`;
  if (locale === 'th') return `ปรับ "${label}" เป็น ${toText} โดยอัตโนมัติเพื่อให้รูปแบบถูกต้อง`;
  return `Auto-aligned "${label}" to ${toText} to preserve a valid format.`;
}

export function formatAutoSyncedNoteLocalized(answers: WizardAnswers, locale: AppLocale): string {
  const copy = HOST_UI_COPY[locale] ?? HOST_UI_COPY['zh-HK'];
  if (answers.entryStage === 'SWISS_TO_TOPCUT') {
    return copy.autoAlignedSwissFmt(answers.playerCount, answers.swissRounds, answers.topCutSize);
  }
  if (answers.entryStage === 'TIMED_RANKED_TO_TOPCUT') {
    return copy.autoAlignedTimedFmt(answers.playerCount, answers.topCutSize);
  }
  if (answers.entryStage === 'ROUND_ROBIN') {
    return copy.autoAlignedRrFmt(answers.playerCount);
  }
  return copy.autoAlignedDirectFmt(answers.playerCount);
}

export function formatRerouteOptionLabel(
  opt: DirectElimByeWarning['rerouteOptions'][number],
  locale: AppLocale,
): string {
  if (opt.entryStage === 'SWISS_TO_TOPCUT') {
    const r = opt.patch.swissRounds ?? 4;
    const cut = opt.patch.topCutSize ?? 8;
    if (isZhTrad(locale)) return `改用 ${r} 輪瑞士輪 → ${cut} 強`;
    if (locale === 'zh-CN') return `改用 ${r} 轮瑞士轮 → ${cut} 强`;
    if (locale === 'ja') return `スイス ${r}R → Top ${cut} へ変更`;
    if (locale === 'th') return `เปลี่ยนเป็น Swiss ${r} รอบ → Top ${cut}`;
    return `Switch to ${r}R Swiss → Top ${cut}`;
  }
  if (opt.entryStage === 'TIMED_RANKED_TO_TOPCUT') {
    const mins = opt.patch.timedMinutes ?? 60;
    const cut = opt.patch.topCutSize ?? 8;
    if (isZhTrad(locale)) return `改用 ${mins} 分鐘限時排位 → ${cut} 強`;
    if (locale === 'zh-CN') return `改用 ${mins} 分钟限时排位 → ${cut} 强`;
    if (locale === 'ja') return `${mins}分ランク戦 → Top ${cut} へ変更`;
    if (locale === 'th') return `เปลี่ยนเป็นจัดอันดับ ${mins} นาที → Top ${cut}`;
    return `Switch to ${mins}m Timed Ranked → Top ${cut}`;
  }
  if (opt.entryStage === 'ROUND_ROBIN') {
    if (isZhTrad(locale)) return '改用單循環積分賽';
    if (locale === 'zh-CN') return '改用单循环积分赛';
    if (locale === 'ja') return '総当たりリーグ戦へ変更';
    if (locale === 'th') return 'เปลี่ยนเป็นพบกันหมด Round Robin';
    return 'Switch to Round Robin';
  }
  return opt.label;
}

export function formatPhaseLabel(
  key: 'prelim' | 'phase2Unlock' | 'topCut',
  answers: WizardAnswers,
  locale: AppLocale,
): string {
  if (key === 'prelim') {
    if (answers.entryStage === 'SWISS_TO_TOPCUT') {
      if (isZhTrad(locale)) return `預賽階段 · ${answers.swissRounds} 輪瑞士積分（${answers.stadiumCount} 座${locale === 'zh-TW' ? '對戰盤' : '賽道'}）`;
      if (locale === 'zh-CN') return `预赛阶段 · ${answers.swissRounds} 轮瑞士积分（${answers.stadiumCount} 座赛道）`;
      if (locale === 'ja') return `予選ステージ・スイス ${answers.swissRounds}R（${answers.stadiumCount}卓）`;
      if (locale === 'th') return `รอบคัดเลือก · Swiss ${answers.swissRounds} รอบ (${answers.stadiumCount} สนาม)`;
      return `Prelims · ${answers.swissRounds}R Swiss (${answers.stadiumCount} stadiums)`;
    }
    if (answers.entryStage === 'TIMED_RANKED_TO_TOPCUT') {
      if (isZhTrad(locale)) return `預賽階段 · ${answers.timedMinutes} 分鐘限時排位（滿 ${answers.minMatchesToQualify} 場有效）`;
      if (locale === 'zh-CN') return `预赛阶段 · ${answers.timedMinutes} 分钟限时排位（满 ${answers.minMatchesToQualify} 场有效）`;
      if (locale === 'ja') return `予選ステージ・${answers.timedMinutes}分ランク戦（最低${answers.minMatchesToQualify}試合）`;
      if (locale === 'th') return `รอบคัดเลือก · จัดอันดับ ${answers.timedMinutes} นาที (ขั้นต่ำ ${answers.minMatchesToQualify} แมตช์)`;
      return `Prelims · ${answers.timedMinutes}m Timed Ranked (min ${answers.minMatchesToQualify} matches)`;
    }
    if (answers.entryStage === 'ROUND_ROBIN') {
      if (isZhTrad(locale)) return `循環賽階段 · ${answers.playerCount} 人單循環積分`;
      if (locale === 'zh-CN') return `循环赛阶段 · ${answers.playerCount} 人单循环积分`;
      if (locale === 'ja') return `リーグ戦・${answers.playerCount}人総当たり`;
      if (locale === 'th') return `รอบพบกันหมด · ${answers.playerCount} คน`;
      return `Round Robin · ${answers.playerCount} Players`;
    }
    if (isZhTrad(locale)) return '無預賽（直接進入淘汰樹）';
    if (locale === 'zh-CN') return '无预赛（直接进入淘汰树）';
    if (locale === 'ja') return '予選なし（直接トーナメント）';
    if (locale === 'th') return 'ไม่มีรอบคัดเลือก (เข้าสายตรง)';
    return 'No Prelims (Direct Bracket)';
  }
  if (key === 'phase2Unlock') {
    if (isZhTrad(locale)) return '淘汰賽前第二階段換裝與牌表鎖定窗口';
    if (locale === 'zh-CN') return '淘汰赛前第二阶段换装与牌表锁定窗口';
    if (locale === 'ja') return '決勝前 Phase 2 デッキ変更・ロック期間';
    if (locale === 'th') return 'ช่วงปรับและล็อกเด็ค Phase 2 ก่อน Top Cut';
    return 'Phase 2 Deck Resubmission & Lock Window';
  }
  const fmt = formatFormatDisplayWithSplit(answers, locale);
  if (isZhTrad(locale)) return `淘汰決賽 · ${fmt}`;
  if (locale === 'zh-CN') return `淘汰决赛 · ${fmt}`;
  if (locale === 'ja') return `決勝T・${fmt}`;
  if (locale === 'th') return `รอบชิง · ${fmt}`;
  return `Top Cut · ${fmt}`;
}

export function formatMakespanWarnings(
  answers: WizardAnswers,
  makespan: MakespanEstimate,
  locale: AppLocale,
): string[] {
  const out: string[] = [];
  if (answers.entryStage === 'ROUND_ROBIN' && answers.playerCount > 12) {
    const total = Math.floor((answers.playerCount * (answers.playerCount - 1)) / 2);
    if (isZhTrad(locale)) {
      out.push(`${answers.playerCount} 人單循環將產生高達 ${total} 場預賽，極易嚴重超時；建議改用瑞士輪晉級淘汰賽。`);
    } else if (locale === 'zh-CN') {
      out.push(`${answers.playerCount} 人单循环将产生高达 ${total} 场预赛，极易严重超时；建议改用瑞士轮晋级淘汰赛。`);
    } else if (locale === 'ja') {
      out.push(`${answers.playerCount}人総当たりは計${total}試合となり大幅な時間超過リスクがあります。スイス予選を推奨します。`);
    } else if (locale === 'th') {
      out.push(`พบกันหมด ${answers.playerCount} คนมีมากถึง ${total} แมตช์ เสี่ยงเกินเวลาอย่างมาก แนะนำเปลี่ยนเป็น Swiss`);
    } else {
      out.push(`${answers.playerCount}-player Round Robin creates ${total} matches with high overtime risk; switch to Swiss → Top Cut.`);
    }
  }
  if (answers.entryStage === 'TIMED_RANKED_TO_TOPCUT' && answers.minMatchesToQualify < 4) {
    if (isZhTrad(locale)) {
      out.push(`最低完賽場數僅設 ${answers.minMatchesToQualify} 場，容易出現小樣本守分現象；建議設為 4 場以上。`);
    } else if (locale === 'zh-CN') {
      out.push(`最低完赛场数仅设 ${answers.minMatchesToQualify} 场，容易出现小样本守分现象；建议设为 4 场以上。`);
    } else if (locale === 'ja') {
      out.push(`最低試合数が${answers.minMatchesToQualify}試合と少なすぎます。レート温存防止のため4試合以上を推奨します。`);
    } else if (locale === 'th') {
      out.push(`กำหนดแมตช์ขั้นต่ำเพียง ${answers.minMatchesToQualify} แมตช์ อาจเกิดการดองคะแนน แนะนำตั้งอย่างน้อย 4 แมตช์`);
    } else {
      out.push(`Min matches set to ${answers.minMatchesToQualify} encourages rating camping; 4+ matches is recommended.`);
    }
  }
  if (makespan.overtimeSeverity === 'RED') {
    const cap = makespan.venueTimeCapMinutes;
    if (isZhTrad(locale)) {
      out.push(
        cap !== null
          ? `預估完賽時間（${makespan.minMinutes}–${makespan.maxMinutes} 分鐘）大幅超出 ${cap} 分鐘場地時限，建議加開對戰盤或精簡賽制。`
          : `預估完賽時間（${makespan.minMinutes}–${makespan.maxMinutes} 分鐘）超過 5 小時單日上限，建議增加對戰盤或調整淘汰賽制。`,
      );
    } else if (locale === 'zh-CN') {
      out.push(
        cap !== null
          ? `预估完赛时间（${makespan.minMinutes}–${makespan.maxMinutes} 分钟）大幅超出 ${cap} 分钟场地时限，建议加开赛道或精简赛制。`
          : `预估完赛时间（${makespan.minMinutes}–${makespan.maxMinutes} 分钟）超过 5 小时单日上限，建议增加对战盘或调整淘汰赛制。`,
      );
    } else if (locale === 'ja') {
      out.push(
        cap !== null
          ? `想定所要時間（${makespan.minMinutes}–${makespan.maxMinutes}分）が会場上限（${cap}分）を大幅に超過します。卓数追加または形式短縮を推奨します。`
          : `想定所要時間（${makespan.minMinutes}–${makespan.maxMinutes}分）が5時間を超えます。卓数追加または形式見直しを推奨します。`,
      );
    } else if (locale === 'th') {
      out.push(
        cap !== null
          ? `เวลาแข่งคาดการณ์ (${makespan.minMinutes}–${makespan.maxMinutes} นาที) เกินเวลาสถานที่ ${cap} นาทีมาก แนะนำเพิ่มสนามหรือลดรูปแบบ`
          : `เวลาแข่งคาดการณ์ (${makespan.minMinutes}–${makespan.maxMinutes} นาที) เกิน 5 ชั่วโมง แนะนำเพิ่มสนามหรือปรับสายแข่ง`,
      );
    } else {
      out.push(
        cap !== null
          ? `Estimated duration (${makespan.minMinutes}–${makespan.maxMinutes} min) heavily exceeds your ${cap} min venue cap. Add stadiums or trim format.`
          : `Estimated duration (${makespan.minMinutes}–${makespan.maxMinutes} min) exceeds 5 hours. Add stadiums or streamline the bracket.`,
      );
    }
  } else if (makespan.overtimeSeverity === 'AMBER') {
    const cap = makespan.venueTimeCapMinutes;
    if (isZhTrad(locale)) {
      out.push(
        cap !== null
          ? `高標完賽時間（${makespan.maxMinutes} 分鐘）可能逼近 ${cap} 分鐘場地時限，建議保留緩衝或套用省時方案。`
          : `高標完賽時間（${makespan.maxMinutes} 分鐘）超過 4 小時，可考慮加開對戰盤或取消總決賽重置戰。`,
      );
    } else if (locale === 'zh-CN') {
      out.push(
        cap !== null
          ? `高标完赛时间（${makespan.maxMinutes} 分钟）可能逼近 ${cap} 分钟场地时限，建议保留缓冲或套用省时方案。`
          : `高标完赛时间（${makespan.maxMinutes} 分钟）超过 4 小时，可考虑加开对战盘或取消总决赛重置战。`,
      );
    } else if (locale === 'ja') {
      out.push(
        cap !== null
          ? `最大所要時間（${makespan.maxMinutes}分）が会場上限（${cap}分）に近づいています。時短案の適用をご検討ください。`
          : `最大所要時間（${makespan.maxMinutes}分）が4時間を超えます。卓数追加やリセット戦省略も検討可能です。`,
      );
    } else if (locale === 'th') {
      out.push(
        cap !== null
          ? `เวลาสูงสุด (${makespan.maxMinutes} นาที) ใกล้เกินเวลาสถานที่ ${cap} นาที แนะนำเผื่อเวลาหรือใช้คำแนะนำประหยัดเวลา`
          : `เวลาสูงสุด (${makespan.maxMinutes} นาที) เกิน 4 ชั่วโมง แนะนำเพิ่มสนามหรือลดรีเซ็ตชิงชนะเลิศ`,
      );
    } else {
      out.push(
        cap !== null
          ? `Upper-bound duration (${makespan.maxMinutes} min) approaches your ${cap} min cap. Keep buffer or apply a time-saver.`
          : `Upper-bound duration (${makespan.maxMinutes} min) exceeds 4 hours. Consider adding stadiums or disabling Finals Reset.`,
      );
    }
  }
  return out;
}

export function formatMitigation(
  m: MakespanMitigation,
  locale: AppLocale,
): { title: string; desc: string } {
  if (m.id === 'switch-rr-to-swiss') {
    if (isZhTrad(locale)) return { title: '改採瑞士輪晉級淘汰賽', desc: '大幅減少預賽總場數，避免單循環人數過多導致嚴重超時。' };
    if (locale === 'zh-CN') return { title: '改用瑞士轮晋级淘汰赛', desc: '大幅减少预赛总场数，避免单循环人数过多导致严重超时。' };
    if (locale === 'ja') return { title: 'スイスドロー→決勝Tへ切替', desc: '予選総試合数を大幅に削減し、長時間の遅延を防ぎます。' };
    if (locale === 'th') return { title: 'เปลี่ยนเป็น Swiss → Top Cut', desc: 'ลดจำนวนแมตช์รอบคัดเลือกอย่างมาก ป้องกันแข่งเกินเวลา' };
    return { title: 'Switch to Swiss → Top Cut', desc: 'Cuts total prelim matches dramatically to prevent severe overtime.' };
  }
  if (m.id.startsWith('add-stadiums-to-')) {
    const targetS = m.patch.stadiumCount ?? 6;
    if (isZhTrad(locale)) return { title: `增加對戰盤至 ${targetS} 座`, desc: '提升同時開打場次，顯著壓縮每輪波次等待時間。' };
    if (locale === 'zh-CN') return { title: `增加对战盘至 ${targetS} 座赛道`, desc: '提升同时开打场次，显著压缩每轮波次等待时间。' };
    if (locale === 'ja') return { title: `スタジアム卓数を ${targetS} 卓へ増設`, desc: '同時進行数を増やし、各ラウンドの待ち時間を大幅短縮します。' };
    if (locale === 'th') return { title: `เพิ่มสนามแข่งเป็น ${targetS} สนาม`, desc: 'แข่งพร้อมกันได้มากขึ้น ลดเวลารอคิวแต่ละรอบอย่างเห็นได้ชัด' };
    return { title: `Increase stadiums to ${targetS}`, desc: 'Runs more concurrent tables and shrinks wave wait times.' };
  }
  if (m.id === 'switch-top8-to-afl') {
    if (isZhTrad(locale)) return { title: '八強改採澳洲 AFL 賽制（4上+4下）', desc: '固定 9 場 4 波次完賽，保留首輪上位復活甲且無總決賽加賽超時風險。' };
    if (locale === 'zh-CN') return { title: '八强改用澳洲 AFL 赛制（4上+4下）', desc: '固定 9 场 4 波次完赛，保留首轮上位复活甲且无总决赛加赛超时风险。' };
    if (locale === 'ja') return { title: 'Top 8 を AFL方式 (4上+4下) へ変更', desc: '全9試合・4ウェーブで完了し、上位復活甲を保ちつつ延長リスクゼロ。' };
    if (locale === 'th') return { title: 'เปลี่ยน Top 8 เป็น AFL (4U+4L)', desc: 'จบใน 9 แมตช์ 4 รอบพอดี ยังมีเกราะสายบนและไม่เสี่ยงยืดเวลาชิง' };
    return { title: 'Switch Top 8 to AFL Final Eight (4U+4L)', desc: 'Fixed 9 matches / 4 waves with Upper shield and zero reset overtime.' };
  }
  if (m.id === 'remove-gf-reset') {
    if (isZhTrad(locale)) return { title: '總決賽改用單局優勢制（不打重置戰）', desc: '上位冠軍於總決賽直接獲得 +1 分領先優勢，省去額外加賽輪次。' };
    if (locale === 'zh-CN') return { title: '总决赛改用单局优势制（不打重置战）', desc: '上位冠军在总决赛直接获得 +1 分领先优势，省去额外加赛轮次。' };
    if (locale === 'ja') return { title: '決勝を1セット先手+1点制へ変更', desc: 'リセット戦を省略し、上位勝者に+1点アドバンテージを付与します。' };
    if (locale === 'th') return { title: 'ชิงเซตเดียวแบบแต้มต่อ +1 (ไม่รีเซ็ต)', desc: 'แชมป์สายบนนำก่อน +1 แต้ม ประหยัดรอบชิงเสริม' };
    return { title: 'Single-Set Finals (+1 pt Advantage)', desc: 'Grants Upper winner a +1 pt lead instead of an extra reset set.' };
  }
  if (m.id === 'switch-topcut-to-4pt') {
    if (isZhTrad(locale)) return { title: '全程改用 3on3 四分制', desc: '將淘汰賽單場耗時從 8–10 分鐘縮短至 4.5–6 分鐘。' };
    if (locale === 'zh-CN') return { title: '全程改用 3on3 四分制', desc: '将淘汰赛单场耗时从 8–10 分钟缩短至 4.5–6 分钟。' };
    if (locale === 'ja') return { title: '全試合 3on3 4点先取へ変更', desc: '決勝Tの1試合あたり所要時間を8–10分から4.5–6分へ短縮します。' };
    if (locale === 'th') return { title: 'ใช้ 3on3 4 แต้มตลอดรายการ', desc: 'ลดเวลาต่อแมตช์รอบ Top Cut จาก 8–10 นาทีเหลือ 4.5–6 นาที' };
    return { title: 'Use 3on3 4-Point Matches All Phases', desc: 'Cuts Top Cut match duration from 8–10 min down to 4.5–6 min.' };
  }
  if (m.id.startsWith('switch-to-timed-')) {
    const mins = m.patch.timedMinutes ?? 60;
    if (isZhTrad(locale)) return { title: `預賽改用 ${mins} 分鐘限時排位賽`, desc: `將預賽總時長鎖定在 ${mins} 分鐘內，搭配最低 4 場有效門檻防刷分。` };
    if (locale === 'zh-CN') return { title: `预赛改用 ${mins} 分钟限时排位赛`, desc: `将预赛总时长锁定在 ${mins} 分钟内，搭配最低 4 场有效门槛防刷分。` };
    if (locale === 'ja') return { title: `予選を ${mins}分時間制ランク戦へ変更`, desc: `予選時間を${mins}分に固定し、最低4試合条件で公平性を確保します。` };
    if (locale === 'th') return { title: `เปลี่ยนรอบคัดเลือกเป็นจัดอันดับ ${mins} นาที`, desc: `คุมเวลารอบคัดเลือกไม่เกิน ${mins} นาที พร้อมขั้นต่ำ 4 แมตช์` };
    return { title: `Switch Prelims to ${mins}m Timed Ranked`, desc: `Caps prelims strictly to ${mins} min with a 4-match qualification floor.` };
  }
  if (isZhTrad(locale)) return { title: '套用省時最佳化方案', desc: '縮短整體完賽時間以符合現場場地節奏。' };
  if (locale === 'zh-CN') return { title: '套用省时优化方案', desc: '缩短整体完赛时间以符合现场场地节奏。' };
  if (locale === 'ja') return { title: '時短最適化を適用', desc: '会場スケジュールに合わせて全体時間を短縮します。' };
  if (locale === 'th') return { title: 'ใช้แผนประหยัดเวลา', desc: 'ลดเวลารวมให้เหมาะกับตารางเวลาของสถานที่' };
  return { title: 'Apply Time Optimization', desc: 'Shortens total runtime to fit your venue schedule.' };
}

export function formatRecommendationRationale(
  rec: WizardRecommendationResult,
  locale: AppLocale,
): string {
  const a = rec.recommendedAnswers;
  const ms = rec.recommendedMakespan;
  const seedLabels = getSeedingLabels(locale);
  const splitDisplay = formatFormatDisplayWithSplit(a, locale);

  if (a.entryStage === 'ROUND_ROBIN') {
    const matches = Math.floor((a.playerCount * (a.playerCount - 1)) / 2);
    if (isZhTrad(locale)) return `${a.playerCount} 人精巧規模非常適合單循環賽（共 ${matches} 場交手），預估 ${ms.minMinutes}–${ms.maxMinutes} 分鐘完賽。`;
    if (locale === 'zh-CN') return `${a.playerCount} 人精巧规模非常适合单循环赛（共 ${matches} 场交手），预估 ${ms.minMinutes}–${ms.maxMinutes} 分钟完赛。`;
    if (locale === 'ja') return `${a.playerCount}人規模は総当たりリーグ戦（全${matches}試合）に最適で、想定所要時間は${ms.minMinutes}–${ms.maxMinutes}分です。`;
    if (locale === 'th') return `ขนาด ${a.playerCount} คนเหมาะมากกับพบกันหมด (${matches} แมตช์) ใช้เวลาประมาณ ${ms.minMinutes}–${ms.maxMinutes} นาที`;
    return `${a.playerCount} players is ideal for Round Robin (${matches} matches total), estimated ${ms.minMinutes}–${ms.maxMinutes} min.`;
  }
  if (a.entryStage === 'DIRECT_ELIM') {
    if (isZhTrad(locale)) return `${a.playerCount} 人正好為 2 的次方直接淘汰樹（零首輪輪空），建議採 ${seedLabels[a.seedingMode]}，預估 ${ms.minMinutes}–${ms.maxMinutes} 分鐘完賽。`;
    if (locale === 'zh-CN') return `${a.playerCount} 人正好为 2 的次方直接淘汰树（零首轮轮空），建议采用 ${seedLabels[a.seedingMode]}，预估 ${ms.minMinutes}–${ms.maxMinutes} 分钟完赛。`;
    if (locale === 'ja') return `${a.playerCount}人は2の累乗ダイレクトT（不戦勝ゼロ）に最適。${seedLabels[a.seedingMode]}推奨・想定${ms.minMinutes}–${ms.maxMinutes}分。`;
    if (locale === 'th') return `${a.playerCount} คนลงตัวกับสายแพ้คัดออกกำลังสอง (ไร้บายรอบแรก) แนะนำ ${seedLabels[a.seedingMode]} ใช้เวลาราว ${ms.minMinutes}–${ms.maxMinutes} นาที`;
    return `${a.playerCount} players fits a clean power-of-2 Direct Elim bracket (zero R1 byes) using ${seedLabels[a.seedingMode]}, estimated ${ms.minMinutes}–${ms.maxMinutes} min.`;
  }
  if (a.entryStage === 'TIMED_RANKED_TO_TOPCUT') {
    if (isZhTrad(locale)) return `建議採 ${a.timedMinutes} 分鐘限時排位（滿 ${a.minMatchesToQualify} 場防守分）取 ${splitDisplay}，預估 ${ms.minMinutes}–${ms.maxMinutes} 分鐘完賽。`;
    if (locale === 'zh-CN') return `建议采用 ${a.timedMinutes} 分钟限时排位（满 ${a.minMatchesToQualify} 场防守分）取 ${splitDisplay}，预估 ${ms.minMinutes}–${ms.maxMinutes} 分钟完赛。`;
    if (locale === 'ja') return `${a.timedMinutes}分時間制ランク戦（最低${a.minMatchesToQualify}試合）→ ${splitDisplay} を推奨。想定${ms.minMinutes}–${ms.maxMinutes}分。`;
    if (locale === 'th') return `แนะนำจัดอันดับจับเวลา ${a.timedMinutes} นาที (ขั้นต่ำ ${a.minMatchesToQualify} แมตช์) → ${splitDisplay} ใช้เวลาราว ${ms.minMinutes}–${ms.maxMinutes} นาที`;
    return `Recommended: ${a.timedMinutes}m Timed Ranked (min ${a.minMatchesToQualify} matches) → ${splitDisplay}, estimated ${ms.minMinutes}–${ms.maxMinutes} min.`;
  }
  if (isZhTrad(locale)) {
    return `針對 ${a.playerCount} 人規模與 ${a.stadiumCount} 座${locale === 'zh-TW' ? '對戰盤' : '賽道'}，推薦「${a.swissRounds} 輪瑞士積分 → ${splitDisplay}」，兼顧同分篩選公平性與 ${ms.minMinutes}–${ms.maxMinutes} 分鐘現場節奏。`;
  }
  if (locale === 'zh-CN') {
    return `针对 ${a.playerCount} 人规模与 ${a.stadiumCount} 座赛道，推荐「${a.swissRounds} 轮瑞士积分 → ${splitDisplay}」，兼顾同分筛选公平性与 ${ms.minMinutes}–${ms.maxMinutes} 分钟现场节奏。`;
  }
  if (locale === 'ja') {
    return `${a.playerCount}人規模・${a.stadiumCount}卓に対して「スイス${a.swissRounds}R → ${splitDisplay}」を推奨。タイブレーク公平性と${ms.minMinutes}–${ms.maxMinutes}分の進行テンポを両立します。`;
  }
  if (locale === 'th') {
    return `สำหรับผู้เล่น ${a.playerCount} คน และ ${a.stadiumCount} สนาม แนะนำ "Swiss ${a.swissRounds} รอบ → ${splitDisplay}" สมดุลทั้งความยุติธรรมและเวลาแข่ง ${ms.minMinutes}–${ms.maxMinutes} นาที`;
  }
  return `For ${a.playerCount} players across ${a.stadiumCount} stadiums, we recommend "${a.swissRounds}R Swiss → ${splitDisplay}" — balancing tiebreaker fairness with a ${ms.minMinutes}–${ms.maxMinutes} min runtime.`;
}

export function formatDiffReason(
  field: keyof WizardAnswers,
  rec: WizardRecommendationResult,
  locale: AppLocale,
): string {
  if (field === 'swissRounds' && rec.manualAdvisorReport && rec.recommendedAdvisorReport) {
    const fromMax = rec.manualAdvisorReport.cutAnalysis.oneLossOrBetterCutMax;
    const toMax = rec.recommendedAdvisorReport.cutAnalysis.oneLossOrBetterCutMax;
    if (isZhTrad(locale)) return `將一敗以上卻被小分淘汰的同分風險人數上限由 ${fromMax} 人降至 ${toMax} 人，晉級名單更具說服力。`;
    if (locale === 'zh-CN') return `将一败以上却被小分淘汰的同分风险人数上限由 ${fromMax} 人降至 ${toMax} 人，晋级名单更具说服力。`;
    if (locale === 'ja') return `1敗以下でオポネント落選するリスク上限を ${fromMax}人から ${toMax}人へ軽減します。`;
    if (locale === 'th') return `ลดจำนวนผู้เล่นแพ้ 1 ครั้งที่เสี่ยงตกรอบไทเบรกจากสูงสุด ${fromMax} เหลือ ${toMax} คน`;
    return `Lowers maximum 1-loss tiebreaker cut casualties from ${fromMax} down to ${toMax} players.`;
  }
  if (field === 'topCutFormat' || field === 'grandFinalsPolicy' || field === 'matchFormat') {
    const fMin = rec.manualMakespan.minMinutes;
    const fMax = rec.manualMakespan.maxMinutes;
    const tMin = rec.recommendedMakespan.minMinutes;
    const tMax = rec.recommendedMakespan.maxMinutes;
    if (isZhTrad(locale)) return `預估總時長將由 ${fMin}–${fMax} 分鐘調整為 ${tMin}–${tMax} 分鐘。`;
    if (locale === 'zh-CN') return `预估总时长将由 ${fMin}–${fMax} 分钟调整为 ${tMin}–${tMax} 分钟。`;
    if (locale === 'ja') return `想定所要時間を ${fMin}–${fMax}分から ${tMin}–${tMax}分へ最適化します。`;
    if (locale === 'th') return `ปรับเวลาแข่งรวมจาก ${fMin}–${fMax} นาที เป็น ${tMin}–${tMax} นาที`;
    return `Adjusts estimated duration from ${fMin}–${fMax} min to ${tMin}–${tMax} min.`;
  }
  if (field === 'minMatchesToQualify') {
    if (isZhTrad(locale)) return '避免選手僅打 1–2 場勝局後停手守分，保障限時排位公平性。';
    if (locale === 'zh-CN') return '避免选手仅打 1–2 场胜局后停手守分，保障限时排位公平性。';
    if (locale === 'ja') return '1–2勝のみで温存する行為を防ぎ、時間制ランクの公平性を保ちます。';
    if (locale === 'th') return 'ป้องกันการหยุดแข่งหลังชนะ 1–2 เกมเพื่อดองคะแนน';
    return 'Prevents players from stopping after 1–2 wins to camp ratings.';
  }
  if (field === 'entryStage') {
    if (isZhTrad(locale)) return '改採更符合此人數規模的初賽結構，避免嚴重超時或過多首輪輪空。';
    if (locale === 'zh-CN') return '改用更符合此人数规模的初赛结构，避免严重超时或过多首轮轮空。';
    if (locale === 'ja') return 'この人数規模に適した予選方式へ変更し、超過や大量BYEを防ぎます。';
    if (locale === 'th') return 'เปลี่ยนเป็นรอบคัดเลือกที่เหมาะกับจำนวนผู้เล่น ลดเวลาเกินหรือบายมากเกินไป';
    return 'Uses a prelim structure suited to this player count, avoiding overtime or excessive byes.';
  }
  if (field === 'topCutSize') {
    if (isZhTrad(locale)) return '對齊標準 2 的次方晉級名額，讓淘汰樹對陣完全對稱且無輪空。';
    if (locale === 'zh-CN') return '对齐标准 2 的次方晋级名额，让淘汰树对阵完全对称且无轮空。';
    if (locale === 'ja') return '標準2の累乗枠へ揃え、対称かつ不戦勝なしの決勝Tを構成します。';
    if (locale === 'th') return 'ปรับโควต้าเป็นเลขกำลังสองเพื่อให้สายแข่งสมมาตรและไม่มีบาย';
    return 'Aligns to a clean power-of-2 Top Cut for a symmetric zero-bye bracket.';
  }
  if (locale === 'zh-TW') return '符合官方大賽與門市實戰的最佳平衡配置。';
  if (locale === 'zh-HK') return '符合官方大賽與門店實戰的最佳平衡配置。';
  if (locale === 'zh-CN') return '符合官方大赛与门店实战的最佳平衡配置。';
  if (locale === 'ja') return '公式大会・店舗運営のベストプラクティスに沿った推奨設定です。';
  if (locale === 'th') return 'ค่าที่สมดุลที่สุดตามมาตรฐานงานแข่งทางการและร้านค้า';
  return 'Best-practice balance for official majors and local shop events.';
}

export function formatFriendlyApiError(err: unknown, fallback: string): string {
  if (err instanceof Error) {
    const raw = (err.message || '').trim();
    if (
      raw &&
      !raw.includes('\n    at ') &&
      raw.toLowerCase() !== 'undefined' &&
      raw.toLowerCase() !== 'null'
    ) {
      return raw.length > 220 ? `${raw.slice(0, 220)}…` : raw;
    }
  }
  return fallback;
}
