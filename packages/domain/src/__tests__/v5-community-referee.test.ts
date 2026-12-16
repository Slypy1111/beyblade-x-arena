import { describe, expect, it } from 'vitest';
import {
  BLOCKED_SHORTENER_DOMAINS,
  CLUB_DECAYING_WEIGHT_TIERS,
  CLUB_SOCIAL_DOMAIN_ALLOWLIST,
  ClubRoleSchema,
  ClubSocialChannelSchema,
  ClubSocialPlatformSchema,
  JudgeAssignmentSchema,
  JudgeRoleSchema,
  LeaderboardVerificationLevelSchema,
  OFFICIAL_REFEREE_QUIZ,
  RefereeActivityStatsSchema,
  RefereeBillingUnitSchema,
  RefereeCertLevelSchema,
  RefereeRateCardSchema,
  ScoreCorrectionRequestSchema,
  canJudgeScoreTable,
  canManageClub,
  canTransferFounder,
  checkRefereeSelfMatchConflict,
  checkWitnessBookingConflict,
  computeClubLeaderboard,
  computeRefereeCertLevel,
  computeVerifiedCommunityPoints,
  evaluateWitnessedChallengeCap,
  gradeRefereeQuiz,
  validateClubSocialChannel,
  type ClubLeaderboardClubInput,
  type ClubLeaderboardMemberInput,
  type ClubRole,
  type RefereeActivityStats,
} from '../index.js';

describe('v5 Community & Referee — 1. Extended Judging Schemas (WITNESS_REFEREE & Blader Attribution)', () => {
  it('accepts WITNESS_REFEREE role, optional bladerId, and originalScorerBladerId while preserving v4 backward compatibility', () => {
    expect(JudgeRoleSchema.parse('HEAD_JUDGE')).toBe('HEAD_JUDGE');
    expect(JudgeRoleSchema.parse('ASSISTANT_JUDGE')).toBe('ASSISTANT_JUDGE');
    expect(JudgeRoleSchema.parse('WITNESS_REFEREE')).toBe('WITNESS_REFEREE');

    // Backward-compatible v4 JudgeAssignment (no bladerId)
    const legacyAssistant = JudgeAssignmentSchema.parse({
      judgeId: 'jdg-legacy',
      displayName: '副審阿明',
      role: 'ASSISTANT_JUDGE',
      assignedTables: [1, 2],
      joinedAt: '2026-12-16T01:00:00Z',
    });
    expect(legacyAssistant.bladerId).toBeUndefined();

    // v5 Witness Referee with linked bladerId
    const witnessRef = JudgeAssignmentSchema.parse({
      judgeId: 'jdg-witness-1',
      displayName: '見證裁判 Ken',
      role: 'WITNESS_REFEREE',
      assignedTables: [2, 3],
      joinedAt: '2026-12-16T02:00:00Z',
      bladerId: 'BLD-HK-0099',
    });
    expect(witnessRef.bladerId).toBe('BLD-HK-0099');
    expect(canJudgeScoreTable(witnessRef, 2)).toBe(true);
    expect(canJudgeScoreTable(witnessRef, 3)).toBe(true);
    expect(canJudgeScoreTable(witnessRef, 1)).toBe(false);

    const rovingWitness = JudgeAssignmentSchema.parse({
      judgeId: 'jdg-witness-2',
      displayName: '總見證裁判',
      role: 'WITNESS_REFEREE',
      assignedTables: 'ALL',
      joinedAt: '2026-12-16T02:05:00Z',
      bladerId: null,
    });
    expect(rovingWitness.bladerId).toBeNull();
    expect(canJudgeScoreTable(rovingWitness, 6)).toBe(true);

    // ScoreCorrectionRequest with originalScorerBladerId attribution
    const correction = ScoreCorrectionRequestSchema.parse({
      requestId: 'scr-v5-001',
      tournamentId: 'hk-gp-2026',
      matchId: 'SW-R1-T2',
      tableNumber: 2,
      roundLabel: 'Swiss Round 1',
      requestedByJudgeId: 'jdg-head-1',
      requestedByName: '主裁判',
      previousScoreP1: 4,
      previousScoreP2: 1,
      proposedScoreP1: 2,
      proposedScoreP2: 4,
      proposedWinnerId: 'P2',
      reason: 'Recorded wrong winner on Table 2',
      status: 'APPROVED',
      createdAt: '2026-12-16T03:00:00Z',
      originalScorerBladerId: 'BLD-HK-0042',
    });
    expect(correction.originalScorerBladerId).toBe('BLD-HK-0042');
  });
});

