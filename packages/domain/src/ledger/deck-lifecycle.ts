import { DEFAULT_PART_CATALOG, type PartCatalogMap } from '../parts/catalog.js';
import type { BeyComboInput, Deck3on3Input, Deck3on3ValidationResult } from '../parts/types.js';
import { validateDeck3on3 } from '../parts/validator.js';
import { hashCanonical } from '../utils/hash.js';
import type {
  DeckPhase,
  DeckSnapshot,
  DeckVisibilityPolicy,
  PlayerDeckRegistration,
} from './types.js';

export function createDeckRegistration(params: {
  registrationId: string;
  tournamentId: string;
  playerId: string;
  visibilityPolicy?: DeckVisibilityPolicy;
}): PlayerDeckRegistration {
  return {
    registrationId: params.registrationId,
    tournamentId: params.tournamentId,
    playerId: params.playerId,
    status: 'DRAFT',
    visibilityPolicy: params.visibilityPolicy ?? 'CLOSED_SWISS_OPEN_TOPCUT',
    draftSlots: null,
    phase1Snapshot: null,
    phase2DraftSlots: null,
    phase2Snapshot: null,
    phase2UnlockOpenedAt: null,
    phase2UnlockDeadlineAt: null,
    autoDroppedForMissingDeck: false,
  };
}

function cloneSlots(
  slots: readonly [BeyComboInput, BeyComboInput, BeyComboInput],
): [BeyComboInput, BeyComboInput, BeyComboInput] {
  return [
    { partIds: [...slots[0].partIds], label: slots[0].label },
    { partIds: [...slots[1].partIds], label: slots[1].label },
    { partIds: [...slots[2].partIds], label: slots[2].label },
  ];
}

function buildSnapshot(params: {
  registrationId: string;
  playerId: string;
  phase: DeckPhase;
  version: number;
  clonedFromSnapshotId: string | null;
  lockedAt: string;
  slots: Deck3on3Input['slots'];
  validation: Deck3on3ValidationResult;
}): DeckSnapshot {
  const canonicalSignatures: [string, string, string] = [
    params.validation.slotResults[0].canonicalSignature,
    params.validation.slotResults[1].canonicalSignature,
    params.validation.slotResults[2].canonicalSignature,
  ];
  const cloned = cloneSlots(params.slots);
  const contentHash = hashCanonical({
    canonicalSignatures,
    partIds: cloned.map((s) => s.partIds),
  });
  const snapshotId = `snap_${params.registrationId}_v${params.version}_${contentHash.slice(0, 10)}`;

  return {
    snapshotId,
    registrationId: params.registrationId,
    playerId: params.playerId,
    phase: params.phase,
    version: params.version,
    clonedFromSnapshotId: params.clonedFromSnapshotId,
    contentHash,
    lockedAt: params.lockedAt,
    slots: cloned,
    canonicalSignatures,
  };
}

/**
 * Validates and saves a player's 3on3 draft deck while registration is in DRAFT state.
 */
export function submitDraftDeck(
  registration: PlayerDeckRegistration,
  slots: Deck3on3Input['slots'],
  catalog: PartCatalogMap = DEFAULT_PART_CATALOG,
): { registration: PlayerDeckRegistration; validation: Deck3on3ValidationResult } {
  if (registration.status !== 'DRAFT') {
    throw new Error(
      `Cannot submit Phase 1 draft deck when status is "${registration.status}" (expected "DRAFT")`,
    );
  }
  const validation = validateDeck3on3({ slots }, catalog);
  if (!validation.valid) {
    return { registration, validation };
  }
  return {
    registration: {
      ...registration,
      draftSlots: cloneSlots(slots),
    },
    validation,
  };
}

/**
 * Seals all registrations at Swiss R1 lock: DRAFT -> PHASE_1_LOCKED.
 * Missing or invalid decklists trigger autoDroppedForMissingDeck = true.
 */
