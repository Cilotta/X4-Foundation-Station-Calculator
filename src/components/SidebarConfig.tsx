import React, { useMemo, useState } from 'react';
import {
  ArrowDownUp,
  LockOpen,
  Pickaxe,
  Plus,
  Search,
  Target,
  Trash2,
} from 'lucide-react';
import type { PlannerConfig, SolverResult, Ware, X4Database } from '../types/x4';
import { formatNum, TRANSPORT_META } from '../utils/format';
import { useI18n } from '../i18n';
import {
  GlassButton,
  GlassButtonGroup,
  GlassButtonGroupItem,
  GlassTabs,
} from './liquid-glass';
import { GlassInput } from './liquid-glass/glass-input';
import { GlassSelect } from './liquid-glass/glass-select';
import { RangeSlider } from './liquid-glass/controls/RangeSlider';

interface SidebarConfigProps {
  db: X4Database;
  config: PlannerConfig;
  result: SolverResult;
  onChange: (updater: (prev: PlannerConfig) => PlannerConfig) => void;
}

export const SidebarConfig: React.FC<SidebarConfigProps> = ({
  db,
  config,
  result,
  onChange,
}) => {
  const {
    lang,
    t,
    wareName,
    wareSubName,
    wareMatchesQuery,
    habitatName,
    transportName,
    methodName,
  } = useI18n();
  const [wareSearch, setWareSearch] = useState('');
  const [goalSearch, setGoalSearch] = useState('');

  const availableMethods = useMemo(() => {
    const set = new Set<string>(['universal', 'teladi', 'terran']);
    for (const r of db.recipes) {
      if (r.method) set.add(r.method);
    }
    return Array.from(set);
  }, [db.recipes]);

  const producibleWareIds = useMemo(() => {
    return new Set(db.recipes.map((r) => r.outputWareId));
  }, [db.recipes]);

  const filteredAddWares = useMemo(() => {
    return db.wares.filter((w) => {
      if (config.mode === 'reverse' && !producibleWareIds.has(w.id)) {
        return false;
      }
      return wareMatchesQuery(w, wareSearch);
    });
  }, [db.wares, wareSearch, config.mode, producibleWareIds, wareMatchesQuery]);

  const filteredForwardGoalWares = useMemo(() => {
    return db.wares.filter((w) => {
      if (!producibleWareIds.has(w.id)) return false;
      return wareMatchesQuery(w, goalSearch);
    });
  }, [db.wares, goalSearch, producibleWareIds, wareMatchesQuery]);

  const wareMap = useMemo(
    () => new Map<string, Ware>(db.wares.map((w) => [w.id, w])),
    [db.wares]
  );

  const addReverseTarget = (wareId: string) => {
    onChange((prev) => {
      if (prev.targets.some((tItem) => tItem.wareId === wareId)) return prev;
      return {
        ...prev,
        targets: [...prev.targets, { wareId, ratePerHour: 1000 }],
      };
    });
    setWareSearch('');
  };

  const addForwardSupply = (wareId: string) => {
    onChange((prev) => {
      if (prev.supplies.some((s) => s.wareId === wareId)) return prev;
      return {
        ...prev,
        supplies: [...prev.supplies, { wareId, supplyPerHour: 15000 }],
      };
    });
    setWareSearch('');
  };

  const addForwardGoal = (wareId: string) => {
    onChange((prev) => {
      if (prev.forwardGoals.some((g) => g.wareId === wareId)) return prev;
      return {
        ...prev,
        forwardGoals: [...prev.forwardGoals, { wareId, weight: 1 }],
      };
    });
    setGoalSearch('');
  };

  return (
    /* Plain sidebar panel: min-h-0 overflow-y-auto, 16px (p-4) padding, 12px (gap-3) between sections */
    <aside className="min-h-0 lg:overflow-y-auto rounded-2xl border border-white/10 bg-slate-900/60 p-4 flex flex-col gap-4">
      {/* Section 1: Mode Switcher (40px md GlassTabs) & Target/Supply Items */}
      <div className="space-y-3">
        <GlassTabs
          size="md"
          aria-label="Calculation Mode"
          value={config.mode}
          onValueChange={(next) =>
            onChange((prev) => ({ ...prev, mode: next }))
          }
          highlightClassName="bg-cyan-500/30 dark:bg-cyan-400/25"
          className="w-full [&_label]:flex-1"
          options={[
            {
              value: 'reverse',
              label: t('modeReverse'),
              icon: <Target className="w-4 h-4" />,
            },
            {
              value: 'forward',
              label: t('modeForward'),
              icon: <Pickaxe className="w-4 h-4" />,
            },
          ]}
        />

        {config.mode === 'reverse' ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-200">
                {t('reverseTargetsTitle')}
              </span>
            </div>

            {/* Existing Targets */}
            <div className="space-y-2.5">
              {config.targets.map((item, idx) => {
                const ware = wareMap.get(item.wareId);
                if (!ware) return null;
                const meta = TRANSPORT_META[ware.transport];
                const trLabel = transportName(ware.transport);
                return (
                  <div
                    key={item.wareId}
                    className="p-3 rounded-xl bg-slate-950/70 border border-white/10 space-y-2.5"
                  >
                    {/* Leading label, trailing icon action */}
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`text-[10px] px-1.5 py-0.5 rounded border shrink-0 ${meta.badgeClass}`}
                        >
                          {trLabel} {ware.volume}m³
                        </span>
                        <span className="text-sm font-semibold text-white truncate">
                          {wareName(ware)}
                        </span>
                        {lang !== 'en' && (
                          <span className="text-[11px] text-slate-400 truncate hidden sm:inline">
                            {wareSubName(ware)}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          onChange((prev) => ({
                            ...prev,
                            targets: prev.targets.filter((_, i) => i !== idx),
                          }))
                        }
                        aria-label={t('removeTargetTip')}
                        title={t('removeTargetTip')}
                        className="text-slate-400 hover:text-rose-400 p-1 rounded-lg hover:bg-white/5 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {/* 40px md GlassInput */}
                    <GlassInput
                      size="md"
                      type="number"
                      min={0}
                      step={100}
                      clearable={false}
                      value={String(item.ratePerHour)}
                      end={<span className="text-xs text-slate-300">{t('perHourLabel')}</span>}
                      onChange={(e) => {
                        const val = Math.max(0, Number(e.target.value) || 0);
                        onChange((prev) => ({
                          ...prev,
                          targets: prev.targets.map((tItem, i) =>
                            i === idx ? { ...tItem, ratePerHour: val } : tItem
                          ),
                        }));
                      }}
                      className="w-full"
                    />

                    {/* Related rate presets grouped into ONE 32px sm GlassButtonGroup so buttons never melt */}
                    <GlassButtonGroup
                      size="sm"
                      material="tinted"
                      aria-label="Quick Output Rates"
                      className="w-full bg-slate-800/85 text-slate-100 [&_[data-button-group-item]]:flex-1"
                    >
                      {[100, 200, 500, 1000, 2500, 5000, 10000].map((presetVal) => (
                        <GlassButtonGroupItem
                          key={presetVal}
                          onClick={() =>
                            onChange((prev) => ({
                              ...prev,
                              targets: prev.targets.map((tItem, i) =>
                                i === idx ? { ...tItem, ratePerHour: presetVal } : tItem
                              ),
                            }))
                          }
                        >
                          {presetVal >= 1000 ? `${presetVal / 1000}k` : presetVal}
                        </GlassButtonGroupItem>
                      ))}
                    </GlassButtonGroup>
                  </div>
                );
              })}
            </div>

            {/* Add Target Search (40px md GlassInput) */}
            <div className="space-y-2 pt-1">
              <GlassInput
                size="md"
                value={wareSearch}
                onChange={(e) => setWareSearch(e.target.value)}
                placeholder={t('searchAddTargetPlaceholder')}
                start={<Search />}
                clearLabel="Clear"
                className="w-full"
              />
              <div className="max-h-36 overflow-y-auto rounded-xl border border-white/10 bg-slate-950/60 divide-y divide-white/5">
                {filteredAddWares.slice(0, 18).map((w) => {
                  const already = config.targets.some((tItem) => tItem.wareId === w.id);
                  return (
                    <button
                      key={w.id}
                      type="button"
                      disabled={already}
                      onClick={() => addReverseTarget(w.id)}
                      className="w-full flex items-center justify-between px-3 py-1.5 text-xs hover:bg-white/8 disabled:opacity-40 text-left cursor-pointer"
                    >
                      <span className="text-slate-200 truncate pr-2">
                        {wareName(w)}{' '}
                        {lang !== 'en' && (
                          <span className="text-slate-400 text-[11px]">
                            {wareSubName(w)}
                          </span>
                        )}
                      </span>
                      <span className="text-[11px] text-cyan-300 flex items-center gap-0.5 shrink-0">
                        <Plus className="w-3 h-3" /> {t('btnAdd')}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        ) : (
          /* Forward Mode UI */
          <div className="space-y-3.5">
            <div className="space-y-2.5">
              <span className="text-xs font-semibold text-amber-300 block">
                {t('forwardStep1')}
              </span>
              {config.supplies.map((sup, idx) => {
                const ware = wareMap.get(sup.wareId);
                if (!ware) return null;
                const isBottleneck = result.bottleneckWareId === sup.wareId;
                return (
                  <div
                    key={sup.wareId}
                    className={`p-3 rounded-xl border space-y-2 ${
                      isBottleneck
                        ? 'bg-rose-950/35 border-rose-500/50'
                        : 'bg-slate-950/70 border-white/10'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-white flex items-center gap-1.5">
                        {wareName(ware)}
                        {isBottleneck && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-rose-500/20 text-rose-200 border border-rose-500/40">
                            {t('bottleneckTag')}
                          </span>
                        )}
                      </span>
                      <button
                        type="button"
                        aria-label={t('removeTargetTip')}
                        onClick={() =>
                          onChange((prev) => ({
                            ...prev,
                            supplies: prev.supplies.filter((_, i) => i !== idx),
                          }))
                        }
                        className="text-slate-400 hover:text-rose-400 p-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <GlassInput
                      size="md"
                      type="number"
                      min={0}
                      step={500}
                      clearable={false}
                      value={String(sup.supplyPerHour)}
                      end={<span className="text-xs text-slate-300">{t('perHourLabel')}</span>}
                      onChange={(e) => {
                        const val = Math.max(0, Number(e.target.value) || 0);
                        onChange((prev) => ({
                          ...prev,
                          supplies: prev.supplies.map((s, i) =>
                            i === idx ? { ...s, supplyPerHour: val } : s
                          ),
                        }));
                      }}
                      className="w-full"
                    />
                  </div>
                );
              })}

              <GlassInput
                size="md"
                value={wareSearch}
                onChange={(e) => setWareSearch(e.target.value)}
                placeholder={t('searchAddSupplyPlaceholder')}
                start={<Search />}
                className="w-full"
              />
              <div className="max-h-28 overflow-y-auto rounded-xl border border-white/10 bg-slate-950/60 divide-y divide-white/5">
                {filteredAddWares.slice(0, 12).map((w) => {
                  const already = config.supplies.some((s) => s.wareId === w.id);
                  return (
                    <button
                      key={w.id}
                      type="button"
                      disabled={already}
                      onClick={() => addForwardSupply(w.id)}
                      className="w-full flex items-center justify-between px-3 py-1.5 text-xs hover:bg-white/8 disabled:opacity-40 text-left cursor-pointer"
                    >
                      <span className="text-slate-200 truncate pr-2">
                        {wareName(w)}{' '}
                        <span className="text-[10px] text-slate-400">
                          {w.isRaw ? t('rawTag') : t('intermediateTag')}
                        </span>
                      </span>
                      <span className="text-amber-300 text-[11px] shrink-0">
                        {t('btnAddSupply')}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Downstream Goals */}
            <div className="space-y-2.5 pt-3 border-t border-white/10">
              <span className="text-xs font-semibold text-emerald-300 block">
                {t('forwardStep2')}
              </span>
              {config.forwardGoals.map((goal, idx) => {
                const ware = wareMap.get(goal.wareId);
                if (!ware) return null;
                const achieved = result.achievedGoalRates?.[goal.wareId] ?? 0;
                return (
                  <div
                    key={goal.wareId}
                    className="p-3 rounded-xl bg-slate-950/70 border border-emerald-500/30 space-y-2"
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-semibold text-white">
                        {wareName(ware)}
                      </span>
                      <div className="flex items-center gap-2">
                        <span className="text-emerald-300 font-semibold">
                          {t('maxAchievable')} {formatNum(achieved, 1)} /h
                        </span>
                        <button
                          type="button"
                          aria-label={t('removeTargetTip')}
                          onClick={() =>
                            onChange((prev) => ({
                              ...prev,
                              forwardGoals: prev.forwardGoals.filter((_, i) => i !== idx),
                            }))
                          }
                          className="text-slate-400 hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                    {config.forwardGoals.length > 1 && (
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="text-slate-300 shrink-0">
                          {t('outputWeight')}
                        </span>
                        <GlassInput
                          size="sm"
                          type="number"
                          min={0.1}
                          step={0.5}
                          clearable={false}
                          value={String(goal.weight)}
                          onChange={(e) => {
                            const val = Math.max(0.1, Number(e.target.value) || 1);
                            onChange((prev) => ({
                              ...prev,
                              forwardGoals: prev.forwardGoals.map((g, i) =>
                                i === idx ? { ...g, weight: val } : g
                              ),
                            }));
                          }}
                          className="w-24"
                        />
                      </div>
                    )}
                  </div>
                );
              })}

              <GlassInput
                size="md"
                value={goalSearch}
                onChange={(e) => setGoalSearch(e.target.value)}
                placeholder={t('searchGoalPlaceholder')}
                start={<Search />}
                className="w-full"
              />
              <div className="max-h-28 overflow-y-auto rounded-xl border border-white/10 bg-slate-950/60 divide-y divide-white/5">
                {filteredForwardGoalWares.slice(0, 10).map((w) => {
                  const already = config.forwardGoals.some((g) => g.wareId === w.id);
                  return (
                    <button
                      key={w.id}
                      type="button"
                      disabled={already}
                      onClick={() => addForwardGoal(w.id)}
                      className="w-full flex items-center justify-between px-3 py-1.5 text-xs hover:bg-white/8 disabled:opacity-40 text-left cursor-pointer"
                    >
                      <span className="text-slate-200 truncate pr-2">
                        {wareName(w)}
                      </span>
                      <span className="text-emerald-300 text-[11px] shrink-0">
                        {t('btnAddGoal')}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Section 2: Environment, Workforce & Storage Rules (GlassSelects on 48px rows, RangeSliders with GlassCounter) */}
      <div className="pt-3 border-t border-white/10 space-y-4 text-xs">
        <div className="font-semibold text-slate-100 flex items-center gap-1.5">
          <ArrowDownUp className="w-3.5 h-3.5 text-cyan-400" />
          {t('envSectionTitle')}
        </div>

        {/* 48px GlassSelect: Preferred Faction Route */}
        <GlassSelect
          className="w-full"
          label={t('defaultFactionRoute')}
          value={config.preferredMethod}
          onValueChange={(val) => {
            if (val) onChange((prev) => ({ ...prev, preferredMethod: val }));
          }}
          options={availableMethods.map((m) => ({
            value: m,
            label: methodName(m),
          }))}
        />

        {/* Liquid Glass RangeSlider: Sector Sunlight % */}
        <RangeSlider
          theme="dark"
          color="#f59e0b"
          size="md"
          min={10}
          max={400}
          step={1}
          label={`${t('sectorSunlight')} (%)`}
          value={config.sunlightPercent}
          onChange={(val) =>
            onChange((prev) => ({ ...prev, sunlightPercent: val }))
          }
        />

        {/* 48px GlassSelect: Workforce Mode */}
        <div className="pt-2 border-t border-white/10 space-y-3">
          <GlassSelect
            className="w-full"
            label={t('workforceSectionLabel')}
            value={config.workforceMode}
            onValueChange={(val) => {
              if (!val) return;
              onChange((prev) => ({
                ...prev,
                workforceMode: val as PlannerConfig['workforceMode'],
                workforcePercent:
                  val === 'none'
                    ? 0
                    : prev.workforcePercent === 0
                    ? 100
                    : prev.workforcePercent,
              }));
            }}
            options={[
              { value: 'none', label: t('wfModeNone') },
              { value: 'external_supply', label: t('wfModeExternal') },
              { value: 'closed_loop', label: t('wfModeClosedLoop') },
            ]}
          />

          {config.workforceMode !== 'none' && (
            <div className="space-y-3 pl-3 border-l-2 border-indigo-400/35">
              <GlassSelect
                className="w-full"
                label={t('habitatRaceLabel')}
                value={config.habitatId}
                onValueChange={(val) => {
                  if (val) onChange((prev) => ({ ...prev, habitatId: val }));
                }}
                options={db.habitats.map((h) => ({
                  value: h.id,
                  label: habitatName(h),
                }))}
              />

              <RangeSlider
                theme="dark"
                color="#6366f1"
                size="md"
                min={0}
                max={100}
                step={5}
                label={`${t('workforceFillLabel')} (%)`}
                value={config.workforcePercent}
                onChange={(val) =>
                  onChange((prev) => ({ ...prev, workforcePercent: val }))
                }
              />
            </div>
          )}
        </div>

        {/* Liquid Glass RangeSlider: Storage Buffer Hours + Segmented GlassTabs for Rule & Basis */}
        <div className="pt-2 border-t border-white/10 space-y-3">
          <RangeSlider
            theme="dark"
            color="#06b6d4"
            size="md"
            min={0.5}
            max={12}
            step={0.5}
            label={`${t('bufferHoursLabel')} (${t('hoursUnit')})`}
            value={Math.min(12, config.bufferHours)}
            onChange={(val) =>
              onChange((prev) => ({ ...prev, bufferHours: val }))
            }
          />

          <GlassTabs
            size="sm"
            aria-label="Storage Throughput Rule"
            value={config.storageRule}
            onValueChange={(next) =>
              onChange((prev) => ({ ...prev, storageRule: next }))
            }
            highlightClassName="bg-cyan-500/30 dark:bg-cyan-400/25"
            className="w-full [&_label]:flex-1"
            options={[
              { value: 'peak', label: t('rulePeak') },
              { value: 'net_io', label: t('ruleNetIo') },
            ]}
          />

          <GlassTabs
            size="sm"
            aria-label="Storage Basis"
            value={config.useRoundedModulesForStorage ? 'rounded' : 'exact'}
            onValueChange={(next) =>
              onChange((prev) => ({
                ...prev,
                useRoundedModulesForStorage: next === 'rounded',
              }))
            }
            highlightClassName="bg-indigo-500/30 dark:bg-indigo-400/25"
            className="w-full [&_label]:flex-1"
            options={[
              { value: 'rounded', label: t('basisRounded') },
              { value: 'exact', label: t('basisExact') },
            ]}
          />
        </div>

        {/* External Locked Wares */}
        {config.externalWareIds.length > 0 && (
          <div className="space-y-2 pt-2 border-t border-white/10">
            <div className="flex items-center justify-between text-slate-300">
              <span>{t('lockedExternalTitle')}</span>
              <button
                type="button"
                onClick={() => onChange((prev) => ({ ...prev, externalWareIds: [] }))}
                className="text-[11px] text-cyan-300 hover:underline cursor-pointer"
              >
                {t('restoreAllSelfProd')}
              </button>
            </div>
            <div className="flex flex-wrap gap-2">
              {config.externalWareIds.map((id) => {
                const w = wareMap.get(id);
                return (
                  <GlassButton
                    key={id}
                    size="sm"
                    material="tinted"
                    className="bg-amber-500/25 text-amber-100"
                    icon={<LockOpen />}
                    iconPosition="start"
                    onClick={() =>
                      onChange((prev) => ({
                        ...prev,
                        externalWareIds: prev.externalWareIds.filter((x) => x !== id),
                      }))
                    }
                    title={t('clickRestoreSelfProdTip')}
                  >
                    {w ? wareName(w) : id} ×
                  </GlassButton>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
