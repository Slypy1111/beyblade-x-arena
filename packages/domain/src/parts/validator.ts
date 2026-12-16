import { DEFAULT_PART_CATALOG, type PartCatalogMap } from './catalog.js';
import type {
  BeyComboInput,
  ComboValidationResult,
  Deck3on3Input,
  Deck3on3ValidationResult,
  HardwareSlot,
  HardwareTopology,
  PartDefinition,
  ValidationIssue,
} from './types.js';

const CORE_REQUIRED_SLOTS: readonly HardwareSlot[] = ['BLADE_BODY', 'RATCHET', 'BIT'];

const SLOT_SORT_ORDER: Record<HardwareSlot, number> = {
  LOCK_CHIP: 1,
  BLADE_BODY: 2,
  MAIN_BLADE: 2,
  METAL_BLADE: 2,
  OVER_BLADE: 3,
  ASSIST_BLADE: 4,
  RATCHET: 5,
  BIT: 6,
};

function primarySlotOrder(part: PartDefinition): number {
  let minOrder = 99;
  for (const slot of part.providesSlots) {
    const order = SLOT_SORT_ORDER[slot];
    if (order < minOrder) minOrder = order;
  }
  return minOrder;
}

export function detectTopology(parts: readonly PartDefinition[]): HardwareTopology {
  const hasUxExpand = parts.some((p) => p.category === 'UX_EXPAND_BLADE');
  const hasStdBlade = parts.some((p) => p.category === 'BLADE');
  const hasCxMain = parts.some((p) => p.category === 'CX_MAIN_BLADE');
  const hasCxMetal = parts.some((p) => p.category === 'CX_METAL_BLADE');
  const hasIntegratedBit = parts.some((p) => p.category === 'RATCHET_INTEGRATED_BIT');
  const hasStdRatchet = parts.some((p) => p.category === 'RATCHET');
  const hasStdBit = parts.some((p) => p.category === 'BIT');

  if (hasUxExpand && hasStdBit && !hasStdRatchet && !hasIntegratedBit && parts.length === 2) {
    return 'UX_EXPAND_2_SLOT';
  }
  if (hasStdBlade && hasIntegratedBit && !hasStdRatchet && !hasStdBit && parts.length === 2) {
    return 'INTEGRATED_BIT_2_SLOT';
  }
  if (hasStdBlade && hasStdRatchet && hasStdBit && parts.length === 3) {
    return 'STANDARD_3_SLOT';
  }
  if (hasCxMain && hasIntegratedBit && parts.length === 4) {
    return 'CX_STANDARD_4_SLOT';
  }
  if (hasCxMain && hasStdRatchet && hasStdBit && parts.length === 5) {
    return 'CX_STANDARD_5_SLOT';
  }
  if (hasCxMetal && hasIntegratedBit && parts.length === 5) {
    return 'CX_EXPAND_5_SLOT';
  }
  if (hasCxMetal && hasStdRatchet && hasStdBit && parts.length === 6) {
    return 'CX_EXPAND_6_SLOT';
  }
  return 'UNKNOWN';
}

export function getCanonicalComboSignature(parts: readonly PartDefinition[]): string {
  return [...parts]
    .sort((a, b) => {
      const slotDiff = primarySlotOrder(a) - primarySlotOrder(b);
      if (slotDiff !== 0) return slotDiff;
      return a.canonicalMoldId.localeCompare(b.canonicalMoldId);
    })
    .map((p) => p.canonicalMoldId)
    .join('+');
}

