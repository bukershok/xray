import { z } from 'zod';

const GRAPHQL_PATH = /\/graphql$/i;
/** A GraphQL name, as the GraphQL spec defines it. Anything else is not shown. */
const OPERATION_NAME = /^[_A-Za-z][_0-9A-Za-z]*$/;
/** Longer names are unlikely to be real operation names: do not show them. */
const OPERATION_NAME_MAX_LENGTH = 100;

const operationBodySchema = z.object({ operationName: z.string() });

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    // Not JSON: the body is not a GraphQL request we can read, so there is no name to show.
    return null;
  }
}

/**
 * The operation name of a GraphQL call, e.g. GetUser. Only the name: never the variables or the
 * query text, which can hold personal data.
 */
function operationName(postData: string | undefined): string | null {
  if (!postData) return null;
  const body = operationBodySchema.safeParse(parseJson(postData));
  if (!body.success) return null;
  const name = body.data.operationName;
  return name.length <= OPERATION_NAME_MAX_LENGTH && OPERATION_NAME.test(name) ? name : null;
}

/** Adds the GraphQL operation name to a /graphql path, e.g. /graphql (GetUser). */
export function withGraphqlOperation(template: string, postData: string | undefined): string {
  if (!GRAPHQL_PATH.test(template)) return template;
  const name = operationName(postData);
  return name ? `${template} (${name})` : template;
}
