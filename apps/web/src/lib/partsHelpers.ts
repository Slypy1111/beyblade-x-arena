import {
  DEFAULT_PART_CATALOG,
  OFFICIAL_PARTS_CATALOG,
  compactNormalizePartTerm,
  createPartSearchIndex,
  detectTopology,
  getCompatiblePartsForSlot,
  getLocalizedPartName,
  getRequiredRemainingSlots,
  groupPartsByMold,
  validateCombo,
  validateDeck3on3,
  type BeyType,
  type HardwareSlot,
  type HardwareTopology,
  type MoldGroup,
  type PartCategory,
  type PartDefinition,
  type PartLine,
  type SpinDirection,
  type SupportedLocale,
  type ValidationIssue,
} from '@beyblade-x/domain';
import type { AppLocale } from './i18n.tsx';

export {
  DEFAULT_PART_CATALOG,
  OFFICIAL_PARTS_CATALOG,
  compactNormalizePartTerm,
  createPartSearchIndex,
  detectTopology,
  getCompatiblePartsForSlot,
  getLocalizedPartName,
  getRequiredRemainingSlots,
  groupPartsByMold,
  validateCombo,
  validateDeck3on3,
};
export type { MoldGroup, SupportedLocale };

export const PART_SEARCH_INDEX = createPartSearchIndex(OFFICIAL_PARTS_CATALOG);

export const PART_BY_ID: ReadonlyMap<string, PartDefinition> = DEFAULT_PART_CATALOG;

export const PART_BY_MOLD: ReadonlyMap<string, PartDefinition> = (() => {
  const m = new Map<string, PartDefinition>();
  for (const part of OFFICIAL_PARTS_CATALOG) {
    if (!m.has(part.canonicalMoldId)) {
      m.set(part.canonicalMoldId, part);
    }
  }
  return m;
})();

export const SLOT_LABELS: Record<HardwareSlot, { zh: string; en: string; short: string }> = {
  LOCK_CHIP: { zh: '鎖定晶片', en: 'Lock Chip', short: '晶片' },
  BLADE_BODY: { zh: '旋刃主體', en: 'Blade', short: '旋刃' },
  MAIN_BLADE: { zh: '主旋刃', en: 'Main Blade', short: '主刃' },
  METAL_BLADE: { zh: '金屬刃', en: 'Metal Blade', short: '金屬刃' },
  OVER_BLADE: { zh: '超越刃', en: 'Over Blade', short: '超越刃' },
  ASSIST_BLADE: { zh: '輔助刃', en: 'Assist Blade', short: '輔助刃' },
  RATCHET: { zh: '固鎖輪盤', en: 'Ratchet', short: '輪盤' },
  BIT: { zh: '軸心', en: 'Bit', short: '軸心' },
};

export const LINE_LABELS: Record<PartLine, { zh: string; short: string; badgeClass: string }> = {
  BX: {
    zh: 'BX 基礎',
    short: 'BX',
    badgeClass: 'bg-slate-800/90 text-slate-200 border-white/15',
  },
  BX_EXPAND: {
    zh: 'BX Expand',
    short: 'BX-E',
    badgeClass: 'bg-sky-950/80 text-sky-300 border-sky-400/30',
  },
  UX: {
    zh: 'UX 獨特',
    short: 'UX',
    badgeClass: 'bg-cyan-950/70 text-[#00D4FF] border-[#00D4FF]/35',
  },
  UX_EXPAND: {
    zh: 'UX Expand 2格',
    short: 'UX-E',
    badgeClass: 'bg-[#00D4FF]/15 text-[#00D4FF] border-[#00D4FF]/45',
  },
  CX: {
    zh: 'CX 客製 5格',
    short: 'CX',
    badgeClass: 'bg-amber-950/70 text-[#FFB020] border-[#FFB020]/35',
  },
  CX_EXPAND: {
    zh: 'CX Expand 6格',
    short: 'CX-E',
    badgeClass: 'bg-[#FFB020]/15 text-[#FFB020] border-[#FFB020]/45',
  },
  UNIVERSAL: {
    zh: '通用零件',
    short: 'UNI',
    badgeClass: 'bg-slate-800/80 text-slate-300 border-white/12',
  },
};

export const CATEGORY_LABELS: Record<PartCategory, string> = {
  BLADE: '標準旋刃 Blade',
  UX_EXPAND_BLADE: 'UX Expand 一體旋刃',
  CX_LOCK_CHIP: 'CX 鎖定晶片',
  CX_MAIN_BLADE: 'CX 主旋刃',
  CX_METAL_BLADE: 'CX 金屬刃',
  CX_OVER_BLADE: 'CX 超越刃',
  CX_ASSIST_BLADE: 'CX 輔助刃',
  RATCHET: '固鎖輪盤 Ratchet',
  BIT: '標準軸心 Bit',
  RATCHET_INTEGRATED_BIT: '輪盤整合軸 (Tr/Op)',
};