describe('v5 Community & Referee — 2. Club RBAC & Allowlist-First Social Link Hygiene', () => {
  it('enforces least-privilege club RBAC helpers', () => {
    const roles: ClubRole[] = ['FOUNDER', 'OFFICER', 'MEMBER'];
    for (const role of roles) {
      expect(ClubRoleSchema.parse(role)).toBe(role);
    }

    expect(canManageClub('FOUNDER')).toBe(true);
    expect(canManageClub('OFFICER')).toBe(true);
    expect(canManageClub('MEMBER')).toBe(false);

    expect(canTransferFounder('FOUNDER')).toBe(true);
    expect(canTransferFounder('OFFICER')).toBe(false);
    expect(canTransferFounder('MEMBER')).toBe(false);
  });

  it('accepts allowlisted https:// URLs for WhatsApp, Discord, LINE, Facebook, Instagram, and WeChat', () => {
    expect(ClubSocialPlatformSchema.options).toHaveLength(6);
    expect(Object.keys(CLUB_SOCIAL_DOMAIN_ALLOWLIST)).toHaveLength(6);
    expect(BLOCKED_SHORTENER_DOMAINS).toContain('bit.ly');
    expect(BLOCKED_SHORTENER_DOMAINS).toContain('reurl.cc');

    const validChannels = [
      { platform: 'WHATSAPP' as const, kind: 'URL' as const, value: 'https://chat.whatsapp.com/AbCdEf123456' },
      { platform: 'WHATSAPP' as const, kind: 'URL' as const, value: '  HTTPS://WA.ME/85291234567  ' },
      { platform: 'DISCORD' as const, kind: 'URL' as const, value: 'https://discord.gg/beyhk' },
      { platform: 'DISCORD' as const, kind: 'URL' as const, value: 'https://ptb.discord.com/invite/beyhk' },
      { platform: 'LINE' as const, kind: 'URL' as const, value: 'https://line.me/ti/g/hk-beyblade' },
      { platform: 'LINE' as const, kind: 'URL' as const, value: 'https://lin.ee/AbCdEf' },
      { platform: 'FACEBOOK' as const, kind: 'URL' as const, value: 'https://www.facebook.com/groups/hkbeybladex' },
      { platform: 'FACEBOOK' as const, kind: 'URL' as const, value: 'https://m.facebook.com/hkbeybladex' },
      { platform: 'FACEBOOK' as const, kind: 'URL' as const, value: 'https://fb.com/hkbeybladex' },
      { platform: 'INSTAGRAM' as const, kind: 'URL' as const, value: 'https://www.instagram.com/mk_beyclub/' },
      { platform: 'WECHAT' as const, kind: 'URL' as const, value: 'https://work.weixin.qq.com/gm/abc123' },
    ];

    for (const ch of validChannels) {
      expect(ClubSocialChannelSchema.parse(ch).platform).toBe(ch.platform);
      const res = validateClubSocialChannel(ch);
      expect(res.ok).toBe(true);
      if (res.ok) {
        expect(res.normalizedValue.startsWith('https://')).toBe(true);
      }
    }
  });

  it('rejects javascript:, data:, http://, shorteners, mismatched hosts, and embedded credentials', () => {
    // Non-HTTPS / malicious protocols
    for (const badUrl of [
      'javascript:alert(1)',
      'data:text/html,<script>alert(1)</script>',
      'http://chat.whatsapp.com/AbCdEf123',
      'not a url at all',
      'https://user:pass@wa.me/85291234567',
    ]) {
      const res = validateClubSocialChannel({
        platform: 'WHATSAPP',
        kind: 'URL',
        value: badUrl,
      });
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.code).toBe('INVALID_PROTOCOL');
      }
    }

    // Blocked URL shorteners (including trailing FQDN dot evasion)
    for (const shortUrl of [
      'https://bit.ly/beyhk',
      'https://bit.ly./beyhk',
      'https://tinyurl.com/abc123',
      'https://t.co/xyz',
      'https://goo.gl/maps/123',
      'https://shorturl.at/abc',
      'https://reurl.cc/xyz',
    ]) {
      const res = validateClubSocialChannel({
        platform: 'DISCORD',
        kind: 'URL',
        value: shortUrl,
      });
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.code).toBe('BLOCKED_SHORTENER');
      }
    }

    // Mismatched platform host & lookalike domain attacks
    for (const mismatch of [
      { platform: 'WHATSAPP' as const, value: 'https://discord.gg/beyhk' },
      { platform: 'DISCORD' as const, value: 'https://evil-discord.gg/phish' },
      { platform: 'WHATSAPP' as const, value: 'https://chat.whatsapp.com.attacker.example/join' },
      { platform: 'INSTAGRAM' as const, value: 'https://facebook.com/club' },
    ]) {
      const res = validateClubSocialChannel({
        platform: mismatch.platform,
        kind: 'URL',
        value: mismatch.value,
      });
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.code).toBe('DOMAIN_NOT_ALLOWED');
      }
    }
  });

  it('validates WeChat/LINE HANDLE_OR_ID and blocks script/URL injection', () => {
    const validWechat = validateClubSocialChannel({
      platform: 'WECHAT',
      kind: 'HANDLE_OR_ID',
      value: '  hk_mongkok_bey88  ',
    });
    expect(validWechat).toEqual({ ok: true, normalizedValue: 'hk_mongkok_bey88' });

    const validChinese = validateClubSocialChannel({
      platform: 'WECHAT',
      kind: 'HANDLE_OR_ID',
      value: '旺角陀螺總會_HK',
    });
    expect(validChinese).toEqual({ ok: true, normalizedValue: '旺角陀螺總會_HK' });

    for (const badHandle of [
      'a',
      'x'.repeat(65),
      '<script>alert(1)</script>',
      'javascript:alert(1)',
      'http://phish.example',
      'https://wa.me/85212345678',
    ]) {
      const res = validateClubSocialChannel({
        platform: 'WECHAT',
        kind: 'HANDLE_OR_ID',
        value: badHandle,
      });
      expect(res.ok).toBe(false);
      if (!res.ok) {
        expect(res.code).toBe('INVALID_HANDLE');
      }
    }
  });
});

