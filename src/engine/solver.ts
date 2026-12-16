import { getLocaleBundle, type Locale } from '../i18n';
import type {
  FlowEdgeData,
  HabitatProfile,
  PlannerConfig,
  ProductionRecipe,
  SolvedModuleNode,
  SolvedWareFlow,
  SolverResult,
  StorageModuleRecommendation,
  StorageModuleSpec,
  TransportType,
  Ware,
  X4Database,
} from '../types/x4';

const EPS = 1e-9;

/**
 * Select the active recipe for a ware given preferredMethod and explicit overrides.
 */
export function selectRecipeForWare(
  wareId: string,
  db: X4Database,
  preferredMethod: string,
  recipeOverrides: Record<string, string>
): ProductionRecipe | undefined {
  const candidates = db.recipes.filter((r) => r.outputWareId === wareId);
  if (candidates.length === 0) return undefined;

  const overrideId = recipeOverrides[wareId];
  if (overrideId) {
    const found = candidates.find((r) => r.id === overrideId);
    if (found) return found;
  }

  const preferred = candidates.find((r) => r.method === preferredMethod);
  if (preferred) return preferred;

  const universal = candidates.find((r) => r.method === 'universal');
  if (universal) return universal;

  return candidates[0];
}

/**
 * Compute hourly output of 1 module, accounting for workforce bonus and sector sunlight.
 */
export function getModuleHourlyOutput(
  recipe: ProductionRecipe,
  sunlightPercent: number,
  workforceRatio: number
): number {
  const cyclesPerHour = 3600 / Math.max(1, recipe.cycleTime);
  const wfMultiplier = 1 + Math.max(0, recipe.workforceBonus) * workforceRatio;
  const sunMultiplier = recipe.affectedBySunlight
    ? Math.max(0.01, sunlightPercent / 100)
    : 1;
  return cyclesPerHour * recipe.outputAmount * wfMultiplier * sunMultiplier;
}

/**
 * Compute hourly consumption of a given input per 1 module (unaffected by workforce bonus in X4).
 */
export function getModuleHourlyInput(cycleTime: number, amountPerCycle: number): number {
  const cyclesPerHour = 3600 / Math.max(1, cycleTime);
  return cyclesPerHour * amountPerCycle;
}

/**
 * Solve linear system A * x = b using Gaussian elimination with partial pivoting.
 * Returns null if singular or numerically unstable.
 */
function solveLinearSystem(A: number[][], b: number[]): number[] | null {
  const n = b.length;
  if (n === 0) return [];

  const M = A.map((row, i) => [...row, b[i]]);

  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    let maxAbs = Math.abs(M[col][col]);
    for (let row = col + 1; row < n; row++) {
      const val = Math.abs(M[row][col]);
      if (val > maxAbs) {
        maxAbs = val;
        pivotRow = row;
      }
    }

    if (maxAbs < 1e-12) {
      return null;
    }

    if (pivotRow !== col) {
      const tmp = M[col];
      M[col] = M[pivotRow];
      M[pivotRow] = tmp;
    }

    const pivotVal = M[col][col];
    for (let row = col + 1; row < n; row++) {
      const factor = M[row][col] / pivotVal;
      if (Math.abs(factor) < 1e-15) continue;
      for (let j = col; j <= n; j++) {
        M[row][j] -= factor * M[col][j];
      }
    }
  }

  const x = new Array<number>(n).fill(0);
  for (let row = n - 1; row >= 0; row--) {
    let sum = M[row][n];
    for (let j = row + 1; j < n; j++) {
      sum -= M[row][j] * x[j];
    }
    x[row] = sum / M[row][row];
  }

  return x;
}

interface CoreLinearSolution {
  feasible: boolean;
  warnings: string[];
  /** Gross hourly production y_w for each producible active ware */
  grossOutputByWare: Map<string, number>;
  /** Exact module count for each active producible ware */
  exactModulesByWare: Map<string, number>;
  /** Selected recipe for each active producible ware */
  recipeByWare: Map<string, ProductionRecipe>;
  /** External/raw hourly demand induced by exact modules */
  exactExternalInputByWare: Map<string, number>;
}

