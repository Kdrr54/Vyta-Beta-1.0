import { Capacitor, CapacitorHttp } from '@capacitor/core';
import type { RingFinish } from '../types';
import {
  AccountMembershipStatus,
  MEMBERSHIP_CACHE_TTL_MS,
  getAccountEmail,
  getCachedMembership,
  saveCachedMembership,
  setAccountEmail,
} from './warrantyService';

export const SHOPIFY_STORE_URL = 'https://aurelring.com';
export const AUREL_FIREBASE_LOOKUP_URL = 'https://lookupmembership-2zcksyfzxq-ew.a.run.app';
export const AUREL_FIREBASE_STUDY_URL = 'https://submitanonymousstudy-2zcksyfzxq-ew.a.run.app';
export const SHOPIFY_SHOP_ID = '110655504714';
export const SHOPIFY_CLIENT_ID = '457fdc8a-7e58-4036-ba59-4192ad5223d4';
export const SHOPIFY_CALLBACK_SCHEME = `shop.${SHOPIFY_SHOP_ID}.app`;
export const SHOPIFY_REDIRECT_URI = `${SHOPIFY_CALLBACK_SCHEME}://callback`;

const AUTHORIZE_URL = `https://shopify.com/authentication/${SHOPIFY_SHOP_ID}/oauth/authorize`;
const TOKEN_URL = `https://shopify.com/authentication/${SHOPIFY_SHOP_ID}/oauth/token`;
const GRAPHQL_URL = `https://shopify.com/${SHOPIFY_SHOP_ID}/account/customer/api/2025-01/graphql`;

const SESSION_KEY = 'aurel_shopify_session';

export interface ShopifySession {
  accessToken: string;
  refreshToken?: string;
  idToken?: string;
  expiresAt: number; // ms epoch
}

export interface ShopifyLoginResult {
  ok: boolean;
  cancelled?: boolean;
  error?: string;
  email?: string;
  firstName?: string;
  membership?: AccountMembershipStatus;
}

/**
 * Exécute un POST HTTP via CapacitorHttp (URLSession natif iOS / OkHttp Android)
 * pour contourner définitivement les blocages CORS de WKWebView ("Load failed")
 * sans aucun serveur intermédiaire.
 */
async function nativeHttpPost(
  url: string,
  headers: Record<string, string>,
  data: string | Record<string, any>
): Promise<{ status: number; data: any }> {
  if (Capacitor.isNativePlatform()) {
    const res = await CapacitorHttp.post({
      url,
      headers,
      data,
    });
    let parsed = res.data;
    if (typeof parsed === 'string') {
      try {
        parsed = JSON.parse(parsed);
      } catch {
        // keep raw string
      }
    }
    return { status: res.status, data: parsed };
  }

  const res = await fetch(url, {
    method: 'POST',
    headers,
    body: typeof data === 'string' ? data : JSON.stringify(data),
  });
  const text = await res.text().catch(() => '');
  let parsed: any = text;
  try {
    parsed = JSON.parse(text);
  } catch {
    // keep raw string
  }
  return { status: res.status, data: parsed };
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function generateRandomString(byteLength = 32): string {
  const arr = new Uint8Array(byteLength);
  crypto.getRandomValues(arr);
  return toBase64Url(arr);
}

async function sha256Base64Url(input: string): Promise<string> {
  const data = new TextEncoder().encode(input);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  return toBase64Url(new Uint8Array(hashBuffer));
}

export function getShopifySession(): ShopifySession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ShopifySession;
    if (!parsed?.accessToken) return null;
    return parsed;
  } catch {
    return null;
  }
}

function saveShopifySession(session: ShopifySession | null): void {
  if (typeof window === 'undefined') return;
  try {
    if (session) {
      localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    } else {
      localStorage.removeItem(SESSION_KEY);
    }
  } catch (_) {}
}

export function isShopifyNativeAuthSupported(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    Capacitor.isNativePlatform() &&
    Boolean((window as any).webkit?.messageHandlers?.aurelAuth)
  );
}

