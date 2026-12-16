import { useMemo, useState } from 'react';
import {
  ArrowCounterClockwise,
  Check,
  Coins,
  Copy,
  DiceFive,
  ListNumbers,
  Shuffle,
  Sparkle,
  UsersFour,
  Wrench,
} from '@phosphor-icons/react';
import { useI18n } from '../lib/i18n.tsx';

type ToolTab = 'number' | 'roster' | 'groups' | 'coin';

function secureRandomInt(min: number, max: number): number {
  const lo = Math.ceil(Math.min(min, max));
  const hi = Math.floor(Math.max(min, max));
  const span = hi - lo + 1;
  if (span <= 1) return lo;
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    const arr = new Uint32Array(1);
    const limit = Math.floor(0xffffffff / span) * span;
    let val = 0;
    do {
      crypto.getRandomValues(arr);
      val = arr[0] ?? 0;
    } while (val >= limit);
    return lo + (val % span);
  }
  return lo + Math.floor(Math.random() * span);
}

function fisherYatesShuffle<T>(items: readonly T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = secureRandomInt(0, i);
    const tmp = arr[i]!;
    arr[i] = arr[j]!;
    arr[j] = tmp;
  }
  return arr;
}

const JIE_LONG_PREFIX =
  /^(?:[（(]\s*\d{1,3}\s*[）)]\s*|\d{1,3}\s*[.\u3001)）:：-]\s*|#\d{1,3}[\s.\u3001:：-]*|No\.?\s*\d{1,3}[\s.\u3001:：-]*|[①②③④⑤⑥⑦⑧⑨⑩⑪⑫⑬⑭⑮⑯⑰⑱⑲⑳][\s.\u3001]*|[-•·*▪▸►]\s+|\d{1,3}\s+(?=\S))/i;

function parseJieLongNames(raw: string): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const line of raw.split(/\r?\n/)) {
    const stripped = line.trim().replace(JIE_LONG_PREFIX, '').trim();
    if (!stripped) continue;
    const key = stripped.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(stripped);
  }
  return out;
}

const SAMPLE_JIE_LONG = `1. 阿南 Nam
2、林浩 LamH
3. 阿健 Ken
4) 小翼 Wing
5. 阿豪 Ho
6. 嘉文 Kelvin
7. 志明 Ming
8. 俊傑 Kit
9. 小嵐 Lam
10. 阿峰 Fung`;

