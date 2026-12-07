import React from 'react';
import type { ShadowSiMigrationState, SiDatabaseSource } from '../types/systemState';

interface ShadowSiPanelProps {
  shadowSi: ShadowSiMigrationState;
  vllmModelId: string;
  vllmRamGb: number;
  vllmVramGb: number;
  vllmThroughputTokSec: number;
  authorizedOperator: string;
  allDisconnected: boolean;
  isFleetOnlyMode: boolean;
  busy: boolean;
  onMigrateSi: () => void;
  onProcureModule: (moduleId: string) => void;
}

function getDbStatusMeta(status: SiDatabaseSource['status']): {
  label: string;
  cls: string;
} {
  if (status === 'OFFLINE') {
    return { label: 'OFFLINE', cls: 'text-rose-400' };
  }
  if (status === 'ISOLATED_LOCAL') {
    return { label: 'IZOLOWANA FLOTA · STAN APLIKACJI', cls: 'text-amber-300' };
  }
  if (status === 'MIGRATED_RAG') {
    return { label: 'ZINDEKSOWANA · RAG 4K', cls: 'text-cyan-300' };
  }
  return { label: 'ZSYNCHRONIZOWANO STAN APLIKACJI', cls: 'text-emerald-400' };
}

export const ShadowSiPanel: React.FC<ShadowSiPanelProps> = ({
  shadowSi,
  vllmModelId,
  vllmRamGb,
  vllmVramGb,
  vllmThroughputTokSec,
  authorizedOperator,
  allDisconnected,
  isFleetOnlyMode,
  busy,
  onMigrateSi,
  onProcureModule,
}) => {
  const isOffline = shadowSi.migrationStatus === 'OFFLINE' || allDisconnected;
  const availableModules = shadowSi.procurements.filter((m) => m.status === 'AVAILABLE');
  const acquiredCount = shadowSi.procurements.length - availableModules.length;

  return (
    <div className="lg:col-span-12 flex flex-col gap-6">
      <div className="bg-[#0f131d] border border-slate-800 rounded-xl p-6 flex flex-col gap-6">
        {/* Header Bar */}
        <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 border-b border-slate-800 pb-4">
          <div className="space-y-1">
            <h1 className="text-lg font-bold text-slate-100">
              {shadowSi.edition} · {shadowSi.codename}
            </h1>
            <p className="text-xs font-mono text-slate-400 tabular-nums">
              Model na Lucy_01: <span className="text-cyan-300">{vllmModelId}</span> · Lojalność:{' '}
              <span className="text-emerald-400">{authorizedOperator} (PL/EN)</span> · Cykl:{' '}
              <span className="text-sky-300">#{shadowSi.cyclesCompleted}</span>
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {availableModules.length > 0 && (
              <button
                type="button"
                disabled={busy}
                onClick={() => onProcureModule('ALL')}
                className="px-3.5 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-slate-950 font-semibold font-mono text-xs transition-colors whitespace-nowrap cursor-pointer"
              >
                {busy ? 'Przetwarzanie...' : `Zakup i wdróż wszystkie zasoby (${availableModules.length})`}
              </button>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={onMigrateSi}
              className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 font-semibold font-mono text-xs transition-colors whitespace-nowrap cursor-pointer"
            >
              {busy ? 'Migracja...' : 'Przeprowadź migrację baz do SI v3.0.0'}
            </button>
          </div>
        </div>

        {/* KPI Row */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 font-mono tabular-nums">
          <div className="bg-[#141a28] border border-slate-800 rounded-xl p-4">
            <div className="text-xs text-slate-400">Indeks Rozumowania SI</div>
            <div
              data-testid="si-reasoning-kpi"
              className={`text-xl font-bold mt-1 ${
                isOffline ? 'text-rose-400' : 'text-emerald-400'
              }`}
            >
              {isOffline ? 'OFFLINE' : `${shadowSi.reasoningIndexPct}% APEX`}
            </div>
            <div className="text-[11px] text-slate-400 mt-1">
              {shadowSi.modelArchitecture}
            </div>
          </div>

          <div className="bg-[#141a28] border border-slate-800 rounded-xl p-4">
            <div className="text-xs text-slate-400">Okno Pamięci i Graf Wiedzy</div>
            <div
              data-testid="si-context-kpi"
              className="text-xl font-bold mt-1 text-cyan-400"
            >
              {(shadowSi.ragContextTokens / 1048576).toFixed(1)}M tok · {(shadowSi.knowledgeGraphNodes / 1000000).toFixed(1)}M
            </div>
            <div className="text-[11px] text-slate-400 mt-1">
              Węzły RAG z baz PostgreSQL + VectorDB
            </div>
          </div>

          <div className="bg-[#141a28] border border-slate-800 rounded-xl p-4">
            <div className="text-xs text-slate-400">Moc Klastra Lucy_01 vLLM</div>
            <div
              data-testid="si-throughput-kpi"
              className="text-xl font-bold mt-1 text-sky-400"
            >
              {isOffline ? '0 tok/s' : `${vllmThroughputTokSec} tok/s`}
            </div>
            <div className="text-[11px] text-slate-400 mt-1">
              {vllmRamGb} GB RAM + {vllmVramGb} GB HBM3e VRAM
            </div>
          </div>

          <div className="bg-[#141a28] border border-slate-800 rounded-xl p-4">
            <div className="text-xs text-slate-400">Zasoby i Budżet Floty</div>
            <div
              data-testid="si-budget-kpi"
              className={`text-xl font-bold mt-1 ${
                isFleetOnlyMode ? 'text-amber-300' : 'text-emerald-300'
              }`}
            >
              {shadowSi.budgetCreditsRemaining.toLocaleString()} cr
            </div>
            <div className="text-[11px] text-slate-400 mt-1">
              {acquiredCount}/{shadowSi.procurements.length} modułów wdrożonych · 0 zewn. API
            </div>
          </div>
        </div>

        {/* Two Columns: Migrated Databases + Acquirable Compute/Corpus Modules */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left: 4 Integrated Databases */}
          <div className="lg:col-span-6 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-sm text-slate-100">
                Zmigrowane i zindeksowane bazy danych ({shadowSi.databases.length}/4)
              </h2>
              <span className="font-mono text-[11px] text-slate-400">
                Zero wycieków poza obwód floty
              </span>
            </div>

            <div className="flex flex-col gap-3">
              {shadowSi.databases.map((db) => {
                const statusMeta = getDbStatusMeta(db.status);
                return (
                  <div
                    key={db.id}
                    className="bg-[#141a28] border border-slate-800 rounded-xl p-4 flex flex-col gap-2"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold text-slate-100">{db.name}</div>
                        <div className="font-mono text-[11px] text-cyan-300 mt-0.5">{db.engine}</div>
                      </div>
                      <span className={`font-mono text-[11px] font-bold ${statusMeta.cls}`}>
                        {statusMeta.label}
                      </span>
                    </div>

                    <p className="text-[11px] text-slate-300 leading-relaxed">{db.roleSummary}</p>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800/80 font-mono text-[11px] text-slate-400 tabular-nums">
                      <span>Wolumen: <strong className="text-slate-200">{db.recordsIndexed}</strong></span>
                      <span>
                        Wektory: <strong className="text-sky-300">{db.vectorDimensions}D</strong> ·{' '}
                        <strong className="text-emerald-300">{db.latencyMs} ms</strong>
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right: Acquire / Upgrade Local Fleet Compute & Corpus Packs */}
          <div className="lg:col-span-6 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="font-bold text-sm text-slate-100">
                Zakup i wdrożenie modułów wspomagających SI
              </h2>
              <span className="font-mono text-[11px] text-amber-300">
                Zamknięta alokacja Lucy_01
              </span>
            </div>

            <div className="flex flex-col gap-3">
              {shadowSi.procurements.map((mod) => {
                const isAcquired = mod.status === 'ACQUIRED_DEPLOYED';
                return (
                  <div
                    key={mod.id}
                    className={`rounded-xl border p-4 flex flex-col gap-2 ${
                      isAcquired
                        ? 'bg-[#101c22] border-emerald-500/40'
                        : 'bg-[#141a28] border-slate-700/90'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 font-mono text-xs">
                          <span className="font-bold text-cyan-300">{mod.code}</span>
                          <span className="text-amber-300 tabular-nums">
                            {mod.costCredits.toLocaleString()} cr
                          </span>
                        </div>
                        <div className="text-xs font-semibold text-slate-100 mt-0.5">
                          {mod.title}
                        </div>
                      </div>

                      {isAcquired ? (
                        <span className="px-2.5 py-1 rounded-md bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 font-mono text-[11px] font-semibold shrink-0">
                          WDROŻONO
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={busy || shadowSi.budgetCreditsRemaining < mod.costCredits}
                          onClick={() => onProcureModule(mod.id)}
                          className="px-3 py-1.5 rounded-md bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-slate-950 font-mono text-[11px] font-bold shrink-0 cursor-pointer transition-colors"
                        >
                          Zakup i wdróż
                        </button>
                      )}
                    </div>

                    <p className="text-[11px] text-slate-300 leading-relaxed">{mod.gainSummary}</p>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