export function lockPhase1Decks(
  registrations: readonly PlayerDeckRegistration[],
  lockedAt: string,
  catalog: PartCatalogMap = DEFAULT_PART_CATALOG,
): {
  registrations: PlayerDeckRegistration[];
  lockedSnapshots: DeckSnapshot[];
  autoDroppedPlayerIds: string[];
} {
  const nextRegs: PlayerDeckRegistration[] = [];
  const lockedSnapshots: DeckSnapshot[] = [];
  const autoDroppedPlayerIds: string[] = [];

  for (const reg of registrations) {
    if (reg.status !== 'DRAFT') {
      nextRegs.push(reg);
      if (reg.phase1Snapshot) lockedSnapshots.push(reg.phase1Snapshot);
      continue;
    }

    if (!reg.draftSlots) {
      autoDroppedPlayerIds.push(reg.playerId);
      nextRegs.push({
        ...reg,
        status: 'PHASE_1_LOCKED',
        autoDroppedForMissingDeck: true,
      });
      continue;
    }

    const validation = validateDeck3on3({ slots: reg.draftSlots }, catalog);
    if (!validation.valid) {
      autoDroppedPlayerIds.push(reg.playerId);
      nextRegs.push({
        ...reg,
        status: 'PHASE_1_LOCKED',
        autoDroppedForMissingDeck: true,
      });
      continue;
    }

    const snapshot = buildSnapshot({
      registrationId: reg.registrationId,
      playerId: reg.playerId,
      phase: 'PHASE_1_SWISS',
      version: 1,
      clonedFromSnapshotId: null,
      lockedAt,
      slots: reg.draftSlots,
      validation,
    });
    lockedSnapshots.push(snapshot);
    nextRegs.push({
      ...reg,
      status: 'PHASE_1_LOCKED',
      phase1Snapshot: snapshot,
      autoDroppedForMissingDeck: false,
    });
  }

  return {
    registrations: nextRegs,
    lockedSnapshots,
    autoDroppedPlayerIds,
  };
}

/**
 * Opens PHASE_2_UNLOCK_WINDOW strictly for Top Cut qualifiers after Swiss finalization.
 * Non-qualifiers stay permanently sealed in PHASE_1_LOCKED.
 */
export function openPhase2UnlockWindow(
  registrations: readonly PlayerDeckRegistration[],
  qualifierPlayerIds: ReadonlySet<string>,
  openedAt: string,
  deadlineAt: string,
): PlayerDeckRegistration[] {
  return registrations.map((reg) => {
    if (!qualifierPlayerIds.has(reg.playerId)) {
      return reg;
    }
    if (reg.status !== 'PHASE_1_LOCKED' || !reg.phase1Snapshot) {
      throw new Error(
        `Qualifier "${reg.playerId}" cannot enter PHASE_2_UNLOCK_WINDOW from status "${reg.status}"`,
      );
    }
    return {
      ...reg,
      status: 'PHASE_2_UNLOCK_WINDOW',
      phase2UnlockOpenedAt: openedAt,
      phase2UnlockDeadlineAt: deadlineAt,
    };
  });
}

/**
 * Allows a Top Cut qualifier to submit an updated 3on3 deck during PHASE_2_UNLOCK_WINDOW.
 * Never mutates the immutable Phase 1 snapshot!
 */
export function submitPhase2Deck(
  registration: PlayerDeckRegistration,
  slots: Deck3on3Input['slots'],
  catalog: PartCatalogMap = DEFAULT_PART_CATALOG,
): { registration: PlayerDeckRegistration; validation: Deck3on3ValidationResult } {
  if (registration.status !== 'PHASE_2_UNLOCK_WINDOW') {
    throw new Error(
      `Cannot submit Phase 2 deck when status is "${registration.status}" (expected "PHASE_2_UNLOCK_WINDOW")`,
    );
  }
  const validation = validateDeck3on3({ slots }, catalog);
  if (!validation.valid) {
    return { registration, validation };
  }
  return {
    registration: {
      ...registration,
      phase2DraftSlots: cloneSlots(slots),
    },
    validation,
  };
}

/**
 * Locks Phase 2 decks before Top Cut R1: PHASE_2_UNLOCK_WINDOW -> PHASE_2_LOCKED.
 * Qualifiers who did NOT resubmit automatically clone their immutable Phase 1 snapshot
 * into a version-2 Phase 2 snapshot (preserving Phase 1 history untouched).
 */
