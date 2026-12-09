import React, { useEffect, useMemo, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  CloudDownload,
  CloudUpload,
  Download,
  Eye,
  EyeOff,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import type { Exercise, MuscleGroup, TrackingType, WeightUnit } from '../types';
import { useApp } from '../store/AppContext';
import { formatSlotTarget, slugify } from '../store/selectors';
import { testGitHubConnection } from '../sync/github';
import { ExerciseThumbnail } from '../components/ExerciseThumbnail';
import {
  compressImageFile,
  getMuscleGroupLabel,
  inferMuscleGroup,
  MUSCLE_GROUPS,
} from '../utils/exerciseVisuals';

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
  const [exQuery, setExQuery] = useState('');
  const [editingEx, setEditingEx] = useState<Exercise | null>(null);
  const [creatingEx, setCreatingEx] = useState(false);
  const [formName, setFormName] = useState('');
  const [formUnit, setFormUnit] = useState<WeightUnit>('kg');
  const [formTracking, setFormTracking] = useState<TrackingType>('reps');
  const [formUni, setFormUni] = useState(false);
  const [formMuscle, setFormMuscle] = useState<MuscleGroup>('back');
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

  const filteredExercises = useMemo(() => {
    const q = exQuery.trim().toLowerCase();
    if (!q) return exercises;
    return exercises.filter((e) => e.name.toLowerCase().includes(q));
  }, [exercises, exQuery]);

  const openCreateEx = () => {
    setEditingEx(null);
    setCreatingEx(true);
    setFormName('');
    setFormUnit('kg');
    setFormTracking('reps');
    setFormUni(false);
    setFormMuscle('back');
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
    setFormImageUrl(ex.imageUrl ?? '');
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
    if (editingEx) {
      await upsertExercise({
        ...editingEx,
        name: clean,
        defaultUnit: formUnit,
        trackingType: formTracking,
        unilateral: formUni,
        muscleGroup: formMuscle,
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
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={exQuery}
                onChange={(e) => setExQuery(e.target.value)}
                placeholder="Buscar ejercicio..."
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
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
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
            {filteredExercises.map((ex) => (
              <button
                key={ex.id}
                type="button"
                onClick={() => openEditEx(ex)}
                className="flex w-full items-center justify-between gap-2.5 rounded-2xl border border-slate-200 bg-white px-3 py-2.5 text-left shadow-xs hover:bg-slate-50"
              >
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  <ExerciseThumbnail exercise={ex} size="sm" />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-900">
                      {ex.name}
                    </p>
                    <p className="truncate text-xs text-slate-500">
                      {getMuscleGroupLabel(inferMuscleGroup(ex))} · {ex.defaultUnit} ·{' '}
                      {ex.trackingType === 'time' ? 'Tiempo (s)' : 'Reps'}
                      {ex.unilateral ? ' · I|D' : ''}
                    </p>
                  </div>
                </div>
                <span className="shrink-0 text-xs font-medium text-indigo-600">
                  Editar
                </span>
              </button>
            ))}
          </div>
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
        </div>
      )}
    </div>
  );
};
