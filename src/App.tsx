import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Database,
  GitBranch,
  Languages,
  Orbit,
  RotateCcw,
  Sparkles,
  Table2,
} from 'lucide-react';
import { DEFAULT_X4_DATABASE } from './data/defaultX4Database';
import { PLANNER_PRESETS } from './data/presets';
import type { PlannerConfig, X4Database } from './types/x4';
import { solveProductionPlan } from './engine/solver';
import { SidebarConfig } from './components/SidebarConfig';
import { KpiSummaryBar } from './components/KpiSummaryBar';
import { ProductionFlowGraph } from './components/ProductionFlowGraph';
import { QuantitativeTableView } from './components/QuantitativeTableView';
import { DatabaseStudioModal } from './components/DatabaseStudioModal';
import { formatNum } from './utils/format';
import { useI18n } from './i18n';
import {
  GlassButton,
  GlassButtonGroup,
  GlassButtonGroupItem,
  GlassButtonGroupSeparator,
  GlassTabs,
} from './components/liquid-glass';
import {
  GlassDropdownMenu,
  GlassDropdownMenuContent,
  GlassDropdownMenuItem,
  GlassDropdownMenuTrigger,
} from './components/liquid-glass/glass-dropdown-menu';

const DB_STORAGE_KEY = 'x4_calc_database_v3_i18n';
const PLAN_STORAGE_KEY = 'x4_calc_plan_v1';

const DEFAULT_PLAN_CONFIG: PlannerConfig = {
  mode: 'reverse',
  targets: [
    { wareId: 'hullparts', ratePerHour: 3000 },
    { wareId: 'claytronics', ratePerHour: 1000 },
  ],
  supplies: [
    { wareId: 'silicon', supplyPerHour: 30000 },
    { wareId: 'methane', supplyPerHour: 15000 },
    { wareId: 'helium', supplyPerHour: 15000 },
    { wareId: 'hydrogen', supplyPerHour: 15000 },
  ],
  forwardGoals: [{ wareId: 'claytronics', weight: 1 }],
  preferredMethod: 'universal',
  recipeOverrides: {},
  externalWareIds: [],
  moduleCountOverrides: {},
  sunlightPercent: 100,
  workforcePercent: 100,
  workforceMode: 'external_supply',
  habitatId: 'hab_argon',
  bufferHours: 2.5,
  storageRule: 'peak',
  useRoundedModulesForStorage: true,
};

// Real DOM radial + linear gradients so Liquid Glass's DOM snapshot engine has vivid colour & light to bend
const SPACE_BACKDROP_STYLE: React.CSSProperties = {
  backgroundColor: '#050814',
  backgroundImage: [
    'radial-gradient(ellipse 55% 42% at 16% 10%, rgba(6, 182, 212, 0.22), transparent 70%)',
    'radial-gradient(ellipse 50% 40% at 84% 12%, rgba(99, 102, 241, 0.22), transparent 70%)',
    'radial-gradient(ellipse 60% 45% at 55% 92%, rgba(16, 185, 129, 0.14), transparent 72%)',
    'linear-gradient(180deg, #050814 0%, #091022 55%, #060a17 100%)',
  ].join(', '),
};

function loadSavedDatabase(): X4Database {
  try {
    const raw = localStorage.getItem(DB_STORAGE_KEY);
    if (!raw) return DEFAULT_X4_DATABASE;
    const parsed = JSON.parse(raw) as X4Database;
    if (Array.isArray(parsed.wares) && Array.isArray(parsed.recipes)) {
      return parsed;
    }
  } catch {
    // ignore corrupted localStorage
  }
  return DEFAULT_X4_DATABASE;
}

