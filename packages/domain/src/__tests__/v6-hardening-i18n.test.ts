import { describe, expect, it } from 'vitest';
import {
  DEFAULT_PART_CATALOG,
  FinalRankingPlacementCodeSchema,
  FinalRankingStageTagSchema,
  OFFICIAL_PARTS_CATALOG,
  PartAliasesSchema,
  SupportedLocaleSchema,
  TournamentMatchPhaseSchema,
  advanceBracketMatch,
  computeSwissStandings,
  computeUnifiedFinalRankings,
  createBracket,
  createPartSearchIndex,
  disambiguateDuplicateName,
  getLocalizedPartName,
  getReadyBracketMatches,
  resolvePhaseTargetScore,
  sanitizeDisplayName,
  sanitizeDisplayText,
  stripInvisibleChars,
  validateMatchScoreSubmission,
  validateSafeHttpsUrl,
  type PartDefinition,
  type SupportedLocale,
  type SwissMatchResult,
} from '../index.js';

describe('v6 Hardening — 1. Unicode Sanitization, Duplicate Disambiguation & Safe HTTPS URLs', () => {
  it('strips invisible format/control chars and applies NFC normalization via stripInvisibleChars & sanitizeDisplayText', () => {
    // NFD 'e' + combining acute U+0301 -> NFC 'é' (U+00E9)
    expect(stripInvisibleChars('Cafe\u0301\u200B\u200D\uFEFF')).toBe('Café');
    expect(stripInvisibleChars('A\u0000B\u001FC\u007FD\u202EE')).toBe('ABCDE');
    // Preserves Thai combining vowel/tone marks (Mn)
    expect(stripInvisibleChars('วิซาร์ด\u200B ร็อด\uFEFF')).toBe('วิซาร์ด ร็อด');

    // Newlines/tabs stripped by default, preserved when allowNewlines: true
    expect(stripInvisibleChars('Line1\nLine2\tTab\u200B')).toBe('Line1Line2Tab');
    expect(stripInvisibleChars('Line1\r\nLine2\tTab\u200B\u0007', { allowNewlines: true })).toBe(
      'Line1\nLine2\tTab',
    );

    // sanitizeDisplayText normalizes spaces, trims, and enforces maxLength
    expect(sanitizeDisplayText('  Hello\u200B   \t  World  ')).toBe('Hello World');
    expect(sanitizeDisplayText('  Row 1  \t\r\n  Row 2  ', { allowNewlines: true })).toBe(
      'Row 1 \n Row 2',
    );
    expect(sanitizeDisplayText('  Row 1\nRow 2  ', { allowNewlines: false })).toBe('Row 1 Row 2');
    expect(sanitizeDisplayText('Beyblade X Arena Tournament', { maxLength: 10 })).toBe('Beyblade X');
  });

  it('rejects invisible-only display names and cleanly normalizes valid names in sanitizeDisplayName', () => {
    for (const invisible of [
      '   \u200B\u200B   ',
      '\uFEFF',
      '\u200D',
      '\u200B\u200C\u200E\u200F\u202A\u202E\u2060\uFEFF',
      '   \t\r\n  ',
      '\u0000\u0007\u001F',
    ]) {
      expect(sanitizeDisplayName(invisible)).toEqual({
        ok: false,
        code: 'EMPTY_AFTER_SANITIZE',
        message: 'Display name cannot be empty or invisible characters only.',
      });
    }

    // NFC normalization + embedded zero-width char removal + whitespace collapse
    expect(sanitizeDisplayName('  Cafe\u0301\u200B   Blader\uFEFF\t#1  ')).toEqual({
      ok: true,
      value: 'Café Blader #1',
    });
    expect(sanitizeDisplayName('  重複\u200B選手\u200D測試  ')).toEqual({
      ok: true,
      value: '重複選手測試',
    });

    // Length bounds
    const tooShort = sanitizeDisplayName('A', { minLength: 2 });
    expect(tooShort.ok).toBe(false);
    if (!tooShort.ok) expect(tooShort.code).toBe('TOO_SHORT');

    const tooLong = sanitizeDisplayName('X'.repeat(61));
    expect(tooLong.ok).toBe(false);
    if (!tooLong.ok) expect(tooLong.code).toBe('TOO_LONG');

    const exactMax = sanitizeDisplayName('X'.repeat(60));
    expect(exactMax).toEqual({ ok: true, value: 'X'.repeat(60) });
  });

  it('disambiguates duplicate names case-insensitively with lowest available #n >= 2', () => {
    expect(disambiguateDuplicateName('重複選手測試', ['Alice', 'Bob'])).toBe('重複選手測試');
    expect(disambiguateDuplicateName('重複選手測試', ['重複選手測試'])).toBe('重複選手測試 #2');
    expect(disambiguateDuplicateName('重複選手測試', ['重複選手測試', '重複選手測試 #2'])).toBe(
      '重複選手測試 #3',
    );
    // Lowest available gap (#2) when #3 already exists
    expect(disambiguateDuplicateName('重複選手測試', ['重複選手測試', '重複選手測試 #3'])).toBe(
      '重複選手測試 #2',
    );
    // Case-insensitive Latin matching
    expect(disambiguateDuplicateName('BladerKen', ['bladerken', 'BLADERKEN #2'])).toBe(
      'BladerKen #3',
    );
  });

  it('validates safe https:// URLs and rejects javascript:, data:, vbscript:, http://, and malformed inputs', () => {
    // Valid HTTPS URLs
    const gmaps = validateSafeHttpsUrl('  https://maps.google.com/?q=Mong+Kok+Hong+Kong  ');
    expect(gmaps).toEqual({
      ok: true,
      normalizedUrl: 'https://maps.google.com/?q=Mong+Kok+Hong+Kong',
    });

    const uppercaseAndDefaultPort = validateSafeHttpsUrl(
      'HTTPS://Maps.App.Goo.Gl:443/abc123?hl=th#pin',
    );
    expect(uppercaseAndDefaultPort).toEqual({
      ok: true,
      normalizedUrl: 'https://maps.app.goo.gl/abc123?hl=th#pin',
    });

    // Reject dangerous / non-HTTPS protocols
    for (const badProto of [
      'javascript:alert(1)',
      'JAVASCRIPT:alert(document.cookie)',
      'data:text/html,<script>alert(1)</script>',
      'vbscript:msgbox(1)',
      'http://evil.com/phish',
      'ftp://files.example.com/a.zip',
    ]) {
      const res = validateSafeHttpsUrl(badProto);
      expect(res.ok).toBe(false);
      if (!res.ok) expect(res.code).toBe('INVALID_PROTOCOL');
    }

    // Reject malformed URLs, embedded credentials, invisible chars, and single-label hosts
    for (const badUrl of [
      '',
      '   ',
      'not-a-url',
      'maps.google.com',
      'https://',
      'https:maps.google.com',
      'https://user:pass@maps.google.com/',
      'https://evil.com\\@good.com',
      'https://maps.google.com/foo bar',
      'https://maps.google.com/\u200Bhidden',
      'https://maps.google.com/\u200Bhidden', // Repeated call checks non-stateful regex!
      'https://intranet/path',
      'https://localhost:3000/dev',
    ]) {
      const res = validateSafeHttpsUrl(badUrl);
      expect(res.ok).toBe(false);
      if (!res.ok) expect(res.code).toBe('INVALID_URL');
    }

    // Localhost allowed only when opts.allowLocalhost is true
    expect(validateSafeHttpsUrl('https://localhost:8443/test', { allowLocalhost: true })).toEqual({
      ok: true,
      normalizedUrl: 'https://localhost:8443/test',
    });
  });
});

