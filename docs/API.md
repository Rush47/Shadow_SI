# API Shadow SI

## Stan i zdrowie

- `GET /api/state` — pełny stan aplikacji.
- `GET /api/security/audit` — audyt zakresu źródeł aplikacji.
- `GET /api/unreal/status` — status skonfigurowanego Pixel Streaming.

## Operacje systemowe

- `POST /api/system/sync` — globalna synchronizacja stanu.
- `POST /api/system/disconnect-all` — stan pełnej izolacji aplikacji.
- `POST /api/system/factory-reset` — przywrócenie stanu domyślnego.
- `POST /api/network/isolation` — tryb izolacji sieciowej.
- `POST /api/raid/mirror` — stan/konfiguracja RAID-10.
- `POST /api/si/migrate` — migracja baz Shadow SI.

## Czat i terminal

- `POST /api/chat` — wiadomość do Nikoli.
- `POST /api/linux/terminal` — komenda systemowa lub dyrektywa `/root`.
- `POST /api/chat/clear` — czyszczenie historii czatu.

## Subagent Nikola

- `GET /api/nikola/tasks` — stan mostu i historia zadań subagenta.
- `POST /api/nikola/tasks` — tworzy zadanie subagenta, wykonuje analizę i zmiany w projekcie w AI Studio lub deleguje do opcjonalnego zewnętrznego runtime.

Zadania wykonywane w środowisku AI Studio raportują status `SUCCEEDED` i rejestrują wprowadzone modyfikacje w historii sesji subagenta.

