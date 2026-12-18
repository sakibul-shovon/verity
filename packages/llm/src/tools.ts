import { CandidateSchema } from '@verity/core';
import { z } from 'zod';
import type { ToolSpec } from './client.js';

/** Tool schemas (PLAN §13.4). Zod is the single source: validation and the JSON Schema sent to the model. */

export const RecordClaims = z.object({ claims: z.array(CandidateSchema).max(25) });

export const ChangeSchema = z.object({
  quote: z.string(),
  subject_text: z.string().min(1),
  attribute_text: z.string().min(1),
  kind: z.enum(['set', 'revert', 'remove']),
  from_value_text: z.string().optional(),
  to_value_text: z.string().optional(),
  scope_text: z.string().optional(),
});
export type Change = z.infer<typeof ChangeSchema>;
export const RecordChanges = z.object({ changes: z.array(ChangeSchema).max(15) });

export const MapTerms = z.object({
  mappings: z
    .array(
      z.object({
        term: z.string(),
        kind: z.enum(['entity', 'attribute']),
        choice: z.string(),
        new_slug: z
          .string()
          .regex(/^[a-z0-9][a-z0-9._-]{0,60}$/)
          .optional(),
      }),
    )
    .max(40),
});

export const SelectSubjects = z.object({
  subjects: z
    .array(
      z.object({
        entity_id: z.string(),
        attribute_id: z.string(),
        scope_text: z.string().optional(),
      }),
    )
    .max(3),
  unanswerable: z.boolean(),
});

export const VerifyAssertion = z.object({
  verdict: z.enum(['yes', 'no', 'ambiguous']),
  reason_code: z.enum(['negated', 'past', 'conditional', 'planned', 'example', 'other', 'ok']),
});

export function toolSpec(name: string, description: string, schema: z.ZodType): ToolSpec {
  const parameters: Record<string, unknown> = { ...z.toJSONSchema(schema) };
  delete parameters['$schema'];
  return { name, description, parameters };
}

export const TOOLS = {
  record_claims: toolSpec(
    'record_claims',
    'Record the factual statements found in the document.',
    RecordClaims,
  ),
  record_changes: toolSpec(
    'record_changes',
    'Record the changes the work item asks for.',
    RecordChanges,
  ),
  map_terms: toolSpec(
    'map_terms',
    'Map each term to one of the supplied candidate ids, or NEW.',
    MapTerms,
  ),
  select_subjects: toolSpec(
    'select_subjects',
    'Choose which of the supplied subjects the question is about.',
    SelectSubjects,
  ),
  verify_assertion: toolSpec(
    'verify_assertion',
    'Decide whether the quote states the value as a current fact.',
    VerifyAssertion,
  ),
} as const;
