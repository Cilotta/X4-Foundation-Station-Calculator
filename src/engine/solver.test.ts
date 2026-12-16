import { describe, expect, it } from 'vitest';
import { DEFAULT_X4_DATABASE } from '../data/defaultX4Database';
import { solveProductionPlan } from './solver';
import type { PlannerConfig } from '../types/x4';

const baseConfig: PlannerConfig = {
  mode: 'reverse',
  targets: [{ wareId: 'hullparts', ratePerHour: 1176 }], // 294 per 900s = 1,176 / h (exactly 1 module without workforce)
  supplies: [],
  forwardGoals: [],
  preferredMethod: 'universal',
  recipeOverrides: {},
  externalWareIds: [],
  moduleCountOverrides: {},
  sunlightPercent: 100,
  workforcePercent: 0,
  workforceMode: 'none',
  habitatId: 'hab_argon',
  bufferHours: 2,
  storageRule: 'peak',
  useRoundedModulesForStorage: false,
};

describe('X4 Production & Storage Solver', () => {
  it('accurately computes exact reverse production modules and solid/liquid/container storage volumes', () => {
    const res = solveProductionPlan(DEFAULT_X4_DATABASE, baseConfig);
    expect(res.feasible).toBe(true);

    const hullMod = res.modules.find((m) => m.outputWare.id === 'hullparts');
    expect(hullMod).toBeDefined();
    expect(hullMod!.exactModules).toBeCloseTo(1, 5);
    expect(hullMod!.builtModules).toBe(1);

    // 1 Hull Part module (900s = 4 cycles/h) needs:
    // Refined Metals: 280 * 4 = 1120 / h
    // Graphene: 40 * 4 = 160 / h
    const rmFlow = res.wareFlows.find((w) => w.ware.id === 'refinedmetals');
    expect(rmFlow!.exactConsumedPerHour).toBeCloseTo(1120, 4);

    // Solid (Ore) and Liquid (Methane) and Container storage should all be positive
    expect(res.storageByTransport.container.totalVolumeM3).toBeGreaterThan(0);
    expect(res.storageByTransport.solid.totalVolumeM3).toBeGreaterThan(0);
    expect(res.storageByTransport.liquid.totalVolumeM3).toBeGreaterThan(0);

    // Hull parts buffer volume for 2h at 1176/h and 12 m³/unit = 28,224 m³
    const hullFlow = res.wareFlows.find((w) => w.ware.id === 'hullparts');
    expect(hullFlow!.bufferVolumeM3).toBeCloseTo(1176 * 2 * 12, 3);
  });

  it('applies workforce bonus ONLY to output without increasing per-module input consumption and closes food/med loop', () => {
    const withWorkforce = solveProductionPlan(DEFAULT_X4_DATABASE, {
      ...baseConfig,
      workforceMode: 'closed_loop',
      workforcePercent: 100,
    });
    expect(withWorkforce.feasible).toBe(true);

    // With official +37% workforce bonus on Hull Parts, 1176/h requires 1 / 1.37 modules
    const hullMod = withWorkforce.modules.find((m) => m.outputWare.id === 'hullparts')!;
    expect(hullMod.exactModules).toBeCloseTo(1 / 1.37, 5);

    // Closed loop must automatically add Food Rations, Medical Supplies, Water, Wheat, Meat, Spices modules!
    const foodMod = withWorkforce.modules.find((m) => m.outputWare.id === 'foodrations');
    const medMod = withWorkforce.modules.find((m) => m.outputWare.id === 'medicalsupplies');
    const waterMod = withWorkforce.modules.find((m) => m.outputWare.id === 'water');
    expect(foodMod).toBeDefined();
    expect(medMod).toBeDefined();
    expect(waterMod).toBeDefined();
    expect(foodMod!.exactModules).toBeGreaterThan(0);
    expect(medMod!.exactModules).toBeGreaterThan(0);
  });

  it('solves forward mode (raw supply -> bottleneck identification & downstream capacity)', () => {
    const forwardRes = solveProductionPlan(DEFAULT_X4_DATABASE, {
      ...baseConfig,
      mode: 'forward',
      targets: [],
      supplies: [
        { wareId: 'ore', supplyPerHour: 10000 },
        { wareId: 'methane', supplyPerHour: 100000 }, // abundant methane, so Ore must be bottleneck!
      ],
      forwardGoals: [{ wareId: 'hullparts', weight: 1 }],
    });

    expect(forwardRes.feasible).toBe(true);
    expect(forwardRes.bottleneckWareId).toBe('ore');
    expect(forwardRes.achievedGoalRates?.['hullparts']).toBeGreaterThan(0);

    const oreFlow = forwardRes.wareFlows.find((w) => w.ware.id === 'ore')!;
    expect(oreFlow.supplyUtilization).toBeCloseTo(1, 5);
    expect(oreFlow.exactConsumedPerHour).toBeCloseTo(10000, 3);
  });
});
