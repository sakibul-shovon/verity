/** Typed errors of the LLM layer. They carry no content, only reasons (CONTRIBUTING §2.1). */

export class LlmError extends Error {
  constructor(
    message: string,
    readonly code: string,
  ) {
    super(message);
    this.name = new.target.name;
  }
}

/** The hour/day/lifetime budget cannot cover the estimated cost (INV-9). */
export class BudgetDenied extends LlmError {
  constructor(readonly bucket: string) {
    super(`LLM budget exhausted (${bucket})`, 'BUDGET_DENIED');
  }
}

/** The developer or admin kill switch is on (PLAN §24). */
export class LlmDisabled extends LlmError {
  constructor() {
    super('LLM calls are disabled', 'LLM_DISABLED');
  }
}

/** The platform call failed or returned nothing usable (timeout, 429, outage). */
export class LlmUnavailable extends LlmError {
  constructor(
    message: string,
    readonly retryable: boolean,
  ) {
    super(message, 'LLM_UNAVAILABLE');
  }
}
