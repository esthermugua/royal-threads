import { Component, type ErrorInfo, type ReactNode } from 'react';

interface Props {
  children: ReactNode;
}

interface State {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): State {
    let readable = 'We encountered an unexpected issue while loading Premier Collection.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string };
      if (parsed && parsed.error) {
        readable = 'Unable to complete this storefront request right now. Please refresh or try again shortly.';
      }
    } catch {
      if (error.message && error.message.length < 180) {
        readable = error.message;
      }
    }
    return { hasError: true, message: readable };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Application ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#080808] text-white flex items-center justify-center px-6">
          <div className="max-w-md w-full border border-white/15 bg-[#101010] p-10 text-center">
            <h1 className="font-editorial text-3xl text-white mb-4">
              Momentary Interruption
            </h1>
            <p className="text-sm text-[#AAAAAA] leading-relaxed mb-8">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-7 py-3 bg-[#D8B66D] text-[#080808] text-xs font-semibold tracking-[0.14em] uppercase hover:bg-[#E5C98B] transition-colors"
            >
              Reload Storefront
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