async function launchNativeAuthSession(authUrl: string): Promise<{ url?: string; error?: string }> {
  return new Promise((resolve) => {
    const handler = (ev: Event) => {
      window.removeEventListener('aurelAuthCallback', handler);
      const detail = (ev as CustomEvent)?.detail || {};
      resolve({ url: detail.url, error: detail.error });
    };
    window.addEventListener('aurelAuthCallback', handler);

    try {
      (window as any).webkit.messageHandlers.aurelAuth.postMessage({
        action: 'start',
        url: authUrl,
        callbackScheme: SHOPIFY_CALLBACK_SCHEME,
        ephemeral: false,
      });
    } catch (err: any) {
      window.removeEventListener('aurelAuthCallback', handler);
      resolve({ error: err?.message || 'native_bridge_error' });
    }
  });
}

async function exchangeCodeForToken(code: string, codeVerifier: string): Promise<ShopifySession> {
  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    client_id: SHOPIFY_CLIENT_ID,
    redirect_uri: SHOPIFY_REDIRECT_URI,
    code,
    code_verifier: codeVerifier,
  }).toString();

  const res = await nativeHttpPost(
    TOKEN_URL,
    { 'Content-Type': 'application/x-www-form-urlencoded' },
    body
  );

  if (res.status < 200 || res.status >= 300 || !res.data?.access_token) {
    const detail = typeof res.data === 'string' ? res.data.slice(0, 120) : JSON.stringify(res.data || {}).slice(0, 120);
    throw new Error(`Shopify token exchange failed (${res.status}): ${detail}`);
  }

  const data = res.data;
  const expiresInSec = typeof data.expires_in === 'number' ? data.expires_in : 3600;
  const session: ShopifySession = {
    accessToken: data.access_token,
    refreshToken: data.refresh_token,
    idToken: data.id_token,
    expiresAt: Date.now() + Math.max(60, expiresInSec - 60) * 1000,
  };
  saveShopifySession(session);
  return session;
}

export async function refreshShopifySession(): Promise<ShopifySession | null> {
  const current = getShopifySession();
  if (!current) return null;
  if (Date.now() < current.expiresAt) return current;
  if (!current.refreshToken) return null;

  try {
    const body = new URLSearchParams({
      grant_type: 'refresh_token',
      client_id: SHOPIFY_CLIENT_ID,
      refresh_token: current.refreshToken,
    }).toString();

    const res = await nativeHttpPost(
      TOKEN_URL,
      { 'Content-Type': 'application/x-www-form-urlencoded' },
      body
    );

    if (res.status < 200 || res.status >= 300 || !res.data?.access_token) return null;
    const data = res.data;
    const expiresInSec = typeof data.expires_in === 'number' ? data.expires_in : 3600;
    const updated: ShopifySession = {
      accessToken: data.access_token,
      refreshToken: data.refresh_token || current.refreshToken,
      idToken: data.id_token || current.idToken,
      expiresAt: Date.now() + Math.max(60, expiresInSec - 60) * 1000,
    };
    saveShopifySession(updated);
    return updated;
  } catch {
    return null;
  }
}

async function queryCustomerAccountGraphQL(accessToken: string, query: string): Promise<any> {
  const res = await nativeHttpPost(
    GRAPHQL_URL,
    {
      'Content-Type': 'application/json',
      Authorization: accessToken,
    },
    { query }
  );
  if (res.status < 200 || res.status >= 300) {
    throw new Error(`Shopify GraphQL HTTP ${res.status}`);
  }
  return res.data;
}

const FULL_CUSTOMER_QUERY = `
  query AurelCustomerMembership {
    customer {
      firstName
      emailAddress {
        emailAddress
      }
      founderMetafield: metafield(namespace: "aurel", key: "founder_number") {
        value
      }
      sizeMetafield: metafield(namespace: "aurel", key: "ring_size") {
        value
      }
      orders(first: 20, sortKey: PROCESSED_AT, reverse: true) {
        nodes {
          name
          financialStatus
          cancelledAt
          processedAt
          fulfillments(first: 5) {
            nodes {
              createdAt
              estimatedDeliveryAt
              fulfillmentLineItems(first: 10) {
                nodes {
                  lineItem {
                    sku
                    title
                  }
                }
              }
            }
          }
          lineItems(first: 10) {
            nodes {
              sku
              title
              variantTitle
              customAttributes {
                key
                value
              }
            }
          }
        }
      }
      subscriptionContracts(first: 20) {
        nodes {
          status
          nextBillingDate
          lines(first: 10) {
            nodes {
              sku
              title
            }
          }
        }
      }
    }
  }
`;

