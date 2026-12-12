import { classifyField, fieldLabel, type FieldClass } from '@xray/core/view';
import type { Exchange } from '@xray/core';
import { Secret } from '../../components/Secret';

/** Enough for any real form; a longer list is data, not something a person typed. */
const MAX_FIELDS = 40;

const ROLE: Record<FieldClass, string> = {
  password: 'Password or code',
  token: 'Token or key',
  person: 'Who you are (name, email, account)',
  safe: 'Setting',
  unknown: 'Other',
};

/** Values a person would not want on screen when sharing it; shown after a click. */
const HIDDEN: ReadonlySet<FieldClass> = new Set(['password', 'token', 'person', 'unknown']);

function headerOf(exchange: Exchange, name: string): string {
  const key = Object.keys(exchange.requestHeaders).find((k) => k.toLowerCase() === name);
  return key ? (exchange.requestHeaders[key] ?? '') : '';
}

function jsonFields(body: string): Array<[string, string]> | null {
  try {
    const parsed: unknown = JSON.parse(body);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    return Object.entries(parsed).map(([k, v]) => [
      k,
      typeof v === 'string' ? v : JSON.stringify(v),
    ]);
  } catch {
    return null;
  }
}

/** The fields of a form or JSON body, as name and value. Null for any other body. */
export function sentFields(exchange: Exchange): Array<[string, string]> | null {
  const body = exchange.postData;
  if (!body) return null;
  const type = headerOf(exchange, 'content-type').toLowerCase();
  if (type.includes('json') || body.trimStart().startsWith('{')) return jsonFields(body);
  if (type.includes('x-www-form-urlencoded')) return [...new URLSearchParams(body)];
  return null;
}

export function SentFields({
  fields,
  canReveal,
}: {
  fields: Array<[string, string]>;
  canReveal: boolean;
}) {
  return (
    <table className="table sent-fields">
      <thead>
        <tr>
          <th>Field</th>
          <th>Likely holds</th>
          <th>Value</th>
        </tr>
      </thead>
      <tbody>
        {fields.slice(0, MAX_FIELDS).map(([name, value], i) => {
          const role = classifyField(name);
          return (
            <tr key={`${name}-${i}`}>
              <td className="mono selectable">{name}</td>
              <td>{fieldLabel(name) ?? ROLE[role]}</td>
              <td className="mono selectable">
                {HIDDEN.has(role) ? <Secret value={value} canReveal={canReveal} /> : value}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