export function validateCombo(
  input: BeyComboInput,
  catalog: PartCatalogMap = DEFAULT_PART_CATALOG,
): ComboValidationResult {
  const issues: ValidationIssue[] = [];
  const resolvedParts: PartDefinition[] = [];
  const seenPartIds = new Set<string>();

  for (const partId of input.partIds) {
    if (seenPartIds.has(partId)) {
      issues.push({
        code: 'DUPLICATE_PART_ID',
        message: `Part "${partId}" is listed multiple times in the same combo.`,
        partIds: [partId],
      });
      continue;
    }
    seenPartIds.add(partId);

    const part = catalog.get(partId);
    if (!part) {
      issues.push({
        code: 'UNKNOWN_PART',
        message: `Unknown part ID "${partId}".`,
        partIds: [partId],
      });
      continue;
    }
    resolvedParts.push(part);
  }

  // Track which parts provide each slot and which slots are required by any part
  const providersBySlot = new Map<HardwareSlot, PartDefinition[]>();
  const requiredSlots = new Set<HardwareSlot>(CORE_REQUIRED_SLOTS);
  const requestedByPart = new Set<HardwareSlot>(CORE_REQUIRED_SLOTS);

  for (const part of resolvedParts) {
    for (const slot of part.providesSlots) {
      const list = providersBySlot.get(slot);
      if (list) {
        list.push(part);
      } else {
        providersBySlot.set(slot, [part]);
      }
    }
    for (const req of part.requiresSlots) {
      requiredSlots.add(req);
      requestedByPart.add(req);
    }
  }

  // 1. Official UX Expand exclusion & duplicate slot provider check
  const uxExpandBlades = resolvedParts.filter((p) => p.category === 'UX_EXPAND_BLADE');
  const ratchets = resolvedParts.filter((p) => p.category === 'RATCHET');
  const integratedBits = resolvedParts.filter((p) => p.category === 'RATCHET_INTEGRATED_BIT');

  if (uxExpandBlades.length > 0 && ratchets.length > 0) {
    for (const blade of uxExpandBlades) {
      for (const ratchet of ratchets) {
        issues.push({
          code: 'UX_EXPAND_RATCHET_CONFLICT',
          message: `UX Expand ratchet-integrated blade "${blade.aliases.en}" cannot attach external ratchet "${ratchet.aliases.en}".`,
          partIds: [blade.id, ratchet.id],
          slot: 'RATCHET',
        });
      }
    }
  }

  if (uxExpandBlades.length > 0 && integratedBits.length > 0) {
    for (const blade of uxExpandBlades) {
      for (const bit of integratedBits) {
        issues.push({
          code: 'UX_EXPAND_INTEGRATED_BIT_CONFLICT',
          message: `UX Expand ratchet-integrated blade "${blade.aliases.en}" cannot attach ratchet-integrated bit "${bit.aliases.en}".`,
          partIds: [blade.id, bit.id],
          slot: 'RATCHET',
        });
      }
    }
  }

  for (const [slot, providers] of providersBySlot.entries()) {
    if (providers.length > 1) {
      // Skip duplicating an already-specific UX Expand RATCHET conflict
      const isOnlyUxExpandConflict =
        slot === 'RATCHET' &&
        providers.some((p) => p.category === 'UX_EXPAND_BLADE') &&
        providers.every(
          (p) =>
            p.category === 'UX_EXPAND_BLADE' ||
            p.category === 'RATCHET' ||
            p.category === 'RATCHET_INTEGRATED_BIT',
        );
      if (!isOnlyUxExpandConflict) {
        issues.push({
          code: 'DUPLICATE_SLOT_PROVIDER',
          message: `Slot "${slot}" is provided by multiple parts: ${providers.map((p) => p.aliases.en).join(', ')}.`,
          partIds: providers.map((p) => p.id),
          slot,
        });
      }
    }
  }

  // 2. Missing required slots / core capabilities
  for (const req of requiredSlots) {
    if (!providersBySlot.has(req)) {
      const isCore = CORE_REQUIRED_SLOTS.includes(req);
      issues.push({
        code: isCore ? 'MISSING_CORE_CAPABILITY' : 'MISSING_REQUIRED_SLOT',
        message: `Combo is missing required hardware slot "${req}".`,
        partIds: [],
        slot: req,
      });
    }
  }

  // 3. Unrequested orphaned sub-parts (e.g. CX Lock Chip or Over Blade attached to BX/UX blade)
  // A part's provided slots must either intersect requestedByPart OR be a sub-blade tag paired with BLADE_BODY
  for (const part of resolvedParts) {
    const providesAnyRequested = part.providesSlots.some((slot) => requestedByPart.has(slot));
    if (!providesAnyRequested) {
      issues.push({
        code: 'UNREQUESTED_SLOT_PART',
        message: `Part "${part.aliases.en}" provides slot(s) [${part.providesSlots.join(', ')}] not required by this blade architecture.`,
        partIds: [part.id],
        slot: part.providesSlots[0],
      });
    }
  }

  // 4. Ratchet constraint check (e.g. UX-16 Clock Mirage SIMPLE_ONLY)
  const ratchetProviders = providersBySlot.get('RATCHET') ?? [];
  for (const part of resolvedParts) {
    if (part.ratchetConstraint === 'SIMPLE_ONLY') {
      for (const rp of ratchetProviders) {
        if (rp.id === part.id) continue;
        const isSimpleRatchet = rp.category === 'RATCHET' && rp.ratchetKind === 'simple';
        if (!isSimpleRatchet) {
          const isClockMirage = part.canonicalMoldId === 'blade:clock-mirage';
          issues.push({
            code: isClockMirage ? 'CLOCK_MIRAGE_NON_SIMPLE_RATCHET' : 'RATCHET_CONSTRAINT_VIOLATION',
            message: `"${part.aliases.en}" only permits simple-type ratchets; "${rp.aliases.en}" is incompatible.`,
            partIds: [part.id, rp.id],
            slot: 'RATCHET',
          });
        }
      }
    } else if (part.ratchetConstraint === 'FORBIDDEN') {
      // Handled specifically for UX_EXPAND_BLADE above; guard any future custom FORBIDDEN part too
      if (part.category !== 'UX_EXPAND_BLADE') {
        for (const rp of ratchetProviders) {
          if (rp.id === part.id) continue;
          issues.push({
            code: 'RATCHET_CONSTRAINT_VIOLATION',
            message: `"${part.aliases.en}" forbids external ratchets; "${rp.aliases.en}" is incompatible.`,
            partIds: [part.id, rp.id],
            slot: 'RATCHET',
          });
        }
      }
    }
  }

  // 5. Pairwise exclusions (e.g. CX Main Blade Eclipse x CX Assist Blade Gravity G)
  const recordedExclusionPairs = new Set<string>();
  for (let i = 0; i < resolvedParts.length; i++) {
    const a = resolvedParts[i]!;
    for (let j = i + 1; j < resolvedParts.length; j++) {
      const b = resolvedParts[j]!;
      const excludedA =
        a.pairwiseExclusions.includes(b.id) || a.pairwiseExclusions.includes(b.canonicalMoldId);
      const excludedB =
        b.pairwiseExclusions.includes(a.id) || b.pairwiseExclusions.includes(a.canonicalMoldId);
      if (excludedA || excludedB) {
        const pairKey = [a.id, b.id].sort().join('::');
        if (!recordedExclusionPairs.has(pairKey)) {
          recordedExclusionPairs.add(pairKey);
          issues.push({
            code: 'PAIRWISE_EXCLUSION_VIOLATION',
            message: `Official pairwise hardware exclusion: "${a.aliases.en}" cannot be combined with "${b.aliases.en}".`,
            partIds: [a.id, b.id],
          });
        }
      }
    }
  }

  const valid = issues.length === 0;
  const topology = valid ? detectTopology(resolvedParts) : 'UNKNOWN';
  const totalWeightGrams = Number(
    resolvedParts.reduce((acc, p) => acc + (p.weightGrams ?? 0), 0).toFixed(2),
  );

  return {
    valid,
    topology,
    slotCount: resolvedParts.length,
    resolvedParts,
    canonicalMoldIds: resolvedParts.map((p) => p.canonicalMoldId),
    canonicalSignature: getCanonicalComboSignature(resolvedParts),
    totalWeightGrams,
    issues,
  };
}

