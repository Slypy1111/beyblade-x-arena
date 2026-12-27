import { describe, expect, it } from 'vitest';
import {
  CURATED_META_COMBOS,
  DEFAULT_PART_CATALOG,
  OFFICIAL_BOXED_SKUS,
  OFFICIAL_PARTS_CATALOG,
  advanceBracketMatch,
  adviseTournamentFormat,
  buildWizardRecommendation,
  calculateEloDelta,
  computeSwissStandings,
  computeTimedRankedStandings,
  computeUnifiedFinalRankings,
  createBracket,
  createPartSearchIndex,
  extractPlayerMatchHistory,
  getLegalTopCutOptions,
  getPlayedBracketMatchCount,
  getPlayerCountChips,
  getReadyBracketMatches,
  groupPartsByMold,
  isValidBeybladeMatchScore,
  normalizeWizardAnswers,
  pairSwissRound,
  validateCombo,
  validateDeck3on3,
  type MatchHistoryInputRecord,
  type SwissMatchResult,
  type SwissPlayerInput,
  type TimedRankedMatchInput,
} from '../index.js';

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('v3+ Parts Catalog (240+ parts incl. photographed atlas & collabs), Mold Grouping, Multi-Region Search, Boxed SKUs & Curated Meta Combos', () => {
  it('contains 240+ verified 2023-2026 parts with all required flagship, CX-14..19, collab, ratchet, bit & 6-locale aliases', () => {
    expect(OFFICIAL_PARTS_CATALOG.length).toBeGreaterThanOrEqual(240);
    expect(OFFICIAL_PARTS_CATALOG.length).toBeLessThanOrEqual(320);
    expect(DEFAULT_PART_CATALOG.size).toBe(OFFICIAL_PARTS_CATALOG.length);

    // Every catalog part carries a zhTW alias
    for (const part of OFFICIAL_PARTS_CATALOG) {
      expect(part.aliases.zhTW && part.aliases.zhTW.length > 0).toBe(true);
    }

    // Required flagship blades + UX/BX/CX expand + all ratchets + all bits
    const mustExistIds = [
      // UX Expand
      'ux19-bullet-griffon',
      'ux20-glory-valkyrie',
      'ux00-glory-valkyrie-blue',
      'ux21-hells-nether',
      'ux22-vanish-lucifer',
      // BX Expand
      'bx49-dran-strike',
      'bx50-hells-fang',
      'bx51-wizard-prism',
      'bx52-knight-aegis',
      'bx53-shark-fang',
      'bx54-tyranno-roar',
      // Iconic BX/UX
      'bx01-dran-sword',
      'bx02-hells-scythe',
      'bx03-wizard-arrow',
      'bx04-knight-shield',
      'bx14-shark-edge',
      'bx20-dran-dagger',
      'bx21-hells-chain',
      'bx23-phoenix-wing',
      'bx26-unicorn-sting',
      'bx31-tyranno-beat',
      'bx33-weiss-tiger',
      'bx34-cobalt-dragoon',
      'bx35-black-shell',
      'bx36-whale-wave',
      'bx00-cobalt-drake',
      'bx38-crimson-garuda',
      'ux00-aero-pegasus',
      'ux01-dran-buster',
      'ux02-hells-hammer',
      'ux03-wizard-rod',
      'ux03-wizard-rod-green',
      'ux05-shinobi-shadow',
      'ux06-leon-crest',
      'ux07-phoenix-rudder',
      'ux08-silver-wolf',
      'ux09-samurai-saber',
      'ux10-knight-mail',
      'ux11-impact-drake',
      'ux12-ghost-circle',
      'ux13-golem-rock',
      'ux14-shark-scale',
      'ux16-clock-mirage',
      // Complete Ratchets
      'ratchet-0-80',
      'ratchet-1-50',
      'ratchet-1-60',
      'ratchet-1-80',
      'ratchet-2-60',
      'ratchet-2-70',
      'ratchet-3-60',
      'ratchet-3-70',
      'ratchet-3-80',
      'ratchet-3-85',
      'ratchet-4-50',
      'ratchet-4-55',
      'ratchet-4-60',
      'ratchet-4-70',
      'ratchet-4-80',
      'ratchet-5-60',
      'ratchet-5-70',
      'ratchet-5-80',
      'ratchet-6-60',
      'ratchet-7-60',
      'ratchet-7-70',
      'ratchet-8-70',
      'ratchet-9-60',
      'ratchet-9-65',
      'ratchet-9-70',
      'ratchet-9-80',
      'ratchet-m-65',
      'ratchet-m-85',
      // Complete Bits
      'bit-f',
      'bit-lf',
      'bit-gf',
      'bit-r',
      'bit-lr',
      'bit-p',
      'bit-gp',
      'bit-t',
      'bit-ht',
      'bit-b',
      'bit-fb',
      'bit-o',
      'bit-lo',
      'bit-n',
      'bit-hn',
      'bit-un',
      'bit-h',
      'bit-e',
      'bit-w',
      'bit-z',
      'bit-ww',
      'bit-v',
      'bit-a',
      'bit-ra',
      'bit-g',
      'bit-c',
      'bit-db',
      'bit-k',
      'bit-l',
      'bit-i',
      'bit-mt',
      'bit-q',
      'bit-s',
      'bit-tr',
      'bit-op',
      // Photographed Atlas Expansion (BX/UX/X-Over, Collab, CX-14..19, Ratchets, Bits)
      'ratchet-0-60',
      'ratchet-7-55',
      'bit-wb',
      'bit-mn',
      'bit-gb',
      'cx14-metal-fortress',
      'cx14-over-guard',
      'cx-assist-vertical',
      'cx-chip-eva01',
      'cx-chip-tiga',
      'collab-iron-man',
      'collab-optimus-prime',
      'collab-jurassic-trex',
      'bx00-driger-slash',
    ];
    for (const id of mustExistIds) {
      expect(DEFAULT_PART_CATALOG.has(id), `Missing required part: ${id}`).toBe(true);
    }

    // Collab blades and chips are cleanly tagged with isCollab: true
    expect(DEFAULT_PART_CATALOG.get('collab-iron-man')?.isCollab).toBe(true);
    expect(DEFAULT_PART_CATALOG.get('cx-chip-eva01')?.isCollab).toBe(true);
    expect(DEFAULT_PART_CATALOG.get('ux03-wizard-rod')?.isCollab).toBeUndefined();
  });

  it('supports Mainland atlas aliases, Collab multi-region names, and CX exploded ring search', () => {
    const index = createPartSearchIndex();
    const checks: Array<[string, string]> = [
      ['1-60', 'ratchet:1-60'],
      ['核轮 1-60', 'ratchet:1-60'],
      ['时钟幽景', 'blade:clock-mirage'],
      ['暴龙节拍', 'blade:tyranno-beat'],
      ['钢铁侠', 'blade:iron-man'],
      ['鐵甲奇俠', 'blade:iron-man'],
      ['鋼鐵人', 'blade:iron-man'],
      ['柯博文', 'blade:optimus-prime'],
      ['初号机', 'cx-chip:eva01'],
      ['超越刃G', 'cx-over:guard'],
      ['副刃V', 'cx-assist:vertical'],
    ];
    for (const [query, expectedMold] of checks) {
      const hits = index.search(query);
      expect(hits.length, `Atlas query "${query}" returned 0 hits`).toBeGreaterThan(0);
      expect(hits[0]!.part.canonicalMoldId).toBe(expectedMold);
    }
  });

  it('supports hyphen-stripped (960 / wizardrod), zhTW (魔導神杖 / 鳳凰飛翼 / 鮫鯊鋒鰭), and 1-2 edit fuzzy search', () => {
    const index = createPartSearchIndex();

    // Hyphen-stripped & space-stripped exact matching
    expect(index.search('960')[0]!.part.id).toBe('ratchet-9-60');
    expect(index.search('160')[0]!.part.id).toBe('ratchet-1-60');
    expect(index.search('m85')[0]!.part.id).toBe('ratchet-m-85');
    expect(index.search('wizardrod')[0]!.part.canonicalMoldId).toBe('blade:wizard-rod');
    expect(index.search('dranbuster')[0]!.part.canonicalMoldId).toBe('blade:dran-buster');
    expect(index.search('ux20')[0]!.part.canonicalMoldId).toBe('blade:glory-valkyrie');
    expect(index.search('UX-15')[0]!.part.id).toBe('ux14-shark-scale');

    // Taiwan zhTW aliases
    const zhTwChecks: Array<[string, string]> = [
      ['魔導神杖', 'blade:wizard-rod'],
      ['鳳凰飛翼', 'blade:phoenix-wing'],
      ['鮫鯊鋒鰭', 'blade:shark-scale'],
      ['蒼穹飛馬', 'blade:aero-pegasus'],
      ['龍劍', 'blade:dran-sword'],
      ['暴龍重擊', 'blade:tyranno-beat'],
      ['鯨魚巨浪', 'blade:whale-wave'],
      ['武士軍刀', 'blade:samurai-saber'],
      ['騎士鎖甲', 'blade:knight-mail'],
      ['銀狼', 'blade:silver-wolf'],
      ['衝擊飛龍', 'blade:impact-drake'],
      ['榮耀戰神', 'blade:glory-valkyrie'],
    ];
    for (const [query, expectedMold] of zhTwChecks) {
      const hits = index.search(query);
      expect(hits.length, `zhTW query "${query}" returned 0 hits`).toBeGreaterThan(0);
      expect(hits[0]!.part.canonicalMoldId).toBe(expectedMold);
    }

    // 1-2 edit Damerau-Levenshtein fuzzy fallback
    expect(index.search('wizrd rod')[0]!.part.canonicalMoldId).toBe('blade:wizard-rod');
    expect(index.search('pheonix wing')[0]!.part.canonicalMoldId).toBe('blade:phoenix-wing');
    expect(index.search('dran bustr')[0]!.part.canonicalMoldId).toBe('blade:dran-buster');
    expect(index.search('shak scale')[0]!.part.canonicalMoldId).toBe('blade:shark-scale');
  });

  it('groups sibling colorways cleanly under 1 canonical mold via groupPartsByMold()', () => {
    const groups = groupPartsByMold(OFFICIAL_PARTS_CATALOG);
    const seenMolds = new Set(groups.map((g) => g.canonicalMoldId));
    expect(seenMolds.size).toBe(groups.length);
    expect(groups.length).toBeLessThan(OFFICIAL_PARTS_CATALOG.length);

    for (const moldId of [
      'blade:glory-valkyrie',
      'blade:wizard-rod',
      'blade:phoenix-wing',
      'blade:dran-sword',
      'blade:dran-buster',
      'blade:knight-mail',
    ]) {
      const group = groups.find((g) => g.canonicalMoldId === moldId);
      expect(group, `Expected grouped mold ${moldId}`).toBeDefined();
      expect(group!.colorways.length).toBeGreaterThanOrEqual(2);
      expect(group!.primaryPart.canonicalMoldId).toBe(moldId);
      expect(group!.weightRangeGrams).not.toBeNull();
    }
  });

  it('exports 32+ valid OFFICIAL_BOXED_SKUS and 20+ valid CURATED_META_COMBOS', () => {
    expect(OFFICIAL_BOXED_SKUS.length).toBeGreaterThanOrEqual(32);
    const skuCodes = new Set<string>();
    for (const sku of OFFICIAL_BOXED_SKUS) {
      expect(skuCodes.has(sku.skuCode)).toBe(false);
      skuCodes.add(sku.skuCode);
      const res = validateCombo({ partIds: [...sku.partIds] }, DEFAULT_PART_CATALOG);
      expect(res.valid, `Boxed SKU ${sku.skuCode} invalid: ${JSON.stringify(res.issues)}`).toBe(
        true,
      );
    }

    expect(CURATED_META_COMBOS.length).toBeGreaterThanOrEqual(20);
    const singles = CURATED_META_COMBOS.filter((c) => c.kind === 'SINGLE');
    const decks = CURATED_META_COMBOS.filter((c) => c.kind === 'DECK_3ON3');
    expect(singles.length).toBeGreaterThanOrEqual(15);
    expect(decks.length).toBeGreaterThanOrEqual(5);

    for (const combo of CURATED_META_COMBOS) {
      const singleCheck = validateCombo({ partIds: [...combo.partIds] }, DEFAULT_PART_CATALOG);
      expect(
        singleCheck.valid,
        `Meta combo ${combo.id} invalid: ${JSON.stringify(singleCheck.issues)}`,
      ).toBe(true);

      if (combo.kind === 'DECK_3ON3') {
        expect(combo.deckSlots).toBeDefined();
        const deckCheck = validateDeck3on3(
          {
            slots: [
              { partIds: [...combo.deckSlots![0]] },
              { partIds: [...combo.deckSlots![1]] },
              { partIds: [...combo.deckSlots![2]] },
            ],
          },
          DEFAULT_PART_CATALOG,
        );
        expect(
          deckCheck.valid,
          `Meta 3on3 deck ${combo.id} invalid: ${JSON.stringify(deckCheck.issues)}`,
        ).toBe(true);
      }

      for (const sub of combo.budgetSubstitutions) {
        expect(DEFAULT_PART_CATALOG.has(sub.replacePartId)).toBe(true);
        expect(DEFAULT_PART_CATALOG.has(sub.withPartId)).toBe(true);
      }
    }
  });
});