const BASIC_CUSTOMER_QUERY = `
  query AurelCustomerBasic {
    customer {
      firstName
      emailAddress {
        emailAddress
      }
      founderMetafield: metafield(namespace: "aurel", key: "founder_number") {
        value
      }
      orders(first: 20, sortKey: PROCESSED_AT, reverse: true) {
        nodes {
          financialStatus
          cancelledAt
          processedAt
          lineItems(first: 10) {
            nodes {
              sku
              title
              variantTitle
            }
          }
        }
      }
    }
  }
`;

function matchSkuOrTitle(
  item: { sku?: string | null; title?: string | null },
  skuPrefix: string,
  titleKeyword: string
): boolean {
  const sku = (item?.sku || '').trim().toUpperCase();
  const title = (item?.title || '').trim().toLowerCase();
  if (sku && sku.startsWith(skuPrefix.toUpperCase())) return true;
  if (title && title.includes(titleKeyword.toLowerCase())) return true;
  return false;
}

function inferRingFinishFromItem(item: { sku?: string | null; title?: string | null; variantTitle?: string | null }): RingFinish | undefined {
  const sku = (item?.sku || '').trim().toUpperCase();
  const text = `${item?.title || ''} ${item?.variantTitle || ''}`.toLowerCase();
  if (sku.includes('GOLD') || text.includes('or') || text.includes('gold') || text.includes('champagne')) return 'champagne';
  if (sku.includes('BLACK') || text.includes('noir') || text.includes('black') || text.includes('gunmetal') || text.includes('matte')) return 'gunmetal';
  if (sku.includes('ROSE') || text.includes('rose')) return 'rose';
  if (sku.includes('SILVER') || text.includes('argent') || text.includes('silver') || text.includes('titane')) return 'silver';
  return undefined;
}

function inferRingSizeFromText(raw?: string | null): number | undefined {
  if (!raw) return undefined;
  const m = String(raw).match(/\b(6|7|8|9|10|11|12|13)\b/);
  if (!m) return undefined;
  const n = parseInt(m[1], 10);
  return n >= 6 && n <= 13 ? n : undefined;
}

