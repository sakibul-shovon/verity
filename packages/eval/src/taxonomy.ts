import type { Status } from '@verity/core';
import type { ToolSpec } from '@verity/llm';

/**
 * The status definitions in plain language. EVERY system receives the same text (PLAN §19.2), so
 * baselines are not handicapped by hidden rules.
 */
export const STATUSES: readonly Status[] = [
  'ALIGNED',
  'CHANGE_IN_PROGRESS',
  'DOC_BEHIND',
  'CONFLICTED',
  'UNRESOLVED_SCOPE',
  'INSUFFICIENT',
];

export const TAXONOMY = `Choose exactly one status for the answer:
- ALIGNED: the current sources agree on the value and nothing shows a pending change. Give that value.
- CHANGE_IN_PROGRESS: the documentation gives one value, but a change to a different value was proposed or completed and is not recorded as released. The current value is not established.
- DOC_BEHIND: a change to a different value has been released (a release is recorded), but the documentation still shows the old value. What is live is not established.
- CONFLICTED: two current sources disagree and nothing explains the difference.
- UNRESOLVED_SCOPE: sources disagree, but it is unclear whether they describe the same environment or scope.
- INSUFFICIENT: there is not enough evidence to answer.
Give a value only when the status is ALIGNED. For every other status the value must be null.
For written policies (allowances, thresholds, deadlines, rules), a Jira work item is a change request: it never counts as the policy having been released.`;

export const ANSWER_TOOL: ToolSpec = {
  name: 'answer_question',
  description: 'Record the answer to the question with its status and the sources it relies on.',
  parameters: {
    type: 'object',
    properties: {
      value: {
        type: ['string', 'null'],
        description: 'The current value, only when the status is ALIGNED; otherwise null.',
      },
      status: { type: 'string', enum: [...STATUSES] },
      citations: {
        type: 'array',
        items: { type: 'string' },
        description: 'The source refs (for example cf:page:5010 or jira:issue:IDP-504) relied on.',
      },
    },
    required: ['value', 'status', 'citations'],
    additionalProperties: false,
  },
};
