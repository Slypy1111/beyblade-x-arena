import type { SurfaceKind } from './types.js';

/**
 * Apple App Store Review Guidelines 3.1.1 vs 3.1.3(e) Payment Split +
 * Apple 1.2 UGC Safety + WeChat Mini Program `msgSecCheck` / `mediaCheckAsync` & ICP Guards.
 */

export type ProductCategory =
  | 'DIGITAL_SUBSCRIPTION'
  | 'PRO_TO_ANALYTICS'
  | 'COSMETIC_BADGE'
  | 'OFFLINE_ENTRY_FEE'
  | 'PHYSICAL_MERCHANDISE'
  | 'VENUE_STADIUM_RENTAL';

export type PaymentChannel =
  | 'APPLE_IAP'
  | 'EXTERNAL_PAYMENT_ONLY'
  | 'WECHAT_PAY'
  | 'GOOGLE_PLAY_BILLING'
  | 'WEB_PSP';

export interface PaymentRouteDecision {
  readonly surface: SurfaceKind;
  readonly category: ProductCategory;
  readonly channel: PaymentChannel;
  readonly forbiddenChannels: readonly PaymentChannel[];
  readonly appleGuidelineRef?: '3.1.1' | '3.1.3(e)';
  readonly rationale: string;
}

const DIGITAL_CATEGORIES = new Set<ProductCategory>([
  'DIGITAL_SUBSCRIPTION',
  'PRO_TO_ANALYTICS',
  'COSMETIC_BADGE'
]);

const OFFLINE_REAL_WORLD_CATEGORIES = new Set<ProductCategory>([
  'OFFLINE_ENTRY_FEE',
  'PHYSICAL_MERCHANDISE',
  'VENUE_STADIUM_RENTAL'
]);

export function routePaymentChannel(
  surface: SurfaceKind,
  category: ProductCategory
): PaymentRouteDecision {
  const isDigital = DIGITAL_CATEGORIES.has(category);
  const isOffline = OFFLINE_REAL_WORLD_CATEGORIES.has(category);

  if (surface === 'IOS_CAPACITOR') {
    if (isDigital) {
      return {
        surface,
        category,
        channel: 'APPLE_IAP',
        forbiddenChannels: ['EXTERNAL_PAYMENT_ONLY', 'WECHAT_PAY', 'WEB_PSP'],
        appleGuidelineRef: '3.1.1',
        rationale:
          'Apple Guideline 3.1.1 mandates Apple In-App Purchase for digital features/subscriptions consumed inside the iOS app.'
      };
    }
    if (isOffline) {
      return {
        surface,
        category,
        channel: 'EXTERNAL_PAYMENT_ONLY',
        forbiddenChannels: ['APPLE_IAP'],
        appleGuidelineRef: '3.1.3(e)',
        rationale:
          'Apple Guideline 3.1.3(e) requires external payment methods (Apple Pay, credit card) and forbids Apple IAP for goods/events consumed outside the app.'
      };
    }
  }

  if (surface === 'WECHAT_MP') {
    return {
      surface,
      category,
      channel: 'WECHAT_PAY',
      forbiddenChannels: ['APPLE_IAP', 'GOOGLE_PLAY_BILLING'],
      rationale: 'WeChat Mini Program settles through WeChat Pay merchant integration.'
    };
  }

  if (surface === 'APK_CAPACITOR') {
    if (isDigital) {
      return {
        surface,
        category,
        channel: 'GOOGLE_PLAY_BILLING',
        forbiddenChannels: ['APPLE_IAP'],
        rationale: 'Android digital subscriptions route to Play Billing or approved billing rail.'
      };
    }
    return {
      surface,
      category,
      channel: 'EXTERNAL_PAYMENT_ONLY',
      forbiddenChannels: ['APPLE_IAP', 'GOOGLE_PLAY_BILLING'],
      rationale: 'Offline tournament fees and physical items route to external payment rails.'
    };
  }

  return {
    surface,
    category,
    channel: 'WEB_PSP',
    forbiddenChannels: ['APPLE_IAP', 'GOOGLE_PLAY_BILLING'],
    rationale: 'Web surface routes directly to configured PSP (Stripe/Alipay/WeChat Pay).'
  };
}