export function ToolsView() {
  const { locale, t } = useI18n();
  const [activeTab, setActiveTab] = useState<ToolTab>('number');

  // Tab 1: Number Draw
  const [numMin, setNumMin] = useState(1);
  const [numMax, setNumMax] = useState(32);
  const [numCount, setNumCount] = useState(4);
  const [numUnique, setNumUnique] = useState(true);
  const [numRolling, setNumRolling] = useState(false);
  const [numResult, setNumResult] = useState<number[]>([]);
  const [numHistory, setNumHistory] = useState<Array<{ id: number; values: number[]; time: string }>>(
    [],
  );

  // Tab 2: Roster Draw
  const [rosterText, setRosterText] = useState(SAMPLE_JIE_LONG);
  const [rosterDrawCount, setRosterDrawCount] = useState(3);
  const [rosterWinners, setRosterWinners] = useState<string[]>([]);
  const [rosterRemaining, setRosterRemaining] = useState<string[]>([]);
  const [rosterCopied, setRosterCopied] = useState(false);

  // Tab 3: Random Grouping
  const [groupText, setGroupText] = useState(SAMPLE_JIE_LONG);
  const [groupMode, setGroupMode] = useState<'byGroups' | 'bySize'>('byGroups');
  const [groupCount, setGroupCount] = useState(4);
  const [playersPerGroup, setPlayersPerGroup] = useState(4);
  const [generatedGroups, setGeneratedGroups] = useState<Array<{ label: string; members: string[] }>>(
    [],
  );
  const [groupsCopied, setGroupsCopied] = useState(false);

  // Tab 4: First/Second & Side Flip
  const [playerALabel, setPlayerALabel] = useState('選手 A');
  const [playerBLabel, setPlayerBLabel] = useState('選手 B');
  const [flipping, setFlipping] = useState(false);
  const [coinResult, setCoinResult] = useState<{
    starterSide: 'A' | 'B';
    launchColor: 'RED' | 'BLUE';
    starterName: string;
    secondName: string;
    timestamp: string;
  } | null>(null);
  const [coinHistory, setCoinHistory] = useState<
    Array<{ id: number; text: string; color: 'RED' | 'BLUE'; time: string }>
  >([]);

  const parsedRosterNames = useMemo(() => parseJieLongNames(rosterText), [rosterText]);
  const parsedGroupNames = useMemo(() => parseJieLongNames(groupText), [groupText]);

  const runNumberDraw = () => {
    const lo = Math.min(numMin, numMax);
    const hi = Math.max(numMin, numMax);
    const span = hi - lo + 1;
    const count = Math.max(1, Math.min(numCount, numUnique ? span : 100));

    setNumRolling(true);
    let ticks = 0;
    const interval = window.setInterval(() => {
      ticks += 1;
      const preview = Array.from({ length: count }, () => secureRandomInt(lo, hi));
      setNumResult(preview);
      if (ticks >= 8) {
        window.clearInterval(interval);
        let finalVals: number[];
        if (numUnique) {
          const pool: number[] = [];
          for (let v = lo; v <= hi; v++) pool.push(v);
          finalVals = fisherYatesShuffle(pool).slice(0, count);
        } else {
          finalVals = Array.from({ length: count }, () => secureRandomInt(lo, hi));
        }
        setNumResult(finalVals);
        setNumRolling(false);
        setNumHistory((prev) => [
          {
            id: Date.now(),
            values: finalVals,
            time: new Date().toLocaleTimeString(locale, { hour12: false }),
          },
          ...prev.slice(0, 14),
        ]);
      }
    }, 55);
  };

  const runRosterDraw = () => {
    if (parsedRosterNames.length === 0) return;
    const shuffled = fisherYatesShuffle(parsedRosterNames);
    const take = Math.max(1, Math.min(rosterDrawCount, shuffled.length));
    setRosterWinners(shuffled.slice(0, take));
    setRosterRemaining(shuffled.slice(take));
    setRosterCopied(false);
  };

  const copyRosterWinners = async () => {
    if (rosterWinners.length === 0) return;
    const text = [
      `抽籤正選 / 候補中籤名單（共 ${rosterWinners.length} 人）：`,
      ...rosterWinners.map((n, i) => `${i + 1}. ${n}`),
    ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setRosterCopied(true);
      setTimeout(() => setRosterCopied(false), 2200);
    } catch {
      // ignore
    }
  };

  const runRandomGroups = () => {
    if (parsedGroupNames.length === 0) return;
    const shuffled = fisherYatesShuffle(parsedGroupNames);
    const totalGroups =
      groupMode === 'byGroups'
        ? Math.max(2, Math.min(8, groupCount))
        : Math.max(2, Math.min(8, Math.ceil(shuffled.length / Math.max(2, playersPerGroup))));
    const buckets: string[][] = Array.from({ length: totalGroups }, () => []);
    shuffled.forEach((name, idx) => {
      buckets[idx % totalGroups]!.push(name);
    });
    const labels = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H'];
    setGeneratedGroups(
      buckets.map((members, i) => ({
        label: `Group ${labels[i] ?? i + 1}`,
        members,
      })),
    );
    setGroupsCopied(false);
  };

  const copyGroups = async () => {
    if (generatedGroups.length === 0) return;
    const text = generatedGroups
      .map(
        (g) =>
          `【${g.label}】(${g.members.length}人)\n${g.members.map((m, idx) => `  ${idx + 1}. ${m}`).join('\n')}`,
      )
      .join('\n\n');
    try {
      await navigator.clipboard.writeText(text);
      setGroupsCopied(true);
      setTimeout(() => setGroupsCopied(false), 2200);
    } catch {
      // ignore
    }
  };

  const runCoinFlip = () => {
    setFlipping(true);
    window.setTimeout(() => {
      const aStarts = secureRandomInt(0, 1) === 0;
      const redLaunch = secureRandomInt(0, 1) === 0;
      const starterSide: 'A' | 'B' = aStarts ? 'A' : 'B';
      const launchColor: 'RED' | 'BLUE' = redLaunch ? 'RED' : 'BLUE';
      const nameA = playerALabel.trim() || '選手 A';
      const nameB = playerBLabel.trim() || '選手 B';
      const starterName = aStarts ? nameA : nameB;
      const secondName = aStarts ? nameB : nameA;
      const time = new Date().toLocaleTimeString(locale, { hour12: false });

      setCoinResult({
        starterSide,
        launchColor,
        starterName,
        secondName,
        timestamp: time,
      });
      setCoinHistory((prev) => [
        {
          id: Date.now(),
          text: `${starterSide === 'A' ? t('tools.aFirstBSecond') : t('tools.bFirstASecond')} (${starterName} · ${launchColor === 'RED' ? t('tools.redSide') : t('tools.blueSide')})`,
          color: launchColor,
          time,
        },
        ...prev.slice(0, 14),
      ]);
      setFlipping(false);
    }, 380);
  };

  return (
    <div className="mx-auto max-w-[1280px] px-4 py-8 sm:px-8 space-y-6">
      {/* Header */}
      <div className="bezel-outer">
        <div className="bezel-inner p-6 sm:p-8 space-y-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <div className="inline-flex items-center gap-1.5 rounded-full border border-[#10B981]/35 bg-[#10B981]/12 px-3 py-1 text-[11px] font-bold text-[#10B981]">
                <Wrench size={14} weight="fill" />
                <span>{t('tools.badge')}</span>
              </div>
              <h1 className="font-display mt-3 text-3xl font-extrabold tracking-tight text-[#F4F7FA] sm:text-4xl">
                {t('tools.title')}
              </h1>
              <p className="mt-1.5 text-sm text-[#A6B4C8]">
                {t('tools.sub')}
              </p>
            </div>
          </div>

          {/* 4 Interactive Tool Tabs */}
          <div className="flex flex-wrap gap-2 border-t border-white/8 pt-4">
            {(
              [
                { id: 'number', label: t('tools.tabNumber'), icon: DiceFive },
                { id: 'roster', label: t('tools.tabRoster'), icon: ListNumbers },
                { id: 'groups', label: t('tools.tabGroups'), icon: UsersFour },
                { id: 'coin', label: t('tools.tabCoin'), icon: Coins },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-bold transition ${
                    active
                      ? 'border-[#00D4FF] bg-[#00D4FF] text-[#05070B] shadow-[0_6px_20px_rgba(0,212,255,0.28)]'
                      : 'border-white/12 bg-[#05070B] text-[#A6B4C8] hover:border-[#00D4FF]/50 hover:text-white'
                  }`}
                >
                  <Icon size={16} weight={active ? 'fill' : 'bold'} />
                  <span>{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* TAB 1: Number Draw */}
      {activeTab === 'number' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="bezel-card rounded-3xl p-6 lg:col-span-7 space-y-5">
            <h2 className="font-display text-lg font-bold text-[#F4F7FA]">
              {t('tools.numTitle')}
            </h2>

            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#A6B4C8]">{t('tools.minVal')}</label>
                <input
                  type="number"
                  value={numMin}
                  onChange={(e) => setNumMin(Number(e.target.value) || 0)}
                  className="font-mono-num w-full rounded-xl border border-white/14 bg-[#05070B] px-3.5 py-2.5 text-base font-bold text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#A6B4C8]">{t('tools.maxVal')}</label>
                <input
                  type="number"
                  value={numMax}
                  onChange={(e) => setNumMax(Number(e.target.value) || 1)}
                  className="font-mono-num w-full rounded-xl border border-white/14 bg-[#05070B] px-3.5 py-2.5 text-base font-bold text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#A6B4C8]">{t('tools.drawCount')}</label>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={numCount}
                  onChange={(e) => setNumCount(Math.max(1, Number(e.target.value) || 1))}
                  className="font-mono-num w-full rounded-xl border border-white/14 bg-[#05070B] px-3.5 py-2.5 text-base font-bold text-white"
                />
              </div>
            </div>

            <label className="flex cursor-pointer items-center gap-2.5 rounded-2xl border border-white/10 bg-[#05070B] px-4 py-3 text-xs text-[#F4F7FA]">
              <input
                type="checkbox"
                checked={numUnique}
                onChange={(e) => setNumUnique(e.target.checked)}
                className="accent-[#00D4FF]"
              />
              <span>{t('tools.uniqueCheck')}</span>
            </label>

            <button
              type="button"
              disabled={numRolling}
              onClick={runNumberDraw}
              className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#00D4FF] py-3 text-sm font-extrabold text-[#05070B] shadow-[0_10px_30px_rgba(0,212,255,0.28)] transition hover:bg-[#3CE0FF] active:scale-[0.99] disabled:opacity-60"
            >
              <DiceFive size={18} weight="fill" />
              <span>{numRolling ? t('tools.drawingBtn') : t('tools.drawNowBtn')}</span>
            </button>

            <div className="rounded-3xl border border-[#00D4FF]/30 bg-[#05070B] p-6 text-center">
              <div className="text-[11px] font-mono-num uppercase tracking-wider text-[#8B97A8]">
                DRAW RESULT
              </div>
              {numResult.length > 0 ? (
                <div className="mt-4 flex flex-wrap justify-center gap-3">
                  {numResult.map((val, idx) => (
                    <div
                      key={`${val}-${idx}`}
                      className={`flex h-16 min-w-[64px] items-center justify-center rounded-2xl border px-4 font-mono-num text-2xl font-black transition ${
                        numRolling
                          ? 'border-[#FFB020]/50 bg-[#FFB020]/15 text-[#FFB020] scale-95'
                          : 'border-[#00D4FF]/60 bg-[#00D4FF]/14 text-[#00D4FF]'
                      }`}
                    >
                      {val}
                    </div>
                  ))}
                </div>
              ) : (
                <p className="mt-4 text-xs text-[#6E7E94]">{t('tools.drawEmptyHint')}</p>
              )}
            </div>
          </div>

          <div className="bezel-card rounded-3xl p-6 lg:col-span-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#F4F7FA]">
                {t('tools.historyTitle', { n: numHistory.length })}
              </h3>
              {numHistory.length > 0 && (
                <button
                  type="button"
                  onClick={() => setNumHistory([])}
                  className="inline-flex items-center gap-1 text-[11px] text-[#8B97A8] hover:text-white"
                >
                  <ArrowCounterClockwise size={12} />
                  <span>{t('common.clear')}</span>
                </button>
              )}
            </div>
            <div className="max-h-96 space-y-2 overflow-y-auto">
              {numHistory.map((h, idx) => (
                <div
                  key={h.id}
                  className="flex items-center justify-between gap-2 rounded-2xl border border-white/8 bg-[#05070B] px-3.5 py-2.5 text-xs"
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono-num text-[10px] text-[#6E7E94]">
                      #{numHistory.length - idx}
                    </span>
                    <span className="font-mono-num font-bold text-[#F4F7FA]">
                      {h.values.join(' · ')}
                    </span>
                  </div>
                  <span className="font-mono-num text-[10px] text-[#6E7E94]">{h.time}</span>
                </div>
              ))}
              {numHistory.length === 0 && (
                <p className="py-10 text-center text-xs text-[#6E7E94]">{t('tools.historyEmpty')}</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Roster Draw (WeChat / WhatsApp 接龍 paste) */}
      {activeTab === 'roster' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="bezel-card rounded-3xl p-6 lg:col-span-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[#F4F7FA]">
                {t('tools.rosterTitle')}
              </h2>
              <span className="font-mono-num rounded-full bg-[#00D4FF]/14 px-2.5 py-0.5 text-xs font-bold text-[#00D4FF]">
                {t('tools.recognizedCount', { n: parsedRosterNames.length })}
              </span>
            </div>
            <p className="text-xs text-[#8B97A8]">
              {t('tools.rosterHint')}
            </p>
            <textarea
              rows={10}
              value={rosterText}
              onChange={(e) => setRosterText(e.target.value)}
              placeholder={t('tools.rosterPlaceholder')}
              className="w-full rounded-2xl border border-white/14 bg-[#05070B] p-3.5 text-xs leading-relaxed text-[#F4F7FA] focus:border-[#00D4FF] focus:outline-none"
            />
            <div className="flex flex-wrap items-center gap-3">
              <div className="flex items-center gap-2">
                <label className="text-xs font-semibold text-[#A6B4C8]">{t('tools.drawQuotaLabel')}</label>
                <input
                  type="number"
                  min={1}
                  max={Math.max(1, parsedRosterNames.length)}
                  value={rosterDrawCount}
                  onChange={(e) => setRosterDrawCount(Math.max(1, Number(e.target.value) || 1))}
                  className="font-mono-num w-20 rounded-xl border border-white/14 bg-[#05070B] px-3 py-2 text-sm font-bold text-white"
                />
              </div>
              <button
                type="button"
                disabled={parsedRosterNames.length === 0}
                onClick={runRosterDraw}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-full bg-[#00D4FF] px-5 py-2.5 text-xs font-extrabold text-[#05070B] hover:bg-[#3CE0FF] disabled:opacity-45"
              >
                <Sparkle size={15} weight="fill" />
                <span>{t('tools.drawWinnersBtn', { n: rosterDrawCount })}</span>
              </button>
            </div>
          </div>

          <div className="bezel-card rounded-3xl p-6 lg:col-span-6 space-y-5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#10B981]">
                {t('tools.winnersTitle', { n: rosterWinners.length })}
              </h3>
              {rosterWinners.length > 0 && (
                <button
                  type="button"
                  onClick={() => void copyRosterWinners()}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#00D4FF]/40 bg-[#00D4FF]/12 px-3 py-1 text-[11px] font-bold text-[#00D4FF]"
                >
                  {rosterCopied ? <Check size={13} /> : <Copy size={13} />}
                  <span>{rosterCopied ? t('tools.copiedWinners') : t('tools.copyWinners')}</span>
                </button>
              )}
            </div>

            {rosterWinners.length > 0 ? (
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {rosterWinners.map((name, idx) => (
                  <div
                    key={`${name}-${idx}`}
                    className="flex items-center gap-2.5 rounded-2xl border border-[#10B981]/40 bg-[#10B981]/10 px-3.5 py-2.5"
                  >
                    <span className="font-mono-num flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#10B981] text-xs font-black text-[#05070B]">
                      {idx + 1}
                    </span>
                    <span className="truncate text-sm font-bold text-[#F4F7FA]">{name}</span>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-white/12 bg-[#05070B]/60 py-10 text-center text-xs text-[#6E7E94]">
                {t('tools.rosterEmptyHint')}
              </div>
            )}

            <div className="border-t border-white/8 pt-4">
              <div className="mb-2 text-xs font-semibold text-[#8B97A8]">
                {t('tools.remainingTitle', { n: rosterRemaining.length })}
              </div>
              {rosterRemaining.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {rosterRemaining.map((name, idx) => (
                    <span
                      key={`${name}-${idx}`}
                      className="rounded-full border border-white/10 bg-[#05070B] px-3 py-1 text-xs text-[#A6B4C8]"
                    >
                      {name}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[#6E7E94]">{t('tools.remainingEmpty')}</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Random Grouping */}
      {activeTab === 'groups' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="bezel-card rounded-3xl p-6 lg:col-span-5 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-bold text-[#F4F7FA]">{t('tools.groupInputTitle')}</h2>
              <span className="font-mono-num rounded-full bg-[#00D4FF]/14 px-2.5 py-0.5 text-xs font-bold text-[#00D4FF]">
                {t('tools.recognizedCount', { n: parsedGroupNames.length })}
              </span>
            </div>

            <textarea
              rows={9}
              value={groupText}
              onChange={(e) => setGroupText(e.target.value)}
              className="w-full rounded-2xl border border-white/14 bg-[#05070B] p-3.5 text-xs leading-relaxed text-[#F4F7FA] focus:border-[#00D4FF] focus:outline-none"
            />

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setGroupMode('byGroups')}
                className={`rounded-xl border px-3 py-2 text-xs font-bold transition ${
                  groupMode === 'byGroups'
                    ? 'border-[#00D4FF] bg-[#00D4FF]/14 text-[#00D4FF]'
                    : 'border-white/10 bg-[#05070B] text-[#A6B4C8]'
                }`}
              >
                {t('tools.modeByGroups')}
              </button>
              <button
                type="button"
                onClick={() => setGroupMode('bySize')}
                className={`rounded-xl border px-3 py-2 text-xs font-bold transition ${
                  groupMode === 'bySize'
                    ? 'border-[#00D4FF] bg-[#00D4FF]/14 text-[#00D4FF]'
                    : 'border-white/10 bg-[#05070B] text-[#A6B4C8]'
                }`}
              >
                {t('tools.modeBySize')}
              </button>
            </div>

            {groupMode === 'byGroups' ? (
              <div className="flex flex-wrap gap-1.5">
                {[2, 3, 4, 5, 6, 7, 8].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setGroupCount(n)}
                    className={`rounded-full border px-3.5 py-1.5 font-mono-num text-xs font-bold ${
                      groupCount === n
                        ? 'border-[#00D4FF] bg-[#00D4FF] text-[#05070B]'
                        : 'border-white/12 bg-[#05070B] text-[#CBD5E1]'
                    }`}
                  >
                    {t('tools.groupUnit', { n })}
                  </button>
                ))}
              </div>
            ) : (
              <div className="flex items-center gap-2">
                <label className="text-xs font-semibold text-[#A6B4C8]">{t('tools.perGroupLabel')}</label>
                <input
                  type="number"
                  min={2}
                  max={16}
                  value={playersPerGroup}
                  onChange={(e) => setPlayersPerGroup(Math.max(2, Number(e.target.value) || 4))}
                  className="font-mono-num w-24 rounded-xl border border-white/14 bg-[#05070B] px-3 py-2 text-sm font-bold text-white"
                />
              </div>
            )}

            <button
              type="button"
              disabled={parsedGroupNames.length < 2}
              onClick={runRandomGroups}
              className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#00D4FF] py-3 text-xs font-extrabold text-[#05070B] hover:bg-[#3CE0FF] disabled:opacity-45"
            >
              <Shuffle size={16} weight="bold" />
              <span>{t('tools.generateGroupsBtn')}</span>
            </button>
          </div>

          <div className="bezel-card rounded-3xl p-6 lg:col-span-7 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#F4F7FA]">
                {t('tools.groupResultsTitle', { n: generatedGroups.length })}
              </h3>
              {generatedGroups.length > 0 && (
                <button
                  type="button"
                  onClick={() => void copyGroups()}
                  className="inline-flex items-center gap-1.5 rounded-full border border-[#00D4FF]/40 bg-[#00D4FF]/12 px-3.5 py-1.5 text-xs font-bold text-[#00D4FF]"
                >
                  {groupsCopied ? <Check size={14} /> : <Copy size={14} />}
                  <span>{groupsCopied ? t('tools.copiedGroups') : t('tools.copyGroups')}</span>
                </button>
              )}
            </div>

            {generatedGroups.length > 0 ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {generatedGroups.map((group) => (
                  <div
                    key={group.label}
                    className="rounded-2xl border border-white/10 bg-[#05070B] p-4 space-y-2.5"
                  >
                    <div className="flex items-center justify-between border-b border-white/8 pb-2">
                      <span className="font-mono-num text-sm font-extrabold text-[#00D4FF]">
                        {group.label}
                      </span>
                      <span className="font-mono-num text-[11px] text-[#8B97A8]">
                        {group.members.length}
                      </span>
                    </div>
                    <div className="space-y-1.5">
                      {group.members.map((member, mIdx) => (
                        <div
                          key={`${member}-${mIdx}`}
                          className="flex items-center gap-2 text-xs text-[#F4F7FA]"
                        >
                          <span className="font-mono-num w-5 text-[10px] text-[#6E7E94]">
                            {mIdx + 1}.
                          </span>
                          <span className="truncate font-semibold">{member}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-white/12 bg-[#05070B]/60 py-16 text-center text-xs text-[#6E7E94]">
                {t('tools.groupsEmptyHint')}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: First/Second & Side Flip */}
      {activeTab === 'coin' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="bezel-card rounded-3xl p-6 lg:col-span-7 space-y-5">
            <h2 className="font-display text-lg font-bold text-[#F4F7FA]">
              {t('tools.coinTitle')}
            </h2>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#A6B4C8]">{t('tools.sideALabel')}</label>
                <input
                  value={playerALabel}
                  onChange={(e) => setPlayerALabel(e.target.value)}
                  className="w-full rounded-xl border border-white/14 bg-[#05070B] px-3.5 py-2 text-xs text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-[#A6B4C8]">{t('tools.sideBLabel')}</label>
                <input
                  value={playerBLabel}
                  onChange={(e) => setPlayerBLabel(e.target.value)}
                  className="w-full rounded-xl border border-white/14 bg-[#05070B] px-3.5 py-2 text-xs text-white"
                />
              </div>
            </div>

            <button
              type="button"
              disabled={flipping}
              onClick={runCoinFlip}
              className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#FFB020] py-3.5 text-sm font-extrabold text-[#05070B] shadow-[0_10px_30px_rgba(255,176,32,0.28)] transition hover:bg-[#FFC24D] active:scale-[0.99] disabled:opacity-60"
            >
              <Coins size={18} weight="fill" className={flipping ? 'animate-spin' : ''} />
              <span>{flipping ? t('tools.flippingBtn') : t('tools.flipBtn')}</span>
            </button>

            <div className="rounded-3xl border border-white/10 bg-[#05070B] p-6 text-center">
              {coinResult ? (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-center gap-2.5">
                    <span className="rounded-full border border-[#00D4FF]/50 bg-[#00D4FF]/15 px-4 py-1.5 font-display text-lg font-black text-[#00D4FF]">
                      {coinResult.starterSide === 'A'
                        ? t('tools.aFirstBSecond')
                        : t('tools.bFirstASecond')}
                    </span>
                    <span
                      className={`rounded-full border px-4 py-1.5 font-display text-lg font-black ${
                        coinResult.launchColor === 'RED'
                          ? 'border-[#FF3B5C]/50 bg-[#FF3B5C]/15 text-[#FF8CA0]'
                          : 'border-[#00D4FF]/50 bg-[#00D4FF]/15 text-[#00D4FF]'
                      }`}
                    >
                      {coinResult.launchColor === 'RED' ? t('tools.redSide') : t('tools.blueSide')}
                    </span>
                  </div>
                  <div className="text-sm text-[#CBD5E1]">
                    {t('tools.starterLabel')}<strong className="text-[#F4F7FA]">{coinResult.starterName}</strong>
                    <span className="mx-2 text-[#6E7E94]">|</span>
                    {t('tools.secondLabel')}<strong className="text-[#A6B4C8]">{coinResult.secondName}</strong>
                  </div>
                  <div className="font-mono-num text-[11px] text-[#6E7E94]">
                    {t('tools.decidedAt', { time: coinResult.timestamp })}
                  </div>
                </div>
              ) : (
                <p className="py-6 text-xs text-[#6E7E94]">
                  {t('tools.coinEmptyHint')}
                </p>
              )}
            </div>
          </div>

          <div className="bezel-card rounded-3xl p-6 lg:col-span-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-[#F4F7FA]">
                {t('tools.coinHistoryTitle', { n: coinHistory.length })}
              </h3>
              {coinHistory.length > 0 && (
                <button
                  type="button"
                  onClick={() => setCoinHistory([])}
                  className="text-[11px] text-[#8B97A8] hover:text-white"
                >
                  {t('common.clear')}
                </button>
              )}
            </div>
            <div className="max-h-80 space-y-2 overflow-y-auto">
              {coinHistory.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-2 rounded-2xl border border-white/8 bg-[#05070B] px-3.5 py-2.5 text-xs"
                >
                  <span
                    className={
                      item.color === 'RED'
                        ? 'font-semibold text-[#FF8CA0]'
                        : 'font-semibold text-[#00D4FF]'
                    }
                  >
                    {item.text}
                  </span>
                  <span className="font-mono-num text-[10px] text-[#6E7E94]">{item.time}</span>
                </div>
              ))}
              {coinHistory.length === 0 && (
                <p className="py-10 text-center text-xs text-[#6E7E94]">{t('tools.coinHistoryEmpty')}</p>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
