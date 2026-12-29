import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Eye,
  Trash2,
  XCircle,
} from 'lucide-react';
import type {
  GuardaMunicipalData,
  PartnerKey,
  Simulado,
  SimuladoAttempt,
  StudySpace,
  Subject,
} from '../lib/types';
import {
  ALTERNATIVE_LETTERS,
  scoreSimuladoAttempt,
  type ScoredSimuladoBreakdown,
} from '../lib/examData';
import {
  DEFAULT_PARTNER1_COLOR,
  DEFAULT_PARTNER2_COLOR,
  formatDateKeyLabel,
  formatSecondsClock,
  getTodayDateKey,
  resolvePartnerColor,
} from '../lib/validation';

interface SimuladosTabProps {
  space: StudySpace;
  examData: GuardaMunicipalData | null;
  examLoading: boolean;
  examError: string | null;
  subjects: Subject[];
  attempts: SimuladoAttempt[];
  autoOpenSimulado?: { id: number; partnerKey: PartnerKey } | null;
  onClearAutoOpen?: () => void;
  onSaveAttempt: (input: {
    simuladoId: number;
    partnerKey: PartnerKey;
    totalCorrect: number;
    totalQuestions: number;
    weightedScore: number;
    maxWeightedScore: number;
    passedMinimums: boolean;
    especificosCorrect: number;
    portuguesCorrect: number;
    logicaCorrect: number;
    informaticaCorrect: number;
    itaitingaCorrect: number;
    durationSeconds: number;
    dateKey: string;
    answers: number[];
  }) => Promise<SimuladoAttempt | void>;
  onDeleteAttempt: (attemptId: string) => Promise<void>;
  onLogStudyTime: (input: {
    subjectId: string;
    subjectName: string;
    partnerKey: PartnerKey;
    durationMinutes: number;
    dateKey: string;
    notes: string;
  }) => Promise<void>;
}

type ReviewFilter = 'all' | 'wrong' | 'blank' | 'correct';

