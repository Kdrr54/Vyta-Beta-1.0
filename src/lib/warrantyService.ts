import type { RingFinish } from '../types';

export interface WarrantyStatus {
  email: string | null;
  active: boolean;
  plan?: string;
  expiresAt?: string;
  source: 'remote' | 'registry' | 'none';
}

export interface AccountMembershipStatus {
  email: string | null;
  founderNumber: number | null;
  founderTotal: number;
  ringOwner?: boolean;
  ringFinish?: RingFinish;
  ringSize?: number;
  sizingPending?: boolean;
  sizingKitShipped?: boolean;
  confirmSizeUrl?: string;
  aureliusActive: boolean;
  aureliusPlan: 'trial_3m' | 'aurelius_monthly' | 'pack_aurelius_care' | 'none';
  aureliusExpiresAt?: string;
  aurelCareActive: boolean;
  aurelCarePlan: 'aurel_care' | 'pack_aurelius_care' | 'legal_2y' | 'none';
  aurelCareExpiresAt?: string;
  source: 'remote' | 'registry' | 'none';
  syncedAt?: number;
}

export interface WarrantyRecord {
  active: boolean;
  plan?: string;
  expiresAt?: string;
  founderNumber?: number;
  aureliusActive?: boolean;
  aureliusPlan?: 'trial_3m' | 'aurelius_monthly' | 'pack_aurelius_care' | 'none';
}

/**
 * Registre local des e-mails vérifiés (complété dynamiquement par l'API Shopify / Customer Account).
 * Par défaut vide : aucun statut payant n'est accordé arbitrairement sans preuve d'achat.
 */
const VERIFIED_WARRANTY_REGISTRY: Record<string, WarrantyRecord> = {};

const ACCOUNT_EMAIL_KEY = 'aurel_account_email';
const WARRANTY_API_URL_KEY = 'aurel_warranty_api_url';
const MEMBERSHIP_CACHE_KEY = 'aurel_membership_status';

export function formatFounderBadge(
  founderNumber: number | null | undefined,
  total = 200
): string | null {
  if (typeof founderNumber !== 'number' || !Number.isFinite(founderNumber) || founderNumber < 0) {
    return null;
  }
  return `N° ${String(Math.round(founderNumber)).padStart(3, '0')} / ${total}`;
}

export function getAccountEmail(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(ACCOUNT_EMAIL_KEY);
    const cleaned = raw?.trim().toLowerCase();
    return cleaned && cleaned.includes('@') ? cleaned : null;
  } catch {
    return null;
  }
}

export function setAccountEmail(email: string | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (email && email.trim()) {
      localStorage.setItem(ACCOUNT_EMAIL_KEY, email.trim().toLowerCase());
    } else {
      localStorage.removeItem(ACCOUNT_EMAIL_KEY);
    }
  } catch (_) {}
}

export function getCachedMembership(): AccountMembershipStatus | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(MEMBERSHIP_CACHE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as AccountMembershipStatus;
  } catch {
    return null;
  }
}

export const MEMBERSHIP_CACHE_TTL_MS = 15 * 60 * 1000; // 15 min

export function saveCachedMembership(status: AccountMembershipStatus): void {
  if (typeof window === 'undefined') return;
  try {
    const payload: AccountMembershipStatus = {
      ...status,
      syncedAt: status.syncedAt ?? Date.now(),
    };
    localStorage.setItem(MEMBERSHIP_CACHE_KEY, JSON.stringify(payload));
  } catch (_) {}
}

/**
 * Récupère le badge Édition Fondateur (N° XXX / 200) + statuts Aurelius & Aurel Care
 * associés à l'e-mail client (Shopify / API distante si configurée, sinon registre vérifié).
 */
export async function lookupAccountMembership(emailInput?: string | null): Promise<AccountMembershipStatus> {
  const email = (emailInput ?? getAccountEmail())?.trim().toLowerCase() || null;
  const empty: AccountMembershipStatus = {
    email,
    founderNumber: null,
    founderTotal: 200,
    ringOwner: false,
    aureliusActive: false,
    aureliusPlan: 'none',
    aurelCareActive: false,
    aurelCarePlan: 'none',
    source: 'none',
  };
  if (!email) return empty;

  const cached = getCachedMembership();
  const isCacheFresh = Boolean(
    cached &&
    cached.source === 'remote' &&
    cached.email === email &&
    cached.syncedAt &&
    Date.now() - cached.syncedAt < MEMBERSHIP_CACHE_TTL_MS
  );
  if (isCacheFresh && cached) {
    return cached;
  }

  const remoteEndpoint =
    (typeof import.meta !== 'undefined' && (import.meta as any).env?.VITE_AUREL_WARRANTY_API) ||
    (typeof window !== 'undefined' ? localStorage.getItem(WARRANTY_API_URL_KEY) : null);

  if (remoteEndpoint && /^https?:\/\//i.test(remoteEndpoint)) {
    try {
      const separator = remoteEndpoint.includes('?') ? '&' : '?';
      const res = await fetch(`${remoteEndpoint}${separator}email=${encodeURIComponent(email)}`, {
        method: 'GET',
        headers: { Accept: 'application/json' },
      });
      if (res.ok) {
        const payload = await res.json();
        const careActive = Boolean(payload?.warranty?.active ?? payload?.active);
        const aureliusActive = Boolean(payload?.aurelius?.active ?? payload?.aureliusActive);
        const founderNum =
          typeof payload?.founderNumber === 'number' && payload.founderNumber >= 0 && payload.founderNumber <= 200
            ? Math.round(payload.founderNumber)
            : null;
        const result: AccountMembershipStatus = {
          email,
          founderNumber: founderNum,
          founderTotal: 200,
          aureliusActive,
          aureliusPlan: payload?.aurelius?.plan || (aureliusActive ? 'trial_3m' : 'none'),
          aurelCareActive: careActive,
          aurelCarePlan: payload?.warranty?.plan || (careActive ? 'aurel_care' : 'none'),
          aurelCareExpiresAt: typeof (payload?.warranty?.expiresAt ?? payload?.expiresAt) === 'string'
            ? (payload?.warranty?.expiresAt ?? payload?.expiresAt)
            : undefined,
          source: 'remote',
        };
        saveCachedMembership(result);
        return result;
      }
    } catch (_) {}
  }

  const record = VERIFIED_WARRANTY_REGISTRY[email];
  if (record) {
    const result: AccountMembershipStatus = {
      email,
      founderNumber: record.founderNumber ?? null,
      founderTotal: 200,
      aureliusActive: Boolean(record.aureliusActive),
      aureliusPlan: record.aureliusPlan || (record.aureliusActive ? 'trial_3m' : 'none'),
      aurelCareActive: Boolean(record.active),
      aurelCarePlan: (record.plan as AccountMembershipStatus['aurelCarePlan']) || (record.active ? 'aurel_care' : 'none'),
      aurelCareExpiresAt: record.expiresAt,
      source: 'registry',
    };
    saveCachedMembership(result);
    return result;
  }

  saveCachedMembership(empty);
  return empty;
}

/**
 * Vérifie la couverture Aurel Care associée à l'adresse e-mail de l'utilisateur.
 */
export async function checkWarrantyForEmail(emailInput?: string | null): Promise<WarrantyStatus> {
  const m = await lookupAccountMembership(emailInput);
  return {
    email: m.email,
    active: m.aurelCareActive,
    plan: m.aurelCarePlan !== 'none' ? m.aurelCarePlan : undefined,
    expiresAt: m.aurelCareExpiresAt,
    source: m.source,
  };
}
