import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './firebase';
import type {
  ActiveTimer,
  PartnerKey,
  SessionSource,
  StudySession,
  StudySpace,
  Subject,
  SubjectAssignment,
  TimerMode,
  TimerStatus,
  UserProfile,
} from './types';
import {
  clampInt,
  clampText,
  DEFAULT_PARTNER1_COLOR,
  DEFAULT_PARTNER2_COLOR,
  generateInviteCode,
  generateSafeId,
  resolvePartnerColor,
  SCHEMA_LIMITS,
  SUBJECT_COLORS,
} from './validation';

function requireUid(): string {
  const uid = auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Usuário não autenticado.');
  }
  return uid;
}

export async function ensureUserProfile(displayNameFallback: string): Promise<UserProfile> {
  const uid = requireUid();
  const path = `users/${uid}`;
  try {
    const ref = doc(db, 'users', uid);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }
    const cleanName = clampText(displayNameFallback || 'Estudante', SCHEMA_LIMITS.DISPLAY_NAME_MAX);
    const profileData = {
      uid,
      displayName: cleanName || 'Estudante',
      activeSpaceId: '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, profileData);
    return {
      uid,
      displayName: profileData.displayName,
      activeSpaceId: '',
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function setActiveSpaceId(spaceId: string): Promise<void> {
  const uid = requireUid();
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      activeSpaceId: spaceId,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function findMySpaces(): Promise<StudySpace[]> {
  const uid = requireUid();
  const results = new Map<string, StudySpace>();
  try {
    const qOwner = query(collection(db, 'spaces'), where('ownerUid', '==', uid), limit(5));
    const qPartner = query(collection(db, 'spaces'), where('partnerUid', '==', uid), limit(5));
    const [ownerSnap, partnerSnap] = await Promise.all([getDocs(qOwner), getDocs(qPartner)]);
    ownerSnap.forEach((d) => results.set(d.id, d.data() as StudySpace));
    partnerSnap.forEach((d) => results.set(d.id, d.data() as StudySpace));
    return Array.from(results.values());
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'spaces');
  }
}

export async function createStudySpace(input: {
  name: string;
  partner1Name: string;
  partner2Name: string;
  partner1WeeklyGoalHours: number;
  partner2WeeklyGoalHours: number;
  partner1Color?: string;
  partner2Color?: string;
}): Promise<StudySpace> {
  const uid = requireUid();
  const spaceId = generateSafeId('space');
  const inviteCode = generateInviteCode();

  const spacePayload = {
    id: spaceId,
    name: clampText(input.name, SCHEMA_LIMITS.SPACE_NAME_MAX) || 'duck',
    ownerUid: uid,
    partnerUid: '',
    partner1Name: clampText(input.partner1Name, SCHEMA_LIMITS.PARTNER_NAME_MAX) || 'Você',
    partner2Name: clampText(input.partner2Name, SCHEMA_LIMITS.PARTNER_NAME_MAX) || 'Namorada',
    partner1WeeklyGoalMinutes: clampInt(
      input.partner1WeeklyGoalHours * 60,
      SCHEMA_LIMITS.GOAL_WEEKLY_MIN,
      SCHEMA_LIMITS.GOAL_WEEKLY_MAX
    ),
    partner2WeeklyGoalMinutes: clampInt(
      input.partner2WeeklyGoalHours * 60,
      SCHEMA_LIMITS.GOAL_WEEKLY_MIN,
      SCHEMA_LIMITS.GOAL_WEEKLY_MAX
    ),
    partner1Color: resolvePartnerColor(input.partner1Color, DEFAULT_PARTNER1_COLOR),
    partner2Color: resolvePartnerColor(input.partner2Color, DEFAULT_PARTNER2_COLOR),
    inviteCode,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  const invitePayload = {
    code: inviteCode,
    spaceId,
    ownerUid: uid,
    createdAt: serverTimestamp(),
  };

  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'spaces', spaceId), spacePayload);
    batch.set(doc(db, 'invites', inviteCode), invitePayload);
    batch.update(doc(db, 'users', uid), {
      activeSpaceId: spaceId,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();

    return {
      ...spacePayload,
      createdAt: undefined,
      updatedAt: undefined,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `spaces/${spaceId}`);
  }
}

export async function joinSpaceByInviteCode(rawCode: string): Promise<{ ok: true; spaceId: string } | { ok: false; message: string }> {
  const uid = requireUid();
  const code = rawCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (!SCHEMA_LIMITS.INVITE_CODE_REGEX.test(code)) {
    return { ok: false, message: 'Código inválido. Use o código de 8 letras e números.' };
  }

  let inviteData: { spaceId: string; ownerUid: string } | null = null;
  try {
    const inviteSnap = await getDoc(doc(db, 'invites', code));
    if (!inviteSnap.exists()) {
      return { ok: false, message: 'Código de convite não encontrado.' };
    }
    inviteData = inviteSnap.data() as { spaceId: string; ownerUid: string };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, `invites/${code}`);
  }

  if (inviteData.ownerUid === uid) {
    return { ok: false, message: 'Este código já pertence ao seu próprio espaço.' };
  }

  try {
    await updateDoc(doc(db, 'spaces', inviteData.spaceId), {
      partnerUid: uid,
      updatedAt: serverTimestamp(),
    });
    await setActiveSpaceId(inviteData.spaceId);
    return { ok: true, spaceId: inviteData.spaceId };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('insufficient')) {
      return {
        ok: false,
        message: 'Não foi possível entrar. Talvez este espaço já tenha uma segunda conta conectada.',
      };
    }
    handleFirestoreError(error, OperationType.UPDATE, `spaces/${inviteData.spaceId}`);
  }
}

export async function updateSpaceSettings(
  spaceId: string,
  input: {
    name: string;
    partner1Name: string;
    partner2Name: string;
    partner1WeeklyGoalHours: number;
    partner2WeeklyGoalHours: number;
    partner1Color: string;
    partner2Color: string;
  }
): Promise<void> {
  const path = `spaces/${spaceId}`;
  try {
    await updateDoc(doc(db, 'spaces', spaceId), {
      name: clampText(input.name, SCHEMA_LIMITS.SPACE_NAME_MAX) || 'duck',
      partner1Name: clampText(input.partner1Name, SCHEMA_LIMITS.PARTNER_NAME_MAX) || 'Você',
      partner2Name: clampText(input.partner2Name, SCHEMA_LIMITS.PARTNER_NAME_MAX) || 'Namorada',
      partner1WeeklyGoalMinutes: clampInt(
        input.partner1WeeklyGoalHours * 60,
        SCHEMA_LIMITS.GOAL_WEEKLY_MIN,
        SCHEMA_LIMITS.GOAL_WEEKLY_MAX
      ),
      partner2WeeklyGoalMinutes: clampInt(
        input.partner2WeeklyGoalHours * 60,
        SCHEMA_LIMITS.GOAL_WEEKLY_MIN,
        SCHEMA_LIMITS.GOAL_WEEKLY_MAX
      ),
      partner1Color: resolvePartnerColor(input.partner1Color, DEFAULT_PARTNER1_COLOR),
      partner2Color: resolvePartnerColor(input.partner2Color, DEFAULT_PARTNER2_COLOR),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function unlinkPartnerFromSpace(spaceId: string): Promise<void> {
  const path = `spaces/${spaceId}`;
  try {
    await updateDoc(doc(db, 'spaces', spaceId), {
      partnerUid: '',
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function saveSubject(
  spaceId: string,
  input: {
    id?: string;
    name: string;
    category: string;
    color: string;
    assignedTo: SubjectAssignment;
    weeklyGoalHours: number;
    archived?: boolean;
  }
): Promise<string> {
  const uid = requireUid();
  const isEdit = Boolean(input.id);
  const subjectId = input.id || generateSafeId('sub');
  const path = `spaces/${spaceId}/subjects/${subjectId}`;

  const cleanColor = SCHEMA_LIMITS.HEX_COLOR_REGEX.test(input.color)
    ? input.color.toUpperCase()
    : SUBJECT_COLORS[0];

  try {
    if (isEdit) {
      await updateDoc(doc(db, 'spaces', spaceId, 'subjects', subjectId), {
        name: clampText(input.name, SCHEMA_LIMITS.SUBJECT_NAME_MAX) || 'Matéria',
        category: clampText(input.category, SCHEMA_LIMITS.CATEGORY_MAX) || 'Outro',
        color: cleanColor,
        assignedTo: input.assignedTo,
        weeklyGoalMinutes: clampInt(input.weeklyGoalHours * 60, 0, SCHEMA_LIMITS.SUBJECT_GOAL_MAX),
        archived: Boolean(input.archived),
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(doc(db, 'spaces', spaceId, 'subjects', subjectId), {
        id: subjectId,
        spaceId,
        name: clampText(input.name, SCHEMA_LIMITS.SUBJECT_NAME_MAX) || 'Matéria',
        category: clampText(input.category, SCHEMA_LIMITS.CATEGORY_MAX) || 'Outro',
        color: cleanColor,
        assignedTo: input.assignedTo,
        weeklyGoalMinutes: clampInt(input.weeklyGoalHours * 60, 0, SCHEMA_LIMITS.SUBJECT_GOAL_MAX),
        archived: false,
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return subjectId;
  } catch (error) {
    handleFirestoreError(error, isEdit ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function toggleSubjectArchived(spaceId: string, subject: Subject): Promise<void> {
  const path = `spaces/${spaceId}/subjects/${subject.id}`;
  try {
    await updateDoc(doc(db, 'spaces', spaceId, 'subjects', subject.id), {
      archived: !subject.archived,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteSubject(spaceId: string, subjectId: string): Promise<void> {
  const path = `spaces/${spaceId}/subjects/${subjectId}`;
  try {
    await deleteDoc(doc(db, 'spaces', spaceId, 'subjects', subjectId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function createStudySession(
  spaceId: string,
  input: {
    subjectId: string;
    subjectName: string;
    partnerKey: PartnerKey;
    durationMinutes: number;
    dateKey: string;
    notes: string;
    source: SessionSource;
  }
): Promise<string> {
  const uid = requireUid();
  const sessionId = generateSafeId('ses');
  const path = `spaces/${spaceId}/sessions/${sessionId}`;

  try {
    await setDoc(doc(db, 'spaces', spaceId, 'sessions', sessionId), {
      id: sessionId,
      spaceId,
      subjectId: input.subjectId,
      subjectName: clampText(input.subjectName, SCHEMA_LIMITS.SUBJECT_NAME_MAX) || 'Matéria',
      partnerKey: input.partnerKey,
      durationMinutes: clampInt(
        input.durationMinutes,
        SCHEMA_LIMITS.SESSION_DURATION_MIN,
        SCHEMA_LIMITS.SESSION_DURATION_MAX
      ),
      dateKey: SCHEMA_LIMITS.DATE_KEY_REGEX.test(input.dateKey) ? input.dateKey : new Date().toISOString().slice(0, 10),
      notes: clampText(input.notes, SCHEMA_LIMITS.NOTES_MAX),
      source: input.source,
      createdBy: uid,
      createdAt: serverTimestamp(),
    });
    return sessionId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateStudySession(
  spaceId: string,
  session: StudySession,
  patch: {
    partnerKey: PartnerKey;
    durationMinutes: number;
    dateKey: string;
    notes: string;
  }
): Promise<void> {
  const path = `spaces/${spaceId}/sessions/${session.id}`;
  try {
    await updateDoc(doc(db, 'spaces', spaceId, 'sessions', session.id), {
      partnerKey: patch.partnerKey,
      durationMinutes: clampInt(
        patch.durationMinutes,
        SCHEMA_LIMITS.SESSION_DURATION_MIN,
        SCHEMA_LIMITS.SESSION_DURATION_MAX
      ),
      dateKey: SCHEMA_LIMITS.DATE_KEY_REGEX.test(patch.dateKey) ? patch.dateKey : session.dateKey,
      notes: clampText(patch.notes, SCHEMA_LIMITS.NOTES_MAX),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteStudySession(spaceId: string, sessionId: string): Promise<void> {
  const path = `spaces/${spaceId}/sessions/${sessionId}`;
  try {
    await deleteDoc(doc(db, 'spaces', spaceId, 'sessions', sessionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function upsertActiveTimer(
  spaceId: string,
  partnerKey: PartnerKey,
  input: {
    subjectId: string;
    subjectName: string;
    mode: TimerMode;
    status: TimerStatus;
    startedAtMs: number;
    accumulatedSeconds: number;
    notes: string;
  },
  existsAlready: boolean
): Promise<void> {
  const uid = requireUid();
  const path = `spaces/${spaceId}/activeTimers/${partnerKey}`;
  const payload = {
    subjectId: input.subjectId || '',
    subjectName: clampText(input.subjectName, SCHEMA_LIMITS.SUBJECT_NAME_MAX),
    mode: input.mode,
    status: input.status,
    startedAtMs: Math.max(0, Math.floor(input.startedAtMs)),
    accumulatedSeconds: clampInt(input.accumulatedSeconds, 0, SCHEMA_LIMITS.TIMER_ACCUMULATED_MAX),
    notes: clampText(input.notes, SCHEMA_LIMITS.NOTES_MAX),
    updatedBy: uid,
    updatedAt: serverTimestamp(),
  };

  try {
    const ref = doc(db, 'spaces', spaceId, 'activeTimers', partnerKey);
    if (existsAlready) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, {
        partnerKey,
        spaceId,
        ...payload,
      });
    }
  } catch (error) {
    handleFirestoreError(error, existsAlready ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export function getElapsedSeconds(timer: ActiveTimer | undefined, nowMs: number): number {
  if (!timer) return 0;
  if (timer.status === 'running' && timer.startedAtMs > 0) {
    const delta = Math.max(0, Math.floor((nowMs - timer.startedAtMs) / 1000));
    return Math.min(SCHEMA_LIMITS.TIMER_ACCUMULATED_MAX, timer.accumulatedSeconds + delta);
  }
  return timer.accumulatedSeconds;
}

export async function saveScheduleProgress(
  spaceId: string,
  partnerKey: PartnerKey,
  completedKeys: string[],
  existsAlready: boolean
): Promise<void> {
  const uid = requireUid();
  const path = `spaces/${spaceId}/scheduleProgress/${partnerKey}`;
  const cleanKeys = Array.from(new Set(completedKeys.filter((k) => k.length > 0 && k.length <= 24))).slice(0, 90);
  try {
    const ref = doc(db, 'spaces', spaceId, 'scheduleProgress', partnerKey);
    if (existsAlready) {
      await updateDoc(ref, {
        completedKeys: cleanKeys,
        updatedBy: uid,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(ref, {
        partnerKey,
        spaceId,
        completedKeys: cleanKeys,
        updatedBy: uid,
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, existsAlready ? OperationType.UPDATE : OperationType.CREATE, path);
  }
}

export async function saveSimuladoAttempt(
  spaceId: string,
  input: {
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
  }
): Promise<string> {
  const uid = requireUid();
  const attemptId = generateSafeId('sim');
  const path = `spaces/${spaceId}/simuladoAttempts/${attemptId}`;
  const normalizedAnswers = Array.from({ length: 50 }, (_, idx) => {
    const val = input.answers[idx];
    return typeof val === 'number' && val >= 0 && val <= 4 ? Math.floor(val) : -1;
  });

  try {
    await setDoc(doc(db, 'spaces', spaceId, 'simuladoAttempts', attemptId), {
      id: attemptId,
      spaceId,
      simuladoId: clampInt(input.simuladoId, 1, 8),
      partnerKey: input.partnerKey,
      totalCorrect: clampInt(input.totalCorrect, 0, 50),
      totalQuestions: clampInt(input.totalQuestions, 1, 50),
      weightedScore: clampInt(input.weightedScore, 0, 70),
      maxWeightedScore: clampInt(input.maxWeightedScore, 1, 70),
      passedMinimums: Boolean(input.passedMinimums),
      especificosCorrect: clampInt(input.especificosCorrect, 0, 20),
      portuguesCorrect: clampInt(input.portuguesCorrect, 0, 15),
      logicaCorrect: clampInt(input.logicaCorrect, 0, 5),
      informaticaCorrect: clampInt(input.informaticaCorrect, 0, 5),
      itaitingaCorrect: clampInt(input.itaitingaCorrect, 0, 5),
      durationSeconds: clampInt(input.durationSeconds, 0, 36000),
      dateKey: SCHEMA_LIMITS.DATE_KEY_REGEX.test(input.dateKey)
        ? input.dateKey
        : new Date().toISOString().slice(0, 10),
      answers: normalizedAnswers,
      createdBy: uid,
      createdAt: serverTimestamp(),
    });
    return attemptId;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteSimuladoAttempt(spaceId: string, attemptId: string): Promise<void> {
  const path = `spaces/${spaceId}/simuladoAttempts/${attemptId}`;
  try {
    await deleteDoc(doc(db, 'spaces', spaceId, 'simuladoAttempts', attemptId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function importEditalSubjects(
  spaceId: string,
  existingSubjects: Subject[],
  items: { name: string; category: string; color: string; weeklyGoalHours: number }[]
): Promise<number> {
  const uid = requireUid();
  const existingNames = new Set(existingSubjects.map((s) => s.name.trim().toLowerCase()));
  const toCreate = items.filter((item) => !existingNames.has(item.name.trim().toLowerCase()));
  if (toCreate.length === 0) return 0;

  try {
    const batch = writeBatch(db);
    for (const item of toCreate) {
      const subjectId = generateSafeId('sub');
      batch.set(doc(db, 'spaces', spaceId, 'subjects', subjectId), {
        id: subjectId,
        spaceId,
        name: clampText(item.name, SCHEMA_LIMITS.SUBJECT_NAME_MAX),
        category: clampText(item.category, SCHEMA_LIMITS.CATEGORY_MAX),
        color: SCHEMA_LIMITS.HEX_COLOR_REGEX.test(item.color) ? item.color.toUpperCase() : SUBJECT_COLORS[0],
        assignedTo: 'both',
        weeklyGoalMinutes: clampInt(item.weeklyGoalHours * 60, 0, SCHEMA_LIMITS.SUBJECT_GOAL_MAX),
        archived: false,
        createdBy: uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await batch.commit();
    return toCreate.length;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `spaces/${spaceId}/subjects`);
  }
}