describe('v3 Bracket Topology — 20,000-Trial 8U+8L Single-Inversion Proof, 4U+4L Straight Parity & SINGLE_ELIM 3rd Place', () => {
  it('proves 0% rematches through LR4 across 20,000 random 8U+8L trials and uniform sum-17 LR2 / sum-13 LR3 chalk parity', () => {
    const seeds16 = Array.from({ length: 16 }, (_, i) => `S${i + 1}`);
    const seedNum = (id: string) => Number(id.slice(1));
    const baseBracket = createBracket({
      config: {
        format: 'SPLIT_START_DE',
        upperCount: 8,
        lowerCount: 8,
        grandFinalsPolicy: 'BRACKET_RESET',
        advantageType: 'POINT_PLUS_ONE',
      },
      seededPlayerIds: seeds16,
    });

    // 1. Chalk parity check (higher seed always wins)
    let chalk = baseBracket;
    while (!chalk.completed) {
      for (const m of getReadyBracketMatches(chalk)) {
        const winner = seedNum(m.p1Id!) < seedNum(m.p2Id!) ? m.p1Id! : m.p2Id!;
        chalk = advanceBracketMatch(chalk, m.matchId, winner);
      }
    }
    const lr2Pairs = ['LR2-1', 'LR2-2', 'LR2-3', 'LR2-4'].map((id) => {
      const m = chalk.matches[id]!;
      return [seedNum(m.p1Id!), seedNum(m.p2Id!)];
    });
    expect(lr2Pairs).toEqual([
      [8, 9],
      [5, 12],
      [7, 10],
      [6, 11],
    ]);
    for (const [a, b] of lr2Pairs) {
      expect(a! + b!).toBe(17);
    }

    const lr3Pairs = ['LR3-1', 'LR3-2'].map((id) => {
      const m = chalk.matches[id]!;
      return [seedNum(m.p1Id!), seedNum(m.p2Id!)];
    });
    expect(lr3Pairs).toEqual([
      [8, 5],
      [7, 6],
    ]);
    for (const [a, b] of lr3Pairs) {
      expect(a! + b!).toBe(13);
    }

    // 2. 20,000 randomized trials checking 0% rematches through LR4
    const rng = mulberry32(20260808);
    let lr2Rematches = 0;
    let lr3Rematches = 0;
    let lr4Rematches = 0;
    let lsfRematches = 0;

    for (let t = 0; t < 20_000; t++) {
      let state = baseBracket;
      const seenPairs = new Set<string>();

      while (!state.completed) {
        const ready = getReadyBracketMatches(state);
        for (const m of ready) {
          const p1 = m.p1Id!;
          const p2 = m.p2Id!;
          const key = p1 < p2 ? `${p1}::${p2}` : `${p2}::${p1}`;
          if (seenPairs.has(key)) {
            if (m.matchId.startsWith('LR2-')) lr2Rematches++;
            else if (m.matchId.startsWith('LR3-')) lr3Rematches++;
            else if (m.matchId.startsWith('LR4-')) lr4Rematches++;
            else if (m.matchId === 'LSF') lsfRematches++;
          }
          seenPairs.add(key);

          const winner = rng() < 0.5 ? p1 : p2;
          state = advanceBracketMatch(state, m.matchId, winner);
        }
      }
      const played = getPlayedBracketMatchCount(state);
      expect(played === 22 || played === 23).toBe(true);
    }

    expect(lr2Rematches).toBe(0);
    expect(lr3Rematches).toBe(0);
    expect(lr4Rematches).toBe(0);
    // Earliest mathematical rematch occurs at LSF (~12.5% of trials)
    expect(lsfRematches).toBeGreaterThan(2000);
    expect(lsfRematches).toBeLessThan(3000);
  });

  it('proves 4U+4L straight drop has sum-9 chalk parity (#4v#5, #3v#6) and 0% rematches through LSF', () => {
    const seeds8 = Array.from({ length: 8 }, (_, i) => `S${i + 1}`);
    const seedNum = (id: string) => Number(id.slice(1));
    const base = createBracket({
      config: {
        format: 'SPLIT_START_DE',
        upperCount: 4,
        lowerCount: 4,
        grandFinalsPolicy: 'BRACKET_RESET',
        advantageType: 'POINT_PLUS_ONE',
      },
      seededPlayerIds: seeds8,
    });

    // Chalk check
    let chalk = base;
    while (!chalk.completed) {
      for (const m of getReadyBracketMatches(chalk)) {
        const winner = seedNum(m.p1Id!) < seedNum(m.p2Id!) ? m.p1Id! : m.p2Id!;
        chalk = advanceBracketMatch(chalk, m.matchId, winner);
      }
    }
    expect([seedNum(chalk.matches['LR2-1']!.p1Id!), seedNum(chalk.matches['LR2-1']!.p2Id!)]).toEqual([
      4, 5,
    ]);
    expect([seedNum(chalk.matches['LR2-2']!.p1Id!), seedNum(chalk.matches['LR2-2']!.p2Id!)]).toEqual([
      3, 6,
    ]);

    // 5,000 random trials verifying 0% rematches through LSF
    const rng = mulberry32(4404);
    let preLfRematches = 0;
    for (let t = 0; t < 5000; t++) {
      let state = base;
      const seenPairs = new Set<string>();
      while (!state.completed) {
        for (const m of getReadyBracketMatches(state)) {
          const p1 = m.p1Id!;
          const p2 = m.p2Id!;
          const key = p1 < p2 ? `${p1}::${p2}` : `${p2}::${p1}`;
          if (seenPairs.has(key) && (m.matchId.startsWith('LR2-') || m.matchId === 'LSF')) {
            preLfRematches++;
          }
          seenPairs.add(key);
          state = advanceBracketMatch(state, m.matchId, rng() < 0.5 ? p1 : p2);
        }
      }
    }
    expect(preLfRematches).toBe(0);
  });

  it('resolves SINGLE_ELIM THIRD_PLACE (季軍賽) in both GF-first and 3rd-place-first completion orders', () => {
    const seeds8 = Array.from({ length: 8 }, (_, i) => `P${i + 1}`);
    const b = createBracket({
      config: {
        format: 'SINGLE_ELIM',
        upperCount: 8,
        lowerCount: 0,
        grandFinalsPolicy: 'SINGLE_SET_ADVANTAGE',
        advantageType: 'ORDER_PRIORITY',
      },
      seededPlayerIds: seeds8,
    });
    expect(b.includeThirdPlace).toBe(true);
    expect(b.matches['THIRD_PLACE']).toBeDefined();
    expect(b.expectedBaseMatches).toBe(8);

    // Play QFs + SFs
    let state = b;
    for (const qfId of ['SE-R1-1', 'SE-R1-2', 'SE-R1-3', 'SE-R1-4']) {
      state = advanceBracketMatch(state, qfId, state.matches[qfId]!.p1Id!);
    }
    state = advanceBracketMatch(state, 'SE-R2-1', state.matches['SE-R2-1']!.p1Id!); // P1 beats P4
    state = advanceBracketMatch(state, 'SE-R2-2', state.matches['SE-R2-2']!.p1Id!); // P2 beats P3

    expect(state.matches['GF']!.status).toBe('READY');
    expect(state.matches['THIRD_PLACE']!.status).toBe('READY');
    expect(state.matches['THIRD_PLACE']!.p1Id).toBe('P4');
    expect(state.matches['THIRD_PLACE']!.p2Id).toBe('P3');

    // Order A: GF finishes BEFORE THIRD_PLACE -> bracket must stay incomplete until THIRD_PLACE ends!
    const afterGfFirst = advanceBracketMatch(state, 'GF', 'P1');
    expect(afterGfFirst.completed).toBe(false);
    expect(afterGfFirst.championId).toBe('P1');
    expect(afterGfFirst.runnerUpId).toBe('P2');

    const doneOrderA = advanceBracketMatch(afterGfFirst, 'THIRD_PLACE', 'P3');
    expect(doneOrderA.completed).toBe(true);
    expect(doneOrderA.thirdPlaceId).toBe('P3');
    expect(doneOrderA.fourthPlaceId).toBe('P4');

    // Order B: THIRD_PLACE finishes BEFORE GF -> bracket stays incomplete until GF ends!
    const afterThirdFirst = advanceBracketMatch(state, 'THIRD_PLACE', 'P4');
    expect(afterThirdFirst.completed).toBe(false);
    expect(afterThirdFirst.thirdPlaceId).toBe('P4');
    expect(afterThirdFirst.fourthPlaceId).toBe('P3');

    const doneOrderB = advanceBracketMatch(afterThirdFirst, 'GF', 'P2');
    expect(doneOrderB.completed).toBe(true);
    expect(doneOrderB.championId).toBe('P2');
    expect(doneOrderB.runnerUpId).toBe('P1');
  });
});

