import React from 'react';

/**
 * ErrorBoundary — Catches JavaScript errors in child component tree.
 * Prevents entire app from crashing when a single component fails.
 */
export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null, errorInfo: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    this.setState({ errorInfo });
    console.error('[ErrorBoundary] Caught error:', error, errorInfo);
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null, errorInfo: null });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6">
          <div className="bg-white rounded-3xl shadow-xl border border-slate-200 p-10 max-w-lg w-full text-center">
            {/* Icon */}
            <div className="w-20 h-20 mx-auto mb-6 rounded-full bg-red-50 flex items-center justify-center">
              <i className="fas fa-exclamation-triangle text-red-400 text-3xl" />
            </div>

            {/* Title */}
            <h1 className="text-xl font-black text-slate-800 mb-2">
              Terjadi Kesalahan
            </h1>
            <p className="text-sm text-slate-500 mb-6">
              Komponen ini mengalami error. Silakan coba muat ulang atau kembali ke Dashboard.
            </p>

            {/* Error detail (collapsible) */}
            {this.state.error && (
              <details className="mb-6 text-left bg-slate-50 rounded-xl p-4 border">
                <summary className="text-[10px] font-bold text-slate-400 uppercase tracking-widest cursor-pointer hover:text-slate-600 transition">
                  Detail Error
                </summary>
                <pre className="mt-3 text-xs text-red-600 overflow-auto max-h-40 whitespace-pre-wrap font-mono">
                  {this.state.error.toString()}
                  {this.state.errorInfo?.componentStack && (
                    <span className="text-slate-400">
                      {this.state.errorInfo.componentStack}
                    </span>
                  )}
                </pre>
              </details>
            )}

            {/* Actions */}
            <div className="flex gap-3 justify-center">
              <button
                onClick={this.handleReset}
                className="bg-blue-600 text-white px-6 py-2.5 rounded-xl font-bold text-sm hover:bg-blue-700 transition active:scale-95"
              >
                <i className="fas fa-redo mr-2" />
                Coba Lagi
              </button>
              <button
                onClick={() => window.location.href = '/'}
                className="bg-slate-100 text-slate-700 px-6 py-2.5 rounded-xl font-bold text-sm hover:bg-slate-200 transition active:scale-95"
              >
                <i className="fas fa-home mr-2" />
                Dashboard
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