/**
 * Core demand-driven solver: given net target outputs d (wareId -> ratePerHour),
 * resolves all upstream dependencies (including optional closed-loop workforce supplies).
 */
function solveDemandSystem(
  netDemands: Map<string, number>,
  db: X4Database,
  config: PlannerConfig,
  effectiveExternalSet: Set<string>,
  habitat: HabitatProfile | undefined,
  workforceRatio: number,
  lang: Locale = 'zh-CN'
): CoreLinearSolution {
  const localeBundle = getLocaleBundle(lang);
  const warnings: string[] = [];
  const wareMap = new Map<string, Ware>(db.wares.map((w) => [w.id, w]));

  const isProducible = (wareId: string): boolean => {
    if (effectiveExternalSet.has(wareId)) return false;
    const ware = wareMap.get(wareId);
    if (!ware) return false;
    return selectRecipeForWare(wareId, db, config.preferredMethod, config.recipeOverrides) !== undefined;
  };

  // Discover all reachable wares via BFS from positive netDemands
  const visitedWares = new Set<string>();
  const queue: string[] = [];

  for (const [wareId, rate] of netDemands.entries()) {
    if (rate > EPS && wareMap.has(wareId)) {
      visitedWares.add(wareId);
      queue.push(wareId);
    }
  }

  const recipeByWare = new Map<string, ProductionRecipe>();

  while (queue.length > 0) {
    const currWareId = queue.shift()!;
    if (!isProducible(currWareId)) continue;

    const recipe = selectRecipeForWare(
      currWareId,
      db,
      config.preferredMethod,
      config.recipeOverrides
    );
    if (!recipe) continue;
    recipeByWare.set(currWareId, recipe);

    for (const inp of recipe.inputs) {
      if (!visitedWares.has(inp.wareId) && wareMap.has(inp.wareId)) {
        visitedWares.add(inp.wareId);
        queue.push(inp.wareId);
      }
    }

    if (
      config.workforceMode === 'closed_loop' &&
      workforceRatio > EPS &&
      recipe.workforceMax > 0 &&
      habitat
    ) {
      for (const cons of habitat.consumptions) {
        if (!visitedWares.has(cons.wareId) && wareMap.has(cons.wareId)) {
          visitedWares.add(cons.wareId);
          queue.push(cons.wareId);
        }
      }
    }
  }

  const producibleIds = Array.from(recipeByWare.keys());
  const n = producibleIds.length;
  const idxMap = new Map<string, number>(producibleIds.map((id, i) => [id, i]));

  // Build (I - C) * y = d
  const A: number[][] = Array.from({ length: n }, (_, i) =>
    Array.from({ length: n }, (__, j) => (i === j ? 1 : 0))
  );
  const b: number[] = producibleIds.map((id) => netDemands.get(id) ?? 0);

  for (let j = 0; j < n; j++) {
    const wareJ = producibleIds[j];
    const recJ = recipeByWare.get(wareJ)!;
    const outRateJ = getModuleHourlyOutput(recJ, config.sunlightPercent, workforceRatio);

    if (outRateJ <= EPS) {
      const recLabel =
        recJ.customNames?.[lang] ||
        localeBundle.entities.recipes[recJ.id] ||
        recJ.fallbackName;
      return {
        feasible: false,
        warnings: [`${localeBundle.ui.warnZeroOutput}${recLabel}`],
        grossOutputByWare: new Map(),
        exactModulesByWare: new Map(),
        recipeByWare,
        exactExternalInputByWare: new Map(),
      };
    }

    // Direct recipe inputs
    for (const inp of recJ.inputs) {
      const i = idxMap.get(inp.wareId);
      if (i !== undefined) {
        const inRate = getModuleHourlyInput(recJ.cycleTime, inp.amount);
        A[i][j] -= inRate / outRateJ;
      }
    }

    // Closed-loop workforce consumables
    if (
      config.workforceMode === 'closed_loop' &&
      workforceRatio > EPS &&
      recJ.workforceMax > 0 &&
      habitat
    ) {
      const workersPerModule = recJ.workforceMax * workforceRatio;
      for (const cons of habitat.consumptions) {
        const i = idxMap.get(cons.wareId);
        if (i !== undefined) {
          const consRate = (workersPerModule / 1000) * cons.amountPer1000PerHour;
          A[i][j] -= consRate / outRateJ;
        }
      }
    }
  }

  const yVec = solveLinearSystem(A, b);
  if (!yVec || yVec.some((val) => !Number.isFinite(val) || val < -1e-6)) {
    return {
      feasible: false,
      warnings: [localeBundle.ui.warnDeadLoop],
      grossOutputByWare: new Map(),
      exactModulesByWare: new Map(),
      recipeByWare,
      exactExternalInputByWare: new Map(),
    };
  }

  const grossOutputByWare = new Map<string, number>();
  const exactModulesByWare = new Map<string, number>();
  const exactExternalInputByWare = new Map<string, number>();

  // Account for any target demand directly placed on an external ware
  for (const [wareId, rate] of netDemands.entries()) {
    if (rate > EPS && !idxMap.has(wareId)) {
      exactExternalInputByWare.set(
        wareId,
        (exactExternalInputByWare.get(wareId) ?? 0) + rate
      );
    }
  }

  for (let j = 0; j < n; j++) {
    const wareJ = producibleIds[j];
    const grossY = Math.max(0, yVec[j]);
    const recJ = recipeByWare.get(wareJ)!;
    const outRateJ = getModuleHourlyOutput(recJ, config.sunlightPercent, workforceRatio);
    const exactMods = grossY / outRateJ;

    grossOutputByWare.set(wareJ, grossY);
    exactModulesByWare.set(wareJ, exactMods);

    for (const inp of recJ.inputs) {
      if (!idxMap.has(inp.wareId)) {
        const inRate = exactMods * getModuleHourlyInput(recJ.cycleTime, inp.amount);
        exactExternalInputByWare.set(
          inp.wareId,
          (exactExternalInputByWare.get(inp.wareId) ?? 0) + inRate
        );
      }
    }

    if (
      config.workforceMode !== 'none' &&
      workforceRatio > EPS &&
      recJ.workforceMax > 0 &&
      habitat
    ) {
      const workers = exactMods * recJ.workforceMax * workforceRatio;
      for (const cons of habitat.consumptions) {
        const isSelfProduced =
          config.workforceMode === 'closed_loop' && idxMap.has(cons.wareId);
        if (!isSelfProduced) {
          const consRate = (workers / 1000) * cons.amountPer1000PerHour;
          exactExternalInputByWare.set(
            cons.wareId,
            (exactExternalInputByWare.get(cons.wareId) ?? 0) + consRate
          );
        }
      }
    }
  }

  return {
    feasible: true,
    warnings,
    grossOutputByWare,
    exactModulesByWare,
    recipeByWare,
    exactExternalInputByWare,
  };
}

