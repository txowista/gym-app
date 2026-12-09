import React, { useEffect, useMemo, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  CloudDownload,
  CloudUpload,
  Download,
  Eye,
  EyeOff,
  Pin,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  EquipmentType,
  Exercise,
  MuscleGroup,
  TrackingType,
  WeightUnit,
} from '../types';
import { useApp } from '../store/AppContext';
import { formatSlotTarget, slugify } from '../store/selectors';
import { testGitHubConnection } from '../sync/github';
import { ExerciseThumbnail } from '../components/ExerciseThumbnail';
import { ExerciseDetailModal } from '../components/ExerciseDetailModal';
import {
  compressImageFile,
  EQUIPMENT_OPTIONS,
  getEquipmentLabel,
  getMuscleGroupLabel,
  inferEquipment,
  inferMuscleGroup,
  matchesExerciseSearch,
  MUSCLE_GROUPS,
  normalizeSearch,
} from '../utils/exerciseVisuals';
import { splitUserAndCatalogExercises } from '../data/exerciseCatalog';
import { APP_VERSION } from '../version';
import { checkForPwaUpdate } from '../utils/pwaUpdate';

type SubTab = 'program' | 'exercises' | 'sync';

export const ProgramAndSettingsView: React.FC<{ initialSubTab?: SubTab }> = ({
  initialSubTab,
}) => {
  const {
    program,
    exercises,
    sessions,
    syncConfig,
    syncError,
    hasPendingChanges,
    updateSyncConfig,
    syncPushNow,
    syncPullNow,
    upsertExercise,
    resetToSeedData,
    importBackupJson,
    showToast,
  } = useApp();

  const [subTab, setSubTab] = useState<SubTab>(initialSubTab ?? 'program');

  useEffect(() => {
    if (initialSubTab) setSubTab(initialSubTab);
  }, [initialSubTab]);
  const [selectedWeek, setSelectedWeek] = useState(1);

  // Exercises state
  const [exScope, setExScope] = useState<'mine' | 'catalog'>('mine');
  const [exQuery, setExQuery] = useState('');
  const [exMuscleFilter, setExMuscleFilter] = useState<MuscleGroup | null>(null);
  const [exEquipmentFilter, setExEquipmentFilter] = useState<EquipmentType | null>(null);
  const [catalogDetailEx, setCatalogDetailEx] = useState<Exercise | null>(null);
  const [editingEx, setEditingEx] = useState<Exercise | null>(null);
  const [creatingEx, setCreatingEx] = useState(false);
  const [formName, setFormName] = useState('');
  const [formUnit, setFormUnit] = useState<WeightUnit>('kg');
  const [formTracking, setFormTracking] = useState<TrackingType>('reps');
  const [formUni, setFormUni] = useState(false);
  const [formMuscle, setFormMuscle] = useState<MuscleGroup>('back');
  const [formEquipment, setFormEquipment] = useState<EquipmentType>('barbell');
  const [formPinnedNote, setFormPinnedNote] = useState('');
  const [formImageUrl, setFormImageUrl] = useState<string>('');

  // Sync form state
  const [owner, setOwner] = useState(syncConfig.owner);
  const [repo, setRepo] = useState(syncConfig.repo);
  const [branch, setBranch] = useState(syncConfig.branch || 'main');
  const [token, setToken] = useState(syncConfig.token);
  const [showToken, setShowToken] = useState(false);
  const [busyMsg, setBusyMsg] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  const exMap = useMemo(() => new Map(exercises.map((e) => [e.id, e])), [exercises]);

  const { userExercises, catalogOnly } = useMemo(
    () => splitUserAndCatalogExercises(exercises),
    [exercises]
  );

  const filteredExercises = useMemo(() => {
    const source = exScope === 'mine' ? userExercises : catalogOnly;
    const normQ = normalizeSearch(exQuery);
    return source.filter((e) => {
      if (exMuscleFilter && inferMuscleGroup(e) !== exMuscleFilter) return false;
      if (exEquipmentFilter && inferEquipment(e) !== exEquipmentFilter) return false;
      return matchesExerciseSearch(e, normQ);
    });
  }, [exScope, userExercises, catalogOnly, exQuery, exMuscleFilter, exEquipmentFilter]);

  const openCreateEx = () => {
    setEditingEx(null);
    setCreatingEx(true);
    setFormName('');
    setFormUnit('kg');
    setFormTracking('reps');
    setFormUni(false);
    setFormMuscle('back');
    setFormEquipment('barbell');
    setFormPinnedNote('');
    setFormImageUrl('');
  };

  const openEditEx = (ex: Exercise) => {
    setCreatingEx(false);
    setEditingEx(ex);
    setFormName(ex.name);
    setFormUnit(ex.defaultUnit);
    setFormTracking(ex.trackingType);
    setFormUni(ex.unilateral);
    setFormMuscle(inferMuscleGroup(ex));
    setFormEquipment(inferEquipment(ex));
    setFormPinnedNote(ex.pinnedNote ?? '');
    setFormImageUrl(ex.imageUrl ?? '');
  };

  const handleAddFromCatalog = async (catEx: Exercise) => {
    await upsertExercise({
      id: catEx.id,
      name: catEx.name,
      defaultUnit: catEx.defaultUnit,
      trackingType: catEx.trackingType,
      unilateral: catEx.unilateral,
      muscleGroup: catEx.muscleGroup,
      equipment: catEx.equipment,
      aliases: catEx.aliases,
      imageUrl: catEx.imageUrl,
      targetMuscles: catEx.targetMuscles,
      synergistMuscles: catEx.synergistMuscles,
      instructions: catEx.instructions,
    });
    showToast(`${catEx.name} añadido a tus ejercicios`);
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const compressed = await compressImageFile(file);
      setFormImageUrl(compressed);
      showToast('Foto cargada');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error leyendo foto');
    } finally {
      e.target.value = '';
    }
  };

  const saveExForm = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = formName.trim();
    if (!clean) return;
    const cleanImg = formImageUrl.trim() || undefined;
    const cleanPinned = formPinnedNote.trim() || undefined;
    if (editingEx) {
      await upsertExercise({
        ...editingEx,
        name: clean,
        defaultUnit: formUnit,
        trackingType: formTracking,
        unilateral: formUni,
        muscleGroup: formMuscle,
        equipment: formEquipment,
        pinnedNote: cleanPinned,
        imageUrl: cleanImg,
      });
      showToast('Ejercicio actualizado');
      setEditingEx(null);
    } else {
      let id = slugify(clean);
      if (exMap.has(id)) id = `${id}-${Date.now().toString(36)}`;
      await upsertExercise({
        id,
        name: clean,
        defaultUnit: formUnit,
        trackingType: formTracking,
        unilateral: formUni,
        muscleGroup: formMuscle,
        equipment: formEquipment,
        pinnedNote: cleanPinned,
        imageUrl: cleanImg,
      });
      showToast('Ejercicio creado');
      setCreatingEx(false);
    }
  };

  const saveConfigToStore = () => {
    const next = {
      ...syncConfig,
      owner: owner.trim(),
      repo: repo.trim(),
      branch: branch.trim() || 'main',
      token: token.trim(),
    };
    updateSyncConfig(next);
    return next;
  };

  const handleTestConnection = async () => {
    const cfg = saveConfigToStore();
    setBusyMsg('Probando conexión...');
    setStatusMsg(null);
    try {
      const info = await testGitHubConnection(cfg);
      setStatusMsg({
        type: 'ok',
        text: `Conectado a ${info.fullName} (${info.isPrivate ? 'Privado' : 'Público'}, rama ${info.defaultBranch})`,
      });
    } catch (err) {
      setStatusMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Error de conexión',
      });
    } finally {
      setBusyMsg(null);
    }
  };

  const handlePush = async () => {
    const cfg = saveConfigToStore();
    setBusyMsg('Subiendo archivos a GitHub...');
    setStatusMsg(null);
    try {
      await syncPushNow(cfg);
      setStatusMsg({ type: 'ok', text: 'Todo subido correctamente a GitHub.' });
    } catch (err) {
      setStatusMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Error subiendo a GitHub',
      });
    } finally {
      setBusyMsg(null);
    }
  };

  const handlePull = async () => {
    if (
      hasPendingChanges &&
      !window.confirm(
        'Tienes cambios locales pendientes de subir. Si bajas desde GitHub ahora se sobrescribirán. ¿Continuar?'
      )
    ) {
      return;
    }
    const cfg = saveConfigToStore();
    setBusyMsg('Descargando datos desde GitHub...');
    setStatusMsg(null);
    try {
      await syncPullNow(cfg);
      setStatusMsg({ type: 'ok', text: 'Datos actualizados desde GitHub.' });
    } catch (err) {
      setStatusMsg({
        type: 'err',
        text: err instanceof Error ? err.message : 'Error descargando de GitHub',
      });
    } finally {
      setBusyMsg(null);
    }
  };

  const handleExportJson = () => {
    const blob = new Blob(
      [
        JSON.stringify(
          {
            exportedAt: new Date().toISOString(),
            program,
            exercises,
            sessions,
          },
          null,
          2
        ),
      ],
      { type: 'application/json' }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `entrenos-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(String(reader.result));
        importBackupJson(data);
      } catch {
        showToast('Archivo JSON inválido');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const activeWeek =
    program?.weeks.find((w) => w.weekNumber === selectedWeek) ?? program?.weeks[0];

  return (
    <div className="space-y-4 pb-28">
      <header className="pt-1">
        <p className="text-xs font-semibold uppercase tracking-wider text-indigo-600">
          Configuración
        </p>
        <h1 className="text-xl font-bold tracking-tight text-slate-900">
          Programa y Ajustes
        </h1>
      </header>

      {/* Sub-navigation */}
      <div className="grid grid-cols-3 gap-1 rounded-2xl border border-slate-200 bg-white p-1 shadow-xs">
        {(
          [
            ['program', 'Programa'],
            ['exercises', 'Ejercicios'],
            ['sync', 'GitHub / Backup'],
          ] as [SubTab, string][]
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setSubTab(key)}
            className={`rounded-xl py-2 text-xs font-semibold transition ${
              subTab === key
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:bg-slate-50'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* SubTab 1: Program overview */}
      {subTab === 'program' && program && (
        <div className="space-y-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs">
            <h2 className="text-sm font-bold text-slate-900">{program.name}</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {program.weeks.length} semanas · Editable desde{' '}
              <code className="rounded bg-slate-100 px-1 py-0.5 text-[11px]">
                program.json
              </code>{' '}
              cuando ajustemos progresiones juntos.
            </p>
            <div className="mt-3 flex gap-1.5 overflow-x-auto">
              {program.weeks.map((w) => (
                <button
                  key={w.weekNumber}
                  type="button"
                  onClick={() => setSelectedWeek(w.weekNumber)}
                  className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-semibold ${
                    activeWeek?.weekNumber === w.weekNumber
                      ? 'bg-slate-900 text-white'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {w.isDeload ? `S${w.weekNumber} Deload` : `Semana ${w.weekNumber}`}
                </button>
              ))}
            </div>
          </div>

          {activeWeek?.days.map((day) => (
            <section
              key={day.id}
              className="rounded-2xl border border-slate-200 bg-white p-3.5 shadow-xs"
            >
              <h3 className="mb-2 text-sm font-bold text-slate-900">{day.name}</h3>
              <div className="space-y-2">
                {day.slots.map((slot, idx) => {
                  const mainName = exMap.get(slot.exerciseId)?.name ?? slot.exerciseId;
                  const altNames = slot.alternatives
                    .map((id) => exMap.get(id)?.name ?? id)
                    .join(' · ');
                  return (
                    <div
                      key={slot.id}
                      className="rounded-xl border border-slate-100 bg-slate-50 px-3 py-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-800">
                          {idx + 1}. {mainName}
                        </span>
                        <span className="tabular-nums shrink-0 text-[11px] font-medium text-indigo-700">
                          {formatSlotTarget(slot)}
                        </span>
                      </div>
                      {altNames && (
                        <p className="mt-0.5 text-[11px] text-slate-500">
                          Alt: {altNames}
                        </p>
                      )}
                      {slot.note && (
                        <p className="mt-1 text-[11px] text-blue-800">{slot.note}</p>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* SubTab 2: Exercises */}
      {subTab === 'exercises' && (
        <div className="space-y-3">
          {/* Scope switcher: Mine vs Base Catalog */}
          <div className="grid grid-cols-2 gap-1 rounded-2xl border border-slate-200 bg-white p-1 shadow-xs">
            <button
              type="button"
              onClick={() => setExScope('mine')}
              className={`rounded-xl py-2 text-xs font-semibold transition ${
                exScope === 'mine'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              Mis ejercicios ({userExercises.length})
            </button>
            <button
              type="button"
              onClick={() => setExScope('catalog')}
              className={`rounded-xl py-2 text-xs font-semibold transition ${
                exScope === 'catalog'
                  ? 'bg-teal-700 text-white'
                  : 'text-slate-600 hover:bg-slate-50'
              }`}
            >
              Catálogo base ({catalogOnly.length})
            </button>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={exQuery}
                onChange={(e) => setExQuery(e.target.value)}
                placeholder="Buscar (nombre, inglés, músculo, equipo...)"
                className="w-full rounded-2xl border border-slate-200 bg-white py-2.5 pl-9 pr-3 text-sm text-slate-900 shadow-xs focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <button
              type="button"
              onClick={openCreateEx}
              className="inline-flex shrink-0 items-center gap-1 rounded-2xl bg-indigo-600 px-3.5 py-2.5 text-xs font-semibold text-white shadow-xs hover:bg-indigo-700"
            >
              <Plus className="h-4 w-4" />
              Nuevo
            </button>
          </div>

          {/* Filter chips */}
          <div className="space-y-1.5">
            <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
              <button
                type="button"
                onClick={() => setExMuscleFilter(null)}
                className={`shrink-0 rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${
                  exMuscleFilter === null
                    ? 'border-indigo-600 bg-indigo-600 text-white'
                    : 'border-slate-200 bg-white text-slate-600'
                }`}
              >
                Todos
              </button>
              {MUSCLE_GROUPS.map((m) => {
                const active = exMuscleFilter === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setExMuscleFilter(active ? null : m.id)}
                    className={`shrink-0 rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${
                      active
                        ? 'border-indigo-600 bg-indigo-600 text-white'
                        : 'border-slate-200 bg-white text-slate-600'
                    }`}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>
            <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
              <button
                type="button"
                onClick={() => setExEquipmentFilter(null)}
                className={`shrink-0 rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${
                  exEquipmentFilter === null
                    ? 'border-slate-800 bg-slate-800 text-white'
                    : 'border-slate-200 bg-white text-slate-600'
                }`}
              >
                Todo equipo
              </button>
              {EQUIPMENT_OPTIONS.map((eq) => {
                const active = exEquipmentFilter === eq.id;
                return (
                  <button
                    key={eq.id}
                    type="button"
                    onClick={() => setExEquipmentFilter(active ? null : eq.id)}
                    className={`shrink-0 rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${
                      active
                        ? 'border-slate-800 bg-slate-800 text-white'
                        : 'border-slate-200 bg-white text-slate-600'
                    }`}
                  >
                    {eq.label}
                  </button>
                );
              })}
            </div>
          </div>

          {(creatingEx || editingEx) && (
            <form
              onSubmit={saveExForm}
              className="space-y-3 rounded-2xl border border-indigo-200 bg-indigo-50/40 p-3.5"
            >
              <h3 className="text-sm font-bold text-slate-900">
                {editingEx ? 'Editar ejercicio' : 'Crear ejercicio'}
              </h3>
              <input
                type="text"
                required
                value={formName}
                onChange={(e) => setFormName(e.target.value)}
                placeholder="Nombre del ejercicio"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none"
              />
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => setFormUnit(formUnit === 'kg' ? 'lb' : 'kg')}
                  className="rounded-xl border border-slate-200 bg-white py-2 text-xs font-semibold text-slate-800"
                >
                  Unidad: {formUnit}
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setFormTracking(formTracking === 'reps' ? 'time' : 'reps')
                  }
                  className="rounded-xl border border-slate-200 bg-white py-2 text-xs font-semibold text-slate-800"
                >
                  {formTracking === 'time' ? 'Tiempo (s)' : 'Reps'}
                </button>
                <button
                  type="button"
                  onClick={() => setFormUni(!formUni)}
                  className="rounded-xl border border-slate-200 bg-white py-2 text-xs font-semibold text-slate-800"
                >
                  {formUni ? 'Unilateral' : 'Bilateral'}
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-600">
                    Grupo muscular
                  </label>
                  <select
                    value={formMuscle}
                    onChange={(e) => setFormMuscle(e.target.value as MuscleGroup)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-indigo-500 focus:outline-none"
                  >
                    {MUSCLE_GROUPS.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-medium text-slate-600">
                    Equipamiento
                  </label>
                  <select
                    value={formEquipment}
                    onChange={(e) => setFormEquipment(e.target.value as EquipmentType)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-900 focus:border-indigo-500 focus:outline-none"
                  >
                    {EQUIPMENT_OPTIONS.map((eq) => (
                      <option key={eq.id} value={eq.id}>
                        {eq.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-600">
                  Nota técnica fija (opcional)
                </label>
                <input
                  type="text"
                  value={formPinnedNote}
                  onChange={(e) => setFormPinnedNote(e.target.value)}
                  placeholder="Ej. Asiento en el 4, agarre neutro, pausa abajo..."
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-medium text-slate-600">
                  Foto propia / URL (opcional)
                </label>
                <div className="flex gap-1.5">
                  <label className="inline-flex flex-1 cursor-pointer items-center justify-center gap-1 rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                    <Camera className="h-3.5 w-3.5 text-indigo-600" />
                    Subir foto
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handlePhotoUpload}
                      className="hidden"
                    />
                  </label>
                  {formImageUrl && (
                    <button
                      type="button"
                      onClick={() => setFormImageUrl('')}
                      title="Quitar foto"
                      className="rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-2 text-rose-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
              {!formImageUrl.startsWith('data:') && (
                <input
                  type="url"
                  value={formImageUrl}
                  onChange={(e) => setFormImageUrl(e.target.value)}
                  placeholder="O pega una URL de imagen (https://...)"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900 focus:border-indigo-500 focus:outline-none"
                />
              )}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setCreatingEx(false);
                    setEditingEx(null);
                  }}
                  className="flex-1 rounded-xl border border-slate-200 bg-white py-2 text-xs font-semibold text-slate-700"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="flex-1 rounded-xl bg-indigo-600 py-2 text-xs font-semibold text-white"
                >
                  Guardar
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
            {filteredExercises.map((ex) =>
              exScope === 'mine' ? (
                <button
                  key={ex.id}
                  type="button"
                  onClick={() => openEditEx(ex)}
                  className="flex w-full items-center justify-between gap-2.5 rounded-2xl border border-slate-200 bg-white px-3 py-2.5 text-left shadow-xs hover:bg-slate-50"
                >
                  <div className="flex min-w-0 flex-1 items-center gap-2.5">
                    <ExerciseThumbnail exercise={ex} size="sm" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1">
                        <p className="truncate text-sm font-semibold text-slate-900">
                          {ex.name}
                        </p>
                        {ex.pinnedNote && (
                          <Pin className="h-3 w-3 shrink-0 text-indigo-500" />
                        )}
                      </div>
                      <p className="truncate text-xs text-slate-500">
                        {getMuscleGroupLabel(inferMuscleGroup(ex))} ·{' '}
                        {getEquipmentLabel(inferEquipment(ex))} · {ex.defaultUnit}
                        {ex.unilateral ? ' · I|D' : ''}
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 text-xs font-medium text-indigo-600">
                    Editar
                  </span>
                </button>
              ) : (
                <div
                  key={ex.id}
                  className="flex w-full items-center justify-between gap-2.5 rounded-2xl border border-slate-200 bg-white px-3 py-2.5 shadow-xs"
                >
                  <button
                    type="button"
                    onClick={() => setCatalogDetailEx(ex)}
                    className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
                  >
                    <ExerciseThumbnail exercise={ex} size="sm" />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-900">
                        {ex.name}
                      </p>
                      <p className="truncate text-xs text-slate-500">
                        {getMuscleGroupLabel(inferMuscleGroup(ex))} ·{' '}
                        {getEquipmentLabel(inferEquipment(ex))}
                        {ex.unilateral ? ' · I|D' : ''}
                      </p>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleAddFromCatalog(ex)}
                    className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-teal-200 bg-teal-50 px-2.5 py-1.5 text-xs font-semibold text-teal-800 hover:bg-teal-100"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Añadir
                  </button>
                </div>
              )
            )}
          </div>

          {filteredExercises.length === 0 && (
            <p className="rounded-2xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500">
              No hay ejercicios con esos filtros.
            </p>
          )}

          {catalogDetailEx && (
            <ExerciseDetailModal
              exercise={catalogDetailEx}
              isCatalogOnly
              onAddToLibrary={handleAddFromCatalog}
              onClose={() => setCatalogDetailEx(null)}
            />
          )}
        </div>
      )}

      {/* SubTab 3: GitHub & Backup */}
      {subTab === 'sync' && (
        <div className="space-y-4">
          <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                Sincronización con repo privado de GitHub
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Guarda tus datos en JSON en tu repositorio privado para que tú y tu
                asistente podáis consultarlos y actualizar rutinas.
              </p>
            </div>

            <div className="space-y-2.5">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Usuario de GitHub (owner)
                </label>
                <input
                  type="text"
                  value={owner}
                  onChange={(e) => setOwner(e.target.value)}
                  placeholder="tu-usuario-github"
                  className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Repositorio privado
                  </label>
                  <input
                    type="text"
                    value={repo}
                    onChange={(e) => setRepo(e.target.value)}
                    placeholder="entrenamientos-data"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-slate-600">
                    Rama
                  </label>
                  <input
                    type="text"
                    value={branch}
                    onChange={(e) => setBranch(e.target.value)}
                    placeholder="main"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-medium text-slate-600">
                  Fine-grained Token (permiso Contents: Read &amp; Write)
                </label>
                <div className="relative">
                  <input
                    type={showToken ? 'text' : 'password'}
                    value={token}
                    onChange={(e) => setToken(e.target.value)}
                    placeholder="github_pat_..."
                    className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-3 pr-10 text-sm text-slate-900 focus:border-indigo-500 focus:bg-white focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowToken(!showToken)}
                    className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1 text-slate-400 hover:text-slate-700"
                  >
                    {showToken ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>
            </div>

            {hasPendingChanges && (
              <p className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-800">
                Tienes cambios locales pendientes de subir. Se sincronizarán automáticamente al tener conexión o al pulsar <strong>Subir</strong>.
              </p>
            )}

            {syncConfig.lastSyncedAt && (
              <p className="text-[11px] text-slate-400">
                Última sincronización:{' '}
                {new Intl.DateTimeFormat('es-ES', {
                  dateStyle: 'short',
                  timeStyle: 'short',
                }).format(new Date(syncConfig.lastSyncedAt))}
              </p>
            )}

            {busyMsg && (
              <p className="rounded-xl bg-indigo-50 px-3 py-2 text-xs font-medium text-indigo-700">
                {busyMsg}
              </p>
            )}

            {(statusMsg || syncError) && (
              <div
                className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-xs ${
                  statusMsg?.type === 'ok'
                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                    : 'border-rose-200 bg-rose-50 text-rose-800'
                }`}
              >
                {statusMsg?.type === 'ok' && (
                  <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                )}
                <span>{statusMsg?.text ?? syncError}</span>
              </div>
            )}

            <div className="grid grid-cols-3 gap-2 pt-1">
              <button
                type="button"
                disabled={Boolean(busyMsg)}
                onClick={handleTestConnection}
                className="rounded-xl border border-slate-200 bg-slate-50 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
              >
                Probar
              </button>
              <button
                type="button"
                disabled={Boolean(busyMsg)}
                onClick={handlePush}
                className="inline-flex items-center justify-center gap-1 rounded-xl bg-indigo-600 py-2.5 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
              >
                <CloudUpload className="h-3.5 w-3.5" />
                Subir
              </button>
              <button
                type="button"
                disabled={Boolean(busyMsg)}
                onClick={handlePull}
                className="inline-flex items-center justify-center gap-1 rounded-xl border border-indigo-200 bg-indigo-50 py-2.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 disabled:opacity-50"
              >
                <CloudDownload className="h-3.5 w-3.5" />
                Bajar
              </button>
            </div>
          </section>

          <section className="space-y-2.5 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <h2 className="text-sm font-bold text-slate-900">
              Copia de seguridad local
            </h2>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleExportJson}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                <Download className="h-4 w-4" />
                Exportar JSON
              </button>
              <label className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 py-2.5 text-xs font-semibold text-slate-700 hover:bg-slate-100">
                <Upload className="h-4 w-4" />
                Importar JSON
                <input
                  type="file"
                  accept="application/json"
                  onChange={handleImportJson}
                  className="hidden"
                />
              </label>
            </div>

            {import.meta.env.DEV && (
              <button
                type="button"
                onClick={() => {
                  if (
                    window.confirm(
                      '¿Restaurar los datos iniciales importados de Liftosaur? Esto sobrescribirá los cambios locales no subidos.'
                    )
                  ) {
                    resetToSeedData();
                  }
                }}
                className="flex w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 py-2.5 text-xs font-medium text-slate-500 hover:bg-slate-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Restaurar datos iniciales de Liftosaur
              </button>
            )}
          </section>

          <section className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
            <div>
              <p className="text-xs font-bold text-slate-900">
                Entrenos · Fuerza y Budo
              </p>
              <p className="text-[11px] text-slate-500">Versión v{APP_VERSION}</p>
            </div>
            <button
              type="button"
              onClick={async () => {
                const status = await checkForPwaUpdate();
                if (status === 'update-ready') {
                  showToast('Nueva versión lista: pulsa Actualizar arriba');
                } else if (status === 'up-to-date') {
                  showToast(`Ya tienes la última versión (v${APP_VERSION})`);
                } else {
                  showToast('Actualización disponible en la PWA instalada');
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Buscar actualización
            </button>
          </section>
        </div>
      )}
    </div>
  );
};
