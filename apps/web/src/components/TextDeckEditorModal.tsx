import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookmarkSimple,
  CheckCircle,
  Lightning,
  MagnifyingGlass,
  Sparkle,
  Star,
  Trash,
  WarningCircle,
  X,
} from '@phosphor-icons/react';
import type {
  BeyComboInput,
  HardwareSlot,
  PartCategory,
  PartDefinition,
} from '@beyblade-x/domain';
import { api } from '../lib/api.ts';
import { useAuth } from '../lib/auth.tsx';
import { useI18n, type AppLocale } from '../lib/i18n.tsx';
import type { PartSynergyRecommendation, SavedLoadout } from '../lib/types.ts';
import {
  getDefaultLoadoutId,
  getPartAssetUrls,
  getPreferredVariantIndex,
  setPreferredVariantIndex,
} from '../lib/partAssets.ts';
import { ComboThumbStrip, PartThumbnail } from './PartThumbnail.tsx';
import {
  BEY_TYPE_LABELS,
  LINE_LABELS,
  OFFICIAL_PARTS_CATALOG,
  PART_BY_ID,
  PART_SEARCH_INDEX,
  SLOT_LABELS,
  SPIN_LABELS,
  TOPOLOGY_LABELS,
  formatComboDisplay,
  formatPartName,
  getSlotLabelLocalized,
  getTopologyLabelLocalized,
  translateValidationIssue,
  validateCombo,
  validateDeck3on3,
} from '../lib/partsHelpers.ts';

type LineMode = 'BX' | 'UX' | 'CX' | 'UX_EXPAND';

export interface TextDeckEditorSavePayload {
  slots: [BeyComboInput, BeyComboInput, BeyComboInput];
  name?: string;
  notes?: string;
  isPublic?: boolean;
}

export interface TextDeckEditorModalProps {
  open: boolean;
  title: string;
  subtitle?: string;
  phaseBadge?: string;
  initialSlots?: readonly [BeyComboInput, BeyComboInput, BeyComboInput] | null;
  showLoadoutMetadata?: boolean;
  initialLoadoutName?: string;
  initialLoadoutNotes?: string;
  initialIsPublic?: boolean;
  confirmLabel?: string;
  onClose: () => void;
  onSave: (payload: TextDeckEditorSavePayload) => Promise<void> | void;
}

interface PresetDeck {
  id: string;
  label: string;
  desc: string;
  slots: [string[], string[], string[]];
}

const PRESET_DECKS: readonly PresetDeck[] = [
  {
    id: 'hk-meta-2026',
    label: '2026 主力標準 3on3',
    desc: '榮耀戰神 E · 巫師幻杖 9-60 B · 烈鯊鱗刃 Tr',
    slots: [
      ['ux20-glory-valkyrie', 'bit-e'],
      ['ux03-wizard-rod', 'ratchet-9-60', 'bit-b'],
      ['ux14-shark-scale', 'bit-tr'],
    ],
  },
  {
    id: 'cx-hybrid-2026',
    label: 'CX 客製混編 3on3',
    desc: 'CX 帝皇爆裂 5格 · 鳳凰飛翼 3-60 LR · 榮耀戰神 E',
    slots: [
      ['cx-chip-emperor', 'cx-main-blast', 'cx-assist-wheel', 'ratchet-9-60', 'bit-h'],
      ['bx23-phoenix-wing', 'ratchet-3-60', 'bit-lr'],
      ['ux20-glory-valkyrie', 'bit-e'],
    ],
  },
  {
    id: 'cx-expand-2026',
    label: 'CX Expand 6格強攻',
    desc: 'CX-13 6格閃擊 · 巫師幻杖 9-60 B · 鳳凰飛翼 1-60 R',
    slots: [
      [
        'cx-chip-valkyrie',
        'cx13-metal-blitz',
        'cx13-over-break',
        'cx-assist-slash',
        'ratchet-5-60',
        'bit-f',
      ],
      ['ux03-wizard-rod', 'ratchet-9-60', 'bit-b'],
      ['bx23-phoenix-wing', 'ratchet-1-60', 'bit-r'],
    ],
  },
];

interface SlotFieldSpec {
  key: string;
  label: string;
  slot: HardwareSlot;
  categories: PartCategory[];
  optional?: boolean;
  lineFilter?: 'BX' | 'UX';
}

function inferLineModeFromPartIds(partIds: readonly string[]): LineMode {
  const parts = partIds
    .map((id) => PART_BY_ID.get(id))
    .filter((p): p is PartDefinition => Boolean(p));
  if (parts.some((p) => p.category === 'UX_EXPAND_BLADE' || p.line === 'UX_EXPAND')) {
    return 'UX_EXPAND';
  }
  if (
    parts.some(
      (p) =>
        p.line === 'CX' ||
        p.line === 'CX_EXPAND' ||
        p.category.startsWith('CX_'),
    )
  ) {
    return 'CX';
  }
  const blade = parts.find((p) => p.category === 'BLADE');
  if (blade?.line === 'UX') return 'UX';
  if (blade?.line === 'BX' || blade?.line === 'BX_EXPAND') return 'BX';
  return 'UX';
}

function getSlotSpecsForMode(
  mode: LineMode,
  partIds: readonly string[],
  locale: AppLocale = 'zh-HK',
): SlotFieldSpec[] {
  const parts = partIds
    .map((id) => PART_BY_ID.get(id))
    .filter((p): p is PartDefinition => Boolean(p));
  const hasIntegratedBit = parts.some((p) => p.category === 'RATCHET_INTEGRATED_BIT');
  const hasCxMetal = parts.some((p) => p.category === 'CX_METAL_BLADE');
  const isCN = locale === 'zh-CN';
  const isEN = locale === 'en' || locale === 'ja' || locale === 'th';

  if (mode === 'UX_EXPAND') {
    return [
      {
        key: 'UX_EXPAND_BLADE',
        label: isEN ? 'UX Expand Integrated Blade' : isCN ? 'UX Expand 一体旋刃 (内置固锁)' : 'UX Expand 一體旋刃 (內置固鎖)',
        slot: 'BLADE_BODY',
        categories: ['UX_EXPAND_BLADE'],
      },
      {
        key: 'BIT',
        label: isEN ? 'Standard Bit' : isCN ? '标准轴心 Bit' : '標準軸心 Bit',
        slot: 'BIT',
        categories: ['BIT'],
      },
    ];
  }

  if (mode === 'CX') {
    const specs: SlotFieldSpec[] = [
      {
        key: 'LOCK_CHIP',
        label: isEN ? 'CX Lock Chip' : isCN ? 'CX 锁定晶片 (Lock Chip)' : 'CX 鎖定晶片 (Lock Chip)',
        slot: 'LOCK_CHIP',
        categories: ['CX_LOCK_CHIP'],
      },
      {
        key: 'CX_CORE_BLADE',
        label: hasCxMetal
          ? isEN ? 'CX Expand Metal Blade' : isCN ? 'CX Expand 金属刃 (Metal Blade)' : 'CX Expand 金屬刃 (Metal Blade)'
          : isEN ? 'CX Main / Metal Blade' : isCN ? 'CX 主旋刃 / 金属刃' : 'CX 主旋刃 / 金屬刃',
        slot: hasCxMetal ? 'METAL_BLADE' : 'MAIN_BLADE',
        categories: ['CX_MAIN_BLADE', 'CX_METAL_BLADE'],
      },
    ];

    if (hasCxMetal) {
      specs.push({
        key: 'OVER_BLADE',
        label: isEN ? 'CX Over Blade (Required · 6-Slot)' : isCN ? 'CX 超越刃 (Over Blade · 6格必填)' : 'CX 超越刃 (Over Blade · 6格必填)',
        slot: 'OVER_BLADE',
        categories: ['CX_OVER_BLADE'],
      });
    } else {
      specs.push({
        key: 'OVER_BLADE_OPT',
        label: isEN ? 'CX Over Blade (Metal Blade only)' : isCN ? 'CX 超越刃 (Over Blade · 仅金属刃可选)' : 'CX 超越刃 (Over Blade · 僅金屬刃可選)',
        slot: 'OVER_BLADE',
        categories: ['CX_OVER_BLADE'],
        optional: true,
      });
    }

    specs.push({
      key: 'ASSIST_BLADE',
      label: isEN ? 'CX Assist Blade' : isCN ? 'CX 辅助刃 (Assist Blade)' : 'CX 輔助刃 (Assist Blade)',
      slot: 'ASSIST_BLADE',
      categories: ['CX_ASSIST_BLADE'],
    });

    if (!hasIntegratedBit) {
      specs.push({
        key: 'RATCHET',
        label: isEN ? 'Ratchet' : isCN ? '固锁轮盘 (Ratchet)' : '固鎖輪盤 (Ratchet)',
        slot: 'RATCHET',
        categories: ['RATCHET'],
      });
    }

    specs.push({
      key: 'BIT',
      label: hasIntegratedBit
        ? isEN ? 'Ratchet-Integrated Bit' : isCN ? '轮盘整合轴 (Ratchet-Integrated Bit)' : '輪盤整合軸 (Ratchet-Integrated Bit)'
        : isEN ? 'Bit / Integrated Bit' : isCN ? '轴心 (Bit / 整合轴)' : '軸心 (Bit / 整合軸)',
      slot: 'BIT',
      categories: ['BIT', 'RATCHET_INTEGRATED_BIT'],
    });

    return specs;
  }

  // BX or UX standard blade
  const specs: SlotFieldSpec[] = [
    {
      key: 'BLADE',
      label: isEN
        ? `${mode} Blade`
        : isCN
          ? `${mode} 旋刃主体 (Blade)`
          : `${mode} 旋刃主體 (Blade)`,
      slot: 'BLADE_BODY',
      categories: ['BLADE'],
      lineFilter: mode,
    },
  ];

  if (!hasIntegratedBit) {
    specs.push({
      key: 'RATCHET',
      label: isEN ? 'Ratchet' : isCN ? '固锁轮盘 (Ratchet)' : '固鎖輪盤 (Ratchet)',
      slot: 'RATCHET',
      categories: ['RATCHET'],
    });
  }

  specs.push({
    key: 'BIT',
    label: hasIntegratedBit
      ? isEN ? 'Ratchet-Integrated Bit (2-Slot)' : isCN ? '轮盘整合轴 (2格免装轮盘)' : '輪盤整合軸 (2格免裝輪盤)'
      : isEN ? 'Bit / Integrated Bit (Tr·Op)' : isCN ? '轴心 (Bit / 轮盘整合轴 Tr·Op)' : '軸心 (Bit / 輪盤整合軸 Tr·Op)',
    slot: 'BIT',
    categories: ['BIT', 'RATCHET_INTEGRATED_BIT'],
  });

  return specs;
}

