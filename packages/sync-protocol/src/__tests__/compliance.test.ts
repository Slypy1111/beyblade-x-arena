import { describe, expect, it } from 'vitest';
import {
  assertPaymentCompliance,
  ComplianceViolationError,
  createWeChatUgcModerationGate,
  filterBlockedUserContent,
  routePaymentChannel,
  validateCheckoutCart,
  validateUgcReport,
  validateWeChatEndpointCompliance,
  type WeChatSecurityHookClient
} from '../compliance.js';

describe('Compliance Policy Guards (Apple 3.1.1/3.1.3(e)/1.2 & WeChat Security/ICP)', () => {
  it('enforces Apple 3.1.1 (IAP for digital unlocks) vs 3.1.3(e) (external only for offline entry fees)', () => {
    const digital = routePaymentChannel('IOS_CAPACITOR', 'DIGITAL_SUBSCRIPTION');
    expect(digital.channel).toBe('APPLE_IAP');
    expect(digital.appleGuidelineRef).toBe('3.1.1');

    const entryFee = routePaymentChannel('IOS_CAPACITOR', 'OFFLINE_ENTRY_FEE');
    expect(entryFee.channel).toBe('EXTERNAL_PAYMENT_ONLY');
    expect(entryFee.appleGuidelineRef).toBe('3.1.3(e)');

    // Reject illegal channel attempts on iOS
    expect(() =>
      assertPaymentCompliance('IOS_CAPACITOR', 'DIGITAL_SUBSCRIPTION', 'EXTERNAL_PAYMENT_ONLY')
    ).toThrow(ComplianceViolationError);

    expect(() =>
      assertPaymentCompliance('IOS_CAPACITOR', 'OFFLINE_ENTRY_FEE', 'APPLE_IAP')
    ).toThrow(ComplianceViolationError);

    // Reject mixing 3.1.1 and 3.1.3(e) items in a single iOS checkout cart
    expect(() =>
      validateCheckoutCart('IOS_CAPACITOR', [
        { sku: 'pro-to-monthly', category: 'DIGITAL_SUBSCRIPTION', amountMinor: 999, currency: 'USD' },
        { sku: 'hk-sunday-cup-ticket', category: 'OFFLINE_ENTRY_FEE', amountMinor: 1500, currency: 'USD' }
      ])
    ).toThrow(/Cannot mix incompatible payment channels/);

    // Pure offline ticket cart passes cleanly
    const validOfflineCart = validateCheckoutCart('IOS_CAPACITOR', [
      { sku: 'hk-sunday-cup-ticket', category: 'OFFLINE_ENTRY_FEE', amountMinor: 1500, currency: 'USD' }
    ]);
    expect(validOfflineCart.channel).toBe('EXTERNAL_PAYMENT_ONLY');
  });

  it('validates Apple 1.2 UGC reports and hides blocked users immediately', () => {
    const report = validateUgcReport({
      reportId: 'rep-01',
      reporterUserId: 'u-1',
      targetUserId: 'u-spam',
      contentKind: 'TOURNAMENT_PIN',
      contentId: 'pin-999',
      reason: 'SPAM_OR_FAKE_EVENT',
      createdAtUtc: 1000
    });
    expect(report.reportId).toBe('rep-01');

    expect(() =>
      validateUgcReport({
        ...report,
        targetUserId: 'u-1'
      })
    ).toThrow(/against themselves/);

    const feed = [
      { id: 'post-1', authorId: 'u-good' },
      { id: 'post-2', authorId: 'u-spam' }
    ];
    const filtered = filterBlockedUserContent(
      feed,
      [{ blockerUserId: 'u-1', blockedUserId: 'u-spam', createdAtUtc: 1001 }],
      'u-1'
    );
    expect(filtered.map((p) => p.id)).toEqual(['post-1']);
  });

  it('enforces server-only WeChat msgSecCheck / mediaCheckAsync hooks and rejects client calls', async () => {
    const mockClient: WeChatSecurityHookClient = {
      async msgSecCheck(req) {
        const risky = req.content.includes('PROHIBITED');
        return {
          errcode: 0,
          errmsg: 'ok',
          trace_id: 'trace-msg-1',
          result: { suggest: risky ? 'risky' : 'pass', label: risky ? 20001 : 100 }
        };
      },
      async mediaCheckAsync() {
        return { errcode: 0, errmsg: 'ok', trace_id: 'trace-media-1' };
      }
    };

    const clientGate = createWeChatUgcModerationGate(mockClient, 'CLIENT');
    await expect(
      clientGate.checkText({ openid: 'ox1', scene: 3, content: 'hello' })
    ).rejects.toThrow(/backend server/);

    const serverGate = createWeChatUgcModerationGate(mockClient, 'SERVER');
    const passRes = await serverGate.checkText({
      openid: 'ox1',
      scene: 3,
      content: 'HK 3on3 CX Expand Cup this Sunday'
    });
    expect(passRes.decision).toBe('ALLOW');

    const blockRes = await serverGate.checkText({
      openid: 'ox1',
      scene: 3,
      content: 'PROHIBITED spam link'
    });
    expect(blockRes.decision).toBe('BLOCK');

    const mediaRes = await serverGate.submitMedia({
      openid: 'ox1',
      scene: 3,
      media_type: 2,
      media_url: 'https://cdn-cn.beybladexarena.cn/banners/cup1.jpg'
    });
    expect(mediaRes.decision).toBe('PENDING_ASYNC_REVIEW');
    expect(mediaRes.traceId).toBe('trace-media-1');
  });

  it('enforces WeChat ICP HTTPS/WSS domain whitelist rules', () => {
    const icpWhitelist = new Set(['api-cn.beybladexarena.cn', 'ws-cn.beybladexarena.cn']);
    expect(
      validateWeChatEndpointCompliance('https://api-cn.beybladexarena.cn/events?after_seq=5', icpWhitelist)
    ).toEqual({ valid: true, hostname: 'api-cn.beybladexarena.cn' });

    expect(() =>
      validateWeChatEndpointCompliance('http://api-cn.beybladexarena.cn/events', icpWhitelist)
    ).toThrow(/https:\/\/ or wss:\/\//);

    expect(() =>
      validateWeChatEndpointCompliance('https://127.0.0.1/events', icpWhitelist)
    ).toThrow(/forbids localhost and raw IP/);

    expect(() =>
      validateWeChatEndpointCompliance('wss://api-global.beybladexarena.com/ws', icpWhitelist)
    ).toThrow(/not in the Mainland ICP-filed WeChat whitelist/);
  });
});