/**
 * Compute storage module recommendations (pure L and optimal L/M/S combination) for a transport category.
 */
export function computeStorageRecommendation(
  transport: TransportType,
  totalVolumeM3: number,
  storageModules: StorageModuleSpec[]
): StorageModuleRecommendation {
  const specs = storageModules
    .filter((s) => s.transport === transport && s.capacity > 0)
    .sort((a, b) => b.capacity - a.capacity);

  if (specs.length === 0 || totalVolumeM3 <= EPS) {
    return {
      transport,
      totalVolumeM3: Math.max(0, totalVolumeM3),
      pureLargeCount: 0,
      pureLargeCapacityM3: 0,
      largeSpec: specs[0],
      comboBreakdown: [],
      comboCapacityM3: 0,
      utilizationPercent: 0,
    };
  }

  const largest = specs[0];
  const pureLargeCount = Math.ceil((totalVolumeM3 - EPS) / largest.capacity);
  const pureLargeCapacityM3 = pureLargeCount * largest.capacity;

  // Smart greedy + upgrade combination (prefers fewer modules without massive overshoot)
  let remaining = totalVolumeM3;
  const counts = new Array<number>(specs.length).fill(0);

  for (let i = 0; i < specs.length; i++) {
    const cap = specs[i].capacity;
    const isSmallest = i === specs.length - 1;
    if (isSmallest) {
      if (remaining > EPS) {
        counts[i] += Math.ceil((remaining - EPS) / cap);
        remaining = 0;
      }
    } else {
      const whole = Math.floor((remaining + EPS) / cap);
      counts[i] += whole;
      remaining -= whole * cap;
    }
  }

  // Normalize upward: if smaller modules' combined capacity >= next larger module's capacity, upgrade to 1 larger module!
  for (let i = specs.length - 1; i > 0; i--) {
    const subCap = counts[i] * specs[i].capacity;
    if (subCap >= specs[i - 1].capacity - EPS) {
      const upgrades = Math.floor((subCap + EPS) / specs[i - 1].capacity);
      counts[i - 1] += upgrades;
      const covered = upgrades * specs[i - 1].capacity;
      const leftoverNeeded = Math.max(0, subCap - covered);
      counts[i] = leftoverNeeded > EPS ? Math.ceil((leftoverNeeded - EPS) / specs[i].capacity) : 0;
    }
  }

  const comboBreakdown = specs
    .map((spec, idx) => ({ spec, count: counts[idx] }))
    .filter((item) => item.count > 0);

  const comboCapacityM3 = comboBreakdown.reduce(
    (acc, item) => acc + item.count * item.spec.capacity,
    0
  );

  const utilizationPercent =
    comboCapacityM3 > 0 ? Math.min(100, (totalVolumeM3 / comboCapacityM3) * 100) : 0;

  return {
    transport,
    totalVolumeM3,
    pureLargeCount,
    pureLargeCapacityM3,
    largeSpec: largest,
    comboBreakdown,
    comboCapacityM3,
    utilizationPercent,
  };
}

