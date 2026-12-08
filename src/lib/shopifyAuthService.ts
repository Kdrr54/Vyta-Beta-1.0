import { Capacitor } from '@capacitor/core';
import { AccountMembershipStatus, setAccountEmail } from './warrantyService';

export const SHOPIFY_STORE_URL = 'https://iiqs19-ew.myshopify.com';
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
  });

  const res = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
  });

  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`Shopify token exchange failed (${res.status}): ${txt.slice(0, 120)}`);
  }

  const data = await res.json();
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
    });
    const res = await fetch(TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });
    if (!res.ok) return null;
    const data = await res.json();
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
  const res = await fetch(GRAPHQL_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: accessToken,
    },
    body: JSON.stringify({ query }),
  });
  if (!res.ok) {
    throw new Error(`Shopify GraphQL HTTP ${res.status}`);
  }
  const json = await res.json();
  return json;
}

const FULL_CUSTOMER_QUERY = `
  query AurelCustomerMembership {
    customer {
      firstName
      emailAddress {
        emailAddress
      }
      metafield(namespace: "aurel", key: "founder_number") {
        value
      }
      orders(first: 20, sortKey: PROCESSED_AT, reverse: true) {
        nodes {
          financialStatus
          processedAt
          lineItems(first: 10) {
            nodes {
              sku
              title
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
      metafield(namespace: "aurel", key: "founder_number") {
        value
      }
      orders(first: 20, sortKey: PROCESSED_AT, reverse: true) {
        nodes {
          financialStatus
          processedAt
          lineItems(first: 10) {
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

function matchSkuOrTitle(item: { sku?: string | null; title?: string | null }, skuPrefix: string, titleKeyword: string): boolean {
  const sku = (item?.sku || '').trim().toUpperCase();
  const title = (item?.title || '').trim().toLowerCase();
  if (sku && sku.startsWith(skuPrefix.toUpperCase())) return true;
  if (title && title.includes(titleKeyword.toLowerCase())) return true;
  return false;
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
  const firstName = typeof customer.firstName === 'string' && customer.firstName.trim() ? customer.firstName.trim() : undefined;

  if (email) {
    setAccountEmail(email);
  }

  // 1. Parse Founder Number from metafield `aurel.founder_number`
  let founderNumber: number | null = null;
  const rawFounder = customer.metafield?.value;
  if (rawFounder !== undefined && rawFounder !== null && rawFounder !== '') {
    const parsedNum = parseInt(String(rawFounder), 10);
    if (Number.isFinite(parsedNum) && parsedNum >= 1 && parsedNum <= 200) {
      founderNumber = parsedNum;
    }
  }

  // 2. Parse active subscription contracts (Pack Aurelius Care, Aurel Care, Aurelius)
  let aurelCareActive = false;
  let aurelCarePlan: AccountMembershipStatus['aurelCarePlan'] = 'none';
  let aurelCareExpiresAt: string | undefined;
  let aureliusActive = false;
  let aureliusPlan: AccountMembershipStatus['aureliusPlan'] = 'none';

  const contracts: any[] = customer.subscriptionContracts?.nodes || [];
  for (const c of contracts) {
    if (String(c?.status || '').toUpperCase() !== 'ACTIVE') continue;
    const lines: any[] = c?.lines?.nodes || [];
    for (const ln of lines) {
      if (matchSkuOrTitle(ln, 'AUREL-PACK-MO', 'pack aurelius care')) {
        aurelCareActive = true;
        aurelCarePlan = 'pack_aurelius_care';
        aurelCareExpiresAt = c.nextBillingDate || undefined;
        aureliusActive = true;
        aureliusPlan = 'pack_aurelius_care';
      } else if (matchSkuOrTitle(ln, 'AUREL-CARE-MO', 'aurel care')) {
        if (aurelCarePlan !== 'pack_aurelius_care') {
          aurelCareActive = true;
          aurelCarePlan = 'aurel_care';
          aurelCareExpiresAt = c.nextBillingDate || undefined;
        }
      } else if (matchSkuOrTitle(ln, 'AUREL-AURELIUS-MO', 'aurelius')) {
        if (!aureliusActive) {
          aureliusActive = true;
          aureliusPlan = 'aurelius_monthly';
        }
      }
    }
  }

  // 3. Parse paid orders for Aurel Ring One (90-day Aurelius trial + 2-year EU legal warranty)
  const orders: any[] = customer.orders?.nodes || [];
  let hasRingOrder = false;
  for (const ord of orders) {
    const fin = String(ord?.financialStatus || '').toUpperCase();
    const isPaid = fin === 'PAID' || fin === 'PARTIALLY_PAID' || fin === 'AUTHORIZED' || fin === '';
    if (!isPaid) continue;
    const items: any[] = ord?.lineItems?.nodes || [];
    const boughtRing = items.some((it) => matchSkuOrTitle(it, 'AUREL-R1-', 'aurel ring one'));
    if (boughtRing) {
      hasRingOrder = true;
      if (ord.processedAt) {
        const orderMs = new Date(ord.processedAt).getTime();
        if (Number.isFinite(orderMs)) {
          const trialEndMs = orderMs + 90 * 24 * 60 * 60 * 1000;
          if (!aureliusActive && Date.now() < trialEndMs) {
            aureliusActive = true;
            aureliusPlan = 'trial_3m';
          }
          if (!aurelCareActive && aurelCarePlan === 'none') {
            aurelCarePlan = 'legal_2y';
            aurelCareExpiresAt = new Date(orderMs + 730 * 24 * 60 * 60 * 1000).toISOString();
          }
        }
      }
    }
  }

  const membership: AccountMembershipStatus = {
    email,
    founderNumber,
    founderTotal: 200,
    ringOwner: hasRingOrder,
    aureliusActive,
    aureliusPlan,
    aurelCareActive,
    aurelCarePlan,
    aurelCareExpiresAt,
    source: 'remote',
  };

  try {
    localStorage.setItem('aurel_membership_status', JSON.stringify(membership));
  } catch (_) {}

  return { email, firstName, membership };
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

export function logoutShopify(): void {
  saveShopifySession(null);
  try {
    localStorage.removeItem('aurel_membership_status');
  } catch (_) {}
}
