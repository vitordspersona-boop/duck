import { useMemo, useState } from 'react';
import { ArrowRight, BookOpen, Check, Play } from 'lucide-react';
import type {
  GuardaMunicipalData,
  PartnerKey,
  ScheduleProgress,
  SimuladoAttempt,
  StudySpace,
  Subject,
} from '../lib/types';
import {
  EXAM_SUBJECT_DEFAULTS,
  getTotalScheduleTopics,
  inferSubjectFromOtherTopic,
  makeScheduleTopicKey,
} from '../lib/examData';
import {
  DEFAULT_PARTNER1_COLOR,
  DEFAULT_PARTNER2_COLOR,
  resolvePartnerColor,
} from '../lib/validation';

interface ScheduleTabProps {
  space: StudySpace;
  examData: GuardaMunicipalData | null;
  examLoading: boolean;
  examError: string | null;
  subjects: Subject[];
  scheduleProgress: Partial<Record<PartnerKey, ScheduleProgress>>;
  simuladoAttempts: SimuladoAttempt[];
  onToggleKeys: (partnerKey: PartnerKey, nextKeys: string[]) => Promise<void>;
  onImportSubjects: (
    items: { name: string; category: string; color: string; weeklyGoalHours: number }[]
  ) => Promise<number>;
  onOpenSimulado: (simuladoId: number, partnerKey: PartnerKey) => void;
  onStartStudyTopic: (partnerKey: PartnerKey, subjectId: string) => void;
}

type WeekFilter = 'all' | 'w1' | 'w2' | 'w3' | 'w4' | 'pending';

