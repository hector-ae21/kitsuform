import type { Query } from './gitlab.js';

/** A GraphQL document that only reads. */
export type GraphQLQuery = `query${string}`;

/** A GraphQL document that changes something. */
export type GraphQLMutation = `mutation${string}`;

/**
 * Write access to the GitLab API. No request is ever retried: after a failure
 * that leaves the outcome unknown, the caller reads again.
 *
 * `query` is the one read that is sent by POST, because branch rule ids only
 * exist in GraphQL.
 */
export interface Writer {
  post(path: string, body: unknown): Promise<unknown>;
  put(path: string, body: unknown): Promise<unknown>;
  patch(path: string, body: unknown): Promise<unknown>;
  delete(path: string, query?: Query): Promise<void>;
  /** The `data` of a GraphQL query. */
  query(document: GraphQLQuery, variables: Record<string, unknown>): Promise<unknown>;
  /** The `data` of a GraphQL mutation. */
  mutate(document: GraphQLMutation, variables: Record<string, unknown>): Promise<unknown>;
}