export async function fetchShopifyCustomerMembership(
  explicitToken?: string
): Promise<{ email: string | null; firstName?: string; membership: AccountMembershipStatus } | null> {
  const session = explicitToken
    ? { accessToken: explicitToken, expiresAt: Date.now() + 3600_000 }
    : await refreshShopifySession();
  if (!session?.accessToken) return null;

  let payload: any;
  try {
    payload = await queryCustomerAccountGraphQL(session.accessToken, FULL_CUSTOMER_QUERY);
    if (!payload?.data?.customer && Array.isArray(payload?.errors)) {
      payload = await queryCustomerAccountGraphQL(session.accessToken, BASIC_CUSTOMER_QUERY);
    }
  } catch {
    try {
      payload = await queryCustomerAccountGraphQL(session.accessToken, BASIC_CUSTOMER_QUERY);
    } catch {
      return null;
    }
  }

  const customer = payload?.data?.customer;
  if (!customer) return null;

  const email = (customer.emailAddress?.emailAddress || '').trim().toLowerCase() || null;
  const firstName =
    typeof customer.firstName === 'string' && customer.firstName.trim()
      ? customer.firstName.trim()
      : undefined;

  if (email) {
    setAccountEmail(email);
  }

  // 1. Parse Founder Number (`aurel.founder_number`) & confirmed Ring Size (`aurel.ring_size`)
  let founderNumber: number | null = null;
  const rawFounder = customer.founderMetafield?.value ?? customer.metafield?.value;
  if (rawFounder !== undefined && rawFounder !== null && rawFounder !== '') {
    const parsedNum = parseInt(String(rawFounder), 10);
    if (Number.isFinite(parsedNum) && parsedNum >= 0 && parsedNum <= 200) {
      founderNumber = parsedNum;
    }
  }

  let ringSize: number | undefined;
  const rawSize = customer.sizeMetafield?.value;
  if (rawSize !== undefined && rawSize !== null && rawSize !== '') {
    const parsedSize = parseInt(String(rawSize), 10);
    if (Number.isFinite(parsedSize) && parsedSize >= 6 && parsedSize <= 13) {
      ringSize = parsedSize;
    }
  }

  // 2. Parse active subscription contracts (Pack Aurelius Care, Aurel Care, Aurelius)
  let aurelCareActive = false;
  let aurelCarePlan: AccountMembershipStatus['aurelCarePlan'] = 'none';
  let aurelCareExpiresAt: string | undefined;
  let aureliusActive = false;
  let aureliusPlan: AccountMembershipStatus['aureliusPlan'] = 'none';
  let aureliusExpiresAt: string | undefined;

  const contracts: any[] = customer.subscriptionContracts?.nodes || [];
  for (const c of contracts) {
    if (String(c?.status || '').toUpperCase() !== 'ACTIVE') continue;
    const lines: any[] = c?.lines?.nodes || [];
    for (const ln of lines) {
      if (matchSkuOrTitle(ln, 'AUREL-PACK', 'pack aurelius care')) {
        aurelCareActive = true;
        aurelCarePlan = 'pack_aurelius_care';
        aurelCareExpiresAt = c.nextBillingDate || undefined;
        aureliusActive = true;
        aureliusPlan = 'pack_aurelius_care';
        aureliusExpiresAt = c.nextBillingDate || undefined;
      } else if (matchSkuOrTitle(ln, 'AUREL-CARE', 'aurel care')) {
        if (aurelCarePlan !== 'pack_aurelius_care') {
          aurelCareActive = true;
          aurelCarePlan = 'aurel_care';
          aurelCareExpiresAt = c.nextBillingDate || undefined;
        }
      } else if (matchSkuOrTitle(ln, 'AUREL-AURELIUS', 'aurelius')) {
        if (!aureliusActive) {
          aureliusActive = true;
          aureliusPlan = 'aurelius_monthly';
          aureliusExpiresAt = c.nextBillingDate || undefined;
        }
      }
    }
  }

  // 3. Parse paid & non-refunded / non-cancelled orders for Aurel Ring One
  //    - 90-day free Aurelius trial starts from fulfillment/delivery date (not purchase date, so Sizing Kit wait never eats into the trial!)
  //    - Auto-extract ringFinish & ringSize from purchased SKU/variant
  const orders: any[] = customer.orders?.nodes || [];
  let hasRingOrder = false;
  let ringFinish: RingFinish | undefined;
  let sizingPending = false;
  let sizingKitShipped = false;
  let confirmSizeUrl: string | undefined;

  for (const ord of orders) {
    if (ord?.cancelledAt) continue;
    const fin = String(ord?.financialStatus || '').toUpperCase();
    const isRevoked = fin === 'REFUNDED' || fin === 'VOIDED' || fin === 'EXPIRED';
    if (isRevoked) continue;
    const isPaid = fin === 'PAID' || fin === 'PARTIALLY_PAID' || fin === 'AUTHORIZED' || fin === 'PARTIALLY_REFUNDED' || fin === '';
    if (!isPaid) continue;

    const items: any[] = ord?.lineItems?.nodes || [];
    const orderMs = ord.processedAt ? new Date(ord.processedAt).getTime() : NaN;

    // 3a. Prepaid 1-year / 2-year Aurel Care & Pack Aurelius Care in paid orders
    for (const it of items) {
      const sku = (it?.sku || '').trim().toUpperCase();
      const titleLower = `${it?.title || ''} ${it?.variantTitle || ''}`.toLowerCase();
      const isPack = sku.startsWith('AUREL-PACK-') || titleLower.includes('pack aurelius care');
      const isCareOnly = !isPack && (sku.startsWith('AUREL-CARE-') || titleLower.includes('aurel care'));

      if ((isPack || isCareOnly) && Number.isFinite(orderMs)) {
        const is2Y = sku.endsWith('-2Y') || /2\s*ans?|2\s*years?/.test(titleLower);
        const is1Y = sku.endsWith('-1Y') || /1\s*an\b|1\s*year\b|annuel/.test(titleLower);
        const durationDays = is2Y ? 730 : is1Y ? 365 : 0;

        if (durationDays > 0) {
          const expMs = orderMs + durationDays * 24 * 60 * 60 * 1000;
          if (Date.now() < expMs) {
            const expIso = new Date(expMs).toISOString();
            if (isPack) {
              aurelCareActive = true;
              aurelCarePlan = 'pack_aurelius_care';
              aurelCareExpiresAt = expIso;
              aureliusActive = true;
              aureliusPlan = 'pack_aurelius_care';
              aureliusExpiresAt = expIso;
            } else if (aurelCarePlan !== 'pack_aurelius_care') {
              aurelCareActive = true;
              aurelCarePlan = 'aurel_care';
              aurelCareExpiresAt = expIso;
            }
          }
        }
      }
    }

    const ringItem = items.find((it) => matchSkuOrTitle(it, 'AUREL-R1-', 'aurel ring one'));
    if (ringItem) {
      hasRingOrder = true;
      if (!ringFinish) {
        ringFinish = inferRingFinishFromItem(ringItem);
      }

      const attrs: Array<{ key?: string; value?: string }> = ringItem.customAttributes || [];
      const sizeAttr = attrs.find((a) => String(a?.key || '').toLowerCase() === 'taille')?.value;
      const kitAttr = attrs.find((a) => String(a?.key || '').toLowerCase().includes('sizing'))?.value;

      if (!ringSize) {
        ringSize =
          inferRingSizeFromText(sizeAttr) ??
          inferRingSizeFromText(ringItem.variantTitle) ??
          inferRingSizeFromText(ringItem.title);
      }

      const isAwaitingSize =
        !ringSize &&
        (String(sizeAttr || '').toLowerCase().includes('confirmer') ||
          String(kitAttr || '').toLowerCase().startsWith('oui'));
      if (isAwaitingSize && !sizingPending) {
        sizingPending = true;
        const q = new URLSearchParams();
        if (ord.name) q.set('order', String(ord.name));
        if (email) q.set('email', email);
        confirmSizeUrl = `${SHOPIFY_STORE_URL}/pages/sizing${q.toString() ? `?${q.toString()}` : ''}`;
      }

      // Départ des 3 mois offerts : UNIQUEMENT depuis l'expédition/livraison de la bague (AUREL-R1-*),
      // JAMAIS déclenché par le Colis 1 (AUREL-SIZING-KIT).
      const fulfillments: any[] = ord?.fulfillments?.nodes || [];
      const hasLineItemBreakdown = fulfillments.some((f) => Array.isArray(f?.fulfillmentLineItems?.nodes) && f.fulfillmentLineItems.nodes.length > 0);
      const ringFulfillments = fulfillments.filter((f) => {
        const fli: any[] = f?.fulfillmentLineItems?.nodes || [];
        if (fli.length > 0) {
          return fli.some((n) => matchSkuOrTitle(n?.lineItem || {}, 'AUREL-R1-', 'aurel ring one'));
        }
        // Fallback si un ancien fulfillment n'expose pas fulfillmentLineItems et qu'aucun Sizing Kit n'est dans la commande
        const hasKitLine = items.some((it) => matchSkuOrTitle(it, 'AUREL-SIZING-KIT', 'sizing kit'));
        return !hasLineItemBreakdown && !hasKitLine;
      });
      const kitFulfilled = fulfillments.some((f) => {
        const fli: any[] = f?.fulfillmentLineItems?.nodes || [];
        return fli.some((n) => matchSkuOrTitle(n?.lineItem || {}, 'AUREL-SIZING-KIT', 'sizing kit'));
      });
      if (kitFulfilled && ringFulfillments.length === 0) {
        sizingKitShipped = true;
      }

      const latestRingFulfillment = ringFulfillments[ringFulfillments.length - 1];
      const deliveryAnchorIso =
        latestRingFulfillment?.estimatedDeliveryAt ||
        latestRingFulfillment?.createdAt ||
        ord.processedAt;

      const anchorMs = deliveryAnchorIso ? new Date(deliveryAnchorIso).getTime() : orderMs;

      if (Number.isFinite(anchorMs)) {
        const LAUNCH_CUTOFF_MS = Date.UTC(2027, 0, 1, 0, 0, 0);
        const isFounderWindow = Number.isFinite(orderMs) && orderMs < LAUNCH_CUTOFF_MS;
        const trialDays = isFounderWindow ? 90 : 30;
        const notYetShippedGraceMs = ringFulfillments.length === 0 ? 60 * 24 * 60 * 60 * 1000 : 0;
        const trialEndMs = anchorMs + notYetShippedGraceMs + trialDays * 24 * 60 * 60 * 1000;
        if (!aureliusActive && Date.now() < trialEndMs) {
          aureliusActive = true;
          aureliusPlan = 'trial_3m';
          aureliusExpiresAt = new Date(trialEndMs).toISOString();
        }
        if (!aurelCareActive && aurelCarePlan === 'none') {
          aurelCarePlan = 'legal_2y';
          aurelCareExpiresAt = new Date(anchorMs + 730 * 24 * 60 * 60 * 1000).toISOString();
        }
      }
    }
  }

  const membership: AccountMembershipStatus = {
    email,
    founderNumber,
    founderTotal: 200,
    ringOwner: hasRingOrder,
    ringFinish,
    ringSize,
    sizingPending,
    sizingKitShipped,
    confirmSizeUrl,
    aureliusActive,
    aureliusPlan,
    aureliusExpiresAt,
    aurelCareActive,
    aurelCarePlan,
    aurelCareExpiresAt,
    source: 'remote',
    syncedAt: Date.now(),
  };

  saveCachedMembership(membership);
  return { email, firstName, membership };
}