export class ComplianceViolationError extends Error {
  readonly code:
    | 'APPLE_3_1_1_IAP_REQUIRED'
    | 'APPLE_3_1_3E_IAP_FORBIDDEN'
    | 'MIXED_PAYMENT_COMPLIANCE_VIOLATION'
    | 'CLIENT_SIDE_MODERATION_FORBIDDEN'
    | 'WECHAT_DOMAIN_NOT_COMPLIANT'
    | 'INVALID_UGC_REPORT';

  constructor(code: ComplianceViolationError['code'], message: string) {
    super(message);
    this.name = 'ComplianceViolationError';
    this.code = code;
  }
}

export function assertPaymentCompliance(
  surface: SurfaceKind,
  category: ProductCategory,
  attemptedChannel: PaymentChannel
): PaymentRouteDecision {
  const decision = routePaymentChannel(surface, category);
  if (decision.forbiddenChannels.includes(attemptedChannel)) {
    if (surface === 'IOS_CAPACITOR' && decision.appleGuidelineRef === '3.1.1') {
      throw new ComplianceViolationError(
        'APPLE_3_1_1_IAP_REQUIRED',
        `iOS ${category} cannot use ${attemptedChannel}; Apple 3.1.1 requires APPLE_IAP.`
      );
    }
    if (surface === 'IOS_CAPACITOR' && decision.appleGuidelineRef === '3.1.3(e)') {
      throw new ComplianceViolationError(
        'APPLE_3_1_3E_IAP_FORBIDDEN',
        `iOS ${category} cannot use ${attemptedChannel}; Apple 3.1.3(e) requires EXTERNAL_PAYMENT_ONLY.`
      );
    }
  }
  return decision;
}

export interface CheckoutCartItem {
  readonly sku: string;
  readonly category: ProductCategory;
  readonly amountMinor: number;
  readonly currency: string;
}

/**
 * Prevents mixing Apple 3.1.1 digital unlocks and Apple 3.1.3(e) offline entry fees
 * in a single iOS checkout flow.
 */
export function validateCheckoutCart(
  surface: SurfaceKind,
  items: readonly CheckoutCartItem[]
): { channel: PaymentChannel; decisions: PaymentRouteDecision[] } {
  if (items.length === 0) {
    throw new Error('Checkout cart must contain at least one item');
  }
  const decisions = items.map((item) => routePaymentChannel(surface, item.category));
  const distinctChannels = new Set(decisions.map((d) => d.channel));
  if (distinctChannels.size > 1) {
    throw new ComplianceViolationError(
      'MIXED_PAYMENT_COMPLIANCE_VIOLATION',
      `Cannot mix incompatible payment channels (${Array.from(distinctChannels).join(', ')}) in one ${surface} checkout flow. Split digital subscriptions and offline entry fees into separate flows.`
    );
  }
  const first = decisions[0];
  if (!first) {
    throw new Error('Unexpected empty decisions');
  }
  return { channel: first.channel, decisions };
}

// --- Apple Guideline 1.2 UGC Reporting & Blocking ---

export type UgcContentKind =
  | 'TOURNAMENT_PIN'
  | 'VENUE_NOTE'
  | 'DECK_SQUARE_POST'
  | 'CLUB_ANNOUNCEMENT'
  | 'PLAYER_PROFILE';

export type UgcReportReason =
  | 'SPAM_OR_FAKE_EVENT'
  | 'HARASSMENT_OR_HATE'
  | 'INAPPROPRIATE_MEDIA'
  | 'FRAUD_OR_SCAM'
  | 'ILLEGAL_CONTENT';

export interface UgcReportDto {
  readonly reportId: string;
  readonly reporterUserId: string;
  readonly targetUserId: string;
  readonly contentKind: UgcContentKind;
  readonly contentId: string;
  readonly reason: UgcReportReason;
  readonly details?: string;
  readonly createdAtUtc: number;
}

export interface UgcBlockUserDto {
  readonly blockerUserId: string;
  readonly blockedUserId: string;
  readonly reason?: string;
  readonly createdAtUtc: number;
}

