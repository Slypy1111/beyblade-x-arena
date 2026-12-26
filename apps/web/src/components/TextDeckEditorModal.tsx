import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle,
  MagnifyingGlass,
  Sparkle,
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
import { useI18n, type AppLocale } from '../lib/i18n.tsx';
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

interface PartSearchFieldProps {
  spec: SlotFieldSpec;
  locale: AppLocale;
  selectedPart: PartDefinition | null;
  usedMoldsInOtherSlots: ReadonlyMap<string, number>;
  onSelect: (part: PartDefinition | null) => void;
}

function PartSearchField({
  spec,
  locale,
  selectedPart,
  usedMoldsInOtherSlots,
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
      if (deduped.length >= 28) break;
    }
    return deduped;
  }, [query, spec]);

  const selectedTypeInfo = selectedPart ? BEY_TYPE_LABELS[selectedPart.beyType] : null;
  const selectedLineInfo = selectedPart ? LINE_LABELS[selectedPart.line] : null;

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
        <button
          type="button"
          onClick={() => {
            setOpen(true);
            setQuery('');
          }}
          className="flex w-full items-center justify-between gap-2 rounded-xl border border-[#00D4FF]/35 bg-[#090E17] px-3 py-2 text-left transition hover:border-[#00D4FF]"
        >
          <div className="flex min-w-0 items-center gap-2">
            {selectedTypeInfo && (
              <span
                className="h-2 w-2 shrink-0 rounded-full"
                style={{ backgroundColor: selectedTypeInfo.color }}
                title={selectedTypeInfo.zh}
              />
            )}
            <div className="min-w-0">
              <div className="truncate text-xs font-bold text-[#F4F7FA]">
                {formatPartName(selectedPart, locale)}
                <span className="ml-1.5 font-normal text-[#8B97A8]">
                  {selectedPart.aliases.en}
                </span>
              </div>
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

          <div className="flex shrink-0 items-center gap-1.5">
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
                  ? `Search ${getSlotLabelLocalized(spec.slot, locale)} (e.g. 9-60 / Wizard)...`
                  : isCN
                    ? `输入中/英文或简码搜索 ${getSlotLabelLocalized(spec.slot, locale)}（如 9-60 / Wizard）`
                    : `輸入中/英文或簡碼搜尋 ${SLOT_LABELS[spec.slot].zh}（如 9-60 / Wizard / 巫師）`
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
        <div className="absolute left-0 right-0 top-full z-30 mt-1 max-h-56 overflow-y-auto rounded-2xl border border-[#00D4FF]/35 bg-[#0B101A] p-1.5 shadow-[0_18px_48px_rgba(0,0,0,0.78)]">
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
                  className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left transition ${
                    isSelected
                      ? 'bg-[#00D4FF]/16 text-[#00D4FF]'
                      : 'hover:bg-white/[0.06] text-[#F4F7FA]'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className="h-2 w-2 shrink-0 rounded-full"
                      style={{ backgroundColor: typeInfo.color }}
                    />
                    <div className="min-w-0">
                      <div className="truncate text-xs font-bold">
                        {formatPartName(part, locale)}
                        <span className="ml-1.5 font-normal text-[#8B97A8]">
                          {part.aliases.en}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 font-mono-num text-[10px] text-[#6E7E94]">
                        {part.aliases.shortCodes?.[0] && (
                          <span className="text-[#00D4FF]">{part.aliases.shortCodes[0]}</span>
                        )}
                        {part.aliases.productCodes?.[0] && (
                          <span>{part.aliases.productCodes[0]}</span>
                        )}
                        <span>{typeInfo.short}</span>
                        <span>· {part.spinDirection === 'LEFT' ? 'L' : part.spinDirection === 'OMNI' ? 'L/R' : 'R'}</span>
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {usedInSlot !== undefined && (
                      <span className="rounded-full border border-[#FFB020]/45 bg-[#FFB020]/15 px-1.5 py-0.5 text-[10px] font-bold text-[#FFB020]">
                        {isEN ? `Used in #${usedInSlot}` : `已在 #${usedInSlot} 使用`}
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

  if (!open) return null;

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

              {/* Polymorphic Hardware Slot Search Inputs */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {activeSpecs.map((spec) => (
                  <PartSearchField
                    key={`${activeSlotIdx}-${spec.key}`}
                    spec={spec}
                    locale={locale}
                    selectedPart={getSelectedPartForField(activePartIds, spec)}
                    usedMoldsInOtherSlots={usedMoldsBySlot[activeSlotIdx]!}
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
                ? 'Fast text deck picker · Supports BX / UX / CX / UX Expand'
                : isCN
                  ? '纯文字极速配置 · 支持 BX / UX / CX / UX Expand 动态槽位'
                  : '純文字極速配置 · 支援 BX / UX / CX / UX Expand 動態槽位'}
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
