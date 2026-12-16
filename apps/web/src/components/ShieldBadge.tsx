import type { ShieldState } from '@beyblade-x/domain';

interface ShieldBadgeProps {
  state: ShieldState;
  compact?: boolean;
}

export function ShieldBadge({ state, compact = false }: ShieldBadgeProps) {
  if (state === 'ACTIVE') {
    return (
      <span
        className="inline-flex items-center gap-1 rounded border border-[#00D4FF]/40 bg-[#00D4FF]/12 px-1.5 py-0.5 text-[11px] font-medium text-[#00D4FF] whitespace-nowrap"
        title="上位組復活甲生效中：首敗不會淘汰，將墜入下位組繼續作戰"
      >
        <span aria-hidden="true">🛡️</span>
        <span>{compact ? '復活甲' : '復活甲生效'}</span>
      </span>
    );
  }
  if (state === 'CONSUMED') {
    return (
      <span
        className="inline-flex items-center gap-1 rounded border border-[#FFB020]/40 bg-[#FFB020]/12 px-1.5 py-0.5 text-[11px] font-medium text-[#FFB020] whitespace-nowrap"
        title="復活甲已消耗：從上位組墜落，此場再敗即淘汰"
      >
        <span aria-hidden="true">💔</span>
        <span>{compact ? '甲已消耗' : '復活甲已消耗'}</span>
      </span>
    );
  }
  return (
    <span
      className="inline-flex items-center gap-1 rounded border border-[#FF3B5C]/40 bg-[#FF3B5C]/12 px-1.5 py-0.5 text-[11px] font-medium text-[#FF3B5C] whitespace-nowrap"
      title="單敗淘汰區：沒有復活甲，落敗即止步"
    >
      <span aria-hidden="true">☠️</span>
      <span>{compact ? '單敗區' : '單敗區'}</span>
    </span>
  );
}
