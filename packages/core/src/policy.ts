import type { ClaimType } from './contracts.js';

/** Authority policy v1. PLAN §12.5 "Policy v1". Versioned, read-only in the hackathon UI. */
export interface Policy {
  version: string;
  completedResolutions: readonly string[];
  abandonedResolutions: readonly string[];
  irrelevantResolutions: readonly string[];
  duplicateResolution: string;
  /** Whether a fresh authorized attestation may supply a headline value, per claim type. */
  attestationIsAuthoritative: Readonly<Record<ClaimType, boolean>>;
  /** Whether a release record can establish a changed value, per claim type. Jira cannot "release" an HR policy. */
  releaseEstablishes: Readonly<Record<ClaimType, boolean>>;
  attestationMaxAgeDays: number;
}

export const DEFAULT_POLICY: Policy = {
  version: 'v1',
  completedResolutions: ['Done', 'Fixed', 'Resolved'],
  abandonedResolutions: ["Won't Do", "Won't Fix", 'Declined'],
  irrelevantResolutions: ['Cannot Reproduce', 'Incomplete'],
  duplicateResolution: 'Duplicate',
  attestationIsAuthoritative: {
    config_value: false,
    process: true,
    policy: true,
    ownership: true,
    dependency: false,
    other: false,
  },
  releaseEstablishes: {
    config_value: true,
    process: false,
    policy: false,
    ownership: false,
    dependency: true,
    other: false,
  },
  attestationMaxAgeDays: 90,
};
