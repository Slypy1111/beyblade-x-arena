import {
  createDeckRegistration,
  createStadiumPool,
  DEFAULT_PART_CATALOG,
  submitDraftDeck,
  validateDeck3on3,
  validateClubSocialChannel,
  type BeyComboInput,
  type ClubSocialChannel,
  type PlayerDeckRegistration,
} from '@beyblade-x/domain';
import { buildDefaultJudges, type SeedDeckArchetype } from './v4-seed.js';
import type {
  ClubAnnouncementRecord,
  ClubJoinRequestRecord,
  ClubMemberRecord,
  ClubRecord,
  RefereeProfileRecord,
  SavedLoadout,
  TournamentPlayer,
  TournamentRecord,
  UserAccount,
  WitnessBookingRecord,
} from './types.js';

export const REFEREE_SETTLEMENT_DISCLAIMER =
  '本平台僅提供認證裁判名錄、透明收費參考及線下約檔對接（Non-Custodial），並不託管、代收或抽成任何裁判費；所有場地／見證費用均由主辦方或選手線下透過 FPS / PayMe / 現金直接與裁判結算。';

function makeValidatedLoadout(params: {
  loadoutId: string;
  name: string;
  notes: string;
  isPublic: boolean;
  slots: [BeyComboInput, BeyComboInput, BeyComboInput];
  createdAt: string;
}): SavedLoadout {
  const validation = validateDeck3on3({ slots: params.slots }, DEFAULT_PART_CATALOG);
  if (!validation.valid) {
    throw new Error(
      `Seeded v5 garage loadout "${params.loadoutId}" failed validation: ${validation.issues
        .map((i) => i.code)
        .join(', ')}`,
    );
  }
  const sigs = validation.slotResults.map((s) => s.canonicalSignature);
  return {
    loadoutId: params.loadoutId,
    name: params.name,
    notes: params.notes,
    isPublic: params.isPublic,
    slots: params.slots,
    canonicalSignatures: [sigs[0]!, sigs[1]!, sigs[2]!],
    createdAt: params.createdAt,
    updatedAt: params.createdAt,
  };
}

function makeValidatedChannels(channels: ClubSocialChannel[]): ClubSocialChannel[] {
  return channels.map((ch) => {
    const res = validateClubSocialChannel(ch);
    if (!res.ok) {
      throw new Error(`Invalid seeded social channel (${ch.platform} ${ch.value}): ${res.message}`);
    }
    return { ...ch, value: res.normalizedValue };
  });
}

function makeBasicUser(params: {
  bladerId: string;
  email: string;
  handle: string;
  displayName: string;
  homeDistrict: string;
  bio: string;
  primaryClubId: string | null;
  seasonalCommunityPoints?: number;
  linkedPlayerIds?: string[];
  trustTier?: UserAccount['trustTier'];
  createdAt: string;
  updatedAt: string;
}): UserAccount {
  return {
    bladerId: params.bladerId,
    email: params.email,
    emailVerifiedAt: params.createdAt,
    handle: params.handle,
    previousHandles: [],
    displayName: params.displayName,
    homeDistrict: params.homeDistrict,
    bio: params.bio,
    trustTier: params.trustTier ?? 'TIER_0_LINK_ONLY',
    passkeyCredentials: [],
    linkedPlayerIds: params.linkedPlayerIds ?? [],
    glickoRatingHistory: [],
    garage: [],
    catalogContributorCount: 0,
    hiddenEventRefs: [],
    primaryClubId: params.primaryClubId,
    primaryClubChangedAt: params.primaryClubId ? params.createdAt : null,
    seasonalCommunityPoints: params.seasonalCommunityPoints ?? 0,
    createdAt: params.createdAt,
    updatedAt: params.updatedAt,
  };
}

/**
 * Builds v5 community Blader accounts (anchored around HK demo hero `@benj_hk` plus
 * club rosters & certified referees across HK / TW / JP) and merges cleanly with v2 seed users.
 */
