import { Component, type ErrorInfo, type ReactNode } from 'react';
import { RefreshCw } from 'lucide-react';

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
    let message = 'Ocorreu um erro inesperado. Tente recarregar a página.';
    try {
      const parsed = JSON.parse(error.message) as { error?: string; path?: string };
      if (parsed && parsed.error) {
        if (parsed.error.toLowerCase().includes('quota')) {
          message = 'O limite diário gratuito de uso do banco de dados foi atingido. Tente novamente amanhã.';
        } else if (parsed.error.toLowerCase().includes('permission')) {
          message = `Sem permissão para acessar ${parsed.path || 'os dados'}. Verifique se você está conectado à conta correta.`;
        } else {
          message = parsed.error;
        }
      }
    } catch {
      if (error.message && error.message.length < 180) {
        message = error.message;
      }
    }
    return { hasError: true, message };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('App ErrorBoundary caught:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-canvas flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-surface border border-line rounded-xl p-8 text-center">
            <h1 className="text-xl font-semibold text-ink">Algo interrompeu a tela</h1>
            <p className="mt-3 text-sm text-ink-muted leading-relaxed">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="mt-6 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-ink text-white text-sm font-medium hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Recarregar página</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
