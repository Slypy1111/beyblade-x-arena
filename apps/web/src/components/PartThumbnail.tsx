import { useEffect, useState } from 'react';
import type { PartDefinition } from '@beyblade-x/domain';
import { BEY_TYPE_LABELS, PART_BY_ID } from '../lib/partsHelpers.ts';
import { getPartAssetUrls } from '../lib/partAssets.ts';

export type ThumbSize = 'xs' | 'sm' | 'md' | 'lg';

const SIZE_CLASSES: Record<ThumbSize, string> = {
  xs: 'h-7 w-7 rounded-lg p-0.5',
  sm: 'h-9 w-9 rounded-xl p-0.5',
  md: 'h-11 w-11 rounded-xl p-1',
  lg: 'h-14 w-14 rounded-2xl p-1',
};

interface PartThumbnailProps {
  part: PartDefinition | null | undefined;
  size?: ThumbSize;
  variantUrl?: string | null;
  variantRev?: number;
  className?: string;
}

export function PartThumbnail({
  part,
  size = 'sm',
  variantUrl,
  variantRev: _variantRev,
  className = '',
}: PartThumbnailProps) {
  const [imgErr, setImgErr] = useState(false);
  const assets = getPartAssetUrls(part);
  const src = variantUrl ?? assets.primary;

  useEffect(() => {
    setImgErr(false);
  }, [src]);

  const typeInfo = part ? BEY_TYPE_LABELS[part.beyType] : null;
  const badgeText =
    part?.aliases.shortCodes?.[0]?.slice(0, 4) ??
    part?.aliases.en.slice(0, 2).toUpperCase() ??
    '?';

  return (
    <div
      className={`relative flex shrink-0 items-center justify-center overflow-hidden border border-white/12 bg-gradient-to-b from-[#141D2E] to-[#080C15] shadow-inner ${SIZE_CLASSES[size]} ${className}`}
      title={part ? `${part.aliases.zhCN} · ${part.aliases.en}` : undefined}
    >
      {src && !imgErr ? (
        <img
          src={src}
          alt={part?.aliases.en ?? 'Part'}
          loading="lazy"
          decoding="async"
          onError={() => setImgErr(true)}
          className="h-full w-full object-contain drop-shadow-[0_2px_4px_rgba(0,0,0,0.65)]"
        />
      ) : (
        <span
          className="font-mono-num text-[10px] font-black tracking-tight"
          style={{ color: typeInfo?.color ?? '#94A3B8' }}
        >
          {badgeText}
        </span>
      )}
    </div>
  );
}

const SLOT_ORDER_WEIGHT: Record<string, number> = {
  CX_LOCK_CHIP: 0,
  BLADE: 1,
  UX_EXPAND_BLADE: 1,
  CX_MAIN_BLADE: 1,
  CX_METAL_BLADE: 2,
  CX_OVER_BLADE: 3,
  CX_ASSIST_BLADE: 4,
  RATCHET: 5,
  BIT: 6,
  RATCHET_INTEGRATED_BIT: 6,
};

export function ComboThumbStrip({
  partIds,
  size = 'xs',
  maxItems = 6,
  variantRev,
}: {
  partIds: readonly string[];
  size?: ThumbSize;
  maxItems?: number;
  variantRev?: number;
}) {
  const parts = partIds
    .map((id) => PART_BY_ID.get(id))
    .filter((p): p is PartDefinition => Boolean(p))
    .sort((a, b) => (SLOT_ORDER_WEIGHT[a.category] ?? 9) - (SLOT_ORDER_WEIGHT[b.category] ?? 9))
    .slice(0, maxItems);

  if (parts.length === 0) return null;

  return (
    <div className="flex shrink-0 flex-wrap items-center gap-1">
      {parts.map((part) => (
        <PartThumbnail key={part.id} part={part} size={size} variantRev={variantRev} />
      ))}
    </div>
  );
}