export function validateUgcReport(report: UgcReportDto): UgcReportDto {
  if (!report.reportId.trim() || !report.contentId.trim()) {
    throw new ComplianceViolationError(
      'INVALID_UGC_REPORT',
      'UGC report requires non-empty reportId and contentId'
    );
  }
  if (report.reporterUserId === report.targetUserId) {
    throw new ComplianceViolationError(
      'INVALID_UGC_REPORT',
      'Users cannot submit a UGC moderation report against themselves'
    );
  }
  return report;
}

export function filterBlockedUserContent<T extends { readonly authorId: string }>(
  items: readonly T[],
  blocks: readonly UgcBlockUserDto[],
  viewerUserId: string
): T[] {
  const blockedIds = new Set(
    blocks
      .filter((b) => b.blockerUserId === viewerUserId)
      .map((b) => b.blockedUserId)
  );
  return items.filter((item) => !blockedIds.has(item.authorId));
}

// --- WeChat Server-Side `security.msgSecCheck` & `security.mediaCheckAsync` ---

export type WeChatSecScene = 1 | 2 | 3 | 4; // 1=Profile, 2=Comment, 3=Forum, 4=SocialLog
export type WeChatSecSuggest = 'pass' | 'review' | 'risky';

export interface WeChatMsgSecCheckRequest {
  readonly version: 2;
  readonly openid: string;
  readonly scene: WeChatSecScene;
  readonly content: string;
  readonly title?: string;
  readonly nickname?: string;
}

export interface WeChatMsgSecCheckResponse {
  readonly errcode: number;
  readonly errmsg: string;
  readonly trace_id: string;
  readonly result: {
    readonly suggest: WeChatSecSuggest;
    readonly label: number;
  };
}

export interface WeChatMediaCheckAsyncRequest {
  readonly version: 2;
  readonly openid: string;
  readonly scene: WeChatSecScene;
  readonly media_type: 1 | 2; // 1=Audio, 2=Image
  readonly media_url: string;
}

export interface WeChatMediaCheckAsyncResponse {
  readonly errcode: number;
  readonly errmsg: string;
  readonly trace_id: string;
}

export interface WeChatMediaCheckCallbackPayload {
  readonly trace_id: string;
  readonly version: 2;
  readonly result: {
    readonly suggest: WeChatSecSuggest;
    readonly label: number;
  };
}

export interface WeChatSecurityHookClient {
  msgSecCheck(req: WeChatMsgSecCheckRequest): Promise<WeChatMsgSecCheckResponse>;
  mediaCheckAsync(
    req: WeChatMediaCheckAsyncRequest
  ): Promise<WeChatMediaCheckAsyncResponse>;
}

export type ModerationDecision = 'ALLOW' | 'BLOCK' | 'PENDING_ASYNC_REVIEW';

export interface UgcModerationGateResult {
  readonly decision: ModerationDecision;
  readonly traceId: string;
  readonly label?: number;
  readonly reason: string;
}

/**
 * Enforces WeChat Mini Program rule that `security.msgSecCheck` and `security.mediaCheckAsync`
 * MUST only run on the backend server (never client-side with exposed secrets).
 */
export function createWeChatUgcModerationGate(
  client: WeChatSecurityHookClient,
  executionContext: 'SERVER' | 'CLIENT'
) {
  function assertServerContext(): void {
    if (executionContext !== 'SERVER') {
      throw new ComplianceViolationError(
        'CLIENT_SIDE_MODERATION_FORBIDDEN',
        'WeChat security.msgSecCheck and security.mediaCheckAsync must only be invoked from the backend server.'
      );
    }
  }

  return {
    async checkText(
      req: Omit<WeChatMsgSecCheckRequest, 'version'>
    ): Promise<UgcModerationGateResult> {
      assertServerContext();
      const resp = await client.msgSecCheck({ ...req, version: 2 });
      if (resp.errcode !== 0) {
        return {
          decision: 'BLOCK',
          traceId: resp.trace_id,
          reason: `WeChat msgSecCheck API error (${resp.errcode}): ${resp.errmsg}`
        };
      }
      if (resp.result.suggest === 'pass') {
        return {
          decision: 'ALLOW',
          traceId: resp.trace_id,
          label: resp.result.label,
          reason: 'Passed WeChat security.msgSecCheck'
        };
      }
      if (resp.result.suggest === 'review') {
        return {
          decision: 'PENDING_ASYNC_REVIEW',
          traceId: resp.trace_id,
          label: resp.result.label,
          reason: 'Flagged for manual moderation review'
        };
      }
      return {
        decision: 'BLOCK',
        traceId: resp.trace_id,
        label: resp.result.label,
        reason: `Blocked risky UGC text (label ${resp.result.label})`
      };
    },

    async submitMedia(
      req: Omit<WeChatMediaCheckAsyncRequest, 'version'>
    ): Promise<UgcModerationGateResult> {
      assertServerContext();
      const resp = await client.mediaCheckAsync({ ...req, version: 2 });
      if (resp.errcode !== 0) {
        return {
          decision: 'BLOCK',
          traceId: resp.trace_id,
          reason: `WeChat mediaCheckAsync submission error (${resp.errcode}): ${resp.errmsg}`
        };
      }
      return {
        decision: 'PENDING_ASYNC_REVIEW',
        traceId: resp.trace_id,
        reason: 'Submitted to WeChat security.mediaCheckAsync; hold public visibility until callback passes'
      };
    }
  };
}