describe('v6 Hardening — 2. Match Score Integrity Validator & Phase Target Resolution', () => {
  it('enforces Beyblade X score integrity bounds for target 4 and target 7 matches', () => {
    // Legal target 4 scores
    expect(
      validateMatchScoreSubmission({
        p1Id: 'P1',
        p2Id: 'P2',
        winnerId: 'P1',
        p1Score: 4,
        p2Score: 0,
      }),
    ).toEqual({ ok: true, targetScore: 4, maxLegalScore: 6 });

    // Target 4 legal overkill: 3 -> +3 Xtreme Finish = 6 vs 3
    expect(
      validateMatchScoreSubmission({
        p1Id: 'P1',
        p2Id: 'P2',
        winnerId: 'P1',
        p1Score: 6,
        p2Score: 3,
        targetScore: 4,
      }),
    ).toEqual({ ok: true, targetScore: 4, maxLegalScore: 6 });

    // Target 7 legal standard & legal overkill (6 -> +3 Xtreme Finish = 9 vs 6)
    expect(
      validateMatchScoreSubmission({
        p1Id: 'P1',
        p2Id: 'P2',
        winnerId: 'P2',
        p1Score: 5,
        p2Score: 7,
        targetScore: 7,
      }),
    ).toEqual({ ok: true, targetScore: 7, maxLegalScore: 9 });

    expect(
      validateMatchScoreSubmission({
        p1Id: 'P1',
        p2Id: 'P2',
        winnerId: 'P1',
        p1Score: 9,
        p2Score: 6,
        targetScore: 7,
      }),
    ).toEqual({ ok: true, targetScore: 7, maxLegalScore: 9 });

    // Reject tie (4:4)
    expect(
      validateMatchScoreSubmission({
        p1Id: 'P1',
        p2Id: 'P2',
        winnerId: 'P1',
        p1Score: 4,
        p2Score: 4,
      }),
    ).toMatchObject({ ok: false, code: 'TIE_NOT_ALLOWED' });

    // Reject wrong winner (1:4 claiming P1 won)
    expect(
      validateMatchScoreSubmission({
        p1Id: 'P1',
        p2Id: 'P2',
        winnerId: 'P1',
        p1Score: 1,
        p2Score: 4,
      }),
    ).toMatchObject({ ok: false, code: 'WINNER_SCORE_MISMATCH' });

    // Reject excessive overkill (20:0 on target 4, 10:6 on target 7)
    expect(
      validateMatchScoreSubmission({
        p1Id: 'P1',
        p2Id: 'P2',
        winnerId: 'P1',
        p1Score: 20,
        p2Score: 0,
      }),
    ).toMatchObject({ ok: false, code: 'OVERKILL_EXCEEDED' });

    expect(
      validateMatchScoreSubmission({
        p1Id: 'P1',
        p2Id: 'P2',
        winnerId: 'P1',
        p1Score: 10,
        p2Score: 6,
        targetScore: 7,
      }),
    ).toMatchObject({ ok: false, code: 'OVERKILL_EXCEEDED' });

    // Reject target not reached (3:2 on target 4, 6:4 on target 7)
    expect(
      validateMatchScoreSubmission({
        p1Id: 'P1',
        p2Id: 'P2',
        winnerId: 'P1',
        p1Score: 3,
        p2Score: 2,
      }),
    ).toMatchObject({ ok: false, code: 'TARGET_NOT_REACHED' });

    expect(
      validateMatchScoreSubmission({
        p1Id: 'P1',
        p2Id: 'P2',
        winnerId: 'P1',
        p1Score: 6,
        p2Score: 4,
        targetScore: 7,
      }),
    ).toMatchObject({ ok: false, code: 'TARGET_NOT_REACHED' });

    // Reject loser reaching target (5:4 on target 4, 8:7 on target 7)
    expect(
      validateMatchScoreSubmission({
        p1Id: 'P1',
        p2Id: 'P2',
        winnerId: 'P1',
        p1Score: 5,
        p2Score: 4,
      }),
    ).toMatchObject({ ok: false, code: 'LOSER_EXCEEDED_TARGET' });

    expect(
      validateMatchScoreSubmission({
        p1Id: 'P1',
        p2Id: 'P2',
        winnerId: 'P1',
        p1Score: 8,
        p2Score: 7,
        targetScore: 7,
      }),
    ).toMatchObject({ ok: false, code: 'LOSER_EXCEEDED_TARGET' });

    // Reject negative/non-integer scores and unknown winnerId
    expect(
      validateMatchScoreSubmission({
        p1Id: 'P1',
        p2Id: 'P2',
        winnerId: 'P1',
        p1Score: -1,
        p2Score: 4,
      }),
    ).toMatchObject({ ok: false, code: 'INVALID_SCORE_NUMBER' });

    expect(
      validateMatchScoreSubmission({
        p1Id: 'P1',
        p2Id: 'P2',
        winnerId: 'P1',
        p1Score: 4.5,
        p2Score: 1,
      }),
    ).toMatchObject({ ok: false, code: 'INVALID_SCORE_NUMBER' });

    expect(
      validateMatchScoreSubmission({
        p1Id: 'P1',
        p2Id: 'P2',
        winnerId: 'P999',
        p1Score: 4,
        p2Score: 1,
      }),
    ).toMatchObject({ ok: false, code: 'INVALID_WINNER_ID' });
  });

  it('resolves phase target scores accurately via resolvePhaseTargetScore', () => {
    expect(TournamentMatchPhaseSchema.options).toEqual([
      'SWISS',
      'TOPCUT',
      'TIMED_RANKED',
      'ROUND_ROBIN',
    ]);
    expect(resolvePhaseTargetScore('3ON3_4_7', 'TOPCUT')).toBe(7);
    expect(resolvePhaseTargetScore('3ON3_4_7', 'SWISS')).toBe(4);
    expect(resolvePhaseTargetScore('3ON3_4_7', 'TIMED_RANKED')).toBe(4);
    expect(resolvePhaseTargetScore('3ON3_4_7', 'ROUND_ROBIN')).toBe(4);
    expect(resolvePhaseTargetScore('3ON3_4_4', 'TOPCUT')).toBe(4);
    expect(resolvePhaseTargetScore(undefined, 'TOPCUT', 5)).toBe(5);
    expect(resolvePhaseTargetScore('3ON3_4_7', 'TOPCUT', 4)).toBe(7);
  });
});

