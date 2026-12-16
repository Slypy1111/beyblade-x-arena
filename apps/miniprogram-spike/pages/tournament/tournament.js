const apiClient = require('../../utils/api-client');

const SCORE_PRESETS_4 = [
  { key: '4-0', win: 4, lose: 0, label: '4 : 0' },
  { key: '4-1', win: 4, lose: 1, label: '4 : 1' },
  { key: '4-2', win: 4, lose: 2, label: '4 : 2' },
  { key: '4-3', win: 4, lose: 3, label: '4 : 3' },
  { key: '5-2', win: 5, lose: 2, label: '5 : 2' },
  { key: '5-3', win: 5, lose: 3, label: '5 : 3' },
  { key: '6-3', win: 6, lose: 3, label: '6 : 3' }
];

const SCORE_PRESETS_7 = [
  { key: '7-0', win: 7, lose: 0, label: '7 : 0' },
  { key: '7-2', win: 7, lose: 2, label: '7 : 2' },
  { key: '7-3', win: 7, lose: 3, label: '7 : 3' },
  { key: '7-4', win: 7, lose: 4, label: '7 : 4' },
  { key: '7-5', win: 7, lose: 5, label: '7 : 5' },
  { key: '7-6', win: 7, lose: 6, label: '7 : 6' },
  { key: '8-5', win: 8, lose: 5, label: '8 : 5' },
  { key: '9-6', win: 9, lose: 6, label: '9 : 6' }
];

const FINISH_TYPES = [
  { key: 'XTREME', label: 'XTREME', zh: '極限勝', pts: '+3' },
  { key: 'BURST', label: 'BURST', zh: '爆裂勝', pts: '+2' },
  { key: 'OVER', label: 'OVER', zh: '擊飛勝', pts: '+2' },
  { key: 'SPIN', label: 'SPIN', zh: '持久勝', pts: '+1' }
];

function formatStatusLabel(status) {
  const map = {
    REGISTRATION_OPEN: '報名開放中',
    CHECK_IN: '現場報到中',
    SWISS: '初賽進行中',
    PHASE_2_UNLOCK_WINDOW: '決賽換陣階段',
    TOPCUT: '淘汰賽進行中',
    COMPLETED: '已完賽'
  };
  return map[status] || status || '進行中';
}

function formatTopCutFormatLabel(cfg) {
  if (!cfg) return 'Top Cut';
  const fmt = cfg.format || 'SPLIT_START_DE';
  if (fmt === 'SPLIT_START_DE') {
    return '勝敗分組雙敗 (' + String(cfg.upperCount || 0) + 'U+' + String(cfg.lowerCount || 0) + 'L · 復活甲)';
  }
  if (fmt === 'AFL_FINAL_EIGHT') {
    return 'AFL 8強賽制 (4U+4L · 復活甲)';
  }
  if (fmt === 'DOUBLE_ELIM') {
    return '雙敗淘汰賽 (' + String(cfg.upperCount || 0) + '人 · 復活甲)';
  }
  return '單敗淘汰賽 (Top ' + String((cfg.upperCount || 0) + (cfg.lowerCount || 0)) + ')';
}

function formatEntryStageLabel(entryStage) {
  const map = {
    SWISS_TO_TOPCUT: '瑞士輪',
    TIMED_RANKED_TO_TOPCUT: '限時排位',
    DIRECT_ELIM: '直接淘汰',
    ROUND_ROBIN: '單循環'
  };
  return map[entryStage] || '瑞士輪';
}

function formatBracketStatusLabel(status) {
  const map = {
    PENDING: '等待晉級',
    READY: '可開打',
    IN_PROGRESS: '對戰中',
    COMPLETED: '已完賽',
    SKIPPED: '輪空略過'
  };
  return map[status] || status || '';
}

function formatSeedSource(source) {
  if (!source) return '待定';
  if (source.type === 'SEED') return '種子 #' + String(source.seed);
  if (source.type === 'WINNER_OF') return '勝者(' + source.matchId + ')';
  if (source.type === 'LOSER_OF') return '敗者(' + source.matchId + ')';
  return '待定';
}

function formatShieldLabel(state) {
  if (state === 'ACTIVE') return '🛡️ 復活甲';
  if (state === 'CONSUMED') return '🛡️ 已破甲';
  return '';
}

function buildPlayerMap(players) {
  const map = {};
  if (!Array.isArray(players)) return map;
  for (let i = 0; i < players.length; i++) {
    const p = players[i];
    if (p && p.playerId) {
      map[p.playerId] = p;
    }
  }
  return map;
}

function formatDeckSummaryForPlayer(reg) {
  if (!reg) {
    return {
      statusLabel: '未登錄',
      redacted: false,
      slots: [],
      note: '尚未提交 3on3 牌組（開賽時可自動補齊）'
    };
  }

  const snap = reg.phase2Snapshot || reg.phase1Snapshot || null;
  if (snap && Array.isArray(snap.slots) && snap.slots.length > 0) {
    const sigs = Array.isArray(snap.canonicalSignatures) ? snap.canonicalSignatures : [];
    const slotTexts = [];
    for (let i = 0; i < snap.slots.length; i++) {
      const slot = snap.slots[i];
      const text =
        (slot && slot.label) ||
        sigs[i] ||
        (slot && Array.isArray(slot.partIds) ? slot.partIds.join(' / ') : 'Slot #' + String(i + 1));
      slotTexts.push(text);
    }
    return {
      statusLabel: reg.phase2Snapshot ? '決賽 3on3 已鎖定' : '初賽 3on3 已鎖定',
      redacted: false,
      slots: slotTexts,
      note: ''
    };
  }

  if (reg.phase1Redacted || reg.phase2Redacted) {
    return {
      statusLabel: '暗牌保護',
      redacted: true,
      slots: [],
      note: '🔒 瑞士輪採暗牌保密制，晉級淘汰賽後自動公開 3on3 牌組'
    };
  }

  if (reg.hasPhase1Deck || reg.hasPhase2Deck) {
    return {
      statusLabel: '已提交牌組',
      redacted: false,
      slots: [],
      note: '已登錄 3on3 牌組'
    };
  }

  return {
    statusLabel: '待提交',
    redacted: false,
    slots: [],
    note: '尚未提交 3on3 牌組（開賽時可自動補齊）'
  };
}