function loadSavedPlan(): PlannerConfig {
  try {
    const raw = localStorage.getItem(PLAN_STORAGE_KEY);
    if (!raw) return DEFAULT_PLAN_CONFIG;
    return { ...DEFAULT_PLAN_CONFIG, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_PLAN_CONFIG;
  }
}

export const App: React.FC = () => {
  const {
    lang,
    bundle,
    availableLocales,
    setLang,
    cycleLang,
    t,
    wareName,
    wareSubName,
    presetText,
  } = useI18n();
  const [db, setDb] = useState<X4Database>(loadSavedDatabase);
  const [config, setConfig] = useState<PlannerConfig>(loadSavedPlan);
  const [activeView, setActiveView] = useState<'graph' | 'table'>('graph');
  const [isDbModalOpen, setIsDbModalOpen] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(db));
    } catch {
      // ignore quota error
    }
  }, [db]);

  useEffect(() => {
    try {
      localStorage.setItem(PLAN_STORAGE_KEY, JSON.stringify(config));
    } catch {
      // ignore quota error
    }
  }, [config]);

  const result = useMemo(
    () => solveProductionPlan(db, config, lang),
    [db, config, lang]
  );

  const isDbCustomized = useMemo(() => {
    return JSON.stringify(db) !== JSON.stringify(DEFAULT_X4_DATABASE);
  }, [db]);

  const versionDisplayLabel =
    db.customVersionLabel ||
    `${t('versionBadgePrefix')} ${db.gameVersion} ${t('versionBadgeSuffix')}`;

  const applyPreset = (presetId: string) => {
    const preset = PLANNER_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setConfig((prev) => ({
      ...prev,
      ...preset.config,
      recipeOverrides: {},
      moduleCountOverrides: {},
    }));
  };

  const handleToggleExternal = (wareId: string) => {
    setConfig((prev) => {
      const exists = prev.externalWareIds.includes(wareId);
      return {
        ...prev,
        externalWareIds: exists
          ? prev.externalWareIds.filter((id) => id !== wareId)
          : [...prev.externalWareIds, wareId],
      };
    });
  };

  const handleOverrideModuleCount = (
    recipeId: string,
    newCount: number | undefined
  ) => {
    setConfig((prev) => {
      const next = { ...prev.moduleCountOverrides };
      if (newCount === undefined) {
        delete next[recipeId];
      } else {
        next[recipeId] = newCount;
      }
      return { ...prev, moduleCountOverrides: next };
    });
  };

  const handleSelectRecipeOverride = (wareId: string, recipeId: string) => {
    setConfig((prev) => ({
      ...prev,
      recipeOverrides: {
        ...prev.recipeOverrides,
        [wareId]: recipeId,
      },
    }));
  };

  const bottleneckWare = useMemo(() => {
    if (!result.bottleneckWareId) return undefined;
    return db.wares.find((w) => w.id === result.bottleneckWareId);
  }, [db.wares, result.bottleneckWareId]);

  return (
    <div
      style={SPACE_BACKDROP_STYLE}
      className="grid min-h-dvh lg:h-dvh lg:grid-rows-[auto_minmax(0,1fr)] text-slate-100"
    >
      {/* Top Toolbar: Full bar (Title at leading edge, Main View GlassTabs in the middle, 40px md Glass Controls at trailing edge with 8px gap) */}
      <header className="z-30 flex min-h-14 flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-slate-950/40 px-4 py-2">
        {/* Leading: Brand & Version Pill (plain element, since text > 6 chars per Liquid Glass badge rule) */}
        <div className="flex items-center gap-3 min-w-0">
          <div className="p-2 rounded-xl bg-gradient-to-br from-cyan-500/25 to-indigo-500/25 border border-cyan-400/30 text-cyan-300 shrink-0">
            <Orbit className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="text-sm sm:text-base font-bold tracking-tight text-white truncate">
                {t('appTitle')}
              </h1>
              <span className="hidden xl:inline-block text-[11px] px-2.5 py-0.5 rounded-full bg-cyan-500/12 text-cyan-200 border border-cyan-400/25 shrink-0">
                {versionDisplayLabel}
              </span>
            </div>
            <p className="text-[11px] text-slate-400 truncate hidden sm:block">
              {t('appSubtitle')}
            </p>
          </div>
        </div>

        {/* Center: Main Screen View Switcher (40px md GlassTabs) */}
        <GlassTabs
          size="md"
          aria-label="Workspace View"
          value={activeView}
          onValueChange={setActiveView}
          highlightClassName="bg-cyan-500/30 dark:bg-cyan-400/25"
          options={[
            {
              value: 'graph',
              label: t('tabGraph'),
              icon: <GitBranch className="w-4 h-4" />,
            },
            {
              value: 'table',
              label: t('tabTable'),
              icon: <Table2 className="w-4 h-4" />,
            },
          ]}
        />

        {/* Trailing: One 40px (md) control row, 8px (gap-2) between separate glass bodies */}
        <div className="flex items-center gap-2">
          {/* Quick Presets Menu (GlassDropdownMenu: swells out on a liquid neck) */}
          <GlassDropdownMenu>
            <GlassDropdownMenuTrigger className="gap-2">
              <Sparkles className="w-4 h-4" />
              <span>{t('quickPresets')}</span>
            </GlassDropdownMenuTrigger>
            <GlassDropdownMenuContent>
              {PLANNER_PRESETS.map((p) => {
                const pt = presetText(p.id);
                return (
                  <GlassDropdownMenuItem
                    key={p.id}
                    onSelect={() => applyPreset(p.id)}
                  >
                    {pt.name}
                  </GlassDropdownMenuItem>
                );
              })}
            </GlassDropdownMenuContent>
          </GlassDropdownMenu>

          {/* Utility Group: Language Switch + Icon-only Reset Action */}
          {availableLocales.length <= 2 ? (
            <GlassButtonGroup size="md" material="clear" aria-label="Utilities">
              <GlassButtonGroupItem
                onClick={cycleLang}
                aria-label={bundle.meta.switchTip || 'Switch Language'}
                title={bundle.meta.switchTip || 'Switch Language'}
              >
                <Languages />
                <span>{bundle.meta.nextButtonLabel || lang.toUpperCase()}</span>
              </GlassButtonGroupItem>
              <GlassButtonGroupSeparator />
              <GlassButtonGroupItem
                onClick={() => setConfig(DEFAULT_PLAN_CONFIG)}
                aria-label={t('resetPlanTip')}
                title={t('resetPlanTip')}
              >
                <RotateCcw />
              </GlassButtonGroupItem>
            </GlassButtonGroup>
          ) : (
            <GlassDropdownMenu>
              <GlassButtonGroup size="md" material="clear" aria-label="Utilities">
                <GlassDropdownMenuTrigger asChild>
                  <GlassButtonGroupItem aria-label="Select Language">
                    <Languages />
                    <span>{bundle.meta.label}</span>
                  </GlassButtonGroupItem>
                </GlassDropdownMenuTrigger>
                <GlassButtonGroupSeparator />
                <GlassButtonGroupItem
                  onClick={() => setConfig(DEFAULT_PLAN_CONFIG)}
                  aria-label={t('resetPlanTip')}
                  title={t('resetPlanTip')}
                >
                  <RotateCcw />
                </GlassButtonGroupItem>
              </GlassButtonGroup>
              <GlassDropdownMenuContent>
                {availableLocales.map((loc) => (
                  <GlassDropdownMenuItem
                    key={loc.code}
                    onSelect={() => setLang(loc.code)}
                  >
                    {loc.label}
                  </GlassDropdownMenuItem>
                ))}
              </GlassDropdownMenuContent>
            </GlassDropdownMenu>
          )}

          {/* Primary Tinted Call-to-Action: Database / 10.0 Studio */}
          <GlassButton
            size="md"
            material="tinted"
            className="bg-indigo-600 text-white"
            icon={<Database />}
            iconPosition="start"
            onClick={() => setIsDbModalOpen(true)}
          >
            {t('btnDbStudio')}
            {isDbCustomized ? ' •' : ''}
          </GlassButton>
        </div>
      </header>

      {/* Main Viewport Grid: 12px (gap-3 / p-3) between plain panels, each column scrolls inside itself */}
      <main className="grid min-h-0 grid-cols-1 lg:grid-cols-[380px_minmax(0,1fr)] gap-3 p-3">
        <SidebarConfig
          db={db}
          config={config}
          result={result}
          onChange={setConfig}
        />

        <section className="min-h-0 lg:overflow-y-auto flex flex-col gap-3 pr-0.5">
          {/* Warnings Banner */}
          {result.warnings.length > 0 && (
            <div className="rounded-2xl border border-amber-500/40 bg-amber-950/35 p-4 text-xs text-amber-200 flex items-start gap-2.5 shrink-0">
              <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                {result.warnings.map((w, i) => (
                  <div key={i}>{w}</div>
                ))}
              </div>
            </div>
          )}

          {/* Forward Mode Bottleneck Highlight Banner */}
          {config.mode === 'forward' && bottleneckWare && result.achievedGoalRates && (
            <div className="rounded-2xl border border-emerald-500/35 bg-gradient-to-r from-emerald-950/45 via-slate-900/70 to-rose-950/35 p-4 text-xs flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-semibold">
                  {t('forwardResultBadge')}
                </span>
                <span className="text-slate-200">
                  {t('forwardMaxOutput')}
                  {Object.entries(result.achievedGoalRates).map(([wId, rate]) => {
                    const ware = db.wares.find((x) => x.id === wId);
                    return (
                      <strong key={wId} className="text-emerald-300 ml-1.5 text-sm">
                        {ware ? wareName(ware) : wId} {formatNum(rate, 1)}{' '}
                        {t('perHourUnit')}
                      </strong>
                    );
                  })}
                </span>
              </div>
              <div className="text-rose-300">
                {t('forwardBottleneckPrefix')}
                <strong className="ml-1 underline decoration-rose-500/60">
                  {wareName(bottleneckWare)} ({wareSubName(bottleneckWare)}){' '}
                  {t('forwardBottleneckSuffix')}
                </strong>
              </div>
            </div>
          )}

          {/* Top 4 KPI Liquid Glass Cards over Gradient Backdrop */}
          <KpiSummaryBar result={result} bufferHours={config.bufferHours} />

          {/* Active Dual View */}
          {activeView === 'graph' ? (
            <div className="flex-1 min-h-[540px] flex flex-col">
              <ProductionFlowGraph
                db={db}
                config={config}
                result={result}
                onToggleExternal={handleToggleExternal}
                onOverrideModuleCount={handleOverrideModuleCount}
                onSelectRecipeOverride={handleSelectRecipeOverride}
              />
            </div>
          ) : (
            <QuantitativeTableView
              db={db}
              config={config}
              result={result}
              onToggleExternal={handleToggleExternal}
              onOverrideModuleCount={handleOverrideModuleCount}
              onSelectRecipeOverride={handleSelectRecipeOverride}
            />
          )}
        </section>
      </main>

      {/* X4 10.0 Live Database Editor Modal */}
      <DatabaseStudioModal
        isOpen={isDbModalOpen}
        db={db}
        onClose={() => setIsDbModalOpen(false)}
        onUpdateDb={setDb}
        onResetDefault={() => setDb(DEFAULT_X4_DATABASE)}
      />
    </div>
  );
};

export default App;
