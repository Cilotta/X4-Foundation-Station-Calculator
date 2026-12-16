import React, { useMemo, useRef, useState } from 'react';
import {
  Database,
  Download,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  HabitatProfile,
  ProductionRecipe,
  StorageModuleSpec,
  TransportType,
  Ware,
  X4Database,
} from '../types/x4';
import { useI18n } from '../i18n';
import {
  GlassButton,
  GlassButtonGroup,
  GlassButtonGroupItem,
  GlassButtonGroupSeparator,
  GlassTabs,
} from './liquid-glass';
import {
  GlassDialog,
  GlassDialogContent,
  GlassDialogDescription,
  GlassDialogTitle,
} from './liquid-glass/glass-dialog';
import { GlassInput } from './liquid-glass/glass-input';
import { Switch } from './liquid-glass/controls/Switch';

interface DatabaseStudioModalProps {
  isOpen: boolean;
  db: X4Database;
  onClose: () => void;
  onUpdateDb: (updater: (prev: X4Database) => X4Database) => void;
  onResetDefault: () => void;
}

type StudioTab = 'wares' | 'recipes' | 'habitats' | 'storage';

export const DatabaseStudioModal: React.FC<DatabaseStudioModalProps> = ({
  isOpen,
  db,
  onClose,
  onUpdateDb,
  onResetDefault,
}) => {
  const {
    lang,
    t,
    wareName,
    wareMatchesQuery,
    recipeName,
    recipeMatchesQuery,
    habitatName,
    storageName,
    transportName,
  } = useI18n();
  const [tab, setTab] = useState<StudioTab>('wares');
  const [search, setSearch] = useState('');
  const [selectedRecipeId, setSelectedRecipeId] = useState<string>(
    db.recipes[0]?.id ?? ''
  );
  const [importStatus, setImportStatus] = useState<string>('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const filteredWares = useMemo(
    () => db.wares.filter((w) => wareMatchesQuery(w, search)),
    [db.wares, search, wareMatchesQuery]
  );

  const filteredRecipes = useMemo(
    () => db.recipes.filter((r) => recipeMatchesQuery(r, search)),
    [db.recipes, search, recipeMatchesQuery]
  );

  const activeRecipe =
    db.recipes.find((r) => r.id === selectedRecipeId) ?? filteredRecipes[0];

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(db, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `x4-database-${db.updatedAt || 'custom'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as X4Database & {
          gameVersionLabel?: string;
        };
        if (
          !Array.isArray(parsed.wares) ||
          !Array.isArray(parsed.recipes) ||
          !Array.isArray(parsed.storageModules)
        ) {
          setImportStatus(t('importErrMissingFields'));
          return;
        }
        onUpdateDb(() => ({
          ...parsed,
          gameVersion: parsed.gameVersion || 'Custom',
          customVersionLabel: parsed.customVersionLabel || parsed.gameVersionLabel,
          habitats: Array.isArray(parsed.habitats) ? parsed.habitats : db.habitats,
          updatedAt: new Date().toISOString().slice(0, 10),
        }));
        setImportStatus(
          `${t('importSuccessMsg')} (${parsed.wares.length} wares, ${parsed.recipes.length} recipes)`
        );
      } catch (err) {
        setImportStatus(`${t('importParseErr')}: ${(err as Error).message}`);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const updateWare = (wareId: string, patch: Partial<Ware>) => {
    onUpdateDb((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString().slice(0, 10),
      wares: prev.wares.map((w) => (w.id === wareId ? { ...w, ...patch } : w)),
    }));
  };

  const updateWareLocalizedName = (ware: Ware, newLabel: string) => {
    updateWare(ware.id, {
      customNames: {
        ...(ware.customNames ?? {}),
        [lang]: newLabel,
      },
    });
  };

  const addNewWare = () => {
    const id = `ware_custom_${Date.now().toString().slice(-5)}`;
    const defaultLabel = t('newWareDefault');
    const newWare: Ware = {
      id,
      fallbackName: defaultLabel,
      customNames: { [lang]: defaultLabel },
      volume: 10,
      transport: 'container',
      group: 'custom',
      isRaw: false,
      avgPrice: 100,
    };
    onUpdateDb((prev) => ({
      ...prev,
      wares: [newWare, ...prev.wares],
    }));
    setSearch('');
  };

  const deleteWare = (wareId: string) => {
    onUpdateDb((prev) => ({
      ...prev,
      wares: prev.wares.filter((w) => w.id !== wareId),
      recipes: prev.recipes
        .filter((r) => r.outputWareId !== wareId)
        .map((r) => ({
          ...r,
          inputs: r.inputs.filter((inp) => inp.wareId !== wareId),
        })),
    }));
  };

  const updateRecipe = (recipeId: string, patch: Partial<ProductionRecipe>) => {
    onUpdateDb((prev) => ({
      ...prev,
      updatedAt: new Date().toISOString().slice(0, 10),
      recipes: prev.recipes.map((r) => (r.id === recipeId ? { ...r, ...patch } : r)),
    }));
  };

  const addNewRecipe = () => {
    const id = `rec_custom_${Date.now().toString().slice(-5)}`;
    const firstWareId = db.wares[0]?.id ?? 'hullparts';
    const defaultLabel = t('newRecipeDefault');
    const newRec: ProductionRecipe = {
      id,
      fallbackName: defaultLabel,
      customNames: { [lang]: defaultLabel },
      outputWareId: firstWareId,
      outputAmount: 100,
      cycleTime: 300,
      method: 'universal',
      inputs: [{ wareId: 'energycells', amount: 60 }],
      workforceMax: 200,
      workforceBonus: 0.3,
      affectedBySunlight: false,
    };
    onUpdateDb((prev) => ({
      ...prev,
      recipes: [newRec, ...prev.recipes],
    }));
    setSelectedRecipeId(id);
  };

  const deleteRecipe = (recipeId: string) => {
    onUpdateDb((prev) => ({
      ...prev,
      recipes: prev.recipes.filter((r) => r.id !== recipeId),
    }));
  };

  return (
    <GlassDialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <GlassDialogContent
        dim={0.55}
        tint={0.72}
        blur={12}
        className="!w-[min(96vw,74rem)] !max-w-6xl !h-[86dvh] !items-stretch !justify-start !p-4 !text-left !gap-3"
      >
        {/* Top Header Row: One 40px (md) control height, 8px (gap-2) between separate glass controls */}
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-white/10 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <span className="p-2 rounded-xl bg-cyan-500/15 text-cyan-300 border border-cyan-400/30 shrink-0">
              <Database className="w-5 h-5" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <GlassDialogTitle className="!text-base !font-bold !text-white">
                  {t('dbModalTitle')}
                </GlassDialogTitle>
                <input
                  type="text"
                  value={db.customVersionLabel ?? db.gameVersion}
                  onChange={(e) =>
                    onUpdateDb((prev) => ({
                      ...prev,
                      customVersionLabel: e.target.value,
                    }))
                  }
                  className="text-xs px-2.5 py-1 rounded-full bg-white/8 border border-white/15 text-cyan-200 w-52 focus:outline-none focus:border-cyan-400"
                  title={t('dbVersionInputTip')}
                />
              </div>
              <GlassDialogDescription className="!text-xs !text-slate-300">
                {t('dbModalSubtitle')}
              </GlassDialogDescription>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleImportJson}
              className="hidden"
            />
            {/* Related JSON file actions grouped in one 40px md GlassButtonGroup */}
            <GlassButtonGroup size="md" material="clear" aria-label="Database JSON">
              <GlassButtonGroupItem onClick={() => fileInputRef.current?.click()}>
                <Upload />
                <span>{t('btnImportJson')}</span>
              </GlassButtonGroupItem>
              <GlassButtonGroupSeparator />
              <GlassButtonGroupItem onClick={handleExportJson}>
                <Download />
                <span>{t('btnExportJson')}</span>
              </GlassButtonGroupItem>
            </GlassButtonGroup>

            <GlassButton
              size="md"
              material="tinted"
              className="bg-rose-600/80 text-white"
              icon={<RotateCcw />}
              iconPosition="start"
              onClick={onResetDefault}
            >
              {t('btnResetDefault')}
            </GlassButton>

            {/* Icon-only close button at md (w-10 !px-0) */}
            <GlassButton
              size="md"
              className="w-10 !px-0"
              aria-label="Close"
              icon={<X />}
              onClick={onClose}
            />
          </div>
        </div>

        {importStatus && (
          <div className="px-4 py-2 rounded-xl bg-cyan-950/70 border border-cyan-400/30 text-xs text-cyan-100 flex items-center justify-between shrink-0">
            <span>{importStatus}</span>
            <button
              type="button"
              onClick={() => setImportStatus('')}
              className="text-cyan-300 hover:underline cursor-pointer"
            >
              {t('closeTip')}
            </button>
          </div>
        )}

        {/* Sub-Tabs & Search Row: One 40px (md) row */}
        <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
          <GlassTabs
            size="md"
            aria-label="Database Category"
            value={tab}
            onValueChange={setTab}
            highlightClassName="bg-cyan-500/30 dark:bg-cyan-400/25"
            options={[
              { value: 'wares', label: `${t('dbTabWares')} (${db.wares.length})` },
              {
                value: 'recipes',
                label: `${t('dbTabRecipes')} (${db.recipes.length})`,
              },
              {
                value: 'habitats',
                label: `${t('dbTabHabitats')} (${db.habitats.length})`,
              },
              {
                value: 'storage',
                label: `${t('dbTabStorage')} (${db.storageModules.length})`,
              },
            ]}
          />

          {(tab === 'wares' || tab === 'recipes') && (
            <div className="flex items-center gap-2">
              <GlassInput
                size="md"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t('quickFilterPlaceholder')}
                start={<Search />}
                className="w-56"
              />
              {tab === 'wares' ? (
                <GlassButton
                  size="md"
                  material="tinted"
                  className="bg-cyan-600 text-white"
                  icon={<Plus />}
                  iconPosition="start"
                  onClick={addNewWare}
                >
                  {t('btnAddWare')}
                </GlassButton>
              ) : (
                <GlassButton
                  size="md"
                  material="tinted"
                  className="bg-cyan-600 text-white"
                  icon={<Plus />}
                  iconPosition="start"
                  onClick={addNewRecipe}
                >
                  {t('btnAddRecipe')}
                </GlassButton>
              )}
            </div>
          )}
        </div>

        {/* Scrollable Content Body (min-h-0 flex-1 overflow-y-auto inside GlassDialogContent) */}
        <div className="min-h-0 flex-1 overflow-y-auto pr-1">
          {tab === 'wares' && (
            <div className="overflow-x-auto rounded-2xl border border-white/10 bg-slate-950/65">
              <table className="w-full text-xs text-left">
                <thead className="bg-slate-950/90 text-slate-400 border-b border-white/10">
                  <tr>
                    <th className="py-2.5 px-3">{t('colId')}</th>
                    <th className="py-2.5 px-3">
                      {t('colDisplayName')} [{lang}]
                    </th>
                    <th className="py-2.5 px-3">{t('colFallbackName')}</th>
                    <th className="py-2.5 px-3">{t('colStorageType')}</th>
                    <th className="py-2.5 px-3">{t('colUnitVol')}</th>
                    <th className="py-2.5 px-3">{t('colAvgPrice')}</th>
                    <th className="py-2.5 px-3 text-center">{t('colIsRaw')}</th>
                    <th className="py-2.5 px-3 text-center">{t('colDelete')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/8">
                  {filteredWares.map((w) => (
                    <tr key={w.id} className="hover:bg-white/5">
                      <td className="py-1.5 px-3 font-mono text-[11px] text-slate-400">
                        {w.id}
                      </td>
                      <td className="py-1.5 px-3">
                        <input
                          type="text"
                          value={wareName(w)}
                          onChange={(e) => updateWareLocalizedName(w, e.target.value)}
                          className="px-2 py-1 rounded-lg bg-slate-900/90 border border-white/12 text-white w-36"
                        />
                      </td>
                      <td className="py-1.5 px-3">
                        <input
                          type="text"
                          value={w.fallbackName}
                          onChange={(e) =>
                            updateWare(w.id, { fallbackName: e.target.value })
                          }
                          className="px-2 py-1 rounded-lg bg-slate-900/90 border border-white/12 text-slate-300 w-40"
                        />
                      </td>
                      <td className="py-1.5 px-3">
                        <select
                          value={w.transport}
                          onChange={(e) =>
                            updateWare(w.id, {
                              transport: e.target.value as TransportType,
                            })
                          }
                          className="px-2 py-1 rounded-lg bg-slate-900/90 border border-white/12 text-slate-200"
                        >
                          <option value="container">
                            {transportName('container')}
                          </option>
                          <option value="solid">{transportName('solid')}</option>
                          <option value="liquid">{transportName('liquid')}</option>
                        </select>
                      </td>
                      <td className="py-1.5 px-3">
                        <input
                          type="number"
                          min={0.1}
                          step={1}
                          value={w.volume}
                          onChange={(e) =>
                            updateWare(w.id, {
                              volume: Math.max(0.01, Number(e.target.value) || 1),
                            })
                          }
                          className="px-2 py-1 rounded-lg bg-slate-900/90 border border-white/12 text-cyan-300 font-semibold w-20"
                        />
                      </td>
                      <td className="py-1.5 px-3">
                        <input
                          type="number"
                          min={0}
                          step={10}
                          value={w.avgPrice ?? 0}
                          onChange={(e) =>
                            updateWare(w.id, {
                              avgPrice: Math.max(0, Number(e.target.value) || 0),
                            })
                          }
                          className="px-2 py-1 rounded-lg bg-slate-900/90 border border-white/12 text-slate-300 w-24"
                        />
                      </td>
                      <td className="py-1.5 px-3 text-center">
                        <input
                          type="checkbox"
                          checked={Boolean(w.isRaw)}
                          onChange={(e) => updateWare(w.id, { isRaw: e.target.checked })}
                          className="accent-amber-400"
                        />
                      </td>
                      <td className="py-1.5 px-3 text-center">
                        <button
                          type="button"
                          aria-label={t('colDelete')}
                          onClick={() => deleteWare(w.id)}
                          className="text-slate-400 hover:text-rose-400 p-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'recipes' && (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 h-full">
              {/* Recipe List */}
              <div className="lg:col-span-5 rounded-2xl border border-white/10 bg-slate-950/65 overflow-y-auto max-h-[60vh] divide-y divide-white/8">
                {filteredRecipes.map((r) => {
                  const isSel = activeRecipe?.id === r.id;
                  return (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setSelectedRecipeId(r.id)}
                      className={`w-full text-left px-3.5 py-2.5 text-xs flex items-center justify-between transition cursor-pointer ${
                        isSel
                          ? 'bg-cyan-500/20 text-cyan-100'
                          : 'hover:bg-white/5 text-slate-300'
                      }`}
                    >
                      <div className="truncate pr-2">
                        <div className="font-semibold truncate">{recipeName(r)}</div>
                        <div className="text-[11px] text-slate-400">
                          {t('cycleLabel')} {r.cycleTime}s · {t('outputLabel')}{' '}
                          {r.outputAmount} · {t('routeLabel')}: {r.method}
                        </div>
                      </div>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/8 text-slate-300 shrink-0">
                        {r.outputWareId}
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Recipe Detail Editor */}
              <div className="lg:col-span-7 rounded-2xl border border-white/10 bg-slate-950/65 p-4 space-y-4 text-xs">
                {activeRecipe ? (
                  <>
                    <div className="flex items-center justify-between border-b border-white/10 pb-2.5">
                      <span className="font-bold text-sm text-white">
                        {t('editingRecipePrefix')}
                        {recipeName(activeRecipe)}
                      </span>
                      <GlassButton
                        size="sm"
                        material="tinted"
                        className="bg-rose-600/75 text-white"
                        icon={<Trash2 />}
                        iconPosition="start"
                        onClick={() => deleteRecipe(activeRecipe.id)}
                      >
                        {t('btnDeleteRecipe')}
                      </GlassButton>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="text-slate-300 block mb-1">
                          {t('moduleDisplayNameLabel')} [{lang}]
                        </label>
                        <input
                          type="text"
                          value={recipeName(activeRecipe)}
                          onChange={(e) =>
                            updateRecipe(activeRecipe.id, {
                              customNames: {
                                ...(activeRecipe.customNames ?? {}),
                                [lang]: e.target.value,
                              },
                            })
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-white/15 text-white"
                        />
                      </div>
                      <div>
                        <label className="text-slate-300 block mb-1">
                          {t('methodTagLabel')}
                        </label>
                        <input
                          type="text"
                          value={activeRecipe.method}
                          onChange={(e) =>
                            updateRecipe(activeRecipe.id, { method: e.target.value })
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-white/15 text-cyan-300"
                        />
                      </div>
                      <div>
                        <label className="text-slate-300 block mb-1">
                          {t('colOutputWare')}
                        </label>
                        <select
                          value={activeRecipe.outputWareId}
                          onChange={(e) =>
                            updateRecipe(activeRecipe.id, {
                              outputWareId: e.target.value,
                            })
                          }
                          className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-white/15 text-white"
                        >
                          {db.wares.map((w) => (
                            <option key={w.id} value={w.id}>
                              {wareName(w)} ({w.id})
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="text-slate-300 block mb-1">
                            {t('cycleSecLabel')}
                          </label>
                          <input
                            type="number"
                            min={1}
                            value={activeRecipe.cycleTime}
                            onChange={(e) =>
                              updateRecipe(activeRecipe.id, {
                                cycleTime: Math.max(1, Number(e.target.value) || 60),
                              })
                            }
                            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-white/15 text-amber-200 font-semibold"
                          />
                        </div>
                        <div>
                          <label className="text-slate-300 block mb-1">
                            {t('baseOutPerCycleLabel')}
                          </label>
                          <input
                            type="number"
                            min={1}
                            value={activeRecipe.outputAmount}
                            onChange={(e) =>
                              updateRecipe(activeRecipe.id, {
                                outputAmount: Math.max(1, Number(e.target.value) || 1),
                              })
                            }
                            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-white/15 text-emerald-300 font-semibold"
                          />
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="text-slate-300 block mb-1">
                            {t('maxWfPerModLabel')}
                          </label>
                          <input
                            type="number"
                            min={0}
                            value={activeRecipe.workforceMax}
                            onChange={(e) =>
                              updateRecipe(activeRecipe.id, {
                                workforceMax: Math.max(0, Number(e.target.value) || 0),
                              })
                            }
                            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-white/15 text-indigo-300"
                          />
                        </div>
                        <div>
                          <label className="text-slate-300 block mb-1">
                            {t('maxWfBonusPctLabel')}
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={500}
                            step={1}
                            value={Math.round(activeRecipe.workforceBonus * 100)}
                            onChange={(e) =>
                              updateRecipe(activeRecipe.id, {
                                workforceBonus:
                                  Math.max(0, Number(e.target.value) || 0) / 100,
                              })
                            }
                            className="w-full px-2.5 py-1.5 rounded-lg bg-slate-900 border border-white/15 text-indigo-300"
                          />
                        </div>
                      </div>
                      <div className="flex items-center pt-4">
                        <Switch
                          theme="dark"
                          color="#f59e0b"
                          size="sm"
                          checked={Boolean(activeRecipe.affectedBySunlight)}
                          onChange={(checked) =>
                            updateRecipe(activeRecipe.id, {
                              affectedBySunlight: checked,
                            })
                          }
                          label={t('sunlightAffectedLabel')}
                        />
                      </div>
                    </div>

                    {/* Recipe Inputs Editor */}
                    <div className="pt-3 border-t border-white/10 space-y-2.5">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-slate-100">
                          {t('recipeInputsTitle')}
                        </span>
                        <GlassButton
                          size="sm"
                          material="tinted"
                          className="bg-cyan-600/80 text-white"
                          icon={<Plus />}
                          iconPosition="start"
                          onClick={() =>
                            updateRecipe(activeRecipe.id, {
                              inputs: [
                                ...activeRecipe.inputs,
                                { wareId: db.wares[0]?.id ?? 'energycells', amount: 50 },
                              ],
                            })
                          }
                        >
                          {t('btnAddInputWare')}
                        </GlassButton>
                      </div>

                      {activeRecipe.inputs.length === 0 ? (
                        <div className="text-slate-400">{t('noInputWareMsg')}</div>
                      ) : (
                        <div className="space-y-1.5">
                          {activeRecipe.inputs.map((inp, idx) => (
                            <div key={idx} className="flex items-center gap-2">
                              <select
                                value={inp.wareId}
                                onChange={(e) => {
                                  const next = activeRecipe.inputs.map((item, i) =>
                                    i === idx ? { ...item, wareId: e.target.value } : item
                                  );
                                  updateRecipe(activeRecipe.id, { inputs: next });
                                }}
                                className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-white/15 text-slate-100"
                              >
                                {db.wares.map((w) => (
                                  <option key={w.id} value={w.id}>
                                    {wareName(w)} ({w.id})
                                  </option>
                                ))}
                              </select>
                              <input
                                type="number"
                                min={1}
                                value={inp.amount}
                                onChange={(e) => {
                                  const val = Math.max(1, Number(e.target.value) || 1);
                                  const next = activeRecipe.inputs.map((item, i) =>
                                    i === idx ? { ...item, amount: val } : item
                                  );
                                  updateRecipe(activeRecipe.id, { inputs: next });
                                }}
                                className="w-28 px-2.5 py-1.5 rounded-lg bg-slate-900 border border-white/15 text-amber-200 font-semibold"
                              />
                              <span className="text-slate-300">{t('perCycleUnit')}</span>
                              <button
                                type="button"
                                aria-label={t('colDelete')}
                                onClick={() => {
                                  const next = activeRecipe.inputs.filter(
                                    (_, i) => i !== idx
                                  );
                                  updateRecipe(activeRecipe.id, { inputs: next });
                                }}
                                className="text-slate-400 hover:text-rose-400 p-1 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </>
                ) : (
                  <div className="text-slate-400">{t('selectRecipePrompt')}</div>
                )}
              </div>
            </div>
          )}

          {tab === 'habitats' && (
            <div className="space-y-3">
              <div className="flex justify-end">
                <GlassButton
                  size="sm"
                  material="tinted"
                  className="bg-cyan-600 text-white"
                  icon={<Plus />}
                  iconPosition="start"
                  onClick={() => {
                    const defaultLabel = t('newHabitatDefault');
                    const newHab: HabitatProfile = {
                      id: `hab_custom_${Date.now().toString().slice(-4)}`,
                      fallbackName: defaultLabel,
                      customNames: { [lang]: defaultLabel },
                      largeModuleCapacity: 1000,
                      consumptions: [
                        { wareId: 'foodrations', amountPer1000PerHour: 1000 },
                        { wareId: 'medicalsupplies', amountPer1000PerHour: 675 },
                      ],
                    };
                    onUpdateDb((prev) => ({
                      ...prev,
                      habitats: [...prev.habitats, newHab],
                    }));
                  }}
                >
                  {t('btnAddHabitat')}
                </GlassButton>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {db.habitats.map((hab, hIdx) => (
                  <div
                    key={hab.id}
                    className="rounded-2xl border border-white/10 bg-slate-950/65 p-4 space-y-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <input
                        type="text"
                        value={habitatName(hab)}
                        onChange={(e) =>
                          onUpdateDb((prev) => ({
                            ...prev,
                            habitats: prev.habitats.map((item, i) =>
                              i === hIdx
                                ? {
                                    ...item,
                                    customNames: {
                                      ...(item.customNames ?? {}),
                                      [lang]: e.target.value,
                                    },
                                  }
                                : item
                            ),
                          }))
                        }
                        className="px-2.5 py-1 rounded-lg bg-slate-900 border border-white/15 text-white font-bold w-56"
                      />
                      <div className="flex items-center gap-2">
                        <span className="text-slate-300">{t('lHabCapLabel')}</span>
                        <input
                          type="number"
                          min={50}
                          value={hab.largeModuleCapacity}
                          onChange={(e) =>
                            onUpdateDb((prev) => ({
                              ...prev,
                              habitats: prev.habitats.map((item, i) =>
                                i === hIdx
                                  ? {
                                      ...item,
                                      largeModuleCapacity: Math.max(
                                        1,
                                        Number(e.target.value) || 1000
                                      ),
                                    }
                                  : item
                              ),
                            }))
                          }
                          className="w-20 px-2 py-1 rounded-lg bg-slate-900 border border-white/15 text-indigo-300"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <div className="text-slate-300">{t('per1000WfConsLabel')}</div>
                      {hab.consumptions.map((c, cIdx) => (
                        <div key={cIdx} className="flex items-center gap-2">
                          <select
                            value={c.wareId}
                            onChange={(e) =>
                              onUpdateDb((prev) => ({
                                ...prev,
                                habitats: prev.habitats.map((item, i) =>
                                  i === hIdx
                                    ? {
                                        ...item,
                                        consumptions: item.consumptions.map((cc, j) =>
                                          j === cIdx
                                            ? { ...cc, wareId: e.target.value }
                                            : cc
                                        ),
                                      }
                                    : item
                                ),
                              }))
                            }
                            className="flex-1 px-2 py-1 rounded-lg bg-slate-900 border border-white/15 text-slate-100"
                          >
                            {db.wares.map((w) => (
                              <option key={w.id} value={w.id}>
                                {wareName(w)}
                              </option>
                            ))}
                          </select>
                          <input
                            type="number"
                            min={0}
                            value={c.amountPer1000PerHour}
                            onChange={(e) =>
                              onUpdateDb((prev) => ({
                                ...prev,
                                habitats: prev.habitats.map((item, i) =>
                                  i === hIdx
                                    ? {
                                        ...item,
                                        consumptions: item.consumptions.map((cc, j) =>
                                          j === cIdx
                                            ? {
                                                ...cc,
                                                amountPer1000PerHour: Math.max(
                                                  0,
                                                  Number(e.target.value) || 0
                                                ),
                                              }
                                            : cc
                                        ),
                                      }
                                    : item
                                ),
                              }))
                            }
                            className="w-24 px-2 py-1 rounded-lg bg-slate-900 border border-white/15 text-cyan-300"
                          />
                          <span className="text-slate-300">/h</span>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {tab === 'storage' && (
            <div className="space-y-3">
              <div className="flex justify-end">
                <GlassButton
                  size="sm"
                  material="tinted"
                  className="bg-cyan-600 text-white"
                  icon={<Plus />}
                  iconPosition="start"
                  onClick={() => {
                    const defaultLabel = t('newStorageDefault');
                    const newSto: StorageModuleSpec = {
                      id: `sto_custom_${Date.now().toString().slice(-4)}`,
                      fallbackName: defaultLabel,
                      customNames: { [lang]: defaultLabel },
                      transport: 'container',
                      size: 'XL',
                      capacity: 5000000,
                    };
                    onUpdateDb((prev) => ({
                      ...prev,
                      storageModules: [...prev.storageModules, newSto],
                    }));
                  }}
                >
                  {t('btnAddStorageSpec')}
                </GlassButton>
              </div>

              <div className="overflow-x-auto rounded-2xl border border-white/10 bg-slate-950/65">
                <table className="w-full text-xs text-left">
                  <thead className="bg-slate-950/90 text-slate-400 border-b border-white/10">
                    <tr>
                      <th className="py-2.5 px-3">{t('colModuleName')}</th>
                      <th className="py-2.5 px-3">{t('colStorageType')}</th>
                      <th className="py-2.5 px-3">{t('colSizeClass')}</th>
                      <th className="py-2.5 px-3">{t('colSingleCap')}</th>
                      <th className="py-2.5 px-3 text-center">{t('colDelete')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/8">
                    {db.storageModules.map((s, idx) => (
                      <tr key={s.id} className="hover:bg-white/5">
                        <td className="py-1.5 px-3">
                          <input
                            type="text"
                            value={storageName(s)}
                            onChange={(e) =>
                              onUpdateDb((prev) => ({
                                ...prev,
                                storageModules: prev.storageModules.map((item, i) =>
                                  i === idx
                                    ? {
                                        ...item,
                                        customNames: {
                                          ...(item.customNames ?? {}),
                                          [lang]: e.target.value,
                                        },
                                      }
                                    : item
                                ),
                              }))
                            }
                            className="px-2 py-1 rounded-lg bg-slate-900 border border-white/12 text-white w-56"
                          />
                        </td>
                        <td className="py-1.5 px-3">
                          <select
                            value={s.transport}
                            onChange={(e) =>
                              onUpdateDb((prev) => ({
                                ...prev,
                                storageModules: prev.storageModules.map((item, i) =>
                                  i === idx
                                    ? {
                                        ...item,
                                        transport: e.target.value as TransportType,
                                      }
                                    : item
                                ),
                              }))
                            }
                            className="px-2 py-1 rounded-lg bg-slate-900 border border-white/12 text-slate-200"
                          >
                            <option value="container">
                              {transportName('container')}
                            </option>
                            <option value="solid">{transportName('solid')}</option>
                            <option value="liquid">{transportName('liquid')}</option>
                          </select>
                        </td>
                        <td className="py-1.5 px-3">
                          <select
                            value={s.size}
                            onChange={(e) =>
                              onUpdateDb((prev) => ({
                                ...prev,
                                storageModules: prev.storageModules.map((item, i) =>
                                  i === idx
                                    ? {
                                        ...item,
                                        size: e.target.value as StorageModuleSpec['size'],
                                      }
                                    : item
                                ),
                              }))
                            }
                            className="px-2 py-1 rounded-lg bg-slate-900 border border-white/12 text-slate-200"
                          >
                            <option value="S">S</option>
                            <option value="M">M</option>
                            <option value="L">L</option>
                            <option value="XL">XL</option>
                          </select>
                        </td>
                        <td className="py-1.5 px-3">
                          <input
                            type="number"
                            min={1000}
                            step={25000}
                            value={s.capacity}
                            onChange={(e) =>
                              onUpdateDb((prev) => ({
                                ...prev,
                                storageModules: prev.storageModules.map((item, i) =>
                                  i === idx
                                    ? {
                                        ...item,
                                        capacity: Math.max(
                                          100,
                                          Number(e.target.value) || 25000
                                        ),
                                      }
                                    : item
                                ),
                              }))
                            }
                            className="px-2 py-1 rounded-lg bg-slate-900 border border-white/12 text-cyan-300 font-semibold w-36"
                          />
                        </td>
                        <td className="py-1.5 px-3 text-center">
                          <button
                            type="button"
                            aria-label={t('colDelete')}
                            onClick={() =>
                              onUpdateDb((prev) => ({
                                ...prev,
                                storageModules: prev.storageModules.filter(
                                  (_, i) => i !== idx
                                ),
                              }))
                            }
                            className="text-slate-400 hover:text-rose-400 p-1 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </GlassDialogContent>
    </GlassDialog>
  );
};