/**
 * Compute topological tiers for clean left-to-right visualization (0 = raw/external, 1+ = processing depth).
 */
function computeWareTiers(
  activeWareIds: Set<string>,
  recipeByWare: Map<string, ProductionRecipe>,
  effectiveExternalSet: Set<string>
): Map<string, number> {
  const tiers = new Map<string, number>();
  const visiting = new Set<string>();

  const dfs = (wareId: string): number => {
    if (tiers.has(wareId)) return tiers.get(wareId)!;
    if (effectiveExternalSet.has(wareId) || !recipeByWare.has(wareId)) {
      tiers.set(wareId, 0);
      return 0;
    }
    if (visiting.has(wareId)) {
      // Break cycle gracefully
      return 1;
    }
    visiting.add(wareId);
    const rec = recipeByWare.get(wareId)!;
    let maxInputTier = 0;
    for (const inp of rec.inputs) {
      if (activeWareIds.has(inp.wareId)) {
        maxInputTier = Math.max(maxInputTier, dfs(inp.wareId));
      }
    }
    visiting.delete(wareId);
    const myTier = maxInputTier + 1;
    tiers.set(wareId, myTier);
    return myTier;
  };

  for (const id of activeWareIds) {
    dfs(id);
  }
  return tiers;
}

/**
 * Main entry point: solves either Reverse (Target -> Upstream) or Forward (Raw Supply -> Downstream)
 * and calculates exact/built module counts, workforce & habitats, material balances, and buffer storage.
 */
