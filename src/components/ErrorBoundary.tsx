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
    return {
      hasError: true,
      message: error?.message || 'অ্যাপ্লিকেশনে অপ্রত্যাশিত সমস্যা হয়েছে।',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-dvh vs-canvas flex items-center justify-center p-6">
          <div className="vs-glossy-card w-full max-w-md rounded-2xl p-6 space-y-4">
            <h1 className="text-lg font-bold text-slate-900">সমস্যা হয়েছে</h1>
            <p className="text-sm text-slate-600 break-words">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="vs-glossy-option-active w-full min-h-[44px] rounded-xl text-sm font-semibold"
            >
              অ্যাপ পুনরায় লোড করুন
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
