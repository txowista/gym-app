import type {
  Exercise,
  GitHubSyncConfig,
  Program,
  WorkoutSession,
} from '../types';
import { groupSessionsByMonth } from '../store/selectors';

const API_BASE = 'https://api.github.com';

function encodeUtf8Base64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

function decodeUtf8Base64(base64: string): string {
  const clean = base64.replace(/\s+/g, '');
  const binary = atob(clean);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder('utf-8').decode(bytes);
}

export function isGitHubConfigured(config: GitHubSyncConfig): boolean {
  return Boolean(config.owner.trim() && config.repo.trim() && config.token.trim());
}

function headers(token: string): HeadersInit {
  return {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${token.trim()}`,
    'X-GitHub-Api-Version': '2022-11-28',
  };
}

function parseGitHubError(status: number, fallback: string): string {
  if (status === 401) return 'Token de GitHub inválido o caducado (401).';
  if (status === 403) return 'Sin permisos de lectura/escritura en el repositorio (403).';
  if (status === 404) return 'Repositorio o rama no encontrado (404).';
  if (status === 409) return 'Conflicto de versión en GitHub (409). Vuelve a intentar.';
  return fallback;
}

interface GitHubContentItem {
  name: string;
  path: string;
  sha: string;
  type: 'file' | 'dir';
  content?: string;
}

async function getFile(
  config: GitHubSyncConfig,
  filePath: string
): Promise<{ content: string; sha: string } | null> {
  const url = `${API_BASE}/repos/${encodeURIComponent(config.owner.trim())}/${encodeURIComponent(
    config.repo.trim()
  )}/contents/${filePath}?ref=${encodeURIComponent(config.branch.trim() || 'main')}`;

  const res = await fetch(url, { headers: headers(config.token) });
  if (res.status === 404) return null;
  if (!res.ok) {
    throw new Error(parseGitHubError(res.status, `Error leyendo ${filePath} (${res.status})`));
  }
  const data = (await res.json()) as GitHubContentItem;
  if (!data.content) return null;
  return {
    content: decodeUtf8Base64(data.content),
    sha: data.sha,
  };
}

async function listDir(
  config: GitHubSyncConfig,
  dirPath: string
): Promise<GitHubContentItem[]> {
  const url = `${API_BASE}/repos/${encodeURIComponent(config.owner.trim())}/${encodeURIComponent(
    config.repo.trim()
  )}/contents/${dirPath}?ref=${encodeURIComponent(config.branch.trim() || 'main')}`;

  const res = await fetch(url, { headers: headers(config.token) });
  if (res.status === 404) return [];
  if (!res.ok) {
    throw new Error(parseGitHubError(res.status, `Error listando ${dirPath} (${res.status})`));
  }
  const data = await res.json();
  return Array.isArray(data) ? (data as GitHubContentItem[]) : [];
}

async function putFile(
  config: GitHubSyncConfig,
  filePath: string,
  textContent: string,
  message: string
): Promise<void> {
  const existing = await getFile(config, filePath);
  if (existing && existing.content === textContent) {
    return; // Skip unchanged files
  }

  const url = `${API_BASE}/repos/${encodeURIComponent(config.owner.trim())}/${encodeURIComponent(
    config.repo.trim()
  )}/contents/${filePath}`;

  const body: Record<string, string> = {
    message,
    content: encodeUtf8Base64(textContent),
    branch: config.branch.trim() || 'main',
  };
  if (existing?.sha) {
    body.sha = existing.sha;
  }

  const res = await fetch(url, {
    method: 'PUT',
    headers: {
      ...headers(config.token),
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) {
    throw new Error(parseGitHubError(res.status, `Error guardando ${filePath} (${res.status})`));
  }
}

export async function testGitHubConnection(
  config: GitHubSyncConfig
): Promise<{ fullName: string; isPrivate: boolean; defaultBranch: string }> {
  if (!isGitHubConfigured(config)) {
    throw new Error('Completa usuario, repositorio y token.');
  }
  const url = `${API_BASE}/repos/${encodeURIComponent(config.owner.trim())}/${encodeURIComponent(
    config.repo.trim()
  )}`;
  const res = await fetch(url, { headers: headers(config.token) });
  if (!res.ok) {
    throw new Error(parseGitHubError(res.status, `Error de conexión (${res.status})`));
  }
  const repo = (await res.json()) as {
    full_name: string;
    private: boolean;
    default_branch: string;
  };
  return {
    fullName: repo.full_name,
    isPrivate: repo.private,
    defaultBranch: repo.default_branch,
  };
}

export async function pullFromGitHub(config: GitHubSyncConfig): Promise<{
  exercises: Exercise[] | null;
  program: Program | null;
  sessions: WorkoutSession[] | null;
}> {
  if (!isGitHubConfigured(config)) {
    throw new Error('GitHub no está configurado.');
  }

  const [exFile, progFile, historyItems] = await Promise.all([
    getFile(config, 'exercises.json'),
    getFile(config, 'program.json'),
    listDir(config, 'history'),
  ]);

  const exercises = exFile ? (JSON.parse(exFile.content) as Exercise[]) : null;
  const program = progFile ? (JSON.parse(progFile.content) as Program) : null;

  const monthFiles = historyItems.filter(
    (item) => item.type === 'file' && /^\d{4}-\d{2}\.json$/.test(item.name)
  );

  let sessions: WorkoutSession[] | null = null;
  if (monthFiles.length > 0) {
    const loaded = await Promise.all(
      monthFiles.map(async (f) => {
        const fileData = await getFile(config, f.path);
        if (!fileData) return [] as WorkoutSession[];
        return JSON.parse(fileData.content) as WorkoutSession[];
      })
    );
    sessions = loaded.flat();
  }

  return { exercises, program, sessions };
}

export interface PushScope {
  exercises?: boolean;
  program?: boolean;
  months?: string[];
}

export async function pushToGitHub(
  config: GitHubSyncConfig,
  payload: {
    exercises: Exercise[];
    program: Program | null;
    sessions: WorkoutSession[];
  },
  scope?: PushScope
): Promise<void> {
  if (!isGitHubConfigured(config)) {
    throw new Error('GitHub no está configurado.');
  }

  const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ');
  const pushExercises = scope === undefined ? true : Boolean(scope.exercises);
  const pushProgram = scope === undefined ? true : Boolean(scope.program);

  if (pushExercises) {
    await putFile(
      config,
      'exercises.json',
      JSON.stringify(payload.exercises, null, 2) + '\n',
      `sync: update exercises (${stamp})`
    );
  }

  if (pushProgram && payload.program) {
    await putFile(
      config,
      'program.json',
      JSON.stringify(payload.program, null, 2) + '\n',
      `sync: update program (${stamp})`
    );
  }

  const byMonth = groupSessionsByMonth(payload.sessions);
  const monthsToWrite =
    scope === undefined ? Object.keys(byMonth) : scope.months ?? [];

  for (const month of monthsToWrite) {
    const list = byMonth[month] ?? [];
    await putFile(
      config,
      `history/${month}.json`,
      JSON.stringify(list, null, 2) + '\n',
      `sync: update history/${month}.json (${stamp})`
    );
  }
}
