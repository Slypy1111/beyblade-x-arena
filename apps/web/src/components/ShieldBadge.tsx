import type { ShieldState } from '@beyblade-x/domain';
import { useI18n } from '../lib/i18n.tsx';
import { makeZhText } from '../lib/zhText.ts';

interface ShieldBadgeProps {
  state: ShieldState;
  compact?: boolean;
}

export function ShieldBadge({ state, compact = false }: ShieldBadgeProps) {
  const { locale } = useI18n();
  const zh = makeZhText(locale);

  if (state === 'ACTIVE') {
    return (
      <span
        className="inline-flex items-center gap-1 rounded border border-[#00D4FF]/40 bg-[#00D4FF]/12 px-1.5 py-0.5 text-[11px] font-medium text-[#00D4FF] whitespace-nowrap"
        title={zh(
          '上位組復活甲生效中：首敗不會淘汰，將墜入下位組繼續作戰',
          'Upper Shield Active: first loss drops to Lower Bracket instead of elimination',
        )}
      >
        <span aria-hidden="true">🛡️</span>
        <span>{compact ? zh('復活甲', 'Shield') : zh('復活甲生效', 'Shield Active')}</span>
      </span>
    );
  }
  if (state === 'CONSUMED') {
    return (
      <span
        className="inline-flex items-center gap-1 rounded border border-[#FFB020]/40 bg-[#FFB020]/12 px-1.5 py-0.5 text-[11px] font-medium text-[#FFB020] whitespace-nowrap"
        title={zh(
          '復活甲已消耗：從上位組墜落，此場再敗即淘汰',
          'Shield Consumed: dropped from Upper Bracket; next loss eliminates',
        )}
      >
        <span aria-hidden="true">💔</span>
        <span>{compact ? zh('甲已消耗', 'Broken') : zh('復活甲已消耗', 'Shield Broken')}</span>
      </span>
    );
  }
  return (
    <span
      className="inline-flex items-center gap-1 rounded border border-[#FF3B5C]/40 bg-[#FF3B5C]/12 px-1.5 py-0.5 text-[11px] font-medium text-[#FF3B5C] whitespace-nowrap"
      title={zh(
        '單敗淘汰區：沒有復活甲，落敗即止步',
        'Single Elimination Zone: no shield; loss eliminates',
      )}
    >
      <span aria-hidden="true">☠️</span>
      <span>{zh('單敗區', 'Elim Zone')}</span>
    </span>
  );
}