describe('v5 Community & Referee — 3. Anti-Zerg Club Leaderboard', () => {
  it('ensures a 50-member casual club CANNOT beat an 8-member elite club, ignores non-primary members, and enforces active quorum', () => {
    expect(CLUB_DECAYING_WEIGHT_TIERS).toEqual([
      { minRank: 1, maxRank: 5, weight: 1.0 },
      { minRank: 6, maxRank: 10, weight: 0.5 },
      { minRank: 11, maxRank: 20, weight: 0.2 },
      { minRank: 21, maxRank: null, weight: 0.0 },
    ]);

    const clubs: ClubLeaderboardClubInput[] = [
      {
        clubId: 'club-zerg-50',
        name: 'Mega Zerg Casuals',
        tag: 'ZERG',
        region: 'HK',
        city: 'Hong Kong',
        district: 'Mong Kok',
      },
      {
        clubId: 'club-elite-8',
        name: 'Kowloon Vanguard 8',
        tag: 'KV8',
        region: 'HK',
        city: 'Hong Kong',
        district: 'Tsim Sha Tsui',
      },
      {
        clubId: 'club-duo-unqualified',
        name: 'Two-Ace Unqualified',
        tag: 'DUO',
        region: 'HK',
        city: 'Hong Kong',
        district: 'Wan Chai',
      },
    ];

    const members: ClubLeaderboardMemberInput[] = [];
    const pointsMap = new Map<string, number>();

    // 50-member casual club: 50 primary members @ 20 pts each (naive sum = 1,000!)
    // Weighted = 5*20*1.0 + 5*20*0.5 + 10*20*0.2 + 30*20*0.0 = 100 + 50 + 40 = 190.0
    for (let i = 1; i <= 50; i++) {
      const bladerId = `zerg-${i}`;
      members.push({
        clubId: 'club-zerg-50',
        bladerId,
        isPrimaryClub: true,
        activeEventsLast90d: 2,
      });
      pointsMap.set(bladerId, 20);
    }

    // 8-member elite club: 8 primary members @ 60 pts each (naive sum = 480 < 1,000!)
    // Weighted = 5*60*1.0 + 3*60*0.5 = 300 + 90 = 390.0
    for (let i = 1; i <= 8; i++) {
      const bladerId = `elite-${i}`;
      members.push({
        clubId: 'club-elite-8',
        bladerId,
        isPrimaryClub: true,
        activeEventsLast90d: 3,
      });
      pointsMap.set(bladerId, 60);
    }

    // Mercenary / non-primary superstar also joins Zerg club -> MUST contribute 0 points!
    members.push({
      clubId: 'club-zerg-50',
      bladerId: 'elite-1',
      isPrimaryClub: false,
      activeEventsLast90d: 5,
    });
    // Separate non-primary superstar with 500 pts -> MUST contribute 0 points to Zerg club!
    members.push({
      clubId: 'club-zerg-50',
      bladerId: 'merc-999',
      isPrimaryClub: false,
      activeEventsLast90d: 4,
    });
    pointsMap.set('merc-999', 500);

    // Unqualified club: only 2 active primary members (quorum requires >= 3), even with 300 pts each (weighted = 600!)
    members.push(
      { clubId: 'club-duo-unqualified', bladerId: 'duo-1', isPrimaryClub: true, activeEventsLast90d: 4 },
      { clubId: 'club-duo-unqualified', bladerId: 'duo-2', isPrimaryClub: true, activeEventsLast90d: 2 },
      // 3rd member is inactive in last 90 days -> does NOT count toward active quorum
      { clubId: 'club-duo-unqualified', bladerId: 'duo-3', isPrimaryClub: true, activeEventsLast90d: 0 },
    );
    pointsMap.set('duo-1', 300);
    pointsMap.set('duo-2', 300);
    pointsMap.set('duo-3', 50);

    const board = computeClubLeaderboard(clubs, members, pointsMap);
    expect(board).toHaveLength(3);

    // #1: 8-member elite club beats 50-member casual club AND unqualified 2-ace club
    expect(board[0]!.rank).toBe(1);
    expect(board[0]!.clubId).toBe('club-elite-8');
    expect(board[0]!.qualified).toBe(true);
    expect(board[0]!.weightedScore).toBe(390);
    expect(board[0]!.rawTop5Sum).toBe(300);
    expect(board[0]!.avgTop5Points).toBe(60);
    expect(board[0]!.primaryMemberCount).toBe(8);
    expect(board[0]!.activeMembersCount).toBe(8);
    expect(board[0]!.topContributors).toHaveLength(8);
    expect(board[0]!.topContributors[0]!.weight).toBe(1);
    expect(board[0]!.topContributors[5]!.weight).toBe(0.5);

    // #2: 50-member casual club capped by decaying weights (ranks 21..50 = 0.00) & merc ignored
    expect(board[1]!.rank).toBe(2);
    expect(board[1]!.clubId).toBe('club-zerg-50');
    expect(board[1]!.qualified).toBe(true);
    expect(board[1]!.weightedScore).toBe(190);
    expect(board[1]!.primaryMemberCount).toBe(50);
    expect(board[1]!.topContributors).toHaveLength(20);
    expect(board[1]!.topContributors[10]!.weight).toBe(0.2);
    expect(board[1]!.topContributors.some((c) => c.bladerId === 'merc-999')).toBe(false);

    // #3: High-scoring club with only 2 active primary members is marked qualified: false and ranked last
    expect(board[2]!.rank).toBe(3);
    expect(board[2]!.clubId).toBe('club-duo-unqualified');
    expect(board[2]!.qualified).toBe(false);
    expect(board[2]!.activeMembersCount).toBe(2);
    expect(board[2]!.weightedScore).toBe(650);

    // Also accepts plain Record<string, number> and custom activeQuorumMin
    const recordPoints: Record<string, number> = Object.fromEntries(pointsMap.entries());
    const boardQuorum2 = computeClubLeaderboard(clubs, members, recordPoints, {
      activeQuorumMin: 2,
    });
    expect(boardQuorum2[0]!.clubId).toBe('club-duo-unqualified');
    expect(boardQuorum2[0]!.qualified).toBe(true);
  });

  it('prevents primary-club double-counting and breaks ties by avgTop5Points -> activeMembersCount -> clubId', () => {
    const clubs: ClubLeaderboardClubInput[] = [
      { clubId: 'club-b', name: 'Club B', tag: 'CLB', region: 'HK', city: 'Hong Kong', district: 'Central' },
      { clubId: 'club-a', name: 'Club A', tag: 'CLA', region: 'HK', city: 'Hong Kong', district: 'Central' },
      { clubId: 'club-topheavy', name: 'Top Heavy', tag: 'TOP', region: 'HK', city: 'Hong Kong', district: 'Central' },
    ];

    // All three clubs end up with weightedScore = 300:
    // - club-topheavy: 3 primary members @ 100 pts -> weighted = 300, avgTop5Points = 100
    // - club-a: 5 primary members @ 60 pts -> weighted = 300, avgTop5Points = 60, active = 5
    // - club-b: 5 primary members @ 60 pts -> weighted = 300, avgTop5Points = 60, active = 5
    // Plus a duplicate isPrimaryClub: true for 'th-1' on club-b MUST be ignored!
    const members: ClubLeaderboardMemberInput[] = [
      { clubId: 'club-topheavy', bladerId: 'th-1', isPrimaryClub: true, activeEventsLast90d: 1 },
      { clubId: 'club-topheavy', bladerId: 'th-2', isPrimaryClub: true, activeEventsLast90d: 1 },
      { clubId: 'club-topheavy', bladerId: 'th-3', isPrimaryClub: true, activeEventsLast90d: 1 },
      ...Array.from({ length: 5 }, (_, i) => ({
        clubId: 'club-a',
        bladerId: `a-${i + 1}`,
        isPrimaryClub: true,
        activeEventsLast90d: 1,
      })),
      ...Array.from({ length: 5 }, (_, i) => ({
        clubId: 'club-b',
        bladerId: `b-${i + 1}`,
        isPrimaryClub: true,
        activeEventsLast90d: 1,
      })),
      // Duplicate primary claim for th-1 -> ignored so zero double-counting
      { clubId: 'club-b', bladerId: 'th-1', isPrimaryClub: true, activeEventsLast90d: 5 },
    ];

    const pts: Record<string, number> = {
      'th-1': 100,
      'th-2': 100,
      'th-3': 100,
      'a-1': 60,
      'a-2': 60,
      'a-3': 60,
      'a-4': 60,
      'a-5': 60,
      'b-1': 60,
      'b-2': 60,
      'b-3': 60,
      'b-4': 60,
      'b-5': 60,
    };

    const board = computeClubLeaderboard(clubs, members, pts);
    expect(board.map((r) => r.clubId)).toEqual(['club-topheavy', 'club-a', 'club-b']);
    expect(board[0]!.avgTop5Points).toBe(100);
    expect(board[2]!.weightedScore).toBe(300);
    expect(board[2]!.primaryMemberCount).toBe(5);
  });
});

