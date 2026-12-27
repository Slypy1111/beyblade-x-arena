import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type {
  BracketFormat,
  DeckVisibilityPolicy,
  GrandFinalsPolicy,
  WizardEntryStage,
  WizardMatchFormat,
} from '@beyblade-x/domain';

export type WorkspaceMode = 'lite' | 'full';

export const WORKSPACE_MODE_STORAGE_KEY = 'bxa_workspace_mode_v1';
export const LAST_HOST_CONFIG_STORAGE_KEY = 'bxa_last_host_config_v1';

export interface LastHostConfig {
  savedAt: string;
  name: string;
  city: string;
  countryCode: string;
  timezone: string;
  entryStage: WizardEntryStage;
  matchFormat: WizardMatchFormat;
  playerCount: number;
  seatCap: number;
  swissRounds: number;
  stadiumCount: number;
  topCutFormat: BracketFormat;
  topCutUpperCount: number;
  topCutLowerCount: number;
  grandFinalsPolicy: GrandFinalsPolicy;
  includeThirdPlace?: boolean;
  deckVisibility: DeckVisibilityPolicy;
  registrationMode: 'ADVANCE_SIGNUP' | 'ONSITE_WALKIN';
}

export function loadLastHostConfig(): LastHostConfig | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(LAST_HOST_CONFIG_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<LastHostConfig>;
    if (
      typeof parsed.playerCount !== 'number' ||
      !Number.isFinite(parsed.playerCount) ||
      parsed.playerCount < 3 ||
      parsed.playerCount > 256 ||
      typeof parsed.entryStage !== 'string' ||
      typeof parsed.topCutFormat !== 'string'
    ) {
      return null;
    }
    return {
      savedAt: typeof parsed.savedAt === 'string' ? parsed.savedAt : new Date().toISOString(),
      name: typeof parsed.name === 'string' ? parsed.name : '',
      city: typeof parsed.city === 'string' && parsed.city.trim() ? parsed.city : 'Hong Kong',
      countryCode:
        typeof parsed.countryCode === 'string' && parsed.countryCode.trim()
          ? parsed.countryCode
          : 'HK',
      timezone:
        typeof parsed.timezone === 'string' && parsed.timezone.trim()
          ? parsed.timezone
          : 'Asia/Hong_Kong',
      entryStage: parsed.entryStage as WizardEntryStage,
      matchFormat: (parsed.matchFormat as WizardMatchFormat) || '3ON3_4_7',
      playerCount: parsed.playerCount,
      seatCap:
        typeof parsed.seatCap === 'number' && parsed.seatCap >= parsed.playerCount
          ? parsed.seatCap
          : parsed.playerCount,
      swissRounds: typeof parsed.swissRounds === 'number' ? parsed.swissRounds : 4,
      stadiumCount: typeof parsed.stadiumCount === 'number' && parsed.stadiumCount >= 1 ? parsed.stadiumCount : 4,
      topCutFormat: parsed.topCutFormat as BracketFormat,
      topCutUpperCount: typeof parsed.topCutUpperCount === 'number' ? parsed.topCutUpperCount : 4,
      topCutLowerCount: typeof parsed.topCutLowerCount === 'number' ? parsed.topCutLowerCount : 4,
      grandFinalsPolicy: (parsed.grandFinalsPolicy as GrandFinalsPolicy) || 'SINGLE_SET_ADVANTAGE',
      includeThirdPlace: parsed.includeThirdPlace,
      deckVisibility: (parsed.deckVisibility as DeckVisibilityPolicy) || 'CLOSED_SWISS_OPEN_TOPCUT',
      registrationMode:
        parsed.registrationMode === 'ONSITE_WALKIN' ? 'ONSITE_WALKIN' : 'ADVANCE_SIGNUP',
    };
  } catch {
    return null;
  }
}

export function saveLastHostConfig(config: LastHostConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LAST_HOST_CONFIG_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // Ignore restricted private-browsing storage errors
  }
}

function detectInitialWorkspaceMode(): WorkspaceMode {
  if (typeof window === 'undefined') return 'lite';
  try {
    const queryUi = new URLSearchParams(window.location.search).get('ui')?.trim().toLowerCase();
    if (queryUi === 'full' || queryUi === 'lite') {
      try {
        window.localStorage.setItem(WORKSPACE_MODE_STORAGE_KEY, queryUi);
      } catch {
        // ignore storage errors
      }
      return queryUi;
    }
    const saved = window.localStorage.getItem(WORKSPACE_MODE_STORAGE_KEY);
    if (saved === 'full' || saved === 'lite') return saved;
  } catch {
    // ignore storage errors
  }
  return 'lite';
}

interface WorkspaceModeContextValue {
  workspaceMode: WorkspaceMode;
  isLiteMode: boolean;
  setWorkspaceMode: (mode: WorkspaceMode) => void;
  toggleWorkspaceMode: () => void;
}

const WorkspaceModeContext = createContext<WorkspaceModeContextValue | null>(null);

export function WorkspaceModeProvider({ children }: { children: ReactNode }) {
  const [workspaceMode, setWorkspaceModeState] = useState<WorkspaceMode>(detectInitialWorkspaceMode);

  const setWorkspaceMode = useCallback((next: WorkspaceMode) => {
    setWorkspaceModeState(next);
    try {
      window.localStorage.setItem(WORKSPACE_MODE_STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  }, []);

  const toggleWorkspaceMode = useCallback(() => {
    setWorkspaceModeState((prev) => {
      const next: WorkspaceMode = prev === 'lite' ? 'full' : 'lite';
      try {
        window.localStorage.setItem(WORKSPACE_MODE_STORAGE_KEY, next);
      } catch {
        // ignore storage errors
      }
      return next;
    });
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    document.documentElement.dataset.workspaceMode = workspaceMode;
  }, [workspaceMode]);

  const value = useMemo<WorkspaceModeContextValue>(
    () => ({
      workspaceMode,
      isLiteMode: workspaceMode === 'lite',
      setWorkspaceMode,
      toggleWorkspaceMode,
    }),
    [workspaceMode, setWorkspaceMode, toggleWorkspaceMode],
  );

  return <WorkspaceModeContext.Provider value={value}>{children}</WorkspaceModeContext.Provider>;
}

export function useWorkspaceMode(): WorkspaceModeContextValue {
  const ctx = useContext(WorkspaceModeContext);
  if (!ctx) {
    throw new Error('useWorkspaceMode must be used inside WorkspaceModeProvider');
  }
  return ctx;
}
