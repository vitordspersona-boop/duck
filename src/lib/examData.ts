import type { EditalMateria, GuardaMunicipalData, Simulado } from './types';

export const EXAM_DATA_URL = '/assets/aistudio/dados_app_guarda_municipal_a7910f20.json';

let cachedData: GuardaMunicipalData | null = null;
let inflightPromise: Promise<GuardaMunicipalData> | null = null;

export async function loadGuardaMunicipalData(): Promise<GuardaMunicipalData> {
  if (cachedData) return cachedData;
  if (!inflightPromise) {
    inflightPromise = fetch(EXAM_DATA_URL).then(async (res) => {
      if (!res.ok) {
        throw new Error('Não foi possível carregar os dados do edital.');
      }
      const json = (await res.json()) as GuardaMunicipalData;
      cachedData = json;
      return json;
    });
  }
  return inflightPromise;
}

export const EXAM_SUBJECT_DEFAULTS: Record<string, { category: string; color: string; weeklyGoalHours: number }> = {
  'Conhecimentos Específicos': { category: 'Direito', color: '#7F2232', weeklyGoalHours: 10 },
  'Língua Portuguesa': { category: 'Humanas', color: '#C81D77', weeklyGoalHours: 5 },
  'Raciocínio Lógico': { category: 'Exatas', color: '#2D5A7B', weeklyGoalHours: 3 },
  'Informática': { category: 'Tecnologia', color: '#2E6F5E', weeklyGoalHours: 3 },
  'Itaitinga': { category: 'Concursos', color: '#B45309', weeklyGoalHours: 2 },
};

export const ALTERNATIVE_LETTERS = ['A', 'B', 'C', 'D', 'E'] as const;

export function makeScheduleTopicKey(dia: number, slot: 'especificos' | 'portugues' | 'outra'): string {
  return `${dia}_${slot}`;
}

export function getTotalScheduleTopics(totalDays: number): number {
  return totalDays * 3;
}

export function inferSubjectFromOtherTopic(outra: string): string {
  const lower = outra.toLowerCase();
  if (lower.startsWith('lógica')) return 'Raciocínio Lógico';
  if (lower.startsWith('informática')) return 'Informática';
  if (lower.startsWith('itaitinga')) return 'Itaitinga';
  return 'Conhecimentos Específicos';
}

export interface ScoredSimuladoBreakdown {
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
  bySubject: {
    materia: string;
    correct: number;
    total: number;
    minimo: number;
    peso: number;
    passed: boolean;
  }[];
}

export function scoreSimuladoAttempt(
  simulado: Simulado,
  materias: EditalMateria[],
  answers: number[]
): ScoredSimuladoBreakdown {
  const materiaMap = new Map<string, EditalMateria>();
  materias.forEach((m) => materiaMap.set(m.nome, m));

  const correctBySubject = new Map<string, number>();
  const totalBySubject = new Map<string, number>();

  let totalCorrect = 0;
  let weightedScore = 0;
  let maxWeightedScore = 0;

  simulado.questoes.forEach((q, idx) => {
    const meta = materiaMap.get(q.materia);
    const peso = meta?.peso ?? 1;
    maxWeightedScore += peso;
    totalBySubject.set(q.materia, (totalBySubject.get(q.materia) || 0) + 1);
    if (answers[idx] === q.correta) {
      totalCorrect += 1;
      weightedScore += peso;
      correctBySubject.set(q.materia, (correctBySubject.get(q.materia) || 0) + 1);
    }
  });

  const bySubject = materias.map((m) => {
    const correct = correctBySubject.get(m.nome) || 0;
    const total = totalBySubject.get(m.nome) || m.questoes;
    return {
      materia: m.nome,
      correct,
      total,
      minimo: m.minimoAcertos,
      peso: m.peso,
      passed: correct >= m.minimoAcertos,
    };
  });

  const passedMinimums = bySubject.every((s) => s.passed);

  return {
    totalCorrect,
    totalQuestions: simulado.questoes.length,
    weightedScore,
    maxWeightedScore,
    passedMinimums,
    especificosCorrect: correctBySubject.get('Conhecimentos Específicos') || 0,
    portuguesCorrect: correctBySubject.get('Língua Portuguesa') || 0,
    logicaCorrect: correctBySubject.get('Raciocínio Lógico') || 0,
    informaticaCorrect: correctBySubject.get('Informática') || 0,
    itaitingaCorrect: correctBySubject.get('Itaitinga') || 0,
    bySubject,
  };
}
