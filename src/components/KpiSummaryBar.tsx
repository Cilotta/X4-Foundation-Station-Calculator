import React from 'react';
import { Boxes, Cylinder, Factory, Mountain, Users } from 'lucide-react';
import type { SolverResult, StorageModuleRecommendation } from '../types/x4';
import { formatCredits, formatNum, formatVolume, TRANSPORT_META } from '../utils/format';
import { useI18n } from '../i18n';
import { GlassCard, GlassCounter } from './liquid-glass';

interface KpiSummaryBarProps {
  result: SolverResult;
  bufferHours: number;
}

const StorageCard: React.FC<{
  rec: StorageModuleRecommendation;
  bufferHours: number;
  icon: React.ReactNode;
}> = ({ rec, bufferHours, icon }) => {
  const { lang, t, transportName } = useI18n();
  const meta = TRANSPORT_META[rec.transport];
  const trLabel = transportName(rec.transport);
  const modUnit = t('moduleUnit');
  const sizeSuffix = t('sizeSuffix');

  const comboText =
    rec.comboBreakdown.length === 0
      ? t('noStorageNeeded')
      : rec.comboBreakdown
          .map((b) => `${b.count}×${b.spec.size}${sizeSuffix}`)
          .join(' + ');

  return (
    <GlassCard
      tint={0.56}
      blur={5}
      className="rounded-2xl p-4 flex flex-col justify-between"
    >
      <div className="space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className={`p-1.5 rounded-xl border shrink-0 ${meta.badgeClass}`}>
              {icon}
            </span>
            <span className="text-xs text-slate-300 truncate">
              {trLabel}
              {lang.startsWith('zh') ? '' : ' '}
              {t('storageDemandSuffix')}
            </span>
          </div>
          <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-white/8 text-slate-200 border border-white/15 shrink-0">
            {bufferHours}
            {t('bufferBadgeSuffix')}
          </span>
        </div>
        <div className={`text-xl font-bold tracking-tight whitespace-nowrap ${meta.textClass}`}>
          {formatVolume(rec.totalVolumeM3)}
        </div>
      </div>

      <div className="mt-3 space-y-1.5">
        {/* Leading label, trailing value */}
        <div className="flex items-center justify-between text-xs">
          <span className="text-slate-300">
            {t('pureLargePrefix')} ({rec.largeSpec?.size ?? 'L'}
            {sizeSuffix})
          </span>
          <span className="font-semibold text-white">
            <GlassCounter value={rec.pureLargeCount} />
            {modUnit ? ` ${modUnit}` : ''}
          </span>
        </div>
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="text-slate-300 shrink-0 whitespace-nowrap">
            {t('econComboLabel')}
          </span>
          <span
            className={`font-semibold text-right truncate ${meta.textClass}`}
            title={comboText}
          >
            {comboText}
          </span>
        </div>
        <div className="w-full h-1.5 bg-white/10 rounded-full overflow-hidden mt-1">
          <div
            className={`h-full ${meta.barClass} transition-all duration-300`}
            style={{ width: `${Math.min(100, rec.utilizationPercent)}%` }}
          />
        </div>
      </div>
    </GlassCard>
  );
};

export const KpiSummaryBar: React.FC<KpiSummaryBarProps> = ({ result, bufferHours }) => {
  const { t } = useI18n();
  const modUnit = t('moduleUnit');
  const personUnit = t('personUnit');

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3 shrink-0">
      {/* Card 1: Factory Modules & Workforce */}
      <GlassCard
        tint={0.56}
        blur={5}
        className="rounded-2xl p-4 flex flex-col justify-between"
      >
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="p-1.5 rounded-xl border bg-indigo-500/20 text-indigo-200 border-indigo-400/35 shrink-0">
                <Factory className="w-4 h-4" />
              </span>
              <span className="text-xs text-slate-300 truncate">
                {t('kpiModulesTitle')}
              </span>
            </div>
            <span className="text-[11px] px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-200 border border-emerald-400/30 shrink-0">
              {formatCredits(result.estimatedNetProfitPerHour)}/h
            </span>
          </div>
          <div className="text-xl font-bold tracking-tight text-indigo-200 flex items-baseline gap-1.5 whitespace-nowrap">
            <span>
              <GlassCounter value={result.totalBuiltModules} />
              {modUnit ? ` ${modUnit}` : ''}
            </span>
            <span className="text-xs font-normal text-slate-300">
              ({formatNum(result.totalExactModules, 2)})
            </span>
          </div>
        </div>

        <div className="mt-3 space-y-1.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-slate-300 flex items-center gap-1">
              <Users className="w-3.5 h-3.5 text-slate-300" />
              {t('optimalWorkforce')}
            </span>
            <span className="font-semibold text-white">
              <GlassCounter value={Math.ceil(result.totalWorkersBuilt)} />
              {personUnit ? ` ${personUnit}` : ''}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-300">{t('recommendedHabitats')}</span>
            <span className="font-semibold text-indigo-200">
              <GlassCounter value={result.largeHabitatsRequired} />{' '}
              {t('largeHabitatSuffix')}
            </span>
          </div>
          <div className="flex items-center justify-between text-[11px] text-slate-300 pt-1 border-t border-white/10">
            <span>{t('totalStationBuffer')}</span>
            <span className="text-white font-semibold">
              {formatVolume(result.totalStorageVolumeM3)}
            </span>
          </div>
        </div>
      </GlassCard>

      {/* Card 2: Container Storage */}
      <StorageCard
        rec={result.storageByTransport.container}
        bufferHours={bufferHours}
        icon={<Boxes className="w-4 h-4" />}
      />

      {/* Card 3: Solid Storage */}
      <StorageCard
        rec={result.storageByTransport.solid}
        bufferHours={bufferHours}
        icon={<Mountain className="w-4 h-4" />}
      />

      {/* Card 4: Liquid Storage */}
      <StorageCard
        rec={result.storageByTransport.liquid}
        bufferHours={bufferHours}
        icon={<Cylinder className="w-4 h-4" />}
      />
    </div>
  );
};