export function validateDeck3on3(
  input: Deck3on3Input,
  catalog: PartCatalogMap = DEFAULT_PART_CATALOG,
): Deck3on3ValidationResult {
  const slot1 = validateCombo(input.slots[0], catalog);
  const slot2 = validateCombo(input.slots[1], catalog);
  const slot3 = validateCombo(input.slots[2], catalog);
  const slotResults: [ComboValidationResult, ComboValidationResult, ComboValidationResult] = [
    slot1,
    slot2,
    slot3,
  ];

  const issues: ValidationIssue[] = [];
  const moldOccurrences = new Map<
    string,
    Array<{ deckSlotIndex: 1 | 2 | 3; partId: string }>
  >();

  slotResults.forEach((res, idx) => {
    const deckSlotIndex = (idx + 1) as 1 | 2 | 3;
    for (const issue of res.issues) {
      issues.push({ ...issue, deckSlotIndex });
    }
    for (const part of res.resolvedParts) {
      const list = moldOccurrences.get(part.canonicalMoldId);
      const entry = { deckSlotIndex, partId: part.id };
      if (list) {
        list.push(entry);
      } else {
        moldOccurrences.set(part.canonicalMoldId, [entry]);
      }
    }
  });

  const duplicateMolds: Deck3on3ValidationResult['duplicateMolds'] = [];
  for (const [canonicalMoldId, occurrences] of moldOccurrences.entries()) {
    if (occurrences.length > 1) {
      duplicateMolds.push({ canonicalMoldId, occurrences });
      issues.push({
        code: 'DUPLICATE_MOLD_IN_3ON3',
        message: `3on3 uniqueness violation: mold "${canonicalMoldId}" is duplicated across deck slots ${occurrences.map((o) => `#${o.deckSlotIndex}(${o.partId})`).join(', ')}.`,
        partIds: occurrences.map((o) => o.partId),
      });
    }
  }

  return {
    valid: issues.length === 0,
    slotResults,
    duplicateMolds,
    issues,
  };
}

