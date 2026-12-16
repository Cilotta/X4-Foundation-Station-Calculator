import type { PlannerConfig } from '../types/x4';

export interface PlannerPreset {
  id: string;
  config: Partial<PlannerConfig>;
}

export const PLANNER_PRESETS: PlannerPreset[] = [
  {
    id: 'commonwealth_hq',
    config: {
      mode: 'reverse',
      preferredMethod: 'universal',
      targets: [
        { wareId: 'hullparts', ratePerHour: 5000 },
        { wareId: 'claytronics', ratePerHour: 1500 },
      ],
      externalWareIds: [],
      workforceMode: 'closed_loop',
      workforcePercent: 100,
      habitatId: 'hab_argon',
      sunlightPercent: 100,
      bufferHours: 2.5,
    },
  },
  {
    id: 'terran_trinity',
    config: {
      mode: 'reverse',
      preferredMethod: 'terran',
      targets: [
        { wareId: 'computronicsubstrate', ratePerHour: 1200 },
        { wareId: 'siliconcarbide', ratePerHour: 1500 },
        { wareId: 'metallicmicrolattice', ratePerHour: 1000 },
      ],
      externalWareIds: [],
      workforceMode: 'closed_loop',
      workforcePercent: 100,
      habitatId: 'hab_terran',
      sunlightPercent: 176,
      bufferHours: 3.0,
    },
  },
  {
    id: 'shipyard_electronics',
    config: {
      mode: 'reverse',
      preferredMethod: 'universal',
      targets: [
        { wareId: 'advancedelectronics', ratePerHour: 1000 },
        { wareId: 'engineparts', ratePerHour: 3000 },
        { wareId: 'shieldcomponents', ratePerHour: 1000 },
        { wareId: 'turretcomponents', ratePerHour: 1000 },
      ],
      externalWareIds: [],
      workforceMode: 'external_supply',
      workforcePercent: 100,
      habitatId: 'hab_argon',
      sunlightPercent: 100,
      bufferHours: 2.0,
    },
  },
  {
    id: 'forward_mining_fleet',
    config: {
      mode: 'forward',
      preferredMethod: 'universal',
      supplies: [
        { wareId: 'silicon', supplyPerHour: 30000 },
        { wareId: 'methane', supplyPerHour: 15000 },
        { wareId: 'helium', supplyPerHour: 15000 },
        { wareId: 'hydrogen', supplyPerHour: 15000 },
      ],
      forwardGoals: [{ wareId: 'claytronics', weight: 1 }],
      externalWareIds: [],
      workforceMode: 'none',
      workforcePercent: 0,
      habitatId: 'hab_argon',
      sunlightPercent: 100,
      bufferHours: 2.0,
    },
  },
];
