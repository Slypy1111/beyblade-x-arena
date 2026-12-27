import { z } from 'zod';

export const SupportedLocaleSchema = z.enum(['zh-HK', 'zh-TW', 'zh-CN', 'en', 'ja', 'th']);
export type SupportedLocale = z.infer<typeof SupportedLocaleSchema>;

export const HardwareSlotSchema = z.enum([
  'BLADE_BODY',
  'LOCK_CHIP',
  'MAIN_BLADE',
  'METAL_BLADE',
  'OVER_BLADE',
  'ASSIST_BLADE',
  'RATCHET',
  'BIT',
]);
export type HardwareSlot = z.infer<typeof HardwareSlotSchema>;

export const PartLineSchema = z.enum([
  'BX',
  'BX_EXPAND',
  'UX',
  'UX_EXPAND',
  'CX',
  'CX_EXPAND',
  'UNIVERSAL',
]);
export type PartLine = z.infer<typeof PartLineSchema>;

export const PartCategorySchema = z.enum([
  'BLADE',
  'UX_EXPAND_BLADE',
  'CX_LOCK_CHIP',
  'CX_MAIN_BLADE',
  'CX_METAL_BLADE',
  'CX_OVER_BLADE',
  'CX_ASSIST_BLADE',
  'RATCHET',
  'BIT',
  'RATCHET_INTEGRATED_BIT',
]);
export type PartCategory = z.infer<typeof PartCategorySchema>;

export const BeyTypeSchema = z.enum(['ATTACK', 'DEFENSE', 'STAMINA', 'BALANCE']);
export type BeyType = z.infer<typeof BeyTypeSchema>;

export const SpinDirectionSchema = z.enum(['RIGHT', 'LEFT', 'OMNI']);
export type SpinDirection = z.infer<typeof SpinDirectionSchema>;

export const RatchetKindSchema = z.enum(['simple', 'non-simple']);
export type RatchetKind = z.infer<typeof RatchetKindSchema>;

export const RatchetConstraintSchema = z.enum(['ANY', 'SIMPLE_ONLY', 'FORBIDDEN']);
export type RatchetConstraint = z.infer<typeof RatchetConstraintSchema>;

export const SvgSilhouetteSchema = z.enum([
  'blade-attack',
  'blade-defense',
  'blade-stamina',
  'blade-balance',
  'blade-expand-fused',
  'cx-chip-hex',
  'cx-chip-metal',
  'cx-main-ring',
  'cx-metal-core',
  'cx-over-armor',
  'cx-assist-fin',
  'ratchet-standard',
  'ratchet-simple',
  'ratchet-metal',
  'bit-flat',
  'bit-ball',
  'bit-needle',
  'bit-hexa',
  'bit-integrated',
]);
export type SvgSilhouette = z.infer<typeof SvgSilhouetteSchema>;

export const TypeColorTokenSchema = z.enum([
  'attack-cyan',
  'defense-emerald',
  'stamina-amber',
  'balance-crimson',
  'neutral-steel',
]);
export type TypeColorToken = z.infer<typeof TypeColorTokenSchema>;

export const TipGeometrySchema = z.enum([
  'flat',
  'low-flat',
  'gear-flat',
  'rush',
  'point',
  'gear-point',
  'ball',
  'free-ball',
  'orb',
  'disc-ball',
  'needle',
  'hexa',
  'elevate',
  'wedge',
  'zap',
  'vortex',
  'impact',
  'taper',
  'accel',
  'rubber-accel',
  'glide',
  'cyclone',
  'kick',
  'level',
  'quake',
  'spike',
  'turbo',
  'operate',
]);
export type TipGeometry = z.infer<typeof TipGeometrySchema>;

export const PartSvgSpecSchema = z.object({
  silhouette: SvgSilhouetteSchema,
  prongCount: z.number().int().min(0).max(16),
  typeColorToken: TypeColorTokenSchema,
  accentColorToken: z.string().min(1),
  spinDirection: SpinDirectionSchema,
  heightMm: z.number().positive().optional(),
  tipGeometry: TipGeometrySchema.optional(),
});
export type PartSvgSpec = z.infer<typeof PartSvgSpecSchema>;

export const PartAliasesSchema = z.object({
  en: z.string().min(1),
  ja: z.string().min(1),
  zhCN: z.string().min(1),
  zhHK: z.string().min(1),
  zhTW: z.string().min(1).optional(),
  th: z.string().min(1).optional(),
  hasbro: z.string().optional(),
  shortCodes: z.array(z.string().min(1)).default([]),
  productCodes: z.array(z.string().min(1)).default([]),
  extraAliases: z.array(z.string().min(1)).default([]),
});
export type PartAliases = z.infer<typeof PartAliasesSchema>;

export const PartDefinitionSchema = z.object({
  id: z.string().min(1),
  canonicalMoldId: z.string().min(1),
  variantLabel: z.string().optional(),
  line: PartLineSchema,
  category: PartCategorySchema,
  beyType: BeyTypeSchema,
  spinDirection: SpinDirectionSchema,
  weightGrams: z.number().positive().optional(),
  releaseDate: z.string().optional(),
  isCollab: z.boolean().optional(),
  providesSlots: z.array(HardwareSlotSchema).min(1),
  requiresSlots: z.array(HardwareSlotSchema),
  pairwiseExclusions: z.array(z.string().min(1)).default([]),
  ratchetConstraint: RatchetConstraintSchema.default('ANY'),
  ratchetKind: RatchetKindSchema.optional(),
  aliases: PartAliasesSchema,
  svgSpec: PartSvgSpecSchema,
});
export type PartDefinition = z.infer<typeof PartDefinitionSchema>;