function getSelectedPartForField(
  partIds: readonly string[],
  spec: SlotFieldSpec,
): PartDefinition | null {
  for (const id of partIds) {
    const part = PART_BY_ID.get(id);
    if (part && spec.categories.includes(part.category)) {
      return part;
    }
  }
  return null;
}

function replacePartForField(
  currentPartIds: readonly string[],
  spec: SlotFieldSpec,
  nextPart: PartDefinition | null,
): string[] {
  // Remove any existing part belonging to the same category group
  let filtered = currentPartIds.filter((id) => {
    const p = PART_BY_ID.get(id);
    if (!p) return false;
    return !spec.categories.includes(p.category);
  });

  if (nextPart) {
    // Handle polymorphic constraints seamlessly when switching parts
    if (nextPart.category === 'RATCHET_INTEGRATED_BIT') {
      // Remove standalone RATCHET when picking integrated bit
      filtered = filtered.filter((id) => PART_BY_ID.get(id)?.category !== 'RATCHET');
    } else if (nextPart.category === 'UX_EXPAND_BLADE') {
      // Remove standalone RATCHET and RATCHET_INTEGRATED_BIT
      filtered = filtered.filter((id) => {
        const cat = PART_BY_ID.get(id)?.category;
        return cat !== 'RATCHET' && cat !== 'RATCHET_INTEGRATED_BIT';
      });
    } else if (nextPart.category === 'CX_MAIN_BLADE') {
      // Standard CX main blade does not take OVER_BLADE
      filtered = filtered.filter((id) => PART_BY_ID.get(id)?.category !== 'CX_OVER_BLADE');
    } else if (nextPart.category === 'CX_OVER_BLADE') {
      // Keep only if user is building CX
    }
    filtered.push(nextPart.id);
  }

  return filtered;
}

function filterPartsForLineSwitch(partIds: readonly string[], targetMode: LineMode): string[] {
  const parts = partIds
    .map((id) => PART_BY_ID.get(id))
    .filter((p): p is PartDefinition => Boolean(p));

  if (targetMode === 'UX_EXPAND') {
    return parts
      .filter((p) => p.category === 'UX_EXPAND_BLADE' || p.category === 'BIT')
      .map((p) => p.id);
  }
  if (targetMode === 'CX') {
    return parts
      .filter(
        (p) =>
          p.category.startsWith('CX_') ||
          p.category === 'RATCHET' ||
          p.category === 'BIT' ||
          p.category === 'RATCHET_INTEGRATED_BIT',
      )
      .map((p) => p.id);
  }
  // BX or UX
  return parts
    .filter((p) => {
      if (p.category === 'BLADE') {
        if (targetMode === 'BX') return p.line === 'BX' || p.line === 'BX_EXPAND';
        return p.line === 'UX';
      }
      return (
        p.category === 'RATCHET' ||
        p.category === 'BIT' ||
        p.category === 'RATCHET_INTEGRATED_BIT'
      );
    })
    .map((p) => p.id);
}

function applyQuickPartToBey(
  currentPartIds: readonly string[],
  currentMode: LineMode,
  part: PartDefinition,
): { nextPartIds: string[]; nextMode: LineMode } {
  let nextMode: LineMode = currentMode;
  let filtered = [...currentPartIds];

  if (part.category === 'UX_EXPAND_BLADE') {
    nextMode = 'UX_EXPAND';
    filtered = filtered.filter((id) => PART_BY_ID.get(id)?.category === 'BIT');
    filtered.push(part.id);
    return { nextPartIds: filtered, nextMode };
  }

  if (part.category.startsWith('CX_')) {
    nextMode = 'CX';
    filtered = filtered.filter((id) => {
      const cat = PART_BY_ID.get(id)?.category;
      if (!cat) return false;
      if (cat === 'BLADE' || cat === 'UX_EXPAND_BLADE') return false;
      if (part.category === 'CX_MAIN_BLADE') {
        return cat !== 'CX_MAIN_BLADE' && cat !== 'CX_METAL_BLADE' && cat !== 'CX_OVER_BLADE';
      }
      if (part.category === 'CX_METAL_BLADE') {
        return cat !== 'CX_MAIN_BLADE' && cat !== 'CX_METAL_BLADE';
      }
      if (part.category === 'CX_OVER_BLADE') {
        return cat !== 'CX_OVER_BLADE' && cat !== 'CX_MAIN_BLADE';
      }
      return cat !== part.category;
    });
    filtered.push(part.id);
    return { nextPartIds: filtered, nextMode };
  }

  if (part.category === 'BLADE') {
    nextMode = part.line === 'UX' ? 'UX' : 'BX';
    filtered = filtered.filter((id) => {
      const cat = PART_BY_ID.get(id)?.category;
      if (!cat) return false;
      return cat === 'RATCHET' || cat === 'BIT' || cat === 'RATCHET_INTEGRATED_BIT';
    });
    filtered.push(part.id);
    return { nextPartIds: filtered, nextMode };
  }

  if (part.category === 'RATCHET') {
    if (nextMode === 'UX_EXPAND') {
      nextMode = 'UX';
      filtered = filtered.filter((id) => PART_BY_ID.get(id)?.category !== 'UX_EXPAND_BLADE');
    }
    filtered = filtered.filter((id) => {
      const cat = PART_BY_ID.get(id)?.category;
      return cat !== 'RATCHET' && cat !== 'RATCHET_INTEGRATED_BIT';
    });
    filtered.push(part.id);
    return { nextPartIds: filtered, nextMode };
  }

  if (part.category === 'RATCHET_INTEGRATED_BIT') {
    if (nextMode === 'UX_EXPAND') {
      nextMode = 'UX';
      filtered = filtered.filter((id) => PART_BY_ID.get(id)?.category !== 'UX_EXPAND_BLADE');
    }
    filtered = filtered.filter((id) => {
      const cat = PART_BY_ID.get(id)?.category;
      return cat !== 'RATCHET' && cat !== 'BIT' && cat !== 'RATCHET_INTEGRATED_BIT';
    });
    filtered.push(part.id);
    return { nextPartIds: filtered, nextMode };
  }

  // Standard BIT
  filtered = filtered.filter((id) => {
    const cat = PART_BY_ID.get(id)?.category;
    return cat !== 'BIT' && cat !== 'RATCHET_INTEGRATED_BIT';
  });
  filtered.push(part.id);
  return { nextPartIds: filtered, nextMode };
}

