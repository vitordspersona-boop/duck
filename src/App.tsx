import { useCallback, useEffect, useState, type CSSProperties } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, type User } from 'firebase/auth';
import { collection, doc, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import {
  BookOpen,
  CalendarCheck,
  ClipboardCheck,
  Clock,
  LayoutGrid,
  Plus,
} from 'lucide-react';
import { auth, db, googleProvider, handleFirestoreError, OperationType } from './lib/firebase';
import { loadGuardaMunicipalData } from './lib/examData';
import {
  createStudySession,
  createStudySpace,
  deleteSimuladoAttempt,
  deleteStudySession,
  deleteSubject,
  ensureUserProfile,
  findMySpaces,
  importEditalSubjects,
  joinSpaceByInviteCode,
  saveScheduleProgress,
  saveSimuladoAttempt,
  saveSubject,
  toggleSubjectArchived,
  unlinkPartnerFromSpace,
  updateSpaceSettings,
  upsertActiveTimer,
} from './lib/studyService';
import type {
  ActiveTimer,
  AppTab,
  GuardaMunicipalData,
  PartnerKey,
  ScheduleProgress,
  SimuladoAttempt,
  StudySession,
  StudySpace,
  Subject,
  SubjectAssignment,
  TimerMode,
} from './lib/types';
import {
  DEFAULT_PARTNER1_COLOR,
  DEFAULT_PARTNER2_COLOR,
  resolvePartnerColor,
} from './lib/validation';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LoginView } from './components/LoginView';
import { OnboardingSpaceView } from './components/OnboardingSpaceView';
import { OverviewTab } from './components/OverviewTab';
import { ScheduleTab } from './components/ScheduleTab';
import { SimuladosTab } from './components/SimuladosTab';
import { TimerTab } from './components/TimerTab';
import { SubjectsTab } from './components/SubjectsTab';
import { HistoryTab } from './components/HistoryTab';
import { LogSessionModal, SpaceSettingsModal, SubjectModal } from './components/Modals';

// Strictly 5 concise single-line nav links (Top Bar Contract)
const NAV_ITEMS: { id: AppTab; label: string; mobileLabel: string; icon: typeof LayoutGrid }[] = [
  { id: 'overview', label: 'Visão geral', mobileLabel: 'Início', icon: LayoutGrid },
  { id: 'schedule', label: 'Cronograma', mobileLabel: 'Plano', icon: CalendarCheck },
  { id: 'simulados', label: 'Simulados', mobileLabel: 'Simulados', icon: ClipboardCheck },
  { id: 'timer', label: 'Cronômetro', mobileLabel: 'Tempo', icon: Clock },
  { id: 'subjects', label: 'Matérias', mobileLabel: 'Matérias', icon: BookOpen },
];

