import { useMemo, useState } from 'react';
import { ArrowLeft, Plus, Search, Trash2 } from 'lucide-react';
import type { PartnerKey, StudySession, StudySpace, Subject } from '../lib/types';
import { formatDateKeyLabel, formatMinutes, getCurrentWeekDays, toDateKey } from '../lib/validation';

interface HistoryTabProps {
  space: StudySpace;
  subjects: Subject[];
  sessions: StudySession[];
  onDeleteSession: (sessionId: string) => Promise<void>;
  onOpenLogModal: () => void;
  onBack?: () => void;
}

export function HistoryTab({
  space,
  subjects,
  sessions,
  onDeleteSession,
  onOpenLogModal,
  onBack,
}: HistoryTabProps) {
  const [partnerFilter, setPartnerFilter] = useState<'all' | PartnerKey>('all');
  const [subjectFilter, setSubjectFilter] = useState<string>('all');
  const [period, setPeriod] = useState<'week' | '30d' | 'all'>('30d');
  const [search, setSearch] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const weekSet = useMemo(() => new Set(getCurrentWeekDays().map((d) => d.dateKey)), []);
  const thirtyDaysAgoKey = useMemo(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return toDateKey(d);
  }, []);

  const subjectMap = useMemo(() => {
    const map = new Map<string, Subject>();
    subjects.forEach((s) => map.set(s.id, s));
    return map;
  }, [subjects]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sessions.filter((s) => {
      if (partnerFilter !== 'all' && s.partnerKey !== partnerFilter) return false;
      if (subjectFilter !== 'all' && s.subjectId !== subjectFilter) return false;
      if (period === 'week' && !weekSet.has(s.dateKey)) return false;
      if (period === '30d' && s.dateKey < thirtyDaysAgoKey) return false;
      if (q) {
        const hay = `${s.subjectName} ${s.notes}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [sessions, partnerFilter, subjectFilter, period, search, weekSet, thirtyDaysAgoKey]);

  const summary = useMemo(() => {
    const p1 = filtered
      .filter((s) => s.partnerKey === 'partner1')
      .reduce((sum, s) => sum + s.durationMinutes, 0);
    const p2 = filtered
      .filter((s) => s.partnerKey === 'partner2')
      .reduce((sum, s) => sum + s.durationMinutes, 0);
    return { count: filtered.length, total: p1 + p2, p1, p2 };
  }, [filtered]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-line">
        <div>
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-1.5 text-sm text-ink-muted hover:text-ink mb-2 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Voltar para visão geral</span>
            </button>
          )}
          <h1 className="font-display text-2xl font-bold text-ink tracking-tight">Histórico</h1>
          <p className="mt-1 text-sm text-ink-muted flex flex-wrap items-center gap-x-2">
            <span className="font-mono tabular-nums">{summary.count} sessões</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-ink font-medium">{formatMinutes(summary.total)} no total</span>
            <span aria-hidden="true">·</span>
            <span className="text-partner1 font-mono tabular-nums">
              {space.partner1Name}: {formatMinutes(summary.p1)}
            </span>
            <span aria-hidden="true">·</span>
            <span className="text-partner2 font-mono tabular-nums">
              {space.partner2Name}: {formatMinutes(summary.p2)}
            </span>
          </p>
        </div>

        <button
          type="button"
          onClick={onOpenLogModal}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-ink text-white text-sm font-medium hover:bg-zinc-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>Registrar estudo</span>
        </button>
      </div>

      {/* Filters */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex items-center gap-1 p-1 bg-surface-muted rounded-lg border border-line">
            {(
              [
                { id: 'all', label: 'Todos' },
                { id: 'partner1', label: space.partner1Name },
                { id: 'partner2', label: space.partner2Name },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setPartnerFilter(item.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  partnerFilter === item.id
                    ? 'bg-surface text-ink shadow-xs'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <select
            value={period}
            onChange={(e) => setPeriod(e.target.value as 'week' | '30d' | 'all')}
            aria-label="Filtrar período"
            className="px-3 py-2 rounded-lg border border-line bg-surface text-sm text-ink"
          >
            <option value="week">Esta semana</option>
            <option value="30d">Últimos 30 dias</option>
            <option value="all">Todo o período</option>
          </select>

          <select
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            aria-label="Filtrar matéria"
            className="px-3 py-2 rounded-lg border border-line bg-surface text-sm text-ink max-w-[200px]"
          >
            <option value="all">Todas as matérias</option>
            {subjects.map((sub) => (
              <option key={sub.id} value={sub.id}>
                {sub.name}
              </option>
            ))}
          </select>
        </div>

        <div className="relative w-full lg:w-64">
          <Search className="w-4 h-4 text-ink-subtle absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Buscar matéria ou nota..."
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-line bg-surface text-sm text-ink"
          />
        </div>
      </div>

      {/* High-density table */}
      <div className="bg-surface border border-line rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="py-12 px-6 text-center">
            <p className="text-sm text-ink-muted">
              Nenhuma sessão encontrada com os filtros selecionados.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-line bg-canvas text-xs font-medium text-ink-muted">
                  <th className="py-3 px-5 whitespace-nowrap">Data</th>
                  <th className="py-3 px-5 whitespace-nowrap">Matéria</th>
                  <th className="py-3 px-5 whitespace-nowrap">Pessoa</th>
                  <th className="py-3 px-5">Observação</th>
                  <th className="py-3 px-5 text-right whitespace-nowrap">Duração</th>
                  <th className="py-3 px-4 text-right whitespace-nowrap">Ação</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line text-sm">
                {filtered.map((ses) => {
                  const sub = subjectMap.get(ses.subjectId);
                  const partnerName =
                    ses.partnerKey === 'partner1' ? space.partner1Name : space.partner2Name;
                  const partnerTextClass =
                    ses.partnerKey === 'partner1' ? 'text-partner1' : 'text-partner2';

                  return (
                    <tr key={ses.id} className="hover:bg-canvas/60 transition-colors">
                      <td className="py-3 px-5 text-ink-muted whitespace-nowrap font-mono text-xs tabular-nums">
                        {formatDateKeyLabel(ses.dateKey)}
                      </td>
                      <td className="py-3 px-5 font-medium text-ink whitespace-nowrap">
                        <span className="inline-flex items-center gap-2">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{ backgroundColor: sub?.color || '#787A80' }}
                            aria-hidden="true"
                          />
                          <span>{ses.subjectName}</span>
                        </span>
                      </td>
                      <td className={`py-3 px-5 font-medium whitespace-nowrap ${partnerTextClass}`}>
                        {partnerName}
                      </td>
                      <td className="py-3 px-5 text-ink-muted max-w-xs truncate">
                        {ses.notes || (
                          <span className="text-ink-subtle">
                            {ses.source === 'timer' ? 'Cronômetro' : 'Registro manual'}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-5 text-right font-mono font-medium text-ink tabular-nums whitespace-nowrap">
                        {formatMinutes(ses.durationMinutes)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        {confirmDeleteId === ses.id ? (
                          <div className="inline-flex items-center gap-2 text-xs">
                            <button
                              type="button"
                              onClick={async () => {
                                await onDeleteSession(ses.id);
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
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(ses.id)}
                            aria-label="Excluir sessão"
                            className="p-1.5 rounded-md text-ink-subtle hover:text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
