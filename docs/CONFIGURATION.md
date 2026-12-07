# Konfiguracja

## Zmienne środowiskowe

- `UNREAL_PIXEL_STREAMING_URL` — adres serwera Unreal Engine Pixel Streaming.
- `NIKOLA_AGENT_API_URL` — zaufany endpoint, który tworzy i wykonuje sesję subagenta.
- `LUCY_VLLM_URL` — opcjonalny endpoint modelu OpenAI-compatible.
- `LUCY_VLLM_API_KEY` — opcjonalny klucz dla upstream modelu.

## Bezpieczne wartości domyślne

W środowisku AI Studio subagent Nikola domyślnie korzysta ze zintegrowanego mostu (`AI_STUDIO_PROJECT_BRIDGE`) oraz klucza `GEMINI_API_KEY` (jeśli dostępny), wprowadzając i weryfikując zadania bezpośrednio w projekcie. Zewnętrzny runner `NIKOLA_AGENT_API_URL` jest opcjonalny.

Bez działającego Pixel Streaming UI automatycznie używa lokalnego fallbacku Three.js.

Sekrety nie powinny mieć prefiksu `VITE_`, ponieważ zmienne tego prefiksu mogą być publicznie dostępne w przeglądarce.
