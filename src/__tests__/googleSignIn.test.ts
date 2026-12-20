import { describe, it, expect } from 'vitest';
import { googleOnIn, googleReturnError, googleReturnUrl } from '@/lib/googleSignIn';

describe('Continue with Google', () => {
  it('shows only where the auth server says Google is on', () => {
    expect(googleOnIn({ external: { google: true, email: true } })).toBe(true);
    expect(googleOnIn({ external: { google: false } })).toBe(false);
    expect(googleOnIn({ external: {} })).toBe(false);
    expect(googleOnIn({})).toBe(false);
    expect(googleOnIn(null)).toBe(false);
    expect(googleOnIn({ external: { google: 'true' } })).toBe(false);
  });

  it('comes back to the login page of the host it left from', () => {
    expect(googleReturnUrl('https://staging.getonetwo.com', 'signin')).toBe('https://staging.getonetwo.com/login');
    expect(googleReturnUrl('https://maple.getonetwo.com', 'signin')).toBe('https://maple.getonetwo.com/login');
  });

  it('comes back into signup as the signed-in person when that is where it left from', () => {
    expect(googleReturnUrl('https://getonetwo.com', 'signup')).toBe('https://getonetwo.com/login?create=1&add=1');
  });

  it('says so when the visitor backed out at Google', () => {
    expect(googleReturnError('?error=access_denied&error_description=x', '')).toBe('Google sign-in was cancelled.');
    expect(googleReturnError('', '#error=access_denied')).toBe('Google sign-in was cancelled.');
  });

  it('passes on what went wrong otherwise, and nothing when nothing did', () => {
    expect(googleReturnError('?error=server_error&error_description=Unable+to+exchange+external+code', '')).toBe('Unable to exchange external code');
    expect(googleReturnError('?error=server_error', '')).toMatch(/did not finish/);
    expect(googleReturnError('?create=1&add=1', '#access_token=abc')).toBeNull();
    expect(googleReturnError('', '')).toBeNull();
  });
});