function AppShell() {
  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [spaceLoading, setSpaceLoading] = useState(false);
  const [spaceId, setSpaceId] = useState<string | null>(null);
  const [space, setSpace] = useState<StudySpace | null>(null);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [sessions, setSessions] = useState<StudySession[]>([]);
  const [activeTimers, setActiveTimers] = useState<Partial<Record<PartnerKey, ActiveTimer>>>({});
  const [scheduleProgress, setScheduleProgress] = useState<
    Partial<Record<PartnerKey, ScheduleProgress>>
  >({});
  const [simuladoAttempts, setSimuladoAttempts] = useState<SimuladoAttempt[]>([]);

  // Guarda Municipal de Itaitinga dataset loaded lazily from /assets/aistudio/...
  const [examData, setExamData] = useState<GuardaMunicipalData | null>(null);
  const [examLoading, setExamLoading] = useState(false);
  const [examError, setExamError] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<AppTab>('overview');
  const [timerIntent, setTimerIntent] = useState<{ partner?: PartnerKey; subjectId?: string }>({});
  const [autoOpenSimulado, setAutoOpenSimulado] = useState<{
    id: number;
    partnerKey: PartnerKey;
  } | null>(null);

  const [logModalOpen, setLogModalOpen] = useState(false);
  const [logDefaultPartner, setLogDefaultPartner] = useState<PartnerKey>('partner1');
  const [subjectModalOpen, setSubjectModalOpen] = useState(false);
  const [editingSubject, setEditingSubject] = useState<Subject | null>(null);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);

  // Load Guarda Municipal dataset once signed in and opening schedule/simulados (or early prefetch)
  useEffect(() => {
    if (!spaceId || examData || examLoading) return;
    setExamLoading(true);
    loadGuardaMunicipalData()
      .then((data) => {
        setExamData(data);
        setExamError(null);
      })
      .catch((err) => {
        setExamError(err instanceof Error ? err.message : 'Erro ao carregar dados do edital.');
      })
      .finally(() => {
        setExamLoading(false);
      });
  }, [spaceId, examData, examLoading]);

  // Auth listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (!firebaseUser) {
        setSpaceId(null);
        setSpace(null);
        setSubjects([]);
        setSessions([]);
        setActiveTimers({});
        setScheduleProgress({});
        setSimuladoAttempts([]);
      }
    });
    return unsubscribe;
  }, []);

  // Load or discover active space once signed in
  const resolveUserSpace = useCallback(async (firebaseUser: User) => {
    setSpaceLoading(true);
    try {
      const profile = await ensureUserProfile(firebaseUser.displayName || 'Estudante');
      const spaces = await findMySpaces();
      if (spaces.length === 0) {
        setSpaceId(null);
        setSpace(null);
        return;
      }
      const preferred = spaces.find((s) => s.id === profile.activeSpaceId) || spaces[0];
      setSpaceId(preferred.id);
      setSpace(preferred);
    } finally {
      setSpaceLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authReady || !user) return;
    resolveUserSpace(user);
  }, [authReady, user?.uid, resolveUserSpace]);

  // Live Firestore subscriptions scoped to active space
  useEffect(() => {
    if (!authReady || !user || !spaceId) return;

    const unsubSpace = onSnapshot(
      doc(db, 'spaces', spaceId),
      (snap) => {
        if (snap.exists()) {
          setSpace(snap.data() as StudySpace);
        } else {
          setSpace(null);
          setSpaceId(null);
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, `spaces/${spaceId}`);
      }
    );

    const subjectsPath = `spaces/${spaceId}/subjects`;
    const unsubSubjects = onSnapshot(
      query(collection(db, subjectsPath), orderBy('name', 'asc'), limit(100)),
      (snap) => {
        setSubjects(snap.docs.map((d) => d.data() as Subject));
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, subjectsPath);
      }
    );

    const sessionsPath = `spaces/${spaceId}/sessions`;
    const unsubSessions = onSnapshot(
      query(collection(db, sessionsPath), orderBy('dateKey', 'desc'), limit(250)),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as StudySession);
        list.sort((a, b) => {
          if (a.dateKey !== b.dateKey) return b.dateKey.localeCompare(a.dateKey);
          const ta = a.createdAt?.toMillis?.() ?? 0;
          const tb = b.createdAt?.toMillis?.() ?? 0;
          return tb - ta;
        });
        setSessions(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, sessionsPath);
      }
    );

    const timersPath = `spaces/${spaceId}/activeTimers`;
    const unsubTimers = onSnapshot(
      query(collection(db, timersPath), limit(5)),
      (snap) => {
        const next: Partial<Record<PartnerKey, ActiveTimer>> = {};
        snap.docs.forEach((d) => {
          const data = d.data() as ActiveTimer;
          if (data.partnerKey === 'partner1' || data.partnerKey === 'partner2') {
            next[data.partnerKey] = data;
          }
        });
        setActiveTimers(next);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, timersPath);
      }
    );

    const schedulePath = `spaces/${spaceId}/scheduleProgress`;
    const unsubSchedule = onSnapshot(
      query(collection(db, schedulePath), limit(5)),
      (snap) => {
        const next: Partial<Record<PartnerKey, ScheduleProgress>> = {};
        snap.docs.forEach((d) => {
          const data = d.data() as ScheduleProgress;
          if (data.partnerKey === 'partner1' || data.partnerKey === 'partner2') {
            next[data.partnerKey] = data;
          }
        });
        setScheduleProgress(next);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, schedulePath);
      }
    );

    const attemptsPath = `spaces/${spaceId}/simuladoAttempts`;
    const unsubAttempts = onSnapshot(
      query(collection(db, attemptsPath), orderBy('dateKey', 'desc'), limit(100)),
      (snap) => {
        const list = snap.docs.map((d) => d.data() as SimuladoAttempt);
        list.sort((a, b) => {
          if (a.dateKey !== b.dateKey) return b.dateKey.localeCompare(a.dateKey);
          const ta = a.createdAt?.toMillis?.() ?? 0;
          const tb = b.createdAt?.toMillis?.() ?? 0;
          return tb - ta;
        });
        setSimuladoAttempts(list);
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, attemptsPath);
      }
    );

    return () => {
      unsubSpace();
      unsubSubjects();
      unsubSessions();
      unsubTimers();
      unsubSchedule();
      unsubAttempts();
    };
  }, [authReady, user?.uid, spaceId]);

  async function handleSignIn() {
    setAuthError(null);
    setAuthLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      if (code === 'auth/popup-closed-by-user') {
        setAuthError(null);
      } else {
        setAuthError('Não foi possível entrar com o Google. Tente novamente.');
      }
    } finally {
      setAuthLoading(false);
    }
  }

  async function handleSignOut() {
    setSettingsModalOpen(false);
    await signOut(auth);
  }

  async function handleCreateSpace(input: {
    name: string;
    partner1Name: string;
    partner2Name: string;
    partner1WeeklyGoalHours: number;
    partner2WeeklyGoalHours: number;
    partner1Color?: string;
    partner2Color?: string;
  }) {
    const created = await createStudySpace(input);
    setSpace(created);
    setSpaceId(created.id);
    setActiveTab('overview');
  }

  async function handleJoinSpace(code: string): Promise<string | null> {
    const res = await joinSpaceByInviteCode(code);
    if (!res.ok) return res.message;
    setSpaceId(res.spaceId);
    setActiveTab('overview');
    return null;
  }

  async function handleSaveSubject(input: {
    id?: string;
    name: string;
    category: string;
    color: string;
    assignedTo: SubjectAssignment;
    weeklyGoalHours: number;
    archived?: boolean;
  }) {
    if (!spaceId) return;
    await saveSubject(spaceId, input);
  }

  async function handleSyncTimer(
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
  ) {
    if (!spaceId) return;
    await upsertActiveTimer(spaceId, partnerKey, input, existsAlready);
  }

  // Loading auth gate
  if (!authReady) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center">
        <div className="text-sm text-ink-muted">Carregando...</div>
      </div>
    );
  }

  // Logged out
  if (!user) {
    return <LoginView onSignIn={handleSignIn} loading={authLoading} error={authError} />;
  }

  // Discovering space
  if (spaceLoading && !space) {
    return (
      <div className="min-h-screen bg-canvas flex items-center justify-center p-6">
        <div className="w-full max-w-[1160px] space-y-6 animate-pulse">
          <div className="h-10 w-56 rounded-lg bg-surface-muted" />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="h-44 rounded-xl bg-surface-muted" />
            <div className="h-44 rounded-xl bg-surface-muted" />
          </div>
          <div className="h-64 rounded-xl bg-surface-muted" />
        </div>
      </div>
    );
  }

  // Logged in, no couple space yet
  if (!space || !spaceId) {
    return (
      <OnboardingSpaceView
        defaultUserName={user.displayName || 'Você'}
        onCreateSpace={handleCreateSpace}
        onJoinSpace={handleJoinSpace}
        onSignOut={handleSignOut}
      />
    );
  }

  const p1Color = resolvePartnerColor(space.partner1Color, DEFAULT_PARTNER1_COLOR);
  const p2Color = resolvePartnerColor(space.partner2Color, DEFAULT_PARTNER2_COLOR);

  return (
    <div
      className="min-h-screen bg-canvas flex flex-col"
      style={
        {
          '--color-partner1': p1Color,
          '--color-partner2': p2Color,
        } as CSSProperties
      }
    >
      {/* Top Bar Contract: exactly 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 bg-canvas/95 backdrop-blur-xs border-b border-line">
        <div className="w-full max-w-[1200px] mx-auto px-5 md:px-8 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Brand wordmark (single text element) */}
          <button
            type="button"
            onClick={() => setActiveTab('overview')}
            className="font-display text-lg font-bold tracking-tight text-ink whitespace-nowrap shrink-0 cursor-pointer"
          >
            duck
          </button>

          {/* Zone 2: 5 concise single-line nav links */}
          <nav aria-label="Navegação principal" className="hidden md:flex items-center gap-6">
            {NAV_ITEMS.map((item) => {
              const active =
                activeTab === item.id || (activeTab === 'history' && item.id === 'overview');
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`py-1 text-sm font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer border-b-2 ${
                    active
                      ? 'text-ink border-partner1'
                      : 'text-ink-muted border-transparent hover:text-ink'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={() => {
                setLogDefaultPartner('partner1');
                setLogModalOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-ink text-white text-sm font-medium hover:bg-zinc-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>Registrar</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main workspace viewport */}
      <main className="flex-1 w-full max-w-[1200px] mx-auto px-5 md:px-8 pt-7 pb-24 md:pb-12">
        {activeTab === 'overview' && (
          <OverviewTab
            space={space}
            subjects={subjects}
            sessions={sessions}
            activeTimers={activeTimers}
            scheduleProgress={scheduleProgress}
            simuladoAttempts={simuladoAttempts}
            onOpenSettings={() => setSettingsModalOpen(true)}
            onOpenTimer={(partnerKey) => {
              setTimerIntent({ partner: partnerKey });
              setActiveTab('timer');
            }}
            onOpenNewSubject={() => {
              setEditingSubject(null);
              setSubjectModalOpen(true);
            }}
            onOpenLogModal={(partnerKey) => {
              setLogDefaultPartner(partnerKey || 'partner1');
              setLogModalOpen(true);
            }}
            onOpenHistory={() => setActiveTab('history')}
            onOpenSchedule={() => setActiveTab('schedule')}
            onOpenSimulados={() => setActiveTab('simulados')}
          />
        )}

        {activeTab === 'schedule' && (
          <ScheduleTab
            space={space}
            examData={examData}
            examLoading={examLoading}
            examError={examError}
            subjects={subjects}
            scheduleProgress={scheduleProgress}
            simuladoAttempts={simuladoAttempts}
            onToggleKeys={async (partnerKey, nextKeys) => {
              await saveScheduleProgress(
                spaceId,
                partnerKey,
                nextKeys,
                Boolean(scheduleProgress[partnerKey])
              );
            }}
            onImportSubjects={async (items) => {
              return importEditalSubjects(spaceId, subjects, items);
            }}
            onOpenSimulado={(simuladoId, partnerKey) => {
              setAutoOpenSimulado({ id: simuladoId, partnerKey });
              setActiveTab('simulados');
            }}
            onStartStudyTopic={(partnerKey, subjectId) => {
              setTimerIntent({ partner: partnerKey, subjectId });
              setActiveTab('timer');
            }}
          />
        )}

        {activeTab === 'simulados' && (
          <SimuladosTab
            space={space}
            examData={examData}
            examLoading={examLoading}
            examError={examError}
            subjects={subjects}
            attempts={simuladoAttempts}
            autoOpenSimulado={autoOpenSimulado}
            onClearAutoOpen={() => setAutoOpenSimulado(null)}
            onSaveAttempt={async (input) => {
              await saveSimuladoAttempt(spaceId, input);
            }}
            onDeleteAttempt={async (attemptId) => {
              await deleteSimuladoAttempt(spaceId, attemptId);
            }}
            onLogStudyTime={async (input) => {
              await createStudySession(spaceId, { ...input, source: 'timer' });
            }}
          />
        )}

        {activeTab === 'timer' && (
          <TimerTab
            space={space}
            subjects={subjects}
            activeTimers={activeTimers}
            initialPartner={timerIntent.partner}
            initialSubjectId={timerIntent.subjectId}
            onSyncTimer={handleSyncTimer}
            onSaveSession={async (input) => {
              await createStudySession(spaceId, input);
            }}
            onOpenNewSubject={() => {
              setEditingSubject(null);
              setSubjectModalOpen(true);
            }}
          />
        )}

        {activeTab === 'subjects' && (
          <SubjectsTab
            space={space}
            subjects={subjects}
            sessions={sessions}
            onOpenNewSubject={() => {
              setEditingSubject(null);
              setSubjectModalOpen(true);
            }}
            onEditSubject={(sub) => {
              setEditingSubject(sub);
              setSubjectModalOpen(true);
            }}
            onToggleArchive={async (sub) => {
              await toggleSubjectArchived(spaceId, sub);
            }}
            onDeleteSubject={async (id) => {
              await deleteSubject(spaceId, id);
            }}
            onStudySubject={(partnerKey, subjectId) => {
              setTimerIntent({ partner: partnerKey, subjectId });
              setActiveTab('timer');
            }}
          />
        )}

        {activeTab === 'history' && (
          <HistoryTab
            space={space}
            subjects={subjects}
            sessions={sessions}
            onDeleteSession={async (id) => {
              await deleteStudySession(spaceId, id);
            }}
            onOpenLogModal={() => {
              setLogDefaultPartner('partner1');
              setLogModalOpen(true);
            }}
            onBack={() => setActiveTab('overview')}
          />
        )}
      </main>

      {/* Mobile compact bottom tab navigation (<= 60px) */}
      <nav
        aria-label="Navegação móvel"
        className="md:hidden fixed inset-x-0 bottom-0 z-30 h-[60px] bg-surface border-t border-line grid grid-cols-5"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active =
            activeTab === item.id || (activeTab === 'history' && item.id === 'overview');
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium transition-colors cursor-pointer ${
                active ? 'text-partner1' : 'text-ink-muted'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span className="truncate max-w-full px-0.5">{item.mobileLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* Modals */}
      <LogSessionModal
        open={logModalOpen}
        onClose={() => setLogModalOpen(false)}
        space={space}
        subjects={subjects}
        defaultPartnerKey={logDefaultPartner}
        onOpenNewSubject={() => {
          setEditingSubject(null);
          setSubjectModalOpen(true);
        }}
        onSave={async (input) => {
          await createStudySession(spaceId, { ...input, source: 'manual' });
        }}
      />

      <SubjectModal
        open={subjectModalOpen}
        onClose={() => setSubjectModalOpen(false)}
        space={space}
        editingSubject={editingSubject}
        onSave={handleSaveSubject}
      />

      <SpaceSettingsModal
        open={settingsModalOpen}
        onClose={() => setSettingsModalOpen(false)}
        space={space}
        currentUid={user.uid}
        onUpdateSpace={async (input) => {
          await updateSpaceSettings(spaceId, input);
        }}
        onUnlinkPartner={async () => {
          await unlinkPartnerFromSpace(spaceId);
        }}
        onJoinOtherSpace={handleJoinSpace}
        onSignOut={handleSignOut}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppShell />
    </ErrorBoundary>
  );
}