function buildMatchesForView(detail, selectedRoundNum) {
  const t = detail.tournament || {};
  const playerMap = buildPlayerMap(detail.players);
  const matchStates = detail.matchStates || {};
  const status = t.status || '';
  const entryStage = t.entryStage || 'SWISS_TO_TOPCUT';
  const defaultTarget = t.matchFormat === '3ON3_4_7' && status === 'TOPCUT' ? 7 : 4;

  function nameOf(pid, fallback) {
    if (!pid) return fallback || '待定';
    const p = playerMap[pid];
    return p ? p.name : pid;
  }

  // Case 1: TOPCUT or COMPLETED with bracket
  if ((status === 'TOPCUT' || status === 'COMPLETED') && detail.topCutBracket) {
    const br = detail.topCutBracket;
    const order = Array.isArray(br.matchOrder) ? br.matchOrder : Object.keys(br.matches || {});
    const list = [];
    for (let i = 0; i < order.length; i++) {
      const mId = order[i];
      const node = br.matches ? br.matches[mId] : null;
      if (!node || node.status === 'SKIPPED') continue;
      const ms = matchStates[mId] || null;
      const targetScore = ms && ms.targetScore ? ms.targetScore : defaultTarget;
      const p1Score = ms ? ms.p1Score : 0;
      const p2Score = ms ? ms.p2Score : 0;
      const hasScore = Boolean(ms && (ms.p1Score > 0 || ms.p2Score > 0 || ms.status === 'COMPLETED'));
      const completed = node.status === 'COMPLETED';
      const canScore = Boolean(node.p1Id && node.p2Id && !completed && status === 'TOPCUT');
      const priority =
        node.status === 'IN_PROGRESS' ? 0 : node.status === 'READY' ? 1 : completed ? 2 : 3;

      list.push({
        matchId: mId,
        phase: 'TOPCUT',
        priority: priority,
        tableLabel: mId,
        roundLabel: node.roundLabel || mId,
        lane: node.lane || 'UPPER',
        laneLabel:
          node.lane === 'FINALS' ? '總決賽' : node.lane === 'LOWER' ? '敗者組' : '勝者組',
        p1Id: node.p1Id || '',
        p2Id: node.p2Id || '',
        p1Name: nameOf(node.p1Id, formatSeedSource(node.p1Source)),
        p2Name: nameOf(node.p2Id, formatSeedSource(node.p2Source)),
        p1Shield: node.p1ShieldState || 'NONE',
        p2Shield: node.p2ShieldState || 'NONE',
        p1ShieldLabel: formatShieldLabel(node.p1ShieldState),
        p2ShieldLabel: formatShieldLabel(node.p2ShieldState),
        p1Score: p1Score,
        p2Score: p2Score,
        hasScore: hasScore,
        targetScore: targetScore,
        syncVersion: ms && typeof ms.syncVersion === 'number' ? ms.syncVersion : 0,
        winnerId: node.winnerId || '',
        isBye: false,
        completed: completed,
        canScore: canScore,
        statusLabel: formatBracketStatusLabel(node.status)
      });
    }
    list.sort(function (a, b) {
      return a.priority - b.priority;
    });
    return {
      matchMode: 'TOPCUT',
      roundTabs: [],
      activeRound: 0,
      matches: list
    };
  }

  // Case 2: ROUND_ROBIN
  if (entryStage === 'ROUND_ROBIN' && Array.isArray(detail.roundRobinRounds) && detail.roundRobinRounds.length > 0) {
    const rrResultsMap = {};
    const rrResults = Array.isArray(detail.roundRobinResults) ? detail.roundRobinResults : [];
    for (let i = 0; i < rrResults.length; i++) {
      rrResultsMap[rrResults[i].matchId] = rrResults[i];
    }

    const roundTabs = [];
    let firstIncompleteRound = detail.roundRobinRounds[0].round;
    let foundIncomplete = false;
    for (let r = 0; r < detail.roundRobinRounds.length; r++) {
      const rr = detail.roundRobinRounds[r];
      roundTabs.push({ round: rr.round, label: '第 ' + String(rr.round) + ' 輪' });
      if (!foundIncomplete) {
        const hasPending = (rr.pairings || []).some(function (p) {
          return !rrResultsMap[p.matchId];
        });
        if (hasPending) {
          firstIncompleteRound = rr.round;
          foundIncomplete = true;
        }
      }
    }

    const activeRound = selectedRoundNum > 0 ? selectedRoundNum : firstIncompleteRound;
    const roundObj =
      detail.roundRobinRounds.find(function (r) {
        return r.round === activeRound;
      }) || detail.roundRobinRounds[0];

    const list = (roundObj.pairings || []).map(function (p) {
      const res = rrResultsMap[p.matchId] || null;
      const ms = matchStates[p.matchId] || null;
      return {
        matchId: p.matchId,
        phase: 'ROUND_ROBIN',
        tableLabel: '#' + String(p.tableNumber) + ' 桌',
        roundLabel: '單循環 第 ' + String(roundObj.round) + ' 輪',
        lane: 'RR',
        laneLabel: '循環賽',
        p1Id: p.p1Id,
        p2Id: p.p2Id,
        p1Name: nameOf(p.p1Id),
        p2Name: nameOf(p.p2Id),
        p1Shield: 'NONE',
        p2Shield: 'NONE',
        p1ShieldLabel: '',
        p2ShieldLabel: '',
        p1Score: res ? res.p1Points : ms ? ms.p1Score : 0,
        p2Score: res ? res.p2Points : ms ? ms.p2Score : 0,
        hasScore: Boolean(res),
        targetScore: p.targetScore || 4,
        syncVersion: ms && typeof ms.syncVersion === 'number' ? ms.syncVersion : 0,
        winnerId: res ? res.winnerId : '',
        isBye: false,
        completed: Boolean(res),
        canScore: status === 'SWISS',
        statusLabel: res ? '已完成' : '待記分'
      };
    });

    return {
      matchMode: 'ROUND_ROBIN',
      roundTabs: roundTabs,
      activeRound: roundObj.round,
      matches: list
    };
  }

  // Case 3: TIMED_RANKED
  if (entryStage === 'TIMED_RANKED_TO_TOPCUT') {
    const active = Array.isArray(detail.timedRankedActiveMatches)
      ? detail.timedRankedActiveMatches
      : [];
    const list = active.map(function (m) {
      const ms = matchStates[m.matchId] || null;
      return {
        matchId: m.matchId,
        phase: 'TIMED_RANKED',
        tableLabel: '#' + String(m.tableNumber) + ' 桌',
        roundLabel: '限時排位賽 · 實時對局',
        lane: 'RANKED',
        laneLabel: '排位池',
        p1Id: m.p1Id,
        p2Id: m.p2Id,
        p1Name: nameOf(m.p1Id),
        p2Name: nameOf(m.p2Id),
        p1Shield: 'NONE',
        p2Shield: 'NONE',
        p1ShieldLabel: '',
        p2ShieldLabel: '',
        p1Score: ms ? ms.p1Score : 0,
        p2Score: ms ? ms.p2Score : 0,
        hasScore: false,
        targetScore: 4,
        syncVersion: ms && typeof ms.syncVersion === 'number' ? ms.syncVersion : 0,
        winnerId: '',
        isBye: false,
        completed: false,
        canScore: status === 'SWISS',
        statusLabel: '對戰中'
      };
    });

    return {
      matchMode: 'TIMED_RANKED',
      roundTabs: [],
      activeRound: 0,
      matches: list
    };
  }

  // Case 4: SWISS
  const swissRounds = Array.isArray(detail.swissRounds) ? detail.swissRounds : [];
  if (swissRounds.length === 0) {
    return {
      matchMode: 'SWISS',
      roundTabs: [],
      activeRound: 0,
      matches: []
    };
  }

  const roundTabs = swissRounds.map(function (r) {
    return { round: r.round, label: 'R' + String(r.round) };
  });
  const fallbackRound =
    t.currentSwissRound > 0 ? t.currentSwissRound : swissRounds[swissRounds.length - 1].round;
  const activeRound = selectedRoundNum > 0 ? selectedRoundNum : fallbackRound;
  const roundRec =
    swissRounds.find(function (r) {
      return r.round === activeRound;
    }) || swissRounds[swissRounds.length - 1];

  const resultMap = {};
  const results = Array.isArray(roundRec.results) ? roundRec.results : [];
  for (let i = 0; i < results.length; i++) {
    resultMap[results[i].matchId] = results[i];
  }

  const list = (roundRec.pairings || []).map(function (p) {
    const res = resultMap[p.matchId] || null;
    const ms = matchStates[p.matchId] || null;
    const isBye = Boolean(p.isBye || !p.p2Id);
    return {
      matchId: p.matchId,
      phase: 'SWISS',
      tableLabel: isBye ? 'BYE' : '#' + String(p.tableNumber) + ' 桌',
      roundLabel: '瑞士輪 第 ' + String(roundRec.round) + ' 輪',
      lane: 'SWISS',
      laneLabel: '瑞士輪',
      p1Id: p.p1Id,
      p2Id: p.p2Id || '',
      p1Name: nameOf(p.p1Id),
      p2Name: isBye ? '輪空勝 (+4)' : nameOf(p.p2Id),
      p1Shield: 'NONE',
      p2Shield: 'NONE',
      p1ShieldLabel: '',
      p2ShieldLabel: '',
      p1Score: res ? res.p1Points : ms ? ms.p1Score : 0,
      p2Score: res ? res.p2Points : ms ? ms.p2Score : 0,
      hasScore: Boolean(res),
      targetScore: ms && ms.targetScore ? ms.targetScore : 4,
      syncVersion: ms && typeof ms.syncVersion === 'number' ? ms.syncVersion : 0,
      winnerId: res ? res.winnerId : '',
      isBye: isBye,
      completed: Boolean(res || isBye),
      canScore: Boolean(!isBye && status === 'SWISS'),
      statusLabel: isBye ? '輪空勝' : res ? '已完成' : '待記分'
    };
  });

  return {
    matchMode: 'SWISS',
    roundTabs: roundTabs,
    activeRound: roundRec.round,
    matches: list
  };
}