function getCategorySlotTag(category: PartCategory, locale: AppLocale): string {
  const isCN = locale === 'zh-CN';
  const isEN = locale === 'en' || locale === 'ja' || locale === 'th';
  switch (category) {
    case 'BLADE':
      return isEN ? 'Blade' : '旋刃';
    case 'UX_EXPAND_BLADE':
      return isEN ? 'UX-E 2-Slot' : isCN ? '一体旋刃' : '一體旋刃';
    case 'CX_LOCK_CHIP':
      return isEN ? 'CX Chip' : isCN ? 'CX 晶片' : 'CX 晶片';
    case 'CX_MAIN_BLADE':
      return isEN ? 'CX Main' : 'CX 主刃';
    case 'CX_METAL_BLADE':
      return isEN ? 'CX Metal' : isCN ? 'CX 金属刃' : 'CX 金屬刃';
    case 'CX_OVER_BLADE':
      return isEN ? 'CX Over' : 'CX 超越刃';
    case 'CX_ASSIST_BLADE':
      return isEN ? 'CX Assist' : isCN ? 'CX 副刃' : 'CX 輔助刃';
    case 'RATCHET':
      return isEN ? 'Ratchet' : isCN ? '核轮/固锁' : '固鎖輪盤';
    case 'BIT':
      return isEN ? 'Bit' : isCN ? '轴心' : '軸心';
    case 'RATCHET_INTEGRATED_BIT':
      return isEN ? 'Int. Bit' : isCN ? '整合轴' : '整合軸';
  }
}

interface PartSearchFieldProps {
  spec: SlotFieldSpec;
  locale: AppLocale;
  selectedPart: PartDefinition | null;
  usedMoldsInOtherSlots: ReadonlyMap<string, number>;
  variantRev: number;
  onSelectColorway: (moldId: string, variantIdx: number) => void;
  onSelect: (part: PartDefinition | null) => void;
}