export function buildV5SeedUsers(
  existingUsers: Record<string, UserAccount>,
  nowUtc: number,
): Record<string, UserAccount> {
  const dayMs = 86_400_000;
  const isoAgo = (days: number): string => new Date(nowUtc - days * dayMs).toISOString();

  const merged: Record<string, UserAccount> = { ...existingUsers };

  // Attach primary club attribution to existing v2 hero accounts cleanly
  if (merged['bld_hk_nam_mk']) {
    merged['bld_hk_nam_mk'] = {
      ...merged['bld_hk_nam_mk'],
      primaryClubId: merged['bld_hk_nam_mk'].primaryClubId ?? 'club-hk-kowloon',
      primaryClubChangedAt: merged['bld_hk_nam_mk'].primaryClubChangedAt ?? isoAgo(90),
      hiddenEventRefs: merged['bld_hk_nam_mk'].hiddenEventRefs ?? [],
    };
  }
  if (merged['bld_hk_lamh']) {
    merged['bld_hk_lamh'] = {
      ...merged['bld_hk_lamh'],
      primaryClubId: merged['bld_hk_lamh'].primaryClubId ?? 'club-hk-island-spin',
      primaryClubChangedAt: merged['bld_hk_lamh'].primaryClubChangedAt ?? isoAgo(80),
      seasonalCommunityPoints: merged['bld_hk_lamh'].seasonalCommunityPoints ?? 64,
      hiddenEventRefs: merged['bld_hk_lamh'].hiddenEventRefs ?? [],
      linkedPlayerIds: Array.from(
        new Set([...merged['bld_hk_lamh'].linkedPlayerIds, 'hk-wc-cx-open-p04']),
      ),
    };
  }
  if (merged['bld_jp_tokyomo']) {
    merged['bld_jp_tokyomo'] = {
      ...merged['bld_jp_tokyomo'],
      primaryClubId: merged['bld_jp_tokyomo'].primaryClubId ?? 'club-jp-akiba-x',
      primaryClubChangedAt: merged['bld_jp_tokyomo'].primaryClubChangedAt ?? isoAgo(120),
      hiddenEventRefs: merged['bld_jp_tokyomo'].hiddenEventRefs ?? [],
    };
  }

  // Flagship HK Demo Blader: @benj_hk (Benj)
  const benj: UserAccount = {
    bladerId: 'bld_hk_benj',
    email: 'benj.hk@beybladex-hk.example',
    emailVerifiedAt: isoAgo(140),
    handle: 'benj_hk',
    previousHandles: ['mk_benj_x'],
    displayName: 'Benj',
    homeDistrict: '香港 · 旺角 Mong Kok',
    bio: '九龍陀螺聯盟 [KLN] 創辦人 · L2 認證主裁判。MOMO杯 S1 亞軍，主力 UX-20 榮耀戰神 E + 烈鯊鱗甲 7-60LR。',
    trustTier: 'TIER_1_VERIFIED_TO',
    passkeyCredentials: [
      {
        credentialId: 'pk-benj-iphone16pro',
        label: 'iPhone Face ID Passkey',
        createdAt: isoAgo(30),
      },
    ],
    linkedPlayerIds: [
      'hk-mk-ranked-live-p01',
      'hk-momo-s1-18-p02',
      'hk-ux10-ranked-19-p03',
      'hk-wc-cx-open-p01',
    ],
    glickoRatingHistory: [
      {
        recordedAt: isoAgo(48),
        tournamentId: 'hk-ux10-ranked-19',
        tournamentName: '12月5日 UX10 分屍賽 (限時排位賽)',
        rating: 1582.4,
        rd: 108.0,
        delta: 34.2,
        placement: 'Top 8',
      },
      {
        recordedAt: isoAgo(26),
        tournamentId: 'hk-momo-s1-18',
        tournamentName: '霸旋陀螺 MOMO杯 S1 爭霸戰 (18人5輪瑞士 → 8強 + 季軍賽)',
        rating: 1644.8,
        rd: 89.6,
        delta: 62.4,
        placement: 'Runner-Up',
      },
      {
        recordedAt: isoAgo(1),
        tournamentId: 'hk-mk-ranked-live',
        tournamentName: '旺角週五限時排位賽 (LIVE)',
        rating: 1678.2,
        rd: 79.4,
        delta: 33.4,
        placement: 'Live Ranked #1',
      },
    ],
    garage: [
      makeValidatedLoadout({
        loadoutId: 'ld_benj_kln_main',
        name: 'KLN 聯盟賽事主力 3on3 (UX-20 E + 烈鯊 + 帝皇 CX)',
        notes: 'MOMO杯 S1 亞軍陣容微調版，穩定應對旺角快節奏 4 分制。',
        isPublic: true,
        slots: [
          { partIds: ['ux20-glory-valkyrie', 'bit-e'], label: 'UX-20 榮耀戰神 E' },
          { partIds: ['ux14-shark-scale', 'ratchet-7-60', 'bit-lr'], label: '烈鯊鱗甲 7-60LR' },
          {
            partIds: ['cx-chip-emperor', 'cx-main-blast', 'cx-assist-wheel', 'ratchet-9-70', 'bit-h'],
            label: '帝皇轟烈 W 9-70H',
          },
        ],
        createdAt: isoAgo(20),
      }),
      makeValidatedLoadout({
        loadoutId: 'ld_benj_cx_counter',
        name: '灣仔 CX 6格特訓反制陣 (CX-13 Bahamut + 銀狼)',
        notes: '針對灣仔高持久牌組加強首擊破陣火力。',
        isPublic: true,
        slots: [
          {
            partIds: [
              'cx-chip-bahamut',
              'cx13-metal-blitz',
              'cx13-over-break',
              'cx-assist-knuckle',
              'ratchet-1-60',
              'bit-lr',
            ],
            label: 'CX-13 Bahamut Blitz 1-60LR',
          },
          { partIds: ['ux08-silver-wolf', 'ratchet-9-60', 'bit-fb'], label: '白銀魔狼 9-60FB' },
          { partIds: ['ux20-glory-valkyrie', 'bit-w'], label: 'UX-20 榮耀戰神 W' },
        ],
        createdAt: isoAgo(4),
      }),
    ],
    catalogContributorCount: 9,
    hiddenEventRefs: [],
    primaryClubId: 'club-hk-kowloon',
    primaryClubChangedAt: isoAgo(110),
    seasonalCommunityPoints: 107,
    createdAt: isoAgo(140),
    updatedAt: isoAgo(1),
  };

  const qaPlayer: UserAccount = {
    bladerId: 'bld_hk_qa_player',
    email: 'qa.player@beybladex-hk.example',
    emailVerifiedAt: isoAgo(60),
    handle: 'qa_player',
    previousHandles: [],
    displayName: '阿朗 Participant',
    homeDistrict: '香港 · 荃灣 Tsuen Wan',
    bio: '一般參賽選手測試帳號（非主辦方／非裁判），已報名旺角 35 人公開賽及 MOMO杯 S1。',
    trustTier: 'TIER_0_LINK_ONLY',
    passkeyCredentials: [],
    linkedPlayerIds: ['hk-mk-gp-35-p13', 'hk-momo-s1-18-p13'],
    glickoRatingHistory: [
      {
        recordedAt: isoAgo(26),
        tournamentId: 'hk-momo-s1-18',
        tournamentName: '霸旋陀螺 MOMO杯 S1 爭霸戰 (18人5輪瑞士 → 8強 + 季軍賽)',
        rating: 1512.0,
        rd: 145.0,
        delta: 12.0,
        placement: 'Swiss #13',
      },
    ],
    garage: [
      makeValidatedLoadout({
        loadoutId: 'ld_qa_player_main',
        name: '阿朗 3on3 標準陣容 (UX-20 W + 巫師幻杖 + 鳳凰之翼)',
        notes: '一般參賽選手預設牌組，可用於一鍵報名測試。',
        isPublic: true,
        slots: [
          { partIds: ['ux20-glory-valkyrie', 'bit-w'], label: 'UX-20 榮耀戰神 W' },
          { partIds: ['ux03-wizard-rod', 'ratchet-1-60', 'bit-h'], label: '巫師幻杖 1-60H' },
          { partIds: ['bx23-phoenix-wing', 'ratchet-3-60', 'bit-r'], label: '鳳凰之翼 3-60R' },
        ],
        createdAt: isoAgo(15),
      }),
    ],
    catalogContributorCount: 0,
    hiddenEventRefs: [],
    primaryClubId: null,
    primaryClubChangedAt: null,
    seasonalCommunityPoints: 18,
    createdAt: isoAgo(60),
    updatedAt: isoAgo(2),
  };

  const additional: UserAccount[] = [
    benj,
    qaPlayer,
    // Remaining [KLN] primary members
    makeBasicUser({
      bladerId: 'bld_hk_niannian',
      email: 'niannian.hk@beybladex-hk.example',
      handle: 'niannian_hk',
      displayName: '粘粘',
      homeDistrict: '香港 · 深水埗 / 旺角',
      bio: '九龍陀螺聯盟副會長，大灣區春季 G1 冠軍 & MOMO杯 S1 冠軍。',
      primaryClubId: 'club-hk-kowloon',
      seasonalCommunityPoints: 95,
      linkedPlayerIds: ['hk-mk-ranked-live-p02', 'hk-wc-cx-open-p02'],
      createdAt: isoAgo(125),
      updatedAt: isoAgo(1),
    }),
    makeBasicUser({
      bladerId: 'bld_hk_sam_cult',
      email: 'sam.cult@beybladex-hk.example',
      handle: 'sam_cult_hk',
      displayName: 'sam神教教主',
      homeDistrict: '香港 · 觀塘 / 九龍',
      bio: '九龍陀螺聯盟核心主力，專攻 3on3 尾局反打與心理博弈。',
      primaryClubId: 'club-hk-kowloon',
      seasonalCommunityPoints: 81,
      linkedPlayerIds: ['hk-mk-ranked-live-p03'],
      createdAt: isoAgo(118),
      updatedAt: isoAgo(2),
    }),
    makeBasicUser({
      bladerId: 'bld_hk_jay',
      email: 'jay.hk@beybladex-hk.example',
      handle: 'jay_hk_x',
      displayName: 'Jay',
      homeDistrict: '香港 · 灣仔 / 旺角',
      bio: 'KLN 戰隊外卡進攻手，擅長 2 格輕量速攻與 CX 變速軸。',
      primaryClubId: 'club-hk-kowloon',
      seasonalCommunityPoints: 61,
      linkedPlayerIds: ['hk-wc-cx-open-p03'],
      createdAt: isoAgo(105),
      updatedAt: isoAgo(2),
    }),
    makeBasicUser({
      bladerId: 'bld_hk_match',
      email: 'match.hk@beybladex-hk.example',
      handle: 'match_hk',
      displayName: '火柴',
      homeDistrict: '香港 · 沙田 / 旺角',
      bio: 'KLN 戰隊測試官，每週五信和準時開打。',
      primaryClubId: 'club-hk-kowloon',
      seasonalCommunityPoints: 51,
      linkedPlayerIds: ['hk-mk-ranked-live-p04'],
      createdAt: isoAgo(98),
      updatedAt: isoAgo(3),
    }),

    // [KTX] 觀塘極限工坊 (5 primary members, incl. L3 Witness Ref Ken 哥)
    makeBasicUser({
      bladerId: 'bld_hk_ref_ken',
      email: 'ref.ken@beybladex-hk.example',
      handle: 'ref_ken_hk',
      displayName: 'Ken 哥',
      homeDistrict: '香港 · 觀塘 Kwun Tong',
      bio: '觀塘極限工坊 [KTX] 創辦人 · L3 認證見證裁判，累計執裁逾 60 場正式 3on3 對局。',
      primaryClubId: 'club-hk-kt-xtreme',
      seasonalCommunityPoints: 62,
      trustTier: 'TIER_2_OFFICIAL_SHOP',
      createdAt: isoAgo(160),
      updatedAt: isoAgo(1),
    }),
    makeBasicUser({
      bladerId: 'bld_hk_kt_sam',
      email: 'kt.sam@beybladex-hk.example',
      handle: 'kt_sam_x',
      displayName: '觀塘阿森 Sam',
      homeDistrict: '香港 · 觀塘 Kwun Tong',
      bio: '觀塘廣場單循環常勝軍，KTX 幹部。',
      primaryClubId: 'club-hk-kt-xtreme',
      seasonalCommunityPoints: 58,
      linkedPlayerIds: ['hk-kt-rr-6-p01', 'hk-wc-cx-open-p05'],
      createdAt: isoAgo(110),
      updatedAt: isoAgo(2),
    }),
    makeBasicUser({
      bladerId: 'bld_hk_lt_lok',
      email: 'lt.lok@beybladex-hk.example',
      handle: 'lt_lok_shark',
      displayName: '藍田阿樂 Lok',
      homeDistrict: '香港 · 藍田 / 觀塘',
      bio: '烈鯊愛好者，KTX 核心成員。',
      primaryClubId: 'club-hk-kt-xtreme',
      seasonalCommunityPoints: 54,
      linkedPlayerIds: ['hk-kt-rr-6-p02', 'hk-wc-cx-open-p06'],
      createdAt: isoAgo(100),
      updatedAt: isoAgo(2),
    }),
    makeBasicUser({
      bladerId: 'bld_hk_ntk_fung',
      email: 'ntk.fung@beybladex-hk.example',
      handle: 'ntk_fung_cx',
      displayName: '牛頭角阿峰 Fung',
      homeDistrict: '香港 · 牛頭角 / 觀塘',
      bio: 'CX 六格結構研究員。',
      primaryClubId: 'club-hk-kt-xtreme',
      seasonalCommunityPoints: 48,
      linkedPlayerIds: ['hk-kt-rr-6-p03'],
      createdAt: isoAgo(95),
      updatedAt: isoAgo(3),
    }),
    makeBasicUser({
      bladerId: 'bld_hk_klb_long',
      email: 'klb.long@beybladex-hk.example',
      handle: 'klb_long_wolf',
      displayName: '九龍灣阿朗 Long',
      homeDistrict: '香港 · 九龍灣 / 觀塘',
      bio: '白銀魔狼持久派選手。',
      primaryClubId: 'club-hk-kt-xtreme',
      seasonalCommunityPoints: 44,
      linkedPlayerIds: ['hk-kt-rr-6-p06'],
      createdAt: isoAgo(88),
      updatedAt: isoAgo(4),
    }),

    // [HKI] 港島灣仔陀螺會 (founder @lamh_hk + 3 members = 4 primary members)
    makeBasicUser({
      bladerId: 'bld_hk_wc_yau',
      email: 'wc.yau@beybladex-hk.example',
      handle: 'wanchai_yau',
      displayName: '灣仔天佑 Yau',
      homeDistrict: '香港 · 灣仔 Wan Chai',
      bio: '港島灣仔陀螺會副會長，大有商場週末特訓負責人。',
      primaryClubId: 'club-hk-island-spin',
      seasonalCommunityPoints: 56,
      linkedPlayerIds: ['hk-wc-cx-open-p07'],
      createdAt: isoAgo(102),
      updatedAt: isoAgo(2),
    }),
    makeBasicUser({
      bladerId: 'bld_hk_cwb_kit',
      email: 'cwb.kit@beybladex-hk.example',
      handle: 'cwb_kit_x',
      displayName: '銅鑼灣俊傑 Kit',
      homeDistrict: '香港 · 銅鑼灣 Causeway Bay',
      bio: '港島速攻主力，專練高傾角 X-Dash。',
      primaryClubId: 'club-hk-island-spin',
      seasonalCommunityPoints: 52,
      linkedPlayerIds: ['hk-wc-cx-open-p08'],
      createdAt: isoAgo(90),
      updatedAt: isoAgo(2),
    }),
    makeBasicUser({
      bladerId: 'bld_hk_np_yu',
      email: 'np.yu@beybladex-hk.example',
      handle: 'northpoint_yu',
      displayName: '北角靖宇 Yu',
      homeDistrict: '香港 · 北角 North Point',
      bio: '港島線陀螺同好，主打平衡型 3on3。',
      primaryClubId: 'club-hk-island-spin',
      seasonalCommunityPoints: 46,
      createdAt: isoAgo(82),
      updatedAt: isoAgo(5),
    }),

    // Independent non-club L3 Witness Referee (zero club COI!)
    makeBasicUser({
      bladerId: 'bld_hk_ref_miki',
      email: 'ref.miki@beybladex-hk.example',
      handle: 'ref_miki_wc',
      displayName: 'Miki (獨立見證裁判)',
      homeDistrict: '香港 · 灣仔 / 旺角',
      bio: '無球會隸屬之獨立 L3 認證見證裁判，專責 G1/GP 積分賽及 1v1 見證挑戰第三方公正執裁。',
      primaryClubId: null,
      seasonalCommunityPoints: 24,
      trustTier: 'TIER_1_VERIFIED_TO',
      createdAt: isoAgo(150),
      updatedAt: isoAgo(2),
    }),

    // [TPE] 台北鋼鐵陀螺團 (4 primary members)
    makeBasicUser({
      bladerId: 'bld_tw_howard',
      email: 'howard.tpe@beybladex-tw.example',
      handle: 'ximen_howard',
      displayName: '西門阿傑 Howard',
      homeDistrict: '台北 · 西門町',
      bio: '台北鋼鐵陀螺團 [TPE] 團長 & L1 認證桌裁，萬年大樓每週六固定交流。',
      primaryClubId: 'club-tw-tpe-metal',
      seasonalCommunityPoints: 105,
      trustTier: 'TIER_1_VERIFIED_TO',
      createdAt: isoAgo(130),
      updatedAt: isoAgo(3),
    }),
    makeBasicUser({
      bladerId: 'bld_tw_sean',
      email: 'sean.tc@beybladex-tw.example',
      handle: 'taichung_sean',
      displayName: '台中阿翔 Sean',
      homeDistrict: '台中 · 北區一中街',
      bio: 'TPE 跨區戰友，一中街週賽冠軍常客。',
      primaryClubId: 'club-tw-tpe-metal',
      seasonalCommunityPoints: 80,
      createdAt: isoAgo(115),
      updatedAt: isoAgo(4),
    }),
    makeBasicUser({
      bladerId: 'bld_tw_mars',
      email: 'mars.kh@beybladex-tw.example',
      handle: 'kaohsiung_mars',
      displayName: '高雄戰神 Mars',
      homeDistrict: '高雄 · 前鎮夢時代',
      bio: '南台灣代表，TPE 聯盟成員。',
      primaryClubId: 'club-tw-tpe-metal',
      seasonalCommunityPoints: 69,
      createdAt: isoAgo(108),
      updatedAt: isoAgo(5),
    }),
    makeBasicUser({
      bladerId: 'bld_tw_kai',
      email: 'kai.tpe@beybladex-tw.example',
      handle: 'syntrend_kai',
      displayName: '三創阿凱 Kai',
      homeDistrict: '台北 · 中正區',
      bio: '三創專場 CX 交流賽常客。',
      primaryClubId: 'club-tw-tpe-metal',
      seasonalCommunityPoints: 42,
      createdAt: isoAgo(75),
      updatedAt: isoAgo(5),
    }),

    // [AKB] 秋葉原極限部 (founder @tokyomo_jp + 3 members = 4 primary members)
    makeBasicUser({
      bladerId: 'bld_jp_ren',
      email: 'ren.akiba@akiba-beylab.example',
      handle: 'akiba_ren',
      displayName: '秋葉原レン Ren',
      homeDistrict: '東京 · 千代田區',
      bio: 'Tokyo Asia Cup GP 2026 Champion · AKB 副部長。',
      primaryClubId: 'club-jp-akiba-x',
      seasonalCommunityPoints: 135,
      createdAt: isoAgo(165),
      updatedAt: isoAgo(2),
    }),
    makeBasicUser({
      bladerId: 'bld_jp_yuto',
      email: 'yuto.osaka@akiba-beylab.example',
      handle: 'osaka_yuto',
      displayName: '大阪ユウト Yuto',
      homeDistrict: '大阪 · 日本橋',
      bio: '關西遠征成員，專精高防禦軸心。',
      primaryClubId: 'club-jp-akiba-x',
      seasonalCommunityPoints: 85,
      createdAt: isoAgo(140),
      updatedAt: isoAgo(3),
    }),
    makeBasicUser({
      bladerId: 'bld_jp_kaito',
      email: 'kaito.shibuya@akiba-beylab.example',
      handle: 'shibuya_kaito',
      displayName: '渋谷カイト Kaito',
      homeDistrict: '東京 · 澀谷',
      bio: '秋葉原極限部進攻擔當。',
      primaryClubId: 'club-jp-akiba-x',
      seasonalCommunityPoints: 67,
      createdAt: isoAgo(122),
      updatedAt: isoAgo(4),
    }),
  ];

  // [SSP] 深水埗歡樂大聯盟: 12 casual low-point members proving Anti-Zerg decaying weighting!
  const sspCasualSpecs: ReadonlyArray<{ suffix: string; name: string; pts: number }> = [
    { suffix: '01', name: '深水埗阿康 Hong', pts: 18 },
    { suffix: '02', name: '鴨寮街阿明 Ming', pts: 17 },
    { suffix: '03', name: '長沙灣阿傑 Kit', pts: 16 },
    { suffix: '04', name: '荔枝角阿賢 Yin', pts: 15 },
    { suffix: '05', name: '石硤尾阿聰 Chung', pts: 14 },
    { suffix: '06', name: '美孚阿樂 Lok', pts: 13 },
    { suffix: '07', name: '太子阿希 Hei', pts: 12 },
    { suffix: '08', name: '深水埗阿晴 Ching', pts: 12 },
    { suffix: '09', name: '大角咀阿俊 Chun', pts: 11 },
    { suffix: '10', name: '黃金商場阿威 Wai', pts: 10 },
    { suffix: '11', name: '南昌阿朗 Long', pts: 10 },
    { suffix: '12', name: '深水埗新人 Kelvin', pts: 9 },
  ];

  for (const spec of sspCasualSpecs) {
    additional.push(
      makeBasicUser({
        bladerId: `bld_hk_ssp_c${spec.suffix}`,
        email: `ssp.casual.${spec.suffix}@beybladex-hk.example`,
        handle: `ssp_fun_${spec.suffix}`,
        displayName: spec.name,
        homeDistrict: '香港 · 深水埗 Sham Shui Po',
        bio: '深水埗歡樂大聯盟週末同樂團成員，開心拉線最重要！',
        primaryClubId: 'club-hk-ssp-casual',
        seasonalCommunityPoints: spec.pts,
        createdAt: isoAgo(60),
        updatedAt: isoAgo(5),
      }),
    );
  }

  for (const u of additional) {
    if (!merged[u.bladerId]) {
      merged[u.bladerId] = u;
    }
  }

  return merged;
}