export function SimuladosTab({
  space,
  examData,
  examLoading,
  examError,
  subjects,
  attempts,
  autoOpenSimulado,
  onClearAutoOpen,
  onSaveAttempt,
  onDeleteAttempt,
  onLogStudyTime,
}: SimuladosTabProps) {
  const [selectedPartner, setSelectedPartner] = useState<PartnerKey>('partner1');

  // Exam runner state
  const [activeSimulado, setActiveSimulado] = useState<Simulado | null>(null);
  const [runnerPartner, setRunnerPartner] = useState<PartnerKey>('partner1');
  const [answers, setAnswers] = useState<number[]>([]);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [startedAtMs, setStartedAtMs] = useState<number>(0);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [confirmFinish, setConfirmFinish] = useState(false);
  const [confirmExit, setConfirmExit] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Review state
  const [reviewContext, setReviewContext] = useState<{
    simulado: Simulado;
    partnerKey: PartnerKey;
    answers: number[];
    durationSeconds: number;
    dateKey: string;
    breakdown: ScoredSimuladoBreakdown;
    loggedTime: boolean;
  } | null>(null);
  const [reviewFilter, setReviewFilter] = useState<ReviewFilter>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  // Handle auto-open from ScheduleTab
  useEffect(() => {
    if (!autoOpenSimulado || !examData) return;
    const found = examData.simulados.find((s) => s.id === autoOpenSimulado.id);
    if (found) {
      startSimulado(found, autoOpenSimulado.partnerKey);
    }
    onClearAutoOpen?.();
  }, [autoOpenSimulado, examData]);

  // Live timer during exam
  useEffect(() => {
    if (!activeSimulado) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [activeSimulado]);

  function startSimulado(sim: Simulado, partnerKey: PartnerKey) {
    setReviewContext(null);
    setActiveSimulado(sim);
    setRunnerPartner(partnerKey);
    setAnswers(new Array(sim.questoes.length).fill(-1));
    setCurrentIdx(0);
    const now = Date.now();
    setStartedAtMs(now);
    setNowMs(now);
    setConfirmFinish(false);
    setConfirmExit(false);
  }

  function openSavedAttemptReview(attempt: SimuladoAttempt) {
    if (!examData) return;
    const sim = examData.simulados.find((s) => s.id === attempt.simuladoId);
    if (!sim) return;
    const breakdown = scoreSimuladoAttempt(sim, examData.materias, attempt.answers);
    setActiveSimulado(null);
    setReviewFilter('all');
    setReviewContext({
      simulado: sim,
      partnerKey: attempt.partnerKey,
      answers: attempt.answers,
      durationSeconds: attempt.durationSeconds,
      dateKey: attempt.dateKey,
      breakdown,
      loggedTime: true,
    });
  }

  async function finishExam() {
    if (!activeSimulado || !examData) return;
    setSubmitting(true);
    try {
      const elapsedSeconds = Math.max(1, Math.floor((Date.now() - startedAtMs) / 1000));
      const breakdown = scoreSimuladoAttempt(activeSimulado, examData.materias, answers);
      const dateKey = getTodayDateKey();

      await onSaveAttempt({
        simuladoId: activeSimulado.id,
        partnerKey: runnerPartner,
        totalCorrect: breakdown.totalCorrect,
        totalQuestions: breakdown.totalQuestions,
        weightedScore: breakdown.weightedScore,
        maxWeightedScore: breakdown.maxWeightedScore,
        passedMinimums: breakdown.passedMinimums,
        especificosCorrect: breakdown.especificosCorrect,
        portuguesCorrect: breakdown.portuguesCorrect,
        logicaCorrect: breakdown.logicaCorrect,
        informaticaCorrect: breakdown.informaticaCorrect,
        itaitingaCorrect: breakdown.itaitingaCorrect,
        durationSeconds: elapsedSeconds,
        dateKey,
        answers: [...answers],
      });

      setReviewFilter('all');
      setReviewContext({
        simulado: activeSimulado,
        partnerKey: runnerPartner,
        answers: [...answers],
        durationSeconds: elapsedSeconds,
        dateKey,
        breakdown,
        loggedTime: false,
      });
      setActiveSimulado(null);
      setConfirmFinish(false);
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLogAttemptDuration() {
    if (!reviewContext || reviewContext.loggedTime) return;
    const fallbackSubject =
      subjects.find((s) => !s.archived && s.name.toLowerCase().includes('específicos')) ||
      subjects.find((s) => !s.archived);
    if (!fallbackSubject) return;
    const mins = Math.max(1, Math.round(reviewContext.durationSeconds / 60));
    await onLogStudyTime({
      subjectId: fallbackSubject.id,
      subjectName: fallbackSubject.name,
      partnerKey: reviewContext.partnerKey,
      durationMinutes: Math.min(720, mins),
      dateKey: reviewContext.dateKey,
      notes: `Simulado ${reviewContext.simulado.id} (${reviewContext.breakdown.weightedScore}/${reviewContext.breakdown.maxWeightedScore} pts)`,
    });
    setReviewContext({ ...reviewContext, loggedTime: true });
  }

  const bestBySimAndPartner = useMemo(() => {
    const map = new Map<string, SimuladoAttempt>();
    attempts.forEach((a) => {
      const key = `${a.simuladoId}_${a.partnerKey}`;
      const existing = map.get(key);
      if (!existing || a.weightedScore > existing.weightedScore) {
        map.set(key, a);
      }
    });
    return map;
  }, [attempts]);

  if (examLoading) {
    return (
      <div className="space-y-5 animate-pulse">
        <div className="h-12 w-72 rounded-lg bg-surface-muted" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="h-36 rounded-xl bg-surface-muted" />
          <div className="h-36 rounded-xl bg-surface-muted" />
          <div className="h-36 rounded-xl bg-surface-muted" />
          <div className="h-36 rounded-xl bg-surface-muted" />
        </div>
      </div>
    );
  }

  if (examError || !examData) {
    return (
      <div className="bg-surface border border-line rounded-xl p-8 text-center">
        <p className="text-sm text-red-700 font-medium">
          {examError || 'Não foi possível carregar os simulados.'}
        </p>
      </div>
    );
  }

  const p1Color = resolvePartnerColor(space.partner1Color, DEFAULT_PARTNER1_COLOR);
  const p2Color = resolvePartnerColor(space.partner2Color, DEFAULT_PARTNER2_COLOR);

  /* ================= VIEW A: EXAM RUNNER ================= */
  if (activeSimulado) {
    const q = activeSimulado.questoes[currentIdx];
    const answeredCount = answers.filter((a) => a >= 0).length;
    const unansweredCount = activeSimulado.questoes.length - answeredCount;
    const elapsedSeconds = Math.max(0, Math.floor((nowMs - startedAtMs) / 1000));
    const runnerName =
      runnerPartner === 'partner1' ? space.partner1Name : space.partner2Name;
    const accentHex = runnerPartner === 'partner1' ? p1Color : p2Color;
    const accentText = runnerPartner === 'partner1' ? 'text-partner1' : 'text-partner2';

    return (
      <div className="space-y-6">
        {/* Exam Header */}
        <div className="bg-surface border border-line rounded-xl px-5 py-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <button
              type="button"
              onClick={() => setConfirmExit(true)}
              className="inline-flex items-center gap-1.5 text-sm text-ink-muted hover:text-ink cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Sair</span>
            </button>
            <div className="min-w-0">
              <h1 className="font-display text-lg font-bold text-ink truncate">
                Simulado {activeSimulado.id}
              </h1>
              <p className="text-xs text-ink-muted">
                Fazendo como <strong className={accentText}>{runnerName}</strong>
                <span aria-hidden="true"> · </span>
                <span className="font-mono tabular-nums">
                  {answeredCount}/{activeSimulado.questoes.length} respondidas
                </span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <span className="inline-flex items-center gap-1.5 font-mono text-sm font-medium text-ink tabular-nums">
              <Clock className="w-4 h-4 text-ink-muted" />
              {formatSecondsClock(elapsedSeconds)}
            </span>
            <button
              type="button"
              onClick={() => setConfirmFinish(true)}
              className="px-4 py-2 rounded-lg text-white text-sm font-medium transition-opacity hover:opacity-90 cursor-pointer whitespace-nowrap"
              style={{ backgroundColor: accentHex }}
            >
              Finalizar prova
            </button>
          </div>
        </div>

        {confirmExit && (
          <div className="bg-surface border border-line rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <span className="text-sm text-ink">
              Sair agora descarta as respostas desta tentativa. Deseja continuar?
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmExit(false)}
                className="px-3.5 py-1.5 rounded-lg border border-line text-sm text-ink hover:bg-surface-muted cursor-pointer"
              >
                Continuar prova
              </button>
              <button
                type="button"
                onClick={() => {
                  setActiveSimulado(null);
                  setConfirmExit(false);
                }}
                className="px-3.5 py-1.5 rounded-lg bg-red-700 text-white text-sm font-medium hover:bg-red-800 cursor-pointer"
              >
                Descartar e sair
              </button>
            </div>
          </div>
        )}

        {confirmFinish && (
          <div className="bg-surface border border-line rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
            <span className="text-sm text-ink">
              {unansweredCount > 0
                ? `Você ainda tem ${unansweredCount} questões em branco. Deseja finalizar mesmo assim?`
                : 'Todas as 50 questões foram respondidas. Deseja corrigir e salvar o resultado?'}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setConfirmFinish(false)}
                className="px-3.5 py-1.5 rounded-lg border border-line text-sm text-ink hover:bg-surface-muted cursor-pointer"
              >
                Revisar
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={finishExam}
                className="px-4 py-1.5 rounded-lg bg-ink text-white text-sm font-medium hover:bg-zinc-800 disabled:opacity-60 cursor-pointer"
              >
                {submitting ? 'Corrigindo...' : 'Corrigir e salvar'}
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Question Card */}
          <article className="lg:col-span-8 bg-surface border border-line rounded-xl p-6 md:p-8">
            <div className="flex items-baseline justify-between gap-3 pb-4 border-b border-line">
              <span className="text-sm font-medium text-ink">
                Questão <span className="font-mono tabular-nums">{q.numero}</span> de{' '}
                <span className="font-mono tabular-nums">{activeSimulado.questoes.length}</span>
              </span>
              <span className="text-xs text-ink-muted">{q.materia}</span>
            </div>

            {q.textoBase && (
              <blockquote className="mt-5 p-4 rounded-lg bg-canvas border border-line text-sm text-ink leading-relaxed">
                {q.textoBase}
              </blockquote>
            )}

            <h2 className="mt-5 text-base md:text-lg font-medium text-ink leading-relaxed">
              {q.enunciado}
            </h2>

            <div className="mt-6 space-y-2.5">
              {q.alternativas.map((alt, altIdx) => {
                const selected = answers[currentIdx] === altIdx;
                return (
                  <button
                    key={altIdx}
                    type="button"
                    onClick={() => {
                      const next = [...answers];
                      next[currentIdx] = altIdx;
                      setAnswers(next);
                    }}
                    className={`w-full text-left px-4 py-3.5 rounded-lg border flex items-start gap-3 transition-colors cursor-pointer ${
                      selected
                        ? 'border-ink bg-canvas text-ink'
                        : 'border-line bg-surface text-ink hover:bg-canvas/60'
                    }`}
                  >
                    <span
                      className={`w-6 h-6 rounded-md font-mono text-xs font-semibold flex items-center justify-center shrink-0 mt-0.5 ${
                        selected
                          ? 'text-white'
                          : 'bg-surface-muted text-ink-muted'
                      }`}
                      style={selected ? { backgroundColor: accentHex } : undefined}
                    >
                      {ALTERNATIVE_LETTERS[altIdx]}
                    </span>
                    <span className="text-sm leading-relaxed">{alt}</span>
                  </button>
                );
              })}
            </div>

            <div className="mt-8 pt-5 border-t border-line flex items-center justify-between gap-4">
              <button
                type="button"
                disabled={currentIdx === 0}
                onClick={() => setCurrentIdx((i) => Math.max(0, i - 1))}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg border border-line text-sm font-medium text-ink hover:bg-surface-muted disabled:opacity-40 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Anterior</span>
              </button>

              {currentIdx < activeSimulado.questoes.length - 1 ? (
                <button
                  type="button"
                  onClick={() =>
                    setCurrentIdx((i) => Math.min(activeSimulado.questoes.length - 1, i + 1))
                  }
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-ink text-white text-sm font-medium hover:bg-zinc-800 cursor-pointer"
                >
                  <span>Próxima</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmFinish(true)}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-white text-sm font-medium hover:opacity-90 cursor-pointer"
                  style={{ backgroundColor: accentHex }}
                >
                  <Check className="w-4 h-4" />
                  <span>Finalizar prova</span>
                </button>
              )}
            </div>
          </article>

          {/* Compact 1-50 jump grid */}
          <aside className="lg:col-span-4 bg-surface border border-line rounded-xl p-5">
            <h3 className="font-display text-sm font-semibold text-ink">Navegação das questões</h3>
            <p className="mt-1 text-xs text-ink-subtle">
              Pule direto para qualquer questão do simulado.
            </p>
            <div className="mt-4 grid grid-cols-5 sm:grid-cols-10 lg:grid-cols-5 gap-1.5">
              {activeSimulado.questoes.map((item, idx) => {
                const isCurrent = idx === currentIdx;
                const isAnswered = answers[idx] >= 0;
                return (
                  <button
                    key={item.numero}
                    type="button"
                    onClick={() => setCurrentIdx(idx)}
                    className={`h-9 rounded-md font-mono text-xs font-medium tabular-nums transition-colors cursor-pointer ${
                      isCurrent
                        ? 'ring-2 ring-ink bg-surface text-ink'
                        : isAnswered
                          ? 'text-white'
                          : 'bg-surface-muted text-ink-muted hover:text-ink'
                    }`}
                    style={!isCurrent && isAnswered ? { backgroundColor: accentHex } : undefined}
                  >
                    {item.numero}
                  </button>
                );
              })}
            </div>
          </aside>
        </div>
      </div>
    );
  }

  /* ================= VIEW B: RESULT & GABARITO REVIEW ================= */
  if (reviewContext) {
    const { simulado, partnerKey, answers: revAnswers, breakdown, durationSeconds, dateKey, loggedTime } =
      reviewContext;
    const partnerName = partnerKey === 'partner1' ? space.partner1Name : space.partner2Name;
    const hasSubjects = subjects.some((s) => !s.archived);

    const visibleQuestions = simulado.questoes
      .map((q, idx) => ({ q, idx, userAns: revAnswers[idx] ?? -1 }))
      .filter(({ q, userAns }) => {
        if (reviewFilter === 'correct') return userAns === q.correta;
        if (reviewFilter === 'wrong') return userAns >= 0 && userAns !== q.correta;
        if (reviewFilter === 'blank') return userAns < 0;
        return true;
      });

    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-line">
          <div>
            <button
              type="button"
              onClick={() => setReviewContext(null)}
              className="inline-flex items-center gap-1.5 text-sm text-ink-muted hover:text-ink mb-2 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Voltar para simulados</span>
            </button>
            <h1 className="font-display text-2xl font-bold text-ink tracking-tight">
              Simulado {simulado.id} · Resultado de {partnerName}
            </h1>
            <p className="mt-1 text-sm text-ink-muted">
              {formatDateKeyLabel(dateKey)}
              <span aria-hidden="true"> · </span>
              Tempo: <span className="font-mono tabular-nums">{formatSecondsClock(durationSeconds)}</span>
            </p>
          </div>

          {!loggedTime && hasSubjects && (
            <button
              type="button"
              onClick={handleLogAttemptDuration}
              className="px-4 py-2.5 rounded-lg bg-ink text-white text-sm font-medium hover:bg-zinc-800 cursor-pointer whitespace-nowrap"
            >
              Somar tempo ao histórico
            </button>
          )}
        </div>

        {/* Score Summary */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-5">
          <div className="bg-surface border border-line rounded-xl p-5">
            <span className="text-xs text-ink-muted">Pontuação ponderada</span>
            <p className="mt-2 font-mono text-3xl font-semibold text-ink tabular-nums">
              {breakdown.weightedScore}
              <span className="text-base text-ink-subtle font-normal"> / {breakdown.maxWeightedScore}</span>
            </p>
          </div>
          <div className="bg-surface border border-line rounded-xl p-5">
            <span className="text-xs text-ink-muted">Acertos totais</span>
            <p className="mt-2 font-mono text-3xl font-semibold text-ink tabular-nums">
              {breakdown.totalCorrect}
              <span className="text-base text-ink-subtle font-normal"> / {breakdown.totalQuestions}</span>
            </p>
          </div>
          <div className="bg-surface border border-line rounded-xl p-5">
            <span className="text-xs text-ink-muted">Mínimos do edital</span>
            <p
              className={`mt-2 text-lg font-semibold flex items-center gap-2 ${
                breakdown.passedMinimums ? 'text-emerald-700' : 'text-red-700'
              }`}
            >
              {breakdown.passedMinimums ? (
                <>
                  <CheckCircle2 className="w-5 h-5 shrink-0" />
                  <span>Atingiu todos</span>
                </>
              ) : (
                <>
                  <XCircle className="w-5 h-5 shrink-0" />
                  <span>Abaixo do mínimo</span>
                </>
              )}
            </p>
          </div>
        </div>

        {/* Subject minimums table */}
        <div className="bg-surface border border-line rounded-xl overflow-hidden">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-canvas border-b border-line text-xs font-medium text-ink-muted">
                <th className="py-3 px-5">Matéria</th>
                <th className="py-3 px-5 text-right">Peso</th>
                <th className="py-3 px-5 text-right">Acertos</th>
                <th className="py-3 px-5 text-right">Mínimo</th>
                <th className="py-3 px-5 text-right">Situação</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {breakdown.bySubject.map((row) => (
                <tr key={row.materia}>
                  <td className="py-3 px-5 font-medium text-ink">{row.materia}</td>
                  <td className="py-3 px-5 text-right font-mono tabular-nums text-ink-muted">
                    {row.peso}
                  </td>
                  <td className="py-3 px-5 text-right font-mono font-medium tabular-nums text-ink">
                    {row.correct}/{row.total}
                  </td>
                  <td className="py-3 px-5 text-right font-mono tabular-nums text-ink-muted">
                    {row.minimo}
                  </td>
                  <td
                    className={`py-3 px-5 text-right text-xs font-medium ${
                      row.passed ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    {row.passed ? 'Atingiu' : 'Reforçar'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Gabarito comentado */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-display text-lg font-semibold text-ink">Gabarito comentado</h2>
            <div className="inline-flex items-center gap-1 p-1 bg-surface-muted rounded-lg border border-line">
              {(
                [
                  { id: 'all', label: 'Todas' },
                  { id: 'wrong', label: 'Erradas' },
                  { id: 'blank', label: 'Em branco' },
                  { id: 'correct', label: 'Corretas' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setReviewFilter(f.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-medium cursor-pointer ${
                    reviewFilter === f.id ? 'bg-surface text-ink shadow-xs' : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {visibleQuestions.length === 0 ? (
            <div className="bg-surface border border-line rounded-xl p-8 text-center text-sm text-ink-muted">
              Nenhuma questão neste filtro.
            </div>
          ) : (
            <div className="space-y-4">
              {visibleQuestions.map(({ q, userAns }) => {
                const isRight = userAns === q.correta;
                const isBlank = userAns < 0;
                return (
                  <article key={q.numero} className="bg-surface border border-line rounded-xl p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-ink">
                        Questão <span className="font-mono tabular-nums">{q.numero}</span>
                        <span aria-hidden="true"> · </span>
                        <span className="text-ink-muted font-normal">{q.materia}</span>
                      </span>
                      <span
                        className={`font-semibold ${
                          isRight ? 'text-emerald-700' : isBlank ? 'text-ink-muted' : 'text-red-700'
                        }`}
                      >
                        {isRight ? 'Correta' : isBlank ? 'Em branco' : 'Incorreta'}
                      </span>
                    </div>

                    {q.textoBase && (
                      <p className="mt-3 text-xs text-ink-muted bg-canvas p-3 rounded-lg border border-line leading-relaxed">
                        {q.textoBase}
                      </p>
                    )}

                    <p className="mt-3 text-sm font-medium text-ink leading-relaxed">
                      {q.enunciado}
                    </p>

                    <div className="mt-3 space-y-1.5 text-sm">
                      {!isRight && !isBlank && (
                        <p className="text-red-700">
                          Sua resposta: <strong>{ALTERNATIVE_LETTERS[userAns]})</strong> {q.alternativas[userAns]}
                        </p>
                      )}
                      <p className="text-emerald-700">
                        Gabarito: <strong>{ALTERNATIVE_LETTERS[q.correta]})</strong> {q.alternativas[q.correta]}
                      </p>
                    </div>

                    <p className="mt-3 pt-3 border-t border-line text-xs text-ink-muted leading-relaxed">
                      Comentário: {q.comentario}
                    </p>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  }

  /* ================= VIEW C: SIMULADOS HOME ================= */
  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-line">
        <div>
          <p className="text-xs font-medium text-partner1">Edital {examData.edital}</p>
          <h1 className="mt-1 font-display text-2xl font-bold text-ink tracking-tight">
            Simulados ({examData.simulados.length} provas)
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            Cada prova tem 50 questões (70 pontos ponderados) e verifica automaticamente os mínimos exigidos por matéria.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-surface-muted rounded-lg border border-line shrink-0">
          <button
            type="button"
            onClick={() => setSelectedPartner('partner1')}
            className={`px-3.5 py-2 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              selectedPartner === 'partner1'
                ? 'bg-partner1 text-white'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            Fazer como {space.partner1Name}
          </button>
          <button
            type="button"
            onClick={() => setSelectedPartner('partner2')}
            className={`px-3.5 py-2 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              selectedPartner === 'partner2'
                ? 'bg-partner2 text-white'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            Fazer como {space.partner2Name}
          </button>
        </div>
      </div>

      {/* Edital Scoring Rules */}
      <section className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
        {examData.materias.map((m) => (
          <div key={m.nome} className="bg-surface border border-line rounded-xl p-4">
            <h2 className="text-xs font-medium text-ink truncate" title={m.nome}>
              {m.nome}
            </h2>
            <p className="mt-2 font-mono text-lg font-semibold text-ink tabular-nums">
              {m.questoes}q
            </p>
            <p className="mt-0.5 text-xs text-ink-subtle font-mono tabular-nums">
              peso {m.peso} · mín. {m.minimoAcertos}
            </p>
          </div>
        ))}
      </section>

      {/* 8 Mock Exam Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {examData.simulados.map((sim) => {
          const p1Best = bestBySimAndPartner.get(`${sim.id}_partner1`);
          const p2Best = bestBySimAndPartner.get(`${sim.id}_partner2`);
          const accentHex = selectedPartner === 'partner1' ? p1Color : p2Color;
          return (
            <article
              key={sim.id}
              className="bg-surface border border-line rounded-xl p-5 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="font-display text-base font-semibold text-ink">
                    Simulado {sim.id}
                  </h3>
                  <span className="text-xs text-ink-subtle font-mono tabular-nums">
                    {sim.questoes.length}q
                  </span>
                </div>

                <div className="mt-4 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-partner1 font-medium truncate">{space.partner1Name}</span>
                    <span className="font-mono tabular-nums text-ink">
                      {p1Best ? `${p1Best.weightedScore}/70 pts` : 'Não feito'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-partner2 font-medium truncate">{space.partner2Name}</span>
                    <span className="font-mono tabular-nums text-ink">
                      {p2Best ? `${p2Best.weightedScore}/70 pts` : 'Não feito'}
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => startSimulado(sim, selectedPartner)}
                className="mt-5 w-full py-2.5 px-4 rounded-lg text-white text-sm font-medium transition-opacity hover:opacity-90 cursor-pointer"
                style={{ backgroundColor: accentHex }}
              >
                Iniciar prova
              </button>
            </article>
          );
        })}
      </section>

      {/* Attempts history table */}
      <section className="bg-surface border border-line rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-line">
          <h2 className="font-display text-lg font-semibold text-ink">Resultados salvos</h2>
        </div>

        {attempts.length === 0 ? (
          <div className="py-10 px-6 text-center text-sm text-ink-muted">
            Nenhum simulado concluído ainda. Escolham um acima para acompanhar a nota ponderada de vocês dois.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-canvas border-b border-line text-xs font-medium text-ink-muted">
                  <th className="py-3 px-5 whitespace-nowrap">Data</th>
                  <th className="py-3 px-5 whitespace-nowrap">Prova</th>
                  <th className="py-3 px-5 whitespace-nowrap">Pessoa</th>
                  <th className="py-3 px-5 text-right whitespace-nowrap">Acertos</th>
                  <th className="py-3 px-5 text-right whitespace-nowrap">Nota</th>
                  <th className="py-3 px-5 whitespace-nowrap">Mínimos</th>
                  <th className="py-3 px-5 text-right whitespace-nowrap">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {attempts.map((a) => {
                  const name = a.partnerKey === 'partner1' ? space.partner1Name : space.partner2Name;
                  const pColor = a.partnerKey === 'partner1' ? 'text-partner1' : 'text-partner2';
                  return (
                    <tr key={a.id} className="hover:bg-canvas/50 transition-colors">
                      <td className="py-3 px-5 font-mono text-xs text-ink-muted tabular-nums whitespace-nowrap">
                        {formatDateKeyLabel(a.dateKey)}
                      </td>
                      <td className="py-3 px-5 font-medium text-ink whitespace-nowrap">
                        Simulado {a.simuladoId}
                      </td>
                      <td className={`py-3 px-5 font-medium whitespace-nowrap ${pColor}`}>{name}</td>
                      <td className="py-3 px-5 text-right font-mono tabular-nums text-ink whitespace-nowrap">
                        {a.totalCorrect}/{a.totalQuestions}
                      </td>
                      <td className="py-3 px-5 text-right font-mono font-semibold tabular-nums text-ink whitespace-nowrap">
                        {a.weightedScore}/{a.maxWeightedScore}
                      </td>
                      <td
                        className={`py-3 px-5 text-xs font-medium whitespace-nowrap ${
                          a.passedMinimums ? 'text-emerald-700' : 'text-red-700'
                        }`}
                      >
                        {a.passedMinimums ? 'Atingiu' : 'Abaixo'}
                      </td>
                      <td className="py-3 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => openSavedAttemptReview(a)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-ink hover:text-partner1 cursor-pointer"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Gabarito</span>
                          </button>

                          {confirmDeleteId === a.id ? (
                            <span className="inline-flex items-center gap-2 text-xs">
                              <button
                                type="button"
                                onClick={async () => {
                                  await onDeleteAttempt(a.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="text-red-700 font-medium hover:underline cursor-pointer"
                              >
                                Excluir
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="text-ink-muted hover:underline cursor-pointer"
                              >
                                Não
                              </button>
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(a.id)}
                              aria-label="Excluir tentativa"
                              className="p-1 rounded text-ink-subtle hover:text-red-700 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
