import { kvs } from '@forge/kvs';

/** Per-installation settings (PLAN §13.2). Empty lists mean "nothing enabled": a safe default. */
export interface Settings {
  enabledSpaces: string[];
  enabledProjects: string[];
  /** Container key (space or project key) to default environment, for example { SD: 'prod' }. */
  defaultScopes: Record<string, string>;
  /** Kill switch for all LLM calls. The app keeps working read-only (PLAN NFR-5). */
  llmDisabled: boolean;
}

export const DEFAULT_SETTINGS: Settings = {
  enabledSpaces: [],
  enabledProjects: [],
  defaultScopes: {},
  llmDisabled: false,
};

export interface SettingsStore {
  load(): Promise<Settings>;
  save(s: Settings): Promise<void>;
}

const envList = (name: string): string[] =>
  (process.env[name] ?? '')
    .split(',')
    .map((x) => x.trim())
    .filter((x) => x !== '');

/**
 * Initial settings from environment variables (`forge variables set`): VERITY_SPACES, VERITY_PROJECTS,
 * VERITY_DEFAULT_SCOPE. They apply only while no settings have been saved; the Setup page overrides them.
 */
export function settingsFromEnv(): Settings {
  const spaces = envList('VERITY_SPACES');
  const projects = envList('VERITY_PROJECTS');
  const scope = (process.env['VERITY_DEFAULT_SCOPE'] ?? '').trim().toLowerCase();
  return {
    ...DEFAULT_SETTINGS,
    enabledSpaces: spaces,
    enabledProjects: projects,
    defaultScopes:
      scope === '' ? {} : Object.fromEntries([...spaces, ...projects].map((c) => [c, scope])),
  };
}

export const kvsSettings: SettingsStore = {
  async load() {
    const raw = await kvs.get<Partial<Settings>>('settings');
    return raw === undefined ? settingsFromEnv() : { ...DEFAULT_SETTINGS, ...raw };
  },
  async save(s) {
    await kvs.set('settings', s);
  },
};

export function isEnabled(s: Settings, product: 'confluence' | 'jira', container: string): boolean {
  return (product === 'confluence' ? s.enabledSpaces : s.enabledProjects).includes(container);
}

/** The app-wide kill switch (environment variable) or the per-installation switch. */
export const llmOff = (s: Settings): boolean =>
  s.llmDisabled || process.env['VERITY_LLM_DISABLED'] === 'true';