describe('v3 Real Tournament Scenarios — MOMO杯 18-Player 5R Swiss & UX10 19-Player Timed Ranked ELO', () => {
  it('reproduces MOMO杯 18-player 5R Swiss composite score, overkill scores, Top 8 + 季軍賽, Unified Rankings & Match History', () => {
    // Verify legal Beyblade X overkill scores on a 4-point target match
    expect(isValidBeybladeMatchScore(5, 0, 4)).toBe(true);
    expect(isValidBeybladeMatchScore(5, 1, 4)).toBe(true);
    expect(isValidBeybladeMatchScore(3, 6, 4)).toBe(true);
    expect(isValidBeybladeMatchScore(0, 6, 4)).toBe(true);
    expect(isValidBeybladeMatchScore(7, 0, 4)).toBe(false); // unreachable in 4pt match (+3 max from 3 = 6)
    expect(isValidBeybladeMatchScore(4, 4, 4)).toBe(false);

    const players: SwissPlayerInput[] = Array.from({ length: 18 }, (_, i) => ({
      playerId: `MOMO-${String(i + 1).padStart(2, '0')}`,
      initialSeed: i + 1,
    }));

    const rng = mulberry32(1805);
    const overkillSamples: Array<[number, number]> = [
      [5, 0],
      [5, 1],
      [6, 3],
      [6, 0],
      [4, 2],
      [4, 1],
      [4, 3],
    ];
    const results: SwissMatchResult[] = [];
    const historyRecords: MatchHistoryInputRecord[] = [];
    let seq = 1;

    for (let r = 1; r <= 5; r++) {
      const paired = pairSwissRound({
        round: r,
        players,
        previousResults: results,
        standingsOptions: { maxPointDiffPerMatch: 6 },
        matchIdPrefix: 'MOMO',
      });
      expect(paired.rematchFallbackUsed).toBe(false);
      expect(paired.pairings).toHaveLength(9);

      for (const m of paired.pairings) {
        const [winPts, losePts] = overkillSamples[Math.floor(rng() * overkillSamples.length)]!;
        const p1Wins = rng() < 0.55;
        const p1Points = p1Wins ? winPts : losePts;
        const p2Points = p1Wins ? losePts : winPts;
        const winnerId = p1Wins ? m.p1Id : m.p2Id!;

        results.push({
          matchId: m.matchId,
          round: r,
          p1Id: m.p1Id,
          p2Id: m.p2Id,
          winnerId,
          p1Points,
          p2Points,
          isBye: false,
        });
        historyRecords.push({
          matchId: m.matchId,
          stage: 'SWISS',
          round: r,
          tableNumber: m.tableNumber,
          p1Id: m.p1Id,
          p2Id: m.p2Id,
          winnerId,
          p1Points,
          p2Points,
          seq: seq++,
        });
      }
    }

    const standings = computeSwissStandings(players, results, { maxPointDiffPerMatch: 6 });
    expect(standings).toHaveLength(18);

    // Verify swissCompositeScore range & strict tiebreaker-order preservation across all 18 rows
    for (let i = 0; i < standings.length; i++) {
      const row = standings[i]!;
      expect(row.swissCompositeScore).toBeGreaterThanOrEqual(row.wins * 300);
      expect(row.swissCompositeScore).toBeLessThanOrEqual(row.wins * 300 + 99.99);
      if (i > 0) {
        expect(standings[i - 1]!.swissCompositeScore).toBeGreaterThanOrEqual(
          row.swissCompositeScore,
        );
      }
    }
    // Verify 4-win and 3-win bands look like real MOMO杯 composite scores (12xx.xx / 9xx.xx)
    const fourWinRow = standings.find((r) => r.wins === 4);
    const threeWinRow = standings.find((r) => r.wins === 3);
    if (fourWinRow) {
      expect(fourWinRow.swissCompositeScore).toBeGreaterThan(1230);
      expect(fourWinRow.swissCompositeScore).toBeLessThan(1300);
    }
    if (threeWinRow) {
      expect(threeWinRow.swissCompositeScore).toBeGreaterThan(930);
      expect(threeWinRow.swissCompositeScore).toBeLessThan(1000);
    }

    // Top 8 Single Elim + 季軍賽
    const top8Seeds = standings.slice(0, 8).map((s) => s.playerId);
    let bracket = createBracket({
      config: {
        format: 'SINGLE_ELIM',
        upperCount: 8,
        lowerCount: 0,
        grandFinalsPolicy: 'SINGLE_SET_ADVANTAGE',
        advantageType: 'ORDER_PRIORITY',
        includeThirdPlace: true,
      },
      seededPlayerIds: top8Seeds,
    });

    while (!bracket.completed) {
      for (const m of getReadyBracketMatches(bracket)) {
        const winnerId = rng() < 0.5 ? m.p1Id! : m.p2Id!;
        const p1Points = winnerId === m.p1Id ? 7 : 4;
        const p2Points = winnerId === m.p2Id ? 7 : 4;
        historyRecords.push({
          matchId: m.matchId,
          stage: 'TOPCUT',
          round: m.round,
          roundLabel: m.roundLabel,
          p1Id: m.p1Id!,
          p2Id: m.p2Id!,
          winnerId,
          p1Points,
          p2Points,
          seq: seq++,
        });
        bracket = advanceBracketMatch(bracket, m.matchId, winnerId);
      }
    }

    const unified = computeUnifiedFinalRankings({
      bracket,
      swissStandings: standings,
      prelimStage: 'SWISS',
    });
    expect(unified).toHaveLength(18);
    expect(unified[0]!.playerId).toBe(bracket.championId);
    expect(unified[0]!.eliminatedRoundLabel).toBe('冠軍');
    expect(unified[1]!.playerId).toBe(bracket.runnerUpId);
    expect(unified[1]!.eliminatedRoundLabel).toBe('亞軍');
    expect(unified[2]!.playerId).toBe(bracket.thirdPlaceId);
    expect(unified[2]!.eliminatedRoundLabel).toBe('季軍');
    expect(unified[3]!.playerId).toBe(bracket.fourthPlaceId);
    expect(unified[3]!.eliminatedRoundLabel).toBe('殿軍');
    expect(unified.slice(0, 8).every((r) => r.stageTag === 'TOPCUT' && r.stageLabelZh === '淘汰賽')).toBe(
      true,
    );
    expect(unified.slice(4, 8).every((r) => r.rankLabel === '5-8')).toBe(true);
    expect(unified.slice(8).every((r) => r.stageTag === 'SWISS' && r.stageLabelZh === '瑞士輪')).toBe(
      true,
    );

    // Champion's match history should be newest-first: Top Cut GF -> SF -> QF -> Swiss R5..R1
    const champHistory = extractPlayerMatchHistory({
      playerId: bracket.championId!,
      matches: historyRecords,
    });
    expect(champHistory).toHaveLength(8); // 5 Swiss + 3 Top Cut
    expect(champHistory[0]!.stage).toBe('TOPCUT');
    expect(champHistory[0]!.matchId).toBe('GF');
    expect(champHistory[3]!.stage).toBe('SWISS');
    expect(champHistory[3]!.round).toBe(5);
    expect(champHistory[7]!.round).toBe(1);
  });

  it('reproduces UX10 19-player Timed Ranked ELO (1500 start, max ±21, min 5 matches; unqualified #19 sorted below qualified)', () => {
    expect(calculateEloDelta(1500, 1500)).toBe(16);
    expect(calculateEloDelta(1300, 1700)).toBe(21); // Capped at maxDelta=21!
    expect(calculateEloDelta(1700, 1300)).toBeGreaterThanOrEqual(1);

    const players = Array.from({ length: 19 }, (_, i) => ({
      playerId: i === 18 ? 'UX10-19-JUE' : `UX10-${String(i + 1).padStart(2, '0')}`,
      initialSeed: i + 1,
    }));

    const rng = mulberry32(1205);
    const matches: TimedRankedMatchInput[] = [];
    let matchSeq = 1;

    // Players 1..17 play 6 matches each (all >= 5 qualified!)
    // Player 18 plays only 3 matches (wins all 3 -> rating > 1500, but < 5 matches -> unqualified!)
    // Player 19 ('UX10-19-JUE') plays 0 matches (0-0, 1500 -> unqualified at rank #19!)
    for (let round = 0; round < 6; round++) {
      for (let i = 0; i < 16; i += 2) {
        const idxA = (i + round) % 17;
        const idxB = (i + 1 + round) % 17;
        const p1Id = players[idxA]!.playerId;
        const p2Id = players[idxB]!.playerId;
        const p1Wins = rng() < 0.52;
        matches.push({
          matchId: `TR-${matchSeq}`,
          p1Id,
          p2Id,
          winnerId: p1Wins ? p1Id : p2Id,
          p1Points: p1Wins ? 4 : 1,
          p2Points: p1Wins ? 1 : 4,
          seq: matchSeq++,
        });
      }
    }
    // Give player 18 3 wins (unqualified because < 5 matches, even though rating > 1500!)
    for (let k = 0; k < 3; k++) {
      matches.push({
        matchId: `TR-${matchSeq}`,
        p1Id: players[17]!.playerId,
        p2Id: players[k]!.playerId,
        winnerId: players[17]!.playerId,
        p1Points: 4,
        p2Points: 0,
        seq: matchSeq++,
      });
    }

    const result = computeTimedRankedStandings(players, matches, {
      initialRating: 1500,
      maxDelta: 21,
      minValidMatches: 5,
    });

    // Zero-sum ELO pool conservation + every match delta bounded within [1, 21]
    const totalRating = result.standings.reduce((acc, r) => acc + r.rating, 0);
    expect(totalRating).toBe(19 * 1500);
    for (const d of result.matchDeltas) {
      expect(Math.abs(d.p1Delta)).toBeGreaterThanOrEqual(1);
      expect(Math.abs(d.p1Delta)).toBeLessThanOrEqual(21);
      expect(d.p1Delta + d.p2Delta).toBe(0);
    }

    // Qualified players (1..17) strictly above unqualified players (18 & 19)
    expect(result.standings.slice(0, 17).every((r) => r.qualified)).toBe(true);
    expect(result.standings[17]!.playerId).toBe('UX10-18');
    expect(result.standings[17]!.qualified).toBe(false);
    expect(result.standings[17]!.rating).toBeGreaterThan(1500);
    expect(result.standings[18]!.playerId).toBe('UX10-19-JUE');
    expect(result.standings[18]!.qualified).toBe(false);
    expect(result.standings[18]!.matchesPlayed).toBe(0);
    expect(result.standings[18]!.rating).toBe(1500);
    expect(result.standings[18]!.rank).toBe(19);

    // Top 8 SE + 季軍賽 -> Unified Final Rankings
    const top8 = result.standings.slice(0, 8).map((r) => r.playerId);
    let bracket = createBracket({
      config: {
        format: 'SINGLE_ELIM',
        upperCount: 8,
        lowerCount: 0,
        grandFinalsPolicy: 'SINGLE_SET_ADVANTAGE',
        advantageType: 'ORDER_PRIORITY',
      },
      seededPlayerIds: top8,
    });
    while (!bracket.completed) {
      for (const m of getReadyBracketMatches(bracket)) {
        bracket = advanceBracketMatch(bracket, m.matchId, m.p1Id!);
      }
    }

    const unified = computeUnifiedFinalRankings({
      bracket,
      timedRankedStandings: result.standings,
      prelimStage: 'TIMED_RANKED',
    });
    expect(unified).toHaveLength(19);
    expect(unified.slice(0, 8).every((r) => r.stageTag === 'TOPCUT')).toBe(true);
    expect(unified.slice(8).every((r) => r.stageTag === 'TIMED_RANKED' && r.stageLabelZh === '排位賽')).toBe(
      true,
    );
    expect(unified[18]!.playerId).toBe('UX10-19-JUE');
    expect(unified[18]!.eliminatedRoundLabel).toBe('未滿有效場次');
  });
});

