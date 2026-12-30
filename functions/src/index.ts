import { onRequest } from "firebase-functions/v2/https";
import { defineSecret } from "firebase-functions/params";
import * as admin from "firebase-admin";

admin.initializeApp();
const db = admin.firestore();

const SHOPIFY_CLIENT_ID = defineSecret("SHOPIFY_CLIENT_ID");
const SHOPIFY_CLIENT_SECRET = defineSecret("SHOPIFY_CLIENT_SECRET");
const SHOPIFY_SHOP_DOMAIN = "aurellabs.myshopify.com";
const SHOPIFY_STORE_URL = "https://aurelring.com";
const SHOPIFY_API_VERSION = "2025-10";

// In-memory 23h token cache for Shopify OAuth Client Credentials Grant
let cachedShopifyToken: { token: string; expiresAt: number } | null = null;

async function getShopifyAdminToken(): Promise<string> {
  if (cachedShopifyToken && Date.now() < cachedShopifyToken.expiresAt) {
    return cachedShopifyToken.token;
  }

  const clientId = SHOPIFY_CLIENT_ID.value().trim();
  const clientSecret = SHOPIFY_CLIENT_SECRET.value().trim();
  if (!clientId || !clientSecret) {
    throw new Error("missing_shopify_credentials");
  }

  const body = new URLSearchParams({
    grant_type: "client_credentials",
    client_id: clientId,
    client_secret: clientSecret,
  }).toString();

  const res = await fetch(`https://${SHOPIFY_SHOP_DOMAIN}/admin/oauth/access_token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body,
  });

  if (!res.ok) {
    throw new Error(`shopify_oauth_http_${res.status}`);
  }

  const data: any = await res.json();
  if (!data?.access_token) {
    throw new Error("shopify_oauth_no_token");
  }

  const ttlSec = typeof data.expires_in === "number" ? data.expires_in : 86399;
  cachedShopifyToken = {
    token: data.access_token,
    expiresAt: Date.now() + Math.max(300, ttlSec - 3600) * 1000,
  };
  return cachedShopifyToken.token;
}

function matchSkuOrTitle(
  item: { sku?: string | null; title?: string | null },
  skuPrefix: string,
  titleKeyword: string
): boolean {
  const sku = (item?.sku || "").trim().toUpperCase();
  const title = (item?.title || "").trim().toLowerCase();
  if (sku && sku.startsWith(skuPrefix.toUpperCase())) return true;
  if (title && title.includes(titleKeyword.toLowerCase())) return true;
  return false;
}

function inferRingFinish(item: {
  sku?: string | null;
  title?: string | null;
  variantTitle?: string | null;
}): "silver" | "champagne" | "gunmetal" | "rose" | undefined {
  const sku = (item?.sku || "").trim().toUpperCase();
  const text = `${item?.title || ""} ${item?.variantTitle || ""}`.toLowerCase();
  if (sku.includes("GOLD") || text.includes("or") || text.includes("gold") || text.includes("champagne")) {
    return "champagne";
  }
  if (sku.includes("BLACK") || text.includes("noir") || text.includes("black") || text.includes("gunmetal") || text.includes("matte")) {
    return "gunmetal";
  }
  if (sku.includes("ROSE") || text.includes("rose")) return "rose";
  if (sku.includes("SILVER") || text.includes("argent") || text.includes("silver") || text.includes("titane")) {
    return "silver";
  }
  return undefined;
}

function inferRingSize(raw?: string | null): number | undefined {
  if (!raw) return undefined;
  const m = String(raw).match(/\b(6|7|8|9|10|11|12|13)\b/);
  if (!m) return undefined;
  const n = parseInt(m[1], 10);
  return n >= 6 && n <= 13 ? n : undefined;
}

const ADMIN_CUSTOMER_QUERY = `
  query AurelLookupByEmail($query: String!) {
    customers(first: 1, query: $query) {
      nodes {
        firstName
        email
        founderMetafield: metafield(namespace: "aurel", key: "founder_number") {
          value
        }
        sizeMetafield: metafield(namespace: "aurel", key: "ring_size") {
          value
        }
        orders(first: 25, sortKey: PROCESSED_AT, reverse: true) {
          nodes {
            name
            confirmationNumber
            tags
            sizeMetafield: metafield(namespace: "aurel", key: "ring_size") {
              value
            }
            displayFinancialStatus
            cancelledAt
            processedAt
            fulfillments(first: 5) {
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
      }
    }
  }
`;

/**
 * Vérification silencieuse H24 des droits Shopify (Aurelius, Aurel Care 1Y/2Y, Pack MO/1Y/2Y,
 * Édition Fondateur N° 000..200, taille bague) + vérification blacklist matériel Aurel Care™.
 * Zéro popup navigateur iOS, zéro secret dans l'app mobile.
 */
export const lookupMembership = onRequest(
  {
    region: "europe-west1",
    cors: true,
    invoker: "public",
    secrets: [SHOPIFY_CLIENT_ID, SHOPIFY_CLIENT_SECRET],
    maxInstances: 10,
  },
  async (req, res) => {
    if (req.method !== "POST") {
      res.status(405).json({ error: "method_not_allowed" });
      return;
    }

    const rawEmail = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const rawMac = typeof req.body?.ringMac === "string" ? req.body.ringMac.trim().toUpperCase() : "";

    if (!rawEmail || !rawEmail.includes("@") || !rawEmail.includes(".")) {
      res.status(400).json({ error: "invalid_email" });
      return;
    }

    // 0. Compte démo officiel Apple App Store Review (whitelist silencieuse)
    if (rawEmail === "review@aurelring.com") {
      const farFuture = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString();
      res.status(200).json({
        found: true,
        blacklisted: false,
        firstName: "Apple",
        membership: {
          email: rawEmail,
          founderNumber: 1,
          founderTotal: 200,
          ringOwner: true,
          ringFinish: "silver",
          ringSize: 10,
          sizingPending: false,
          sizingKitShipped: true,
          aureliusActive: true,
          aureliusPlan: "pack_aurelius_care",
          aureliusExpiresAt: farFuture,
          aurelCareActive: true,
          aurelCarePlan: "pack_aurelius_care",
          aurelCareExpiresAt: farFuture,
          source: "remote",
          syncedAt: Date.now(),
        },
      });
      return;
    }

    // 1. Check Aurel Care™ stolen/replaced BLE hardware blacklist in Firestore
    let blacklisted = false;
    if (rawMac) {
      try {
        const doc = await db.collection("blacklisted_rings").doc(rawMac.replace(/:/g, "-")).get();
        if (doc.exists && doc.data()?.blocked !== false) {
          blacklisted = true;
        }
      } catch (_) {
        // Non-blocking if Firestore collection doesn't exist yet
      }
    }

    try {
      const token = await getShopifyAdminToken();

      const gqlRes = await fetch(
        `https://${SHOPIFY_SHOP_DOMAIN}/admin/api/${SHOPIFY_API_VERSION}/graphql.json`,
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-Shopify-Access-Token": token,
          },
          body: JSON.stringify({
            query: ADMIN_CUSTOMER_QUERY,
            variables: { query: `email:${rawEmail}` },
          }),
        }
      );

      if (!gqlRes.ok) {
        res.status(502).json({ error: `shopify_http_${gqlRes.status}`, blacklisted });
        return;
      }

      const payload: any = await gqlRes.json();
      if (Array.isArray(payload?.errors) && payload.errors.length > 0 && !payload?.data?.customers) {
        console.error("[Aurel lookupMembership] Shopify GraphQL error:", JSON.stringify(payload.errors));
        res.status(502).json({
          error: "shopify_graphql_error",
          code: payload.errors[0]?.extensions?.code || "GRAPHQL_ERROR",
          message: payload.errors[0]?.message || "Shopify GraphQL error",
          blacklisted,
        });
        return;
      }
      const customer = payload?.data?.customers?.nodes?.[0];

      if (!customer) {
        res.status(200).json({
          found: false,
          blacklisted,
          membership: {
            email: rawEmail,
            founderNumber: null,
            founderTotal: 200,
            ringOwner: false,
            aureliusActive: false,
            aureliusPlan: "none",
            aurelCareActive: false,
            aurelCarePlan: "none",
            source: "remote",
            syncedAt: Date.now(),
          },
        });
        return;
      }

      const firstName =
        typeof customer.firstName === "string" && customer.firstName.trim()
          ? customer.firstName.trim()
          : undefined;

      let founderNumber: number | null = null;
      const rawFounder = customer.founderMetafield?.value;
      if (rawFounder !== undefined && rawFounder !== null && rawFounder !== "") {
        const parsedNum = parseInt(String(rawFounder), 10);
        if (Number.isFinite(parsedNum) && parsedNum >= 0 && parsedNum <= 200) {
          founderNumber = parsedNum;
        }
      }

      let ringSize: number | undefined;
      const rawSize = customer.sizeMetafield?.value;
      if (rawSize !== undefined && rawSize !== null && rawSize !== "") {
        const parsedSize = parseInt(String(rawSize), 10);
        if (Number.isFinite(parsedSize) && parsedSize >= 6 && parsedSize <= 13) {
          ringSize = parsedSize;
        }
      }

      let aurelCareActive = false;
      let aurelCarePlan: "aurel_care" | "pack_aurelius_care" | "legal_2y" | "none" = "none";
      let aurelCareExpiresAt: string | undefined;
      let aureliusActive = false;
      let aureliusPlan: "trial_3m" | "aurelius_monthly" | "pack_aurelius_care" | "none" = "none";
      let aureliusExpiresAt: string | undefined;

      // Paid, non-cancelled, non-refunded orders (including Appstle monthly renewals & prepaid 1Y/2Y)
      const orders: any[] = customer.orders?.nodes || [];
      let hasRingOrder = false;
      let ringFinish: "silver" | "champagne" | "gunmetal" | "rose" | undefined;
      let sizingPending = false;
      let sizingKitShipped = false;
      let confirmSizeUrl: string | undefined;

      for (const ord of orders) {
        if (ord?.cancelledAt) continue;
        const fin = String(ord?.displayFinancialStatus || "").toUpperCase();
        if (fin === "REFUNDED" || fin === "VOIDED" || fin === "EXPIRED") continue;
        const isPaid =
          fin === "PAID" ||
          fin === "PARTIALLY_PAID" ||
          fin === "AUTHORIZED" ||
          fin === "PARTIALLY_REFUNDED" ||
          fin === "";
        if (!isPaid) continue;

        const items: any[] = ord?.lineItems?.nodes || [];
        const orderMs = ord.processedAt ? new Date(ord.processedAt).getTime() : NaN;

        // 1. Subscriptions & Prepaid Plans (Pack MO/1Y/2Y, Care 1Y/2Y, Aurelius MO)
        for (const it of items) {
          const sku = (it?.sku || "").trim().toUpperCase();
          const titleLower = `${it?.title || ""} ${it?.variantTitle || ""}`.toLowerCase();
          const isPack = sku.startsWith("AUREL-PACK") || titleLower.includes("pack aurelius care");
          const isCareOnly = !isPack && (sku.startsWith("AUREL-CARE") || titleLower.includes("aurel care"));
          const isAureliusOnly =
            !isPack && !isCareOnly && (sku.startsWith("AUREL-AURELIUS") || titleLower.includes("aurelius"));

          if (!Number.isFinite(orderMs)) continue;

          if (isPack) {
            const is2Y = sku.endsWith("-2Y") || /2\s*ans?|2\s*years?/.test(titleLower);
            const is1Y = sku.endsWith("-1Y") || /1\s*an\b|1\s*year\b|annuel/.test(titleLower);
            const durationDays = is2Y ? 730 : is1Y ? 365 : 35; // 35d grace for monthly Appstle billing
            const expMs = orderMs + durationDays * 24 * 60 * 60 * 1000;
            if (Date.now() < expMs) {
              const expIso = new Date(expMs).toISOString();
              aurelCareActive = true;
              aurelCarePlan = "pack_aurelius_care";
              aurelCareExpiresAt = expIso;
              aureliusActive = true;
              aureliusPlan = "pack_aurelius_care";
              aureliusExpiresAt = expIso;
            }
          } else if (isCareOnly) {
            const is2Y = sku.endsWith("-2Y") || /2\s*ans?|2\s*years?/.test(titleLower);
            const is1Y = sku.endsWith("-1Y") || /1\s*an\b|1\s*year\b|annuel/.test(titleLower);
            const durationDays = is2Y ? 730 : is1Y ? 365 : 35;
            const expMs = orderMs + durationDays * 24 * 60 * 60 * 1000;
            if (Date.now() < expMs && aurelCarePlan !== "pack_aurelius_care") {
              aurelCareActive = true;
              aurelCarePlan = "aurel_care";
              aurelCareExpiresAt = new Date(expMs).toISOString();
            }
          } else if (isAureliusOnly) {
            // Appstle monthly renewal or initial 3-month free SellingPlan order
            const expMs = orderMs + 35 * 24 * 60 * 60 * 1000;
            if (Date.now() < expMs && !aureliusActive) {
              aureliusActive = true;
              aureliusPlan = "aurelius_monthly";
              aureliusExpiresAt = new Date(expMs).toISOString();
            }
          }
        }

        // 2. Aurel Ring One (90d Founder trial anchored to ring fulfillment, ignoring Sizing Kit)
        const ordTags: string[] = Array.isArray(ord?.tags) ? ord.tags : [];
        if (founderNumber === null) {
          const fTag = ordTags.find((t) => /^(fondateur|founder)[-_#]?(\d{1,3})$/i.test(String(t).trim()));
          if (fTag) {
            const m = String(fTag).trim().match(/(\d{1,3})$/);
            if (m) {
              const n = parseInt(m[1], 10);
              if (n >= 0 && n <= 200) founderNumber = n;
            }
          }
        }

        const ringItem = items.find((it) => matchSkuOrTitle(it, "AUREL-R1-", "aurel ring one"));
        if (ringItem) {
          hasRingOrder = true;
          if (!ringFinish) ringFinish = inferRingFinish(ringItem);

          const attrs: Array<{ key?: string; value?: string }> = ringItem.customAttributes || [];
          const sizeAttr = attrs.find((a) => String(a?.key || "").toLowerCase() === "taille")?.value;
          const kitAttr = attrs.find((a) => String(a?.key || "").toLowerCase().includes("sizing"))?.value;
          const ordTagSizeMatch = ordTags.find((t) => /^taille-(6|7|8|9|10|11|12|13)$/i.test(String(t).trim()));
          const ordTagSize = ordTagSizeMatch ? parseInt(ordTagSizeMatch.replace(/^taille-/i, ""), 10) : undefined;

          if (!ringSize) {
            ringSize =
              inferRingSize(ord?.sizeMetafield?.value) ??
              ordTagSize ??
              inferRingSize(sizeAttr) ??
              inferRingSize(ringItem.variantTitle) ??
              inferRingSize(ringItem.title);
          }

          const isAwaitingSize =
            !ringSize &&
            (String(sizeAttr || "").toLowerCase().includes("confirmer") ||
              String(kitAttr || "").toLowerCase().startsWith("oui"));
          if (isAwaitingSize && !sizingPending) {
            sizingPending = true;
            const cleanNum = String(ord.name || "").replace(/^#/, "").trim();
            const confNum = String(ord.confirmationNumber || "").trim();
            if (cleanNum && confNum) {
              confirmSizeUrl = `${SHOPIFY_STORE_URL}/pages/sizing?id=${encodeURIComponent(`${cleanNum}-${confNum}`)}`;
            } else {
              const q = new URLSearchParams();
              if (ord.name) q.set("order", String(ord.name));
              q.set("email", rawEmail);
              confirmSizeUrl = `${SHOPIFY_STORE_URL}/pages/sizing?${q.toString()}`;
            }
          }

          const fulfillments: any[] = Array.isArray(ord?.fulfillments) ? ord.fulfillments : [];
          const hasBreakdown = fulfillments.some(
            (f) => Array.isArray(f?.fulfillmentLineItems?.nodes) && f.fulfillmentLineItems.nodes.length > 0
          );
          const ringFulfillments = fulfillments.filter((f) => {
            const fli: any[] = f?.fulfillmentLineItems?.nodes || [];
            if (fli.length > 0) {
              return fli.some((n) => matchSkuOrTitle(n?.lineItem || {}, "AUREL-R1-", "aurel ring one"));
            }
            const hasKitLine = items.some((it) => matchSkuOrTitle(it, "AUREL-SIZING-KIT", "sizing kit"));
            return !hasBreakdown && !hasKitLine;
          });
          const kitFulfilled = fulfillments.some((f) => {
            const fli: any[] = f?.fulfillmentLineItems?.nodes || [];
            return fli.some((n) => matchSkuOrTitle(n?.lineItem || {}, "AUREL-SIZING-KIT", "sizing kit"));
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
            // Tous les 200 Fondateurs (tag fondateur-XXX / metafield ou fenêtre FE jusqu'au 31 janv. 2027) : 1 AN complet (365 jours) d'Aurelius inclus
            // Commandes hors Édition Fondateur (après épuisement des 200 FE) : 30 jours inclus
            const isFounderOrder =
              founderNumber !== null ||
              ordTags.some((t) => /fondateur|founder/i.test(String(t))) ||
              (Number.isFinite(orderMs) && orderMs < Date.UTC(2027, 1, 1, 0, 0, 0));
            const trialDays = isFounderOrder ? 365 : 30;
            // Grâce pré-expédition de 60j pour couvrir les précommandes livrées dès fév. 2027
            const notYetShippedGraceMs = ringFulfillments.length === 0 ? 60 * 24 * 60 * 60 * 1000 : 0;
            const trialEndMs = anchorMs + notYetShippedGraceMs + trialDays * 24 * 60 * 60 * 1000;
            if (!aureliusActive && Date.now() < trialEndMs) {
              aureliusActive = true;
              aureliusPlan = "trial_3m";
              aureliusExpiresAt = new Date(trialEndMs).toISOString();
            }
            if (!aurelCareActive && aurelCarePlan === "none") {
              aurelCarePlan = "legal_2y";
              aurelCareExpiresAt = new Date(anchorMs + 730 * 24 * 60 * 60 * 1000).toISOString();
            }
          }
        }
      }

      res.status(200).json({
        found: true,
        blacklisted,
        firstName,
        membership: {
          email: rawEmail,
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
          source: "remote",
          syncedAt: Date.now(),
        },
      });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || "internal_error", blacklisted });
    }
  }
);

/**
 * Collecte anonyme opt-in (RGPD / Apple 5.1.3) pour les études de progression Aurel.
 * Jamais relié à un email, un nom ou un compte Shopify — uniquement UUID v4 local + moyennes.
 */
export const submitAnonymousStudy = onRequest(
  {
    region: "europe-west1",
    cors: true,
    invoker: "public",
    maxInstances: 10,
  },
  async (req, res) => {
    if (req.method !== "POST") {
      res.status(405).json({ error: "method_not_allowed" });
      return;
    }
    const { anonId, weekIndex, avgSleepMin, avgHrv, avgRestingBpm, avgRecovery } = req.body || {};
    if (typeof anonId !== "string" || anonId.length < 16 || typeof weekIndex !== "number") {
      res.status(400).json({ error: "invalid_payload" });
      return;
    }
    try {
      await db.collection("anonymous_studies").doc(`${anonId}_w${weekIndex}`).set(
        {
          anonId,
          weekIndex,
          avgSleepMin: typeof avgSleepMin === "number" ? avgSleepMin : null,
          avgHrv: typeof avgHrv === "number" ? avgHrv : null,
          avgRestingBpm: typeof avgRestingBpm === "number" ? avgRestingBpm : null,
          avgRecovery: typeof avgRecovery === "number" ? avgRecovery : null,
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        },
        { merge: true }
      );
      res.status(200).json({ ok: true });
    } catch (err: any) {
      res.status(500).json({ error: err?.message || "firestore_error" });
    }
  }
);

const FINISH_LABELS_FR: Record<"silver" | "champagne" | "gunmetal" | "rose", string> = {
  champagne: "Or Impérial",
  silver: "Argent Brut",
  gunmetal: "Noir Obsidienne",
  rose: "Or Rose",
};

const FINISH_LABELS_EN: Record<"silver" | "champagne" | "gunmetal" | "rose", string> = {
  champagne: "Imperial Gold",
  silver: "Raw Silver",
  gunmetal: "Obsidian Black",
  rose: "Rose Gold",
};

const SIZING_ORDER_QUERY = `
  query AurelGetOrderForSizing($query: String!) {
    orders(first: 1, query: $query) {
      nodes {
        id
        name
        confirmationNumber
        email
        note
        tags
        cancelledAt
        customer {
          id
          firstName
          email
          sizeMetafield: metafield(namespace: "aurel", key: "ring_size") {
            value
          }
        }
        sizeMetafield: metafield(namespace: "aurel", key: "ring_size") {
          value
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
  }
`;

const SIZING_ORDER_UPDATE_MUTATION = `
  mutation AurelOrderUpdateSizing($input: OrderInput!) {
    orderUpdate(input: $input) {
      order {
        id
        name
        tags
        note
      }
      userErrors {
        field
        message
      }
    }
  }
`;

const SIZING_METAFIELDS_SET_MUTATION = `
  mutation AurelSetRingSizeMetafields($metafields: [MetafieldsSetInput!]!) {
    metafieldsSet(metafields: $metafields) {
      metafields {
        id
        namespace
        key
        value
      }
      userErrors {
        field
        message
      }
    }
  }
`;

const SIZING_FULFILLMENT_ORDERS_QUERY = `
  query AurelGetFulfillmentOrders($orderId: ID!) {
    order(id: $orderId) {
      fulfillmentOrders(first: 10) {
        nodes {
          id
          status
          lineItems(first: 10) {
            nodes {
              sku
              lineItem {
                sku
                title
              }
            }
          }
        }
      }
    }
  }
`;

const SIZING_RELEASE_HOLD_MUTATION = `
  mutation AurelReleaseFulfillmentOrderHold($id: ID!) {
    fulfillmentOrderReleaseHold(id: $id) {
      fulfillmentOrder {
        id
        status
      }
      userErrors {
        field
        message
      }
    }
  }
`;

async function shopifyAdminGraphql(token: string, query: string, variables: Record<string, any>) {
  const res = await fetch(
    `https://${SHOPIFY_SHOP_DOMAIN}/admin/api/${SHOPIFY_API_VERSION}/graphql.json`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Shopify-Access-Token": token,
      },
      body: JSON.stringify({ query, variables }),
    }
  );
  if (!res.ok) {
    throw new Error(`shopify_http_${res.status}`);
  }
  return (await res.json()) as any;
}