export function lockPhase2Decks(
  registrations: readonly PlayerDeckRegistration[],
  lockedAt: string,
  catalog: PartCatalogMap = DEFAULT_PART_CATALOG,
): {
  registrations: PlayerDeckRegistration[];
  phase2Snapshots: DeckSnapshot[];
  autoClonedPlayerIds: string[];
  resubmittedPlayerIds: string[];
} {
  const nextRegs: PlayerDeckRegistration[] = [];
  const phase2Snapshots: DeckSnapshot[] = [];
  const autoClonedPlayerIds: string[] = [];
  const resubmittedPlayerIds: string[] = [];

  for (const reg of registrations) {
    if (reg.status !== 'PHASE_2_UNLOCK_WINDOW') {
      nextRegs.push(reg);
      continue;
    }
    if (!reg.phase1Snapshot) {
      throw new Error(`Registration "${reg.registrationId}" missing phase1Snapshot at Phase 2 lock`);
    }

    if (reg.phase2DraftSlots) {
      const validation = validateDeck3on3({ slots: reg.phase2DraftSlots }, catalog);
      if (!validation.valid) {
        throw new Error(
          `Invalid staged Phase 2 deck for player "${reg.playerId}": ${validation.issues.map((i) => i.code).join(', ')}`,
        );
      }
      const snap = buildSnapshot({
        registrationId: reg.registrationId,
        playerId: reg.playerId,
        phase: 'PHASE_2_TOPCUT',
        version: 2,
        clonedFromSnapshotId: null,
        lockedAt,
        slots: reg.phase2DraftSlots,
        validation,
      });
      phase2Snapshots.push(snap);
      resubmittedPlayerIds.push(reg.playerId);
      nextRegs.push({
        ...reg,
        status: 'PHASE_2_LOCKED',
        phase2Snapshot: snap,
      });
    } else {
      // Auto-clone Phase 1 snapshot into immutable Phase 2 snapshot
      const p1 = reg.phase1Snapshot;
      const clonedSnap: DeckSnapshot = {
        snapshotId: `snap_${reg.registrationId}_v2_clone_${p1.contentHash.slice(0, 10)}`,
        registrationId: reg.registrationId,
        playerId: reg.playerId,
        phase: 'PHASE_2_TOPCUT',
        version: 2,
        clonedFromSnapshotId: p1.snapshotId,
        contentHash: p1.contentHash,
        lockedAt,
        slots: cloneSlots(p1.slots),
        canonicalSignatures: [...p1.canonicalSignatures] as [string, string, string],
      };
      phase2Snapshots.push(clonedSnap);
      autoClonedPlayerIds.push(reg.playerId);
      nextRegs.push({
        ...reg,
        status: 'PHASE_2_LOCKED',
        phase2Snapshot: clonedSnap,
      });
    }
  }

  return {
    registrations: nextRegs,
    phase2Snapshots,
    autoClonedPlayerIds,
    resubmittedPlayerIds,
  };
}

/**
 * Enforces configured visibility policy (default CLOSED_SWISS_OPEN_TOPCUT).
 */
export function canViewDeckSnapshot(params: {
  policy: DeckVisibilityPolicy;
  snapshotPhase: DeckPhase;
  tournamentCurrentPhase: DeckPhase | 'COMPLETED';
  viewerRole: 'PLAYER' | 'SPECTATOR' | 'JUDGE' | 'TO';
  isOwner: boolean;
}): boolean {
  if (params.isOwner || params.viewerRole === 'JUDGE' || params.viewerRole === 'TO') {
    return true;
  }
  switch (params.policy) {
    case 'OPEN_ALL_PHASES':
      return true;
    case 'CLOSED_ALL_PHASES':
      return params.tournamentCurrentPhase === 'COMPLETED';
    case 'CLOSED_SWISS_OPEN_TOPCUT':
      if (params.tournamentCurrentPhase === 'COMPLETED') return true;
      return (
        params.snapshotPhase === 'PHASE_2_TOPCUT' &&
        params.tournamentCurrentPhase === 'PHASE_2_TOPCUT'
      );
  }
}

export function getActiveDeckSnapshotForPhase(
  registration: PlayerDeckRegistration,
  phase: DeckPhase,
): DeckSnapshot {
  const snap =
    phase === 'PHASE_1_SWISS' ? registration.phase1Snapshot : registration.phase2Snapshot;
  if (!snap) {
    throw new Error(
      `Player "${registration.playerId}" has no locked deck snapshot for phase "${phase}"`,
    );
  }
  return snap;
}
