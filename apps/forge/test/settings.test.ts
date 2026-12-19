import { afterEach, describe, expect, it } from 'vitest';
import { isEnabled, settingsFromEnv } from '../ts/settings.js';

const KEYS = ['VERITY_SPACES', 'VERITY_PROJECTS', 'VERITY_DEFAULT_SCOPE'];
afterEach(() => {
  for (const k of KEYS) Reflect.deleteProperty(process.env, k);
});

describe('initial settings from the environment', () => {
  it('enables nothing when no variable is set (safe default)', () => {
    const s = settingsFromEnv();
    expect(s.enabledSpaces).toEqual([]);
    expect(isEnabled(s, 'confluence', 'SD')).toBe(false);
  });

  it('reads comma-separated containers and applies one default environment to all', () => {
    process.env['VERITY_SPACES'] = 'SD, ENG ';
    process.env['VERITY_PROJECTS'] = 'PAY';
    process.env['VERITY_DEFAULT_SCOPE'] = 'Prod';
    const s = settingsFromEnv();
    expect(s.enabledSpaces).toEqual(['SD', 'ENG']);
    expect(s.defaultScopes).toEqual({ SD: 'prod', ENG: 'prod', PAY: 'prod' });
    expect(isEnabled(s, 'jira', 'PAY')).toBe(true);
    expect(isEnabled(s, 'jira', 'OTHER')).toBe(false);
  });
});
