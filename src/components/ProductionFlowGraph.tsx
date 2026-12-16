import React, { useEffect, useMemo } from 'react';
import {
  Background,
  Controls,
  Handle,
  MarkerType,
  MiniMap,
  Position,
  ReactFlow,
  useEdgesState,
  useNodesState,
  type Edge,
  type Node,
  type NodeProps,
} from '@xyflow/react';
import dagre from '@dagrejs/dagre';
import { Lock, LockOpen, Minus, Plus, RotateCcw, Users } from 'lucide-react';
import type {
  PlannerConfig,
  ProductionRecipe,
  SolvedModuleNode,
  SolvedWareFlow,
  SolverResult,
  X4Database,
} from '../types/x4';
import { formatNum, formatVolume, TRANSPORT_META } from '../utils/format';
import { useI18n } from '../i18n';

interface ProductionFlowGraphProps {
  db: X4Database;
  config: PlannerConfig;
  result: SolverResult;
  onToggleExternal: (wareId: string) => void;
  onOverrideModuleCount: (recipeId: string, newCount: number | undefined) => void;
  onSelectRecipeOverride: (wareId: string, recipeId: string) => void;
}

interface WareNodePayload extends Record<string, unknown> {
  kind: 'ware' | 'workforce';
  flow?: SolvedWareFlow;
  moduleNode?: SolvedModuleNode;
  candidateRecipes?: ProductionRecipe[];
  totalWorkers?: number;
  habitatsCount?: number;
  bufferHours: number;
  onToggleExternal: (wareId: string) => void;
  onOverrideModuleCount: (recipeId: string, newCount: number | undefined) => void;
  onSelectRecipeOverride: (wareId: string, recipeId: string) => void;
}

