# Architektura Shadow SI v2.0.0

## Warstwy

- `server.ts` — HTTP API, stan aplikacji, synchronizacja i trwanie sesji.
- `src/App.tsx` — ekran główny i obsługa akcji operatora.
- `src/components/` — terminal, czat Nikoli, Unreal/Three viewport i panele systemowe.
- `src/core/` — logika domenowa, klasyfikacja komend, bazy stanu, bezpieczeństwo i zadania subagenta.
- `src/types/` — typy kontraktów stanu i API.
- `data/` — lokalny, zapisywany stan aplikacji.

## Główne przepływy

1. Interakcja UI trafia do `POST /api/chat`, `POST /api/linux/terminal` lub dedykowanego endpointu działania.
2. Serwer aktualizuje jeden obiekt `ShadowSiSystemState` (`EchoSpacetimeSystemState` pozostaje aliasem kompatybilności).
3. Stan jest zapisany atomowo w `data/shadow-si-state.json`.
4. UI pobiera odświeżony stan i renderuje terminal, czat i wizualizację.
5. Zadania Nikoli przechodzą przez `POST /api/nikola/tasks` i pozostają widoczne w historii.

## Oznaczenie danych

- Dane pochodzące z konfiguracji aplikacji muszą być oznaczane jako konfiguracyjne lub symulowane.
- Nie należy prezentować telemetrii aplikacji jako pomiaru realnego hosta bez implementacji źródła danych.
- Wynik `/root` to sukces tylko po rozpoznaniu i zastosowaniu odpowiedniej operacji aplikacji.
- Subagent Nikola posiada wbudowany most wykonawczy do wprowadzania zmian w projekcie w AI Studio (`CONNECTED_AI_STUDIO`). W przypadku konfiguracji zewnętrznej runnera opcjonalnie wykorzystywany jest `NIKOLA_AGENT_API_URL`.

## Integracje i mosty wykonawcze

- Unreal Engine: Pixel Streaming przez `UNREAL_PIXEL_STREAMING_URL` z fallbackiem Three.js.
- Subagent Nikola: dedykowany most wykonawczy do projektu w AI Studio (`AI_STUDIO_PROJECT_BRIDGE`) oraz opcjonalny zewnętrzny runtime przez `NIKOLA_AGENT_API_URL`.

