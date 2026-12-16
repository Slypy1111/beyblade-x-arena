import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import {
  DEFAULT_PART_CATALOG,
  OFFICIAL_PARTS_CATALOG,
  createPartSearchIndex,
  getCompatiblePartsForSlot,
  getRequiredRemainingSlots,
  renderPartSvgMarkup,
  validateCombo,
  validateDeck3on3,
} from '../parts/index.js';

describe('2026 Polymorphic Capability-Graph BOM & Visual Catalog', () => {
  it('validates all 7 legal 2-to-6-slot 2026 hardware topologies', () => {
    // 1. 2-slot UX Expand Ratchet-Integrated Blade + Standard Bit
    const uxExpand = validateCombo({ partIds: ['ux20-glory-valkyrie', 'bit-e'] });
    expect(uxExpand.valid).toBe(true);
    expect(uxExpand.topology).toBe('UX_EXPAND_2_SLOT');
    expect(uxExpand.slotCount).toBe(2);

    const ux19 = validateCombo({ partIds: ['ux19-bullet-griffon', 'bit-h'] });
    const ux21 = validateCombo({ partIds: ['ux21-hells-nether', 'bit-z'] });
    const ux22 = validateCombo({ partIds: ['ux22-vanish-lucifer', 'bit-ww'] });
    expect(ux19.valid && ux21.valid && ux22.valid).toBe(true);

    // 2. 2-slot Standard Blade + Ratchet-Integrated Bit (Tr / Op)
    const intBitTr = validateCombo({ partIds: ['ux03-wizard-rod', 'bit-tr'] });
    expect(intBitTr.valid).toBe(true);
    expect(intBitTr.topology).toBe('INTEGRATED_BIT_2_SLOT');
    expect(intBitTr.slotCount).toBe(2);

    const intBitOp = validateCombo({ partIds: ['bx23-phoenix-wing', 'bit-op'] });
    expect(intBitOp.valid).toBe(true);
    expect(intBitOp.topology).toBe('INTEGRATED_BIT_2_SLOT');

    // 3. 3-slot Standard BX / UX / BX Expand + Ratchet + Standard Bit
    const bxExpand = validateCombo({
      partIds: ['bx49-dran-strike', 'ratchet-4-50', 'bit-ff'],
    });
    expect(bxExpand.valid).toBe(true);
    expect(bxExpand.topology).toBe('STANDARD_3_SLOT');
    expect(bxExpand.slotCount).toBe(3);

    // Clock Mirage with Simple-Type Ratchets (9-65, M-85, 4-55) is LEGAL
    const clockSimple = validateCombo({
      partIds: ['ux16-clock-mirage', 'ratchet-9-65', 'bit-b'],
    });
    expect(clockSimple.valid).toBe(true);
    expect(clockSimple.topology).toBe('STANDARD_3_SLOT');

    const clockMetalSimple = validateCombo({
      partIds: ['ux16-clock-mirage', 'ratchet-m-85', 'bit-h'],
    });
    expect(clockMetalSimple.valid).toBe(true);

    // 4. 4-slot CX Standard 3-part Blade + Ratchet-Integrated Bit
    const cx4 = validateCombo({
      partIds: ['cx-chip-pegasus', 'cx-main-blast', 'cx-assist-assault', 'bit-tr'],
    });
    expect(cx4.valid).toBe(true);
    expect(cx4.topology).toBe('CX_STANDARD_4_SLOT');
    expect(cx4.slotCount).toBe(4);

    // 5. 5-slot CX Standard 3-part Blade + Ratchet + Bit (GP Final 2026: 帝皇轰烈W9-70H)
    const cx5 = validateCombo({
      partIds: [
        'cx-chip-emperor',
        'cx-main-blast',
        'cx-assist-wheel',
        'ratchet-9-70',
        'bit-h',
      ],
    });
    expect(cx5.valid).toBe(true);
    expect(cx5.topology).toBe('CX_STANDARD_5_SLOT');
    expect(cx5.slotCount).toBe(5);

    // 6. 5-slot 2026 CX Expand 4-part Blade + Ratchet-Integrated Bit
    const cxExpand5 = validateCombo({
      partIds: [
        'cx-chip-bahamut',
        'cx13-metal-blitz',
        'cx13-over-break',
        'cx-assist-knuckle',
        'bit-op',
      ],
    });
    expect(cxExpand5.valid).toBe(true);
    expect(cxExpand5.topology).toBe('CX_EXPAND_5_SLOT');
    expect(cxExpand5.slotCount).toBe(5);

    // 7. 6-slot 2026 CX Expand 4-part Blade + Ratchet + Bit (CX-13, CX-18, CX-20)
    const cx13 = validateCombo({
      partIds: [
        'cx-chip-bahamut',
        'cx13-metal-blitz',
        'cx13-over-break',
        'cx-assist-knuckle',
        'ratchet-1-50',
        'bit-i',
      ],
    });
    const cx18 = validateCombo({
      partIds: [
        'cx-chip-brachio',
        'cx18-metal-whip',
        'cx18-over-over',
        'cx-assist-wall',
        'ratchet-5-70',
        'bit-nr',
      ],
    });
    const cx20 = validateCombo({
      partIds: [
        'cx-chip-phoenix',
        'cx20-metal-force',
        'cx20-over-wing',
        'cx-assist-heavy',
        'ratchet-m-65',
        'bit-mt',
      ],
    });
    expect(cx13.valid && cx13.topology === 'CX_EXPAND_6_SLOT' && cx13.slotCount === 6).toBe(true);
    expect(cx18.valid && cx18.topology === 'CX_EXPAND_6_SLOT' && cx18.slotCount === 6).toBe(true);
    expect(cx20.valid && cx20.topology === 'CX_EXPAND_6_SLOT' && cx20.slotCount === 6).toBe(true);
  });

  it('enforces all 3 official 2026 hardware exclusion invariants strictly', () => {
    // Exclusion 1a: UX Expand Blade x Any Ratchet = ILLEGAL
    const uxExpandWithRatchet = validateCombo({
      partIds: ['ux20-glory-valkyrie', 'ratchet-9-60', 'bit-lf'],
    });
    expect(uxExpandWithRatchet.valid).toBe(false);
    expect(uxExpandWithRatchet.issues.some((i) => i.code === 'UX_EXPAND_RATCHET_CONFLICT')).toBe(
      true,
    );

    // Exclusion 1b: UX Expand Blade x Ratchet-Integrated Bit {Tr, Op} = ILLEGAL
    for (const bladeId of [
      'ux19-bullet-griffon',
      'ux20-glory-valkyrie',
      'ux21-hells-nether',
      'ux22-vanish-lucifer',
    ]) {
      for (const bitId of ['bit-tr', 'bit-op']) {
        const res = validateCombo({ partIds: [bladeId, bitId] });
        expect(res.valid).toBe(false);
        expect(res.issues.some((i) => i.code === 'UX_EXPAND_INTEGRATED_BIT_CONFLICT')).toBe(true);
      }
    }

    // Exclusion 2: UX-16 Clock Mirage x Non-Simple Ratchet (or Tr/Op) = ILLEGAL
    for (const nonSimpleId of [
      'ratchet-1-60',
      'ratchet-3-60',
      'ratchet-5-60',
      'ratchet-7-60',
      'ratchet-9-60',
      'ratchet-9-70',
      'ratchet-1-50',
      'ratchet-4-50',
    ]) {
      const res = validateCombo({ partIds: ['ux16-clock-mirage', nonSimpleId, 'bit-b'] });
      expect(res.valid).toBe(false);
      expect(res.issues.some((i) => i.code === 'CLOCK_MIRAGE_NON_SIMPLE_RATCHET')).toBe(true);
    }
    const clockWithTr = validateCombo({ partIds: ['ux16-clock-mirage', 'bit-tr'] });
    expect(clockWithTr.valid).toBe(false);
    expect(clockWithTr.issues.some((i) => i.code === 'CLOCK_MIRAGE_NON_SIMPLE_RATCHET')).toBe(true);

    // Exclusion 3: CX Main Blade Eclipse x CX Assist Blade Gravity (G) = ILLEGAL
    const eclipseGravity = validateCombo({
      partIds: [
        'cx-chip-eclipse',
        'cx-main-eclipse',
        'cx-assist-gravity',
        'ratchet-5-60',
        'bit-h',
      ],
    });
    expect(eclipseGravity.valid).toBe(false);
    expect(eclipseGravity.issues.some((i) => i.code === 'PAIRWISE_EXCLUSION_VIOLATION')).toBe(true);

    // Extra structural invariant: Orphaned CX part on BX/UX blade = ILLEGAL
    const franken = validateCombo({
      partIds: ['ux03-wizard-rod', 'ratchet-9-60', 'bit-b', 'cx-chip-emperor'],
    });
    expect(franken.valid).toBe(false);
    expect(franken.issues.some((i) => i.code === 'UNREQUESTED_SLOT_PART')).toBe(true);
  });

  it('property-tests 500 random hardware combos with ZERO leaked official exclusions', () => {
    const uxExpandIds = OFFICIAL_PARTS_CATALOG.filter((p) => p.category === 'UX_EXPAND_BLADE').map(
      (p) => p.id,
    );
    const ratchetIds = OFFICIAL_PARTS_CATALOG.filter((p) => p.category === 'RATCHET').map(
      (p) => p.id,
    );
    const nonSimpleRatchetIds = OFFICIAL_PARTS_CATALOG.filter(
      (p) => p.category === 'RATCHET' && p.ratchetKind === 'non-simple',
    ).map((p) => p.id);
    const stdBitIds = OFFICIAL_PARTS_CATALOG.filter((p) => p.category === 'BIT').map((p) => p.id);
    const intBitIds = OFFICIAL_PARTS_CATALOG.filter(
      (p) => p.category === 'RATCHET_INTEGRATED_BIT',
    ).map((p) => p.id);
    const chipIds = OFFICIAL_PARTS_CATALOG.filter((p) => p.category === 'CX_LOCK_CHIP').map(
      (p) => p.id,
    );

    fc.assert(
      fc.property(
        fc.constantFrom(...uxExpandIds),
        fc.constantFrom(...ratchetIds),
        fc.constantFrom(...stdBitIds),
        fc.constantFrom(...intBitIds),
        fc.constantFrom(...nonSimpleRatchetIds),
        fc.constantFrom(...chipIds),
        (uxBlade, anyRatchet, stdBit, intBit, nonSimpleRatchet, chip) => {
          expect(validateCombo({ partIds: [uxBlade, anyRatchet, stdBit] }).valid).toBe(false);
          expect(validateCombo({ partIds: [uxBlade, intBit] }).valid).toBe(false);
          expect(
            validateCombo({ partIds: ['ux16-clock-mirage', nonSimpleRatchet, stdBit] }).valid,
          ).toBe(false);
          expect(validateCombo({ partIds: ['ux16-clock-mirage', intBit] }).valid).toBe(false);
          expect(
            validateCombo({
              partIds: [chip, 'cx-main-eclipse', 'cx-assist-gravity', anyRatchet, stdBit],
            }).valid,
          ).toBe(false);
        },
      ),
      { numRuns: 500 },
    );
  });

  it('enforces cross-region canonicalMoldId & CX sub-part uniqueness in 3on3 decks', () => {
    // GP Final 2026 Bangkok Champion decks: valid 3on3
    const tokyomoDeck = validateDeck3on3({
      slots: [
        { partIds: ['ux20-glory-valkyrie', 'bit-e'], label: '荣耀战神E' },
        { partIds: ['ux14-shark-scale', 'ratchet-7-60', 'bit-lr'], label: '烈鲨鳞甲7-60LR' },
        { partIds: ['ux03-wizard-rod', 'ratchet-1-60', 'bit-h'], label: '巫师幻杖1-60H' },
      ],
    });
    expect(tokyomoDeck.valid).toBe(true);

    const kidsChampDeck = validateDeck3on3({
      slots: [
        { partIds: ['ux14-shark-scale', 'ratchet-3-60', 'bit-nr'], label: '烈鲨鳞甲3-60NR' },
        { partIds: ['ux03-wizard-rod', 'ratchet-1-60', 'bit-fb'], label: '巫师幻杖1-60FB' },
        {
          partIds: [
            'cx-chip-emperor',
            'cx-main-blast',
            'cx-assist-wheel',
            'ratchet-9-70',
            'bit-h',
          ],
          label: '帝皇轰烈W9-70H',
        },
      ],
    });
    expect(kidsChampDeck.valid).toBe(true);

    // Recolor deduplication: UX-20 White + UX-00/BXG-63 Blue Glory Valkyrie MUST fail!
    const recolorDuplicate = validateDeck3on3({
      slots: [
        { partIds: ['ux20-glory-valkyrie', 'bit-e'] },
        { partIds: ['ux00-glory-valkyrie-blue', 'bit-w'] },
        { partIds: ['ux03-wizard-rod', 'ratchet-9-60', 'bit-b'] },
      ],
    });
    expect(recolorDuplicate.valid).toBe(false);
    expect(recolorDuplicate.duplicateMolds.map((d) => d.canonicalMoldId)).toContain(
      'blade:glory-valkyrie',
    );
    expect(recolorDuplicate.issues.some((i) => i.code === 'DUPLICATE_MOLD_IN_3ON3')).toBe(true);

    // CX sub-part uniqueness: repeating Wheel (W) Assist Blade across 2 CX combos MUST fail!
    const cxSubPartDup = validateDeck3on3({
      slots: [
        {
          partIds: [
            'cx-chip-emperor',
            'cx-main-blast',
            'cx-assist-wheel',
            'ratchet-9-70',
            'bit-h',
          ],
        },
        {
          partIds: [
            'cx-chip-valkyrie',
            'cx-main-brave',
            'cx-assist-wheel',
            'ratchet-5-60',
            'bit-r',
          ],
        },
        { partIds: ['ux20-glory-valkyrie', 'bit-e'] },
      ],
    });
    expect(cxSubPartDup.valid).toBe(false);
    expect(cxSubPartDup.duplicateMolds.map((d) => d.canonicalMoldId)).toContain('cx-assist:wheel');
  });

  it('drives dynamic 2-to-6-slot builders & multilingual search + legal procedural SVGs', () => {
    expect(getRequiredRemainingSlots(['ux20-glory-valkyrie'])).toEqual(['BIT']);
    expect(getRequiredRemainingSlots(['ux03-wizard-rod'])).toEqual(['RATCHET', 'BIT']);
    expect(getRequiredRemainingSlots(['cx-main-blast'])).toEqual([
      'LOCK_CHIP',
      'ASSIST_BLADE',
      'RATCHET',
      'BIT',
    ]);
    expect(getRequiredRemainingSlots(['cx13-metal-blitz'])).toEqual([
      'LOCK_CHIP',
      'OVER_BLADE',
      'ASSIST_BLADE',
      'RATCHET',
      'BIT',
    ]);

    // Compatible filters obey exclusions automatically
    const gloryBits = getCompatiblePartsForSlot(['ux20-glory-valkyrie'], 'BIT');
    expect(gloryBits.some((p) => p.id === 'bit-tr' || p.id === 'bit-op')).toBe(false);
    expect(gloryBits.some((p) => p.id === 'bit-lf')).toBe(true);

    const clockRatchets = getCompatiblePartsForSlot(['ux16-clock-mirage'], 'RATCHET');
    expect(clockRatchets.length).toBeGreaterThan(0);
    expect(clockRatchets.every((r) => r.category === 'RATCHET' && r.ratchetKind === 'simple')).toBe(
      true,
    );

    const eclipseAssists = getCompatiblePartsForSlot(['cx-main-eclipse'], 'ASSIST_BLADE');
    expect(eclipseAssists.some((a) => a.id === 'cx-assist-gravity')).toBe(false);

    // Multilingual search across zh-HK, zh-CN, ja, en, Hasbro, product codes
    const index = createPartSearchIndex();
    for (const q of [
      '榮耀戰神',
      '荣耀战神',
      'グローリーワルキューレ',
      'Glory Valkerion',
      'UX-20',
      'GlVl',
    ]) {
      const hits = index.search(q);
      expect(hits.length).toBeGreaterThan(0);
      expect(hits[0]!.part.canonicalMoldId).toBe('blade:glory-valkyrie');
    }

    expect(index.search('CX-13')[0]!.part.aliases.productCodes).toContain('CX-13');
    expect(index.search('轰烈')[0]!.part.id).toBe('cx-main-blast');

    // Every catalog part renders valid procedural SVG with zero external image URLs
    for (const part of DEFAULT_PART_CATALOG.values()) {
      const svg = renderPartSvgMarkup(part);
      expect(svg.startsWith('<svg ')).toBe(true);
      expect(svg.endsWith('</svg>')).toBe(true);
      const withoutXmlns = svg.replace('xmlns="http://www.w3.org/2000/svg"', '');
      expect(withoutXmlns).not.toMatch(/https?:\/\//);
      expect(svg).not.toContain('<image');
    }
  });
});
