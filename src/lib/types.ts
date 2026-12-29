import type { Timestamp } from 'firebase/firestore';

export type PartnerKey = 'partner1' | 'partner2';
export type SubjectAssignment = 'partner1' | 'partner2' | 'both';
export type SessionSource = 'timer' | 'manual';
export type TimerMode = 'stopwatch' | 'pomodoro25' | 'pomodoro50';
export type TimerStatus = 'idle' | 'running' | 'paused';
export type AppTab = 'overview' | 'schedule' | 'simulados' | 'timer' | 'subjects' | 'history';

export interface UserProfile {
  uid: string;
  displayName: string;
  activeSpaceId: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface StudySpace {
  id: string;
  name: string;
  ownerUid: string;
  partnerUid: string;
  partner1Name: string;
  partner2Name: string;
  partner1WeeklyGoalMinutes: number;
  partner2WeeklyGoalMinutes: number;
  partner1Color?: string;
  partner2Color?: string;
  inviteCode: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface Subject {
  id: string;
  spaceId: string;
  name: string;
  category: string;
  color: string;
  assignedTo: SubjectAssignment;
  weeklyGoalMinutes: number;
  archived: boolean;
  createdBy: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export interface StudySession {
  id: string;
  spaceId: string;
  subjectId: string;
  subjectName: string;
  partnerKey: PartnerKey;
  durationMinutes: number;
  dateKey: string;
  notes: string;
  source: SessionSource;
  createdBy: string;
  createdAt?: Timestamp;
}

export interface ActiveTimer {
  partnerKey: PartnerKey;
  spaceId: string;
  subjectId: string;
  subjectName: string;
  mode: TimerMode;
  status: TimerStatus;
  startedAtMs: number;
  accumulatedSeconds: number;
  notes: string;
  updatedBy: string;
  updatedAt?: Timestamp;
}

export interface ScheduleProgress {
  partnerKey: PartnerKey;
  spaceId: string;
  completedKeys: string[];
  updatedBy: string;
  updatedAt?: Timestamp;
}

export interface SimuladoAttempt {
  id: string;
  spaceId: string;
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
  createdBy: string;
  createdAt?: Timestamp;
}

export interface EditalMateria {
  nome: string;
  questoes: number;
  peso: number;
  minimoAcertos: number;
}

export interface CronogramaDay {
  dia: number;
  especificos: string;
  portugues: string;
  outra: string;
  simulado: number | null;
}

export interface SimuladoQuestion {
  numero: number;
  materia: string;
  textoBase: string | null;
  enunciado: string;
  alternativas: string[];
  correta: number;
  comentario: string;
}

export interface Simulado {
  id: number;
  questoes: SimuladoQuestion[];
}

export interface GuardaMunicipalData {
  cargo: string;
  edital: string;
  materias: EditalMateria[];
  cronograma: CronogramaDay[];
  simulados: Simulado[];
}
