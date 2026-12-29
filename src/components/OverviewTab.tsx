import { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, Plus, Settings2, Users } from 'lucide-react';
import type {
  ActiveTimer,
  PartnerKey,
  ScheduleProgress,
  SimuladoAttempt,
  StudySession,
  StudySpace,
  Subject,
} from '../lib/types';
import { getElapsedSeconds } from '../lib/studyService';
import {
  calculateStreak,
  DEFAULT_PARTNER1_COLOR,
  DEFAULT_PARTNER2_COLOR,
  formatDateKeyLabel,
  formatMinutes,
  formatSecondsClock,
  formatWeekRangeLabel,
  getCurrentWeekDays,
  getTodayDateKey,
  resolvePartnerColor,
} from '../lib/validation';

interface OverviewTabProps {
  space: StudySpace;
  subjects: Subject[];
  sessions: StudySession[];
  activeTimers: Partial<Record<PartnerKey, ActiveTimer>>;
  scheduleProgress: Partial<Record<PartnerKey, ScheduleProgress>>;
  simuladoAttempts: SimuladoAttempt[];
  onOpenSettings: () => void;
  onOpenTimer: (partnerKey?: PartnerKey) => void;
  onOpenNewSubject: () => void;
  onOpenLogModal: (partnerKey?: PartnerKey) => void;
  onOpenHistory: () => void;
  onOpenSchedule: () => void;
  onOpenSimulados: () => void;
}