export const TOPOLOGY_LABELS: Record<
  HardwareTopology,
  { zh: string; slotsLabel: string; accent: string }
> = {
  UX_EXPAND_2_SLOT: {
    zh: 'UX Expand 一體 2格',
    slotsLabel: '2 SLOTS',
    accent: 'text-[#00D4FF] border-[#00D4FF]/40 bg-[#00D4FF]/10',
  },
  INTEGRATED_BIT_2_SLOT: {
    zh: '輪盤整合軸 2格',
    slotsLabel: '2 SLOTS',
    accent: 'text-[#00D4FF] border-[#00D4FF]/35 bg-[#00D4FF]/10',
  },
  STANDARD_3_SLOT: {
    zh: '標準 BX/UX 3格',
    slotsLabel: '3 SLOTS',
    accent: 'text-[#10B981] border-[#10B981]/35 bg-[#10B981]/10',
  },
  CX_STANDARD_4_SLOT: {
    zh: 'CX 客製 + 整合軸 4格',
    slotsLabel: '4 SLOTS',
    accent: 'text-[#FFB020] border-[#FFB020]/35 bg-[#FFB020]/10',
  },
  CX_STANDARD_5_SLOT: {
    zh: 'CX 客製 5格',
    slotsLabel: '5 SLOTS',
    accent: 'text-[#FFB020] border-[#FFB020]/40 bg-[#FFB020]/10',
  },
  CX_EXPAND_5_SLOT: {
    zh: 'CX Expand + 整合軸 5格',
    slotsLabel: '5 SLOTS',
    accent: 'text-[#FFB020] border-[#FFB020]/45 bg-[#FFB020]/15',
  },
  CX_EXPAND_6_SLOT: {
    zh: '2026 CX Expand 6格',
    slotsLabel: '6 SLOTS',
    accent: 'text-[#FFB020] border-[#FFB020]/50 bg-[#FFB020]/15',
  },
  UNKNOWN: {
    zh: '待補齊 / 未完成',
    slotsLabel: 'INCOMPLETE',
    accent: 'text-[#8B97A8] border-white/10 bg-white/5',
  },
};

export const BEY_TYPE_LABELS: Record<BeyType, { zh: string; short: string; color: string }> = {
  ATTACK: { zh: '攻擊型 ATK', short: 'ATK', color: '#00D4FF' },
  DEFENSE: { zh: '防禦型 DEF', short: 'DEF', color: '#10B981' },
  STAMINA: { zh: '持久型 STA', short: 'STA', color: '#FFB020' },
  BALANCE: { zh: '平衡型 BAL', short: 'BAL', color: '#FF3B5C' },
};

export const SPIN_LABELS: Record<SpinDirection, string> = {
  RIGHT: '右迴轉 R',
  LEFT: '左迴轉 L',
  OMNI: '左右雙向',
};

const UNSET_COMBO_LABELS: Record<AppLocale, string> = {
  'zh-HK': '未配置',
  'zh-TW': '未配置',
  'zh-CN': '未配置',
  en: 'Not set',
  ja: '未設定',
  th: 'ยังไม่ตั้งค่า',
};

export function formatPartName(
  part: PartDefinition,
  locale: AppLocale = 'zh-HK',
): string {
  return getLocalizedPartName(part, locale);
}

export function formatPartShortName(
  part: PartDefinition,
  locale: AppLocale = 'zh-HK',
): string {
  const localized = getLocalizedPartName(part, locale);
  const code = part.aliases.shortCodes[0];
  if (
    part.category === 'RATCHET' ||
    part.category === 'BIT' ||
    part.category === 'RATCHET_INTEGRATED_BIT'
  ) {
    return code ? `${code} (${localized})` : localized;
  }
  const sku = part.aliases.productCodes[0];
  return sku ? `${sku} ${localized}` : localized;
}

const DISPLAY_CATEGORY_ORDER: Record<PartCategory, number> = {
  CX_LOCK_CHIP: 0,
  BLADE: 1,
  UX_EXPAND_BLADE: 1,
  CX_MAIN_BLADE: 1,
  CX_METAL_BLADE: 2,
  CX_OVER_BLADE: 3,
  CX_ASSIST_BLADE: 4,
  RATCHET: 5,
  BIT: 6,
  RATCHET_INTEGRATED_BIT: 6,
};