function buildBracketLanes(detail) {
  const br = detail.topCutBracket;
  if (!br || !br.matches) {
    return { hasBracket: false, upper: [], lower: [], finals: [], podium: null };
  }

  const playerMap = buildPlayerMap(detail.players);
  const matchStates = detail.matchStates || {};
  const status = detail.tournament ? detail.tournament.status : '';
  const defaultTarget = detail.tournament && detail.tournament.matchFormat === '3ON3_4_7' ? 7 : 4;

  function nameOf(pid, fallback) {
    if (!pid) return fallback || '待定';
    const p = playerMap[pid];
    return p ? p.name : pid;
  }

  const order = Array.isArray(br.matchOrder) ? br.matchOrder : Object.keys(br.matches);
  const upper = [];
  const lower = [];
  const finals = [];

  for (let i = 0; i < order.length; i++) {
    const mId = order[i];
    const node = br.matches[mId];
    if (!node || node.status === 'SKIPPED') continue;
    const ms = matchStates[mId] || null;
    const card = {
      matchId: mId,
      phase: 'TOPCUT',
      round: node.round,
      roundLabel: node.roundLabel || mId,
      lane: node.lane,
      status: node.status,
      statusLabel: formatBracketStatusLabel(node.status),
      isConditionalReset: Boolean(node.isConditionalReset),
      p1Id: node.p1Id || '',
      p2Id: node.p2Id || '',
      p1Name: nameOf(node.p1Id, formatSeedSource(node.p1Source)),
      p2Name: nameOf(node.p2Id, formatSeedSource(node.p2Source)),
      p1Shield: node.p1ShieldState || 'NONE',
      p2Shield: node.p2ShieldState || 'NONE',
      p1ShieldLabel: formatShieldLabel(node.p1ShieldState),
      p2ShieldLabel: formatShieldLabel(node.p2ShieldState),
      p1Score: ms ? ms.p1Score : 0,
      p2Score: ms ? ms.p2Score : 0,
      hasScore: Boolean(ms && (ms.p1Score > 0 || ms.p2Score > 0 || ms.status === 'COMPLETED')),
      winnerId: node.winnerId || '',
      dropLabel: node.dropLabel || '',
      targetScore: ms && ms.targetScore ? ms.targetScore : defaultTarget,
      syncVersion: ms && typeof ms.syncVersion === 'number' ? ms.syncVersion : 0,
      canScore: Boolean(node.p1Id && node.p2Id && node.status !== 'COMPLETED' && status === 'TOPCUT')
    };

    if (node.lane === 'FINALS') {
      finals.push(card);
    } else if (node.lane === 'LOWER') {
      lower.push(card);
    } else {
      upper.push(card);
    }
  }

  let podium = null;
  if (br.championId) {
    podium = {
      championName: nameOf(br.championId),
      runnerUpName: br.runnerUpId ? nameOf(br.runnerUpId) : '',
      thirdPlaceName: br.thirdPlaceId ? nameOf(br.thirdPlaceId) : ''
    };
  }

  return {
    hasBracket: true,
    upper: upper,
    lower: lower,
    finals: finals,
    podium: podium
  };
}

