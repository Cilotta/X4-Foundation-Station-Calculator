import React from 'react';
import { Lock, LockOpen, Minus, Plus, RotateCcw } from 'lucide-react';
import type {
  PlannerConfig,
  SolverResult,
  TransportType,
  X4Database,
} from '../types/x4';
import { formatNum, formatVolume, TRANSPORT_META } from '../utils/format';
import { useI18n } from '../i18n';
import {
  GlassButton,
  GlassButtonGroup,
  GlassButtonGroupItem,
  GlassButtonGroupSeparator,
  GlassButtonGroupText,
} from './liquid-glass';

interface QuantitativeTableViewProps {
  db: X4Database;
  config: PlannerConfig;
  result: SolverResult;
  onToggleExternal: (wareId: string) => void;
  onOverrideModuleCount: (recipeId: string, newCount: number | undefined) => void;
  onSelectRecipeOverride: (wareId: string, recipeId: string) => void;
}

const PALETTE = [
  'bg-cyan-400',
  'bg-emerald-400',
  'bg-indigo-400',
  'bg-amber-400',
  'bg-sky-400',
  'bg-fuchsia-400',
  'bg-teal-400',
  'bg-rose-400',
];

export const QuantitativeTableView: React.FC<QuantitativeTableViewProps> = ({
  db,
  config,
  result,
  onToggleExternal,
  onOverrideModuleCount,
  onSelectRecipeOverride,
}) => {
  const {
    lang,
    t,
    wareName,
    wareSubName,
    recipeName,
    transportName,
    methodName,
  } = useI18n();
  const transports: TransportType[] = ['container', 'solid', 'liquid'];
  const personUnit = t('personUnit');
  const itemUnit = t('itemUnit');

  return (
    /* 12px (gap-3) between plain panels, 16px (p-4) padding inside panels per Liquid Glass layout guide */
    <div className="flex flex-col gap-3">
      {/* Section 1: Storage Category Breakdown Stacked Bars */}
      <div className="rounded-2xl border border-white/10 bg-slate-900/60 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-white">
              {t('storageDistTitle')} ({config.bufferHours} {t('hoursUnit')})
            </h3>
            <p className="text-xs text-slate-400">{t('storageDistSubtitle')}</p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
          {transports.map((tr) => {
            const meta = TRANSPORT_META[tr];
            const trLabel = transportName(tr);
            const rec = result.storageByTransport[tr];
            const items = result.wareFlows
              .filter((w) => w.ware.transport === tr && w.bufferVolumeM3 > 0)
              .sort((a, b) => b.bufferVolumeM3 - a.bufferVolumeM3);

            return (
              <div
                key={tr}
                className={`rounded-xl border ${meta.borderClass} bg-slate-950/65 p-4 space-y-2.5`}
              >
                <div className="flex items-center justify-between">
                  <span className={`text-xs font-bold ${meta.textClass}`}>
                    {trLabel}
                    {t('storageHeadingSuffix')}
                  </span>
                  <span className="text-xs font-semibold text-white">
                    {formatVolume(rec.totalVolumeM3)}
                  </span>
                </div>

                {/* Stacked Bar */}
                <div className="h-3 w-full rounded-full bg-white/10 overflow-hidden flex">
                  {items.map((item, i) => (
                    <div
                      key={item.ware.id}
                      className={`${PALETTE[i % PALETTE.length]} h-full border-r border-slate-950/50`}
                      style={{ width: `${Math.max(1, item.categorySharePercent)}%` }}
                      title={`${wareName(item.ware)}: ${formatVolume(
                        item.bufferVolumeM3
                      )} (${formatNum(item.categorySharePercent, 1)}%)`}
                    />
                  ))}
                </div>

                {/* Top items legend */}
                <div className="space-y-1 max-h-32 overflow-y-auto pr-1">
                  {items.length === 0 ? (
                    <div className="text-xs text-slate-500">{t('noCategoryWare')}</div>
                  ) : (
                    items.map((item, i) => (
                      <div
                        key={item.ware.id}
                        className="flex items-center justify-between text-[11px]"
                      >
                        <span className="flex items-center gap-1.5 text-slate-300 truncate pr-2">
                          <span
                            className={`w-2 h-2 rounded-full shrink-0 ${
                              PALETTE[i % PALETTE.length]
                            }`}
                          />
                          {wareName(item.ware)} ({formatNum(item.bufferUnits, 0)}{' '}
                          {itemUnit})
                        </span>
                        <span className="text-slate-400 shrink-0">
                          {formatVolume(item.bufferVolumeM3)} (
                          {formatNum(item.categorySharePercent, 1)}%)
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Section 2: Production Modules BOM Table */}
      <div className="rounded-2xl border border-white/10 bg-slate-900/60 overflow-hidden">
        <div className="p-4 border-b border-white/10 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-white">
              {t('bomTitlePrefix')} {result.totalBuiltModules} {t('bomTitleSuffix')}
            </h3>
            <p className="text-xs text-slate-400">{t('bomSubtitle')}</p>
          </div>
          {Object.keys(config.moduleCountOverrides).length > 0 && (
            <GlassButton
              size="sm"
              material="tinted"
              className="bg-amber-500/25 text-amber-100"
              icon={<RotateCcw />}
              iconPosition="start"
              onClick={() => {
                for (const key of Object.keys(config.moduleCountOverrides)) {
                  onOverrideModuleCount(key, undefined);
                }
              }}
            >
              {t('resetAllOverrides')}
            </GlassButton>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-950/70 text-slate-400 border-b border-white/10">
              <tr>
                <th className="py-3 px-4">{t('colTier')}</th>
                <th className="py-3 px-4">{t('colOutputWare')}</th>
                <th className="py-3 px-4">{t('colRecipeMethod')}</th>
                <th className="py-3 px-4 text-right">{t('colSingleOutput')}</th>
                <th className="py-3 px-4 text-right">{t('colExactMods')}</th>
                <th className="py-3 px-4 text-center">{t('colBuiltMods')}</th>
                <th className="py-3 px-4 text-right">{t('colBuiltTotalOut')}</th>
                <th className="py-3 px-4 text-right">{t('colOptimalWf')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/8">
              {result.modules.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-500">
                    {t('noModulesNeeded')}
                  </td>
                </tr>
              ) : (
                result.modules.map((mod) => {
                  const candidates = db.recipes.filter(
                    (r) => r.outputWareId === mod.outputWare.id
                  );
                  return (
                    <tr
                      key={mod.recipe.id}
                      className="hover:bg-white/4 transition-colors"
                    >
                      <td className="py-2.5 px-4 text-slate-400">T{mod.tier}</td>
                      <td className="py-2.5 px-4 font-semibold text-white">
                        {wareName(mod.outputWare)}
                        <span className="block text-[10px] font-normal text-slate-400">
                          {wareSubName(mod.outputWare)}
                        </span>
                      </td>
                      <td className="py-2.5 px-4">
                        {candidates.length > 1 ? (
                          <select
                            value={mod.recipe.id}
                            onChange={(e) =>
                              onSelectRecipeOverride(mod.outputWare.id, e.target.value)
                            }
                            className="px-2.5 py-1.5 rounded-xl bg-slate-950/80 border border-white/15 text-slate-100 text-xs focus:outline-none focus:border-cyan-400"
                          >
                            {candidates.map((c) => (
                              <option
                                key={c.id}
                                value={c.id}
                                className="bg-slate-900 text-slate-100"
                              >
                                {recipeName(c)} [{methodName(c.method)}]
                              </option>
                            ))}
                          </select>
                        ) : (
                          <div>
                            <span className="text-slate-200">
                              {recipeName(mod.recipe)}
                            </span>
                            <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-white/8 text-slate-300">
                              {methodName(mod.recipe.method)}
                            </span>
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-right text-slate-300">
                        {formatNum(mod.hourlyOutputPerModule, 1)}
                      </td>
                      <td className="py-2.5 px-4 text-right font-semibold text-cyan-300">
                        {formatNum(mod.exactModules, 2)}
                      </td>
                      <td className="py-2.5 px-4">
                        <div className="flex items-center justify-center">
                          <GlassButtonGroup
                            size="sm"
                            material="tinted"
                            className="bg-slate-800/85 text-slate-100"
                            aria-label={`${wareName(mod.outputWare)} modules`}
                          >
                            <GlassButtonGroupItem
                              aria-label="Decrease modules"
                              disabled={mod.builtModules <= 0}
                              onClick={() =>
                                onOverrideModuleCount(
                                  mod.recipe.id,
                                  Math.max(0, mod.builtModules - 1)
                                )
                              }
                            >
                              <Minus />
                            </GlassButtonGroupItem>
                            <GlassButtonGroupText
                              className={`min-w-[2.5rem] justify-center font-bold ${
                                mod.isOverridden ? 'text-amber-300' : ''
                              }`}
                            >
                              {mod.builtModules}
                            </GlassButtonGroupText>
                            <GlassButtonGroupItem
                              aria-label="Increase modules"
                              onClick={() =>
                                onOverrideModuleCount(
                                  mod.recipe.id,
                                  mod.builtModules + 1
                                )
                              }
                            >
                              <Plus />
                            </GlassButtonGroupItem>
                            {mod.isOverridden && (
                              <>
                                <GlassButtonGroupSeparator />
                                <GlassButtonGroupItem
                                  aria-label={t('resetAutoRoundTip')}
                                  title={t('resetAutoRoundTip')}
                                  onClick={() =>
                                    onOverrideModuleCount(mod.recipe.id, undefined)
                                  }
                                >
                                  <RotateCcw />
                                </GlassButtonGroupItem>
                              </>
                            )}
                          </GlassButtonGroup>
                        </div>
                      </td>
                      <td className="py-2.5 px-4 text-right font-medium text-emerald-300">
                        {formatNum(mod.builtHourlyOutput, 1)}
                      </td>
                      <td className="py-2.5 px-4 text-right text-indigo-300">
                        {formatNum(mod.optimalWorkersBuilt, 0)}
                        {personUnit ? ` ${personUnit}` : ''}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Section 3: All Wares Throughput Balance & Storage Allocation Table */}
      <div className="rounded-2xl border border-white/10 bg-slate-900/60 overflow-hidden">
        <div className="p-4 border-b border-white/10">
          <h3 className="text-sm font-bold text-white">{t('balanceTableTitle')}</h3>
          <p className="text-xs text-slate-400">{t('balanceTableSubtitle')}</p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-950/70 text-slate-400 border-b border-white/10">
              <tr>
                <th className="py-3 px-4">{t('colWareName')}</th>
                <th className="py-3 px-4">{t('colTransportVol')}</th>
                <th className="py-3 px-4">{t('colSupplyRole')}</th>
                <th className="py-3 px-4 text-right">{t('colBuiltProd')}</th>
                <th className="py-3 px-4 text-right">{t('colBuiltCons')}</th>
                <th className="py-3 px-4 text-right">{t('colNetBalance')}</th>
                <th className="py-3 px-4 text-right">
                  {t('colBufferQty')} ({config.bufferHours}h)
                </th>
                <th className="py-3 px-4 text-right">{t('colStorageVol')}</th>
                <th className="py-3 px-4 text-center">{t('colAction')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/8">
              {result.wareFlows.map((wf) => {
                const meta = TRANSPORT_META[wf.ware.transport];
                const trLabel = transportName(wf.ware.transport);
                const totalConsBuilt =
                  wf.builtConsumedPerHour + wf.builtWorkforceConsumedPerHour;
                const netBuilt = wf.builtNetPerHour;
                const hasRecipe = db.recipes.some((r) => r.outputWareId === wf.ware.id);
                const canToggle = !wf.ware.isRaw && hasRecipe && !wf.isTarget;

                return (
                  <tr
                    key={wf.ware.id}
                    className="hover:bg-white/4 transition-colors"
                  >
                    <td className="py-2.5 px-4 font-medium text-white">
                      {wareName(wf.ware)}
                      <span className="block text-[10px] text-slate-400">
                        {wareSubName(wf.ware)}
                      </span>
                    </td>
                    <td className="py-2.5 px-4">
                      <span
                        className={`inline-block text-[11px] px-2 py-0.5 rounded border ${meta.badgeClass}`}
                      >
                        {trLabel} · {wf.ware.volume} m³
                      </span>
                    </td>
                    <td className="py-2.5 px-4">
                      {wf.isBottleneck ? (
                        <span className="text-[11px] px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 border border-rose-500/40">
                          {t('statusBottleneck')}
                        </span>
                      ) : wf.isTarget ? (
                        <span className="text-[11px] px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
                          {t('statusFinalTarget')}
                        </span>
                      ) : wf.isExternal ? (
                        <span className="text-[11px] px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">
                          {wf.ware.isRaw ? t('statusMinerInput') : t('statusExternalBuy')}
                        </span>
                      ) : (
                        <span className="text-[11px] px-2 py-0.5 rounded bg-white/8 text-slate-300">
                          {t('statusSelfIntermediate')}
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right text-emerald-300">
                      {formatNum(wf.builtProducedPerHour, 1)}
                    </td>
                    <td className="py-2.5 px-4 text-right text-slate-300">
                      {formatNum(totalConsBuilt, 1)}
                      {wf.builtWorkforceConsumedPerHour > 0 && (
                        <span className="block text-[10px] text-indigo-300">
                          ({t('inclWorkforce')}{' '}
                          {formatNum(wf.builtWorkforceConsumedPerHour, 0)})
                        </span>
                      )}
                    </td>
                    <td
                      className={`py-2.5 px-4 text-right font-semibold ${
                        netBuilt < -0.5
                          ? 'text-amber-300'
                          : netBuilt > 0.5
                          ? 'text-emerald-300'
                          : 'text-slate-400'
                      }`}
                    >
                      {netBuilt > 0.5 ? '+' : ''}
                      {formatNum(netBuilt, 1)}
                    </td>
                    <td className="py-2.5 px-4 text-right text-slate-200">
                      {formatNum(wf.bufferUnits, 0)} {itemUnit}
                    </td>
                    <td className={`py-2.5 px-4 text-right font-bold ${meta.textClass}`}>
                      {formatVolume(wf.bufferVolumeM3)}
                      <span className="block text-[10px] font-normal text-slate-400">
                        {lang.startsWith('zh')
                          ? `${t('shareOfCategory')}${trLabel} ${formatNum(
                              wf.categorySharePercent,
                              1
                            )}%`
                          : `${formatNum(wf.categorySharePercent, 1)}% ${t(
                              'shareOfCategory'
                            )}${trLabel}`}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-center">
                      {canToggle ? (
                        <GlassButton
                          size="sm"
                          material="tinted"
                          className={
                            wf.isExternal
                              ? 'bg-emerald-500/20 text-emerald-200'
                              : 'bg-amber-500/20 text-amber-200'
                          }
                          icon={wf.isExternal ? <LockOpen /> : <Lock />}
                          iconPosition="start"
                          onClick={() => onToggleExternal(wf.ware.id)}
                        >
                          {wf.isExternal ? t('switchSelfProd') : t('switchExternal')}
                        </GlassButton>
                      ) : (
                        <span className="text-slate-600">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