// --- WeChat ICP Domain Whitelist Validator ---

const IPV4_PATTERN = /^\d{1,3}(\.\d{1,3}){3}$/;
const URL_PATTERN = /^([a-zA-Z][a-zA-Z0-9+.-]*:)\/\/([^/?#]+)(?:[/?#].*)?$/;

function extractProtocolAndHostname(endpointUrl: string): {
  protocol: string;
  hostname: string;
} {
  const match = URL_PATTERN.exec(endpointUrl.trim());
  if (!match) {
    throw new ComplianceViolationError(
      'WECHAT_DOMAIN_NOT_COMPLIANT',
      `Malformed endpoint URL: ${endpointUrl}`
    );
  }
  const protocol = match[1]!.toLowerCase();
  const authority = match[2]!;
  // Strip optional userinfo (`user@host`)
  const hostPort = authority.includes('@')
    ? authority.slice(authority.lastIndexOf('@') + 1)
    : authority;

  let hostname: string;
  if (hostPort.startsWith('[')) {
    // IPv6 literal `[::1]:443`
    const endBracket = hostPort.indexOf(']');
    if (endBracket === -1) {
      throw new ComplianceViolationError(
        'WECHAT_DOMAIN_NOT_COMPLIANT',
        `Malformed IPv6 endpoint URL: ${endpointUrl}`
      );
    }
    hostname = hostPort.slice(1, endBracket).toLowerCase();
  } else {
    const colonIdx = hostPort.indexOf(':');
    hostname = (colonIdx === -1 ? hostPort : hostPort.slice(0, colonIdx)).toLowerCase();
  }

  if (!hostname) {
    throw new ComplianceViolationError(
      'WECHAT_DOMAIN_NOT_COMPLIANT',
      `Missing hostname in endpoint URL: ${endpointUrl}`
    );
  }
  return { protocol, hostname };
}

export function validateWeChatEndpointCompliance(
  endpointUrl: string,
  icpFiledDomains: ReadonlySet<string>
): { valid: true; hostname: string } {
  const { protocol, hostname: host } = extractProtocolAndHostname(endpointUrl);

  if (protocol !== 'https:' && protocol !== 'wss:') {
    throw new ComplianceViolationError(
      'WECHAT_DOMAIN_NOT_COMPLIANT',
      `WeChat Mini Program endpoints must use https:// or wss:// (got ${protocol})`
    );
  }

  if (
    host === 'localhost' ||
    host.endsWith('.local') ||
    IPV4_PATTERN.test(host) ||
    host.includes(':')
  ) {
    throw new ComplianceViolationError(
      'WECHAT_DOMAIN_NOT_COMPLIANT',
      `WeChat Mini Program forbids localhost and raw IP endpoints (${host})`
    );
  }

  if (!icpFiledDomains.has(host)) {
    throw new ComplianceViolationError(
      'WECHAT_DOMAIN_NOT_COMPLIANT',
      `Domain ${host} is not in the Mainland ICP-filed WeChat whitelist`
    );
  }

  return { valid: true, hostname: host };
}