function buildStandingsRows(detail) {
  const t = detail.tournament || {};
  const cutCfg = t.topCutConfig || {};
  const cutSize =
    cutCfg.format === 'AFL_FINAL_EIGHT'
      ? 8
      : (cutCfg.upperCount || 0) + (cutCfg.lowerCount || 0);

  if (detail.topCutBracket && Array.isArray(detail.unifiedFinalRankings) && detail.unifiedFinalRankings.length > 0) {
    return detail.unifiedFinalRankings.map(function (row) {
      return {
        playerId: row.playerId,
        rankLabel: '#' + String(row.rankLabel || row.finalRank),
        playerName: row.playerName || row.playerId,
        recordLabel: row.prelimRecordLabel || '-',
        scoreLabel:
          row.prelimScore !== null && row.prelimScore !== undefined
            ? String(row.prelimScore)
            : '-',
        subMetric: row.eliminatedRoundLabel || row.stageLabelZh || '',
        stageLabel: row.stageLabelZh || '淘汰賽',
        inCutZone: row.stageTag === 'TOPCUT'
      };
    });
  }

  if (t.entryStage === 'TIMED_RANKED_TO_TOPCUT' && Array.isArray(detail.timedRankedStandings)) {
    return detail.timedRankedStandings.map(function (row) {
      const deltaSign = row.ratingDelta > 0 ? '+' : '';
      return {
        playerId: row.playerId,
        rankLabel: '#' + String(row.rank),
        playerName: row.playerName || row.playerId,
        recordLabel: String(row.wins) + '-' + String(row.losses),
        scoreLabel: 'ELO ' + String(row.rating),
        subMetric: deltaSign + String(row.ratingDelta) + (row.qualified ? ' · 達標' : ' · 未滿場'),
        stageLabel: row.qualified ? '排位達標' : '排位賽',
        inCutZone: cutSize > 0 && row.rank <= cutSize && row.qualified
      };
    });
  }

  if (t.entryStage === 'ROUND_ROBIN' && Array.isArray(detail.roundRobinStandings)) {
    return detail.roundRobinStandings.map(function (row) {
      const diffSign = row.pointDiff > 0 ? '+' : '';
      return {
        playerId: row.playerId,
        rankLabel: '#' + String(row.rank),
        playerName: row.playerName || row.playerId,
        recordLabel: String(row.wins) + '-' + String(row.losses),
        scoreLabel: String(row.matchPoints) + ' pts',
        subMetric: '淨勝分 ' + diffSign + String(row.pointDiff),
        stageLabel: '循環賽',
        inCutZone: cutSize > 0 && row.rank <= cutSize
      };
    });
  }

  const swiss = Array.isArray(detail.swissStandings) ? detail.swissStandings : [];
  return swiss.map(function (row) {
    const omwPct = typeof row.omwPct === 'number' ? Math.round(row.omwPct * 100) : 0;
    const diffSign = row.netPointDiff > 0 ? '+' : '';
    return {
      playerId: row.playerId,
      rankLabel: '#' + String(row.rank),
      playerName: row.playerName || row.playerId,
      recordLabel: String(row.wins) + '-' + String(row.losses),
      scoreLabel: String(row.matchPoints) + ' pts',
      subMetric: 'OMW ' + String(omwPct) + '% · 淨分 ' + diffSign + String(row.netPointDiff),
      stageLabel: row.dropped ? '已退賽' : '瑞士輪',
      inCutZone: cutSize > 0 && row.rank <= cutSize && !row.dropped
    };
  });
}