export function formatComboDisplay(
  partIds: readonly string[],
  locale: AppLocale = 'zh-HK',
): string {
  const parts = partIds
    .map((id) => PART_BY_ID.get(id))
    .filter((p): p is PartDefinition => Boolean(p))
    .sort((a, b) => (DISPLAY_CATEGORY_ORDER[a.category] ?? 9) - (DISPLAY_CATEGORY_ORDER[b.category] ?? 9));
  if (parts.length === 0) return UNSET_COMBO_LABELS[locale] ?? '未配置';
  const names = parts.map((p) => {
    if (
      p.category === 'RATCHET' ||
      p.category === 'BIT' ||
      p.category === 'RATCHET_INTEGRATED_BIT'
    ) {
      return p.aliases.shortCodes[0] ?? p.aliases.en;
    }
    if (p.category === 'CX_ASSIST_BLADE') {
      return p.aliases.shortCodes[0] ?? getLocalizedPartName(p, locale);
    }
    return getLocalizedPartName(p, locale);
  });
  return names.join(' ');
}

export function resolveSignatureToParts(canonicalSignature: string): PartDefinition[] {
  return canonicalSignature
    .split('+')
    .map((mold) => PART_BY_MOLD.get(mold))
    .filter((p): p is PartDefinition => Boolean(p));
}

export function formatSignatureDisplay(
  canonicalSignature: string,
  locale: AppLocale = 'zh-HK',
): string {
  const parts = resolveSignatureToParts(canonicalSignature);
  if (parts.length === 0) return canonicalSignature;
  return formatComboDisplay(
    parts.map((p) => p.id),
    locale,
  );
}

export function getSlotLabelLocalized(slot: HardwareSlot, locale: AppLocale = 'zh-HK'): string {
  const cnMap: Record<HardwareSlot, string> = {
    LOCK_CHIP: '锁定晶片',
    BLADE_BODY: '旋刃主体',
    MAIN_BLADE: '主旋刃',
    METAL_BLADE: '金属刃',
    OVER_BLADE: '超越刃',
    ASSIST_BLADE: '辅助刃',
    RATCHET: '固锁轮盘',
    BIT: '轴心',
  };
  if (locale === 'zh-CN') return cnMap[slot] ?? SLOT_LABELS[slot].zh;
  if (locale === 'en' || locale === 'ja' || locale === 'th') return SLOT_LABELS[slot].en;
  return SLOT_LABELS[slot].zh;
}

export function getTopologyLabelLocalized(
  topology: HardwareTopology,
  locale: AppLocale = 'zh-HK',
): string {
  if (locale === 'zh-CN') {
    const cn: Record<HardwareTopology, string> = {
      UX_EXPAND_2_SLOT: 'UX Expand 一体 2格',
      INTEGRATED_BIT_2_SLOT: '轮盘整合轴 2格',
      STANDARD_3_SLOT: '标准 BX/UX 3格',
      CX_STANDARD_4_SLOT: 'CX 客制 + 整合轴 4格',
      CX_STANDARD_5_SLOT: 'CX 客制 5格',
      CX_EXPAND_5_SLOT: 'CX Expand + 整合轴 5格',
      CX_EXPAND_6_SLOT: '2026 CX Expand 6格',
      UNKNOWN: '待补齐 / 未完成',
    };
    return cn[topology];
  }
  if (locale === 'en' || locale === 'ja' || locale === 'th') {
    const enMap: Record<HardwareTopology, string> = {
      UX_EXPAND_2_SLOT: 'UX Expand Integrated (2 Slots)',
      INTEGRATED_BIT_2_SLOT: 'Integrated Bit (2 Slots)',
      STANDARD_3_SLOT: 'Standard BX/UX (3 Slots)',
      CX_STANDARD_4_SLOT: 'CX + Integrated Bit (4 Slots)',
      CX_STANDARD_5_SLOT: 'CX Custom (5 Slots)',
      CX_EXPAND_5_SLOT: 'CX Expand + Int. Bit (5 Slots)',
      CX_EXPAND_6_SLOT: '2026 CX Expand (6 Slots)',
      UNKNOWN: 'Incomplete',
    };
    return enMap[topology];
  }
  return TOPOLOGY_LABELS[topology].zh;
}