export function solveProductionPlan(
  db: X4Database,
  config: PlannerConfig,
  lang: Locale = 'zh-CN'
): SolverResult {
  const localeBundle = getLocaleBundle(lang);
  const wareMap = new Map<string, Ware>(db.wares.map((w) => [w.id, w]));
  const habitat = db.habitats.find((h) => h.id === config.habitatId) ?? db.habitats[0];
  const workforceRatio =
    config.workforceMode === 'none'
      ? 0
      : Math.max(0, Math.min(1, config.workforcePercent / 100));

  const effectiveExternalSet = new Set<string>(config.externalWareIds);
  const warnings: string[] = [];

  let netDemands = new Map<string, number>();
  let bottleneckWareId: string | undefined;
  let achievedGoalRates: Record<string, number> | undefined;
  const supplyCapMap = new Map<string, number>();

  if (config.mode === 'reverse') {
    for (const t of config.targets) {
      if (t.ratePerHour > EPS && wareMap.has(t.wareId)) {
        netDemands.set(t.wareId, (netDemands.get(t.wareId) ?? 0) + t.ratePerHour);
      }
    }
  } else {
    // Forward mode: raw/intermediate supplies constrain downstream goals
    const validSupplies = config.supplies.filter(
      (s) => s.supplyPerHour > EPS && wareMap.has(s.wareId)
    );
    const validGoals = config.forwardGoals.filter(
      (g) => g.weight > EPS && wareMap.has(g.wareId)
    );

    for (const s of validSupplies) {
      supplyCapMap.set(s.wareId, (supplyCapMap.get(s.wareId) ?? 0) + s.supplyPerHour);
      // Treat constrained supply wares as externally supplied pools unless they are themselves a forward goal
      if (!validGoals.some((g) => g.wareId === s.wareId)) {
        effectiveExternalSet.add(s.wareId);
      }
    }

    if (validSupplies.length === 0 || validGoals.length === 0) {
      warnings.push(localeBundle.ui.warnForwardEmpty);
    } else {
      const unitBundleDemand = new Map<string, number>();
      for (const g of validGoals) {
        unitBundleDemand.set(g.wareId, (unitBundleDemand.get(g.wareId) ?? 0) + g.weight);
      }

      const unitSolve = solveDemandSystem(
        unitBundleDemand,
        db,
        config,
        effectiveExternalSet,
        habitat,
        workforceRatio,
        lang
      );

      if (!unitSolve.feasible) {
        warnings.push(...unitSolve.warnings);
      } else {
        let minScale = Infinity;
        let limitingWare: string | undefined;

        for (const [supWareId, capRate] of supplyCapMap.entries()) {
          const unitConsumed = unitSolve.exactExternalInputByWare.get(supWareId) ?? 0;
          if (unitConsumed > EPS) {
            const possibleScale = capRate / unitConsumed;
            if (possibleScale < minScale) {
              minScale = possibleScale;
              limitingWare = supWareId;
            }
          }
        }

        if (!Number.isFinite(minScale) || !limitingWare) {
          warnings.push(localeBundle.ui.warnForwardUnrelated);
        } else {
          bottleneckWareId = limitingWare;
          achievedGoalRates = {};
          for (const g of validGoals) {
            const achieved = minScale * g.weight;
            achievedGoalRates[g.wareId] = (achievedGoalRates[g.wareId] ?? 0) + achieved;
            netDemands.set(g.wareId, (netDemands.get(g.wareId) ?? 0) + achieved);
          }
        }
      }
    }
  }

  // Solve final netDemands
  const core = solveDemandSystem(
    netDemands,
    db,
    config,
    effectiveExternalSet,
    habitat,
    workforceRatio,
    lang
  );
  warnings.push(...core.warnings);

  // Collect all active wares participating in the production network
  const activeWareIds = new Set<string>();
  for (const wId of core.recipeByWare.keys()) activeWareIds.add(wId);
  for (const wId of core.exactExternalInputByWare.keys()) activeWareIds.add(wId);
  for (const wId of netDemands.keys()) activeWareIds.add(wId);
  if (config.mode === 'forward') {
    for (const wId of supplyCapMap.keys()) activeWareIds.add(wId);
  }

  const tiers = computeWareTiers(activeWareIds, core.recipeByWare, effectiveExternalSet);

  // Build SolvedModuleNode list
  const modules: SolvedModuleNode[] = [];
  for (const [wareId, recipe] of core.recipeByWare.entries()) {
    const outputWare = wareMap.get(wareId);
    if (!outputWare) continue;
    const exactModules = core.exactModulesByWare.get(wareId) ?? 0;
    if (exactModules <= EPS && config.moduleCountOverrides[recipe.id] === undefined) {
      continue;
    }

    const hourlyOutputPerModule = getModuleHourlyOutput(
      recipe,
      config.sunlightPercent,
      workforceRatio
    );

    const overrideCount = config.moduleCountOverrides[recipe.id];
    const isOverridden = overrideCount !== undefined && overrideCount >= 0;

    let defaultRounded: number;
    if (config.mode === 'forward') {
      // Forward mode: steady-state modules constrained by raw supply (floor, minimum 1 for active required steps)
      defaultRounded = exactModules > EPS ? Math.max(1, Math.floor(exactModules + EPS)) : 0;
    } else {
      // Reverse mode: ceil ensures target output is met or exceeded
      defaultRounded = Math.ceil(exactModules - EPS);
    }

    const builtModules = isOverridden ? Math.round(overrideCount) : defaultRounded;

    modules.push({
      recipe,
      outputWare,
      exactModules,
      builtModules,
      isOverridden,
      hourlyOutputPerModule,
      exactHourlyOutput: exactModules * hourlyOutputPerModule,
      builtHourlyOutput: builtModules * hourlyOutputPerModule,
      optimalWorkersExact: exactModules * recipe.workforceMax * workforceRatio,
      optimalWorkersBuilt: builtModules * recipe.workforceMax * workforceRatio,
      tier: tiers.get(wareId) ?? 1,
    });
  }

  // Sort modules by tier descending (targets first) or ascending; let's sort by tier descending then exactModules descending
  modules.sort((a, b) => b.tier - a.tier || b.exactModules - a.exactModules);

  const totalExactModules = modules.reduce((acc, m) => acc + m.exactModules, 0);
  const totalBuiltModules = modules.reduce((acc, m) => acc + m.builtModules, 0);
  const totalWorkersExact = modules.reduce((acc, m) => acc + m.optimalWorkersExact, 0);
  const totalWorkersBuilt = modules.reduce((acc, m) => acc + m.optimalWorkersBuilt, 0);
  const habCap = habitat ? Math.max(1, habitat.largeModuleCapacity) : 1000;
  const largeHabitatsRequired =
    config.workforceMode === 'none' || totalWorkersBuilt <= EPS
      ? 0
      : Math.ceil((totalWorkersBuilt - EPS) / habCap);

  // Accumulate exact & built ware flows + graph edges
  const exactProduced = new Map<string, number>();
  const exactConsumed = new Map<string, number>();
  const exactWfConsumed = new Map<string, number>();

  const builtProduced = new Map<string, number>();
  const builtConsumed = new Map<string, number>();
  const builtWfConsumed = new Map<string, number>();

  const edgeMap = new Map<string, FlowEdgeData>();

  const addEdge = (
    sourceWareId: string,
    targetWareId: string,
    exactRate: number,
    builtRate: number
  ) => {
    if (exactRate <= EPS && builtRate <= EPS) return;
    const key = `${sourceWareId}->${targetWareId}`;
    const srcWare = wareMap.get(sourceWareId);
    const unitVol = srcWare ? srcWare.volume : 1;
    const basisRate = config.useRoundedModulesForStorage ? builtRate : exactRate;
    const existing = edgeMap.get(key);
    if (existing) {
      existing.exactRatePerHour += exactRate;
      existing.builtRatePerHour += builtRate;
      existing.volumePerHourM3 += basisRate * unitVol;
    } else {
      edgeMap.set(key, {
        id: key,
        sourceWareId,
        targetWareId,
        exactRatePerHour: exactRate,
        builtRatePerHour: builtRate,
        volumePerHourM3: basisRate * unitVol,
        isBottleneckPath: sourceWareId === bottleneckWareId,
      });
    }
  };

  for (const mod of modules) {
    const outId = mod.outputWare.id;
    exactProduced.set(outId, (exactProduced.get(outId) ?? 0) + mod.exactHourlyOutput);
    builtProduced.set(outId, (builtProduced.get(outId) ?? 0) + mod.builtHourlyOutput);

    if (mod.recipe.byproducts && mod.recipe.byproducts.length > 0) {
      const cyclesPerHour = 3600 / Math.max(1, mod.recipe.cycleTime);
      const wfMult = 1 + Math.max(0, mod.recipe.workforceBonus) * workforceRatio;
      for (const bp of mod.recipe.byproducts) {
        const bpPerMod = cyclesPerHour * bp.amount * wfMult;
        exactProduced.set(
          bp.wareId,
          (exactProduced.get(bp.wareId) ?? 0) + mod.exactModules * bpPerMod
        );
        builtProduced.set(
          bp.wareId,
          (builtProduced.get(bp.wareId) ?? 0) + mod.builtModules * bpPerMod
        );
        activeWareIds.add(bp.wareId);
      }
    }

    for (const inp of mod.recipe.inputs) {
      const unitIn = getModuleHourlyInput(mod.recipe.cycleTime, inp.amount);
      const exIn = mod.exactModules * unitIn;
      const buIn = mod.builtModules * unitIn;
      exactConsumed.set(inp.wareId, (exactConsumed.get(inp.wareId) ?? 0) + exIn);
      builtConsumed.set(inp.wareId, (builtConsumed.get(inp.wareId) ?? 0) + buIn);
      activeWareIds.add(inp.wareId);

      addEdge(inp.wareId, outId, exIn, buIn);
    }
  }

  // Workforce consumables flow
  if (config.workforceMode !== 'none' && workforceRatio > EPS && habitat) {
    for (const cons of habitat.consumptions) {
      const exCons = (totalWorkersExact / 1000) * cons.amountPer1000PerHour;
      const buCons = (totalWorkersBuilt / 1000) * cons.amountPer1000PerHour;
      if (exCons > EPS || buCons > EPS) {
        exactWfConsumed.set(
          cons.wareId,
          (exactWfConsumed.get(cons.wareId) ?? 0) + exCons
        );
        builtWfConsumed.set(
          cons.wareId,
          (builtWfConsumed.get(cons.wareId) ?? 0) + buCons
        );
        activeWareIds.add(cons.wareId);
        addEdge(cons.wareId, '__workforce__', exCons, buCons);
      }
    }
  }

  // Build SolvedWareFlow list & calculate storage volumes
  const categoryTotals: Record<TransportType, number> = {
    container: 0,
    solid: 0,
    liquid: 0,
  };

  const targetSet = new Set<string>(
    config.mode === 'reverse'
      ? config.targets.filter((t) => t.ratePerHour > EPS).map((t) => t.wareId)
      : config.forwardGoals.filter((g) => g.weight > EPS).map((g) => g.wareId)
  );

  const wareFlows: SolvedWareFlow[] = [];

  for (const wareId of activeWareIds) {
    const ware = wareMap.get(wareId);
    if (!ware) continue;

    const exProd = exactProduced.get(wareId) ?? 0;
    const exCons = exactConsumed.get(wareId) ?? 0;
    const exWf = exactWfConsumed.get(wareId) ?? 0;
    const exTotalCons = exCons + exWf;
    const exNet = exProd - exTotalCons;

    const buProd = builtProduced.get(wareId) ?? 0;
    const buCons = builtConsumed.get(wareId) ?? 0;
    const buWf = builtWfConsumed.get(wareId) ?? 0;
    const buTotalCons = buCons + buWf;
    const buNet = buProd - buTotalCons;

    const basisProd = config.useRoundedModulesForStorage ? buProd : exProd;
    const basisCons = config.useRoundedModulesForStorage ? buTotalCons : exTotalCons;

    let throughputBasisPerHour: number;
    if (config.storageRule === 'peak') {
      throughputBasisPerHour = Math.max(basisProd, basisCons);
    } else {
      throughputBasisPerHour = Math.abs(basisProd - basisCons);
    }

    // In forward mode, if a constrained supply ware has remaining unused supply or zero modules rounded down,
    // use exact flow if built modules rounded to 0 so user still sees exact storage estimate when previewing
    if (
      config.mode === 'forward' &&
      throughputBasisPerHour <= EPS &&
      Math.max(exProd, exTotalCons) > EPS
    ) {
      throughputBasisPerHour =
        config.storageRule === 'peak'
          ? Math.max(exProd, exTotalCons)
          : Math.abs(exProd - exTotalCons);
    }

    const bufferUnits = throughputBasisPerHour * Math.max(0, config.bufferHours);
    const bufferVolumeM3 = bufferUnits * Math.max(0, ware.volume);
    categoryTotals[ware.transport] += bufferVolumeM3;

    const isConstrainedSupply = supplyCapMap.has(wareId);
    const supplyCapPerHour = supplyCapMap.get(wareId);
    const supplyUtilization =
      supplyCapPerHour && supplyCapPerHour > EPS
        ? Math.min(1, exTotalCons / supplyCapPerHour)
        : undefined;

    wareFlows.push({
      ware,
      isExternal: effectiveExternalSet.has(wareId) || !core.recipeByWare.has(wareId),
      isTarget: targetSet.has(wareId),
      isConstrainedSupply,
      isBottleneck: wareId === bottleneckWareId,
      supplyCapPerHour,
      supplyUtilization,
      exactProducedPerHour: exProd,
      exactConsumedPerHour: exCons,
      exactWorkforceConsumedPerHour: exWf,
      exactNetPerHour: exNet,
      builtProducedPerHour: buProd,
      builtConsumedPerHour: buCons,
      builtWorkforceConsumedPerHour: buWf,
      builtNetPerHour: buNet,
      throughputBasisPerHour,
      bufferUnits,
      bufferVolumeM3,
      categorySharePercent: 0, // populated below
    });
  }

  for (const wf of wareFlows) {
    const catTotal = categoryTotals[wf.ware.transport];
    wf.categorySharePercent = catTotal > EPS ? (wf.bufferVolumeM3 / catTotal) * 100 : 0;
  }

  // Sort wareFlows: targets first, then intermediates, then raw/external, sorted by bufferVolumeM3 descending
  wareFlows.sort((a, b) => {
    if (a.isTarget !== b.isTarget) return a.isTarget ? -1 : 1;
    if (a.isExternal !== b.isExternal) return a.isExternal ? 1 : -1;
    return b.bufferVolumeM3 - a.bufferVolumeM3;
  });

  const storageByTransport: Record<TransportType, StorageModuleRecommendation> = {
    container: computeStorageRecommendation(
      'container',
      categoryTotals.container,
      db.storageModules
    ),
    solid: computeStorageRecommendation(
      'solid',
      categoryTotals.solid,
      db.storageModules
    ),
    liquid: computeStorageRecommendation(
      'liquid',
      categoryTotals.liquid,
      db.storageModules
    ),
  };

  const totalStorageVolumeM3 =
    categoryTotals.container + categoryTotals.solid + categoryTotals.liquid;

  // Estimate hourly profit based on net flow (using built modules if >=1, else exact)
  const estimatedNetProfitPerHour = wareFlows.reduce((acc, wf) => {
    const net =
      config.useRoundedModulesForStorage && totalBuiltModules > 0
        ? wf.builtNetPerHour
        : wf.exactNetPerHour;
    return acc + net * (wf.ware.avgPrice ?? 0);
  }, 0);

  return {
    mode: config.mode,
    feasible: core.feasible && warnings.length === 0,
    warnings,
    bottleneckWareId,
    achievedGoalRates,
    modules,
    totalExactModules,
    totalBuiltModules,
    totalWorkersExact,
    totalWorkersBuilt,
    largeHabitatsRequired,
    wareFlows,
    edges: Array.from(edgeMap.values()),
    storageByTransport,
    totalStorageVolumeM3,
    estimatedNetProfitPerHour,
  };
}
