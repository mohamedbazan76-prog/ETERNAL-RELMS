import React from 'react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, message: error.message || 'Unexpected runtime error' };
  }

  componentDidCatch(error: Error) {
    console.error('Eternal Realms ErrorBoundary caught:', error);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="fixed inset-0 flex items-center justify-center bg-[#0d1117] p-6 text-[#f0ece2]">
          <div className="w-full max-w-md rounded-2xl border border-[#b8914c]/40 bg-[#151b26] p-6">
            <h2 className="font-display text-xl font-bold text-[#f6d365]">
              Realm Interrupted
            </h2>
            <p className="mt-2 text-sm text-slate-300">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 w-full min-h-[44px] rounded-xl bg-[#b8914c] px-4 py-2 text-sm font-semibold text-[#0d1117] hover:bg-[#d4aa5a]"
            >
              Reconnect to Eldoria
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
