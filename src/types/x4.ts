export type TransportType = 'container' | 'solid' | 'liquid';

export type WareGroup =
  | 'minerals'
  | 'gases'
  | 'energy'
  | 'refined'
  | 'intermediate'
  | 'hightech'
  | 'shiptech'
  | 'terran'
  | 'agricultural'
  | 'food_medical'
  | 'custom';

export interface Ware {
  id: string;
  nameId?: string;
  fallbackName: string;
  customNames?: Record<string, string>; // localeCode -> user custom name override
  volume: number; // m³ per unit
  transport: TransportType;
  group: WareGroup;
  isRaw?: boolean;
  avgPrice?: number;
}

export interface RecipeInput {
  wareId: string;
  amount: number; // units consumed per cycle
}

export interface ProductionRecipe {
  id: string;
  nameId?: string;
  fallbackName: string;
  customNames?: Record<string, string>;
  outputWareId: string;
  outputAmount: number;
  byproducts?: RecipeInput[];
  cycleTime: number; // seconds per cycle
  method: string;
  inputs: RecipeInput[];
  workforceMax: number;
  workforceBonus: number;
  affectedBySunlight?: boolean;
}

export interface WorkforceConsumptionItem {
  wareId: string;
  amountPer1000PerHour: number;
}

export interface HabitatProfile {
  id: string;
  nameId?: string;
  fallbackName: string;
  customNames?: Record<string, string>;
  largeModuleCapacity: number;
  consumptions: WorkforceConsumptionItem[];
}

export interface StorageModuleSpec {
  id: string;
  nameId?: string;
  fallbackName: string;
  customNames?: Record<string, string>;
  transport: TransportType;
  size: 'S' | 'M' | 'L' | 'XL';
  capacity: number; // m³
}

export interface X4Database {
  schemaVersion: string;
  gameVersion: string; // language-neutral version tag, e.g. "9.0-Empire"
  customVersionLabel?: string; // optional user-edited version label override
  updatedAt: string;
  wares: Ware[];
  recipes: ProductionRecipe[];
  habitats: HabitatProfile[];
  storageModules: StorageModuleSpec[];
}

export type CalculationMode = 'reverse' | 'forward';

export type WorkforceMode = 'none' | 'external_supply' | 'closed_loop';

export type StorageThroughputRule = 'peak' | 'net_io';

export interface TargetItem {
  wareId: string;
  ratePerHour: number;
}

export interface SupplyConstraintItem {
  wareId: string;
  supplyPerHour: number;
}

export interface ForwardGoalItem {
  wareId: string;
  weight: number;
}

export interface PlannerConfig {
  mode: CalculationMode;
  targets: TargetItem[];
  supplies: SupplyConstraintItem[];
  forwardGoals: ForwardGoalItem[];
  preferredMethod: string;
  recipeOverrides: Record<string, string>;
  externalWareIds: string[];
  moduleCountOverrides: Record<string, number>;
  sunlightPercent: number;
  workforcePercent: number;
  workforceMode: WorkforceMode;
  habitatId: string;
  bufferHours: number;
  storageRule: StorageThroughputRule;
  useRoundedModulesForStorage: boolean;
}

export interface SolvedModuleNode {
  recipe: ProductionRecipe;
  outputWare: Ware;
  exactModules: number;
  builtModules: number;
  isOverridden: boolean;
  hourlyOutputPerModule: number;
  exactHourlyOutput: number;
  builtHourlyOutput: number;
  optimalWorkersExact: number;
  optimalWorkersBuilt: number;
  tier: number;
}

export interface SolvedWareFlow {
  ware: Ware;
  isExternal: boolean;
  isTarget: boolean;
  isConstrainedSupply?: boolean;
  isBottleneck?: boolean;
  supplyCapPerHour?: number;
  supplyUtilization?: number;
  exactProducedPerHour: number;
  exactConsumedPerHour: number;
  exactWorkforceConsumedPerHour: number;
  exactNetPerHour: number;
  builtProducedPerHour: number;
  builtConsumedPerHour: number;
  builtWorkforceConsumedPerHour: number;
  builtNetPerHour: number;
  throughputBasisPerHour: number;
  bufferUnits: number;
  bufferVolumeM3: number;
  categorySharePercent: number;
}

export interface StorageModuleRecommendation {
  transport: TransportType;
  totalVolumeM3: number;
  pureLargeCount: number;
  pureLargeCapacityM3: number;
  largeSpec?: StorageModuleSpec;
  comboBreakdown: Array<{
    spec: StorageModuleSpec;
    count: number;
  }>;
  comboCapacityM3: number;
  utilizationPercent: number;
}

export interface FlowEdgeData {
  id: string;
  sourceWareId: string;
  targetWareId: string;
  exactRatePerHour: number;
  builtRatePerHour: number;
  volumePerHourM3: number;
  isBottleneckPath?: boolean;
}

export interface SolverResult {
  mode: CalculationMode;
  feasible: boolean;
  warnings: string[];
  bottleneckWareId?: string;
  achievedGoalRates?: Record<string, number>;
  modules: SolvedModuleNode[];
  totalExactModules: number;
  totalBuiltModules: number;
  totalWorkersExact: number;
  totalWorkersBuilt: number;
  largeHabitatsRequired: number;
  wareFlows: SolvedWareFlow[];
  edges: FlowEdgeData[];
  storageByTransport: Record<TransportType, StorageModuleRecommendation>;
  totalStorageVolumeM3: number;
  estimatedNetProfitPerHour: number;
}
