import { useEffect, useState } from 'react';
import { Check, Pause, Play, RotateCcw } from 'lucide-react';
import type { ActiveTimer, PartnerKey, StudySpace, Subject, TimerMode } from '../lib/types';
import { getElapsedSeconds } from '../lib/studyService';
import {
  DEFAULT_PARTNER1_COLOR,
  DEFAULT_PARTNER2_COLOR,
  formatSecondsClock,
  getTodayDateKey,
  resolvePartnerColor,
  SCHEMA_LIMITS,
} from '../lib/validation';

interface TimerTabProps {
  space: StudySpace;
  subjects: Subject[];
  activeTimers: Partial<Record<PartnerKey, ActiveTimer>>;
  initialPartner?: PartnerKey;
  initialSubjectId?: string;
  onSyncTimer: (
    partnerKey: PartnerKey,
    input: {
      subjectId: string;
      subjectName: string;
      mode: TimerMode;
      status: 'idle' | 'running' | 'paused';
      startedAtMs: number;
      accumulatedSeconds: number;
      notes: string;
    },
    existsAlready: boolean
  ) => Promise<void>;
  onSaveSession: (input: {
    subjectId: string;
    subjectName: string;
    partnerKey: PartnerKey;
    durationMinutes: number;
    dateKey: string;
    notes: string;
    source: 'timer';
  }) => Promise<void>;
  onOpenNewSubject: () => void;
}

const MODE_OPTIONS: { id: TimerMode; label: string; targetSeconds: number }[] = [
  { id: 'stopwatch', label: 'Livre', targetSeconds: 0 },
  { id: 'pomodoro25', label: 'Pomodoro 25m', targetSeconds: 25 * 60 },
  { id: 'pomodoro50', label: 'Pomodoro 50m', targetSeconds: 50 * 60 },
];

interface SingleTimerCardProps {
  partnerKey: PartnerKey;
  partnerName: string;
  accentHex: string;
  accentTextClass: string;
  subjects: Subject[];
  timer?: ActiveTimer;
  preferredSubjectId?: string;
  nowMs: number;
  onSyncTimer: TimerTabProps['onSyncTimer'];
  onSaveSession: TimerTabProps['onSaveSession'];
  onOpenNewSubject: () => void;
}

