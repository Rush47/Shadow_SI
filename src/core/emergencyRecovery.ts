import type {
  EmergencyRecoveryState,
  EmergencyRescueScript,
} from '../types/systemState';
import { LUCY_VLLM_MODEL_ID, LUCY_VLLM_OPERATOR } from './lucyVllmEngine';

export function createDefaultEmergencyRecoveryState(): EmergencyRecoveryState {
  const scripts: EmergencyRescueScript[] = [
    {
      id: 'scr-lucy-takeover-01',
      code: 'SCR-LUCY-TAKEOVER-01',
      title: 'Awaryjne przejęcie infrastruktury statku Lucy_01 (Break-Glass)',
      category: 'TAKEOVER_INFRA',
      targetSystem: 'Reaktor, tarcze, napęd i podsystemy pokładowe Lucy_01',
      triggerCondition: 'Utrata sterowności lokalnej lub sytuacja awaryjna na orbicie',
      protocol: 'OpenSSH 9.8 Ed25519 + MCP/2.0 Break-Glass Override',
      scriptPreview:
        '#!/usr/bin/env bash\n' +
        '# Autoryzowane awaryjne przejęcie infrastruktury Lucy_01 (Operator: Mateusz Mitek)\n' +
        'ssh -i /etc/shadow-v6/operator_ed25519 root@lucy-01.leo.orbital \\\n' +
        '  "lucy-ctl override --authority linux-shadow-v6 --operator \'Mateusz Mitek\' --lock-subsystems reactor,shields,nav,sensors"\n' +
        'mcp-cli call lucy-01.internal.mesh:9443/failsafe/assume-control --verify-sig',
      status: 'ARMED',
      lastExecutedAt: null,
      executionCount: 0,
    },
    {
      id: 'scr-lucy-vllm-rescue-02',
      code: 'SCR-LUCY-VLLM-RESCUE-02',
      title: 'Ratunkowe przywrócenie klastra vLLM na Lucy_01',
      category: 'VLLM_RECOVERY',
      targetSystem: `Silnik API vLLM (${LUCY_VLLM_MODEL_ID} · :8000)`,
      triggerCondition: 'Przeciążenie pamięci lub utrata odpowiedzi lokalnego API vLLM',
      protocol: 'systemd-rescue + mlockall 256 GB RAM',
      scriptPreview:
        '#!/usr/bin/env bash\n' +
        '# Skrypt ratunkowy jedynego silnika API vLLM (PL/EN · Mateusz Mitek)\n' +
        'ssh root@lucy-01.leo.orbital "systemctl restart lucy01-vllm.service && vllm-pin --ram 256G --vram 64G --langs pl,en --operator \'Mateusz Mitek\'"\n' +
        'curl -sf http://lucy-01.leo.orbital:8000/v1/models | grep -q "Lucy01-Shadow-72B-Uncensored-PL-EN"',
      status: 'READY',
      lastExecutedAt: null,
      executionCount: 0,
    },
    {
      id: 'scr-lucy-tunnel-failover-03',
      code: 'SCR-LUCY-TUNNEL-FAILOVER-03',
      title: 'Zapasowy kanał ratunkowy SSH + MCP (Double-VPN Failover)',
      category: 'FAILSAFE_CHANNEL',
      targetSystem: 'Pojedynczy tunel Double-VPN 25.240.0.1 ↔ Lucy_01',
      triggerCondition: 'Zerwanie sesji tunelu lub tryb pełnej izolacji',
      protocol: 'WireGuard ChaCha20-Poly1305 + Mutual TLS 1.3',
      scriptPreview:
        '#!/usr/bin/env bash\n' +
        '# Odbudowa autoryzowanego kanału ratunkowego SSH+MCP (zero obcych węzłów)\n' +
        'wg-quick up wg-lucy01-failsafe && ip route replace 25.240.0.0/16 dev wg-lucy01-failsafe\n' +
        'mcp-bridge reconnect --target lucy-01.internal.mesh:9443 --deny-nodes echo-2809,omega-relay-07',
      status: 'READY',
      lastExecutedAt: null,
      executionCount: 0,
    },
    {
      id: 'scr-lucy-fleet-evac-04',
      code: 'SCR-LUCY-FLEET-EVAC-04',
      title: 'Mobilizacja ratunkowa floty Lucy_01 (8/8) i sieci sensorów',
      category: 'FLEET_EVAC',
      targetSystem: 'Pełna flota 8 jednostek + 4 pasma sensorów taktycznych SSH+MCP',
      triggerCondition: 'Zagrożenie w sektorze Sol-Terra lub anomalia na mapie taktycznej',
      protocol: 'MCP Tactical Fleet Broadcast + DEFCON_1',
      scriptPreview:
        '#!/usr/bin/env bash\n' +
        '# Alarm ratunkowy floty Lucy_01 (8/8) i pełny skan sensorów LIDAR/IR/Graw/RF\n' +
        'mcp-cli call lucy-01.internal.mesh:9443/fleet/mobilize --alert DEFCON_1 --units all-8\n' +
        'mcp-cli call lucy-01.internal.mesh:9443/tactical-sensors/sweep --bands all --priority critical',
      status: 'READY',
      lastExecutedAt: null,
      executionCount: 0,
    },
  ];

  return {
    overrideActive: false,
    controlAuthority: 'LOCAL_SHIP_NOMINAL',
    authorizedOperator: LUCY_VLLM_OPERATOR,
    failsafeChannelEndpoint: 'ssh+mcp://failsafe@lucy-01.leo.orbital:2222 (Autoryzowany Break-Glass)',
    cryptographicGuard: 'Ed25519 Hardware Key + Mutual TLS 1.3 + Audit Log (0 ukrytych backdoorów)',
    lastOverrideAt: null,
    lastExecutionReport: null,
    scripts,
  };
}

