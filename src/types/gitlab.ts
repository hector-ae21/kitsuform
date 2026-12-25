/** Query parameters of a request. */
export type Query = Readonly<Record<string, string | number | boolean>>;

/**
 * Read access to the GitLab API, by GET only. Writing belongs to `Writer`, so
 * that code which only holds this one cannot change anything.
 */
export interface Reader {
  /** GET one document. Paths start with `/` and are relative to `/api/v4`. */
  get(path: string, query?: Query): Promise<unknown>;
  /** GET every item of a paginated collection. */
  getAll(path: string, query?: Query): Promise<unknown[]>;
}

/** A validated instance address. */
export interface Address {
  /** Origin and optional path prefix, without a trailing slash. */
  readonly base: string;
}

/** What a client needs. The last three exist so that tests control time. */
export interface ClientOptions {
  readonly address: Address;
  readonly token: string;
  /** Requests in flight at once. */
  readonly concurrency?: number;
  readonly timeoutMs?: number;
  readonly sleep?: (milliseconds: number) => Promise<unknown>;
  /** A number in `[0, 1)`, for the jitter between attempts. */
  readonly random?: () => number;
  /** Values besides the token that errors never repeat; read at each error. */
  readonly secrets?: readonly string[];
  /** Told when a write has to wait before it is sent again. */
  readonly waiting?: (message: string) => void;
}

/** Why a request failed. */
export type GitLabErrorKind =
  | 'auth'
  | 'forbidden'
  | 'not-found'
  | 'rate-limit'
  | 'unavailable'
  | 'invalid'
  | 'moved'
  | 'protocol';

/** Version and edition of an instance. */
export interface Instance {
  readonly version: string;
  readonly edition: 'CE' | 'EE' | 'unknown';
  /** The plan of the instance, when it says one. */
  readonly tier?: string;
}

/** What GitLab says about the token in use. */
export interface TokenFacts {
  readonly name: string;
  /** The user the token acts as. */
  readonly userId: number;
  readonly scopes: readonly string[];
  /** `YYYY-MM-DD`, or `null` when the token does not expire. */
  readonly expiresAt: string | null;
}

/** Who a token acts as. */
export type TokenKind = 'personal' | 'project' | 'group' | 'bot' | 'unknown';

/** The answer of `inspect instance`. */
export interface InstanceReport extends Instance {
  readonly token: Omit<TokenFacts, 'userId'> & { readonly kind: TokenKind };
}

/** A group as the API returns it, reduced to what is used. */
export interface Group {
  readonly id: number;
  readonly fullPath: string;
  readonly visibility: string;
  /** Id of the group it is in, `0` for a top-level group. */
  readonly parentId: number;
}

/** A project of a group listing. */
export interface ProjectRef {
  readonly id: number;
  /** Full path, namespace included. */
  readonly fullPath: string;
  /** Path below the declared group. */
  readonly path: string;
  readonly namespaceId: number;
  readonly archived: boolean;
  readonly pendingDeletion: boolean;
  /** The attributes the listing returned, without its secrets. */
  readonly attributes: Readonly<Record<string, unknown>>;
}