export function OverviewTab({
  space,
  subjects,
  sessions,
  activeTimers,
  scheduleProgress,
  simuladoAttempts,
  onOpenSettings,
  onOpenTimer,
  onOpenNewSubject,
  onOpenLogModal,
  onOpenHistory,
  onOpenSchedule,
  onOpenSimulados,
}: OverviewTabProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const hasRunningTimer =
    activeTimers.partner1?.status === 'running' || activeTimers.partner2?.status === 'running';

  useEffect(() => {
    if (!hasRunningTimer) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [hasRunningTimer]);

  const weekDays = useMemo(() => getCurrentWeekDays(), []);
  const weekDateSet = useMemo(() => new Set(weekDays.map((d) => d.dateKey)), [weekDays]);
  const todayKey = getTodayDateKey();

  const stats = useMemo(() => {
    const p1Week = sessions
      .filter((s) => s.partnerKey === 'partner1' && weekDateSet.has(s.dateKey))
      .reduce((sum, s) => sum + s.durationMinutes, 0);
    const p2Week = sessions
      .filter((s) => s.partnerKey === 'partner2' && weekDateSet.has(s.dateKey))
      .reduce((sum, s) => sum + s.durationMinutes, 0);
    const p1Today = sessions
      .filter((s) => s.partnerKey === 'partner1' && s.dateKey === todayKey)
      .reduce((sum, s) => sum + s.durationMinutes, 0);
    const p2Today = sessions
      .filter((s) => s.partnerKey === 'partner2' && s.dateKey === todayKey)
      .reduce((sum, s) => sum + s.durationMinutes, 0);

    const chartData = weekDays.map((day) => {
      const p1Min = sessions
        .filter((s) => s.partnerKey === 'partner1' && s.dateKey === day.dateKey)
        .reduce((sum, s) => sum + s.durationMinutes, 0);
      const p2Min = sessions
        .filter((s) => s.partnerKey === 'partner2' && s.dateKey === day.dateKey)
        .reduce((sum, s) => sum + s.durationMinutes, 0);
      return {
        label: day.label,
        shortDate: day.shortDate,
        partner1Hours: Math.round((p1Min / 60) * 100) / 100,
        partner2Hours: Math.round((p2Min / 60) * 100) / 100,
        partner1Minutes: p1Min,
        partner2Minutes: p2Min,
      };
    });

    const subjectBreakdown = subjects
      .filter((s) => !s.archived)
      .map((sub) => {
        const subWeekP1 = sessions
          .filter((s) => s.subjectId === sub.id && s.partnerKey === 'partner1' && weekDateSet.has(s.dateKey))
          .reduce((sum, s) => sum + s.durationMinutes, 0);
        const subWeekP2 = sessions
          .filter((s) => s.subjectId === sub.id && s.partnerKey === 'partner2' && weekDateSet.has(s.dateKey))
          .reduce((sum, s) => sum + s.durationMinutes, 0);
        return {
          subject: sub,
          partner1Minutes: subWeekP1,
          partner2Minutes: subWeekP2,
          totalMinutes: subWeekP1 + subWeekP2,
        };
      })
      .sort((a, b) => b.totalMinutes - a.totalMinutes);

    return {
      p1Week,
      p2Week,
      p1Today,
      p2Today,
      combinedWeek: p1Week + p2Week,
      p1Streak: calculateStreak(sessions, 'partner1'),
      p2Streak: calculateStreak(sessions, 'partner2'),
      chartData,
      subjectBreakdown,
      recent: sessions.slice(0, 6),
    };
  }, [sessions, subjects, weekDays, weekDateSet, todayKey]);

  const p1Color = resolvePartnerColor(space.partner1Color, DEFAULT_PARTNER1_COLOR);
  const p2Color = resolvePartnerColor(space.partner2Color, DEFAULT_PARTNER2_COLOR);

  const partnerCards: {
    key: PartnerKey;
    name: string;
    accentClass: string;
    barColor: string;
    weekMinutes: number;
    todayMinutes: number;
    goalMinutes: number;
    streak: number;
    timer?: ActiveTimer;
  }[] = [
    {
      key: 'partner1',
      name: space.partner1Name,
      accentClass: 'text-partner1',
      barColor: p1Color,
      weekMinutes: stats.p1Week,
      todayMinutes: stats.p1Today,
      goalMinutes: space.partner1WeeklyGoalMinutes,
      streak: stats.p1Streak,
      timer: activeTimers.partner1,
    },
    {
      key: 'partner2',
      name: space.partner2Name,
      accentClass: 'text-partner2',
      barColor: p2Color,
      weekMinutes: stats.p2Week,
      todayMinutes: stats.p2Today,
      goalMinutes: space.partner2WeeklyGoalMinutes,
      streak: stats.p2Streak,
      timer: activeTimers.partner2,
    },
  ];

  const subjectMap = useMemo(() => {
    const map = new Map<string, Subject>();
    subjects.forEach((s) => map.set(s.id, s));
    return map;
  }, [subjects]);

  return (
    <div className="space-y-8">
      {/* Couple workspace strip */}
      <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-5 pb-6 border-b border-line">
        <div className="flex items-center gap-4 min-w-0">
          <div className="w-16 h-16 md:w-[72px] md:h-[72px] rounded-xl overflow-hidden border border-line bg-surface-muted shrink-0">
            {!imgFailed ? (
              <img
                src="/assets/aistudio/image_065eb158.png"
                alt={`${space.partner1Name} e ${space.partner2Name}`}
                referrerPolicy="no-referrer"
                onError={() => setImgFailed(true)}
                className="w-full h-full object-cover object-[center_22%]"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center bg-partner1-soft">
                <Users className="w-6 h-6 text-partner1" />
              </div>
            )}
          </div>
          <div className="min-w-0">
            <h1 className="font-display text-xl md:text-2xl font-bold text-ink tracking-tight truncate">
              {space.name}
            </h1>
            <p className="mt-1 text-sm text-ink-muted flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span>Semana {formatWeekRangeLabel()}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">
                {formatMinutes(stats.combinedWeek)} juntos
              </span>
              {!space.partnerUid && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-partner1 font-medium">
                    Convite: <code className="font-mono">{space.inviteCode}</code>
                  </span>
                </>
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onOpenSettings}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-line bg-surface text-sm font-medium text-ink hover:bg-surface-muted transition-colors cursor-pointer whitespace-nowrap"
          >
            <Settings2 className="w-4 h-4 text-ink-muted" />
            <span>Configurar dupla</span>
          </button>
        </div>
      </section>

      {/* Dual Partner Comparison Cards (Focal Anchor) */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {partnerCards.map((p) => {
          const pct = p.goalMinutes > 0 ? Math.min(100, Math.round((p.weekMinutes / p.goalMinutes) * 100)) : 0;
          const isRunning = p.timer?.status === 'running';
          const elapsed = getElapsedSeconds(p.timer, nowMs);

          return (
            <article
              key={p.key}
              className="bg-surface border border-line rounded-xl p-6 flex flex-col justify-between"
            >
              <div>
                <div className="flex items-baseline justify-between gap-4">
                  <h2 className={`font-display text-lg font-semibold ${p.accentClass} truncate`}>
                    {p.name}
                  </h2>
                  <span className="text-xs text-ink-muted font-mono tabular-nums whitespace-nowrap">
                    {pct}% da meta
                  </span>
                </div>

                <div className="mt-4 flex items-baseline gap-3">
                  <span className="font-mono text-3xl md:text-4xl font-semibold text-ink tabular-nums tracking-tight">
                    {formatMinutes(p.weekMinutes)}
                  </span>
                  <span className="text-sm text-ink-subtle font-mono tabular-nums">
                    / {formatMinutes(p.goalMinutes)}
                  </span>
                </div>

                {/* Progress hairline bar */}
                <div className="mt-4 h-2 w-full rounded-full bg-surface-muted overflow-hidden">
                  <div
                    className="h-full rounded-full transition-[width] duration-300"
                    style={{ width: `${pct}%`, backgroundColor: p.barColor }}
                  />
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-ink-muted">
                  <span>
                    Hoje: <strong className="font-mono tabular-nums text-ink font-medium">{formatMinutes(p.todayMinutes)}</strong>
                  </span>
                  <span aria-hidden="true">·</span>
                  <span>
                    Sequência: <strong className="font-mono tabular-nums text-ink font-medium">{p.streak} {p.streak === 1 ? 'dia' : 'dias'}</strong>
                  </span>
                </div>
              </div>

              <div className="mt-5 pt-4 border-t border-line flex items-center justify-between gap-4">
                {isRunning && p.timer ? (
                  <button
                    type="button"
                    onClick={() => onOpenTimer(p.key)}
                    className="text-sm font-medium text-ink hover:underline flex items-center gap-2 cursor-pointer min-w-0"
                  >
                    <span className="truncate">
                      Estudando {p.timer.subjectName || 'agora'}
                    </span>
                    <span className="font-mono tabular-nums shrink-0" style={{ color: p.barColor }}>
                      {formatSecondsClock(elapsed)}
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => onOpenTimer(p.key)}
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-ink-muted hover:text-ink transition-colors cursor-pointer"
                  >
                    <span>Iniciar cronômetro</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onOpenLogModal(p.key)}
                  className="text-sm font-medium text-ink hover:underline cursor-pointer whitespace-nowrap shrink-0"
                >
                  + Registrar
                </button>
              </div>
            </article>
          );
        })}
      </section>

      {/* Edital 03/2026 — Guarda Municipal de Itaitinga summary strip */}
      <section className="bg-surface border border-line rounded-xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="min-w-0">
          <p className="text-xs font-medium text-partner1">Edital 03/2026</p>
          <h2 className="mt-1 font-display text-lg font-semibold text-ink">
            Guarda Municipal de Itaitinga
          </h2>
          <p className="mt-1.5 text-sm text-ink-muted flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>
              Cronograma:{' '}
              <strong className="font-mono tabular-nums text-partner1 font-medium">
                {space.partner1Name} {Math.round(((scheduleProgress.partner1?.completedKeys?.length || 0) / 90) * 100)}%
              </strong>
              <span aria-hidden="true"> · </span>
              <strong className="font-mono tabular-nums text-partner2 font-medium">
                {space.partner2Name} {Math.round(((scheduleProgress.partner2?.completedKeys?.length || 0) / 90) * 100)}%
              </strong>
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {simuladoAttempts.length} {simuladoAttempts.length === 1 ? 'simulado feito' : 'simulados feitos'}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onOpenSchedule}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-line bg-canvas text-sm font-medium text-ink hover:bg-surface-muted transition-colors cursor-pointer whitespace-nowrap"
          >
            <span>Ver cronograma</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onOpenSimulados}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-partner1 text-white text-sm font-medium hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap"
          >
            <span>Abrir simulados</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </section>

      {/* Weekly Comparison Bar Chart */}
      <section className="bg-surface border border-line rounded-xl p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
          <div>
            <h2 className="font-display text-lg font-semibold text-ink">Tempo diário na semana</h2>
            <p className="text-sm text-ink-muted">Comparativo de horas estudadas entre segunda e domingo</p>
          </div>
          <div className="flex items-center gap-5 text-sm text-ink-muted">
            <span className="inline-flex items-center gap-2 whitespace-nowrap">
              <span className="w-3 h-3 rounded-xs bg-partner1 inline-block" aria-hidden="true" />
              <span>{space.partner1Name}</span>
            </span>
            <span className="inline-flex items-center gap-2 whitespace-nowrap">
              <span className="w-3 h-3 rounded-xs bg-partner2 inline-block" aria-hidden="true" />
              <span>{space.partner2Name}</span>
            </span>
          </div>
        </div>

        <div className="h-[250px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={stats.chartData} barGap={6} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E4E2DC" vertical={false} />
              <XAxis
                dataKey="label"
                axisLine={false}
                tickLine={false}
                tick={{ fill: '#5C5E63', fontSize: 12 }}
              />
              <YAxis
                axisLine={false}
                tickLine={false}
                tick={{ fill: '#787A80', fontSize: 12 }}
                tickFormatter={(v) => `${v}h`}
              />
              <Tooltip
                cursor={{ fill: '#F1F0EC' }}
                contentStyle={{
                  backgroundColor: '#FFFFFF',
                  border: '1px solid #E4E2DC',
                  borderRadius: '8px',
                  fontSize: '12px',
                  boxShadow: '0 4px 12px rgba(0,0,0,0.06)',
                }}
                labelFormatter={(label, payload) => {
                  const row = payload?.[0]?.payload as { shortDate?: string } | undefined;
                  return row?.shortDate ? `${label} · ${row.shortDate}` : String(label);
                }}
                formatter={(value, name, item) => {
                  const payload = item?.payload as { partner1Minutes: number; partner2Minutes: number } | undefined;
                  if (name === 'partner1Hours') {
                    return [formatMinutes(payload?.partner1Minutes ?? Number(value) * 60), space.partner1Name];
                  }
                  return [formatMinutes(payload?.partner2Minutes ?? Number(value) * 60), space.partner2Name];
                }}
              />
              <Bar dataKey="partner1Hours" fill={p1Color} radius={[4, 4, 0, 0]} maxBarSize={26} />
              <Bar dataKey="partner2Hours" fill={p2Color} radius={[4, 4, 0, 0]} maxBarSize={26} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Bottom 2-column breakdown: Subjects + Recent Sessions */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-6 bg-surface border border-line rounded-xl p-6">
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-line">
            <h2 className="font-display text-lg font-semibold text-ink">Matérias da semana</h2>
            <button
              type="button"
              onClick={onOpenNewSubject}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-partner1 hover:underline cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>Nova matéria</span>
            </button>
          </div>

          {stats.subjectBreakdown.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm text-ink-muted">
                Nenhuma matéria cadastrada ainda. Adicionem as disciplinas que vocês estão estudando.
              </p>
              <button
                type="button"
                onClick={onOpenNewSubject}
                className="mt-4 px-4 py-2 rounded-lg bg-ink text-white text-sm font-medium hover:bg-zinc-800 transition-colors cursor-pointer"
              >
                Cadastrar primeira matéria
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {stats.subjectBreakdown.slice(0, 6).map(({ subject, partner1Minutes, partner2Minutes, totalMinutes }) => {
                const maxBar = Math.max(totalMinutes, subject.weeklyGoalMinutes || 60);
                const pct = Math.min(100, Math.round((totalMinutes / maxBar) * 100));
                return (
                  <li key={subject.id} className="py-3.5">
                    <div className="flex items-baseline justify-between gap-3">
                      <div className="min-w-0">
                        <span className="font-medium text-sm text-ink truncate block">{subject.name}</span>
                        <span className="text-xs text-ink-subtle">
                          {subject.category}
                          <span aria-hidden="true"> · </span>
                          {space.partner1Name}: <span className="font-mono tabular-nums">{formatMinutes(partner1Minutes)}</span>
                          <span aria-hidden="true"> · </span>
                          {space.partner2Name}: <span className="font-mono tabular-nums">{formatMinutes(partner2Minutes)}</span>
                        </span>
                      </div>
                      <span className="font-mono text-sm font-medium text-ink tabular-nums whitespace-nowrap shrink-0">
                        {formatMinutes(totalMinutes)}
                      </span>
                    </div>
                    <div className="mt-2 h-1.5 w-full rounded-full bg-surface-muted overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${pct}%`, backgroundColor: subject.color }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <div className="lg:col-span-6 bg-surface border border-line rounded-xl p-6">
          <div className="flex items-center justify-between gap-4 pb-4 border-b border-line">
            <h2 className="font-display text-lg font-semibold text-ink">Sessões recentes</h2>
            <button
              type="button"
              onClick={onOpenHistory}
              className="text-sm font-medium text-ink-muted hover:text-ink cursor-pointer whitespace-nowrap"
            >
              Ver histórico
            </button>
          </div>

          {stats.recent.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm text-ink-muted">
                As sessões salvas no cronômetro ou registradas manualmente aparecerão aqui.
              </p>
              <button
                type="button"
                onClick={() => onOpenLogModal('partner1')}
                className="mt-4 px-4 py-2 rounded-lg border border-line text-ink text-sm font-medium hover:bg-surface-muted transition-colors cursor-pointer"
              >
                Registrar primeira sessão
              </button>
            </div>
          ) : (
            <ul className="divide-y divide-line">
              {stats.recent.map((ses) => {
                const sub = subjectMap.get(ses.subjectId);
                const partnerName = ses.partnerKey === 'partner1' ? space.partner1Name : space.partner2Name;
                const partnerColor = ses.partnerKey === 'partner1' ? 'text-partner1' : 'text-partner2';
                return (
                  <li key={ses.id} className="py-3 flex items-center justify-between gap-4">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="w-2 h-2 rounded-full shrink-0"
                          style={{ backgroundColor: sub?.color || '#787A80' }}
                          aria-hidden="true"
                        />
                        <span className="text-sm font-medium text-ink truncate">{ses.subjectName}</span>
                      </div>
                      <p className="mt-0.5 text-xs text-ink-subtle truncate">
                        <span className={`font-medium ${partnerColor}`}>{partnerName}</span>
                        <span aria-hidden="true"> · </span>
                        <span>{formatDateKeyLabel(ses.dateKey)}</span>
                        {ses.notes ? (
                          <>
                            <span aria-hidden="true"> · </span>
                            <span>{ses.notes}</span>
                          </>
                        ) : null}
                      </p>
                    </div>
                    <span className="font-mono text-sm font-medium text-ink tabular-nums whitespace-nowrap shrink-0">
                      {formatMinutes(ses.durationMinutes)}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>
    </div>
  );
}
