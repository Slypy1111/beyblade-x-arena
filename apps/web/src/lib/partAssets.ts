import type { PartDefinition } from '@beyblade-x/domain';
import rawManifest from './partsAssetsManifest.json';

interface PartAssetEntry {
  primary: string;
  variants: string[];
}

interface PartsAssetsManifest {
  schemaVersion: number;
  batch: string;
  moldCount: number;
  assetCount: number;
  totalBytes: number;
  molds: Record<string, PartAssetEntry>;
}

const MANIFEST = rawManifest as PartsAssetsManifest;
const VARIANT_PREF_KEY = 'bxa_part_variant_prefs_v1';
const DEFAULT_LOADOUT_KEY = 'bxa_default_loadout_id_v1';

export const PARTS_ASSETS_SUMMARY = {
  batch: MANIFEST.batch,
  moldCount: MANIFEST.moldCount,
  assetCount: MANIFEST.assetCount,
};

function loadVariantPrefs(): Record<string, number> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(VARIANT_PREF_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const out: Record<string, number> = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === 'number' && Number.isInteger(v) && v >= 0) {
        out[k] = v;
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function getPreferredVariantIndex(moldId: string): number {
  return loadVariantPrefs()[moldId] ?? 0;
}

export function setPreferredVariantIndex(moldId: string, index: number): void {
  if (typeof window === 'undefined') return;
  try {
    const prefs = loadVariantPrefs();
    prefs[moldId] = Math.max(0, Math.floor(index));
    window.localStorage.setItem(VARIANT_PREF_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage quota / private mode
  }
}

export function getPartAssetUrls(moldOrPart: string | PartDefinition | null | undefined): {
  primary: string | null;
  variants: string[];
} {
  if (!moldOrPart) return { primary: null, variants: [] };
  const moldId = typeof moldOrPart === 'string' ? moldOrPart : moldOrPart.canonicalMoldId;
  const entry = MANIFEST.molds[moldId];
  if (!entry || entry.variants.length === 0) {
    return { primary: null, variants: [] };
  }
  const prefIdx = getPreferredVariantIndex(moldId);
  const safeIdx = prefIdx < entry.variants.length ? prefIdx : 0;
  return {
    primary: entry.variants[safeIdx] ?? entry.primary,
    variants: entry.variants,
  };
}

export function getDefaultLoadoutId(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem(DEFAULT_LOADOUT_KEY);
  } catch {
    return null;
  }
}

export function setDefaultLoadoutId(loadoutId: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (!loadoutId) {
      window.localStorage.removeItem(DEFAULT_LOADOUT_KEY);
    } else {
      window.localStorage.setItem(DEFAULT_LOADOUT_KEY, loadoutId);
    }
  } catch {
    // ignore storage errors
  }
}
