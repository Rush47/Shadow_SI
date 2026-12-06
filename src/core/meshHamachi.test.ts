import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeMeshLinkCount,
  createDefaultMeshHamachiState,
  redeployMeshHamachiInfrastructure,
  setMeshTopology,
  syncMeshWithIsolationMode,
  toggleHamachiVersion,
} from './meshHamachi';
import { createFullLucyFleetVessels } from './sensorMesh';

test('createDefaultMeshHamachiState provisions all 4 Hamachi/Mesh versions across all 12 connected infrastructure nodes', () => {
  const now = '2026-12-06T18:22:00.000Z';
  const vessels = createFullLucyFleetVessels(now);
  const mesh = createDefaultMeshHamachiState(vessels, now, true);

  assert.equal(mesh.status, 'FLEET_ISOLATED_MESH');
  assert.equal(mesh.totalPeers, 12);
  assert.equal(mesh.onlinePeers, 12);
  assert.equal(mesh.activeMeshLinks, 66); // 12*11/2 full mesh links
  assert.equal(mesh.versionProfiles.length, 4);
  assert.ok(mesh.versionProfiles.every((p) => p.enabled && p.compatiblePeers === 12));
  assert.ok(mesh.peers.every((p) => p.hamachiV1Ip.startsWith('5.240.0.')));
  assert.ok(mesh.peers.every((p) => p.hamachiV2Ip.startsWith('25.240.0.')));
  assert.ok(mesh.peers.every((p) => p.hamachiV3Ipv6.startsWith('2620:9b::240:')));
  assert.ok(mesh.peers.every((p) => p.meshOverlayIp.startsWith('10.240.0.')));
  assert.ok(mesh.peers.every((p) => p.status === 'ISOLATED_FLEET_MESH'));
});

test('setMeshTopology recalculates mesh links for FULL_MESH, HUB_AND_SPOKE, and GATEWAY_BRIDGE', () => {
  const now = '2026-12-06T18:22:00.000Z';
  const vessels = createFullLucyFleetVessels(now);
  const mesh = createDefaultMeshHamachiState(vessels, now, false);

  assert.equal(computeMeshLinkCount(12, 'FULL_MESH'), 66);
  assert.equal(computeMeshLinkCount(12, 'HUB_AND_SPOKE'), 11);
  assert.equal(computeMeshLinkCount(12, 'GATEWAY_BRIDGE'), 21);

  const hubSpoke = setMeshTopology(mesh, 'HUB_AND_SPOKE', '2026-12-06T18:23:00.000Z');
  assert.equal(hubSpoke.topology, 'HUB_AND_SPOKE');
  assert.equal(hubSpoke.activeMeshLinks, 11);

  const gateway = setMeshTopology(hubSpoke, 'GATEWAY_BRIDGE', '2026-12-06T18:24:00.000Z');
  assert.equal(gateway.topology, 'GATEWAY_BRIDGE');
  assert.equal(gateway.activeMeshLinks, 21);
});

test('toggleHamachiVersion toggles protocol layers while keeping at least one active, and syncs with isolation mode', () => {
  const now = '2026-12-06T18:22:00.000Z';
  const vessels = createFullLucyFleetVessels(now);
  let mesh = createDefaultMeshHamachiState(vessels, now, false);

  mesh = toggleHamachiVersion(mesh, 'HAMACHI_1X_LEGACY_UDP', false, now);
  assert.equal(
    mesh.versionProfiles.find((p) => p.version === 'HAMACHI_1X_LEGACY_UDP')?.enabled,
    false
  );
  assert.equal(mesh.peers[0].activeVersions.length, 3);

  // Disable 2 more, then try to disable the final remaining version -> must stay enabled
  mesh = toggleHamachiVersion(mesh, 'HAMACHI_2X_MESH_TUNNEL', false, now);
  mesh = toggleHamachiVersion(mesh, 'HAMACHI_3X_GATEWAY_HUB', false, now);
  mesh = toggleHamachiVersion(mesh, 'SHADOW_MESH_V6_P2P', false, now);
  assert.equal(
    mesh.versionProfiles.find((p) => p.version === 'SHADOW_MESH_V6_P2P')?.enabled,
    true
  );

  const offlineMesh = syncMeshWithIsolationMode(mesh, vessels, 'OFFLINE_EXTERNAL_CUT', false, now);
  assert.equal(offlineMesh.status, 'OFFLINE');
  assert.equal(offlineMesh.onlinePeers, 0);
  assert.equal(offlineMesh.activeMeshLinks, 0);

  const redeployed = redeployMeshHamachiInfrastructure(offlineMesh, vessels, now, true);
  assert.equal(redeployed.status, 'FLEET_ISOLATED_MESH');
  assert.equal(redeployed.onlinePeers, 12);
  assert.equal(redeployed.syncCycles, 2);
});