describe('v6 i18n — 3. 6-Locale Parts Catalog & Machine-Readable Ranking Tags', () => {
  it('supports all 6 locales in SupportedLocaleSchema, PartAliasesSchema, and getLocalizedPartName', () => {
    const locales: SupportedLocale[] = ['zh-HK', 'zh-TW', 'zh-CN', 'en', 'ja', 'th'];
    expect(SupportedLocaleSchema.options).toEqual(locales);
    expect(() => SupportedLocaleSchema.parse('fr')).toThrow();

    // At least 30 flagship parts carry dedicated Thai aliases (in fact 100+ across Blades, CX, Ratchets, Bits)
    const partsWithThai = OFFICIAL_PARTS_CATALOG.filter((p) => Boolean(p.aliases.th));
    expect(partsWithThai.length).toBeGreaterThanOrEqual(30);

    // Every flagship part validates cleanly against PartAliasesSchema
    const wizardRod = DEFAULT_PART_CATALOG.get('ux03-wizard-rod')!;
    expect(PartAliasesSchema.parse(wizardRod.aliases).th).toBe('วิซาร์ด ร็อด');

    expect(getLocalizedPartName(wizardRod, 'zh-HK')).toBe('巫師幻杖');
    expect(getLocalizedPartName(wizardRod, 'zh-TW')).toBe('魔導神杖');
    expect(getLocalizedPartName(wizardRod, 'zh-CN')).toBe('巫师幻杖');
    expect(getLocalizedPartName(wizardRod, 'en')).toBe('Wizard Rod');
    expect(getLocalizedPartName(wizardRod, 'ja')).toBe('ウィザードロッド');
    expect(getLocalizedPartName(wizardRod, 'th')).toBe('วิซาร์ด ร็อด');

    // zh-TW fallback to zh-HK when aliases.zhTW is omitted
    const partWithoutTw: PartDefinition = {
      ...wizardRod,
      id: 'custom-no-tw',
      aliases: {
        ...wizardRod.aliases,
        zhTW: undefined,
      },
    };
    expect(getLocalizedPartName(partWithoutTw, 'zh-TW')).toBe('巫師幻杖');

    // Verify flagship blades, CX parts, ratchets, and bits have distinct Thai aliases
    for (const partId of [
      'ux03-wizard-rod',
      'bx23-phoenix-wing',
      'bx34-cobalt-dragoon',
      'ux08-silver-wolf',
      'ux00-aero-pegasus',
      'ux11-impact-drake',
      'ux01-dran-buster',
      'bx36-whale-wave',
      'bx31-tyranno-beat',
      'cx-chip-valkyrie',
      'cx-main-volt',
      'bx14-shark-edge',
      'bx02-hells-scythe',
      'ux10-knight-mail',
      'ux09-samurai-saber',
      'ux14-scorpio-spear',
      'cx-main-brave',
      'cx-main-dark',
      'cx-main-arc',
      'cx-main-reaper',
      'cx-chip-wizard',
      'ratchet-9-60',
      'bit-b',
      'bit-lr',
      'bit-tr',
    ]) {
      const part = DEFAULT_PART_CATALOG.get(partId);
      expect(part, `Missing catalog part ${partId}`).toBeDefined();
      const thName = getLocalizedPartName(part!, 'th');
      expect(thName).not.toBe(part!.aliases.en);
      expect(thName.length).toBeGreaterThan(0);
    }

    // Thai fallback to English when aliases.th is omitted
    const partWithoutThai: PartDefinition = {
      ...wizardRod,
      id: 'custom-no-th',
      aliases: {
        ...wizardRod.aliases,
        th: undefined,
      },
    };
    expect(getLocalizedPartName(partWithoutThai, 'th')).toBe('Wizard Rod');

    // Thai search index resolution
    const searchIndex = createPartSearchIndex();
    const thaiHits = searchIndex.search('วิซาร์ด ร็อด');
    expect(thaiHits.length).toBeGreaterThan(0);
    expect(thaiHits[0]!.part.canonicalMoldId).toBe('blade:wizard-rod');
  });

  it('emits accurate machine-readable stageTag and placementCode on computeUnifiedFinalRankings while preserving legacy labels', () => {
    expect(FinalRankingStageTagSchema.options).toEqual([
      'TOPCUT',
      'SWISS',
      'TIMED_RANKED',
      'ROUND_ROBIN',
    ]);
    expect(FinalRankingPlacementCodeSchema.options).toEqual([
      'CHAMPION',
      'RUNNER_UP',
      'THIRD',
      'FOURTH',
      'TOP_CUT_BAND',
      'RANKED',
    ]);

    const players = Array.from({ length: 12 }, (_, idx) => ({
      playerId: `P${idx + 1}`,
      initialSeed: idx + 1,
    }));
    const swissMatches: SwissMatchResult[] = [
      { matchId: 'R1-1', round: 1, p1Id: 'P1', p2Id: 'P12', winnerId: 'P1', p1Points: 4, p2Points: 0, isBye: false },
      { matchId: 'R1-2', round: 1, p1Id: 'P2', p2Id: 'P11', winnerId: 'P2', p1Points: 4, p2Points: 1, isBye: false },
      { matchId: 'R1-3', round: 1, p1Id: 'P3', p2Id: 'P10', winnerId: 'P3', p1Points: 4, p2Points: 1, isBye: false },
      { matchId: 'R1-4', round: 1, p1Id: 'P4', p2Id: 'P9', winnerId: 'P4', p1Points: 4, p2Points: 2, isBye: false },
      { matchId: 'R1-5', round: 1, p1Id: 'P5', p2Id: 'P8', winnerId: 'P5', p1Points: 4, p2Points: 2, isBye: false },
      { matchId: 'R1-6', round: 1, p1Id: 'P6', p2Id: 'P7', winnerId: 'P6', p1Points: 4, p2Points: 3, isBye: false },
    ];
    const standings = computeSwissStandings(players, swissMatches);
    const top8 = standings.slice(0, 8).map((s) => s.playerId);

    // 1. Completed Single Elimination Top 8 WITH 3rd-place playoff
    let bracketWithThird = createBracket({
      config: {
        format: 'SINGLE_ELIM',
        upperCount: 8,
        lowerCount: 0,
        grandFinalsPolicy: 'SINGLE_SET_ADVANTAGE',
        advantageType: 'ORDER_PRIORITY',
        includeThirdPlace: true,
      },
      seededPlayerIds: top8,
    });

    // In-progress check: active bracket entrants must emit TOP_CUT_BAND (never prematurely CHAMPION)
    const inProgress = computeUnifiedFinalRankings({
      bracket: bracketWithThird,
      swissStandings: standings,
      prelimStage: 'SWISS',
    });
    expect(inProgress.slice(0, 8).every((r) => r.stageTag === 'TOPCUT' && r.placementCode === 'TOP_CUT_BAND')).toBe(
      true,
    );

    while (!bracketWithThird.completed) {
      for (const m of getReadyBracketMatches(bracketWithThird)) {
        bracketWithThird = advanceBracketMatch(bracketWithThird, m.matchId, m.p1Id!);
      }
    }

    const unified = computeUnifiedFinalRankings({
      bracket: bracketWithThird,
      swissStandings: standings,
      prelimStage: 'SWISS',
    });
    expect(unified).toHaveLength(12);

    expect(unified[0]).toMatchObject({
      stageTag: 'TOPCUT',
      placementCode: 'CHAMPION',
      stageLabelZh: '淘汰賽',
      eliminatedRoundLabel: '冠軍',
    });
    expect(unified[1]).toMatchObject({
      stageTag: 'TOPCUT',
      placementCode: 'RUNNER_UP',
      stageLabelZh: '淘汰賽',
      eliminatedRoundLabel: '亞軍',
    });
    expect(unified[2]).toMatchObject({
      stageTag: 'TOPCUT',
      placementCode: 'THIRD',
      stageLabelZh: '淘汰賽',
      eliminatedRoundLabel: '季軍',
    });
    expect(unified[3]).toMatchObject({
      stageTag: 'TOPCUT',
      placementCode: 'FOURTH',
      stageLabelZh: '淘汰賽',
      eliminatedRoundLabel: '殿軍',
    });
    expect(
      unified
        .slice(4, 8)
        .every((r) => r.stageTag === 'TOPCUT' && r.placementCode === 'TOP_CUT_BAND' && r.rankLabel === '5-8'),
    ).toBe(true);
    expect(
      unified
        .slice(8)
        .every((r) => r.stageTag === 'SWISS' && r.placementCode === 'RANKED' && r.stageLabelZh === '瑞士輪'),
    ).toBe(true);

    // 2. Single Elimination WITHOUT 3rd-place playoff -> tied 3-4 semifinalists emit TOP_CUT_BAND
    let bracketNoThird = createBracket({
      config: {
        format: 'SINGLE_ELIM',
        upperCount: 8,
        lowerCount: 0,
        grandFinalsPolicy: 'SINGLE_SET_ADVANTAGE',
        advantageType: 'ORDER_PRIORITY',
        includeThirdPlace: false,
      },
      seededPlayerIds: top8,
    });
    while (!bracketNoThird.completed) {
      for (const m of getReadyBracketMatches(bracketNoThird)) {
        bracketNoThird = advanceBracketMatch(bracketNoThird, m.matchId, m.p1Id!);
      }
    }
    const unifiedNoThird = computeUnifiedFinalRankings({
      bracket: bracketNoThird,
      swissStandings: standings,
      prelimStage: 'SWISS',
    });
    expect(unifiedNoThird[0]!.placementCode).toBe('CHAMPION');
    expect(unifiedNoThird[1]!.placementCode).toBe('RUNNER_UP');
    expect(unifiedNoThird[2]!.placementCode).toBe('TOP_CUT_BAND');
    expect(unifiedNoThird[3]!.placementCode).toBe('TOP_CUT_BAND');
    expect(unifiedNoThird[2]!.rankLabel).toBe('3-4');
  });
});
