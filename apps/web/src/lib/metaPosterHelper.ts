import type { SegmentTelemetryReport } from '@beyblade-x/domain';
import type { AppLocale } from './i18n.tsx';
import { getPartAssetUrls } from './partAssets.ts';
import {
  CATEGORY_LABELS,
  PART_BY_ID,
  PART_BY_MOLD,
  formatComboDisplay,
  formatPartName,
  formatSignatureDisplay,
  resolveSignatureToParts,
} from './partsHelpers.ts';
import type {
  MetaPosterComboStat,
  MetaPosterDeckSlot,
  MetaPosterPartStat,
  MetaReportPosterInput,
} from './posterGenerator.ts';
import type { MetaApiResponse } from './types.ts';
import { resolveActiveLocale } from './shareChannels.ts';

export function buildMetaReportPosterInput(params: {
  meta: MetaApiResponse;
  segment: 'ALL' | 'SWISS' | 'TOPCUT';
  title: string;
  subtitle: string;
  scopeBadge: string;
  shareUrl: string;
  joinCode?: string;
  locale: AppLocale;
}): MetaReportPosterInput {
  const { meta, segment, title, subtitle, scopeBadge, shareUrl, joinCode, locale } = params;
  const report: SegmentTelemetryReport =
    segment === 'SWISS' ? meta.swiss : segment === 'TOPCUT' ? meta.topCut : meta.all;

  const championDeckSlots: MetaPosterDeckSlot[] | undefined = meta.championDeck?.slots
    ? meta.championDeck.slots.map((slot) => {
        const urls = slot.partIds
          .map((pid) => {
            const p = PART_BY_ID.get(pid);
            return p ? getPartAssetUrls(p).primary : null;
          })
          .filter((u): u is string => Boolean(u));
        return {
          slotIndex: slot.slotIndex,
          displayName: formatComboDisplay(slot.partIds, locale),
          partIds: slot.partIds,
          imageUrls: urls,
        };
      })
    : undefined;

  const topParts: MetaPosterPartStat[] = (report.parts ?? []).slice(0, 5).map((entry) => {
    const partDef = PART_BY_MOLD.get(entry.canonicalMoldId);
    const asset = getPartAssetUrls(partDef ?? entry.canonicalMoldId);
    return {
      canonicalMoldId: entry.canonicalMoldId,
      displayName: partDef ? formatPartName(partDef, locale) : entry.canonicalMoldId,
      categoryLabel: partDef ? CATEGORY_LABELS[partDef.category] : '',
      imageUrl: asset.primary,
      usageShare: entry.usageShare,
      matchWinRate: entry.matchWinRate,
      topCutConversionRate: entry.topCutConversionRate,
      usageCount: entry.usageCount,
      lowSample: entry.lowSample,
    };
  });

  const topCombos: MetaPosterComboStat[] = (report.combos ?? []).slice(0, 5).map((combo) => {
    const parts = resolveSignatureToParts(combo.canonicalSignature);
    const imageUrls = parts
      .map((p) => getPartAssetUrls(p).primary)
      .filter((u): u is string => Boolean(u));
    return {
      displayName: formatSignatureDisplay(combo.canonicalSignature, locale),
      imageUrls,
      usageShare: combo.usageShare,
      matchWinRate: combo.matchWinRate,
      boutWinRate: combo.winRate,
      totalBouts: combo.totalBouts,
      totalMatches: combo.totalMatches,
    };
  });

  return {
    title,
    subtitle,
    scopeBadge,
    totalSnapshots: report.totalSnapshots,
    totalMatches: report.totalMatches,
    verifiedBoutMatches: report.verifiedBoutMatches,
    scoreOnlyMatches: report.scoreOnlyMatches,
    totalBouts: report.totalBouts,
    finishShares: report.globalFinishShares,
    championName: meta.championDeck?.playerName ?? null,
    championHandle: meta.championDeck?.handle ?? null,
    championDeckSlots,
    topParts,
    topCombos,
    shareUrl,
    joinCode,
    locale: resolveActiveLocale(locale),
  };
}
