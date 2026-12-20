import React from 'react';
import { ContextMenuProvider } from './modules/contextMenu';
import { SwUpdateBanner } from './modules/pwa/SwUpdateBanner';
import { InkdeskWorkspace } from './modules/shell/InkdeskWorkspace';

interface ErrorBoundaryState {
  error: Error | null;
}

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { error };
  }

  override render() {
    if (this.state.error) {
      return (
        <div className="flex min-h-[100dvh] w-full items-center justify-center bg-[#E8ECF2] p-6 text-[#17233F]">
          <div className="max-w-lg rounded-xl border border-[#C22F2F]/40 bg-white p-6 shadow-lg">
            <h1 className="text-base font-semibold">Inkdesk failed to load</h1>
            <p className="mt-2 break-words text-sm text-[#52607A]">
              {this.state.error.message || 'An unexpected error occurred while starting the app.'}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-4 rounded-lg bg-[#2253C8] px-4 py-2 text-sm font-medium text-white hover:opacity-90"
            >
              Reload app
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function App() {
  return (
    <AppErrorBoundary>
      <ContextMenuProvider defaultAreaId="writing-panel">
        <InkdeskWorkspace />
      </ContextMenuProvider>
      <SwUpdateBanner />
    </AppErrorBoundary>
  );
}
