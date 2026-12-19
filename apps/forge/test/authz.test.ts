import { describe, expect, it } from 'vitest';
import { ask } from '../ts/gateway/service.js';
import { createAttestation, revokeAttestation } from '../ts/gateway/authz.js';
import { Denied } from '../ts/gateway/principal.js';
import { A, B, buildWorld, everything, gatewayFor, publicOnly } from './gatewayHelpers.js';
import { env } from './helpers.js';

const SUBJECT = { entityId: 'sys:payment-api', attributeId: 'rate_limit.rpm' };
const OWNER = { accountId: 'owner-1' }; // the pages in the fixture world are owned by owner-1

describe('attestation authorization (PLAN §12.11, T9)', () => {
  it('AUTHZ-01 a user who is neither page owner, entity owner nor admin is refused', async () => {
    const w = await buildWorld();
    const gw = await gatewayFor(w, everything());
    expect(await createAttestation(gw, A, { subject: SUBJECT, value: '100 rpm' })).toEqual({
      ok: false,
      reason: 'not_authorized',
    });
    expect(gw.store.attestations).toHaveLength(0);
  });

  it('AUTHZ-02 the owner of the documenting page may attest', async () => {
    const w = await buildWorld();
    const gw = await gatewayFor(w, everything());
    const r = await createAttestation(gw, OWNER, {
      subject: SUBJECT,
      value: '100 rpm',
      note: 'verified in prod',
    });
    expect(r).toMatchObject({ ok: true, basis: 'page_owner' });
    expect(gw.store.attestations[0]).toMatchObject({
      authzBasis: 'page_owner',
      accountId: 'owner-1',
      basisRef: 'cf:page:1',
    });
  });

  it('AUTHZ-03 an entity owner and an admin may attest, and the basis is recorded', async () => {
    const w = await buildWorld();
    const gw = await gatewayFor(w, everything());
    gw.store.owners.set('sys:payment-api', ['acct-A']);
    expect(await createAttestation(gw, A, { subject: SUBJECT, value: '100 rpm' })).toMatchObject({
      ok: true,
      basis: 'entity_owner',
    });
    gw.store.owners.clear();
    gw.store.adminList = ['acct-B'];
    const bGw = await gatewayFor(w, everything());
    bGw.store.adminList = ['acct-B'];
    expect(await createAttestation(bGw, B, { subject: SUBJECT, value: '100 rpm' })).toMatchObject({
      ok: true,
      basis: 'admin',
    });
  });

  it('AUTHZ-04 nobody can attest about a subject they cannot see evidence for', async () => {
    const w = await buildWorld();
    const gw = await gatewayFor(w, publicOnly());
    gw.store.adminList = ['acct-B'];
    const r = await createAttestation(gw, B, {
      subject: { entityId: 'sys:billing-service', attributeId: 'timeout.ms' },
      value: '45 seconds',
    });
    expect(r).toEqual({ ok: false, reason: 'no_visible_evidence' });
  });

  it('AUTHZ-05 unparsed or incomparable values are rejected and the expiry is capped by policy', async () => {
    const w = await buildWorld();
    const gw = await gatewayFor(w, everything());
    expect(await createAttestation(gw, OWNER, { subject: SUBJECT, value: '12 widgets' })).toEqual({
      ok: false,
      reason: 'value_unparsed',
    });
    expect(
      await createAttestation(gw, OWNER, { subject: SUBJECT, value: 'a few widgets' }),
    ).toEqual({
      ok: false,
      reason: 'value_type_mismatch',
    });
    const r = await createAttestation(gw, OWNER, {
      subject: SUBJECT,
      value: '100 rpm',
      days: 9999,
    });
    expect(r.ok && Date.parse(r.expiresAt) - Date.parse(env.now())).toBe(90 * 86_400_000);
  });

  it('AUTHZ-06 only the attestor or an admin may revoke; others see "not found"', async () => {
    const w = await buildWorld();
    const gw = await gatewayFor(w, everything());
    const r = await createAttestation(gw, OWNER, { subject: SUBJECT, value: '100 rpm' });
    const id = r.ok ? r.attestationId : '';
    expect(await revokeAttestation(gw.store, env, A, id)).toEqual({ ok: false });
    gw.store.adminList = ['acct-A'];
    expect(await revokeAttestation(gw.store, env, A, id)).toEqual({ ok: true });
    expect(await revokeAttestation(gw.store, env, OWNER, id)).toEqual({ ok: false }); // already revoked
    await expect(revokeAttestation(gw.store, env, null, id)).rejects.toBeInstanceOf(Denied);
  });

  it('AUTHZ-07 a missing principal is denied', async () => {
    const w = await buildWorld();
    await expect(
      createAttestation(await gatewayFor(w, everything()), null, {
        subject: SUBJECT,
        value: '1 rpm',
      }),
    ).rejects.toBeInstanceOf(Denied);
  });

  it('AUTHZ-08 an attestation inherits the documented environment and is evidence: a differing value from the owner makes the page DOC_BEHIND but never a headline for config values', async () => {
    const w = await buildWorld();
    const gw = await gatewayFor(w, publicOnly());
    await createAttestation(gw, OWNER, { subject: SUBJECT, value: '200 rpm' });
    const r = await ask(gw, B, { question: 'What is the Payments API rate limit?' });
    expect(r.subjects[0]).toMatchObject({ rule: 'R7', status: 'DOC_BEHIND' });
    expect(r.subjects[0]?.headline).toBeNull(); // config_value attestations are not authoritative (policy v1)
  });

  it('AUTHZ-09 an attestation based on a hidden page is invisible to users who cannot see its basis', async () => {
    const w = await buildWorld();
    const full = await gatewayFor(w, everything());
    await createAttestation(full, OWNER, { subject: SUBJECT, value: '200 rpm' }); // basis: cf:page:1
    const hiddenBasis = new (await import('./gatewayHelpers.js')).PersonaVisibility(
      new Set(['cf:page:2']),
    );
    const limited = await gatewayFor(w, hiddenBasis);
    limited.store.attestations = full.store.attestations;
    const r = await ask(limited, B, { question: 'What is the Payments API timeout?' });
    expect(JSON.stringify(r)).not.toMatch(/200 rpm/);
  });
});
