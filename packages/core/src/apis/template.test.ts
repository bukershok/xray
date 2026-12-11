import { describe, expect, it } from 'vitest';
import { withGraphqlOperation } from './graphql';
import { pathTemplate } from './template';

function base64url(value: object): string {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

const JWT = `${base64url({ alg: 'HS256', typ: 'JWT' })}.${base64url({ sub: 'user-1' })}.c2lnbmF0dXJl`;

describe('pathTemplate', () => {
  it('replaces numbers', () => {
    expect(pathTemplate('https://a.test/api/users/123/orders/7')).toBe(
      '/api/users/{id}/orders/{id}',
    );
  });

  it('replaces UUIDs', () => {
    expect(pathTemplate('https://a.test/api/items/3f2b8c1e-9d4a-4b6f-8e2a-1c5d7e9f0a3b')).toBe(
      '/api/items/{id}',
    );
  });

  it('replaces emails, also when percent-encoded', () => {
    expect(pathTemplate('https://a.test/api/users/jo@example.com')).toBe('/api/users/{id}');
    expect(pathTemplate('https://a.test/api/users/jo%40example.com/roles')).toBe(
      '/api/users/{id}/roles',
    );
  });

  it('replaces JWTs', () => {
    expect(pathTemplate(`https://a.test/api/reset/${JWT}`)).toBe('/api/reset/{id}');
  });

  it('replaces hex and base64-looking ids', () => {
    expect(pathTemplate('https://a.test/api/docs/507f1f77bcf86cd799439011')).toBe('/api/docs/{id}');
    expect(pathTemplate('https://a.test/api/files/Ab3dEf9hIj2kLm5nOp')).toBe('/api/files/{id}');
  });

  it('keeps plain words, versions and short names', () => {
    const path = '/api/v1/oauth2/users/me/facade/profile-settings';
    expect(pathTemplate(`https://a.test${path}`)).toBe(path);
  });

  it('leaves the query out', () => {
    expect(pathTemplate('https://a.test/api/items?id=5&key=abc')).toBe('/api/items');
    expect(pathTemplate('https://a.test')).toBe('/');
  });
});

describe('withGraphqlOperation', () => {
  const body = JSON.stringify({
    operationName: 'GetUser',
    variables: { email: 'jo@example.com' },
    query: 'query GetUser($email: String!) { user(email: $email) { id } }',
  });

  it('adds the operation name and nothing else', () => {
    const template = withGraphqlOperation('/api/graphql', body);
    expect(template).toBe('/api/graphql (GetUser)');
    expect(template).not.toContain('jo@example.com');
  });

  it('keeps the plain path when there is no usable name', () => {
    expect(withGraphqlOperation('/graphql', undefined)).toBe('/graphql');
    expect(withGraphqlOperation('/graphql', 'not json')).toBe('/graphql');
    expect(withGraphqlOperation('/graphql', '{"query":"{ me { id } }"}')).toBe('/graphql');
    expect(withGraphqlOperation('/graphql', '{"operationName":"<b>x</b>"}')).toBe('/graphql');
  });

  it('leaves other paths alone', () => {
    expect(withGraphqlOperation('/api/users', body)).toBe('/api/users');
  });
});
