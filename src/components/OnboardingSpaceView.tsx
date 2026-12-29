import { useState, type FormEvent } from 'react';
import { ArrowRight, LogOut, Plus, UserPlus } from 'lucide-react';
import {
  DEFAULT_PARTNER1_COLOR,
  DEFAULT_PARTNER2_COLOR,
  PARTNER_COLOR_PALETTE,
  SCHEMA_LIMITS,
} from '../lib/validation';

interface OnboardingSpaceViewProps {
  defaultUserName: string;
  onCreateSpace: (input: {
    name: string;
    partner1Name: string;
    partner2Name: string;
    partner1WeeklyGoalHours: number;
    partner2WeeklyGoalHours: number;
    partner1Color: string;
    partner2Color: string;
  }) => Promise<void>;
  onJoinSpace: (code: string) => Promise<string | null>;
  onSignOut: () => Promise<void>;
}

export function OnboardingSpaceView({
  defaultUserName,
  onCreateSpace,
  onJoinSpace,
  onSignOut,
}: OnboardingSpaceViewProps) {
  const [mode, setMode] = useState<'create' | 'join'>('create');
  const [spaceName, setSpaceName] = useState('duck');
  const [partner1Name, setPartner1Name] = useState(
    defaultUserName.split(' ')[0]?.slice(0, SCHEMA_LIMITS.PARTNER_NAME_MAX) || 'Vitor'
  );
  const [partner2Name, setPartner2Name] = useState('Namorada');
  const [partner1Color, setPartner1Color] = useState<string>(DEFAULT_PARTNER1_COLOR);
  const [partner2Color, setPartner2Color] = useState<string>(DEFAULT_PARTNER2_COLOR);
  const [goal1, setGoal1] = useState('12');
  const [goal2, setGoal2] = useState('12');
  const [inviteCode, setInviteCode] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!partner1Name.trim() || !partner2Name.trim()) {
      setError('Preencha o nome dos dois para começar.');
      return;
    }
    setSubmitting(true);
    try {
      await onCreateSpace({
        name: spaceName.trim() || 'duck',
        partner1Name: partner1Name.trim(),
        partner2Name: partner2Name.trim(),
        partner1WeeklyGoalHours: Number(goal1) || 12,
        partner2WeeklyGoalHours: Number(goal2) || 12,
        partner1Color,
        partner2Color,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível criar o espaço.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleJoin(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (inviteCode.trim().length < 6) {
      setError('Digite o código de convite compartilhado pelo seu par.');
      return;
    }
    setSubmitting(true);
    try {
      const errMsg = await onJoinSpace(inviteCode);
      if (errMsg) setError(errMsg);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao entrar no espaço.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-canvas flex flex-col">
      <header className="w-full max-w-[1200px] mx-auto px-6 h-16 flex items-center justify-between border-b border-line">
        <span className="font-display text-lg font-bold text-ink whitespace-nowrap">
          duck
        </span>
        <button
          type="button"
          onClick={onSignOut}
          className="inline-flex items-center gap-2 text-sm text-ink-muted hover:text-ink transition-colors cursor-pointer"
        >
          <LogOut className="w-4 h-4" />
          <span>Sair</span>
        </button>
      </header>

      <main className="flex-1 w-full max-w-xl mx-auto px-6 py-12 md:py-16">
        <h1 className="font-display text-2xl md:text-3xl font-bold text-ink tracking-tight">
          Configure o espaço de vocês
        </h1>
        <p className="mt-2 text-sm md:text-base text-ink-muted">
          Crie um espaço novo (você já poderá acompanhar os dois imediatamente) ou entre com o código enviado pelo seu par.
        </p>

        <div className="mt-6 flex items-center gap-1 p-1 bg-surface-muted rounded-lg border border-line">
          <button
            type="button"
            onClick={() => {
              setMode('create');
              setError(null);
            }}
            className={`flex-1 inline-flex items-center justify-center gap-2 py-2 px-3 rounded-md text-sm font-medium transition-colors cursor-pointer ${
              mode === 'create'
                ? 'bg-surface text-ink shadow-xs'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            <Plus className="w-4 h-4" />
            <span>Criar novo espaço</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('join');
              setError(null);
            }}
            className={`flex-1 inline-flex items-center justify-center gap-2 py-2 px-3 rounded-md text-sm font-medium transition-colors cursor-pointer ${
              mode === 'join'
                ? 'bg-surface text-ink shadow-xs'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            <UserPlus className="w-4 h-4" />
            <span>Tenho um código</span>
          </button>
        </div>

        <div className="mt-6 bg-surface border border-line rounded-xl p-6 md:p-8">
          {mode === 'create' ? (
            <form onSubmit={handleCreate} className="space-y-5">
              <div>
                <label htmlFor="space-name" className="block text-sm font-medium text-ink mb-1.5">
                  Nome do espaço
                </label>
                <input
                  id="space-name"
                  type="text"
                  maxLength={SCHEMA_LIMITS.SPACE_NAME_MAX}
                  value={spaceName}
                  onChange={(e) => setSpaceName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-line bg-canvas text-ink text-sm focus:bg-surface focus:border-partner1 transition-colors"
                  placeholder="Ex.: duck"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="p1-name" className="block text-sm font-medium text-partner1 mb-1.5">
                    Seu nome
                  </label>
                  <input
                    id="p1-name"
                    type="text"
                    required
                    maxLength={SCHEMA_LIMITS.PARTNER_NAME_MAX}
                    value={partner1Name}
                    onChange={(e) => setPartner1Name(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-line bg-canvas text-ink text-sm focus:bg-surface focus:border-partner1 transition-colors"
                    placeholder="Seu nome"
                  />
                </div>
                <div>
                  <label htmlFor="p1-goal" className="block text-sm font-medium text-ink mb-1.5">
                    Meta semanal (horas)
                  </label>
                  <input
                    id="p1-goal"
                    type="number"
                    min={1}
                    max={100}
                    step={1}
                    value={goal1}
                    onChange={(e) => setGoal1(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-line bg-canvas text-ink text-sm font-mono tabular-nums focus:bg-surface focus:border-partner1 transition-colors"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="p2-name" className="block text-sm font-medium text-partner2 mb-1.5">
                    Nome dela / do par
                  </label>
                  <input
                    id="p2-name"
                    type="text"
                    required
                    maxLength={SCHEMA_LIMITS.PARTNER_NAME_MAX}
                    value={partner2Name}
                    onChange={(e) => setPartner2Name(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-line bg-canvas text-ink text-sm focus:bg-surface focus:border-partner2 transition-colors"
                    placeholder="Nome da namorada"
                  />
                </div>
                <div>
                  <label htmlFor="p2-goal" className="block text-sm font-medium text-ink mb-1.5">
                    Meta semanal (horas)
                  </label>
                  <input
                    id="p2-goal"
                    type="number"
                    min={1}
                    max={100}
                    step={1}
                    value={goal2}
                    onChange={(e) => setGoal2(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-line bg-canvas text-ink text-sm font-mono tabular-nums focus:bg-surface focus:border-partner2 transition-colors"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <span className="block text-xs font-medium text-ink-muted mb-2">
                    Cor de {partner1Name || 'Par 1'}
                  </span>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {PARTNER_COLOR_PALETTE.slice(0, 6).map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => setPartner1Color(hex)}
                        aria-label={`Cor ${hex} para ${partner1Name || 'Par 1'}`}
                        className={`w-6 h-6 rounded-full cursor-pointer ${
                          partner1Color.toUpperCase() === hex.toUpperCase()
                            ? 'ring-2 ring-offset-2 ring-ink'
                            : 'hover:scale-105'
                        }`}
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                    <input
                      type="color"
                      value={partner1Color}
                      onChange={(e) => setPartner1Color(e.target.value.toUpperCase())}
                      aria-label="Cor personalizada do participante 1"
                      className="w-6 h-6 rounded-full border border-line cursor-pointer bg-transparent"
                    />
                  </div>
                </div>
                <div>
                  <span className="block text-xs font-medium text-ink-muted mb-2">
                    Cor de {partner2Name || 'Par 2'}
                  </span>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {PARTNER_COLOR_PALETTE.slice(0, 6).map((hex) => (
                      <button
                        key={hex}
                        type="button"
                        onClick={() => setPartner2Color(hex)}
                        aria-label={`Cor ${hex} para ${partner2Name || 'Par 2'}`}
                        className={`w-6 h-6 rounded-full cursor-pointer ${
                          partner2Color.toUpperCase() === hex.toUpperCase()
                            ? 'ring-2 ring-offset-2 ring-ink'
                            : 'hover:scale-105'
                        }`}
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                    <input
                      type="color"
                      value={partner2Color}
                      onChange={(e) => setPartner2Color(e.target.value.toUpperCase())}
                      aria-label="Cor personalizada do participante 2"
                      className="w-6 h-6 rounded-full border border-line cursor-pointer bg-transparent"
                    />
                  </div>
                </div>
              </div>

              {error && (
                <p role="alert" className="text-sm text-red-700 font-medium">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 py-3 px-5 rounded-lg bg-ink text-white text-sm font-medium hover:bg-zinc-800 transition-colors disabled:opacity-60 cursor-pointer min-h-[44px]"
              >
                <span>{submitting ? 'Criando espaço...' : 'Começar a acompanhar'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          ) : (
            <form onSubmit={handleJoin} className="space-y-5">
              <div>
                <label htmlFor="invite-code" className="block text-sm font-medium text-ink mb-1.5">
                  Código de convite
                </label>
                <input
                  id="invite-code"
                  type="text"
                  required
                  maxLength={12}
                  value={inviteCode}
                  onChange={(e) => setInviteCode(e.target.value.toUpperCase())}
                  className="w-full px-3.5 py-3 rounded-lg border border-line bg-canvas text-ink text-base font-mono tracking-widest uppercase focus:bg-surface focus:border-partner1 transition-colors"
                  placeholder="EX.: AB12CD34"
                />
                <p className="mt-2 text-xs text-ink-subtle">
                  Peça para quem criou o espaço abrir &ldquo;Configurar&rdquo; e copiar o código de 8 caracteres.
                </p>
              </div>

              {error && (
                <p role="alert" className="text-sm text-red-700 font-medium">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 py-3 px-5 rounded-lg bg-partner1 text-white text-sm font-medium hover:bg-[#691c29] transition-colors disabled:opacity-60 cursor-pointer min-h-[44px]"
              >
                <span>{submitting ? 'Conectando...' : 'Entrar no espaço compartilhado'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          )}
        </div>
      </main>
    </div>
  );
}