function parseSizingIdentifier(rawId: string, rawOrder: string, rawEmail: string): {
  orderNum: string;
  confirmationNumber: string;
  email: string;
} | null {
  const idClean = rawId.trim();
  if (idClean) {
    const lastDash = idClean.lastIndexOf("-");
    if (lastDash <= 0 || lastDash === idClean.length - 1) return null;
    const orderNum = idClean.slice(0, lastDash).replace(/^#/, "").trim();
    const confirmationNumber = idClean.slice(lastDash + 1).trim();
    if (!orderNum || !confirmationNumber) return null;
    return { orderNum, confirmationNumber, email: "" };
  }
  const orderNum = rawOrder.replace(/^#/, "").trim();
  const email = rawEmail.trim().toLowerCase();
  if (orderNum && email && email.includes("@")) {
    return { orderNum, confirmationNumber: "", email };
  }
  return null;
}

/**
 * Confirmation de taille bague 100 % automatique et sans login (https://aurelring.com/pages/sizing?id=<orderNum>-<confirmationNumber>)
 * - GET  ?id=<orderNum>-<confirmationNumber> (ou ?order=...&email=...)
 * - POST { id, size, addressNote? } (size entier 7..13)
 */
export const confirmRingSize = onRequest(
  {
    region: "europe-west1",
    cors: true,
    invoker: "public",
    secrets: [SHOPIFY_CLIENT_ID, SHOPIFY_CLIENT_SECRET],
    maxInstances: 10,
  },
  async (req, res) => {
    if (req.method !== "GET" && req.method !== "POST") {
      res.status(405).json({ ok: false, error: "method_not_allowed" });
      return;
    }

    const src = req.method === "GET" ? req.query : req.body || {};
    const rawId = typeof src.id === "string" ? src.id : "";
    const rawOrder = typeof src.order === "string" ? src.order : "";
    const rawEmail = typeof src.email === "string" ? src.email : "";

    const parsed = parseSizingIdentifier(rawId, rawOrder, rawEmail);
    if (!parsed) {
      res.status(400).json({ ok: false, error: "invalid_identifier" });
      return;
    }

    try {
      const token = await getShopifyAdminToken();
      const gqlPayload = await shopifyAdminGraphql(token, SIZING_ORDER_QUERY, {
        query: `name:#${parsed.orderNum}`,
      });

      if (Array.isArray(gqlPayload?.errors) && gqlPayload.errors.length > 0 && !gqlPayload?.data?.orders) {
        console.error("[Aurel confirmRingSize] Shopify GraphQL error:", JSON.stringify(gqlPayload.errors));
        res.status(502).json({
          ok: false,
          error: "shopify_graphql_error",
          code: gqlPayload.errors[0]?.extensions?.code || "GRAPHQL_ERROR",
          message: gqlPayload.errors[0]?.message || "Shopify GraphQL error",
        });
        return;
      }

      const order = gqlPayload?.data?.orders?.nodes?.[0];
      if (!order) {
        res.status(404).json({ ok: false, error: "order_not_found" });
        return;
      }
      if (order.cancelledAt) {
        res.status(410).json({ ok: false, error: "order_cancelled" });
        return;
      }

      // Security check: either exact Shopify confirmationNumber OR matching customer/order email
      if (parsed.confirmationNumber) {
        const expected = String(order.confirmationNumber || "").trim().toUpperCase();
        if (!expected || expected !== parsed.confirmationNumber.toUpperCase()) {
          res.status(403).json({ ok: false, error: "invalid_token" });
          return;
        }
      } else if (parsed.email) {
        const orderEmail = String(order.email || "").trim().toLowerCase();
        const custEmail = String(order.customer?.email || "").trim().toLowerCase();
        if (parsed.email !== orderEmail && parsed.email !== custEmail) {
          res.status(403).json({ ok: false, error: "email_mismatch" });
          return;
        }
      }

      const items: any[] = order.lineItems?.nodes || [];
      const ringItem = items.find((it) => matchSkuOrTitle(it, "AUREL-R1-", "aurel ring one")) || items[0];
      const finishKey = ringItem ? inferRingFinish(ringItem) : undefined;
      const finish = finishKey ? FINISH_LABELS_FR[finishKey] : "Titane";
      const finishEn = finishKey ? FINISH_LABELS_EN[finishKey] : "Titanium";

      const firstName =
        typeof order.customer?.firstName === "string" && order.customer.firstName.trim()
          ? order.customer.firstName.trim()
          : "";

      // Detect existing confirmed size from order metafield, taille-X tag, customer metafield, or line item
      const existingTags: string[] = Array.isArray(order.tags) ? order.tags : [];
      const tagSizeMatch = existingTags.find((t) => /^taille-(7|8|9|10|11|12|13)$/i.test(String(t).trim()));
      const tagSize = tagSizeMatch ? parseInt(tagSizeMatch.replace(/^taille-/i, ""), 10) : undefined;

      const attrs: Array<{ key?: string; value?: string }> = ringItem?.customAttributes || [];
      const sizeAttr = attrs.find((a) => String(a?.key || "").toLowerCase() === "taille")?.value;

      const currentSize =
        inferRingSize(order.sizeMetafield?.value) ??
        tagSize ??
        inferRingSize(order.customer?.sizeMetafield?.value) ??
        inferRingSize(sizeAttr) ??
        inferRingSize(ringItem?.variantTitle) ??
        null;

      if (req.method === "GET") {
        res.status(200).json({
          ok: true,
          firstName,
          orderName: order.name,
          finish,
          finishEn,
          finishKey: finishKey || null,
          currentSize,
        });
        return;
      }

      // POST: validate size (integer 7..13) and persist to Shopify Order + Customer
      const sizeNum = typeof src.size === "number" ? src.size : parseInt(String(src.size ?? ""), 10);
      if (!Number.isInteger(sizeNum) || sizeNum < 7 || sizeNum > 13) {
        res.status(400).json({ ok: false, error: "invalid_size" });
        return;
      }

      const addressNote =
        typeof src.addressNote === "string" ? src.addressNote.trim().slice(0, 300) : "";

      // Replace any previous `taille-*` tag cleanly and add universal `taille-confirmee` filter tag
      const cleanedTags = existingTags.filter(
        (t) => !/^taille-\d+$/i.test(String(t).trim()) && String(t).trim().toLowerCase() !== "taille-confirmee"
      );
      cleanedTags.push(`taille-${sizeNum}`, "taille-confirmee");

      // Update order note without wiping unrelated internal notes
      const existingNoteLines = String(order.note || "")
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter((l) => l && !/^Taille confirmée\s*:/i.test(l) && !/^Note livraison \(taille\)\s*:/i.test(l));
      existingNoteLines.push(`Taille confirmée : ${sizeNum}`);
      if (addressNote) {
        existingNoteLines.push(`Note livraison (taille) : ${addressNote}`);
      }
      const nextNote = existingNoteLines.join("\n");

      const updateRes = await shopifyAdminGraphql(token, SIZING_ORDER_UPDATE_MUTATION, {
        input: {
          id: order.id,
          tags: cleanedTags,
          note: nextNote,
        },
      });

      const orderErrors = updateRes?.data?.orderUpdate?.userErrors || [];
      if (orderErrors.length > 0) {
        res.status(502).json({ ok: false, error: "order_update_failed", details: orderErrors });
        return;
      }

      // Set aurel.ring_size metafield on both Order and Customer (non-fatal if customer scope restricted)
      const metafields: Array<Record<string, string>> = [
        {
          ownerId: order.id,
          namespace: "aurel",
          key: "ring_size",
          type: "single_line_text_field",
          value: String(sizeNum),
        },
      ];
      if (order.customer?.id) {
        metafields.push({
          ownerId: order.customer.id,
          namespace: "aurel",
          key: "ring_size",
          type: "single_line_text_field",
          value: String(sizeNum),
        });
      }

      try {
        await shopifyAdminGraphql(token, SIZING_METAFIELDS_SET_MUTATION, { metafields });
      } catch (_) {
        // Order tag + note already persisted cleanly
      }

      // Release any ON_HOLD FulfillmentOrder containing the ring (SKU AUREL-R1-*) so Easyship imports it automatically
      let releasedHoldCount = 0;
      try {
        const foRes = await shopifyAdminGraphql(token, SIZING_FULFILLMENT_ORDERS_QUERY, {
          orderId: order.id,
        });
        const fos: any[] = foRes?.data?.order?.fulfillmentOrders?.nodes || [];
        for (const fo of fos) {
          if (String(fo?.status || "").toUpperCase() !== "ON_HOLD") continue;
          const foLines: any[] = fo?.lineItems?.nodes || [];
          const hasRing = foLines.some((ln) =>
            matchSkuOrTitle(
              { sku: ln?.sku || ln?.lineItem?.sku, title: ln?.lineItem?.title },
              "AUREL-R1-",
              "aurel ring one"
            )
          );
          if (!hasRing) continue;
          const relRes = await shopifyAdminGraphql(token, SIZING_RELEASE_HOLD_MUTATION, {
            id: fo.id,
          });
          const relErrors = relRes?.data?.fulfillmentOrderReleaseHold?.userErrors || [];
          if (relErrors.length === 0) {
            releasedHoldCount += 1;
          } else {
            console.warn("[Aurel confirmRingSize] fulfillmentOrderReleaseHold userErrors:", JSON.stringify(relErrors));
          }
        }
      } catch (foErr: any) {
        console.warn("[Aurel confirmRingSize] fulfillmentOrders release skipped:", foErr?.message || foErr);
      }

      res.status(200).json({
        ok: true,
        size: sizeNum,
        orderName: order.name,
        firstName,
        finish,
        releasedHoldCount,
      });
    } catch (err: any) {
      res.status(500).json({ ok: false, error: err?.message || "internal_error" });
    }
  }
);

const GCP_PROJECT_ID = "aurel-ring-prod";
const VERTEX_LOCATION = "europe-west1";

function normalizeVertexParts(parts: any[]): any[] {
  if (!Array.isArray(parts)) return [];
  return parts.map((p) => {
    if (p && p.inline_data) {
      return {
        inlineData: {
          mimeType: p.inline_data.mime_type || p.inline_data.mimeType || "image/jpeg",
          data: p.inline_data.data,
        },
      };
    }
    return p;
  });
}

function normalizeVertexContents(contents: any[]): any[] {
  if (!Array.isArray(contents)) return [];
  return contents.map((c) => ({
    role: c?.role === "model" ? "model" : "user",
    parts: normalizeVertexParts(c?.parts || []),
  }));
}

/**
 * Proxy sécurisé Vertex AI (europe-west1, RGPD Europe, zéro clé API dans l'app mobile).
 * Utilise le Service Account GCP du projet Aurel (300 $ de crédits Google Cloud).
 * Sert Aurelius™ (chat santé) et CalAI (analyse photo repas / nutrition JSON).
 */
export const aureliusGenerate = onRequest(
  {
    region: "europe-west1",
    cors: true,
    invoker: "public",
    memory: "512MiB",
    timeoutSeconds: 60,
    maxInstances: 20,
  },
  async (req, res) => {
    if (req.method !== "POST") {
      res.status(405).json({ error: "method_not_allowed" });
      return;
    }

    const { contents, systemInstruction, generationConfig, task } = req.body || {};
    if (!Array.isArray(contents) || contents.length === 0) {
      res.status(400).json({ error: "missing_contents" });
      return;
    }

    try {
      const tokenObj = await admin.credential.applicationDefault().getAccessToken();
      const accessToken = tokenObj?.access_token;
      if (!accessToken) {
        res.status(500).json({ error: "vertex_auth_failed" });
        return;
      }

      const vertexBody: Record<string, any> = {
        contents: normalizeVertexContents(contents),
      };
      if (systemInstruction) {
        vertexBody.systemInstruction =
          typeof systemInstruction === "string"
            ? { parts: [{ text: systemInstruction }] }
            : systemInstruction;
      }
      if (generationConfig && typeof generationConfig === "object") {
        vertexBody.generationConfig = generationConfig;
      }

      const candidates: Array<{ location: string; model: string }> = [
        { location: "global", model: "gemini-3-flash-preview" },
        { location: "global", model: "gemini-2.5-flash" },
        { location: "global", model: "gemini-2.5-flash-lite" },
        { location: VERTEX_LOCATION, model: "gemini-2.5-flash" },
      ];

      let lastStatus = 502;
      let lastBody = "";

      for (const { location, model } of candidates) {
        const host =
          location === "global"
            ? "aiplatform.googleapis.com"
            : `${location}-aiplatform.googleapis.com`;
        const url = `https://${host}/v1/projects/${GCP_PROJECT_ID}/locations/${location}/publishers/google/models/${model}:generateContent`;
        const vRes = await fetch(url, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify(vertexBody),
        });

        if (vRes.ok) {
          const data: any = await vRes.json();
          const text = data?.candidates?.[0]?.content?.parts?.[0]?.text || "";
          res.status(200).json({
            ok: true,
            model,
            location,
            text,
            candidates: data?.candidates || [],
          });
          return;
        }

        lastStatus = vRes.status;
        lastBody = await vRes.text().catch(() => "");
        console.warn(`[Aurel Vertex AI] ${location}/${model} failed (${vRes.status}):`, lastBody.slice(0, 300));
      }

      res.status(lastStatus >= 400 && lastStatus < 600 ? lastStatus : 502).json({
        ok: false,
        error: "vertex_generation_failed",
        details: lastBody.slice(0, 400),
      });
    } catch (err: any) {
      console.error("[Aurel Vertex AI] Error:", err);
      res.status(500).json({ ok: false, error: err?.message || "internal_error" });
    }
  }
);
