import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class AppErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, message: '' };

  static getDerivedStateFromError(error: Error): State {
    return {
      hasError: true,
      message: error?.message || 'Nieoczekiwany błąd interfejsu Shadow SI v2.0.0.',
    };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Shadow SI v2.0.0 UI error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex h-full w-full items-center justify-center bg-[#080a0f] p-6 text-slate-100">
          <div className="max-w-md rounded-lg border border-rose-500/30 bg-[#0f131d] p-6 space-y-3">
            <h1 className="font-display text-lg font-semibold text-white">
              Awaria widoku Shadow SI v2.0.0
            </h1>
            <p className="font-mono text-xs text-rose-200 break-words">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-semibold text-[#080a0f] hover:bg-amber-400"
            >
              Uruchom ponownie interfejs
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
