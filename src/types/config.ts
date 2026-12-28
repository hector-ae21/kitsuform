/** A value a policy may ask for. */
export type SettingValue = string | number | boolean | readonly string[];

/** Who may do something to a protected branch or tag. */
export type Level = 'no one' | 'developers' | 'maintainers' | 'administrators';

/** Whether an entry of a list should exist. */
export type State = 'present' | 'absent';

/** One who may do something: a role, a user or a group. */
export interface AccessEntry {
  readonly level?: Level;
  /** Username. */
  readonly user?: string;
  /** Full path of the group. */
  readonly group?: string;
  /** Approvals needed from it, for those who approve a deployment. */
  readonly required?: number;
}

/** A single role, or the roles, users and groups one by one. */
export type AccessRule = Level | readonly AccessEntry[];

/** A protected branch. A key left out is not managed. */
export interface BranchRule {
  readonly name: string;
  readonly push?: AccessRule;
  readonly merge?: AccessRule;
  readonly allow_force_push?: boolean;
  /** Titles of the deploy keys that may push. */
  readonly deploy_keys?: readonly string[];
  readonly state?: State;
}

/** A protected tag. */
export interface TagRule {
  readonly name: string;
  readonly create?: AccessRule;
  readonly state?: State;
}

/** A merge request approval rule. A key left out is not managed. */
export interface ApprovalRule {
  readonly name: string;
  readonly required?: number;
  /** Usernames. */
  readonly users?: readonly string[];
  /** Full paths. */
  readonly groups?: readonly string[];
  /** The protected branches it applies to; an empty list means every branch. */
  readonly branches?: 'all protected' | readonly string[];
  /** The rule that any eligible user can fulfil. */
  readonly any?: boolean;
  readonly state?: State;
}

/** A protected environment. A key left out is not managed. */
export interface EnvironmentRule {
  readonly name: string;
  readonly deploy?: readonly AccessEntry[];
  readonly approvals?: readonly AccessEntry[];
  readonly state?: State;
}

/** A label of a project. */
export interface LabelRule {
  readonly name: string;
  readonly color?: string;
  readonly description?: string;
  /** The name it had before, to rename it instead of creating another. */
  readonly renamed_from?: string;
  readonly state?: State;
}

/** A CI/CD variable. An attribute left out is not managed. */
export interface VariableRule {
  readonly key: string;
  /** The environment scope; `*` when absent. */
  readonly environment?: string;
  /** The environment variable that holds the value, where Kitsuform runs. */
  readonly value_from?: string;
  /** Whether a missing or empty environment variable means an empty value. */
  readonly allow_empty?: boolean;
  readonly masked?: boolean;
  /** Only decided when the variable is created. */
  readonly hidden?: boolean;
  readonly protected?: boolean;
  readonly raw?: boolean;
  readonly type?: 'env_var' | 'file';
  readonly description?: string;
  readonly state?: State;
}

/**
 * A webhook, identified by its exact URL. It holds exactly one of `url` and
 * `url_from`. Any other key left out is not managed.
 */
export interface WebhookRule {
  readonly url?: string;
  /** The environment variable that holds the URL, when the URL is a secret. */
  readonly url_from?: string;
  /** The events that send it; every other one is off. */
  readonly events?: readonly string[];
  readonly branch_filter?: string;
  readonly ssl_verification?: boolean;
  /** The environment variable that holds the secret token. */
  readonly token_from?: string;
  readonly state?: State;
}

/** A deploy key, identified by the fingerprint of its public key. */
export interface DeployKeyRule {
  readonly key: string;
  readonly title?: string;
  readonly can_push?: boolean;
  readonly state?: State;
}

/** The levels of a member or of a shared group. */
export type MemberLevel = 'guest' | 'planner' | 'reporter' | 'developer' | 'maintainer' | 'owner';

/** Access for one user or group. Without `expires` it does not expire. */
export interface Grant {
  /** Username, or full path of the group. Compared without case. */
  readonly name: string;
  readonly level: MemberLevel;
  /** `YYYY-MM-DD`. */
  readonly expires?: string;
}

/** `exact` also removes direct access the file does not name. */
export type GrantMode = 'additive' | 'exact';

/** The members or shared groups a policy manages. */
export interface Grants {
  readonly mode: GrantMode;
  readonly entries: readonly Grant[];
}

/** The lists a policy may declare. */
export interface ResourceLists {
  readonly protected_branches?: readonly BranchRule[];
  readonly protected_tags?: readonly TagRule[];
  readonly labels?: readonly LabelRule[];
  readonly variables?: readonly VariableRule[];
  readonly webhooks?: readonly WebhookRule[];
  readonly deploy_keys?: readonly DeployKeyRule[];
  readonly approval_rules?: readonly ApprovalRule[];
  readonly protected_environments?: readonly EnvironmentRule[];
}

/**
 * What one layer writes: settings by section and key, and lists. `null`
 * removes an inherited value.
 */
export type PolicyLayer = Readonly<Record<string, unknown>>;

/** What the file says about one subgroup. */
export interface SubgroupDeclaration {
  /** Path below the group, as written. */
  readonly path: string;
  readonly policy: PolicyLayer;
}

/** The checks `audit` runs on every project of a group. */
export interface AuditRules {
  readonly require_description?: boolean;
  readonly require_topics?: boolean;
  readonly require_type?: boolean;
  readonly max_topics?: number;
}

/** What the file says about one project. */
export interface ProjectDeclaration {
  /** Path below the group, as written. */
  readonly path: string;
  readonly type?: string;
  readonly manage: boolean;
  readonly policy: PolicyLayer;
}

/** One declared group. */
export interface GroupConfig {
  /** Full path of the group, as written. */
  readonly path: string;
  readonly audit: AuditRules;
  /** What applies to the group itself: `settings`, access, `variables` and `webhooks`. */
  readonly own: PolicyLayer;
  /** Keyed by the lowercase path below the group. */
  readonly subgroups: ReadonlyMap<string, SubgroupDeclaration>;
  readonly exclude: readonly string[];
  readonly defaults: PolicyLayer;
  readonly types: ReadonlyMap<string, PolicyLayer>;
  /** Keyed by the lowercase path below the group. */
  readonly projects: ReadonlyMap<string, ProjectDeclaration>;
}

/** One file the policy was read from. */
export interface ConfigSource {
  /** Path relative to the directory of the entry file. */
  readonly file: string;
  readonly sha256: string;
}

/** What tells a policy that was loaded from an object written by hand. */
declare const loaded: unique symbol;

/** A loaded policy. Only `loadConfig` makes one. */
export interface Config {
  readonly [loaded]: true;
  readonly version: 1;
  /** The entry file, as given. */
  readonly path: string;
  /** Every `host` statement of the entry file and its imports. */
  readonly hosts: readonly string[];
  /** In merge order. */
  readonly sources: readonly ConfigSource[];
}

/** A loaded policy as Kitsuform uses it, with its imports merged in. */
export interface LoadedConfig extends Config {
  readonly groups: readonly GroupConfig[];
  /** `file:line` of the last file that writes a path of keys. */
  readonly where: (path: readonly string[]) => string;
}

/** The policy that applies to one group or project once its layers are combined. */
export interface ResolvedPolicy extends ResourceLists {
  readonly members?: Grants;
  readonly shared_with?: Grants;
  /** For each managed key, the path of keys below the group that wrote it. */
  readonly origins: ReadonlyMap<string, readonly string[]>;
  readonly type?: string;
  readonly manage: boolean;
  /** Managed settings only, keyed by `section.name`. */
  readonly settings: ReadonlyMap<string, SettingValue>;
}