export const HardwareTopologySchema = z.enum([
  'UX_EXPAND_2_SLOT',
  'INTEGRATED_BIT_2_SLOT',
  'STANDARD_3_SLOT',
  'CX_STANDARD_4_SLOT',
  'CX_STANDARD_5_SLOT',
  'CX_EXPAND_5_SLOT',
  'CX_EXPAND_6_SLOT',
  'UNKNOWN',
]);
export type HardwareTopology = z.infer<typeof HardwareTopologySchema>;

export const BeyComboInputSchema = z.object({
  partIds: z.array(z.string().min(1)).min(1).max(8),
  label: z.string().optional(),
});
export type BeyComboInput = z.infer<typeof BeyComboInputSchema>;

export const ValidationIssueCodeSchema = z.enum([
  'UNKNOWN_PART',
  'DUPLICATE_PART_ID',
  'MISSING_CORE_CAPABILITY',
  'MISSING_REQUIRED_SLOT',
  'DUPLICATE_SLOT_PROVIDER',
  'UNREQUESTED_SLOT_PART',
  'UX_EXPAND_RATCHET_CONFLICT',
  'UX_EXPAND_INTEGRATED_BIT_CONFLICT',
  'CLOCK_MIRAGE_NON_SIMPLE_RATCHET',
  'RATCHET_CONSTRAINT_VIOLATION',
  'PAIRWISE_EXCLUSION_VIOLATION',
  'DUPLICATE_MOLD_IN_3ON3',
  'INVALID_DECK_SLOT_COUNT',
]);
export type ValidationIssueCode = z.infer<typeof ValidationIssueCodeSchema>;

export interface ValidationIssue {
  code: ValidationIssueCode;
  message: string;
  partIds: string[];
  slot?: HardwareSlot;
  deckSlotIndex?: 1 | 2 | 3;
}

export interface ComboValidationResult {
  valid: boolean;
  topology: HardwareTopology;
  slotCount: number;
  resolvedParts: PartDefinition[];
  canonicalMoldIds: string[];
  canonicalSignature: string;
  totalWeightGrams: number;
  issues: ValidationIssue[];
}

export const Deck3on3InputSchema = z.object({
  slots: z.tuple([BeyComboInputSchema, BeyComboInputSchema, BeyComboInputSchema]),
});
export type Deck3on3Input = z.infer<typeof Deck3on3InputSchema>;

export interface Deck3on3ValidationResult {
  valid: boolean;
  slotResults: [ComboValidationResult, ComboValidationResult, ComboValidationResult];
  duplicateMolds: Array<{
    canonicalMoldId: string;
    occurrences: Array<{ deckSlotIndex: 1 | 2 | 3; partId: string }>;
  }>;
  issues: ValidationIssue[];
}

export interface MoldGroup {
  canonicalMoldId: string;
  primaryPart: PartDefinition;
  colorways: PartDefinition[];
  line: PartLine;
  category: PartCategory;
  beyType: BeyType;
  spinDirection: SpinDirection;
  weightRangeGrams: { min: number; max: number } | null;
  latestReleaseDate: string | null;
}

export const BoxedSkuTypeSchema = z.enum([
  'STARTER',
  'BOOSTER',
  'RANDOM_BOOSTER',
  'DECK_SET',
  'STADIUM_SET',
  'LIMITED',
]);
export type BoxedSkuType = z.infer<typeof BoxedSkuTypeSchema>;

export interface BoxedSku {
  skuCode: string;
  name: string;
  nameZhHK: string;
  nameZhTW: string;
  line: Exclude<PartLine, 'UNIVERSAL'>;
  boxType: BoxedSkuType;
  releaseDate: string;
  partIds: readonly string[];
  highlightTag?: string;
  isLimited?: boolean;
}

export const MetaComboArchetypeSchema = z.enum([
  'ATTACK',
  'DEFENSE',
  'STAMINA',
  'BALANCE',
  'ANTI_ATTACK',
  'ANTI_STAMINA',
]);
export type MetaComboArchetype = z.infer<typeof MetaComboArchetypeSchema>;

export const MetaComboTierSchema = z.enum(['S+', 'S', 'A+', 'A', 'B']);
export type MetaComboTier = z.infer<typeof MetaComboTierSchema>;

export interface BudgetSubstitution {
  replacePartId: string;
  withPartId: string;
  note: string;
}

export interface CuratedMetaCombo {
  id: string;
  name: string;
  nameZhHK: string;
  nameZhTW: string;
  kind: 'SINGLE' | 'DECK_3ON3';
  archetype: MetaComboArchetype;
  tier: MetaComboTier;
  partIds: readonly string[];
  deckSlots?: readonly [readonly string[], readonly string[], readonly string[]];
  tacticalNote: string;
  budgetSubstitutions: readonly BudgetSubstitution[];
  counters: readonly string[];
  gpTag?: string;
}