/**
 * Seeds 6 rich HK/APAC clubs, primary memberships, pinned announcements, and join requests.
 */
export function buildV5SeedClubs(nowUtc: number): {
  clubs: ClubRecord[];
  clubMembers: ClubMemberRecord[];
  clubAnnouncements: ClubAnnouncementRecord[];
  clubJoinRequests: ClubJoinRequestRecord[];
} {
  const dayMs = 86_400_000;
  const isoAgo = (days: number): string => new Date(nowUtc - days * dayMs).toISOString();

  const clubs: ClubRecord[] = [
    {
      clubId: 'club-hk-kowloon',
      name: '九龍陀螺聯盟',
      tag: 'KLN',
      region: 'HK',
      city: 'Hong Kong',
      district: '旺角 Mong Kok',
      bio: '九龍區核心競技陀螺球會，每週五晚信和 14/F 固定 3on3 實戰對練與數據複盤，歡迎重視規則與實戰切磋嘅香港陀螺手加入。',
      homeVenueName: '旺角陀螺道場 Mong Kok BeyLab (信和中心 14/F)',
      homeStoreId: 'store-hk-mk-beylab',
      recruiting: true,
      recruitmentNote: '開放招新：需至少參加過 1 場本地 3on3 賽事並能出席旺角／九龍區晚間團練。',
      socialChannels: makeValidatedChannels([
        {
          id: 'ch-kln-wa',
          platform: 'WHATSAPP',
          label: 'KLN 旺角團練約戰群',
          value: 'https://chat.whatsapp.com/KLNBeybladeXLeague2026',
          kind: 'URL',
        },
        {
          id: 'ch-kln-dc',
          platform: 'DISCORD',
          label: 'KLN 戰術與配裝伺服器',
          value: 'https://discord.gg/kln-beybladex',
          kind: 'URL',
        },
        {
          id: 'ch-kln-ig',
          platform: 'INSTAGRAM',
          label: '@kln_beyblade_hk',
          value: 'https://www.instagram.com/kln_beyblade_hk',
          kind: 'URL',
        },
      ]),
      founderBladerId: 'bld_hk_benj',
      createdAt: isoAgo(110),
      updatedAt: isoAgo(1),
    },
    {
      clubId: 'club-hk-kt-xtreme',
      name: '觀塘極限工坊',
      tag: 'KTX',
      region: 'HK',
      city: 'Hong Kong',
      district: '觀塘 Kwun Tong',
      bio: '東九龍觀塘廣場實戰工坊，主打單循環切磋、零件重量測試及新手裁判培訓。',
      homeVenueName: '觀塘廣場卡遊陀螺館 Kwun Tong X-Club',
      homeStoreId: 'store-hk-kt-xclub',
      recruiting: true,
      recruitmentNote: '歡迎東九龍放工陀螺手加入，每週三／六觀塘廣場開枱！',
      socialChannels: makeValidatedChannels([
        {
          id: 'ch-ktx-wa',
          platform: 'WHATSAPP',
          label: 'KTX 觀塘約戰組',
          value: 'https://chat.whatsapp.com/KTXKwunTongWorkshop',
          kind: 'URL',
        },
        {
          id: 'ch-ktx-fb',
          platform: 'FACEBOOK',
          label: '觀塘極限工坊專頁',
          value: 'https://www.facebook.com/ktx.beybladex.hk',
          kind: 'URL',
        },
      ]),
      founderBladerId: 'bld_hk_ref_ken',
      createdAt: isoAgo(95),
      updatedAt: isoAgo(2),
    },
    {
      clubId: 'club-hk-island-spin',
      name: '港島灣仔陀螺會',
      tag: 'HKI',
      region: 'HK',
      city: 'Hong Kong',
      district: '灣仔 Wan Chai',
      bio: '港島線持久及 CX Expand 專研社團，逢週日大有商場 3/F 固定開賽與新手教學。',
      homeVenueName: '灣仔大有商場 3/F 陀螺會',
      homeStoreId: 'store-hk-wc-taiyau',
      recruiting: true,
      recruitmentNote: '港島返工／學生優先，新手亦設免費借盤體驗！',
      socialChannels: makeValidatedChannels([
        {
          id: 'ch-hki-wa',
          platform: 'WHATSAPP',
          label: 'HKI 港島週日特訓群',
          value: 'https://chat.whatsapp.com/HKIIslandSpinClub',
          kind: 'URL',
        },
        {
          id: 'ch-hki-line',
          platform: 'LINE',
          label: 'HKI 港島社群 LINE',
          value: 'https://line.me/R/ti/g/hki-island-spin',
          kind: 'URL',
        },
        {
          id: 'ch-hki-wx',
          platform: 'WECHAT',
          label: '管理員微信號',
          value: 'HKI_WanChai_Bey2026',
          kind: 'HANDLE_OR_ID',
        },
      ]),
      founderBladerId: 'bld_hk_lamh',
      createdAt: isoAgo(85),
      updatedAt: isoAgo(2),
    },
    {
      clubId: 'club-hk-ssp-casual',
      name: '深水埗歡樂大聯盟',
      tag: 'SSP',
      region: 'HK',
      city: 'Hong Kong',
      district: '深水埗 Sham Shui Po',
      bio: '深水埗大型休閒同樂球會，聚集十二位週末輕鬆拉線陀螺手，主打無壓力聚會、零件交換及歡樂友誼賽。',
      homeVenueName: '深水埗戰神卡店 SSP X-Card Arena',
      homeStoreId: 'store-hk-ssp-xcard',
      recruiting: true,
      recruitmentNote: '零門檻歡迎新手及休閒玩家一齊玩！',
      socialChannels: makeValidatedChannels([
        {
          id: 'ch-ssp-wa',
          platform: 'WHATSAPP',
          label: 'SSP 週末吹水約戰群',
          value: 'https://chat.whatsapp.com/SSPCasualFunLeague',
          kind: 'URL',
        },
      ]),
      founderBladerId: 'bld_hk_ssp_c01',
      createdAt: isoAgo(70),
      updatedAt: isoAgo(4),
    },
    {
      clubId: 'club-tw-tpe-metal',
      name: '台北鋼鐵陀螺團',
      tag: 'TPE',
      region: 'TW',
      city: 'Taipei',
      district: '萬華區西門町 Wanhua',
      bio: '台北西門町萬年大樓競技戰隊，定期與台中／高雄戰友跨縣市舉辦 3on3 交流賽。',
      homeVenueName: '台北西門萬年戰鬥陀螺基地 Taipei X-Base',
      homeStoreId: 'store-tw-taipei-ximen',
      recruiting: true,
      recruitmentNote: '歡迎雙北及跨縣市戰友報名每週六西門團練。',
      socialChannels: makeValidatedChannels([
        {
          id: 'ch-tpe-line',
          platform: 'LINE',
          label: 'TPE 西門團練 LINE 群',
          value: 'https://line.me/R/ti/g/tpe-metal-bey2026',
          kind: 'URL',
        },
        {
          id: 'ch-tpe-fb',
          platform: 'FACEBOOK',
          label: '台北鋼鐵陀螺團粉專',
          value: 'https://www.facebook.com/tpe.metal.beyblade',
          kind: 'URL',
        },
      ]),
      founderBladerId: 'bld_tw_howard',
      createdAt: isoAgo(130),
      updatedAt: isoAgo(3),
    },
    {
      clubId: 'club-jp-akiba-x',
      name: '秋葉原極限部',
      tag: 'AKB',
      region: 'JP',
      city: 'Tokyo',
      district: '千代田区秋葉原 Akihabara',
      bio: '秋葉原ラジオ会館 B4 認定店常駐競技部，定期遠征香港及台北進行跨區 3on3 交流。',
      homeVenueName: '秋葉原 B4 認定店 Akiba BeyStadium',
      homeStoreId: 'store-jp-akiba-b4',
      recruiting: false,
      recruitmentNote: '目前採介紹制，歡迎海外遠征選手私訊約戰！',
      socialChannels: makeValidatedChannels([
        {
          id: 'ch-akb-dc',
          platform: 'DISCORD',
          label: 'AKB Xtreme Lab Discord',
          value: 'https://discord.gg/akiba-xtreme-bx',
          kind: 'URL',
        },
        {
          id: 'ch-akb-ig',
          platform: 'INSTAGRAM',
          label: '@akiba_xtreme_bx',
          value: 'https://www.instagram.com/akiba_xtreme_bx',
          kind: 'URL',
        },
      ]),
      founderBladerId: 'bld_jp_tokyomo',
      createdAt: isoAgo(155),
      updatedAt: isoAgo(2),
    },
  ];

  const clubMembers: ClubMemberRecord[] = [
    // [KLN] 6 primary members
    { membershipId: 'mem-kln-1', clubId: 'club-hk-kowloon', bladerId: 'bld_hk_benj', role: 'FOUNDER', isPrimaryClub: true, activeEventsLast90d: 4, joinedAt: isoAgo(110) },
    { membershipId: 'mem-kln-2', clubId: 'club-hk-kowloon', bladerId: 'bld_hk_niannian', role: 'OFFICER', isPrimaryClub: true, activeEventsLast90d: 3, joinedAt: isoAgo(108) },
    { membershipId: 'mem-kln-3', clubId: 'club-hk-kowloon', bladerId: 'bld_hk_sam_cult', role: 'OFFICER', isPrimaryClub: true, activeEventsLast90d: 3, joinedAt: isoAgo(105) },
    { membershipId: 'mem-kln-4', clubId: 'club-hk-kowloon', bladerId: 'bld_hk_jay', role: 'MEMBER', isPrimaryClub: true, activeEventsLast90d: 4, joinedAt: isoAgo(95) },
    { membershipId: 'mem-kln-5', clubId: 'club-hk-kowloon', bladerId: 'bld_hk_match', role: 'MEMBER', isPrimaryClub: true, activeEventsLast90d: 3, joinedAt: isoAgo(90) },
    { membershipId: 'mem-kln-6', clubId: 'club-hk-kowloon', bladerId: 'bld_hk_nam_mk', role: 'OFFICER', isPrimaryClub: true, activeEventsLast90d: 3, joinedAt: isoAgo(88) },

    // [KTX] 5 primary members
    { membershipId: 'mem-ktx-1', clubId: 'club-hk-kt-xtreme', bladerId: 'bld_hk_ref_ken', role: 'FOUNDER', isPrimaryClub: true, activeEventsLast90d: 4, joinedAt: isoAgo(95) },
    { membershipId: 'mem-ktx-2', clubId: 'club-hk-kt-xtreme', bladerId: 'bld_hk_kt_sam', role: 'OFFICER', isPrimaryClub: true, activeEventsLast90d: 3, joinedAt: isoAgo(92) },
    { membershipId: 'mem-ktx-3', clubId: 'club-hk-kt-xtreme', bladerId: 'bld_hk_lt_lok', role: 'MEMBER', isPrimaryClub: true, activeEventsLast90d: 2, joinedAt: isoAgo(85) },
    { membershipId: 'mem-ktx-4', clubId: 'club-hk-kt-xtreme', bladerId: 'bld_hk_ntk_fung', role: 'MEMBER', isPrimaryClub: true, activeEventsLast90d: 2, joinedAt: isoAgo(80) },
    { membershipId: 'mem-ktx-5', clubId: 'club-hk-kt-xtreme', bladerId: 'bld_hk_klb_long', role: 'MEMBER', isPrimaryClub: true, activeEventsLast90d: 2, joinedAt: isoAgo(76) },

    // [HKI] 4 primary members
    { membershipId: 'mem-hki-1', clubId: 'club-hk-island-spin', bladerId: 'bld_hk_lamh', role: 'FOUNDER', isPrimaryClub: true, activeEventsLast90d: 3, joinedAt: isoAgo(85) },
    { membershipId: 'mem-hki-2', clubId: 'club-hk-island-spin', bladerId: 'bld_hk_wc_yau', role: 'OFFICER', isPrimaryClub: true, activeEventsLast90d: 3, joinedAt: isoAgo(82) },
    { membershipId: 'mem-hki-3', clubId: 'club-hk-island-spin', bladerId: 'bld_hk_cwb_kit', role: 'MEMBER', isPrimaryClub: true, activeEventsLast90d: 2, joinedAt: isoAgo(75) },
    { membershipId: 'mem-hki-4', clubId: 'club-hk-island-spin', bladerId: 'bld_hk_np_yu', role: 'MEMBER', isPrimaryClub: true, activeEventsLast90d: 2, joinedAt: isoAgo(68) },

    // [SSP] 12 casual primary members (Anti-Zerg benchmark club!)
    ...Array.from({ length: 12 }, (_, idx): ClubMemberRecord => {
      const suffix = String(idx + 1).padStart(2, '0');
      return {
        membershipId: `mem-ssp-${idx + 1}`,
        clubId: 'club-hk-ssp-casual',
        bladerId: `bld_hk_ssp_c${suffix}`,
        role: idx === 0 ? 'FOUNDER' : idx === 1 ? 'OFFICER' : 'MEMBER',
        isPrimaryClub: true,
        activeEventsLast90d: 1,
        joinedAt: isoAgo(70 - idx),
      };
    }),

    // [TPE] 4 primary members
    { membershipId: 'mem-tpe-1', clubId: 'club-tw-tpe-metal', bladerId: 'bld_tw_howard', role: 'FOUNDER', isPrimaryClub: true, activeEventsLast90d: 3, joinedAt: isoAgo(130) },
    { membershipId: 'mem-tpe-2', clubId: 'club-tw-tpe-metal', bladerId: 'bld_tw_sean', role: 'OFFICER', isPrimaryClub: true, activeEventsLast90d: 2, joinedAt: isoAgo(115) },
    { membershipId: 'mem-tpe-3', clubId: 'club-tw-tpe-metal', bladerId: 'bld_tw_mars', role: 'MEMBER', isPrimaryClub: true, activeEventsLast90d: 3, joinedAt: isoAgo(108) },
    { membershipId: 'mem-tpe-4', clubId: 'club-tw-tpe-metal', bladerId: 'bld_tw_kai', role: 'MEMBER', isPrimaryClub: true, activeEventsLast90d: 2, joinedAt: isoAgo(75) },

    // [AKB] 4 primary members
    { membershipId: 'mem-akb-1', clubId: 'club-jp-akiba-x', bladerId: 'bld_jp_tokyomo', role: 'FOUNDER', isPrimaryClub: true, activeEventsLast90d: 4, joinedAt: isoAgo(155) },
    { membershipId: 'mem-akb-2', clubId: 'club-jp-akiba-x', bladerId: 'bld_jp_ren', role: 'OFFICER', isPrimaryClub: true, activeEventsLast90d: 3, joinedAt: isoAgo(150) },
    { membershipId: 'mem-akb-3', clubId: 'club-jp-akiba-x', bladerId: 'bld_jp_yuto', role: 'MEMBER', isPrimaryClub: true, activeEventsLast90d: 3, joinedAt: isoAgo(138) },
    { membershipId: 'mem-akb-4', clubId: 'club-jp-akiba-x', bladerId: 'bld_jp_kaito', role: 'MEMBER', isPrimaryClub: true, activeEventsLast90d: 2, joinedAt: isoAgo(120) },
  ];

  const clubAnnouncements: ClubAnnouncementRecord[] = [
    {
      announcementId: 'ann-kln-weekly-01',
      clubId: 'club-hk-kowloon',
      authorBladerId: 'bld_hk_benj',
      authorDisplayName: 'Benj',
      title: '【每週五固定團練】旺角信和 14/F 3on3 實戰排位 + CX-13 配裝實測',
      body: '逢星期五晚 19:30–22:30 喺旺角信和中心 14/F 固定開 4 張官方盤！本週重點測試 UX-20 榮耀戰神 E/W 軸對戰 CX-13 Bahamut Blitz 六格陣容，請自備 3on3 牌組同計時器。',
      pinned: true,
      createdAt: isoAgo(1),
    },
    {
      announcementId: 'ann-kln-wc-02',
      clubId: 'club-hk-kowloon',
      authorBladerId: 'bld_hk_niannian',
      authorDisplayName: '粘粘',
      title: '本週末灣仔 CX Expand 6格特訓賽集結通知',
      body: '各位 KLN 成員記得先喺「賽事廣場」報名 HKWC-CX26 預留席位，當日 13:30 灣仔大有商場集合簽到。',
      pinned: false,
      createdAt: isoAgo(2),
    },
    {
      announcementId: 'ann-ktx-01',
      clubId: 'club-hk-kt-xtreme',
      authorBladerId: 'bld_hk_ref_ken',
      authorDisplayName: 'Ken 哥',
      title: '【置頂】觀塘廣場單循環練習賽 & L1 桌裁規則工作坊',
      body: '每週六下午 15:00 舉行 6 人單循環快打，賽後設 20 分鐘官方 3on3 判罰與 Overkill 計分實例講解，免費參加！',
      pinned: true,
      createdAt: isoAgo(2),
    },
    {
      announcementId: 'ann-hki-01',
      clubId: 'club-hk-island-spin',
      authorBladerId: 'bld_hk_lamh',
      authorDisplayName: '曉嵐 LamH',
      title: '【置頂】港島灣仔週日左回旋與簡易棘輪交流聚會',
      body: '週日 14:00 灣仔大有商場 3/F 開放 3 張官方對戰盤，現場備有入門試玩陀螺，歡迎港島區新舊朋友一齊練發射角度。',
      pinned: true,
      createdAt: isoAgo(3),
    },
    {
      announcementId: 'ann-ssp-01',
      clubId: 'club-hk-ssp-casual',
      authorBladerId: 'bld_hk_ssp_c01',
      authorDisplayName: '深水埗阿康 Hong',
      title: '【置頂】週末歡樂抽籤雙打賽 & 零件交換市集',
      body: '星期日下午深水埗金華大廈 2/F 見！大家可以帶多出嘅棘輪同軸心嚟交換，輕鬆切磋唔計壓力。',
      pinned: true,
      createdAt: isoAgo(4),
    },
    {
      announcementId: 'ann-tpe-01',
      clubId: 'club-tw-tpe-metal',
      authorBladerId: 'bld_tw_howard',
      authorDisplayName: '西門阿傑 Howard',
      title: '【置頂】西門萬年 4F 週六 3on3 積分團練',
      body: '本週六 14:00 萬年商業大樓 4F 準時開打，歡迎中南部戰友北上交流！',
      pinned: true,
      createdAt: isoAgo(3),
    },
    {
      announcementId: 'ann-akb-01',
      clubId: 'club-jp-akiba-x',
      authorBladerId: 'bld_jp_tokyomo',
      authorDisplayName: '東京阿莫 Tomo',
      title: '【固定】秋葉原ラジオ会館 6F 週四夜間 3on3 練習會',
      body: '每週四 18:30 於秋葉原 B4 認定店開練，同時籌備下月港日跨區友誼見證賽。',
      pinned: true,
      createdAt: isoAgo(2),
    },
  ];

  const clubJoinRequests: ClubJoinRequestRecord[] = [
    {
      requestId: 'req-kln-seed-01',
      clubId: 'club-hk-kowloon',
      bladerId: 'bld_hk_np_yu',
      handle: 'northpoint_yu',
      displayName: '北角靖宇 Yu',
      message: '平時星期五收工都會過旺角打牌組，想申請兼任 KLN 交流團練（保持港島主球會不雙計分）！',
      status: 'PENDING',
      createdAt: isoAgo(1),
      reviewedByBladerId: null,
      reviewedAt: null,
    },
  ];

  return {
    clubs,
    clubMembers,
    clubAnnouncements,
    clubJoinRequests,
  };
}

