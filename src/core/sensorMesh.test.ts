import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createFullLucyFleetVessels,
  createDefaultSensorGrid,
  runSshMcpSensorSweep,
  getObjectsInPlanetSector,
  getObjectsByVessel,
  connectAllFleetVesselsSshMcp,
  disconnectAllFleetVesselsSshMcp,
  countConnectedSshMcpVessels,
  deployAutonomousAgentsOnConnectedShips,
  tickAutonomousAgentsOnShips,
  pauseAutonomousAgentsOnShips,
  countActiveAutonomousShips,
} from './sensorMesh';

test('createFullLucyFleetVessels provisions all 8 Lucy_01 fleet units with SSH+MCP links and zero echo-2809 or omega-relay-07', () => {
  const now = '2026-12-06T18:00:00.000Z';
  const vessels = createFullLucyFleetVessels(now);
  assert.equal(vessels.length, 8);
  assert.equal(countConnectedSshMcpVessels(vessels), 8);
  assert.equal(countActiveAutonomousShips(vessels), 8);
  assert.ok(vessels.some((v) => v.callsign === 'LUCY-01'));
  assert.ok(vessels.some((v) => v.callsign === 'HELIOS-SCOUT-02'));
  assert.ok(vessels.some((v) => v.callsign === 'TITAN-AEGIS-09'));
  assert.ok(vessels.some((v) => v.callsign === 'KUIPER-WATCH-11'));
  assert.equal(
    vessels.some(
      (v) =>
        v.callsign.toLowerCase().includes('echo-2809') ||
        v.callsign.toLowerCase().includes('omega-relay')
    ),
    false
  );
  for (const v of vessels) {
    assert.ok(v.sensorRangeAu > 0);
    assert.ok(v.activeSensorBands.length >= 2);
    assert.equal(v.sshMcpLink.status, 'CONNECTED_SSH_MCP');
    assert.ok(v.sshMcpLink.sshEndpoint.startsWith('ssh://root@'));
    assert.ok(v.sshMcpLink.mcpEndpoint.startsWith('mcp+tls://'));
    assert.equal(v.autonomousAgent?.deployed, true);
    assert.equal(v.autonomousAgent?.status, 'AUTONOMOUS_ACTIVE');
  }

  const ticked = tickAutonomousAgentsOnShips(vessels, '2026-12-06T18:00:15.000Z');
  assert.ok(ticked.every((v) => v.autonomousAgent?.cycleCount === 2));

  const paused = pauseAutonomousAgentsOnShips(ticked, '2026-12-06T18:01:00.000Z');
  assert.equal(countActiveAutonomousShips(paused), 0);

  const redeployed = deployAutonomousAgentsOnConnectedShips(paused, '2026-12-06T18:02:00.000Z');
  assert.equal(countActiveAutonomousShips(redeployed), 8);
  assert.ok(redeployed.every((v) => v.autonomousAgent?.cycleCount === 2));

  const disconnected = disconnectAllFleetVesselsSshMcp(vessels, '2026-12-06T18:05:00.000Z');
  assert.equal(countConnectedSshMcpVessels(disconnected), 0);
  assert.equal(countActiveAutonomousShips(disconnected), 0);

  const reconnected = connectAllFleetVesselsSshMcp(disconnected, '2026-12-06T18:06:00.000Z');
  assert.equal(countConnectedSshMcpVessels(reconnected), 8);
});

test('createDefaultSensorGrid tracks 10 in-range tactical objects over SSH+MCP and supports sector/vessel lookups', () => {
  const now = '2026-12-06T18:00:00.000Z';
  const grid = createDefaultSensorGrid(now);
  assert.equal(grid.bridgeStatus, 'CONNECTED_SSH_MCP');
  assert.equal(grid.totalDetectedObjects, 10);
  assert.equal(grid.objects.length, 10);
  assert.ok(grid.sshSensorChannel.includes('lucy-01'));
  assert.ok(grid.mcpSensorStream.includes('mcp+tls://'));

  const earthObjects = getObjectsInPlanetSector(grid, 'earth');
  assert.equal(earthObjects.length, 2);

  const lucyObjects = getObjectsByVessel(grid, 'vessel-lucy-01');
  assert.ok(lucyObjects.some((o) => o.callsign === 'ISS-ORBITA-01'));
});

test('runSshMcpSensorSweep increments sweep count when connected and pauses cleanly when disconnected', () => {
  const now = '2026-12-06T18:00:00.000Z';
  const vessels = createFullLucyFleetVessels(now);
  const grid = createDefaultSensorGrid(now);

  const swept = runSshMcpSensorSweep(grid, vessels, '2026-12-06T18:00:15.000Z', false);
  assert.equal(swept.sweepCount, 2);
  assert.equal(swept.bridgeStatus, 'CONNECTED_SSH_MCP');
  assert.equal(swept.lastSweepAt, '2026-12-06T18:00:15.000Z');

  const offline = runSshMcpSensorSweep(swept, vessels, '2026-12-06T18:00:30.000Z', true);
  assert.equal(offline.bridgeStatus, 'DISCONNECTED');
  assert.equal(offline.sweepCount, 2);
});
