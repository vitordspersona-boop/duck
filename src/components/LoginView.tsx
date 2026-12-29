import { useState } from 'react';
import { BookOpen, Clock, Users } from 'lucide-react';

interface LoginViewProps {
  onSignIn: () => Promise<void>;
  loading: boolean;
  error: string | null;
}

export function LoginView({ onSignIn, loading, error }: LoginViewProps) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div className="min-h-screen bg-canvas flex flex-col">
      <header className="w-full max-w-[1200px] mx-auto px-6 md:px-10 h-16 flex items-center justify-between gap-8 border-b border-line">
        <span className="font-display text-lg font-bold tracking-tight text-ink whitespace-nowrap shrink-0">
          duck
        </span>
        <span className="hidden sm:inline text-sm text-ink-muted whitespace-nowrap shrink-0">
          Rotina compartilhada
        </span>
        <button
          type="button"
          onClick={onSignIn}
          disabled={loading}
          className="px-4 py-2 rounded-lg bg-partner1 text-white text-sm font-medium hover:bg-[#691c29] transition-colors disabled:opacity-60 cursor-pointer whitespace-nowrap shrink-0"
        >
          {loading ? 'Entrando...' : 'Entrar'}
        </button>
      </header>

      <main className="flex-1 w-full max-w-[1200px] mx-auto px-6 md:px-10 py-10 md:py-16 flex items-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          {/* Left editorial copy & primary action */}
          <div className="lg:col-span-7 flex flex-col justify-between py-2">
            <div>
              <p className="text-sm font-medium text-partner1">
                Estudo a dois · Tempo real
              </p>
              <h1 className="mt-4 font-display font-bold text-ink tracking-tight leading-[1.08] text-[clamp(2.25rem,4.4vw,3.5rem)] max-w-xl">
                Estudem juntos, acompanhem cada hora.
              </h1>
              <p className="mt-5 text-base md:text-lg text-ink-muted leading-relaxed max-w-lg">
                Cadastrem as matérias de vocês dois, liguem o cronômetro ou registrem sessões e vejam a evolução semanal lado a lado no mesmo lugar.
              </p>

              <div className="mt-8 flex flex-col sm:flex-row sm:items-center gap-4">
                <button
                  type="button"
                  onClick={onSignIn}
                  disabled={loading}
                  className="inline-flex items-center justify-center gap-3 px-6 py-3.5 rounded-lg bg-ink text-white text-sm font-medium hover:bg-zinc-800 transition-colors disabled:opacity-60 cursor-pointer min-h-[44px]"
                >
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#EA4335"
                      d="M12 10.2v3.9h5.5c-.2 1.3-1.6 3.9-5.5 3.9-3.3 0-6-2.7-6-6s2.7-6 6-6c1.9 0 3.2.8 3.9 1.5l2.7-2.6C16.9 3.3 14.7 2.4 12 2.4 6.7 2.4 2.4 6.7 2.4 12s4.3 9.6 9.6 9.6c5.5 0 9.2-3.9 9.2-9.4 0-.6-.1-1.1-.2-1.6H12z"
                    />
                  </svg>
                  <span className="whitespace-nowrap">
                    {loading ? 'Conectando conta...' : 'Entrar com Google'}
                  </span>
                </button>
                <span className="text-xs text-ink-subtle">
                  Cada um entra com sua própria conta e sincroniza o mesmo espaço.
                </span>
              </div>

              {error && (
                <p role="alert" className="mt-4 text-sm text-red-700 font-medium">
                  {error}
                </p>
              )}
            </div>

            <div className="mt-12 pt-8 border-t border-line grid grid-cols-1 sm:grid-cols-3 gap-6">
              <div>
                <div className="flex items-center gap-2 text-ink font-medium text-sm">
                  <BookOpen className="w-4 h-4 text-partner1 shrink-0" />
                  <span>Matérias organizadas</span>
                </div>
                <p className="mt-1.5 text-sm text-ink-muted leading-relaxed">
                  Disciplinas individuais ou em comum, com metas semanais claras.
                </p>
              </div>
              <div>
                <div className="flex items-center gap-2 text-ink font-medium text-sm">
                  <Clock className="w-4 h-4 text-partner2 shrink-0" />
                  <span>Cronômetro ao vivo</span>
                </div>
                <p className="mt-1.5 text-sm text-ink-muted leading-relaxed">
                  Modo livre ou Pomodoro para ambos, visível em tempo real.
                </p>
              </div>
              <div>
                <div className="flex items-center gap-2 text-ink font-medium text-sm">
                  <Users className="w-4 h-4 text-ink shrink-0" />
                  <span>Comparativo semanal</span>
                </div>
                <p className="mt-1.5 text-sm text-ink-muted leading-relaxed">
                  Acompanhem horas, sequência de dias e histórico completo juntos.
                </p>
              </div>
            </div>
          </div>

          {/* Right couple photo frame */}
          <div className="lg:col-span-5 relative min-h-[380px] lg:min-h-[520px] rounded-xl overflow-hidden border border-line bg-surface-muted">
            {!imgFailed ? (
              <img
                src="/assets/aistudio/image_065eb158.png"
                alt="Foto do casal no espaço compartilhado de estudos"
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="w-full h-full object-cover object-[center_28%] lg:absolute lg:inset-0"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center bg-gradient-to-br from-partner1-soft via-surface-muted to-partner2-soft">
                <Users className="w-10 h-10 text-partner1 mb-3" />
                <p className="font-display font-semibold text-ink">Espaço de Estudos do Casal</p>
              </div>
            )}
            <div className="absolute inset-x-0 bottom-0 h-32 bg-gradient-to-t from-black/75 via-black/35 to-transparent pointer-events-none" />
            <div className="absolute inset-x-0 bottom-0 p-5 text-white">
              <p className="text-sm font-medium leading-snug">
                Constância é mais leve quando vocês acompanham juntos.
              </p>
              <p className="mt-1 text-xs text-white/80">
                Sincronização automática · Celular e computador
              </p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