function SingleTimerCard({
  partnerKey,
  partnerName,
  accentHex,
  accentTextClass,
  subjects,
  timer,
  preferredSubjectId,
  nowMs,
  onSyncTimer,
  onSaveSession,
  onOpenNewSubject,
}: SingleTimerCardProps) {
  const availableSubjects = subjects.filter(
    (s) => !s.archived && (s.assignedTo === 'both' || s.assignedTo === partnerKey)
  );
  const allActive = subjects.filter((s) => !s.archived);
  const selectable = availableSubjects.length > 0 ? availableSubjects : allActive;

  const [draftSubjectId, setDraftSubjectId] = useState(
    timer?.subjectId || preferredSubjectId || selectable[0]?.id || ''
  );
  const [draftNotes, setDraftNotes] = useState(timer?.notes || '');
  const [draftMode, setDraftMode] = useState<TimerMode>(timer?.mode || 'stopwatch');
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (timer && timer.status !== 'idle') {
      setDraftSubjectId(timer.subjectId || selectable[0]?.id || '');
      setDraftMode(timer.mode);
      if (timer.notes !== undefined) setDraftNotes(timer.notes);
    } else if (preferredSubjectId && selectable.some((s) => s.id === preferredSubjectId)) {
      setDraftSubjectId(preferredSubjectId);
    } else if (!selectable.some((s) => s.id === draftSubjectId)) {
      setDraftSubjectId(selectable[0]?.id || '');
    }
  }, [timer?.status, timer?.subjectId, timer?.mode, preferredSubjectId, subjects.length]);

  const elapsedSeconds = getElapsedSeconds(timer, nowMs);
  const modeInfo = MODE_OPTIONS.find((m) => m.id === (timer?.status !== 'idle' && timer ? timer.mode : draftMode)) || MODE_OPTIONS[0];
  const isPomodoro = modeInfo.targetSeconds > 0;
  const displayedSeconds = isPomodoro
    ? Math.max(0, modeInfo.targetSeconds - elapsedSeconds)
    : elapsedSeconds;
  const pomodoroFinished = isPomodoro && elapsedSeconds >= modeInfo.targetSeconds && timer?.status === 'running';

  const status = timer?.status || 'idle';
  const selectedSubject = selectable.find((s) => s.id === draftSubjectId);

  async function handleStart() {
    setFeedback(null);
    if (!selectedSubject) {
      setFeedback('Cadastre ou selecione uma matéria para iniciar.');
      return;
    }
    setBusy(true);
    try {
      await onSyncTimer(
        partnerKey,
        {
          subjectId: selectedSubject.id,
          subjectName: selectedSubject.name,
          mode: draftMode,
          status: 'running',
          startedAtMs: Math.floor(Date.now()),
          accumulatedSeconds: status === 'paused' ? timer?.accumulatedSeconds || 0 : 0,
          notes: draftNotes,
        },
        Boolean(timer)
      );
    } finally {
      setBusy(false);
    }
  }

  async function handlePause() {
    if (!timer) return;
    setBusy(true);
    try {
      await onSyncTimer(
        partnerKey,
        {
          subjectId: timer.subjectId,
          subjectName: timer.subjectName,
          mode: timer.mode,
          status: 'paused',
          startedAtMs: 0,
          accumulatedSeconds: getElapsedSeconds(timer, Date.now()),
          notes: draftNotes,
        },
        true
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleSave() {
    setFeedback(null);
    const totalSeconds = getElapsedSeconds(timer, Date.now());
    const targetSubjectId = timer?.subjectId || selectedSubject?.id;
    const targetSubjectName = timer?.subjectName || selectedSubject?.name;
    if (!targetSubjectId || !targetSubjectName) {
      setFeedback('Selecione uma matéria antes de salvar.');
      return;
    }
    const minutesToLog = Math.max(1, Math.round(totalSeconds / 60));
    setBusy(true);
    try {
      await onSaveSession({
        subjectId: targetSubjectId,
        subjectName: targetSubjectName,
        partnerKey,
        durationMinutes: Math.min(SCHEMA_LIMITS.SESSION_DURATION_MAX, minutesToLog),
        dateKey: getTodayDateKey(),
        notes: draftNotes.trim(),
        source: 'timer',
      });
      await onSyncTimer(
        partnerKey,
        {
          subjectId: targetSubjectId,
          subjectName: targetSubjectName,
          mode: draftMode,
          status: 'idle',
          startedAtMs: 0,
          accumulatedSeconds: 0,
          notes: '',
        },
        Boolean(timer)
      );
      setDraftNotes('');
      setFeedback(`Sessão de ${minutesToLog} min salva.`);
      window.setTimeout(() => setFeedback(null), 3500);
    } finally {
      setBusy(false);
    }
  }

  async function handleReset() {
    if (!timer) return;
    setBusy(true);
    try {
      await onSyncTimer(
        partnerKey,
        {
          subjectId: draftSubjectId,
          subjectName: selectedSubject?.name || '',
          mode: draftMode,
          status: 'idle',
          startedAtMs: 0,
          accumulatedSeconds: 0,
          notes: '',
        },
        true
      );
      setDraftNotes('');
      setFeedback(null);
    } finally {
      setBusy(false);
    }
  }

  const progressPct = isPomodoro
    ? Math.min(100, Math.round((elapsedSeconds / modeInfo.targetSeconds) * 100))
    : 0;

  return (
    <article className="bg-surface border border-line rounded-xl p-6 md:p-8 flex flex-col justify-between">
      <div>
        <div className="flex items-center justify-between gap-3">
          <h2 className={`font-display text-xl font-bold ${accentTextClass} truncate`}>
            {partnerName}
          </h2>
          <span className="text-xs font-medium text-ink-muted whitespace-nowrap">
            {status === 'running'
              ? pomodoroFinished
                ? 'Ciclo concluído'
                : 'Em andamento'
              : status === 'paused'
                ? 'Pausado'
                : 'Pronto'}
          </span>
        </div>

        {/* Mode selector */}
        <div className="mt-5 grid grid-cols-3 gap-1 p-1 bg-surface-muted rounded-lg border border-line">
          {MODE_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              disabled={status !== 'idle'}
              onClick={() => setDraftMode(opt.id)}
              className={`py-2 px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap truncate ${
                (status !== 'idle' && timer ? timer.mode : draftMode) === opt.id
                  ? 'bg-surface text-ink shadow-xs'
                  : 'text-ink-muted hover:text-ink'
              } disabled:cursor-not-allowed cursor-pointer`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {/* Clock Display */}
        <div className="my-8 text-center">
          <div className="font-mono text-5xl sm:text-6xl font-semibold text-ink tabular-nums tracking-tight">
            {formatSecondsClock(displayedSeconds)}
          </div>
          {isPomodoro && (
            <div className="mt-4 max-w-xs mx-auto h-1.5 rounded-full bg-surface-muted overflow-hidden">
              <div
                className="h-full rounded-full transition-[width] duration-300"
                style={{ width: `${progressPct}%`, backgroundColor: accentHex }}
              />
            </div>
          )}
          <p className="mt-2.5 text-sm text-ink-muted min-h-[20px]">
            {status !== 'idle' && timer?.subjectName
              ? `Estudando ${timer.subjectName}`
              : selectedSubject
                ? `Selecionado: ${selectedSubject.name}`
                : 'Cadastre uma matéria para começar'}
          </p>
        </div>

        {/* Subject & Note inputs */}
        <div className="space-y-3">
          {selectable.length === 0 ? (
            <button
              type="button"
              onClick={onOpenNewSubject}
              className="w-full py-2.5 px-4 rounded-lg border border-dashed border-line text-sm text-ink-muted hover:text-ink hover:bg-surface-muted transition-colors cursor-pointer"
            >
              + Cadastrar primeira matéria
            </button>
          ) : (
            <div>
              <label htmlFor={`timer-sub-${partnerKey}`} className="sr-only">
                Matéria de {partnerName}
              </label>
              <select
                id={`timer-sub-${partnerKey}`}
                value={draftSubjectId}
                disabled={status !== 'idle'}
                onChange={(e) => setDraftSubjectId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-line bg-canvas text-ink text-sm disabled:opacity-70"
              >
                {selectable.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.name} · {sub.category}
                  </option>
                ))}
              </select>
            </div>
          )}

          <div>
            <label htmlFor={`timer-note-${partnerKey}`} className="sr-only">
              Anotação da sessão de {partnerName}
            </label>
            <input
              id={`timer-note-${partnerKey}`}
              type="text"
              maxLength={SCHEMA_LIMITS.NOTES_MAX}
              value={draftNotes}
              onChange={(e) => setDraftNotes(e.target.value)}
              placeholder="O que vai estudar nesta sessão? (opcional)"
              className="w-full px-3.5 py-2.5 rounded-lg border border-line bg-canvas text-ink text-sm focus:bg-surface"
            />
          </div>
        </div>
      </div>

      <div className="mt-6">
        <div className="flex flex-wrap items-center gap-2.5">
          {status === 'running' ? (
            <button
              type="button"
              disabled={busy}
              onClick={handlePause}
              className="flex-1 inline-flex items-center justify-center gap-2 py-3 px-4 rounded-lg bg-ink text-white text-sm font-medium hover:bg-zinc-800 transition-colors cursor-pointer min-h-[44px]"
            >
              <Pause className="w-4 h-4" />
              <span>Pausar</span>
            </button>
          ) : (
            <button
              type="button"
              disabled={busy || selectable.length === 0}
              onClick={handleStart}
              className="flex-1 inline-flex items-center justify-center gap-2 py-3 px-4 rounded-lg text-white text-sm font-medium transition-opacity hover:opacity-90 disabled:opacity-50 cursor-pointer min-h-[44px]"
              style={{ backgroundColor: accentHex }}
            >
              <Play className="w-4 h-4" />
              <span>{status === 'paused' ? 'Retomar' : 'Iniciar'}</span>
            </button>
          )}

          {status !== 'idle' && (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={handleSave}
                className="inline-flex items-center justify-center gap-1.5 py-3 px-4 rounded-lg border border-line bg-surface text-ink text-sm font-medium hover:bg-surface-muted transition-colors cursor-pointer min-h-[44px] whitespace-nowrap"
              >
                <Check className="w-4 h-4" />
                <span>Salvar sessão</span>
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleReset}
                aria-label={`Zerar cronômetro de ${partnerName}`}
                className="inline-flex items-center justify-center p-3 rounded-lg border border-line bg-surface text-ink-muted hover:text-ink hover:bg-surface-muted transition-colors cursor-pointer min-h-[44px] min-w-[44px]"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </>
          )}
        </div>

        {feedback && (
          <p className="mt-3 text-xs font-medium text-ink-muted text-center">{feedback}</p>
        )}
      </div>
    </article>
  );
}

export function TimerTab({
  space,
  subjects,
  activeTimers,
  initialPartner,
  initialSubjectId,
  onSyncTimer,
  onSaveSession,
  onOpenNewSubject,
}: TimerTabProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  const anyRunning =
    activeTimers.partner1?.status === 'running' || activeTimers.partner2?.status === 'running';

  useEffect(() => {
    if (!anyRunning) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [anyRunning]);

  const p1Color = resolvePartnerColor(space.partner1Color, DEFAULT_PARTNER1_COLOR);
  const p2Color = resolvePartnerColor(space.partner2Color, DEFAULT_PARTNER2_COLOR);

  return (
    <div className="space-y-6">
      <div className="pb-5 border-b border-line">
        <h1 className="font-display text-2xl font-bold text-ink tracking-tight">
          Cronômetro ao vivo
        </h1>
        <p className="mt-1 text-sm text-ink-muted">
          Iniciem no modo livre ou Pomodoro. O tempo sincroniza entre os dois aparelhos sem perder nada ao fechar a aba.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <SingleTimerCard
          partnerKey="partner1"
          partnerName={space.partner1Name}
          accentHex={p1Color}
          accentTextClass="text-partner1"
          subjects={subjects}
          timer={activeTimers.partner1}
          preferredSubjectId={initialPartner === 'partner1' ? initialSubjectId : undefined}
          nowMs={nowMs}
          onSyncTimer={onSyncTimer}
          onSaveSession={onSaveSession}
          onOpenNewSubject={onOpenNewSubject}
        />
        <SingleTimerCard
          partnerKey="partner2"
          partnerName={space.partner2Name}
          accentHex={p2Color}
          accentTextClass="text-partner2"
          subjects={subjects}
          timer={activeTimers.partner2}
          preferredSubjectId={initialPartner === 'partner2' ? initialSubjectId : undefined}
          nowMs={nowMs}
          onSyncTimer={onSyncTimer}
          onSaveSession={onSaveSession}
          onOpenNewSubject={onOpenNewSubject}
        />
      </div>
    </div>
  );
}
