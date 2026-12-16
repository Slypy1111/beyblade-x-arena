import type {
  DispatchableMatch,
  StadiumDispatchResult,
  StadiumStatus,
  StadiumUnit,
} from './types.js';

export function createStadiumPool(
  stadiumConfigs: readonly { stadiumId: string; name: string }[],
): StadiumUnit[] {
  const seen = new Set<string>();
  return stadiumConfigs.map((cfg) => {
    if (seen.has(cfg.stadiumId)) {
      throw new Error(`Duplicate stadiumId: ${cfg.stadiumId}`);
    }
    seen.add(cfg.stadiumId);
    return {
      stadiumId: cfg.stadiumId,
      name: cfg.name,
      status: 'IDLE',
      currentMatchId: null,
      activePlayerIds: [],
      judgeId: null,
      assignedAt: null,
      disputeReason: null,
    };
  });
}

/**
 * Pure auto-dispatcher assigning highest-priority ready matches to IDLE physical stadiums,
 * guaranteeing zero double-booked stadiums, matches, or players.
 */
export function dispatchNextMatches(
  stadiums: readonly StadiumUnit[],
  readyMatches: readonly DispatchableMatch[],
  nowIso: string,
): StadiumDispatchResult {
  const nextStadiums = stadiums.map((s) => ({ ...s, activePlayerIds: [...s.activePlayerIds] }));
  const assignedMatchIds = new Set<string>();
  const busyPlayers = new Set<string>();

  for (const s of nextStadiums) {
    if (s.currentMatchId) assignedMatchIds.add(s.currentMatchId);
    for (const pid of s.activePlayerIds) busyPlayers.add(pid);
  }

  // Sort ready matches by priority DESC -> readySinceIso ASC -> matchId ASC
  const queue = [...readyMatches]
    .filter((m) => !assignedMatchIds.has(m.matchId))
    .sort((a, b) => {
      if (b.priority !== a.priority) return b.priority - a.priority;
      const tA = a.readySinceIso ?? '';
      const tB = b.readySinceIso ?? '';
      if (tA !== tB) return tA.localeCompare(tB);
      return a.matchId.localeCompare(b.matchId);
    });

  const assignments: StadiumDispatchResult['assignments'] = [];
  const unassignedMatchIds: string[] = [];

  for (const match of queue) {
    if (busyPlayers.has(match.p1Id) || busyPlayers.has(match.p2Id)) {
      unassignedMatchIds.push(match.matchId);
      continue;
    }
    const freeStadium = nextStadiums.find((s) => s.status === 'IDLE');
    if (!freeStadium) {
      unassignedMatchIds.push(match.matchId);
      continue;
    }

    freeStadium.status = 'CALLED';
    freeStadium.currentMatchId = match.matchId;
    freeStadium.activePlayerIds = [match.p1Id, match.p2Id];
    freeStadium.assignedAt = nowIso;
    freeStadium.disputeReason = null;

    assignedMatchIds.add(match.matchId);
    busyPlayers.add(match.p1Id);
    busyPlayers.add(match.p2Id);

    assignments.push({
      stadiumId: freeStadium.stadiumId,
      matchId: match.matchId,
      p1Id: match.p1Id,
      p2Id: match.p2Id,
    });
  }

  return {
    stadiums: nextStadiums,
    assignments,
    unassignedMatchIds,
  };
}

function updateStadium(
  stadiums: readonly StadiumUnit[],
  stadiumId: string,
  updater: (s: StadiumUnit) => StadiumUnit,
): StadiumUnit[] {
  let found = false;
  const next = stadiums.map((s) => {
    if (s.stadiumId !== stadiumId) return { ...s, activePlayerIds: [...s.activePlayerIds] };
    found = true;
    return updater({ ...s, activePlayerIds: [...s.activePlayerIds] });
  });
  if (!found) {
    throw new Error(`Stadium "${stadiumId}" not found`);
  }
  return next;
}

export function startStadiumMatch(
  stadiums: readonly StadiumUnit[],
  stadiumId: string,
  judgeId: string,
): StadiumUnit[] {
  return updateStadium(stadiums, stadiumId, (s) => {
    if (s.status !== 'CALLED') {
      throw new Error(`Stadium "${stadiumId}" must be CALLED to start, got "${s.status}"`);
    }
    return {
      ...s,
      status: 'IN_PROGRESS',
      judgeId,
    };
  });
}

export function flagStadiumDispute(
  stadiums: readonly StadiumUnit[],
  stadiumId: string,
  reason: string,
): StadiumUnit[] {
  return updateStadium(stadiums, stadiumId, (s) => {
    if (s.status !== 'IN_PROGRESS' && s.status !== 'CALLED') {
      throw new Error(`Cannot dispute stadium "${stadiumId}" in status "${s.status}"`);
    }
    return {
      ...s,
      status: 'DISPUTED',
      disputeReason: reason,
    };
  });
}

export function resolveStadiumDispute(
  stadiums: readonly StadiumUnit[],
  stadiumId: string,
  resumeStatus: Extract<StadiumStatus, 'IN_PROGRESS' | 'IDLE'>,
): StadiumUnit[] {
  return updateStadium(stadiums, stadiumId, (s) => {
    if (s.status !== 'DISPUTED') {
      throw new Error(`Stadium "${stadiumId}" is not DISPUTED (current: "${s.status}")`);
    }
    if (resumeStatus === 'IDLE') {
      return {
        ...s,
        status: 'IDLE',
        currentMatchId: null,
        activePlayerIds: [],
        judgeId: null,
        assignedAt: null,
        disputeReason: null,
      };
    }
    return {
      ...s,
      status: 'IN_PROGRESS',
      disputeReason: null,
    };
  });
}

export function completeStadiumMatch(
  stadiums: readonly StadiumUnit[],
  stadiumId: string,
): StadiumUnit[] {
  return updateStadium(stadiums, stadiumId, (s) => {
    if (s.status !== 'IN_PROGRESS' && s.status !== 'CALLED') {
      throw new Error(`Cannot complete stadium "${stadiumId}" in status "${s.status}"`);
    }
    return {
      ...s,
      status: 'IDLE',
      currentMatchId: null,
      activePlayerIds: [],
      judgeId: null,
      assignedAt: null,
      disputeReason: null,
    };
  });
}
