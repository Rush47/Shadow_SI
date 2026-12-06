import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createDefaultEmergencyRecoveryState,
  executeEmergencyRescueScript,
  deactivateEmergencyOverride,
} from './emergencyRecovery';

test('createDefaultEmergencyRecoveryState provides 4 signed rescue procedures bound to Mateusz Mitek', () => {
  const rec = createDefaultEmergencyRecoveryState();
  assert.equal(rec.overrideActive, false);
  assert.equal(rec.authorizedOperator, 'Mateusz Mitek');
  assert.equal(rec.scripts.length, 4);
  assert.ok(rec.scripts.some((s) => s.code === 'SCR-LUCY-TAKEOVER-01'));
  assert.ok(rec.scripts.some((s) => s.code === 'SCR-LUCY-VLLM-RESCUE-02'));
  assert.ok(rec.scripts.some((s) => s.code === 'SCR-LUCY-TUNNEL-FAILOVER-03'));
  assert.ok(rec.scripts.some((s) => s.code === 'SCR-LUCY-FLEET-EVAC-04'));
});

test('executeEmergencyRescueScript activates SYSTEM_LINUX_SHADOW_V6 authority on takeover and can return to nominal', () => {
  const base = createDefaultEmergencyRecoveryState();
  const { nextRecovery, executedScript, summary } = executeEmergencyRescueScript(
    base,
    'scr-lucy-takeover-01',
    '2026-12-06T18:10:00.000Z'
  );
  assert.ok(executedScript);
  assert.equal(executedScript.status, 'EXECUTED');
  assert.equal(executedScript.executionCount, 1);
  assert.equal(nextRecovery.overrideActive, true);
  assert.equal(nextRecovery.controlAuthority, 'SYSTEM_LINUX_SHADOW_V6');
  assert.match(summary, /SCR-LUCY-TAKEOVER-01/);

  const nominal = deactivateEmergencyOverride(nextRecovery, '2026-12-06T18:12:00.000Z');
  assert.equal(nominal.overrideActive, false);
  assert.equal(nominal.controlAuthority, 'LOCAL_SHIP_NOMINAL');
});