/**
 * Seeds 6 realistic certified HK/APAC referees (2× L3_WITNESS, 2× L2_HEAD incl. @benj_hk, 2× L1_TABLE)
 * plus 1 non-COI incoming witness booking for @benj_hk.
 */
export function buildV5SeedReferees(nowUtc: number): {
  refereeProfiles: RefereeProfileRecord[];
  witnessBookings: WitnessBookingRecord[];
} {
  const dayMs = 86_400_000;
  const isoAgo = (days: number): string => new Date(nowUtc - days * dayMs).toISOString();
  const isoAhead = (hours: number): string => new Date(nowUtc + hours * 3_600_000).toISOString();

  const refereeProfiles: RefereeProfileRecord[] = [
    // L3_WITNESS #1 (club-hk-kt-xtreme)
    {
      bladerId: 'bld_hk_ref_ken',
      handle: 'ref_ken_hk',
      displayName: 'Ken 哥',
      districts: ['觀塘 Kwun Tong', '旺角 Mong Kok', '深水埗 Sham Shui Po'],
      languages: ['zh-HK', 'zh-CN', 'en'],
      bio: '資深 L3 見證裁判，熟悉 3on3 牌組核查、合法 Overkill 記分、發射犯規重賽與大賽爭議復核。',
      rateCard: {
        billingUnit: 'PER_EVENT',
        amountHkd: 400,
        travelNote: '九龍區免車馬費；港島／新界 +HK$50，線下 FPS / PayMe 直接結算。',
        availableForWitness: true,
        settlementMode: 'OFFLINE_DIRECT_NON_CUSTODIAL',
      },
      baseActivityStats: {
        officiatedMatches: 68,
        officiatedTournaments: 12,
        headJudgeEvents: 6,
        disputedMatches: 1,
        quizScorePct: 100,
        lastOfficiatedAtIso: isoAgo(3),
      },
      quizPassedAt: isoAgo(150),
      certifiedAt: isoAgo(120),
      createdAt: isoAgo(150),
      updatedAt: isoAgo(3),
    },
    // L3_WITNESS #2 (Independent — NO primary club, zero club COI!)
    {
      bladerId: 'bld_hk_ref_miki',
      handle: 'ref_miki_wc',
      displayName: 'Miki (獨立見證裁判)',
      districts: ['灣仔 Wan Chai', '銅鑼灣 Causeway Bay', '旺角 Mong Kok', '沙田 Sha Tin'],
      languages: ['zh-HK', 'en'],
      bio: '無球會隸屬獨立 L3 見證裁判，可為任何香港球會之 G1/GP 賽事及 1v1 排名見證挑戰提供零利益衝突執裁。',
      rateCard: {
        billingUnit: 'HOURLY',
        amountHkd: 150,
        travelNote: '港鐵沿線場地均可到場，最低 2 小時起計，現場 PayMe / 現金結算。',
        availableForWitness: true,
        settlementMode: 'OFFLINE_DIRECT_NON_CUSTODIAL',
      },
      baseActivityStats: {
        officiatedMatches: 44,
        officiatedTournaments: 7,
        headJudgeEvents: 3,
        disputedMatches: 1,
        quizScorePct: 100,
        lastOfficiatedAtIso: isoAgo(5),
      },
      quizPassedAt: isoAgo(140),
      certifiedAt: isoAgo(100),
      createdAt: isoAgo(140),
      updatedAt: isoAgo(5),
    },
    // L2_HEAD #1 — Demo hero @benj_hk (Benj)!
    {
      bladerId: 'bld_hk_benj',
      handle: 'benj_hk',
      displayName: 'Benj',
      districts: ['旺角 Mong Kok', '油麻地 Yau Ma Tei', '深水埗 Sham Shui Po'],
      languages: ['zh-HK', 'en', 'zh-CN'],
      bio: 'L2 認證主裁判，曾任多場旺角／觀塘 3on3 及單循環聯賽執法，追求零爭議快節奏記分。',
      rateCard: {
        billingUnit: 'PER_EVENT',
        amountHkd: 250,
        travelNote: '九龍區賽事及 1v1 見證挑戰優先，線下 FPS / PayMe 直接結算。',
        availableForWitness: true,
        settlementMode: 'OFFLINE_DIRECT_NON_CUSTODIAL',
      },
      baseActivityStats: {
        officiatedMatches: 18,
        officiatedTournaments: 3,
        headJudgeEvents: 1,
        disputedMatches: 0,
        quizScorePct: 100,
        lastOfficiatedAtIso: isoAgo(2),
      },
      quizPassedAt: isoAgo(90),
      certifiedAt: isoAgo(45),
      createdAt: isoAgo(90),
      updatedAt: isoAgo(2),
    },
    // L2_HEAD #2 — @nam_mk (卓楠 Nam)
    {
      bladerId: 'bld_hk_nam_mk',
      handle: 'nam_mk',
      displayName: '卓楠 Nam',
      districts: ['旺角 Mong Kok', '觀塘 Kwun Tong'],
      languages: ['zh-HK', 'en'],
      bio: '信和道場常駐主裁與排位賽調度員，熟悉瑞士輪與限時排位賽多桌協作。',
      rateCard: {
        billingUnit: 'HOURLY',
        amountHkd: 120,
        travelNote: '旺角／觀塘線晚間可支援，現場直接結算。',
        availableForWitness: true,
        settlementMode: 'OFFLINE_DIRECT_NON_CUSTODIAL',
      },
      baseActivityStats: {
        officiatedMatches: 22,
        officiatedTournaments: 4,
        headJudgeEvents: 2,
        disputedMatches: 1,
        quizScorePct: 80,
        lastOfficiatedAtIso: isoAgo(1),
      },
      quizPassedAt: isoAgo(105),
      certifiedAt: isoAgo(60),
      createdAt: isoAgo(105),
      updatedAt: isoAgo(1),
    },
    // L1_TABLE #1 — @lamh_hk (曉嵐 LamH)
    {
      bladerId: 'bld_hk_lamh',
      handle: 'lamh_hk',
      displayName: '曉嵐 LamH',
      districts: ['銅鑼灣 Causeway Bay', '灣仔 Wan Chai'],
      languages: ['zh-HK', 'en'],
      bio: 'L1 認證桌裁，熟悉港島區 3on3 牌組檢查與左回旋陀螺發射判定。',
      rateCard: {
        billingUnit: 'NEGOTIABLE',
        amountHkd: null,
        travelNote: '港島交流賽可商議車馬補貼，純線下直接結算。',
        availableForWitness: true,
        settlementMode: 'OFFLINE_DIRECT_NON_CUSTODIAL',
      },
      baseActivityStats: {
        officiatedMatches: 6,
        officiatedTournaments: 1,
        headJudgeEvents: 0,
        disputedMatches: 0,
        quizScorePct: 80,
        lastOfficiatedAtIso: isoAgo(10),
      },
      quizPassedAt: isoAgo(40),
      certifiedAt: isoAgo(38),
      createdAt: isoAgo(40),
      updatedAt: isoAgo(10),
    },
    // L1_TABLE #2 — @ximen_howard (西門阿傑 Howard)
    {
      bladerId: 'bld_tw_howard',
      handle: 'ximen_howard',
      displayName: '西門阿傑 Howard',
      districts: ['台北 · 西門町', '台北 · 中正區'],
      languages: ['zh-TW', 'en'],
      bio: '台北西門萬年基地認證桌裁，協助雙北週賽與新手檢錄執裁。',
      rateCard: {
        billingUnit: 'PER_EVENT',
        amountHkd: 200,
        travelNote: '雙北捷運沿線支援（約 NT$800 線下現場結算）。',
        availableForWitness: true,
        settlementMode: 'OFFLINE_DIRECT_NON_CUSTODIAL',
      },
      baseActivityStats: {
        officiatedMatches: 8,
        officiatedTournaments: 1,
        headJudgeEvents: 0,
        disputedMatches: 0,
        quizScorePct: 100,
        lastOfficiatedAtIso: isoAgo(7),
      },
      quizPassedAt: isoAgo(65),
      certifiedAt: isoAgo(60),
      createdAt: isoAgo(65),
      updatedAt: isoAgo(7),
    },
  ];

  // Seed 1 realistic PENDING incoming witness booking for @benj_hk (from @lamh_hk, different club -> 0 COI!)
  const witnessBookings: WitnessBookingRecord[] = [
    {
      bookingId: 'wb-seed-benj-01',
      bookingKind: 'WITNESSED_CHALLENGE',
      requesterBladerId: 'bld_hk_lamh',
      requesterHandle: 'lamh_hk',
      requesterDisplayName: '曉嵐 LamH',
      refereeBladerId: 'bld_hk_benj',
      refereeHandle: 'benj_hk',
      refereeDisplayName: 'Benj',
      tournamentId: null,
      opponentBladerId: 'bld_hk_wc_yau',
      opponentHandle: 'wanchai_yau',
      eventName: '灣仔大有商場 3on3 見證對決 (7分長盤測試)',
      venue: '香港灣仔莊士敦道181號大有商場3樓',
      scheduledAt: isoAhead(48),
      estimatedHours: 2,
      feeSplitMode: 'SPLIT_50_50',
      quotedFeeHkd: 250,
      settlementMode: 'OFFLINE_DIRECT_NON_CUSTODIAL',
      settlementDisclaimer: REFEREE_SETTLEMENT_DISCLAIMER,
      notes: '港島會內賽前 1v1 公開見證熱身，誠邀九龍聯盟獨立裁判 Benj 到場執法，費用由雙方 AA 線下 PayMe 結算。',
      status: 'PENDING',
      responseNote: null,
      createdAt: isoAgo(1),
      updatedAt: isoAgo(1),
    },
  ];

  return { refereeProfiles, witnessBookings };
}

