import test from 'node:test';
import assert from 'node:assert/strict';
import { isTransientFirestoreUnavailableError, mapAuthErrorToMessage } from './firebaseErrors';

test('detects Firebase unavailable error codes and offline messages', () => {
  assert.equal(
    isTransientFirestoreUnavailableError({
      code: 'unavailable',
      message: 'The operation could not be completed',
    }),
    true
  );
  assert.equal(
    isTransientFirestoreUnavailableError(
      new Error(
        '@firebase/firestore: Could not reach Cloud Firestore backend. FirebaseError: [code=unavailable]: The operation could not be completed'
      )
    ),
    true
  );
  assert.equal(
    isTransientFirestoreUnavailableError(
      new Error('Failed to get document because the client is offline.')
    ),
    true
  );
});

test('does not classify permission-denied or validation errors as transient unavailable', () => {
  assert.equal(
    isTransientFirestoreUnavailableError({
      code: 'permission-denied',
      message: 'Missing or insufficient permissions.',
    }),
    false
  );
  assert.equal(isTransientFirestoreUnavailableError(new Error('Invalid argument')), false);
  assert.equal(isTransientFirestoreUnavailableError(null), false);
});

test('maps Firebase auth error codes to localized messages', () => {
  assert.match(
    mapAuthErrorToMessage({ code: 'auth/network-request-failed' }),
    /নেটওয়ার্ক ত্রুটি/
  );
  assert.match(
    mapAuthErrorToMessage({ code: 'auth/unauthorized-domain' }),
    /অনুমোদিত নয়/
  );
});