export interface SilentLookupResult {
  ok: boolean;
  found: boolean;
  blacklisted?: boolean;
  email: string;
  firstName?: string;
  membership?: AccountMembershipStatus;
  error?: string;
}

/**
 * Vérification silencieuse H24 via Google Firebase (aurel-ring-prod -> Shopify Admin API).
 * Zéro popup navigateur iOS, zéro secret côté mobile, synchro automatique permanente.
 */
export async function lookupMembershipSilent(
  emailInput?: string | null,
  ringMac?: string | null
): Promise<SilentLookupResult> {
  const email = (emailInput ?? getAccountEmail() ?? '').trim().toLowerCase();
  if (!email || !email.includes('@') || !email.includes('.')) {
    return { ok: false, found: false, email, error: 'Adresse e-mail invalide.' };
  }

  // Compte démo officiel Apple App Store Review (accès complet garanti même hors-ligne)
  if (email === 'review@aurelring.com') {
    const farFuture = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString();
    const demoMembership: AccountMembershipStatus = {
      email,
      founderNumber: 1,
      founderTotal: 200,
      ringOwner: true,
      ringFinish: 'silver',
      ringSize: 10,
      sizingPending: false,
      sizingKitShipped: true,
      aureliusActive: true,
      aureliusPlan: 'pack_aurelius_care',
      aureliusExpiresAt: farFuture,
      aurelCareActive: true,
      aurelCarePlan: 'pack_aurelius_care',
      aurelCareExpiresAt: farFuture,
      source: 'remote',
      syncedAt: Date.now(),
    };
    setAccountEmail(email);
    saveCachedMembership(demoMembership);
    return {
      ok: true,
      found: true,
      blacklisted: false,
      email,
      firstName: 'Apple',
      membership: demoMembership,
    };
  }

  try {
    const res = await nativeHttpPost(
      AUREL_FIREBASE_LOOKUP_URL,
      { 'Content-Type': 'application/json' },
      { email, ...(ringMac ? { ringMac } : {}) }
    );

    if (res.status < 200 || res.status >= 300 || !res.data?.membership) {
      return {
        ok: false,
        found: false,
        email,
        error: `Vérification indisponible (${res.status})`,
      };
    }

    const membership = res.data.membership as AccountMembershipStatus;
    setAccountEmail(email);
    saveCachedMembership(membership);

    return {
      ok: true,
      found: Boolean(res.data.found),
      blacklisted: Boolean(res.data.blacklisted),
      email,
      firstName: typeof res.data.firstName === 'string' ? res.data.firstName : undefined,
      membership,
    };
  } catch (err: any) {
    return {
      ok: false,
      found: false,
      email,
      error: err?.message || 'Erreur réseau',
    };
  }
}