function buildRosterCards(detail) {
  const players = Array.isArray(detail.players) ? detail.players : [];
  const regs = Array.isArray(detail.deckRegistrations) ? detail.deckRegistrations : [];
  const regMap = {};
  for (let i = 0; i < regs.length; i++) {
    if (regs[i] && regs[i].playerId) {
      regMap[regs[i].playerId] = regs[i];
    }
  }

  return players.map(function (p) {
    const deck = formatDeckSummaryForPlayer(regMap[p.playerId]);
    const isDropped = p.droppedAfterRound !== null && p.droppedAfterRound !== undefined;
    return {
      playerId: p.playerId,
      seed: p.initialSeed || 0,
      name: p.name || p.playerId,
      handle: p.handle || '',
      checkedIn: p.checkedIn === true,
      dropped: isDropped,
      ticketCode: p.checkInTicketCode || '',
      glickoRating: p.glickoRating || 1500,
      statusLabel: isDropped ? '已退賽' : p.checkedIn === true ? '已報到' : '未報到',
      deckStatusLabel: deck.statusLabel,
      deckSlots: deck.slots,
      deckNote: deck.note
    };
  });
}

Page({
  data: {
    tournamentId: '',
    joinCode: '',
    activeTab: 'matches',
    loading: false,
    busyAction: false,
    errorText: '',

    tournament: null,
    statusLabel: '',
    entryStageLabel: '',
    topCutFormatLabel: '',
    roundHeaderText: '',
    canEditRoster: false,
    canStartTournament: false,
    canAdvanceSwiss: false,
    canLaunchTopCut: false,
    canLockTopCutDecks: false,
    roundAdvanceGuard: null,

    // Tab 1: Matches
    matchMode: 'SWISS',
    roundTabs: [],
    selectedRound: 0,
    activeMatches: [],

    // Tab 2: Bracket & Standings
    hasBracket: false,
    upperMatches: [],
    lowerMatches: [],
    finalsMatches: [],
    podium: null,
    standingsRows: [],

    // Tab 3: Roster
    rosterCards: [],
    waitlistCount: 0,
    bulkText: '',
    bulkAutoCheckIn: true,
    bulkSubmitting: false,

    // Tap-to-score modal
    scoreModalOpen: false,
    scoringMatch: null,
    selectedWinnerSide: 'P1',
    scorePresets: SCORE_PRESETS_4,
    selectedPresetKey: '4-2',
    finishTypes: FINISH_TYPES,
    selectedFinishType: 'XTREME',
    submittingScore: false
  },

  onLoad(options) {
    const id = options && typeof options.id === 'string' ? decodeURIComponent(options.id).trim() : '';
    const code = options && typeof options.code === 'string' ? decodeURIComponent(options.code).trim().toUpperCase() : '';
    this.setData({
      tournamentId: id,
      joinCode: code
    });
    this.resolveAndLoadTournament(id, code);
  },

  onShow() {
    if (this.data.tournamentId && !this.data.loading) {
      this.loadTournament(this.data.tournamentId, true);
    }
  },

  onPullDownRefresh() {
    if (!this.data.tournamentId) {
      wx.stopPullDownRefresh();
      return;
    }
    this.loadTournament(this.data.tournamentId, false).then(function () {
      wx.stopPullDownRefresh();
    });
  },

  resolveAndLoadTournament(id, code) {
    const self = this;
    if (id) {
      this.loadTournament(id, false);
      return;
    }
    if (code) {
      this.setData({ loading: true, errorText: '' });
      apiClient
        .getJoinPreview(code)
        .then(function (preview) {
          if (preview && preview.tournamentId) {
            self.setData({
              tournamentId: preview.tournamentId,
              joinCode: preview.joinCode || code
            });
            return self.loadTournament(preview.tournamentId, false);
          }
          self.setData({ loading: false, errorText: '找不到此邀請碼對應的賽事' });
        })
        .catch(function (err) {
          self.setData({
            loading: false,
            errorText: err && err.message ? err.message : '查詢賽事失敗'
          });
        });
      return;
    }
    // Fallback to flagship HK demo tournament if opened directly without query params
    this.setData({ tournamentId: 'hk-mk-gp-35' });
    this.loadTournament('hk-mk-gp-35', false);
  },

  loadTournament(id, silent) {
    const self = this;
    if (!silent) {
      this.setData({ loading: true, errorText: '' });
    }
    return apiClient
      .getTournament(id)
      .then(function (detail) {
        self.applyDetail(detail);
      })
      .catch(function (err) {
        self.setData({
          loading: false,
          errorText: err && err.message ? err.message : '載入賽事資料失敗，請檢查網路連線'
        });
      });
  },

  applyDetail(detail) {
    const t = detail && detail.tournament ? detail.tournament : {};
    const status = t.status || '';
    const entryStage = t.entryStage || 'SWISS_TO_TOPCUT';
    const matchView = buildMatchesForView(detail, this.data.selectedRound);
    const bracketView = buildBracketLanes(detail);
    const standingsRows = buildStandingsRows(detail);
    const rosterCards = buildRosterCards(detail);

    let roundHeaderText = formatStatusLabel(status);
    if (status === 'TOPCUT') {
      roundHeaderText = '淘汰賽階段';
    } else if (status === 'COMPLETED') {
      roundHeaderText = '已完賽';
    } else if (entryStage === 'TIMED_RANKED_TO_TOPCUT') {
      roundHeaderText = '限時排位賽 · ELO 實時池';
    } else if (entryStage === 'ROUND_ROBIN' && t.swissRounds > 0) {
      roundHeaderText = '單循環 · 共 ' + String(t.swissRounds) + ' 輪';
    } else if (t.currentSwissRound > 0) {
      roundHeaderText =
        '瑞士輪 第 ' + String(t.currentSwissRound) + ' / ' + String(t.swissRounds || t.currentSwissRound) + ' 輪';
    }

    const canEditRoster = status === 'REGISTRATION_OPEN' || status === 'CHECK_IN';
    const canStartTournament = canEditRoster;
    const canAdvanceSwiss =
      status === 'SWISS' &&
      entryStage !== 'ROUND_ROBIN' &&
      entryStage !== 'TIMED_RANKED_TO_TOPCUT' &&
      t.currentSwissRound < (t.swissRounds || 0);
    const canLaunchTopCut = status === 'SWISS' && !detail.topCutBracket;
    const canLockTopCutDecks = status === 'PHASE_2_UNLOCK_WINDOW';

    this.rawDetail = detail;
    this.setData({
      loading: false,
      errorText: '',
      tournamentId: t.id || this.data.tournamentId,
      joinCode: t.joinCode || this.data.joinCode,
      tournament: t,
      statusLabel: formatStatusLabel(status),
      entryStageLabel: formatEntryStageLabel(entryStage),
      topCutFormatLabel: formatTopCutFormatLabel(t.topCutConfig),
      roundHeaderText: roundHeaderText,
      canEditRoster: canEditRoster,
      canStartTournament: canStartTournament,
      canAdvanceSwiss: canAdvanceSwiss,
      canLaunchTopCut: canLaunchTopCut,
      canLockTopCutDecks: canLockTopCutDecks,
      roundAdvanceGuard: detail.roundAdvanceGuard || null,

      matchMode: matchView.matchMode,
      roundTabs: matchView.roundTabs,
      selectedRound: matchView.activeRound,
      activeMatches: matchView.matches,

      hasBracket: bracketView.hasBracket,
      upperMatches: bracketView.upper,
      lowerMatches: bracketView.lower,
      finalsMatches: bracketView.finals,
      podium: bracketView.podium,
      standingsRows: standingsRows,

      rosterCards: rosterCards,
      waitlistCount: Array.isArray(detail.waitlist) ? detail.waitlist.length : 0
    });
  },

  onTabTap(evt) {
    const tab = evt.currentTarget && evt.currentTarget.dataset ? evt.currentTarget.dataset.tab : 'matches';
    this.setData({ activeTab: tab });
  },

  onSelectRoundTab(evt) {
    const r = Number(evt.currentTarget && evt.currentTarget.dataset ? evt.currentTarget.dataset.round : 0);
    if (!r || !this.rawDetail) return;
    const matchView = buildMatchesForView(this.rawDetail, r);
    this.setData({
      selectedRound: matchView.activeRound,
      activeMatches: matchView.matches
    });
  },

  onCopyJoinCode() {
    const code = this.data.joinCode;
    if (!code) return;
    wx.setClipboardData({
      data: code,
      success: function () {
        wx.showToast({
          title: '已複製邀請碼 ' + code,
          icon: 'success'
        });
      }
    });
  },

  onRefreshTap() {
    if (this.data.tournamentId) {
      this.loadTournament(this.data.tournamentId, false);
    }
  },

  onOpenJoinPage() {
    const code = this.data.joinCode;
    const url = code ? '/pages/join/join?code=' + encodeURIComponent(code) : '/pages/join/join';
    wx.navigateTo({ url: url });
  },

  // --- Tap-to-Score Picker ---

  onMatchTap(evt) {
    const matchId = evt.currentTarget && evt.currentTarget.dataset ? evt.currentTarget.dataset.matchId : '';
    const source = evt.currentTarget && evt.currentTarget.dataset ? evt.currentTarget.dataset.source : 'matches';
    if (!matchId) return;

    let found = null;
    if (source === 'bracket') {
      const allBr = this.data.upperMatches.concat(this.data.lowerMatches, this.data.finalsMatches);
      found = allBr.find(function (m) {
        return m.matchId === matchId;
      });
    } else {
      found = this.data.activeMatches.find(function (m) {
        return m.matchId === matchId;
      });
    }

    if (!found) return;
    if (found.isBye) {
      wx.showToast({ title: '輪空場次已自動勝出', icon: 'none' });
      return;
    }
    if (!found.p1Id || !found.p2Id) {
      wx.showToast({ title: '等待前一場晉級選手就位', icon: 'none' });
      return;
    }
    if (!found.canScore) {
      wx.showToast({ title: found.completed ? '此場次已完成記分' : '賽事目前無法記分', icon: 'none' });
      return;
    }

    const presets = found.targetScore >= 7 ? SCORE_PRESETS_7 : SCORE_PRESETS_4;
    const defaultPreset = found.targetScore >= 7 ? '7-4' : '4-2';

    this.setData({
      scoreModalOpen: true,
      scoringMatch: found,
      selectedWinnerSide: 'P1',
      scorePresets: presets,
      selectedPresetKey: defaultPreset,
      selectedFinishType: 'XTREME',
      submittingScore: false
    });
  },

  onCloseScoreModal() {
    if (this.data.submittingScore) return;
    this.setData({ scoreModalOpen: false, scoringMatch: null });
  },

  onNoop() {},

  onPickWinnerSide(evt) {
    const side = evt.currentTarget && evt.currentTarget.dataset ? evt.currentTarget.dataset.side : 'P1';
    this.setData({ selectedWinnerSide: side });
  },

  onPickScorePreset(evt) {
    const key = evt.currentTarget && evt.currentTarget.dataset ? evt.currentTarget.dataset.key : '';
    if (key) {
      this.setData({ selectedPresetKey: key });
    }
  },

  onPickFinishType(evt) {
    const finish = evt.currentTarget && evt.currentTarget.dataset ? evt.currentTarget.dataset.finish : 'XTREME';
    this.setData({ selectedFinishType: finish });
  },

  onConfirmScoreSubmit() {
    if (this.data.submittingScore || !this.data.scoringMatch) return;
    const m = this.data.scoringMatch;
    const presets = this.data.scorePresets;
    const presetKey = this.data.selectedPresetKey;
    const chosen =
      presets.find(function (p) {
        return p.key === presetKey;
      }) || presets[0];

    const winnerSide = this.data.selectedWinnerSide;
    const winnerId = winnerSide === 'P1' ? m.p1Id : m.p2Id;
    const p1Score = winnerSide === 'P1' ? chosen.win : chosen.lose;
    const p2Score = winnerSide === 'P2' ? chosen.win : chosen.lose;
    const finishType = this.data.selectedFinishType;
    const self = this;

    this.setData({ submittingScore: true, errorText: '' });

    apiClient
      .ensureAuthenticated({ fallbackRole: 'organizer' })
      .then(function () {
        return apiClient.submitMatchScore(self.data.tournamentId, m.matchId, {
          phase: m.phase,
          winnerId: winnerId,
          winnerSide: winnerSide,
          p1Score: p1Score,
          p2Score: p2Score,
          finishType: finishType,
          expectedVersion: m.syncVersion || 0,
          autoAdvance: false
        });
      })
      .then(function () {
        self.setData({
          submittingScore: false,
          scoreModalOpen: false,
          scoringMatch: null
        });
        wx.showToast({
          title: '比數已記錄 ' + String(p1Score) + ':' + String(p2Score),
          icon: 'success'
        });
        return self.loadTournament(self.data.tournamentId, true);
      })
      .catch(function (err) {
        self.setData({ submittingScore: false });
        wx.showModal({
          title: '記分未能送出',
          content: err && err.message ? err.message : '請確認你擁有此賽事的主辦或裁判權限',
          showCancel: false
        });
      });
  },

  // --- Tournament Lifecycle Actions ---

  onStartTournamentTap() {
    if (this.data.busyAction) return;
    const self = this;
    this.setData({ busyAction: true, errorText: '' });

    apiClient
      .ensureAuthenticated({ fallbackRole: 'organizer' })
      .then(function () {
        return apiClient.startTournament(self.data.tournamentId, {
          requireCheckedIn: false,
          autoFillMissingDecksForDemo: true
        });
      })
      .then(function (detail) {
        self.setData({ busyAction: false, selectedRound: 0 });
        self.applyDetail(detail);
        wx.showToast({ title: '已正式開賽！', icon: 'success' });
      })
      .catch(function (err) {
        self.setData({
          busyAction: false,
          errorText: err && err.message ? err.message : '開賽失敗，請確認至少有足夠選手報名'
        });
      });
  },

  onMatchmakeRankedTap() {
    if (this.data.busyAction) return;
    const self = this;
    this.setData({ busyAction: true, errorText: '' });

    apiClient
      .ensureAuthenticated({ fallbackRole: 'organizer' })
      .then(function () {
        return apiClient.matchmakeTimedRanked(self.data.tournamentId, { allowRematches: true });
      })
      .then(function (res) {
        self.setData({ busyAction: false });
        const count = res && Array.isArray(res.assignments) ? res.assignments.length : 0;
        wx.showToast({
          title: count > 0 ? '已配對 ' + String(count) + ' 桌開打' : '目前無可配對空桌',
          icon: count > 0 ? 'success' : 'none'
        });
        if (res && res.detail) {
          self.applyDetail(res.detail);
        } else {
          self.loadTournament(self.data.tournamentId, true);
        }
      })
      .catch(function (err) {
        self.setData({
          busyAction: false,
          errorText: err && err.message ? err.message : '排位配對失敗'
        });
      });
  },

  onAdvanceRoundTap() {
    if (this.data.busyAction) return;
    const self = this;
    this.setData({ busyAction: true, errorText: '' });

    apiClient
      .ensureAuthenticated({ fallbackRole: 'organizer' })
      .then(function () {
        return apiClient.advanceRound(self.data.tournamentId, { force: false });
      })
      .then(function (res) {
        self.setData({ busyAction: false, selectedRound: 0 });
        wx.showToast({
          title: res && res.alreadyFinalRound ? '瑞士輪已全數完結' : '已推進至第 ' + String(res.currentSwissRound) + ' 輪',
          icon: 'success'
        });
        return self.loadTournament(self.data.tournamentId, true);
      })
      .catch(function (err) {
        self.setData({ busyAction: false });
        if (err && err.code === 'ROUND_INCOMPLETE') {
          wx.showModal({
            title: '本輪尚有未完成桌次',
            content: (err.message || '仍有未記分對局') + '\n\n是否要強制推進至下一輪？',
            confirmText: '強制推進',
            cancelText: '返回記分',
            success: function (modalRes) {
              if (modalRes.confirm) {
                self.forceAdvanceRound();
              }
            }
          });
          return;
        }
        self.setData({
          errorText: err && err.message ? err.message : '推進下一輪失敗'
        });
      });
  },

  forceAdvanceRound() {
    const self = this;
    this.setData({ busyAction: true, errorText: '' });
    apiClient
      .advanceRound(this.data.tournamentId, { force: true })
      .then(function (res) {
        self.setData({ busyAction: false, selectedRound: 0 });
        wx.showToast({
          title: '已推進至第 ' + String(res.currentSwissRound) + ' 輪',
          icon: 'success'
        });
        return self.loadTournament(self.data.tournamentId, true);
      })
      .catch(function (err) {
        self.setData({
          busyAction: false,
          errorText: err && err.message ? err.message : '強制推進失敗'
        });
      });
  },

  onLaunchTopCutTap() {
    if (this.data.busyAction) return;
    const self = this;
    wx.showModal({
      title: '確認晉級淘汰賽',
      content: '將依目前即時排名生成「' + this.data.topCutFormatLabel + '」淘汰樹並鎖定決賽 3on3 牌組，立即開始淘汰賽？',
      confirmText: '立即晉級',
      cancelText: '取消',
      success: function (modalRes) {
        if (!modalRes.confirm) return;
        self.setData({ busyAction: true, errorText: '' });
        apiClient
          .ensureAuthenticated({ fallbackRole: 'organizer' })
          .then(function () {
            return apiClient.launchTopCut(self.data.tournamentId, {
              lockDecksImmediately: true
            });
          })
          .then(function () {
            self.setData({ busyAction: false, activeTab: 'bracket' });
            wx.showToast({ title: '已晉級淘汰賽！', icon: 'success' });
            return self.loadTournament(self.data.tournamentId, true);
          })
          .catch(function (err) {
            self.setData({
              busyAction: false,
              errorText: err && err.message ? err.message : '晉級淘汰賽失敗'
            });
          });
      }
    });
  },

  onLockTopCutDecksTap() {
    if (this.data.busyAction) return;
    const self = this;
    this.setData({ busyAction: true, errorText: '' });

    apiClient
      .ensureAuthenticated({ fallbackRole: 'organizer' })
      .then(function () {
        return apiClient.lockTopCutDecks(self.data.tournamentId);
      })
      .then(function () {
        self.setData({ busyAction: false, activeTab: 'matches' });
        wx.showToast({ title: '已鎖定牌組並開始淘汰賽', icon: 'success' });
        return self.loadTournament(self.data.tournamentId, true);
      })
      .catch(function (err) {
        self.setData({
          busyAction: false,
          errorText: err && err.message ? err.message : '鎖定決賽牌組失敗'
        });
      });
  },

  // --- Roster Check-In & Bulk Paste ---

  onBulkTextInput(evt) {
    this.setData({ bulkText: evt && evt.detail ? String(evt.detail.value || '') : '' });
  },

  onToggleBulkAutoCheckIn(evt) {
    this.setData({ bulkAutoCheckIn: Boolean(evt && evt.detail ? evt.detail.value : false) });
  },

  onSubmitBulkAdd() {
    if (this.data.bulkSubmitting) return;
    const raw = String(this.data.bulkText || '').trim();
    if (!raw) {
      wx.showToast({ title: '請先輸入或貼上選手名單', icon: 'none' });
      return;
    }

    const self = this;
    this.setData({ bulkSubmitting: true, errorText: '' });

    apiClient
      .ensureAuthenticated({ fallbackRole: 'organizer' })
      .then(function () {
        return apiClient.bulkAddPlayers(self.data.tournamentId, raw, {
          autoCheckIn: self.data.bulkAutoCheckIn
        });
      })
      .then(function (res) {
        const added = res && Array.isArray(res.addedPlayers) ? res.addedPlayers.length : 0;
        const wl = res && Array.isArray(res.waitlistedPlayers) ? res.waitlistedPlayers.length : 0;
        self.setData({ bulkSubmitting: false, bulkText: '' });
        wx.showToast({
          title: '已新增 ' + String(added) + ' 人' + (wl > 0 ? ' (候補 ' + String(wl) + ')' : ''),
          icon: 'success'
        });
        return self.loadTournament(self.data.tournamentId, true);
      })
      .catch(function (err) {
        self.setData({
          bulkSubmitting: false,
          errorText: err && err.message ? err.message : '批次新增選手失敗'
        });
      });
  },

  onTogglePlayerCheckIn(evt) {
    if (!this.data.canEditRoster || this.data.busyAction) return;
    const playerId = evt.currentTarget && evt.currentTarget.dataset ? evt.currentTarget.dataset.playerId : '';
    if (!playerId) return;

    const self = this;
    this.setData({ busyAction: true, errorText: '' });

    apiClient
      .ensureAuthenticated({ fallbackRole: 'organizer' })
      .then(function () {
        return apiClient.checkInPlayer(self.data.tournamentId, playerId, {
          action: 'TOGGLE_CHECK_IN'
        });
      })
      .then(function (res) {
        self.setData({ busyAction: false });
        const checked = res && res.checkedInPlayer && res.checkedInPlayer.checkedIn === true;
        wx.showToast({
          title: checked ? '已完成報到' : '已取消報到',
          icon: 'success'
        });
        return self.loadTournament(self.data.tournamentId, true);
      })
      .catch(function (err) {
        self.setData({
          busyAction: false,
          errorText: err && err.message ? err.message : '切換報到狀態失敗'
        });
      });
  }
});
