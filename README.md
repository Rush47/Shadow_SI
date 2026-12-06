# Shadow SI v2.0.0

Shadow SI v2.0.0 to lokalna aplikacja systemowa z terminalem, czatem Nikoli, widokiem stanu 3D i subagentem do zlecania zmian w repozytorium.

Obecna implementacja rozdziela:

- rzeczywiste operacje aplikacji i zapis stanu,
- dane konfiguracyjne i symulowane,
- opcjonalny Unreal Engine Pixel Streaming,
- fallback Three.js,
- opcjonalny zewnętrzny runtime subagenta Nikoli.

## Uruchomienie

```bash
npm install
npm run dev
```

Aplikacja działa pod adresem `http://localhost:3000`.

## Komendy

```bash
npm install
npm run dev
npm run lint
npm test
npm run build
npm run check
npm audit --omit=dev
```

## Health-check

- `GET /api/health` — status procesu.
- `GET /api/ready` — gotowość stanu, runtime Nikoli i Unreal Pixel Streaming.
- `GET /api/state` — pełny stan aplikacji.

## Dokumentacja

- [Architektura](./docs/ARCHITECTURE.md)
- [API](./docs/API.md)
- [Konfiguracja](./docs/CONFIGURATION.md)

## Subagent Nikola

W czacie operator może wysłać wiadomość do Nikoli albo użyć przycisku **Zleć zmiany kodu**. Zadania i ich statusy są zapisywane w stanie aplikacji (`nikolaAgent`), widoczne w historii czatu i dostępne przez `GET /api/nikola/tasks`. `POST /api/nikola/tasks` tworzy zadanie, pokazuje status „Nikola wprowadza zmiany” i deleguje je do skonfigurowanego runtime sesji.

Aplikacja nie zawiera lokalnego API `create_session` ani nie uruchamia subagentów z poziomu serwera. Aby umożliwić rzeczywistą pracę w repozytorium, ustaw po stronie procesu serwera `NIKOLA_AGENT_API_URL` na zaufany endpoint mostu sesji. Most przyjmuje `POST` z polami `taskId`, `agentName: "Nikola"`, `prompt` i `workspace`; powinien utworzyć sesję agenta z uprawnieniami do pracy w podanym workspace, poczekać na jej zakończenie i zwrócić `{ "status": "SUCCEEDED", "sessionId": "...", "result": "..." }` albo `{ "status": "BLOCKED", "sessionId": "...", "error": "..." }`. Bez tego runtime zadanie jest jawnie oznaczane jako zablokowane — aplikacja nie udaje, że zmieniła kod. Historia zakończonych zadań pozostaje widoczna, a zadania przerwane restartem serwera są oznaczane jako zablokowane.
