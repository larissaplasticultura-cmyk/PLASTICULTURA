import React from 'react';
import { AlertTriangle, RefreshCw } from 'lucide-react';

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
      message: error?.message || 'Erro inesperado ao processar operação.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('App ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      let friendlyMessage =
        'Ocorreu uma falha inesperada na interface ou na sincronização em nuvem.';
      if (this.state.message.includes('Missing or insufficient permissions')) {
        friendlyMessage =
          'Permissão insuficiente no Firebase Firestore. Verifique se você está conectado com uma conta Google autorizada pela Administradora.';
      }

      return (
        <div className="min-h-screen bg-[#FAF6F8] flex items-center justify-center p-6 text-[#1E120D]">
          <div className="max-w-lg w-full bg-white rounded-2xl border border-[#F0E4EB] p-6 shadow-xl space-y-4">
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-rose-100 text-rose-700 shrink-0">
                <AlertTriangle className="w-6 h-6" />
              </div>
              <div>
                <h2 className="text-base font-extrabold text-[#1E120D]">
                  Algo precisou ser interrompido
                </h2>
                <p className="text-xs text-[#1E120D]/70 mt-1 leading-relaxed">
                  {friendlyMessage}
                </p>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-[#FAF6F8] border border-[#F0E4EB] text-[11px] font-mono text-[#1E120D]/70 break-all max-h-36 overflow-y-auto">
              {this.state.message}
            </div>

            <button
              type="button"
              onClick={() => window.location.reload()}
              className="w-full min-h-[44px] rounded-xl bg-[#8E1057] hover:bg-[#750D48] text-white text-xs font-bold flex items-center justify-center gap-2"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Recarregar Sistema</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
