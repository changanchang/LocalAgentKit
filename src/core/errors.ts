export type RegistryErrorCode =
  | 'invalid_model_id'
  | 'model_not_found'
  | 'agent_unavailable';

/** Messages are safe constants, never provider stderr or user input. */
export class RegistryError extends Error {
  readonly code: RegistryErrorCode;
  constructor(code: RegistryErrorCode) {
    const messages: Record<RegistryErrorCode, string> = {
      invalid_model_id: 'Use a source-qualified model ID from the model list.',
      model_not_found: 'This model is not listed by its selected agent.',
      agent_unavailable: 'The selected agent is not ready.',
    };
    super(messages[code]);
    this.name = 'RegistryError';
    this.code = code;
  }
}