export function executeEmergencyRescueScript(
  recovery: EmergencyRecoveryState,
  scriptId: string,
  nowIso: string
): {
  nextRecovery: EmergencyRecoveryState;
  executedScript: EmergencyRescueScript | null;
  summary: string;
} {
  const target = recovery.scripts.find((s) => s.id === scriptId);
  if (!target) {
    return {
      nextRecovery: recovery,
      executedScript: null,
      summary: 'Nie znaleziono wskazanego skryptu ratunkowego.',
    };
  }

  const updatedScripts: EmergencyRescueScript[] = recovery.scripts.map((s) =>
    s.id === scriptId
      ? {
          ...s,
          status: 'EXECUTED',
          lastExecutedAt: nowIso,
          executionCount: s.executionCount + 1,
        }
      : s
  );

  const executedScript = updatedScripts.find((s) => s.id === scriptId) || null;
  const activatesOverride = target.category === 'TAKEOVER_INFRA' || recovery.overrideActive;
  const summary = `Wykonano procedurę ratunkową ${target.code} (${target.title}) — autoryzacja: ${recovery.authorizedOperator}.`;

  return {
    nextRecovery: {
      ...recovery,
      overrideActive: activatesOverride,
      controlAuthority: activatesOverride ? 'SYSTEM_LINUX_SHADOW_V6' : recovery.controlAuthority,
      lastOverrideAt: nowIso,
      lastExecutionReport: summary,
      scripts: updatedScripts,
    },
    executedScript,
    summary,
  };
}

export function deactivateEmergencyOverride(
  recovery: EmergencyRecoveryState,
  nowIso: string
): EmergencyRecoveryState {
  return {
    ...recovery,
    overrideActive: false,
    controlAuthority: 'LOCAL_SHIP_NOMINAL',
    lastExecutionReport: `Zakończono tryb awaryjnego przejęcia (${nowIso}) — przywrócono nadzór nominalny Lucy_01.`,
    scripts: recovery.scripts.map((s) => ({
      ...s,
      status: s.category === 'TAKEOVER_INFRA' ? 'ARMED' : 'READY',
    })),
  };
}