describe('v5 Community & Referee — 4. Referee Quiz, Server-Derived Tiers & COI Guardrails', () => {
  it('validates RateCard non-custodial schema & grades the 5-question HK Traditional Chinese referee quiz', () => {
    expect(RefereeCertLevelSchema.options).toEqual(['APPLICANT', 'L1_TABLE', 'L2_HEAD', 'L3_WITNESS']);
    expect(RefereeBillingUnitSchema.options).toEqual(['HOURLY', 'PER_EVENT', 'NEGOTIABLE']);

    const rateCard = RefereeRateCardSchema.parse({
      billingUnit: 'HOURLY',
      amountHkd: 180,
      travelNote: '九龍／港島港鐵沿線免車馬費',
      availableForWitness: true,
    });
    expect(rateCard.settlementMode).toBe('OFFLINE_DIRECT_NON_CUSTODIAL');

    expect(() =>
      RefereeRateCardSchema.parse({
        billingUnit: 'PER_EVENT',
        amountHkd: 9999,
        availableForWitness: true,
      }),
    ).toThrow();

    expect(OFFICIAL_REFEREE_QUIZ).toHaveLength(5);
    const perfectAnswers = OFFICIAL_REFEREE_QUIZ.map((q) => q.correctIndex);

    expect(gradeRefereeQuiz(perfectAnswers)).toEqual({
      scorePct: 100,
      correctCount: 5,
      totalQuestions: 5,
      passed: true,
    });

    // 4/5 = 80% passes
    const fourOfFive: number[] = [...perfectAnswers];
    fourOfFive[3] = (fourOfFive[3]! + 1) % 4;
    expect(gradeRefereeQuiz(fourOfFive)).toEqual({
      scorePct: 80,
      correctCount: 4,
      totalQuestions: 5,
      passed: true,
    });

    // 3/5 = 60% fails
    const threeOfFive: number[] = [...fourOfFive];
    threeOfFive[0] = (threeOfFive[0]! + 1) % 4;
    expect(gradeRefereeQuiz(threeOfFive)).toEqual({
      scorePct: 60,
      correctCount: 3,
      totalQuestions: 5,
      passed: false,
    });
  });

  it('computes server-derived APPLICANT -> L1_TABLE -> L2_HEAD -> L3_WITNESS progression, 12-month renewal demotion & dispute-rate gate', () => {
    const nowIso = '2026-12-16T00:00:00Z';

    // 1. APPLICANT: failed quiz and < 3 matches
    const applicantStats: RefereeActivityStats = RefereeActivityStatsSchema.parse({
      officiatedMatches: 2,
      officiatedTournaments: 1,
      headJudgeEvents: 0,
      disputedMatches: 0,
      quizScorePct: 60,
      lastOfficiatedAtIso: '2026-12-01T00:00:00Z',
    });
    const applicantEval = computeRefereeCertLevel(applicantStats, nowIso);
    expect(applicantEval.level).toBe('APPLICANT');
    expect(applicantEval.nextLevelProgress.nextLevel).toBe('L1_TABLE');
    expect(applicantEval.nextLevelProgress.unmetRequirements.length).toBeGreaterThan(0);

    // 2. L1_TABLE earned fresh from quiz pass with 0 matches & null lastOfficiatedAtIso
    const freshL1 = computeRefereeCertLevel(
      {
        officiatedMatches: 0,
        officiatedTournaments: 0,
        headJudgeEvents: 0,
        disputedMatches: 0,
        quizScorePct: 80,
        lastOfficiatedAtIso: null,
      },
      nowIso,
    );
    expect(freshL1.level).toBe('L1_TABLE');
    expect(freshL1.isActiveWithin12Months).toBe(false);
    expect(freshL1.nextLevelProgress.nextLevel).toBe('L2_HEAD');

    // 3. L2_HEAD: quiz >= 80, 12 matches, 2 tournaments, disputeRate <= 0.08, active within 12 months
    const l2Eval = computeRefereeCertLevel(
      {
        officiatedMatches: 15,
        officiatedTournaments: 3,
        headJudgeEvents: 1,
        disputedMatches: 1, // 1/15 = 6.67% <= 8%
        quizScorePct: 100,
        lastOfficiatedAtIso: '2026-10-01T00:00:00Z',
      },
      nowIso,
    );
    expect(l2Eval.level).toBe('L2_HEAD');
    expect(l2Eval.isActiveWithin12Months).toBe(true);
    expect(l2Eval.nextLevelProgress.nextLevel).toBe('L3_WITNESS');
    expect(l2Eval.nextLevelProgress.unmetRequirements.some((r) => r.includes('30'))).toBe(true);
    expect(l2Eval.nextLevelProgress.unmetRequirements.some((r) => r.includes('Head Judge'))).toBe(true);

    // 4. L3_WITNESS: all norms satisfied
    const l3BaseStats: RefereeActivityStats = {
      officiatedMatches: 40,
      officiatedTournaments: 6,
      headJudgeEvents: 3,
      disputedMatches: 2, // 2/40 = 0.05 (exact boundary!)
      quizScorePct: 100,
      lastOfficiatedAtIso: '2026-11-15T00:00:00Z',
    };
    const l3Eval = computeRefereeCertLevel(l3BaseStats, nowIso);
    expect(l3Eval.level).toBe('L3_WITNESS');
    expect(l3Eval.disputeRate).toBe(0.05);
    expect(l3Eval.isActiveWithin12Months).toBe(true);
    expect(l3Eval.nextLevelProgress).toEqual({
      nextLevel: null,
      unmetRequirements: [],
    });

    // 5. Expired 12-month renewal demotion (366 days stale -> demoted from L3_WITNESS to L1_TABLE)
    const staleL3 = computeRefereeCertLevel(
      {
        ...l3BaseStats,
        lastOfficiatedAtIso: '2025-12-15T00:00:00Z', // 366 days before 2026-12-16
      },
      nowIso,
    );
    expect(staleL3.isActiveWithin12Months).toBe(false);
    expect(staleL3.level).toBe('L1_TABLE');
    expect(staleL3.nextLevelProgress.nextLevel).toBe('L2_HEAD');
    expect(staleL3.nextLevelProgress.unmetRequirements.some((r) => r.includes('12 months'))).toBe(true);

    // 6. High dispute-rate gates
    // 3/40 = 7.5% (> 5% blocks L3, <= 8% allows L2)
    const disputeBlocksL3 = computeRefereeCertLevel(
      { ...l3BaseStats, disputedMatches: 3 },
      nowIso,
    );
    expect(disputeBlocksL3.level).toBe('L2_HEAD');
    expect(disputeBlocksL3.disputeRate).toBe(0.075);

    // 4/40 = 10.0% (> 8% blocks L2, quiz >= 80 retains L1)
    const disputeBlocksL2 = computeRefereeCertLevel(
      { ...l3BaseStats, disputedMatches: 4 },
      nowIso,
    );
    expect(disputeBlocksL2.level).toBe('L1_TABLE');

    // Without quiz pass, > 10% dispute rate blocks even L1 -> APPLICANT
    const disputeBlocksL1 = computeRefereeCertLevel(
      {
        officiatedMatches: 10,
        officiatedTournaments: 2,
        headJudgeEvents: 0,
        disputedMatches: 2, // 20% > 10%
        quizScorePct: 60,
        lastOfficiatedAtIso: '2026-12-10T00:00:00Z',
      },
      nowIso,
    );
    expect(disputeBlocksL1.level).toBe('APPLICANT');
  });

  it('enforces hard COI recusal for self-match scoring and witness bookings', () => {
    // Self-match conflict
    expect(
      checkRefereeSelfMatchConflict({
        judgeBladerId: 'BLD-001',
        p1BladerId: 'BLD-001',
        p2BladerId: 'BLD-002',
      }),
    ).toMatchObject({ ok: false, code: 'REFEREE_CONFLICT_SELF_MATCH' });

    expect(
      checkRefereeSelfMatchConflict({
        judgeBladerId: ' BLD-002 ',
        p1BladerId: 'BLD-001',
        p2BladerId: 'BLD-002',
      }),
    ).toMatchObject({ ok: false, code: 'REFEREE_CONFLICT_SELF_MATCH' });

    expect(
      checkRefereeSelfMatchConflict({
        judgeBladerId: 'BLD-REF',
        p1BladerId: 'BLD-001',
        p2BladerId: 'BLD-002',
      }),
    ).toEqual({ ok: true });

    expect(
      checkRefereeSelfMatchConflict({
        judgeBladerId: null,
        p1BladerId: 'BLD-001',
        p2BladerId: 'BLD-002',
      }),
    ).toEqual({ ok: true });

    // Witness booking conflict: organizer
    expect(
      checkWitnessBookingConflict({
        refereeBladerId: 'BLD-ORG',
        refereePrimaryClubId: 'CLUB-REF',
        organizerBladerId: 'BLD-ORG',
        playerBladerIds: ['BLD-P1', 'BLD-P2'],
        tournamentClubId: 'CLUB-HOST',
      }),
    ).toMatchObject({
      ok: false,
      code: 'WITNESS_COI_VIOLATION',
      reason: 'REFEREE_IS_ORGANIZER',
    });

    // Witness booking conflict: player
    expect(
      checkWitnessBookingConflict({
        refereeBladerId: 'BLD-P2',
        refereePrimaryClubId: 'CLUB-REF',
        organizerBladerId: 'BLD-ORG',
        playerBladerIds: ['BLD-P1', 'BLD-P2'],
        tournamentClubId: 'CLUB-HOST',
      }),
    ).toMatchObject({
      ok: false,
      code: 'WITNESS_COI_VIOLATION',
      reason: 'REFEREE_IS_PLAYER',
    });

    // Witness booking conflict: same Primary Club as host tournament
    expect(
      checkWitnessBookingConflict({
        refereeBladerId: 'BLD-REF',
        refereePrimaryClubId: 'CLUB-MK',
        organizerBladerId: 'BLD-ORG',
        playerBladerIds: ['BLD-P1', 'BLD-P2'],
        tournamentClubId: 'CLUB-MK',
      }),
    ).toMatchObject({
      ok: false,
      code: 'WITNESS_COI_VIOLATION',
      reason: 'SAME_CLUB_AS_TOURNAMENT',
    });

    // Witness booking conflict: same Primary Club as a challenger
    expect(
      checkWitnessBookingConflict({
        refereeBladerId: 'BLD-REF',
        refereePrimaryClubId: 'CLUB-TST',
        organizerBladerId: 'BLD-ORG',
        playerBladerIds: ['BLD-P1', 'BLD-P2'],
        tournamentClubId: null,
        challengerClubIds: ['CLUB-WC', 'CLUB-TST'],
      }),
    ).toMatchObject({
      ok: false,
      code: 'WITNESS_COI_VIOLATION',
      reason: 'SAME_CLUB_AS_CHALLENGER',
    });

    // Clean independent witness booking (including both club IDs null -> no false positive!)
    expect(
      checkWitnessBookingConflict({
        refereeBladerId: 'BLD-REF',
        refereePrimaryClubId: null,
        organizerBladerId: 'BLD-ORG',
        playerBladerIds: ['BLD-P1', 'BLD-P2'],
        tournamentClubId: null,
        challengerClubIds: [null, 'CLUB-WC'],
      }),
    ).toEqual({ ok: true });
  });
});