describe('v3 Power-of-2 Wizard & Recommendation Guardrails (Fixes #68 & #70)', () => {
  it('enforces DIRECT_ELIM min-4, power-of-2 chips, explicit non-pow2 bye warning/reroute & clean pow2 copy', () => {
    expect(getPlayerCountChips('DIRECT_ELIM')).toEqual([4, 8, 16, 32, 64, 128]);

    // N=3 blocked for DIRECT_ELIM -> auto-routed to ROUND_ROBIN
    const opt3 = getLegalTopCutOptions('DIRECT_ELIM', 3);
    expect(opt3.requiresEntryStageReroute).toBe(true);
    expect(opt3.suggestedEntryStages).toEqual(['ROUND_ROBIN']);
    expect(normalizeWizardAnswers({ entryStage: 'DIRECT_ELIM', playerCount: 3 }).answers.entryStage).toBe(
      'ROUND_ROBIN',
    );

    // Non-pow2 N=35 -> 29 byes, explicit directElimByeWarning + reroute to SWISS_TO_TOPCUT / TIMED_RANKED
    const rec35 = buildWizardRecommendation({
      entryStage: 'DIRECT_ELIM',
      playerCount: 35,
      topCutFormat: 'SINGLE_ELIM',
    });
    expect(rec35.directElimByeWarning).not.toBeNull();
    expect(rec35.directElimByeWarning!.r1Byes).toBe(29);
    expect(rec35.directElimByeWarning!.r1RealMatches).toBe(3);
    expect(rec35.directElimByeWarning!.rerouteOptions.some((o) => o.entryStage === 'SWISS_TO_TOPCUT')).toBe(
      true,
    );
    expect(
      rec35.directElimByeWarning!.rerouteOptions.some((o) => o.entryStage === 'TIMED_RANKED_TO_TOPCUT'),
    ).toBe(true);
    expect(rec35.recommendedAnswers.entryStage).toBe('SWISS_TO_TOPCUT');
    expect(rec35.recommendedAnswers.topCutSize).toBe(8);

    // Clean pow2 N=16 -> zero bye warning, NEVER mentions "Bye padding"
    const rec16 = buildWizardRecommendation({
      entryStage: 'DIRECT_ELIM',
      playerCount: 16,
      topCutFormat: 'SINGLE_ELIM',
    });
    expect(rec16.directElimByeWarning).toBeNull();
    expect(rec16.rationale).not.toMatch(/Bye padding/i);
    expect(rec16.rationale).toMatch(/0 R1 byes/i);
  });

  it('removes Top 12 from default cuts & recommendations and fixes N=44..48 & Power-of-2 cut boundaries', () => {
    // Power-of-2 boundaries: 8..11 -> Top 4, 12..35 -> Top 8 (Flagship 16 at 32..35), 36..128 -> Top 16
    expect(getLegalTopCutOptions('SWISS_TO_TOPCUT', 8).defaultCutSize).toBe(4);
    expect(getLegalTopCutOptions('SWISS_TO_TOPCUT', 11).defaultCutSize).toBe(4);
    expect(getLegalTopCutOptions('SWISS_TO_TOPCUT', 12).defaultCutSize).toBe(8);
    expect(getLegalTopCutOptions('SWISS_TO_TOPCUT', 32).defaultCutSize).toBe(8);
    expect(getLegalTopCutOptions('SWISS_TO_TOPCUT', 32).flagshipCutSize).toBe(16);
    expect(getLegalTopCutOptions('SWISS_TO_TOPCUT', 35).defaultCutSize).toBe(8);
    expect(getLegalTopCutOptions('SWISS_TO_TOPCUT', 35).flagshipCutSize).toBe(16);
    expect(getLegalTopCutOptions('SWISS_TO_TOPCUT', 36).defaultCutSize).toBe(16);
    expect(getLegalTopCutOptions('SWISS_TO_TOPCUT', 48).defaultCutSize).toBe(16);
    expect(getLegalTopCutOptions('SWISS_TO_TOPCUT', 128).defaultCutSize).toBe(16);

    // Top 12 strictly excluded from defaults, available only via includeAdvancedCuts: true
    for (const n of [16, 24, 32, 35, 44, 48, 64, 128]) {
      const defOpts = getLegalTopCutOptions('SWISS_TO_TOPCUT', n);
      expect(defOpts.legalCutSizes).not.toContain(12);
      expect(defOpts.advancedCutSizes).toEqual([12]);

      const advOpts = getLegalTopCutOptions('SWISS_TO_TOPCUT', n, { includeAdvancedCuts: true });
      expect(advOpts.legalCutSizes).toContain(12);

      const rep = adviseTournamentFormat({
        playerCount: n,
        swissRounds: 5,
        topCutConfig: {
          format: 'SPLIT_START_DE',
          upperCount: 4,
          lowerCount: 4,
          grandFinalsPolicy: 'BRACKET_RESET',
          advantageType: 'POINT_PLUS_ONE',
        },
      });
      for (const preset of rep.recommendations) {
        const k =
          preset.topCut.format === 'AFL_FINAL_EIGHT'
            ? 8
            : preset.topCut.upperCount + preset.topCut.lowerCount;
        expect(k).not.toBe(12);
        expect((k & (k - 1)) === 0).toBe(true);
      }
    }

    // Specific regression check from #68: N=44..48 @ S=4 (3ON3_4_7) NEVER recommends Top 12!
    for (let n = 44; n <= 48; n++) {
      const rec = buildWizardRecommendation({
        entryStage: 'SWISS_TO_TOPCUT',
        playerCount: n,
        swissRounds: 5,
        topCutSize: 8,
        topCutFormat: 'SPLIT_START_DE',
        matchFormat: '3ON3_4_7',
        stadiumCount: 4,
      });
      expect(rec.recommendedAnswers.topCutSize).not.toBe(12);
      expect([8, 16]).toContain(rec.recommendedAnswers.topCutSize);
    }
  });

  it('auto-syncs swissRounds & topCutSize on playerCount changes and returns autoSyncedNote', () => {
    const downTo8 = normalizeWizardAnswers(
      {
        entryStage: 'SWISS_TO_TOPCUT',
        playerCount: 8,
        swissRounds: 5,
        topCutSize: 8,
      },
      'playerCount',
    );
    expect(downTo8.answers.swissRounds).toBe(3);
    expect(downTo8.answers.topCutSize).toBe(4);
    expect(downTo8.autoSyncedNote).toContain('8 人');

    const upTo64 = normalizeWizardAnswers(
      {
        entryStage: 'SWISS_TO_TOPCUT',
        playerCount: 64,
        swissRounds: 5,
        topCutSize: 8,
      },
      'playerCount',
    );
    expect(upTo64.answers.swissRounds).toBe(5);
    expect(upTo64.answers.topCutSize).toBe(16);
    expect(upTo64.autoSyncedNote).toContain('Top 16');

    const upTo128 = normalizeWizardAnswers(
      {
        entryStage: 'SWISS_TO_TOPCUT',
        playerCount: 128,
        swissRounds: 5,
        topCutSize: 8,
      },
      'playerCount',
    );
    expect(upTo128.answers.swissRounds).toBe(6);
    expect(upTo128.answers.topCutSize).toBe(16);
    expect(upTo128.autoSyncedNote).toContain('6 輪');
  });
});