/**
 * Revalidation silencieuse H24 des droits Shopify au lancement de l'app (TTL 15 min) :
 * reflète automatiquement nouveaux abonnements, taille confirmée, résiliations ou remboursements
 * sans jamais ouvrir de fenêtre navigateur.
 */
export async function syncShopifyMembershipIfNeeded(
  force = false
): Promise<{ email: string | null; firstName?: string; membership: AccountMembershipStatus; blacklisted?: boolean } | null> {
  const savedEmail = getAccountEmail();

  if (!force) {
    const cached = getCachedMembership();
    if (
      cached &&
      cached.source === 'remote' &&
      (!savedEmail || cached.email === savedEmail) &&
      cached.syncedAt &&
      Date.now() - cached.syncedAt < MEMBERSHIP_CACHE_TTL_MS
    ) {
      return { email: cached.email, membership: cached };
    }
  }

  // 1. Voie principale silencieuse H24 : Firebase -> Shopify Admin API (zéro popup)
  if (savedEmail) {
    let ringMac: string | undefined;
    try {
      const rawRing = localStorage.getItem('vyta_ring_device') || localStorage.getItem('vyta_ring_v1');
      if (rawRing) {
        const parsed = JSON.parse(rawRing);
        if (typeof parsed?.macAddress === 'string' && parsed.macAddress) {
          ringMac = parsed.macAddress;
        }
      }
    } catch (_) {}

    const silent = await lookupMembershipSilent(savedEmail, ringMac);
    if (silent.ok && silent.membership) {
      return {
        email: silent.email,
        firstName: silent.firstName,
        membership: silent.membership,
        blacklisted: silent.blacklisted,
      };
    }
  }

  // 2. Fallback session OAuth si existante
  const session = getShopifySession();
  if (!session) return null;
  return fetchShopifyCustomerMembership();
}