const WareCardNode: React.FC<NodeProps<Node<WareNodePayload>>> = ({ data }) => {
  const { t, wareName, wareSubName, recipeName, transportName } = useI18n();
  const modUnit = t('moduleUnit');
  const personUnit = t('personUnit');

  if (data.kind === 'workforce') {
    return (
      <div className="w-64 rounded-xl border-2 border-indigo-500/50 bg-slate-900/95 p-3 shadow-xl text-xs">
        <Handle type="target" position={Position.Left} className="!bg-indigo-400 !w-2.5 !h-2.5" />
        <div className="flex items-center gap-2 text-indigo-300 font-bold text-sm">
          <Users className="w-4 h-4" />
          {t('workforceZoneTitle')}
        </div>
        <div className="mt-2 space-y-1 text-slate-300">
          <div className="flex justify-between">
            <span className="text-slate-400">{t('totalActiveWorkers')}</span>
            <span className="font-semibold">
              {formatNum(data.totalWorkers ?? 0, 0)}
              {personUnit ? ` ${personUnit}` : ''}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">{t('largeHabitatsLabel')}</span>
            <span className="font-semibold text-indigo-300">
              {data.habitatsCount ?? 0}
              {modUnit ? ` ${modUnit}` : ''}
            </span>
          </div>
        </div>
      </div>
    );
  }

  const flow = data.flow!;
  const mod = data.moduleNode;
  const meta = TRANSPORT_META[flow.ware.transport];
  const trLabel = transportName(flow.ware.transport);
  const candidates = data.candidateRecipes ?? [];

  let borderStyle = 'border-slate-700/90';
  let roleBadge = {
    text: t('roleIntermediate'),
    cls: 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30',
  };

  if (flow.isBottleneck) {
    borderStyle = 'border-rose-500 shadow-rose-500/20';
    roleBadge = {
      text: t('roleBottleneck'),
      cls: 'bg-rose-500/20 text-rose-300 border-rose-500/40',
    };
  } else if (flow.isTarget) {
    borderStyle = 'border-emerald-500/70 shadow-emerald-500/10';
    roleBadge = {
      text: t('roleTarget'),
      cls: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
    };
  } else if (flow.isExternal) {
    borderStyle = 'border-amber-500/50';
    roleBadge = {
      text: flow.ware.isRaw ? t('roleRawMining') : t('roleExternalLocked'),
      cls: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    };
  }

  const canToggleExternal = !flow.ware.isRaw && candidates.length > 0 && !flow.isTarget;

  return (
    <div
      className={`w-72 rounded-xl border-2 ${borderStyle} bg-slate-900/95 p-3 shadow-lg text-xs transition`}
    >
      <Handle type="target" position={Position.Left} className="!bg-cyan-400 !w-2.5 !h-2.5" />
      <Handle type="source" position={Position.Right} className="!bg-emerald-400 !w-2.5 !h-2.5" />

      {/* Header */}
      <div className="flex items-start justify-between gap-1.5">
        <div className="min-w-0">
          <div className="font-bold text-sm text-slate-100 truncate">
            {wareName(flow.ware)}
          </div>
          <div className="text-[10px] text-slate-400 truncate">
            {wareSubName(flow.ware)}
          </div>
        </div>
        <div className="flex flex-col items-end gap-1 shrink-0">
          <span className={`text-[10px] px-1.5 py-0.5 rounded border ${roleBadge.cls}`}>
            {roleBadge.text}
          </span>
          <span className={`text-[10px] px-1.5 py-0.5 rounded border ${meta.badgeClass}`}>
            {trLabel} · {flow.ware.volume}m³
          </span>
        </div>
      </div>

      {/* Module Info (if produced on station) */}
      {mod ? (
        <div className="mt-2.5 pt-2 border-t border-slate-800 space-y-1.5">
          {candidates.length > 1 && (
            <select
              value={mod.recipe.id}
              onChange={(e) => data.onSelectRecipeOverride(flow.ware.id, e.target.value)}
              className="w-full px-1.5 py-1 rounded bg-slate-950 border border-slate-800 text-[11px] text-slate-200 nodrag"
            >
              {candidates.map((c) => (
                <option key={c.id} value={c.id}>
                  {recipeName(c)}
                </option>
              ))}
            </select>
          )}
          <div className="flex items-center justify-between">
            <span className="text-slate-400">{t('exactModulesNeeded')}</span>
            <span className="font-semibold text-cyan-300">
              {formatNum(mod.exactModules, 2)}
              {modUnit ? ` ${modUnit}` : ''}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-400">{t('builtModulesCount')}</span>
            <div className="flex items-center gap-1 nodrag">
              <button
                type="button"
                onClick={() =>
                  data.onOverrideModuleCount(
                    mod.recipe.id,
                    Math.max(0, mod.builtModules - 1)
                  )
                }
                className="p-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
              >
                <Minus className="w-3 h-3" />
              </button>
              <span
                className={`px-2 py-0.5 rounded font-bold ${
                  mod.isOverridden
                    ? 'bg-amber-500/20 text-amber-200 border border-amber-500/40'
                    : 'bg-slate-800 text-slate-100'
                }`}
              >
                {mod.builtModules}
                {modUnit ? ` ${modUnit}` : ''}
              </span>
              <button
                type="button"
                onClick={() =>
                  data.onOverrideModuleCount(mod.recipe.id, mod.builtModules + 1)
                }
                className="p-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
              </button>
              {mod.isOverridden && (
                <button
                  type="button"
                  onClick={() => data.onOverrideModuleCount(mod.recipe.id, undefined)}
                  title={t('resetAutoRoundTip')}
                  className="p-0.5 text-amber-400 hover:text-amber-200 cursor-pointer"
                >
                  <RotateCcw className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>
          <div className="flex items-center justify-between text-[11px]">
            <span className="text-slate-400">{t('builtTotalOutput')}</span>
            <span className="text-emerald-300 font-medium">
              {formatNum(mod.builtHourlyOutput, 0)} /h
            </span>
          </div>
        </div>
      ) : (
        <div className="mt-2.5 pt-2 border-t border-slate-800 space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-slate-400">{t('externalSupplyNeeded')}</span>
            <span className="font-semibold text-amber-300">
              {formatNum(
                flow.exactConsumedPerHour + flow.exactWorkforceConsumedPerHour,
                1
              )}{' '}
              /h
            </span>
          </div>
          {flow.supplyCapPerHour !== undefined && (
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-slate-400">{t('availableSupplyCap')}</span>
              <span className="text-slate-200">
                {formatNum(flow.supplyCapPerHour, 0)} /h (
                {formatNum((flow.supplyUtilization ?? 0) * 100, 1)}%)
              </span>
            </div>
          )}
        </div>
      )}

      {/* Storage Occupancy Footer */}
      <div className="mt-2 pt-2 border-t border-slate-800/80 flex items-center justify-between">
        <div>
          <span className="text-slate-400">
            {t('occupiedStorage')} ({data.bufferHours}h):{' '}
          </span>
          <span className={`font-semibold ${meta.textClass}`}>
            {formatVolume(flow.bufferVolumeM3)}
          </span>
        </div>
        {canToggleExternal && (
          <button
            type="button"
            onClick={() => data.onToggleExternal(flow.ware.id)}
            className="nodrag inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-[10px] text-slate-300 border border-slate-700 cursor-pointer"
            title={flow.isExternal ? t('switchSelfProdTip') : t('switchExternalTip')}
          >
            {flow.isExternal ? (
              <>
                <LockOpen className="w-2.5 h-2.5 text-emerald-400" />{' '}
                {t('switchSelfProd')}
              </>
            ) : (
              <>
                <Lock className="w-2.5 h-2.5 text-amber-400" /> {t('switchExternal')}
              </>
            )}
          </button>
        )}
      </div>
    </div>
  );
};

const nodeTypes = {
  x4Ware: WareCardNode,
};

export const ProductionFlowGraph: React.FC<ProductionFlowGraphProps> = ({
  db,
  config,
  result,
  onToggleExternal,
  onOverrideModuleCount,
  onSelectRecipeOverride,
}) => {
  const { t } = useI18n();

  const { layoutNodes, layoutEdges } = useMemo(() => {
    const g = new dagre.graphlib.Graph();
    g.setDefaultEdgeLabel(() => ({}));
    g.setGraph({ rankdir: 'LR', ranksep: 110, nodesep: 45, marginx: 30, marginy: 30 });

    const modByWare = new Map<string, SolvedModuleNode>(
      result.modules.map((m) => [m.outputWare.id, m])
    );

    const rawNodes: Node<WareNodePayload>[] = [];

    for (const flow of result.wareFlows) {
      const candidateRecipes = db.recipes.filter((r) => r.outputWareId === flow.ware.id);
      const nodeId = flow.ware.id;
      g.setNode(nodeId, { width: 295, height: 195 });
      rawNodes.push({
        id: nodeId,
        type: 'x4Ware',
        position: { x: 0, y: 0 },
        data: {
          kind: 'ware',
          flow,
          moduleNode: modByWare.get(nodeId),
          candidateRecipes,
          bufferHours: config.bufferHours,
          onToggleExternal,
          onOverrideModuleCount,
          onSelectRecipeOverride,
        },
      });
    }

    const hasWfEdges = result.edges.some((e) => e.targetWareId === '__workforce__');
    if (hasWfEdges) {
      g.setNode('__workforce__', { width: 265, height: 120 });
      rawNodes.push({
        id: '__workforce__',
        type: 'x4Ware',
        position: { x: 0, y: 0 },
        data: {
          kind: 'workforce',
          totalWorkers: result.totalWorkersBuilt,
          habitatsCount: result.largeHabitatsRequired,
          bufferHours: config.bufferHours,
          onToggleExternal,
          onOverrideModuleCount,
          onSelectRecipeOverride,
        },
      });
    }

    const rawEdges: Edge[] = [];
    const nodeIds = new Set(rawNodes.map((n) => n.id));

    for (const edge of result.edges) {
      if (!nodeIds.has(edge.sourceWareId) || !nodeIds.has(edge.targetWareId)) continue;
      g.setEdge(edge.sourceWareId, edge.targetWareId);
      const rateShown = config.useRoundedModulesForStorage
        ? edge.builtRatePerHour
        : edge.exactRatePerHour;

      const isBottleneck = edge.isBottleneckPath;
      const isWf = edge.targetWareId === '__workforce__';

      rawEdges.push({
        id: edge.id,
        source: edge.sourceWareId,
        target: edge.targetWareId,
        animated: true,
        label: `${formatNum(rateShown, 0)}/h (${formatVolume(edge.volumePerHourM3)}/h)`,
        labelStyle: {
          fill: '#000000',
          fontSize: 11,
          fontWeight: 600,
        },
        labelBgStyle: {
          fill: '#ffffff',
          fillOpacity: 0.95,
        },
        labelBgPadding: [6, 3],
        labelBgBorderRadius: 6,
        style: {
          stroke: isBottleneck ? '#f43f5e' : isWf ? '#818cf8' : '#22d3ee',
          strokeWidth: isBottleneck ? 2.6 : 1.8,
        },
        markerEnd: {
          type: MarkerType.ArrowClosed,
          color: isBottleneck ? '#f43f5e' : isWf ? '#818cf8' : '#22d3ee',
        },
      });
    }

    dagre.layout(g);

    const positionedNodes = rawNodes.map((node) => {
      const pos = g.node(node.id);
      const w = node.id === '__workforce__' ? 265 : 295;
      const h = node.id === '__workforce__' ? 120 : 195;
      return {
        ...node,
        position: {
          x: (pos?.x ?? 0) - w / 2,
          y: (pos?.y ?? 0) - h / 2,
        },
      };
    });

    return { layoutNodes: positionedNodes, layoutEdges: rawEdges };
  }, [
    db.recipes,
    config.bufferHours,
    config.useRoundedModulesForStorage,
    result,
    onToggleExternal,
    onOverrideModuleCount,
    onSelectRecipeOverride,
  ]);

  const [nodes, setNodes, onNodesChange] = useNodesState(layoutNodes);
  const [edges, setEdges, onEdgesChange] = useEdgesState(layoutEdges);

  useEffect(() => {
    setNodes(layoutNodes);
    setEdges(layoutEdges);
  }, [layoutNodes, layoutEdges, setNodes, setEdges]);

  if (result.wareFlows.length === 0) {
    return (
      <div className="h-[580px] rounded-xl border border-slate-800 bg-slate-900/60 flex items-center justify-center text-sm text-slate-400">
        {t('emptyGraphPrompt')}
      </div>
    );
  }

  return (
    <div className="h-full min-h-[540px] flex-1 w-full rounded-2xl border border-white/10 bg-slate-950/75 overflow-hidden relative">
      <ReactFlow
        nodes={nodes}
        edges={edges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        nodeTypes={nodeTypes}
        fitView
        fitViewOptions={{ padding: 0.16 }}
        minZoom={0.2}
        maxZoom={1.6}
      >
        <Background color="#1e293b" gap={22} />
        <Controls className="!bg-slate-900 !border-slate-700 !text-slate-200 [&>button]:!bg-slate-900 [&>button]:!border-slate-700 [&>button]:!fill-slate-200 hover:[&>button]:!bg-slate-800" />
        <MiniMap
          nodeColor={(n) => {
            const payload = n.data as WareNodePayload | undefined;
            if (payload?.kind === 'workforce') return '#6366f1';
            if (payload?.flow?.isBottleneck) return '#f43f5e';
            if (payload?.flow?.isTarget) return '#10b981';
            if (payload?.flow?.isExternal) return '#f59e0b';
            return '#06b6d4';
          }}
          maskColor="rgba(2, 6, 23, 0.78)"
          className="!bg-slate-900/90 !border-slate-800 rounded-lg"
        />
      </ReactFlow>
    </div>
  );
};