function PartSearchField({
  spec,
  locale,
  selectedPart,
  usedMoldsInOtherSlots,
  variantRev,
  onSelectColorway,
  onSelect,
}: PartSearchFieldProps) {
  const isCN = locale === 'zh-CN';
  const isEN = locale === 'en' || locale === 'ja' || locale === 'th';
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const candidates = useMemo(() => {
    const baseHits = query.trim()
      ? PART_SEARCH_INDEX.search(query, {
          categories: spec.categories,
          limit: 40,
        }).map((h) => h.part)
      : OFFICIAL_PARTS_CATALOG.filter((p) => spec.categories.includes(p.category));

    // When in BX/UX blade field and no query typed, prioritize matching line first while still allowing search across all blades
    const lineFiltered =
      spec.lineFilter && !query.trim()
        ? baseHits.filter((p) =>
            spec.lineFilter === 'BX'
              ? p.line === 'BX' || p.line === 'BX_EXPAND'
              : p.line === 'UX',
          )
        : baseHits;

    const list = lineFiltered.length > 0 ? lineFiltered : baseHits;

    // Deduplicate by canonicalMoldId in quick view unless query is specific, keeping primary first
    const seen = new Set<string>();
    const deduped: PartDefinition[] = [];
    for (const part of list) {
      if (!query.trim() && seen.has(part.canonicalMoldId)) continue;
      seen.add(part.canonicalMoldId);
      deduped.push(part);
      if (deduped.length >= 40) break;
    }
    return deduped;
  }, [query, spec]);

  const selectedTypeInfo = selectedPart ? BEY_TYPE_LABELS[selectedPart.beyType] : null;
  const selectedLineInfo = selectedPart ? LINE_LABELS[selectedPart.line] : null;
  const selectedAssets = selectedPart ? getPartAssetUrls(selectedPart) : { primary: null, variants: [] };
  const activeVariantIdx = selectedPart ? getPreferredVariantIndex(selectedPart.canonicalMoldId) : 0;

  return (
    <div ref={containerRef} className="relative">
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="text-[11px] font-semibold text-[#A6B4C8]">{spec.label}</span>
        {selectedPart && (
          <button
            type="button"
            onClick={() => {
              onSelect(null);
              setQuery('');
            }}
            className="inline-flex items-center gap-0.5 text-[10px] text-[#8B97A8] hover:text-[#FF3B5C]"
          >
            <Trash size={11} />
            <span>{isEN ? 'Clear' : '清除'}</span>
          </button>
        )}
      </div>

      {selectedPart && !open ? (
        <div className="rounded-xl border border-[#00D4FF]/35 bg-[#090E17] transition hover:border-[#00D4FF]">
          <button
            type="button"
            onClick={() => {
              setOpen(true);
              setQuery('');
            }}
            className="flex w-full items-center justify-between gap-2.5 px-2.5 py-2 text-left"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <PartThumbnail part={selectedPart} size="md" variantRev={variantRev} />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  {selectedTypeInfo && (
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: selectedTypeInfo.color }}
                      title={selectedTypeInfo.zh}
                    />
                  )}
                  <span className="truncate text-xs font-bold text-[#F4F7FA]">
                    {formatPartName(selectedPart, locale)}
                  </span>
                  {selectedPart.isCollab && (
                    <span className="shrink-0 rounded bg-fuchsia-500/20 px-1 py-0.5 text-[9px] font-bold text-fuchsia-300">
                      {isEN ? 'COLLAB' : isCN ? '联名' : '聯名'}
                    </span>
                  )}
                </div>
                <div className="truncate text-[10px] text-[#8B97A8]">{selectedPart.aliases.en}</div>
                <div className="mt-0.5 flex flex-wrap items-center gap-1.5 font-mono-num text-[10px] text-[#6E7E94]">
                  {selectedPart.aliases.shortCodes?.[0] && (
                    <span className="text-[#00D4FF]">{selectedPart.aliases.shortCodes[0]}</span>
                  )}
                  {selectedPart.aliases.productCodes?.[0] && (
                    <span>{selectedPart.aliases.productCodes[0]}</span>
                  )}
                  <span>{isEN ? selectedPart.spinDirection : SPIN_LABELS[selectedPart.spinDirection]}</span>
                </div>
              </div>
            </div>

            <div className="flex shrink-0 flex-col items-end gap-1">
              {selectedLineInfo && (
                <span
                  className={`rounded border px-1.5 py-0.5 font-mono-num text-[10px] font-bold ${selectedLineInfo.badgeClass}`}
                >
                  {selectedLineInfo.short}
                </span>
              )}
              <span className="text-[10px] text-[#00D4FF]">{isEN ? 'Change' : isCN ? '更换' : '更換'}</span>
            </div>
          </button>

          {selectedAssets.variants.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5 border-t border-white/8 px-2.5 py-1.5">
              <span className="text-[10px] font-medium text-[#6E7E94]">
                {isEN ? 'Colorway:' : isCN ? '涂装:' : '配色:'}
              </span>
              {selectedAssets.variants.map((url, vIdx) => {
                const isActive =
                  (activeVariantIdx < selectedAssets.variants.length ? activeVariantIdx : 0) === vIdx;
                return (
                  <button
                    key={url}
                    type="button"
                    data-testid={`colorway-swatch-${spec.key}-${vIdx}`}
                    onClick={() => onSelectColorway(selectedPart.canonicalMoldId, vIdx)}
                    aria-label={`Colorway ${vIdx + 1}`}
                    className={`h-7 w-7 overflow-hidden rounded-lg border bg-[#05070B] p-0.5 transition ${
                      isActive
                        ? 'border-[#00D4FF] ring-1 ring-[#00D4FF]/60 scale-105'
                        : 'border-white/12 opacity-75 hover:opacity-100 hover:border-white/30'
                    }`}
                  >
                    <img
                      src={url}
                      alt={`${selectedPart.aliases.en} #${vIdx + 1}`}
                      loading="lazy"
                      className="h-full w-full object-contain"
                    />
                  </button>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="relative">
          <MagnifyingGlass
            size={14}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#6E7E94]"
          />
          <input
            type="text"
            value={query}
            onFocus={() => setOpen(true)}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
            }}
            placeholder={
              selectedPart
                ? isEN
                  ? `Search replacement for ${formatPartName(selectedPart, locale)}...`
                  : isCN
                    ? `搜索替换 ${formatPartName(selectedPart, locale)}...`
                    : `搜尋替換 ${formatPartName(selectedPart, locale)}...`
                : isEN
                  ? `Search ${getSlotLabelLocalized(spec.slot, locale)} (e.g. 1-60 / Wizard)...`
                  : isCN
                    ? `输入中/英文或简码搜索 ${getSlotLabelLocalized(spec.slot, locale)}（如 1-60 / 魔导神杖）`
                    : `輸入中/英文或簡碼搜尋 ${SLOT_LABELS[spec.slot].zh}（如 1-60 / Wizard / 神杖）`
            }
            className="w-full rounded-xl border border-white/14 bg-[#05070B] py-2 pl-8 pr-8 text-xs text-[#F4F7FA] placeholder:text-[#6E7E94] focus:border-[#00D4FF] focus:outline-none"
          />
          {open && (
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6E7E94] hover:text-white"
              aria-label={isEN ? 'Collapse list' : isCN ? '收起列表' : '收合清單'}
            >
              <X size={13} />
            </button>
          )}
        </div>
      )}

      {open && (
        <div className="absolute left-0 right-0 top-full z-30 mt-1 max-h-64 overflow-y-auto rounded-2xl border border-[#00D4FF]/35 bg-[#0B101A] p-1.5 shadow-[0_18px_48px_rgba(0,0,0,0.82)]">
          {candidates.length === 0 ? (
            <div className="px-3 py-4 text-center text-xs text-[#6E7E94]">
              {isEN
                ? `No matching ${getSlotLabelLocalized(spec.slot, locale)} for "${query}"`
                : isCN
                  ? `找不到符合「${query}」的 ${getSlotLabelLocalized(spec.slot, locale)} 零件`
                  : `找不到符合「${query}」的 ${SLOT_LABELS[spec.slot].zh} 零件`}
            </div>
          ) : (
            candidates.map((part) => {
              const typeInfo = BEY_TYPE_LABELS[part.beyType];
              const lineInfo = LINE_LABELS[part.line];
              const usedInSlot = usedMoldsInOtherSlots.get(part.canonicalMoldId);
              const isSelected = selectedPart?.id === part.id;
              return (
                <button
                  key={part.id}
                  type="button"
                  onClick={() => {
                    onSelect(part);
                    setOpen(false);
                    setQuery('');
                  }}
                  className={`flex w-full items-center justify-between gap-2 rounded-xl px-2 py-1.5 text-left transition ${
                    isSelected
                      ? 'bg-[#00D4FF]/16 text-[#00D4FF]'
                      : 'hover:bg-white/[0.06] text-[#F4F7FA]'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <PartThumbnail part={part} size="sm" variantRev={variantRev} />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: typeInfo.color }}
                        />
                        <span className="truncate text-xs font-bold">
                          {formatPartName(part, locale)}
                        </span>
                        {part.isCollab && (
                          <span className="shrink-0 rounded bg-fuchsia-500/20 px-1 py-0.5 text-[9px] font-bold text-fuchsia-300">
                            {isEN ? 'COLLAB' : isCN ? '联名' : '聯名'}
                          </span>
                        )}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 font-mono-num text-[10px] text-[#6E7E94]">
                        <span className="truncate text-[#8B97A8]">{part.aliases.en}</span>
                        {part.aliases.shortCodes?.[0] && (
                          <span className="text-[#00D4FF]">{part.aliases.shortCodes[0]}</span>
                        )}
                        {part.aliases.productCodes?.[0] && (
                          <span>{part.aliases.productCodes[0]}</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {usedInSlot !== undefined && (
                      <span className="rounded-full border border-[#FFB020]/45 bg-[#FFB020]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#FFB020]">
                        {isEN ? `#${usedInSlot}` : `#${usedInSlot} 已用`}
                      </span>
                    )}
                    <span
                      className={`rounded border px-1.5 py-0.5 font-mono-num text-[10px] font-bold ${lineInfo.badgeClass}`}
                    >
                      {lineInfo.short}
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}

const SYNERGY_CACHE = new Map<string, PartSynergyRecommendation[]>();

const LINE_MODE_BUTTONS: Array<{ id: LineMode; label: string; hint: string }> = [
  { id: 'BX', label: 'BX', hint: '標準 3 格' },
  { id: 'UX', label: 'UX', hint: '獨特 3 格' },
  { id: 'CX', label: 'CX', hint: '客製 5–6 格' },
  { id: 'UX_EXPAND', label: 'UX Expand', hint: '一體 2 格' },
];

export function TextDeckEditorModal({
  open,
  title,
  subtitle,
  phaseBadge,
  initialSlots,
  showLoadoutMetadata = false,
  initialLoadoutName = '',
  initialLoadoutNotes = '',
  initialIsPublic = true,
  confirmLabel,
  onClose,
  onSave,
}: TextDeckEditorModalProps) {
  const { user } = useAuth();
  const { locale, t } = useI18n();
  const isCN = locale === 'zh-CN';
  const isEN = locale === 'en' || locale === 'ja' || locale === 'th';
  const resolvedConfirmLabel = confirmLabel ?? (isEN ? 'Save 3on3 Deck' : isCN ? '保存 3on3 配置' : '儲存 3on3 配置');
  const savingRef = useRef(false);
  const [slotParts, setSlotParts] = useState<[string[], string[], string[]]>([
    ['ux20-glory-valkyrie', 'bit-e'],
    ['ux03-wizard-rod', 'ratchet-9-60', 'bit-b'],
    ['ux14-shark-scale', 'bit-tr'],
  ]);
  const [lineModes, setLineModes] = useState<[LineMode, LineMode, LineMode]>([
    'UX_EXPAND',
    'UX',
    'UX',
  ]);
  const [activeSlotIdx, setActiveSlotIdx] = useState<0 | 1 | 2>(0);
  const [loadoutName, setLoadoutName] = useState(initialLoadoutName);
  const [loadoutNotes, setLoadoutNotes] = useState(initialLoadoutNotes);
  const [isPublic, setIsPublic] = useState(initialIsPublic);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedGarage, setSavedGarage] = useState<SavedLoadout[]>([]);
  const [quickQuery, setQuickQuery] = useState('');
  const [quickOpen, setQuickOpen] = useState(false);
  const [quickToast, setQuickToast] = useState<string | null>(null);
  const [variantRev, setVariantRev] = useState(0);
  const [synergyRecs, setSynergyRecs] = useState<PartSynergyRecommendation[]>([]);
  const [synergyLoading, setSynergyLoading] = useState(false);
  const quickRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (quickRef.current && !quickRef.current.contains(e.target as Node)) {
        setQuickOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    if (!open || !user || showLoadoutMetadata) return;
    let cancelled = false;
    void api
      .listGarage()
      .then((res) => {
        if (cancelled) return;
        const prefId = getDefaultLoadoutId();
        const sorted = [...res.loadouts].sort((a, b) => {
          if (a.loadoutId === prefId) return -1;
          if (b.loadoutId === prefId) return 1;
          return 0;
        });
        setSavedGarage(sorted);
      })
      .catch(() => {
        if (!cancelled) setSavedGarage([]);
      });
    return () => {
      cancelled = true;
    };
  }, [open, user, showLoadoutMetadata]);

  const quickSearchHits = useMemo(() => {
    const q = quickQuery.trim();
    if (!q) return [];
    const hits = PART_SEARCH_INDEX.search(q, { limit: 30 });
    const seen = new Set<string>();
    const deduped: PartDefinition[] = [];
    for (const h of hits) {
      if (seen.has(h.part.canonicalMoldId)) continue;
      seen.add(h.part.canonicalMoldId);
      deduped.push(h.part);
      if (deduped.length >= 16) break;
    }
    return deduped;
  }, [quickQuery]);

  useEffect(() => {
    if (!open) return;
    const base: [string[], string[], string[]] = initialSlots
      ? [
          [...initialSlots[0].partIds],
          [...initialSlots[1].partIds],
          [...initialSlots[2].partIds],
        ]
      : [
          ['ux20-glory-valkyrie', 'bit-e'],
          ['ux03-wizard-rod', 'ratchet-9-60', 'bit-b'],
          ['ux14-shark-scale', 'bit-tr'],
        ];
    setSlotParts(base);
    setLineModes([
      inferLineModeFromPartIds(base[0]),
      inferLineModeFromPartIds(base[1]),
      inferLineModeFromPartIds(base[2]),
    ]);
    setLoadoutName(initialLoadoutName || (isEN ? 'My 3on3 Deck' : isCN ? '我的 3on3 竞技配置' : '我的 3on3 競技配置'));
    setLoadoutNotes(initialLoadoutNotes || '');
    setIsPublic(initialIsPublic);
    setActiveSlotIdx(0);
    setSaveError(null);
    setQuickQuery('');
    setQuickOpen(false);
    setQuickToast(null);
  }, [open, initialSlots, initialLoadoutName, initialLoadoutNotes, initialIsPublic]);

  const deckInput = useMemo(
    () => ({
      slots: [
        { partIds: slotParts[0] },
        { partIds: slotParts[1] },
        { partIds: slotParts[2] },
      ] as [BeyComboInput, BeyComboInput, BeyComboInput],
    }),
    [slotParts],
  );

  const deckValidation = useMemo(() => validateDeck3on3(deckInput), [deckInput]);
  const slotValidations = useMemo(
    () => [
      validateCombo({ partIds: slotParts[0] }),
      validateCombo({ partIds: slotParts[1] }),
      validateCombo({ partIds: slotParts[2] }),
    ],
    [slotParts],
  );

  const usedMoldsBySlot = useMemo(() => {
    return ([0, 1, 2] as const).map((idx) => {
      const m = new Map<string, number>();
      ([0, 1, 2] as const).forEach((otherIdx) => {
        if (otherIdx === idx) return;
        for (const id of slotParts[otherIdx]) {
          const part = PART_BY_ID.get(id);
          if (part) m.set(part.canonicalMoldId, otherIdx + 1);
        }
      });
      return m;
    });
  }, [slotParts]);

  const activeAnchorBlade = useMemo(() => {
    for (const id of slotParts[activeSlotIdx]) {
      const p = PART_BY_ID.get(id);
      if (
        p &&
        (p.category === 'BLADE' ||
          p.category === 'UX_EXPAND_BLADE' ||
          p.category === 'CX_MAIN_BLADE' ||
          p.category === 'CX_METAL_BLADE')
      ) {
        return p;
      }
    }
    return null;
  }, [slotParts, activeSlotIdx]);

  useEffect(() => {
    if (!open || !activeAnchorBlade) {
      setSynergyRecs([]);
      setSynergyLoading(false);
      return;
    }
    const anchorId = activeAnchorBlade.id;
    const cached = SYNERGY_CACHE.get(anchorId);
    if (cached) {
      setSynergyRecs(cached);
      setSynergyLoading(false);
      return;
    }
    let cancelled = false;
    setSynergyLoading(true);
    void api
      .getPartSynergy(anchorId)
      .then((res) => {
        if (cancelled) return;
        SYNERGY_CACHE.set(anchorId, res.recommendations);
        setSynergyRecs(res.recommendations);
      })
      .catch(() => {
        if (!cancelled) setSynergyRecs([]);
      })
      .finally(() => {
        if (!cancelled) setSynergyLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, activeAnchorBlade]);

  if (!open) return null;

  const applyGarageLoadout = (loadout: SavedLoadout) => {
    const next: [string[], string[], string[]] = [
      [...loadout.slots[0].partIds],
      [...loadout.slots[1].partIds],
      [...loadout.slots[2].partIds],
    ];
    setSlotParts(next);
    setLineModes([
      inferLineModeFromPartIds(next[0]),
      inferLineModeFromPartIds(next[1]),
      inferLineModeFromPartIds(next[2]),
    ]);
    setSaveError(null);
    setQuickToast(
      isEN
        ? `Applied "${loadout.name}" to all 3 slots!`
        : isCN
          ? `已一键套用「${loadout.name}」全部 3 只陀螺！`
          : `已一鍵套用「${loadout.name}」全部 3 隻陀螺！`,
    );
  };

  const handleQuickAddPart = (part: PartDefinition) => {
    const { nextPartIds, nextMode } = applyQuickPartToBey(
      slotParts[activeSlotIdx],
      lineModes[activeSlotIdx],
      part,
    );
    setLineModes((prev) => {
      const next: [LineMode, LineMode, LineMode] = [...prev] as [LineMode, LineMode, LineMode];
      next[activeSlotIdx] = nextMode;
      return next;
    });
    setSlotParts((prev) => {
      const next: [string[], string[], string[]] = [
        [...prev[0]],
        [...prev[1]],
        [...prev[2]],
      ];
      next[activeSlotIdx] = nextPartIds;
      return next;
    });
    setQuickQuery('');
    setQuickOpen(false);
    setSaveError(null);
    setQuickToast(
      isEN
        ? `Slotted into BEY #${activeSlotIdx + 1}: ${formatPartName(part, locale)}`
        : isCN
          ? `已装入 BEY #${activeSlotIdx + 1}：${formatPartName(part, locale)}`
          : `已裝入 BEY #${activeSlotIdx + 1}：${formatPartName(part, locale)}`,
    );
  };

  const handleSelectColorway = (moldId: string, variantIdx: number) => {
    setPreferredVariantIndex(moldId, variantIdx);
    setVariantRev((r) => r + 1);
  };

  const applyPreset = (preset: PresetDeck) => {
    const next: [string[], string[], string[]] = [
      [...preset.slots[0]],
      [...preset.slots[1]],
      [...preset.slots[2]],
    ];
    setSlotParts(next);
    setLineModes([
      inferLineModeFromPartIds(next[0]),
      inferLineModeFromPartIds(next[1]),
      inferLineModeFromPartIds(next[2]),
    ]);
    setSaveError(null);
  };

  const handleModeChange = (idx: 0 | 1 | 2, mode: LineMode) => {
    setLineModes((prev) => {
      const next: [LineMode, LineMode, LineMode] = [...prev] as [LineMode, LineMode, LineMode];
      next[idx] = mode;
      return next;
    });
    setSlotParts((prev) => {
      const next: [string[], string[], string[]] = [
        [...prev[0]],
        [...prev[1]],
        [...prev[2]],
      ];
      next[idx] = filterPartsForLineSwitch(prev[idx], mode);
      return next;
    });
  };

  const handleSelectPart = (idx: 0 | 1 | 2, spec: SlotFieldSpec, part: PartDefinition | null) => {
    setSlotParts((prev) => {
      const next: [string[], string[], string[]] = [
        [...prev[0]],
        [...prev[1]],
        [...prev[2]],
      ];
      next[idx] = replacePartForField(prev[idx], spec, part);
      return next;
    });
    setSaveError(null);
  };

  const handleConfirm = async () => {
    if (savingRef.current || saving) return;
    if (!deckValidation.valid) {
      setSaveError(
        isEN
          ? 'Please resolve all 3on3 validation issues before saving.'
          : isCN
            ? '请先修正所有 3on3 配置规则提示再保存。'
            : '請先修正所有 3on3 配置規則提示再儲存。',
      );
      return;
    }
    if (showLoadoutMetadata && !loadoutName.trim()) {
      setSaveError(
        isEN
          ? 'Please enter a name for this 3on3 deck.'
          : isCN
            ? '请输入此套 3on3 配置名称。'
            : '請輸入此套 3on3 配置名稱。',
      );
      return;
    }
    savingRef.current = true;
    setSaving(true);
    setSaveError(null);
    try {
      await onSave({
        slots: deckInput.slots,
        name: showLoadoutMetadata ? loadoutName.trim() : undefined,
        notes: showLoadoutMetadata ? loadoutNotes.trim() || undefined : undefined,
        isPublic: showLoadoutMetadata ? isPublic : undefined,
      });
      onClose();
    } catch (err) {
      setSaveError(
        err instanceof Error
          ? err.message
          : isEN
            ? 'Failed to save 3on3 deck'
            : isCN
              ? '保存 3on3 配置失败'
              : '儲存 3on3 配置失敗',
      );
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const activeMode = lineModes[activeSlotIdx];
  const activePartIds = slotParts[activeSlotIdx];
  const activeSpecs = getSlotSpecsForMode(activeMode, activePartIds, locale);
  const activeComboValidation = slotValidations[activeSlotIdx]!;
  const activeTopo = TOPOLOGY_LABELS[activeComboValidation.topology];

  return (
    <div
      className="safe-modal-backdrop fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/80 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="bezel-outer my-auto flex max-h-[calc(100dvh-var(--safe-top)-var(--safe-bottom)-1.5rem)] w-full max-w-3xl flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bezel-inner flex max-h-[calc(100dvh-var(--safe-top)-var(--safe-bottom)-2.25rem)] flex-col">
          {/* Header */}
          <div className="flex items-start justify-between gap-3 border-b border-white/10 px-5 py-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-lg font-extrabold text-[#F4F7FA]">{title}</h2>
                {phaseBadge && (
                  <span className="rounded-full border border-[#FFB020]/45 bg-[#FFB020]/14 px-2.5 py-0.5 text-[11px] font-bold text-[#FFB020]">
                    {phaseBadge}
                  </span>
                )}
              </div>
              {subtitle && <p className="mt-0.5 text-xs text-[#8B97A8]">{subtitle}</p>}
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="關閉配置編輯視窗"
              className="shrink-0 rounded-full border border-white/12 bg-[#05070B] p-1.5 text-[#A6B4C8] hover:text-white"
            >
              <X size={16} weight="bold" />
            </button>
          </div>

          {/* Body */}
          <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
            {/* 1-Tap Apply Saved Garage Decks (when registering / Phase 2 swap) */}
            {!showLoadoutMetadata && savedGarage.length > 0 && (
              <div
                data-testid="modal-saved-garage-strip"
                className="rounded-2xl border border-[#FFB020]/40 bg-gradient-to-r from-[#FFB020]/10 via-[#090F1A] to-[#05070B] p-3.5 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold text-[#FFB020]">
                    <Lightning size={14} weight="fill" />
                    <span>
                      {isEN
                        ? '1-Click Apply My Saved Garage Deck'
                        : isCN
                          ? '一键套用我的陀螺组（免手动填零件）'
                          : '一鍵套用我的陀螺組（免手動填零件）'}
                    </span>
                  </div>
                  <BookmarkSimple size={14} className="text-[#FFB020]/80" />
                </div>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {savedGarage.map((item, gIdx) => {
                    const isDefault =
                      (getDefaultLoadoutId() && getDefaultLoadoutId() === item.loadoutId) ||
                      (!getDefaultLoadoutId() && gIdx === 0);
                    return (
                      <button
                        key={item.loadoutId}
                        type="button"
                        data-testid={`modal-apply-garage-${gIdx}`}
                        onClick={() => applyGarageLoadout(item)}
                        className="flex flex-col gap-1.5 rounded-xl border border-white/12 bg-[#05070B]/90 px-3 py-2 text-left transition hover:border-[#FFB020] hover:bg-[#FFB020]/10"
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="truncate text-xs font-bold text-[#F4F7FA]">
                            {item.name}
                          </span>
                          {isDefault && (
                            <span className="inline-flex shrink-0 items-center gap-0.5 rounded-full bg-[#FFB020]/20 px-1.5 py-0.5 text-[9px] font-bold text-[#FFB020]">
                              <Star size={9} weight="fill" />
                              {isEN ? 'Main' : isCN ? '主力组' : '主力組'}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 overflow-hidden">
                          {item.slots.map((s, sIdx) => (
                            <ComboThumbStrip
                              key={sIdx}
                              partIds={s.partIds}
                              size="xs"
                              maxItems={3}
                              variantRev={variantRev}
                            />
                          ))}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Quick Presets Strip */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-white/8 bg-[#05070B] px-3.5 py-2.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#00D4FF]">
                <Sparkle size={14} weight="fill" />
                <span>{isEN ? 'Quick Presets:' : isCN ? '一键模板快速带入：' : '一鍵範本快速帶入：'}</span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {PRESET_DECKS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => applyPreset(preset)}
                    title={preset.desc}
                    className="rounded-full border border-[#00D4FF]/35 bg-[#00D4FF]/10 px-3 py-1 text-[11px] font-bold text-[#00D4FF] transition hover:bg-[#00D4FF] hover:text-[#05070B]"
                  >
                    {isEN
                      ? preset.id === 'hk-meta-2026'
                        ? '2026 Meta 3on3'
                        : preset.id === 'cx-hybrid-2026'
                          ? 'CX Hybrid 3on3'
                          : 'CX Expand 6-Slot'
                      : isCN
                        ? preset.id === 'hk-meta-2026'
                          ? '套用常用 3on3 模板'
                          : preset.id === 'cx-hybrid-2026'
                            ? '套用 CX 客制混编 3on3'
                            : '套用 CX Expand 6格强攻'
                        : `套用${preset.id === 'hk-meta-2026' ? '常用 3on3 範本' : ` ${preset.label}`}`}
                  </button>
                ))}
              </div>
            </div>

            {/* Optional Garage Metadata Fields */}
            {showLoadoutMetadata && (
              <div className="grid grid-cols-1 gap-3 rounded-2xl border border-white/8 bg-[#05070B] p-3.5 sm:grid-cols-2">
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-[#F4F7FA]">
                    {isEN ? '3on3 Deck Name *' : isCN ? '3on3 配置名称 *' : '3on3 配置名稱 *'}
                  </label>
                  <input
                    value={loadoutName}
                    onChange={(e) => {
                      setSaveError(null);
                      setLoadoutName(e.target.value);
                    }}
                    placeholder={isEN ? 'e.g. Weekend Main 3on3' : isCN ? '例如：周末主力 3on3' : '例如：旺角週賽主力 3on3'}
                    className="w-full rounded-xl border border-white/14 bg-[#0B0F17] px-3 py-2 text-xs text-white focus:border-[#00D4FF] focus:outline-none"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] font-semibold text-[#F4F7FA]">
                    {isEN ? 'Tactical Notes (Optional)' : isCN ? '战术备注（选填）' : '戰術備註（選填）'}
                  </label>
                  <input
                    value={loadoutNotes}
                    onChange={(e) => setLoadoutNotes(e.target.value)}
                    placeholder={isEN ? 'e.g. Lead attack, #2 stamina anchor' : isCN ? '例如：先发破盾、二号位持久稳分' : '例如：先發破盾、二號位持久穩分'}
                    className="w-full rounded-xl border border-white/14 bg-[#0B0F17] px-3 py-2 text-xs text-white focus:border-[#00D4FF] focus:outline-none"
                  />
                </div>
                <label className="sm:col-span-2 flex cursor-pointer items-center gap-2 text-xs text-[#A6B4C8]">
                  <input
                    type="checkbox"
                    checked={isPublic}
                    onChange={(e) => setIsPublic(e.target.checked)}
                    className="accent-[#00D4FF]"
                  />
                  <span>
                    {isEN
                      ? 'Show this 3on3 deck on my public profile'
                      : isCN
                        ? '在个人公开档案页显示此套 3on3 配置'
                        : '於個人公開檔案頁顯示此套 3on3 配置'}
                  </span>
                </label>
              </div>
            )}

            {/* 3 Bey Slot Summary Tabs (#1, #2, #3) */}
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
              {([0, 1, 2] as const).map((idx) => {
                const sv = slotValidations[idx]!;
                const isSelected = activeSlotIdx === idx;
                const slotDuplicateError = deckValidation.issues.some(
                  (i) => i.code === 'DUPLICATE_MOLD_IN_3ON3' && i.deckSlotIndex === idx + 1,
                );
                const slotOk = sv.valid && !slotDuplicateError;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => setActiveSlotIdx(idx)}
                    className={`rounded-2xl border p-3 text-left transition ${
                      isSelected
                        ? 'border-[#00D4FF] bg-[#00D4FF]/12'
                        : 'border-white/10 bg-[#05070B] hover:border-white/25'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono-num text-xs font-extrabold text-[#00D4FF]">
                        BEY #{idx + 1}
                      </span>
                      {slotOk ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#10B981]/15 px-2 py-0.5 text-[10px] font-bold text-[#10B981]">
                          <CheckCircle size={11} weight="fill" />
                          {isEN ? 'Valid' : '合法'}
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#FF3B5C]/15 px-2 py-0.5 text-[10px] font-bold text-[#FF8CA0]">
                          <WarningCircle size={11} weight="fill" />
                          {isEN ? 'Fix' : '待修正'}
                        </span>
                      )}
                    </div>
                    <div className="mt-1.5">
                      <ComboThumbStrip
                        partIds={slotParts[idx]}
                        size="xs"
                        maxItems={6}
                        variantRev={variantRev}
                      />
                    </div>
                    <div className="mt-1.5 truncate text-xs font-bold text-[#F4F7FA]">
                      {formatComboDisplay(slotParts[idx], locale)}
                    </div>
                    <div className="mt-1 flex items-center justify-between font-mono-num text-[10px] text-[#8B97A8]">
                      <span>{TOPOLOGY_LABELS[sv.topology].slotsLabel}</span>
                      <span>
                        {sv.totalWeightGrams > 0 ? `${sv.totalWeightGrams.toFixed(1)}g` : '—'}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Active Bey Slot Editor Panel */}
            <div className="rounded-2xl border border-white/10 bg-[#070B12] p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/8 pb-3">
                <div className="flex items-center gap-2">
                  <span className="font-mono-num rounded-full bg-[#00D4FF] px-2.5 py-0.5 text-xs font-black text-[#05070B]">
                    BEY #{activeSlotIdx + 1}
                  </span>
                  <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${activeTopo.accent}`}>
                    {getTopologyLabelLocalized(activeComboValidation.topology, locale)}
                  </span>
                </div>

                {/* Quick Line Selector: BX / UX / CX / UX Expand */}
                <div className="flex flex-wrap items-center gap-1">
                  {LINE_MODE_BUTTONS.map((btn) => {
                    const active = activeMode === btn.id;
                    return (
                      <button
                        key={btn.id}
                        type="button"
                        onClick={() => handleModeChange(activeSlotIdx, btn.id)}
                        className={`rounded-full border px-3 py-1 text-[11px] font-bold transition ${
                          active
                            ? 'border-[#00D4FF] bg-[#00D4FF] text-[#05070B]'
                            : 'border-white/12 bg-[#0B0F17] text-[#A6B4C8] hover:text-white'
                        }`}
                        title={btn.hint}
                      >
                        {btn.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Unified Instant Part Finder Omnibox */}
              <div ref={quickRef} className="relative">
                <div className="relative">
                  <MagnifyingGlass
                    size={15}
                    weight="bold"
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[#00D4FF]"
                  />
                  <input
                    type="text"
                    data-testid="deck-unified-part-search"
                    value={quickQuery}
                    onFocus={() => setQuickOpen(true)}
                    onChange={(e) => {
                      setQuickQuery(e.target.value);
                      setQuickOpen(true);
                    }}
                    placeholder={
                      isEN
                        ? 'Quick search ANY part (e.g. 1-60, Wizard Rod, LR, Iron Man, Over G, EVA-01) → click to slot...'
                        : isCN
                          ? '全零件极速搜索（如 1-60、魔导神杖、钢铁侠、初号机、超越刃G）→ 点击带照片直接上槽...'
                          : '全零件極速搜尋（如 1-60、魔導神杖、鋼鐵人、初號機、超越刃G）→ 點擊帶照片直接上槽...'
                    }
                    className="w-full rounded-xl border border-[#00D4FF]/40 bg-[#05070B] py-2.5 pl-9 pr-9 text-xs text-[#F4F7FA] placeholder:text-[#6E7E94] focus:border-[#00D4FF] focus:outline-none focus:ring-1 focus:ring-[#00D4FF]/40"
                  />
                  {quickQuery && (
                    <button
                      type="button"
                      onClick={() => {
                        setQuickQuery('');
                        setQuickOpen(false);
                      }}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6E7E94] hover:text-white"
                      aria-label="Clear quick search"
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>

                {quickToast && !quickOpen && (
                  <div className="mt-1.5 flex items-center gap-1.5 text-[11px] font-semibold text-[#10B981]">
                    <CheckCircle size={13} weight="fill" />
                    <span>{quickToast}</span>
                  </div>
                )}

                {quickOpen && quickQuery.trim().length > 0 && (
                  <div
                    data-testid="deck-unified-part-results"
                    className="absolute left-0 right-0 top-full z-40 mt-1 max-h-72 overflow-y-auto rounded-2xl border border-[#00D4FF]/50 bg-[#0A101B] p-1.5 shadow-[0_22px_56px_rgba(0,0,0,0.88)]"
                  >
                    {quickSearchHits.length === 0 ? (
                      <div className="px-3 py-4 text-center text-xs text-[#6E7E94]">
                        {isEN
                          ? `No parts found for "${quickQuery}"`
                          : isCN
                            ? `未找到与「${quickQuery}」匹配的零件`
                            : `找不到與「${quickQuery}」相符的零件`}
                      </div>
                    ) : (
                      quickSearchHits.map((part) => {
                        const typeInfo = BEY_TYPE_LABELS[part.beyType];
                        const usedInSlot = usedMoldsBySlot[activeSlotIdx]!.get(part.canonicalMoldId);
                        return (
                          <button
                            key={part.id}
                            type="button"
                            data-testid={`quick-hit-${part.id}`}
                            onClick={() => handleQuickAddPart(part)}
                            className="flex w-full items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left text-[#F4F7FA] transition hover:bg-[#00D4FF]/14"
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <PartThumbnail part={part} size="sm" variantRev={variantRev} />
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5">
                                  <span
                                    className="h-2 w-2 shrink-0 rounded-full"
                                    style={{ backgroundColor: typeInfo.color }}
                                  />
                                  <span className="truncate text-xs font-bold">
                                    {formatPartName(part, locale)}
                                  </span>
                                  {part.isCollab && (
                                    <span className="shrink-0 rounded bg-fuchsia-500/20 px-1 py-0.5 text-[9px] font-bold text-fuchsia-300">
                                      {isEN ? 'COLLAB' : isCN ? '联名' : '聯名'}
                                    </span>
                                  )}
                                </div>
                                <div className="flex flex-wrap items-center gap-1.5 font-mono-num text-[10px] text-[#8B97A8]">
                                  <span>{part.aliases.en}</span>
                                  {part.aliases.zhCN !== formatPartName(part, locale) && (
                                    <span className="text-[#6E7E94]">· {part.aliases.zhCN}</span>
                                  )}
                                  {part.aliases.shortCodes?.[0] && (
                                    <span className="text-[#00D4FF]">{part.aliases.shortCodes[0]}</span>
                                  )}
                                  {part.aliases.productCodes?.[0] && (
                                    <span>{part.aliases.productCodes[0]}</span>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div className="flex shrink-0 items-center gap-1.5">
                              {usedInSlot !== undefined && (
                                <span className="rounded-full border border-[#FFB020]/45 bg-[#FFB020]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#FFB020]">
                                  #{usedInSlot}
                                </span>
                              )}
                              <span className="rounded-full border border-[#00D4FF]/35 bg-[#00D4FF]/12 px-2 py-0.5 text-[10px] font-bold text-[#00D4FF]">
                                {getCategorySlotTag(part.category, locale)}
                              </span>
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>
                )}
              </div>

              {/* Inline Golden Partner Synergy Recommendations Strip */}
              {activeAnchorBlade && (synergyLoading || synergyRecs.length > 0) && (
                <div
                  data-testid="deck-synergy-strip"
                  className="rounded-2xl border border-[#FFB020]/30 bg-gradient-to-r from-[#FFB020]/8 via-[#070B12] to-[#00D4FF]/6 px-3.5 py-2.5 space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#FFB020]">
                      <Lightning size={13} weight="fill" />
                      <span>
                        {isEN
                          ? `Golden Partners for ${formatPartName(activeAnchorBlade, locale)}`
                          : isCN
                            ? `赛场黄金搭档推荐 · ${formatPartName(activeAnchorBlade, locale)}`
                            : `賽場黃金搭檔推薦 · ${formatPartName(activeAnchorBlade, locale)}`}
                      </span>
                    </div>
                    <span className="font-mono-num text-[10px] text-[#8B97A8]">
                      {synergyLoading
                        ? isEN
                          ? 'Loading synergy…'
                          : isCN
                            ? '分析协同中…'
                            : '分析協同中…'
                        : synergyRecs.some((r) => r.source === 'LIVE_TOURNAMENTS')
                          ? isEN
                            ? 'Live Tournament Co-Occurrence · 1-Tap Equip'
                            : isCN
                              ? '实盘赛事共现数据 · 点击一键装配'
                              : '實盤賽事共現數據 · 點擊一鍵裝配'
                          : isEN
                            ? 'Competitive Baseline · 1-Tap Equip'
                            : isCN
                              ? '竞技基准推荐 · 点击一键装配'
                              : '競技基準推薦 · 點擊一鍵裝配'}
                    </span>
                  </div>

                  {!synergyLoading && (
                    <div className="flex flex-wrap gap-1.5">
                      {synergyRecs.map((rec) => {
                        const partnerDef = PART_BY_ID.get(rec.partnerPartId);
                        if (!partnerDef) return null;
                        const equippedHere = activePartIds.some(
                          (id) => PART_BY_ID.get(id)?.canonicalMoldId === partnerDef.canonicalMoldId,
                        );
                        const usedElsewhere = usedMoldsBySlot[activeSlotIdx]!.get(
                          partnerDef.canonicalMoldId,
                        );
                        const isLive = rec.source === 'LIVE_TOURNAMENTS';
                        return (
                          <button
                            key={rec.partnerPartId}
                            type="button"
                            data-testid={`synergy-chip-${rec.partnerPartId}`}
                            onClick={() => handleQuickAddPart(partnerDef)}
                            className={`inline-flex items-center gap-1.5 rounded-xl border px-2 py-1 text-left text-[11px] transition ${
                              equippedHere
                                ? 'border-[#00D4FF]/65 bg-[#00D4FF]/15 text-[#00D4FF]'
                                : usedElsewhere !== undefined
                                  ? 'border-[#FFB020]/40 bg-[#05070B] text-[#A6B4C8] opacity-75 hover:opacity-100'
                                  : 'border-white/12 bg-[#05070B] text-[#F4F7FA] hover:border-[#FFB020]/60 hover:bg-[#FFB020]/10'
                            }`}
                          >
                            <PartThumbnail part={partnerDef} size="xs" variantRev={variantRev} />
                            <span className="font-bold">{formatPartName(partnerDef, locale)}</span>
                            {isLive ? (
                              <span className="rounded bg-[#10B981]/18 px-1 py-0.5 font-mono-num text-[9px] font-bold text-[#10B981]">
                                {(rec.coMatchWinRate * 100).toFixed(0)}%
                                {rec.synergyLift > 0.01
                                  ? ` +${(rec.synergyLift * 100).toFixed(0)}%`
                                  : ''}
                              </span>
                            ) : (
                              <span className="rounded bg-white/8 px-1 py-0.5 font-mono-num text-[9px] text-[#8B97A8]">
                                {getCategorySlotTag(partnerDef.category, locale)}
                              </span>
                            )}
                            {equippedHere && (
                              <span className="font-mono-num text-[9px] font-black text-[#00D4FF]">
                                ✓
                              </span>
                            )}
                            {!equippedHere && usedElsewhere !== undefined && (
                              <span className="font-mono-num text-[9px] font-bold text-[#FFB020]">
                                #{usedElsewhere}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Polymorphic Hardware Slot Search Inputs */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {activeSpecs.map((spec) => (
                  <PartSearchField
                    key={`${activeSlotIdx}-${spec.key}`}
                    spec={spec}
                    locale={locale}
                    selectedPart={getSelectedPartForField(activePartIds, spec)}
                    usedMoldsInOtherSlots={usedMoldsBySlot[activeSlotIdx]!}
                    variantRev={variantRev}
                    onSelectColorway={handleSelectColorway}
                    onSelect={(part) => handleSelectPart(activeSlotIdx, spec, part)}
                  />
                ))}
              </div>

              {/* Per-Bey Live Validation Feedback */}
              {activeComboValidation.issues.length > 0 && (
                <div className="space-y-1 rounded-xl border border-[#FFB020]/40 bg-[#FFB020]/10 p-3 text-xs text-[#FDE68A]">
                  {activeComboValidation.issues.map((issue, idx) => (
                    <div key={`${issue.code}-${idx}`} className="flex items-start gap-1.5">
                      <WarningCircle size={14} weight="fill" className="mt-0.5 shrink-0 text-[#FFB020]" />
                      <span>{translateValidationIssue(issue, locale)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* 3on3 Cross-Bey Live Validation Banner */}
            {deckValidation.valid ? (
              <div className="flex items-center gap-2 rounded-2xl border border-[#10B981]/45 bg-[#10B981]/12 px-4 py-2.5 text-xs font-bold text-[#10B981]">
                <CheckCircle size={16} weight="fill" />
                <span>
                  {isEN
                    ? '3on3 deck verified: zero duplicate molds, compliant with official rules!'
                    : isCN
                      ? '3on3 牌表合法通过验证：无重复模具、符合官方互斥与架构规则！'
                      : '3on3 牌表合法通過驗證：無重複模具、符合官方互斥與架構規則！'}
                </span>
              </div>
            ) : (
              <div className="space-y-1.5 rounded-2xl border border-[#FF3B5C]/45 bg-[#FF3B5C]/10 px-4 py-3 text-xs text-[#FF8CA0]">
                <div className="font-bold text-[#FF3B5C]">
                  {isEN
                    ? `${deckValidation.issues.length} 3on3 rule issue(s) found:`
                    : isCN
                      ? `检测到 ${deckValidation.issues.length} 项 3on3 规则冲突：`
                      : `偵測到 ${deckValidation.issues.length} 項 3on3 規則衝突：`}
                </div>
                {deckValidation.issues.slice(0, 5).map((issue, i) => (
                  <div key={`${issue.code}-${i}`} className="flex items-start gap-1.5">
                    <span className="font-mono-num font-bold">
                      {issue.deckSlotIndex ? `[#${issue.deckSlotIndex}]` : '[3on3]'}
                    </span>
                    <span>{translateValidationIssue(issue, locale)}</span>
                  </div>
                ))}
              </div>
            )}

            {saveError && (
              <div className="rounded-xl border border-[#FF3B5C]/45 bg-[#FF3B5C]/12 px-3.5 py-2 text-xs text-[#FF8CA0]">
                {saveError}
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 px-5 py-3.5">
            <div className="text-[11px] text-[#8B97A8]">
              {isEN
                ? 'Visual 3on3 Configurator · 234 photographed molds · BX / UX / CX / Collab'
                : isCN
                  ? '实拍图鉴极速配装 · 支持 234 款模具多涂装 · BX / UX / CX / 联名全覆盖'
                  : '實拍圖鑑極速配裝 · 支援 234 款模具多塗裝 · BX / UX / CX / 聯名全覆蓋'}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="rounded-full border border-white/14 bg-[#05070B] px-4 py-2 text-xs font-semibold text-[#A6B4C8] hover:text-white"
              >
                {t('common.cancel')}
              </button>
              <button
                type="button"
                disabled={saving || !deckValidation.valid}
                onClick={() => void handleConfirm()}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#00D4FF] px-5 py-2 text-xs font-extrabold text-[#05070B] transition hover:bg-[#3CE0FF] disabled:opacity-45"
              >
                <CheckCircle size={15} weight="bold" />
                <span>{saving ? t('common.saving') : resolvedConfirmLabel}</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
