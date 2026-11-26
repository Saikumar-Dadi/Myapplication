import React, { Component, ErrorInfo, ReactNode } from 'react';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  retryTick: number;
}

/**
 * Silent production ErrorBoundary:
 * Logs unexpected runtime exceptions cleanly and quietly re-mounts the tree
 * without rendering jarring crash walls or "Let's refresh this view" banners.
 */
export class ErrorBoundary extends Component<
  ErrorBoundaryProps,
  ErrorBoundaryState
> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, retryTick: 0 };
  }

  static getDerivedStateFromError(): Partial<ErrorBoundaryState> {
    return { hasError: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('[SankalpPrep ErrorBoundary] Recovered from render error:', {
      error,
      componentStack: info.componentStack,
    });
    window.setTimeout(() => {
      this.setState((prev) => ({
        hasError: false,
        retryTick: prev.retryTick + 1,
      }));
    }, 60);
  }

  render(): ReactNode {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
          <div className="w-full max-w-md space-y-3 animate-pulse">
            <div className="h-6 w-40 bg-slate-200 rounded-lg" />
            <div className="h-24 bg-white border border-slate-200 rounded-2xl" />
            <div className="h-24 bg-white border border-slate-200 rounded-2xl" />
          </div>
        </div>
      );
    }

    return (
      <React.Fragment key={this.state.retryTick}>
        {this.props.children}
      </React.Fragment>
    );
  }
}
