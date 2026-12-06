import test from 'node:test';
import assert from 'node:assert/strict';
import { createFullLucyFleetVessels } from './sensorMesh';
import {
  acquireSiProcurementModule,
  createDefaultShadowSiState,
  getSiComputeMetrics,
  runShadowSiMigration,
  syncShadowSiIsolation,
} from './shadowSiMigration';

test('createDefaultShadowSiState builds Linux Shadow SI v2.0.0 with all 4 databases and initial procurements', () => {
  const now = '2026-12-06T18:36:00.000Z';
  const vessels = createFullLucyFleetVessels(now);
  const si = createDefaultShadowSiState(vessels, 10, now, true);

  assert.equal(si.edition, 'Linux Shadow SI v2.0.0');
  assert.equal(si.codename, 'SPACETIME_POINT_SINGULARITY_OMNIPRESENT');
  assert.equal(si.migrationStatus, 'DEPLOYED_APEX_SI');
  assert.equal(si.databases.length, 4);
  assert.equal(si.procurements.length, 4);
  assert.equal(si.ragContextTokens, 2097152);
  assert.equal(si.reasoningIndexPct, 99.4);
  assert.equal(si.databases[0].status, 'ISOLATED_LOCAL');
});

test('acquireSiProcurementModule acquires additional compute/solver packs and boosts reasoning metrics', () => {
  const now = '2026-12-06T18:36:00.000Z';
  const vessels = createFullLucyFleetVessels(now);
  const base = createDefaultShadowSiState(vessels, 10, now, true);

  const { nextSi, acquiredTitles } = acquireSiProcurementModule(base, 'ALL', now);
  assert.equal(acquiredTitles.length, 2);
  assert.equal(nextSi.reasoningIndexPct, 99.9);
  assert.equal(nextSi.budgetCreditsRemaining, 12700 - 1800 - 2400);
  const compute = getSiComputeMetrics(nextSi);
  assert.equal(compute.vllmThroughputTokSec, 1280);
  assert.equal(compute.vramGb, 192);
});

test('runShadowSiMigration and syncShadowSiIsolation increment cycles and respect disconnect mode', () => {
  const now = '2026-12-06T18:37:00.000Z';
  const vessels = createFullLucyFleetVessels(now);
  const base = createDefaultShadowSiState(vessels, 10, now, false);

  const migrated = runShadowSiMigration(base, vessels, 10, now, true, false);
  assert.equal(migrated.cyclesCompleted, 2);
  assert.equal(migrated.databases[0].status, 'ISOLATED_LOCAL');

  const offline = syncShadowSiIsolation(migrated, vessels, 10, true, false, now);
  assert.equal(offline.migrationStatus, 'OFFLINE');
  assert.ok(offline.databases.every((db) => db.status === 'OFFLINE'));
});
