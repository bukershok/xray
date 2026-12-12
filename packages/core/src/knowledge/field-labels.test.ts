import { describe, expect, it } from 'vitest';
import { classifyField } from '../masking/names';
import { fieldLabel } from './field-labels';

describe('fieldLabel', () => {
  it('names SAML and OAuth fields in plain words, in any case', () => {
    expect(fieldLabel('SAMLResponse')).toMatch(/^SAML message/);
    expect(fieldLabel('RelayState')).toBe('Return address (SAML)');
    expect(fieldLabel('code_verifier')).toBe('PKCE secret');
    expect(fieldLabel('STATE')).toBe('Anti-forgery value');
  });

  it('leaves other fields to the masking classes', () => {
    expect(fieldLabel('shipping_note')).toBeUndefined();
  });

  it('does not change which values are hidden', () => {
    expect(classifyField('code_verifier')).toBe('token');
    expect(classifyField('SAMLResponse')).toBe('unknown');
    expect(classifyField('client_id')).toBe('safe');
  });
});
