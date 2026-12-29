import { useEffect, useState, type FormEvent } from 'react';
import { Check, Copy, LogOut, Unlink, X } from 'lucide-react';
import type { PartnerKey, StudySpace, Subject, SubjectAssignment } from '../lib/types';
import {
  DEFAULT_PARTNER1_COLOR,
  DEFAULT_PARTNER2_COLOR,
  getTodayDateKey,
  PARTNER_COLOR_PALETTE,
  resolvePartnerColor,
  SCHEMA_LIMITS,
  SUBJECT_CATEGORIES,
  SUBJECT_COLORS,
} from '../lib/validation';

/* ---------------- Log Manual Session Modal ---------------- */
interface LogSessionModalProps {
  open: boolean;
  onClose: () => void;
  space: StudySpace;
  subjects: Subject[];
  defaultPartnerKey?: PartnerKey;
  defaultSubjectId?: string;
  onOpenNewSubject: () => void;
  onSave: (input: {
    subjectId: string;
    subjectName: string;
    partnerKey: PartnerKey;
    durationMinutes: number;
    dateKey: string;
    notes: string;
  }) => Promise<void>;
}

export function LogSessionModal({
  open,
  onClose,
  space,
  subjects,
  defaultPartnerKey = 'partner1',
  defaultSubjectId = '',
  onOpenNewSubject,
  onSave,
}: LogSessionModalProps) {
  const activeSubjects = subjects.filter((s) => !s.archived);
  const [partnerKey, setPartnerKey] = useState<PartnerKey>(defaultPartnerKey);
  const [subjectId, setSubjectId] = useState<string>(defaultSubjectId || activeSubjects[0]?.id || '');
  const [hours, setHours] = useState('1');
  const [minutes, setMinutes] = useState('0');
  const [dateKey, setDateKey] = useState(getTodayDateKey());
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setPartnerKey(defaultPartnerKey);
    const list = subjects.filter((s) => !s.archived);
    setSubjectId(defaultSubjectId && list.some((s) => s.id === defaultSubjectId) ? defaultSubjectId : list[0]?.id || '');
    setHours('1');
    setMinutes('0');
    setDateKey(getTodayDateKey());
    setNotes('');
    setError(null);
  }, [open, defaultPartnerKey, defaultSubjectId, subjects]);

  if (!open) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const selectedSubject = activeSubjects.find((s) => s.id === subjectId);
    if (!selectedSubject) {
      setError('Cadastre e selecione uma matéria antes de registrar o tempo.');
      return;
    }
    const totalMinutes = (Number(hours) || 0) * 60 + (Number(minutes) || 0);
    if (totalMinutes < 1 || totalMinutes > SCHEMA_LIMITS.SESSION_DURATION_MAX) {
      setError('Informe uma duração entre 1 minuto e 12 horas (720 min).');
      return;
    }
    setSaving(true);
    try {
      await onSave({
        subjectId: selectedSubject.id,
        subjectName: selectedSubject.name,
        partnerKey,
        durationMinutes: Math.round(totalMinutes),
        dateKey,
        notes: notes.trim(),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar sessão.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" role="dialog" aria-modal="true" aria-labelledby="log-modal-title">
      <div className="w-full max-w-md bg-surface border border-line rounded-xl p-6 shadow-xl">
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-line">
          <h2 id="log-modal-title" className="font-display text-lg font-semibold text-ink">
            Registrar estudo
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="p-2 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-muted transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {activeSubjects.length === 0 ? (
          <div className="py-6 text-center">
            <p className="text-sm text-ink-muted">
              Você ainda não cadastrou nenhuma matéria. Crie a primeira para registrar suas horas.
            </p>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenNewSubject();
              }}
              className="mt-5 px-5 py-2.5 rounded-lg bg-partner1 text-white text-sm font-medium hover:opacity-90 transition-opacity cursor-pointer"
            >
              Cadastrar matéria
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <span className="block text-sm font-medium text-ink mb-1.5">Quem estudou</span>
              <div className="grid grid-cols-2 gap-1 p-1 bg-surface-muted rounded-lg border border-line">
                <button
                  type="button"
                  onClick={() => setPartnerKey('partner1')}
                  className={`py-2 px-3 rounded-md text-sm font-medium transition-colors cursor-pointer truncate ${
                    partnerKey === 'partner1'
                      ? 'bg-partner1 text-white'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {space.partner1Name}
                </button>
                <button
                  type="button"
                  onClick={() => setPartnerKey('partner2')}
                  className={`py-2 px-3 rounded-md text-sm font-medium transition-colors cursor-pointer truncate ${
                    partnerKey === 'partner2'
                      ? 'bg-partner2 text-white'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {space.partner2Name}
                </button>
              </div>
            </div>

            <div>
              <label htmlFor="log-subject" className="block text-sm font-medium text-ink mb-1.5">
                Matéria
              </label>
              <select
                id="log-subject"
                value={subjectId}
                onChange={(e) => setSubjectId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-line bg-canvas text-ink text-sm focus:bg-surface focus:border-partner1 transition-colors"
              >
                {activeSubjects.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.name} ({sub.category})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label htmlFor="log-hours" className="block text-sm font-medium text-ink mb-1.5">
                  Horas
                </label>
                <input
                  id="log-hours"
                  type="number"
                  min={0}
                  max={12}
                  value={hours}
                  onChange={(e) => setHours(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg border border-line bg-canvas text-ink text-sm font-mono tabular-nums focus:bg-surface"
                />
              </div>
              <div>
                <label htmlFor="log-minutes" className="block text-sm font-medium text-ink mb-1.5">
                  Minutos
                </label>
                <input
                  id="log-minutes"
                  type="number"
                  min={0}
                  max={59}
                  value={minutes}
                  onChange={(e) => setMinutes(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-lg border border-line bg-canvas text-ink text-sm font-mono tabular-nums focus:bg-surface"
                />
              </div>
              <div>
                <label htmlFor="log-date" className="block text-sm font-medium text-ink mb-1.5">
                  Data
                </label>
                <input
                  id="log-date"
                  type="date"
                  required
                  value={dateKey}
                  onChange={(e) => setDateKey(e.target.value)}
                  className="w-full px-2.5 py-2.5 rounded-lg border border-line bg-canvas text-ink text-sm font-mono tabular-nums focus:bg-surface"
                />
              </div>
            </div>

            <div>
              <label htmlFor="log-notes" className="block text-sm font-medium text-ink mb-1.5">
                Observação (opcional)
              </label>
              <textarea
                id="log-notes"
                rows={2}
                maxLength={SCHEMA_LIMITS.NOTES_MAX}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Ex.: Exercícios de revisão, capítulo 4..."
                className="w-full px-3.5 py-2.5 rounded-lg border border-line bg-canvas text-ink text-sm focus:bg-surface resize-none"
              />
            </div>

            {error && (
              <p role="alert" className="text-sm text-red-700 font-medium">
                {error}
              </p>
            )}

            <div className="pt-2 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-lg border border-line text-sm font-medium text-ink hover:bg-surface-muted transition-colors cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 rounded-lg bg-ink text-white text-sm font-medium hover:bg-zinc-800 transition-colors disabled:opacity-60 cursor-pointer"
              >
                {saving ? 'Salvando...' : 'Salvar sessão'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}

/* ---------------- Subject Create/Edit Modal ---------------- */
interface SubjectModalProps {
  open: boolean;
  onClose: () => void;
  space: StudySpace;
  editingSubject: Subject | null;
  onSave: (input: {
    id?: string;
    name: string;
    category: string;
    color: string;
    assignedTo: SubjectAssignment;
    weeklyGoalHours: number;
    archived?: boolean;
  }) => Promise<void>;
}

export function SubjectModal({ open, onClose, space, editingSubject, onSave }: SubjectModalProps) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState<string>(SUBJECT_CATEGORIES[0]);
  const [assignedTo, setAssignedTo] = useState<SubjectAssignment>('both');
  const [color, setColor] = useState<string>(SUBJECT_COLORS[0]);
  const [weeklyGoalHours, setWeeklyGoalHours] = useState('4');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (editingSubject) {
      setName(editingSubject.name);
      setCategory(editingSubject.category);
      setAssignedTo(editingSubject.assignedTo);
      setColor(editingSubject.color);
      setWeeklyGoalHours(String(Math.round((editingSubject.weeklyGoalMinutes / 60) * 10) / 10));
    } else {
      setName('');
      setCategory(SUBJECT_CATEGORIES[0]);
      setAssignedTo('both');
      setColor(SUBJECT_COLORS[0]);
      setWeeklyGoalHours('4');
    }
    setError(null);
  }, [open, editingSubject]);

  if (!open) return null;

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError('Digite o nome da matéria.');
      return;
    }
    setSaving(true);
    try {
      await onSave({
        id: editingSubject?.id,
        name: name.trim(),
        category,
        color,
        assignedTo,
        weeklyGoalHours: Math.max(0, Number(weeklyGoalHours) || 0),
        archived: editingSubject?.archived ?? false,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao salvar matéria.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4" role="dialog" aria-modal="true" aria-labelledby="subject-modal-title">
      <div className="w-full max-w-md bg-surface border border-line rounded-xl p-6 shadow-xl">
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-line">
          <h2 id="subject-modal-title" className="font-display text-lg font-semibold text-ink">
            {editingSubject ? 'Editar matéria' : 'Nova matéria'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="p-2 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-muted transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label htmlFor="sub-name" className="block text-sm font-medium text-ink mb-1.5">
              Nome da matéria
            </label>
            <input
              id="sub-name"
              type="text"
              required
              maxLength={SCHEMA_LIMITS.SUBJECT_NAME_MAX}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex.: Cálculo I, Direito Penal, Inglês"
              className="w-full px-3.5 py-2.5 rounded-lg border border-line bg-canvas text-ink text-sm focus:bg-surface"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="sub-cat" className="block text-sm font-medium text-ink mb-1.5">
                Área
              </label>
              <select
                id="sub-cat"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg border border-line bg-canvas text-ink text-sm focus:bg-surface"
              >
                {SUBJECT_CATEGORIES.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="sub-goal" className="block text-sm font-medium text-ink mb-1.5">
                Meta semanal (h)
              </label>
              <input
                id="sub-goal"
                type="number"
                min={0}
                max={50}
                step={0.5}
                value={weeklyGoalHours}
                onChange={(e) => setWeeklyGoalHours(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg border border-line bg-canvas text-ink text-sm font-mono tabular-nums focus:bg-surface"
              />
            </div>
          </div>

          <div>
            <span className="block text-sm font-medium text-ink mb-1.5">Quem estuda esta matéria</span>
            <div className="grid grid-cols-3 gap-1 p-1 bg-surface-muted rounded-lg border border-line">
              <button
                type="button"
                onClick={() => setAssignedTo('both')}
                className={`py-2 px-2 rounded-md text-xs font-medium transition-colors cursor-pointer truncate ${
                  assignedTo === 'both' ? 'bg-surface text-ink shadow-xs' : 'text-ink-muted hover:text-ink'
                }`}
              >
                Ambos
              </button>
              <button
                type="button"
                onClick={() => setAssignedTo('partner1')}
                className={`py-2 px-2 rounded-md text-xs font-medium transition-colors cursor-pointer truncate ${
                  assignedTo === 'partner1' ? 'bg-partner1 text-white' : 'text-ink-muted hover:text-ink'
                }`}
              >
                {space.partner1Name}
              </button>
              <button
                type="button"
                onClick={() => setAssignedTo('partner2')}
                className={`py-2 px-2 rounded-md text-xs font-medium transition-colors cursor-pointer truncate ${
                  assignedTo === 'partner2' ? 'bg-partner2 text-white' : 'text-ink-muted hover:text-ink'
                }`}
              >
                {space.partner2Name}
              </button>
            </div>
          </div>

          <div>
            <span className="block text-sm font-medium text-ink mb-2">Cor de identificação</span>
            <div className="flex items-center gap-2.5 flex-wrap">
              {SUBJECT_COLORS.map((hex) => (
                <button
                  key={hex}
                  type="button"
                  onClick={() => setColor(hex)}
                  aria-label={`Selecionar cor ${hex}`}
                  className={`w-8 h-8 rounded-full transition-transform cursor-pointer ${
                    color.toUpperCase() === hex.toUpperCase()
                      ? 'ring-2 ring-offset-2 ring-ink scale-105'
                      : 'hover:scale-105'
                  }`}
                  style={{ backgroundColor: hex }}
                />
              ))}
            </div>
          </div>

          {error && (
            <p role="alert" className="text-sm text-red-700 font-medium">
              {error}
            </p>
          )}

          <div className="pt-2 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-lg border border-line text-sm font-medium text-ink hover:bg-surface-muted transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2.5 rounded-lg bg-ink text-white text-sm font-medium hover:bg-zinc-800 transition-colors disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'Salvando...' : editingSubject ? 'Salvar alterações' : 'Adicionar matéria'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

/* ---------------- Space Settings Modal ---------------- */
interface SpaceSettingsModalProps {
  open: boolean;
  onClose: () => void;
  space: StudySpace;
  currentUid: string;
  onUpdateSpace: (input: {
    name: string;
    partner1Name: string;
    partner2Name: string;
    partner1WeeklyGoalHours: number;
    partner2WeeklyGoalHours: number;
    partner1Color: string;
    partner2Color: string;
  }) => Promise<void>;
  onUnlinkPartner: () => Promise<void>;
  onJoinOtherSpace: (code: string) => Promise<string | null>;
  onSignOut: () => Promise<void>;
}

export function SpaceSettingsModal({
  open,
  onClose,
  space,
  currentUid,
  onUpdateSpace,
  onUnlinkPartner,
  onJoinOtherSpace,
  onSignOut,
}: SpaceSettingsModalProps) {
  const [name, setName] = useState(space.name);
  const [p1Name, setP1Name] = useState(space.partner1Name);
  const [p2Name, setP2Name] = useState(space.partner2Name);
  const [p1Color, setP1Color] = useState(
    resolvePartnerColor(space.partner1Color, DEFAULT_PARTNER1_COLOR)
  );
  const [p2Color, setP2Color] = useState(
    resolvePartnerColor(space.partner2Color, DEFAULT_PARTNER2_COLOR)
  );
  const [p1Goal, setP1Goal] = useState(String(Math.round(space.partner1WeeklyGoalMinutes / 60)));
  const [p2Goal, setP2Goal] = useState(String(Math.round(space.partner2WeeklyGoalMinutes / 60)));
  const [copied, setCopied] = useState(false);
  const [joinCode, setJoinCode] = useState('');
  const [joinMsg, setJoinMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmUnlink, setConfirmUnlink] = useState(false);

  const isOwner = space.ownerUid === currentUid;

  useEffect(() => {
    if (!open) return;
    setName(space.name);
    setP1Name(space.partner1Name);
    setP2Name(space.partner2Name);
    setP1Color(resolvePartnerColor(space.partner1Color, DEFAULT_PARTNER1_COLOR));
    setP2Color(resolvePartnerColor(space.partner2Color, DEFAULT_PARTNER2_COLOR));
    setP1Goal(String(Math.round(space.partner1WeeklyGoalMinutes / 60)));
    setP2Goal(String(Math.round(space.partner2WeeklyGoalMinutes / 60)));
    setCopied(false);
    setJoinCode('');
    setJoinMsg(null);
    setError(null);
    setConfirmUnlink(false);
  }, [open, space]);

  if (!open) return null;

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      await onUpdateSpace({
        name: name.trim() || 'duck',
        partner1Name: p1Name.trim() || 'Você',
        partner2Name: p2Name.trim() || 'Namorada',
        partner1WeeklyGoalHours: Number(p1Goal) || 10,
        partner2WeeklyGoalHours: Number(p2Goal) || 10,
        partner1Color: resolvePartnerColor(p1Color, DEFAULT_PARTNER1_COLOR),
        partner2Color: resolvePartnerColor(p2Color, DEFAULT_PARTNER2_COLOR),
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao atualizar configurações.');
    } finally {
      setSaving(false);
    }
  }

  async function handleCopyCode() {
    try {
      await navigator.clipboard.writeText(space.inviteCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  async function handleJoinOther(e: FormEvent) {
    e.preventDefault();
    setJoinMsg(null);
    const err = await onJoinOtherSpace(joinCode);
    if (err) {
      setJoinMsg(err);
    } else {
      onClose();
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 overflow-y-auto" role="dialog" aria-modal="true" aria-labelledby="settings-modal-title">
      <div className="w-full max-w-lg bg-surface border border-line rounded-xl p-6 shadow-xl my-8">
        <div className="flex items-center justify-between gap-4 pb-4 border-b border-line">
          <h2 id="settings-modal-title" className="font-display text-lg font-semibold text-ink">
            Configurações do espaço
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fechar"
            className="p-2 rounded-lg text-ink-muted hover:text-ink hover:bg-surface-muted transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Invite section */}
        <div className="mt-5 p-4 rounded-lg bg-canvas border border-line">
          <p className="text-sm font-medium text-ink">Convite para sincronizar as duas contas</p>
          <p className="mt-1 text-xs text-ink-muted leading-relaxed">
            {space.partnerUid
              ? 'As duas contas Google já estão conectadas a este espaço e sincronizam em tempo real.'
              : 'Envie este código para ela entrar com a própria conta Google e acompanhar tudo ao vivo.'}
          </p>
          <div className="mt-3 flex items-center gap-2">
            <code className="flex-1 px-3 py-2 rounded-md bg-surface border border-line font-mono text-sm font-semibold tracking-widest text-ink">
              {space.inviteCode}
            </code>
            <button
              type="button"
              onClick={handleCopyCode}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-md bg-ink text-white text-xs font-medium hover:bg-zinc-800 transition-colors cursor-pointer whitespace-nowrap"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              <span>{copied ? 'Copiado' : 'Copiar'}</span>
            </button>
          </div>
          {isOwner && space.partnerUid && (
            <div className="mt-3">
              {confirmUnlink ? (
                <div className="flex items-center gap-2 text-xs">
                  <span className="text-red-700 font-medium">Desvincular a segunda conta?</span>
                  <button
                    type="button"
                    onClick={async () => {
                      await onUnlinkPartner();
                      setConfirmUnlink(false);
                    }}
                    className="text-red-700 underline font-medium cursor-pointer"
                  >
                    Confirmar
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmUnlink(false)}
                    className="text-ink-muted underline cursor-pointer"
                  >
                    Cancelar
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmUnlink(true)}
                  className="inline-flex items-center gap-1.5 text-xs text-ink-muted hover:text-red-700 transition-colors cursor-pointer"
                >
                  <Unlink className="w-3.5 h-3.5" />
                  <span>Desvincular segunda conta</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Space & Goals Form */}
        <form onSubmit={handleSave} className="mt-5 space-y-4">
          <div>
            <label htmlFor="cfg-name" className="block text-sm font-medium text-ink mb-1">
              Nome do espaço
            </label>
            <input
              id="cfg-name"
              type="text"
              maxLength={SCHEMA_LIMITS.SPACE_NAME_MAX}
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-line bg-canvas text-ink text-sm focus:bg-surface"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="cfg-p1"
                className="block text-sm font-medium mb-1"
                style={{ color: p1Color }}
              >
                Nome (Par 1)
              </label>
              <input
                id="cfg-p1"
                type="text"
                maxLength={SCHEMA_LIMITS.PARTNER_NAME_MAX}
                value={p1Name}
                onChange={(e) => setP1Name(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-line bg-canvas text-ink text-sm focus:bg-surface"
              />
            </div>
            <div>
              <label htmlFor="cfg-g1" className="block text-sm font-medium text-ink mb-1">
                Meta semanal (h)
              </label>
              <input
                id="cfg-g1"
                type="number"
                min={1}
                max={100}
                value={p1Goal}
                onChange={(e) => setP1Goal(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-line bg-canvas text-ink text-sm font-mono tabular-nums focus:bg-surface"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="cfg-p2"
                className="block text-sm font-medium mb-1"
                style={{ color: p2Color }}
              >
                Nome (Par 2)
              </label>
              <input
                id="cfg-p2"
                type="text"
                maxLength={SCHEMA_LIMITS.PARTNER_NAME_MAX}
                value={p2Name}
                onChange={(e) => setP2Name(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-line bg-canvas text-ink text-sm focus:bg-surface"
              />
            </div>
            <div>
              <label htmlFor="cfg-g2" className="block text-sm font-medium text-ink mb-1">
                Meta semanal (h)
              </label>
              <input
                id="cfg-g2"
                type="number"
                min={1}
                max={100}
                value={p2Goal}
                onChange={(e) => setP2Goal(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-line bg-canvas text-ink text-sm font-mono tabular-nums focus:bg-surface"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
            <div>
              <span className="block text-xs font-medium text-ink-muted mb-2">
                Cor de {p1Name.trim() || 'Par 1'}
              </span>
              <div className="flex items-center gap-1.5 flex-wrap">
                {PARTNER_COLOR_PALETTE.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setP1Color(hex)}
                    aria-label={`Cor ${hex} para ${p1Name.trim() || 'Par 1'}`}
                    className={`w-6 h-6 rounded-full transition-transform cursor-pointer ${
                      p1Color.toUpperCase() === hex.toUpperCase()
                        ? 'ring-2 ring-offset-2 ring-ink'
                        : 'hover:scale-105'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
                <input
                  type="color"
                  value={p1Color}
                  onChange={(e) => setP1Color(e.target.value.toUpperCase())}
                  aria-label="Cor personalizada do participante 1"
                  className="w-6 h-6 rounded-full border border-line cursor-pointer bg-transparent"
                />
              </div>
            </div>
            <div>
              <span className="block text-xs font-medium text-ink-muted mb-2">
                Cor de {p2Name.trim() || 'Par 2'}
              </span>
              <div className="flex items-center gap-1.5 flex-wrap">
                {PARTNER_COLOR_PALETTE.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onClick={() => setP2Color(hex)}
                    aria-label={`Cor ${hex} para ${p2Name.trim() || 'Par 2'}`}
                    className={`w-6 h-6 rounded-full transition-transform cursor-pointer ${
                      p2Color.toUpperCase() === hex.toUpperCase()
                        ? 'ring-2 ring-offset-2 ring-ink'
                        : 'hover:scale-105'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}
                <input
                  type="color"
                  value={p2Color}
                  onChange={(e) => setP2Color(e.target.value.toUpperCase())}
                  aria-label="Cor personalizada do participante 2"
                  className="w-6 h-6 rounded-full border border-line cursor-pointer bg-transparent"
                />
              </div>
            </div>
          </div>

          {error && (
            <p role="alert" className="text-sm text-red-700 font-medium">
              {error}
            </p>
          )}

          <div className="flex items-center justify-end gap-3 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-line text-sm font-medium text-ink hover:bg-surface-muted transition-colors cursor-pointer"
            >
              Fechar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-5 py-2 rounded-lg bg-ink text-white text-sm font-medium hover:bg-zinc-800 transition-colors disabled:opacity-60 cursor-pointer"
            >
              {saving ? 'Salvando...' : 'Salvar ajustes'}
            </button>
          </div>
        </form>

        {/* Join another space */}
        <form onSubmit={handleJoinOther} className="mt-6 pt-5 border-t border-line">
          <p className="text-xs font-medium text-ink-muted mb-2">
            Entrar em outro espaço com código de convite
          </p>
          <div className="flex items-center gap-2">
            <input
              type="text"
              maxLength={12}
              value={joinCode}
              onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
              placeholder="Código do espaço"
              className="flex-1 px-3 py-2 rounded-lg border border-line bg-canvas text-sm font-mono uppercase tracking-wider"
            />
            <button
              type="submit"
              className="px-3.5 py-2 rounded-lg border border-line text-xs font-medium text-ink hover:bg-surface-muted transition-colors cursor-pointer whitespace-nowrap"
            >
              Conectar
            </button>
          </div>
          {joinMsg && <p className="mt-1.5 text-xs text-red-700">{joinMsg}</p>}
        </form>

        <div className="mt-5 pt-4 border-t border-line flex justify-between items-center">
          <span className="text-xs text-ink-subtle">Conectado via conta Google</span>
          <button
            type="button"
            onClick={onSignOut}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-red-700 hover:text-red-800 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Sair da conta</span>
          </button>
        </div>
      </div>
    </div>
  );
}