export function translateValidationIssue(
  issue: ValidationIssue,
  locale: AppLocale = 'zh-HK',
): string {
  const slotText = issue.slot ? `${getSlotLabelLocalized(issue.slot, locale)} (${issue.slot})` : issue.message;
  if (locale === 'zh-CN') {
    switch (issue.code) {
      case 'UX_EXPAND_RATCHET_CONFLICT':
        return '官方互斥规则：UX Expand 旋刃已内置固锁结构，禁止额外安装独立固锁轮盘 (Ratchet)。';
      case 'UX_EXPAND_INTEGRATED_BIT_CONFLICT':
        return '官方互斥规则：UX Expand 旋刃禁止搭配轮盘整合轴 (Tr / Op)，仅可安装标准轴心 (Bit)。';
      case 'CLOCK_MIRAGE_NON_SIMPLE_RATCHET':
        return '官方互斥规则：UX-16 钟表幻影 (Clock Mirage) 仅允许使用简易型固锁轮盘 (4-55 / 9-65 / 3-85 / M-65 / M-85)。';
      case 'PAIRWISE_EXCLUSION_VIOLATION':
        return `官方配对禁用：${issue.message}`;
      case 'DUPLICATE_MOLD_IN_3ON3':
        return `3on3 跨陀螺重复件违规（相同模具不可重复使用）：${issue.message}`;
      case 'MISSING_CORE_CAPABILITY':
      case 'MISSING_REQUIRED_SLOT':
        return `尚缺必要槽位：${slotText}`;
      case 'UNREQUESTED_SLOT_PART':
        return `架构不兼容零件：${issue.message}`;
      default:
        return issue.message;
    }
  }
  if (locale === 'en' || locale === 'ja' || locale === 'th') {
    switch (issue.code) {
      case 'UX_EXPAND_RATCHET_CONFLICT':
        return 'Official exclusion: UX Expand integrated blades cannot use a standalone Ratchet.';
      case 'UX_EXPAND_INTEGRATED_BIT_CONFLICT':
        return 'Official exclusion: UX Expand blades cannot pair with a Ratchet-Integrated Bit (use standard Bit).';
      case 'CLOCK_MIRAGE_NON_SIMPLE_RATCHET':
        return 'Official exclusion: UX-16 Clock Mirage only permits simple ratchets (4-55 / 9-65 / 3-85 / M-65 / M-85).';
      case 'PAIRWISE_EXCLUSION_VIOLATION':
        return `Pairwise exclusion: ${issue.message}`;
      case 'DUPLICATE_MOLD_IN_3ON3':
        return `Duplicate mold across 3on3 slots: ${issue.message}`;
      case 'MISSING_CORE_CAPABILITY':
      case 'MISSING_REQUIRED_SLOT':
        return `Missing required slot: ${slotText}`;
      case 'UNREQUESTED_SLOT_PART':
        return `Incompatible part for topology: ${issue.message}`;
      default:
        return issue.message;
    }
  }
  if (locale === 'zh-TW') {
    switch (issue.code) {
      case 'UX_EXPAND_RATCHET_CONFLICT':
        return '官方互斥規則：UX Expand 旋刃已內建固鎖結構，禁止額外安裝獨立固鎖輪盤 (Ratchet)。';
      case 'UX_EXPAND_INTEGRATED_BIT_CONFLICT':
        return '官方互斥規則：UX Expand 旋刃禁止搭配輪盤整合軸 (Tr / Op)，僅可安裝標準軸心 (Bit)。';
      case 'CLOCK_MIRAGE_NON_SIMPLE_RATCHET':
        return '官方互斥規則：UX-16 時鐘幻影 (Clock Mirage) 僅允許使用簡易型固鎖輪盤 (4-55 / 9-65 / 3-85 / M-65 / M-85)。';
      case 'PAIRWISE_EXCLUSION_VIOLATION':
        return `官方配對禁用：${issue.message}`;
      case 'DUPLICATE_MOLD_IN_3ON3':
        return `3on3 跨陀螺重複件違規（相同模具不可重複使用）：${issue.message}`;
      case 'MISSING_CORE_CAPABILITY':
      case 'MISSING_REQUIRED_SLOT':
        return `尚缺必要槽位：${slotText}`;
      case 'UNREQUESTED_SLOT_PART':
        return `架構不相容零件：${issue.message}`;
      default:
        return issue.message;
    }
  }
  switch (issue.code) {
    case 'UX_EXPAND_RATCHET_CONFLICT':
      return '官方互斥規則：UX Expand 旋刃已內置固鎖結構，禁止額外安裝獨立固鎖輪盤 (Ratchet)。';
    case 'UX_EXPAND_INTEGRATED_BIT_CONFLICT':
      return '官方互斥規則：UX Expand 旋刃禁止搭配輪盤整合軸 (Tr / Op)，僅可安裝標準軸心 (Bit)。';
    case 'CLOCK_MIRAGE_NON_SIMPLE_RATCHET':
      return '官方互斥規則：UX-16 鐘錶幻影 (Clock Mirage) 僅允許使用簡易型固鎖輪盤 (4-55 / 9-65 / 3-85 / M-65 / M-85)。';
    case 'PAIRWISE_EXCLUSION_VIOLATION':
      return `官方配對禁用：${issue.message}`;
    case 'DUPLICATE_MOLD_IN_3ON3':
      return `3on3 跨陀螺重複件違規（相同模具不可重複使用）：${issue.message}`;
    case 'MISSING_CORE_CAPABILITY':
    case 'MISSING_REQUIRED_SLOT':
      return `尚欠必要槽位：${slotText}`;
    case 'UNREQUESTED_SLOT_PART':
      return `架構不相容零件：${issue.message}`;
    default:
      return issue.message;
  }
}