/**
 * Returns remaining hardware slots still required to finish a partial combo build.
 * Drives dynamic 2-to-6-slot UI forms purely from the capability contract.
 */
export function getRequiredRemainingSlots(
  selectedPartIds: readonly string[],
  catalog: PartCatalogMap = DEFAULT_PART_CATALOG,
): HardwareSlot[] {
  const provided = new Set<HardwareSlot>();
  const required = new Set<HardwareSlot>(CORE_REQUIRED_SLOTS);

  for (const id of selectedPartIds) {
    const part = catalog.get(id);
    if (!part) continue;
    for (const s of part.providesSlots) provided.add(s);
    for (const r of part.requiresSlots) required.add(r);
  }

  return [...required]
    .filter((slot) => !provided.has(slot))
    .sort((a, b) => SLOT_SORT_ORDER[a] - SLOT_SORT_ORDER[b]);
}

/**
 * Returns all catalog parts that can legally be added to a partial combo to satisfy `targetSlot`.
 */
export function getCompatiblePartsForSlot(
  selectedPartIds: readonly string[],
  targetSlot: HardwareSlot,
  catalog: PartCatalogMap = DEFAULT_PART_CATALOG,
  excludedMoldIds?: ReadonlySet<string>,
): PartDefinition[] {
  const selectedParts = selectedPartIds
    .map((id) => catalog.get(id))
    .filter((p): p is PartDefinition => p !== undefined);

  const alreadyProvided = new Set<HardwareSlot>();
  for (const p of selectedParts) {
    for (const s of p.providesSlots) alreadyProvided.add(s);
  }
  if (alreadyProvided.has(targetSlot)) {
    return [];
  }

  const results: PartDefinition[] = [];
  for (const candidate of catalog.values()) {
    if (!candidate.providesSlots.includes(targetSlot)) continue;
    if (selectedPartIds.includes(candidate.id)) continue;
    if (excludedMoldIds?.has(candidate.canonicalMoldId)) continue;

    // Must not collide on any already-provided slot
    if (candidate.providesSlots.some((s) => alreadyProvided.has(s))) continue;

    // Must not violate pairwise exclusions with any selected part
    const hasPairwiseExclusion = selectedParts.some(
      (sel) =>
        sel.pairwiseExclusions.includes(candidate.id) ||
        sel.pairwiseExclusions.includes(candidate.canonicalMoldId) ||
        candidate.pairwiseExclusions.includes(sel.id) ||
        candidate.pairwiseExclusions.includes(sel.canonicalMoldId),
    );
    if (hasPairwiseExclusion) continue;

    // Must satisfy ratchetConstraint in both directions
    let ratchetViolation = false;
    for (const sel of selectedParts) {
      if (
        sel.ratchetConstraint === 'SIMPLE_ONLY' &&
        candidate.providesSlots.includes('RATCHET') &&
        !(candidate.category === 'RATCHET' && candidate.ratchetKind === 'simple')
      ) {
        ratchetViolation = true;
      }
      if (
        candidate.ratchetConstraint === 'SIMPLE_ONLY' &&
        sel.providesSlots.includes('RATCHET') &&
        !(sel.category === 'RATCHET' && sel.ratchetKind === 'simple')
      ) {
        ratchetViolation = true;
      }
      if (
        sel.ratchetConstraint === 'FORBIDDEN' &&
        candidate.providesSlots.includes('RATCHET')
      ) {
        ratchetViolation = true;
      }
      if (
        candidate.ratchetConstraint === 'FORBIDDEN' &&
        sel.providesSlots.includes('RATCHET')
      ) {
        ratchetViolation = true;
      }
    }
    if (ratchetViolation) continue;

    results.push(candidate);
  }

  return results;
}
