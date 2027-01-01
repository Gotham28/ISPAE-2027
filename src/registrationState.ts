import type { Quote } from './paymentClient';

// What the registration form may do, apart from the screen, so every order of answers can be tested.

/** The server names the last three. Until it has answered, and after an answer that makes no sense, nobody registers. */
export type Payments = 'loading' | 'disabled' | 'enabled' | 'unavailable';

export interface RegistrationState {
  payments: Payments;
  preview: boolean;
  /** The newest try to load the settings, and the newest version of the details. Answers to older ones are ignored. */
  attempt: number;
  request: number;
  /** The fee that the delegate has reviewed for the details as they are now. */
  quote?: Quote;
}

export type RegistrationStep =
  | { type: 'load'; attempt: number }
  | { type: 'settings'; attempt: number; answer: unknown }
  | { type: 'edit'; request: number }
  | { type: 'quote'; request: number; quote: Quote };

export const firstState: RegistrationState = { payments: 'loading', preview: false, attempt: 0, request: 0 };

function readSettings(answer: unknown, before: boolean): Pick<RegistrationState, 'payments' | 'preview'> {
  const { state, preview } = (answer && typeof answer === 'object' ? answer : {}) as Record<string, unknown>;
  const known = state === 'disabled' || state === 'enabled' || state === 'unavailable';
  return { payments: known ? state : 'unavailable', preview: known ? state === 'enabled' && preview === true : before };
}

export function registrationState(state: RegistrationState, step: RegistrationStep): RegistrationState {
  switch (step.type) {
    // No details are numbered -1, so a fee that was on its way does not count either. A preview stays open meanwhile.
    case 'load': return { ...firstState, preview: state.preview, attempt: step.attempt, request: -1 };
    case 'settings': return step.attempt === state.attempt ? { ...state, ...readSettings(step.answer, state.preview) } : state;
    case 'edit': return { ...state, request: step.request, quote: undefined };
    case 'quote': return state.payments === 'enabled' && step.request === state.request ? { ...state, quote: step.quote } : state;
  }
}

/** Looking up an earlier registration never waits for this. */
export function nextStep({ payments, quote }: RegistrationState): 'wait' | 'review' | 'register' | 'refused' {
  if (payments === 'disabled') return 'register';
  if (payments !== 'enabled') return 'wait';
  if (!quote) return 'review';
  // Nobody is registered without a payment, so the details of a category that cannot be paid are not sent.
  return quote.available ? 'register' : 'refused';
}

/** Sent with the registration. The server compares it with the fee of that moment. */
export const reviewedFee = ({ quote }: RegistrationState) =>
  quote?.available ? { period: quote.period, amountPaise: quote.amountPaise } : {};