export function ScheduleTab({
  space,
  examData,
  examLoading,
  examError,
  subjects,
  scheduleProgress,
  simuladoAttempts,
  onToggleKeys,
  onImportSubjects,
  onOpenSimulado,
  onStartStudyTopic,
}: ScheduleTabProps) {
  const [selectedPartner, setSelectedPartner] = useState<PartnerKey>('partner1');
  const [weekFilter, setWeekFilter] = useState<WeekFilter>('all');
  const [importMsg, setImportMsg] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);

  const p1Set = useMemo(
    () => new Set(scheduleProgress.partner1?.completedKeys || []),
    [scheduleProgress.partner1]
  );
  const p2Set = useMemo(
    () => new Set(scheduleProgress.partner2?.completedKeys || []),
    [scheduleProgress.partner2]
  );
  const activeSet = selectedPartner === 'partner1' ? p1Set : p2Set;

  const missingEditalSubjects = useMemo(() => {
    if (!examData) return [];
    const existingNames = new Set(subjects.map((s) => s.name.trim().toLowerCase()));
    return examData.materias.filter((m) => !existingNames.has(m.nome.trim().toLowerCase()));
  }, [examData, subjects]);

  const subjectByName = useMemo(() => {
    const map = new Map<string, Subject>();
    subjects.forEach((s) => {
      if (!s.archived) map.set(s.name.trim().toLowerCase(), s);
    });
    return map;
  }, [subjects]);

  const completedSimuladosByPartner = useMemo(() => {
    const map: Record<PartnerKey, Set<number>> = {
      partner1: new Set(),
      partner2: new Set(),
    };
    simuladoAttempts.forEach((a) => map[a.partnerKey].add(a.simuladoId));
    return map;
  }, [simuladoAttempts]);

  const filteredDays = useMemo(() => {
    if (!examData) return [];
    return examData.cronograma.filter((day) => {
      if (weekFilter === 'w1') return day.dia >= 1 && day.dia <= 7;
      if (weekFilter === 'w2') return day.dia >= 8 && day.dia <= 14;
      if (weekFilter === 'w3') return day.dia >= 15 && day.dia <= 21;
      if (weekFilter === 'w4') return day.dia >= 22 && day.dia <= 30;
      if (weekFilter === 'pending') {
        const k1 = makeScheduleTopicKey(day.dia, 'especificos');
        const k2 = makeScheduleTopicKey(day.dia, 'portugues');
        const k3 = makeScheduleTopicKey(day.dia, 'outra');
        return !activeSet.has(k1) || !activeSet.has(k2) || !activeSet.has(k3);
      }
      return true;
    });
  }, [examData, weekFilter, activeSet]);

  async function handleToggleTopic(dia: number, slot: 'especificos' | 'portugues' | 'outra') {
    const key = makeScheduleTopicKey(dia, slot);
    const next = new Set(activeSet);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    await onToggleKeys(selectedPartner, Array.from(next));
  }

  async function handleToggleDay(dia: number) {
    const keys = [
      makeScheduleTopicKey(dia, 'especificos'),
      makeScheduleTopicKey(dia, 'portugues'),
      makeScheduleTopicKey(dia, 'outra'),
    ];
    const allDone = keys.every((k) => activeSet.has(k));
    const next = new Set(activeSet);
    keys.forEach((k) => {
      if (allDone) next.delete(k);
      else next.add(k);
    });
    await onToggleKeys(selectedPartner, Array.from(next));
  }

  async function handleImportEdital() {
    if (!examData) return;
    setImporting(true);
    setImportMsg(null);
    try {
      const items = examData.materias.map((m) => {
        const def = EXAM_SUBJECT_DEFAULTS[m.nome] || {
          category: 'Concursos',
          color: '#7F2232',
          weeklyGoalHours: 3,
        };
        return {
          name: m.nome,
          category: def.category,
          color: def.color,
          weeklyGoalHours: def.weeklyGoalHours,
        };
      });
      const count = await onImportSubjects(items);
      setImportMsg(
        count > 0
          ? `${count} matérias do edital adicionadas ao cronômetro.`
          : 'Todas as 5 matérias do edital já estão cadastradas.'
      );
      window.setTimeout(() => setImportMsg(null), 4000);
    } finally {
      setImporting(false);
    }
  }

  if (examLoading) {
    return (
      <div className="space-y-5 animate-pulse">
        <div className="h-12 w-72 rounded-lg bg-surface-muted" />
        <div className="h-24 rounded-xl bg-surface-muted" />
        <div className="h-48 rounded-xl bg-surface-muted" />
      </div>
    );
  }

  if (examError || !examData) {
    return (
      <div className="bg-surface border border-line rounded-xl p-8 text-center">
        <p className="text-sm text-red-700 font-medium">
          {examError || 'Não foi possível carregar o cronograma do edital.'}
        </p>
      </div>
    );
  }

  const totalTopics = getTotalScheduleTopics(examData.cronograma.length);
  const p1Done = p1Set.size;
  const p2Done = p2Set.size;
  const p1Pct = totalTopics > 0 ? Math.min(100, Math.round((p1Done / totalTopics) * 100)) : 0;
  const p2Pct = totalTopics > 0 ? Math.min(100, Math.round((p2Done / totalTopics) * 100)) : 0;

  const p1Color = resolvePartnerColor(space.partner1Color, DEFAULT_PARTNER1_COLOR);
  const p2Color = resolvePartnerColor(space.partner2Color, DEFAULT_PARTNER2_COLOR);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-line">
        <div>
          <p className="text-xs font-medium text-partner1">Edital {examData.edital}</p>
          <h1 className="mt-1 font-display text-2xl font-bold text-ink tracking-tight">
            {examData.cargo} · Cronograma 30 dias
          </h1>
          <p className="mt-1 text-sm text-ink-muted">
            Marquem os tópicos concluídos por cada um e avancem pelos 8 simulados previstos no plano.
          </p>
        </div>

        <div className="flex flex-col items-start md:items-end gap-1.5 shrink-0">
          {missingEditalSubjects.length > 0 ? (
            <button
              type="button"
              disabled={importing}
              onClick={handleImportEdital}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-ink text-white text-sm font-medium hover:bg-zinc-800 transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
            >
              <BookOpen className="w-4 h-4" />
              <span>
                {importing
                  ? 'Importando...'
                  : `Importar ${missingEditalSubjects.length} matérias do edital`}
              </span>
            </button>
          ) : (
            <span className="text-xs font-medium text-ink-muted">
              5 matérias do edital já cadastradas
            </span>
          )}
          {importMsg && <span className="text-xs text-partner1 font-medium">{importMsg}</span>}
        </div>
      </div>

      {/* Dual Partner Schedule Progress */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {(
          [
            {
              key: 'partner1' as const,
              name: space.partner1Name,
              done: p1Done,
              pct: p1Pct,
              accentText: 'text-partner1',
              barColor: p1Color,
            },
            {
              key: 'partner2' as const,
              name: space.partner2Name,
              done: p2Done,
              pct: p2Pct,
              accentText: 'text-partner2',
              barColor: p2Color,
            },
          ]
        ).map((item) => {
          const isSelected = selectedPartner === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => setSelectedPartner(item.key)}
              className={`text-left bg-surface border rounded-xl p-5 transition-colors cursor-pointer ${
                isSelected ? 'border-ink' : 'border-line hover:border-zinc-300'
              }`}
            >
              <div className="flex items-baseline justify-between gap-3">
                <span className={`font-display font-semibold text-base ${item.accentText} truncate`}>
                  {item.name}
                </span>
                <span className="text-xs text-ink-muted font-mono tabular-nums whitespace-nowrap">
                  {item.done}/{totalTopics} tópicos · {item.pct}%
                </span>
              </div>
              <div className="mt-3 h-2 w-full rounded-full bg-surface-muted overflow-hidden">
                <div
                  className="h-full rounded-full transition-[width] duration-300"
                  style={{ width: `${item.pct}%`, backgroundColor: item.barColor }}
                />
              </div>
              <p className="mt-2.5 text-xs text-ink-subtle">
                {isSelected
                  ? `Marcando progresso de ${item.name}`
                  : `Toque para marcar progresso de ${item.name}`}
              </p>
            </button>
          );
        })}
      </div>

      {/* Filters Toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-surface-muted rounded-lg border border-line overflow-x-auto">
          {(
            [
              { id: 'all', label: 'Todos' },
              { id: 'w1', label: 'Dias 1–7' },
              { id: 'w2', label: 'Dias 8–14' },
              { id: 'w3', label: 'Dias 15–21' },
              { id: 'w4', label: 'Dias 22–30' },
              { id: 'pending', label: 'Pendentes' },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setWeekFilter(f.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                weekFilter === f.id ? 'bg-surface text-ink shadow-xs' : 'text-ink-muted hover:text-ink'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <span className="text-xs text-ink-subtle">
          Exibindo {filteredDays.length} {filteredDays.length === 1 ? 'dia' : 'dias'}
        </span>
      </div>

      {/* 30-day list */}
      {filteredDays.length === 0 ? (
        <div className="bg-surface border border-line rounded-xl p-10 text-center">
          <p className="text-sm text-ink-muted">
            Nenhum dia pendente para {selectedPartner === 'partner1' ? space.partner1Name : space.partner2Name} neste filtro.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredDays.map((day) => {
            const kEsp = makeScheduleTopicKey(day.dia, 'especificos');
            const kPort = makeScheduleTopicKey(day.dia, 'portugues');
            const kOutra = makeScheduleTopicKey(day.dia, 'outra');

            const doneCountActive = [kEsp, kPort, kOutra].filter((k) => activeSet.has(k)).length;
            const p1DayCount = [kEsp, kPort, kOutra].filter((k) => p1Set.has(k)).length;
            const p2DayCount = [kEsp, kPort, kOutra].filter((k) => p2Set.has(k)).length;
            const allDoneActive = doneCountActive === 3;

            const topics: {
              slot: 'especificos' | 'portugues' | 'outra';
              label: string;
              text: string;
              linkedSubjectName: string;
              key: string;
            }[] = [
              {
                slot: 'especificos',
                label: 'Conhecimentos Específicos',
                text: day.especificos,
                linkedSubjectName: 'Conhecimentos Específicos',
                key: kEsp,
              },
              {
                slot: 'portugues',
                label: 'Língua Portuguesa',
                text: day.portugues,
                linkedSubjectName: 'Língua Portuguesa',
                key: kPort,
              },
              {
                slot: 'outra',
                label: inferSubjectFromOtherTopic(day.outra),
                text: day.outra,
                linkedSubjectName: inferSubjectFromOtherTopic(day.outra),
                key: kOutra,
              },
            ];

            const activeAccentBg =
              selectedPartner === 'partner1' ? 'bg-partner1 border-partner1' : 'bg-partner2 border-partner2';

            const simDone =
              day.simulado !== null &&
              completedSimuladosByPartner[selectedPartner].has(day.simulado);

            return (
              <article
                key={day.dia}
                className="bg-surface border border-line rounded-xl overflow-hidden"
              >
                <div className="px-5 py-3.5 bg-canvas/70 border-b border-line flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                    <h2 className="font-display text-base font-semibold text-ink font-mono tabular-nums">
                      Dia {String(day.dia).padStart(2, '0')}
                    </h2>
                    <span className="text-xs text-ink-subtle" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-xs text-ink-muted font-mono tabular-nums">
                      <span className="text-partner1 font-medium">{space.partner1Name}:</span> {p1DayCount}/3
                    </span>
                    <span className="text-xs text-ink-subtle" aria-hidden="true">
                      ·
                    </span>
                    <span className="text-xs text-ink-muted font-mono tabular-nums">
                      <span className="text-partner2 font-medium">{space.partner2Name}:</span> {p2DayCount}/3
                    </span>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    {day.simulado !== null && (
                      <button
                        type="button"
                        onClick={() => onOpenSimulado(day.simulado!, selectedPartner)}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-partner1 hover:underline cursor-pointer whitespace-nowrap"
                      >
                        <span>
                          {simDone
                            ? `Simulado ${day.simulado} (feito)`
                            : `Fazer Simulado ${day.simulado}`}
                        </span>
                        <ArrowRight className="w-3.5 h-3.5" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => handleToggleDay(day.dia)}
                      className={`px-3 py-1 rounded-md text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                        allDoneActive
                          ? 'bg-ink text-white border-ink'
                          : 'bg-surface text-ink border-line hover:bg-surface-muted'
                      }`}
                    >
                      {allDoneActive ? 'Dia concluído' : 'Concluir dia'}
                    </button>
                  </div>
                </div>

                <ul className="divide-y divide-line">
                  {topics.map((topic) => {
                    const checked = activeSet.has(topic.key);
                    const matchedSubject = subjectByName.get(
                      topic.linkedSubjectName.toLowerCase()
                    );
                    return (
                      <li
                        key={topic.key}
                        className="px-5 py-3 flex items-center justify-between gap-4 hover:bg-canvas/40 transition-colors"
                      >
                        <button
                          type="button"
                          onClick={() => handleToggleTopic(day.dia, topic.slot)}
                          className="flex items-start gap-3 text-left min-w-0 flex-1 cursor-pointer"
                        >
                          <span
                            className={`mt-0.5 w-5 h-5 rounded-md border flex items-center justify-center shrink-0 transition-colors ${
                              checked
                                ? `${activeAccentBg} text-white`
                                : 'border-zinc-300 bg-surface'
                            }`}
                          >
                            {checked && <Check className="w-3.5 h-3.5" />}
                          </span>
                          <div className="min-w-0">
                            <span
                              className={`text-sm block ${
                                checked ? 'line-through text-ink-subtle' : 'text-ink font-medium'
                              }`}
                            >
                              {topic.text}
                            </span>
                            <span className="text-xs text-ink-subtle">{topic.label}</span>
                          </div>
                        </button>

                        {matchedSubject && (
                          <button
                            type="button"
                            onClick={() => onStartStudyTopic(selectedPartner, matchedSubject.id)}
                            title={`Abrir cronômetro em ${matchedSubject.name}`}
                            className="inline-flex items-center gap-1 text-xs font-medium text-ink-muted hover:text-partner1 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                          >
                            <Play className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">Cronometrar</span>
                          </button>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