describe('v5 Community & Referee — 5. Rating-Pool Partitioning, Verification Weighting & Challenge Caps', () => {
  it('weights GP/G1 vs G2/G3/S1 points by verificationLevel and fieldSize', () => {
    expect(LeaderboardVerificationLevelSchema.options).toEqual([
      'SELF_REPORTED',
      'HOST_VERIFIED',
      'WITNESS_CERTIFIED',
    ]);

    // GP 1st (base 100)
    const gpWitness = computeVerifiedCommunityPoints({
      tier: 'GP',
      placement: 1,
      verificationLevel: 'WITNESS_CERTIFIED',
      fieldSize: 16,
    });
    expect(gpWitness.awardedPoints).toBe(100);
    expect(gpWitness.multiplier).toBe(1);

    const gpHost = computeVerifiedCommunityPoints({
      tier: 'GP',
      placement: 1,
      verificationLevel: 'HOST_VERIFIED',
      fieldSize: 16,
    });
    expect(gpHost.awardedPoints).toBe(75);
    expect(gpHost.multiplier).toBe(0.75);

    const gpSelf = computeVerifiedCommunityPoints({
      tier: 'GP',
      placement: 1,
      verificationLevel: 'SELF_REPORTED',
      fieldSize: 16,
    });
    expect(gpSelf.awardedPoints).toBe(50);
    expect(gpSelf.multiplier).toBe(0.5);

    // G1 with < 8 players capped at 0.5x even if WITNESS_CERTIFIED
    const g1Small = computeVerifiedCommunityPoints({
      tier: 'G1',
      placement: 1,
      verificationLevel: 'WITNESS_CERTIFIED',
      fieldSize: 6,
    });
    expect(g1Small.basePoints).toBe(60);
    expect(g1Small.multiplier).toBe(0.5);
    expect(g1Small.awardedPoints).toBe(30);
    expect(g1Small.reason).toContain('8');

    // G2 / G3 / S1: HOST_VERIFIED and WITNESS_CERTIFIED = 1.0x; SELF_REPORTED = 0.75x
    const g2Host = computeVerifiedCommunityPoints({
      tier: 'G2',
      placement: 1,
      verificationLevel: 'HOST_VERIFIED',
      fieldSize: 6,
    });
    expect(g2Host.awardedPoints).toBe(35);
    expect(g2Host.multiplier).toBe(1);

    const g3Self = computeVerifiedCommunityPoints({
      tier: 'G3',
      placement: 1,
      verificationLevel: 'SELF_REPORTED',
      fieldSize: 8,
    });
    expect(g3Self.basePoints).toBe(20);
    expect(g3Self.multiplier).toBe(0.75);
    expect(g3Self.awardedPoints).toBe(15);

    // Outside scoring band returns 0
    const gpOut = computeVerifiedCommunityPoints({
      tier: 'GP',
      placement: 9,
      verificationLevel: 'WITNESS_CERTIFIED',
      fieldSize: 32,
    });
    expect(gpOut.basePoints).toBe(0);
    expect(gpOut.awardedPoints).toBe(0);
  });

  it('enforces 14-day repeat-pair cap and 20% seasonal witnessed-challenge ceiling (with 20-pt base cap at 0 tournament points)', () => {
    // 1. Repeat-pair cap: pairMatchesLast14Days >= 2 -> 0 points with REPEAT_PAIR_14D_CAP
    const repeatBlocked = evaluateWitnessedChallengeCap({
      seasonalTournamentPoints: 200,
      seasonalWitnessedChallengePoints: 0,
      proposedChallengePoints: 10,
      pairMatchesLast14Days: 2,
    });
    expect(repeatBlocked.allowed).toBe(false);
    expect(repeatBlocked.awardedPoints).toBe(0);
    expect(repeatBlocked.capped).toBe(true);
    expect(repeatBlocked.reason).toBe('REPEAT_PAIR_14D_CAP');

    // 2. Base cap of 20 points when seasonalTournamentPoints === 0
    const baseCapOk = evaluateWitnessedChallengeCap({
      seasonalTournamentPoints: 0,
      seasonalWitnessedChallengePoints: 10,
      proposedChallengePoints: 8,
      pairMatchesLast14Days: 0,
    });
    expect(baseCapOk.allowed).toBe(true);
    expect(baseCapOk.awardedPoints).toBe(8);
    expect(baseCapOk.capped).toBe(false);
    expect(baseCapOk.maxSeasonalChallengeCap).toBe(20);
    expect(baseCapOk.remainingCapAfterAward).toBe(2);

    const baseCapPartial = evaluateWitnessedChallengeCap({
      seasonalTournamentPoints: 0,
      seasonalWitnessedChallengePoints: 15,
      proposedChallengePoints: 10,
      pairMatchesLast14Days: 1,
    });
    expect(baseCapPartial.allowed).toBe(true);
    expect(baseCapPartial.awardedPoints).toBe(5);
    expect(baseCapPartial.capped).toBe(true);
    expect(baseCapPartial.reason).toBe('SEASONAL_CHALLENGE_CAP_PARTIAL');
    expect(baseCapPartial.remainingCapAfterAward).toBe(0);

    // 3. Seasonal <= 20% cap when player has 100 tournament points (max cap = 25 -> 25 / 125 = 20.0%)
    const twentyPctPartial = evaluateWitnessedChallengeCap({
      seasonalTournamentPoints: 100,
      seasonalWitnessedChallengePoints: 15,
      proposedChallengePoints: 20,
      pairMatchesLast14Days: 0,
    });
    expect(twentyPctPartial.maxSeasonalChallengeCap).toBe(25);
    expect(twentyPctPartial.awardedPoints).toBe(10);
    expect(twentyPctPartial.capped).toBe(true);
    expect(twentyPctPartial.reason).toBe('SEASONAL_CHALLENGE_CAP_PARTIAL');
    expect(twentyPctPartial.effectiveChallengeSharePct).toBe(20);

    // Already at 20% ceiling -> 0 awarded
    const twentyPctReached = evaluateWitnessedChallengeCap({
      seasonalTournamentPoints: 100,
      seasonalWitnessedChallengePoints: 25,
      proposedChallengePoints: 5,
      pairMatchesLast14Days: 0,
    });
    expect(twentyPctReached.allowed).toBe(false);
    expect(twentyPctReached.awardedPoints).toBe(0);
    expect(twentyPctReached.capped).toBe(true);
    expect(twentyPctReached.reason).toBe('SEASONAL_CHALLENGE_CAP_REACHED');
  });
});