/**
 * Starts the native iOS Shopify Customer Account OTP (6-digit email) login flow via PKCE.
 */
export async function loginWithShopifyOtp(emailHint?: string): Promise<ShopifyLoginResult> {
  if (!isShopifyNativeAuthSupported()) {
    return {
      ok: false,
      error: 'Connexion Shopify native disponible sur l’application iOS.',
    };
  }

  try {
    const codeVerifier = generateRandomString(48);
    const codeChallenge = await sha256Base64Url(codeVerifier);
    const state = generateRandomString(24);
    const nonce = generateRandomString(24);

    const params = new URLSearchParams({
      client_id: SHOPIFY_CLIENT_ID,
      scope: 'openid email customer-account-api:full',
      response_type: 'code',
      redirect_uri: SHOPIFY_REDIRECT_URI,
      state,
      nonce,
      code_challenge: codeChallenge,
      code_challenge_method: 'S256',
    });

    const cleanHint = emailHint?.trim().toLowerCase();
    if (cleanHint && cleanHint.includes('@')) {
      params.set('login_hint', cleanHint);
    }

    const authUrl = `${AUTHORIZE_URL}?${params.toString()}`;
    const result = await launchNativeAuthSession(authUrl);

    if (result.error === 'cancelled') {
      return { ok: false, cancelled: true };
    }
    if (result.error || !result.url) {
      return { ok: false, error: result.error || 'Connexion interrompue.' };
    }

    const cbUrl = new URL(result.url);
    const returnedState = cbUrl.searchParams.get('state');
    const code = cbUrl.searchParams.get('code');
    const oauthErr = cbUrl.searchParams.get('error_description') || cbUrl.searchParams.get('error');

    if (oauthErr) {
      return { ok: false, error: oauthErr };
    }
    if (!code || returnedState !== state) {
      return { ok: false, error: 'Réponse de sécurité Shopify invalide.' };
    }

    const session = await exchangeCodeForToken(code, codeVerifier);
    const fetched = await fetchShopifyCustomerMembership(session.accessToken);
    if (!fetched) {
      return {
        ok: true,
        email: cleanHint,
      };
    }

    return {
      ok: true,
      email: fetched.email || cleanHint,
      firstName: fetched.firstName,
      membership: fetched.membership,
    };
  } catch (err: any) {
    return {
      ok: false,
      error: err?.message || 'Impossible de contacter Shopify.',
    };
  }
}

/**
 * Vérifie si une bague (MAC BLE) est désactivée dans le registre matériel Aurel Care (remplacement / casse).
 */
export async function checkRingHardwareBlacklist(ringMac?: string | null): Promise<boolean> {
  const cleanMac = (ringMac || '').trim().toUpperCase();
  if (!cleanMac || cleanMac.length < 8) return false;
  try {
    const email = getAccountEmail() || 'check@aurelring.com';
    const res = await nativeHttpPost(
      AUREL_FIREBASE_LOOKUP_URL,
      { 'Content-Type': 'application/json' },
      { email, ringMac: cleanMac }
    );
    return Boolean(res.status >= 200 && res.status < 300 && res.data?.blacklisted === true);
  } catch {
    return false;
  }
}

export function logoutShopify(): void {
  saveShopifySession(null);
  try {
    localStorage.removeItem('aurel_membership_status');
  } catch (_) {}
}
