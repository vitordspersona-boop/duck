import { useMemo, useState } from 'react';
import { Archive, Pencil, Play, Plus, Trash2 } from 'lucide-react';
import type { PartnerKey, StudySession, StudySpace, Subject, SubjectAssignment } from '../lib/types';
import { formatMinutes, getCurrentWeekDays } from '../lib/validation';

interface SubjectsTabProps {
  space: StudySpace;
  subjects: Subject[];
  sessions: StudySession[];
  onOpenNewSubject: () => void;
  onEditSubject: (subject: Subject) => void;
  onToggleArchive: (subject: Subject) => Promise<void>;
  onDeleteSubject: (subjectId: string) => Promise<void>;
  onStudySubject: (partnerKey: PartnerKey, subjectId: string) => void;
}

export function SubjectsTab({
  space,
  subjects,
  sessions,
  onOpenNewSubject,
  onEditSubject,
  onToggleArchive,
  onDeleteSubject,
  onStudySubject,
}: SubjectsTabProps) {
  const [filter, setFilter] = useState<'all' | SubjectAssignment>('all');
  const [showArchived, setShowArchived] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const weekSet = useMemo(() => new Set(getCurrentWeekDays().map((d) => d.dateKey)), []);

  const filteredSubjects = useMemo(() => {
    return subjects.filter((sub) => {
      if (!showArchived && sub.archived) return false;
      if (filter === 'all') return true;
      if (filter === 'both') return sub.assignedTo === 'both';
      return sub.assignedTo === filter || sub.assignedTo === 'both';
    });
  }, [subjects, filter, showArchived]);

  const metricsMap = useMemo(() => {
    const map = new Map<string, { weekMinutes: number; totalMinutes: number; p1Total: number; p2Total: number }>();
    sessions.forEach((s) => {
      const curr = map.get(s.subjectId) || { weekMinutes: 0, totalMinutes: 0, p1Total: 0, p2Total: 0 };
      curr.totalMinutes += s.durationMinutes;
      if (weekSet.has(s.dateKey)) curr.weekMinutes += s.durationMinutes;
      if (s.partnerKey === 'partner1') curr.p1Total += s.durationMinutes;
      else curr.p2Total += s.durationMinutes;
      map.set(s.subjectId, curr);
    });
    return map;
  }, [sessions, weekSet]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-line">
        <div>
          <h1 className="font-display text-2xl font-bold text-ink tracking-tight">Matérias</h1>
          <p className="mt-1 text-sm text-ink-muted">
            Organizem as disciplinas individuais e em comum, com meta semanal para cada uma.
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenNewSubject}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-ink text-white text-sm font-medium hover:bg-zinc-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Nova matéria</span>
        </button>
      </div>

      {/* Filters toolbar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-surface-muted rounded-lg border border-line overflow-x-auto">
          {(
            [
              { id: 'all', label: 'Todas' },
              { id: 'both', label: 'Ambos' },
              { id: 'partner1', label: space.partner1Name },
              { id: 'partner2', label: space.partner2Name },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filter === item.id
                  ? 'bg-surface text-ink shadow-xs'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <label className="inline-flex items-center gap-2 text-sm text-ink-muted cursor-pointer select-none">
          <input
            type="checkbox"
            checked={showArchived}
            onChange={(e) => setShowArchived(e.target.checked)}
            className="rounded border-line accent-partner1"
          />
          <span>Mostrar arquivadas</span>
        </label>
      </div>

      {filteredSubjects.length === 0 ? (
        <div className="bg-surface border border-line rounded-xl p-12 text-center">
          <h2 className="font-display text-lg font-semibold text-ink">
            Nenhuma matéria encontrada
          </h2>
          <p className="mt-2 text-sm text-ink-muted max-w-md mx-auto">
            Adicione as matérias que você e {space.partner2Name} estão estudando para acompanhar o tempo dedicado a cada uma.
          </p>
          <button
            type="button"
            onClick={onOpenNewSubject}
            className="mt-6 inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-partner1 text-white text-sm font-medium hover:opacity-90 transition-opacity cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Adicionar matéria</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredSubjects.map((sub) => {
            const metrics = metricsMap.get(sub.id) || {
              weekMinutes: 0,
              totalMinutes: 0,
              p1Total: 0,
              p2Total: 0,
            };
            const ownerLabel =
              sub.assignedTo === 'both'
                ? 'Ambos'
                : sub.assignedTo === 'partner1'
                  ? space.partner1Name
                  : space.partner2Name;
            const targetPartner: PartnerKey =
              sub.assignedTo === 'partner2' ? 'partner2' : 'partner1';
            const pct =
              sub.weeklyGoalMinutes > 0
                ? Math.min(100, Math.round((metrics.weekMinutes / sub.weeklyGoalMinutes) * 100))
                : 0;

            return (
              <article
                key={sub.id}
                className={`bg-surface border border-line rounded-xl p-5 flex flex-col justify-between ${
                  sub.archived ? 'opacity-65' : ''
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: sub.color }}
                          aria-hidden="true"
                        />
                        <h3 className="font-display text-base font-semibold text-ink truncate">
                          {sub.name}
                        </h3>
                      </div>
                      <p className="mt-1 text-xs text-ink-subtle">
                        {sub.category}
                        <span aria-hidden="true"> · </span>
                        <span>{ownerLabel}</span>
                        {sub.archived && (
                          <>
                            <span aria-hidden="true"> · </span>
                            <span>Arquivada</span>
                          </>
                        )}
                      </p>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onEditSubject(sub)}
                        aria-label={`Editar ${sub.name}`}
                        className="p-1.5 rounded-md text-ink-subtle hover:text-ink hover:bg-surface-muted transition-colors cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onToggleArchive(sub)}
                        aria-label={sub.archived ? `Reativar ${sub.name}` : `Arquivar ${sub.name}`}
                        className="p-1.5 rounded-md text-ink-subtle hover:text-ink hover:bg-surface-muted transition-colors cursor-pointer"
                      >
                        <Archive className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-5 flex items-baseline justify-between gap-2">
                    <span className="font-mono text-2xl font-semibold text-ink tabular-nums">
                      {formatMinutes(metrics.weekMinutes)}
                    </span>
                    <span className="text-xs text-ink-subtle font-mono tabular-nums">
                      {sub.weeklyGoalMinutes > 0
                        ? `meta ${formatMinutes(sub.weeklyGoalMinutes)}/sem`
                        : `total ${formatMinutes(metrics.totalMinutes)}`}
                    </span>
                  </div>

                  {sub.weeklyGoalMinutes > 0 && (
                    <div className="mt-2.5 h-1.5 w-full rounded-full bg-surface-muted overflow-hidden">
                      <div
                        className="h-full rounded-full transition-[width] duration-300"
                        style={{ width: `${pct}%`, backgroundColor: sub.color }}
                      />
                    </div>
                  )}

                  <p className="mt-3 text-xs text-ink-muted">
                    Total acumulado: <span className="font-mono tabular-nums text-ink">{formatMinutes(metrics.totalMinutes)}</span>
                    <span aria-hidden="true"> · </span>
                    <span className="text-partner1">{space.partner1Name}</span>{' '}
                    <span className="font-mono tabular-nums">{formatMinutes(metrics.p1Total)}</span>
                    <span aria-hidden="true"> · </span>
                    <span className="text-partner2">{space.partner2Name}</span>{' '}
                    <span className="font-mono tabular-nums">{formatMinutes(metrics.p2Total)}</span>
                  </p>
                </div>

                <div className="mt-5 pt-3.5 border-t border-line flex items-center justify-between gap-3">
                  {!sub.archived ? (
                    <button
                      type="button"
                      onClick={() => onStudySubject(targetPartner, sub.id)}
                      className="inline-flex items-center gap-1.5 text-sm font-medium text-ink hover:text-partner1 transition-colors cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>Estudar agora</span>
                    </button>
                  ) : (
                    <span className="text-xs text-ink-subtle">Arquivada</span>
                  )}

                  {confirmDeleteId === sub.id ? (
                    <div className="flex items-center gap-2 text-xs">
                      <button
                        type="button"
                        onClick={async () => {
                          await onDeleteSubject(sub.id);
                          setConfirmDeleteId(null);
                        }}
                        className="font-medium text-red-700 hover:underline cursor-pointer"
                      >
                        Confirmar
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="text-ink-muted hover:underline cursor-pointer"
                      >
                        Cancelar
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(sub.id)}
                      aria-label={`Excluir ${sub.name}`}
                      className="p-1.5 rounded-md text-ink-subtle hover:text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