/**
 * Seeds `hk-wc-cx-open`: an upcoming `REGISTRATION_OPEN` HK tournament backing existing
 * globe pin `pin-hk-wc-sunday` so `/events` (registered + managed + Event Square) is richly alive on login!
 */
export function buildSeedUpcomingHkEvent(
  nowUtc: number,
  deckArchetypes: readonly SeedDeckArchetype[],
): TournamentRecord {
  const id = 'hk-wc-cx-open';
  const joinCode = 'HKWC-CX26';
  const createdAt = new Date(nowUtc - 18 * 3_600_000).toISOString();
  const startsAt = new Date(nowUtc + 24 * 3_600_000).toISOString();
  const checkInDeadline = new Date(nowUtc + 23.5 * 3_600_000).toISOString();

  const roster: ReadonlyArray<{ bladerId: string; name: string; handle: string }> = [
    { bladerId: 'bld_hk_benj', name: 'Benj', handle: 'benj_hk' },
    { bladerId: 'bld_hk_niannian', name: '粘粘', handle: 'niannian_hk' },
    { bladerId: 'bld_hk_jay', name: 'Jay', handle: 'jay_hk_x' },
    { bladerId: 'bld_hk_lamh', name: '曉嵐 LamH', handle: 'lamh_hk' },
    { bladerId: 'bld_hk_kt_sam', name: '觀塘阿森 Sam', handle: 'kt_sam_x' },
    { bladerId: 'bld_hk_lt_lok', name: '藍田阿樂 Lok', handle: 'lt_lok_shark' },
    { bladerId: 'bld_hk_wc_yau', name: '灣仔天佑 Yau', handle: 'wanchai_yau' },
    { bladerId: 'bld_hk_cwb_kit', name: '銅鑼灣俊傑 Kit', handle: 'cwb_kit_x' },
  ];

  const players: TournamentPlayer[] = roster.map((entry, idx) => ({
    playerId: `${id}-p${String(idx + 1).padStart(2, '0')}`,
    userId: entry.bladerId,
    bladerId: entry.bladerId,
    name: entry.name,
    handle: entry.handle,
    initialSeed: idx + 1,
    droppedAfterRound: null,
    checkedIn: false,
    checkedInAt: null,
    checkInTicketCode: `CHK-HKWC-${String(idx + 1).padStart(2, '0')}`,
    registeredAt: new Date(nowUtc - (16 - idx) * 3_600_000).toISOString(),
  }));

  const deckRegistrations: PlayerDeckRegistration[] = players.map((p, idx) => {
    const reg = createDeckRegistration({
      registrationId: `reg-${p.playerId}`,
      tournamentId: id,
      playerId: p.playerId,
      visibilityPolicy: 'CLOSED_SWISS_OPEN_TOPCUT',
    });
    const arch = deckArchetypes[idx % deckArchetypes.length]!;
    return submitDraftDeck(reg, arch.slots, DEFAULT_PART_CATALOG).registration;
  });

  const stadiums = createStadiumPool(
    Array.from({ length: 3 }, (_, i) => ({
      stadiumId: `${id}-S${i + 1}`,
      name: `Stadium ${i + 1}`,
    })),
  );

  return {
    id,
    joinCode,
    visibility: 'PUBLIC_GLOBE',
    name: '港島灣仔 CX Expand 6格特訓賽',
    city: 'Hong Kong - Wan Chai',
    countryCode: 'HK',
    timezone: 'Asia/Hong_Kong',
    venueAddress: '灣仔莊士敦道181號大有商場3樓',
    lat: 22.2783,
    lng: 114.1747,
    status: 'REGISTRATION_OPEN',
    currentPhase: 'PHASE_1_SWISS',
    entryStage: 'SWISS_TO_TOPCUT',
    matchFormat: '3ON3_4_7',
    swissRounds: 5,
    currentSwissRound: 0,
    topCutConfig: {
      format: 'SPLIT_START_DE',
      upperCount: 4,
      lowerCount: 4,
      grandFinalsPolicy: 'BRACKET_RESET',
      advantageType: 'POINT_PLUS_ONE',
    },
    deckVisibility: 'CLOSED_SWISS_OPEN_TOPCUT',
    stadiumCount: 3,
    seatCap: 32,
    waitlist: [],
    checkInDeadline,
    onSiteFeeNote: 'HK$70 現場 FPS / PayMe · 歡迎 CX 六格與 UX-20 新環境交流',
    startsAt,
    creationMode: 'WIZARD',
    registrationMode: 'ADVANCE_SIGNUP',
    clubId: 'club-hk-kowloon',
    eventTier: 'G2',
    storeId: 'store-hk-wc-taiyau',
    wizardConfig: null,
    makespanEstimate: null,
    organizerId: 'org-hk-wc-league',
    organizerBladerId: 'bld_hk_benj',
    pinId: 'pin-hk-wc-sunday',
    createdAt,
    updatedAt: createdAt,
    players,
    swissRoundRecords: [],
    judges: buildDefaultJudges(createdAt, 'bld_hk_benj'),
    correctionRequests: [],
    topCutBracket: null,
    stadiums,
    deckRegistrations,
    matchLedgers: {},
  };
}
