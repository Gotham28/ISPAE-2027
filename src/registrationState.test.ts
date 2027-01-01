import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LIVE_TEST, showsRegistered } from './config/registration';
import type { Quote } from './paymentClient';
import { firstState, nextStep, registrationState, reviewedFee, type RegistrationState, type RegistrationStep } from './registrationState';

const quote: Quote = {
  available: true, category: 'ISPAE Member', period: 'early', validThroughIST: '2027-03-31', amountPaise: 950000, currency: 'INR', gstIncluded: true,
};
it('reads the payment status when an older server does not say who is registered', () => {
  const shown = (status: string, registered?: boolean, category = 'ISPAE Member') => showsRegistered({ status, registered, category });
  expect(['paid', 'partially_refunded', 'manually_paid'].map(status => shown(status))).toEqual([true, true, true]);
  expect(['pending', 'unverified', 'refunded'].map(status => shown(status))).toEqual([false, false, false]);
  expect([shown('paid', undefined, LIVE_TEST), shown('unverified', true), shown('paid', false)]).toEqual([false, true, false]);
});

const pending: Quote = { available: false, reason: 'fee_pending' };
const after = (...steps: RegistrationStep[]): RegistrationState => steps.reduce(registrationState, firstState);
const loaded = (answer: unknown): RegistrationStep[] => [{ type: 'load', attempt: 1 }, { type: 'settings', attempt: 1, answer }];

describe('what the registration form may do', () => {
  it('waits until the settings have arrived', () => {
    expect(firstState.payments).toBe('loading');
    expect(nextStep(firstState)).toBe('wait');
    expect(nextStep(after({ type: 'load', attempt: 1 }))).toBe('wait');
  });

  it('follows the state that the server names', () => {
    expect(after(...loaded({ state: 'enabled', preview: true }))).toMatchObject({ payments: 'enabled', preview: true });
    expect(nextStep(after(...loaded({ state: 'enabled', preview: false })))).toBe('review');
    expect(nextStep(after(...loaded({ state: 'disabled', preview: false })))).toBe('register');
    expect(nextStep(after(...loaded({ state: 'unavailable', preview: false })))).toBe('wait');
  });

  it('keeps a preview open while its settings load again, and after no clear answer', () => {
    const preview = loaded({ state: 'enabled', preview: true });
    const again: RegistrationStep = { type: 'load', attempt: 2 };
    const answer = (value: unknown): RegistrationStep => ({ type: 'settings', attempt: 2, answer: value });
    expect(after(...preview, again)).toMatchObject({ payments: 'loading', preview: true });
    expect(after(...preview, again, answer(undefined))).toMatchObject({ payments: 'unavailable', preview: true });
    expect(nextStep(after(...preview, again, answer(undefined)))).toBe('wait');
    // A clear answer decides.
    expect(after(...preview, again, answer({ state: 'disabled', preview: false }))).toMatchObject({ payments: 'disabled', preview: false });
    expect(after(...preview, again, answer({ state: 'enabled', preview: false }))).toMatchObject({ preview: false });
  });

  it.each([undefined, null, '', 'enabled', [], {}, { enabled: false }, { enabled: true }, { state: 'off' }, { state: 'loading' }, { state: true }, { error: 'x' }])(
    'waits after a failed or malformed answer: %j', answer => {
      expect(after(...loaded(answer))).toMatchObject({ payments: 'unavailable', preview: false });
      expect(nextStep(after(...loaded(answer)))).toBe('wait');
    });

  it('goes on after another try, and ignores the late answer to the first one', () => {
    const retried = after(...loaded(undefined), { type: 'load', attempt: 2 });
    expect(retried.payments).toBe('loading');
    const late = registrationState(retried, { type: 'settings', attempt: 1, answer: { state: 'disabled' } });
    expect(late.payments).toBe('loading');
    const ready = registrationState(late, { type: 'settings', attempt: 2, answer: { state: 'enabled' } });
    expect(ready.payments).toBe('enabled');
    expect(registrationState(ready, { type: 'settings', attempt: 1, answer: undefined }).payments).toBe('enabled');
  });

  it('registers only with a reviewed fee, and sends that fee', () => {
    const ready: RegistrationStep[] = [...loaded({ state: 'enabled' }), { type: 'edit', request: 1 }];
    const reviewed = after(...ready, { type: 'quote', request: 1, quote });
    expect(nextStep(reviewed)).toBe('register');
    expect(reviewedFee(reviewed)).toEqual({ period: 'early', amountPaise: 950000 });
    // Not payable online yet: nothing may be sent, until another category is chosen.
    const unpayable = after(...ready, { type: 'quote', request: 1, quote: pending });
    expect(nextStep(unpayable)).toBe('refused');
    expect(nextStep(registrationState(unpayable, { type: 'edit', request: 2 }))).toBe('review');
    expect(reviewedFee(unpayable)).toEqual({});
    expect(reviewedFee(after(...loaded({ state: 'disabled' })))).toEqual({});
  });

  it('drops the fee when the category or a detail changes, and on another try', () => {
    const reviewed = after(...loaded({ state: 'enabled' }), { type: 'edit', request: 1 }, { type: 'quote', request: 1, quote });
    const edited = registrationState(reviewed, { type: 'edit', request: 2 });
    expect([edited.quote, nextStep(edited)]).toEqual([undefined, 'review']);
    // The answer for the earlier category comes in late.
    expect(registrationState(edited, { type: 'quote', request: 1, quote }).quote).toBeUndefined();
    const again = registrationState(reviewed, { type: 'load', attempt: 2 });
    expect([again.quote, nextStep(again)]).toEqual([undefined, 'wait']);
    // A fee that arrives while the settings are loading, or are not "enabled", is not a reviewed fee.
    expect(registrationState(again, { type: 'quote', request: 1, quote }).quote).toBeUndefined();
  });
});

describe('the registration form', () => {
  afterEach(() => {
    vi.doUnmock('./config/event');
    vi.resetModules();
  });

  async function form(open: boolean) {
    vi.resetModules();
    vi.doMock('./config/event', async original => {
      const event = await original<typeof import('./config/event')>();
      return { ...event, EVENT_GATES: { ...event.EVENT_GATES, registrationOpen: open } };
    });
    vi.doMock('./components/UnniGuide', () => ({ earnStamp: () => undefined }));
    const { DelegateRegistration } = await import('./components/DelegateRegistration');
    return renderToStaticMarkup(createElement(DelegateRegistration));
  }

  it('holds a new registration while the settings load, and offers another try', async () => {
    const page = await form(true);
    expect(page).toContain('Try again');
    expect(page).toMatch(/<button[^>]*reg-submit-btn[^>]*disabled/);
    expect(page).toContain('Check registration');
  });

  it('never holds the check of an existing registration', async () => {
    const page = await form(false);
    expect(page).toContain('Find registration');
    expect(page).not.toMatch(/Try again|<button[^>]*reg-submit-btn[^>]*disabled/);
  });

  it.each([['#registration-form', 'Find your registration'], ['', 'Delegate details'], ['#other', 'Delegate details']])(
    'opens the check for the link in our emails, and a new registration for everyone else: "%s"', async (hash, title) => {
      vi.stubGlobal('window', { location: { hash } });
      try {
        const page = await form(true);
        expect(page).toContain(`<h2>${title}</h2>`);
      } finally {
        vi.unstubAllGlobals();
      }
    });
});
