/** A value a policy may ask for. */
export type SettingValue = string | number | boolean | readonly string[];

/** Who may do something to a protected branch or tag. */
export type Level = 'no one' | 'developers' | 'maintainers' | 'administrators';

/** Whether an entry of a list should exist. */
export type State = 'present' | 'absent';

/** A protected branch. A key left out is not managed. */
export interface BranchRule {
  readonly name: string;
  readonly push?: Level;
  readonly merge?: Level;
  readonly allow_force_push?: boolean;
  /** Titles of the deploy keys that may push. */
  readonly deploy_keys?: readonly string[];
  readonly state?: State;
}

/** A protected tag. */
export interface TagRule {
  readonly name: string;
  readonly create?: Level;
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

/** The lists a policy may declare. */
export interface ResourceLists {
  readonly protected_branches?: readonly BranchRule[];
  readonly protected_tags?: readonly TagRule[];
  readonly labels?: readonly LabelRule[];
}

/**
 * What one layer writes: settings by section and key, and lists. `null`
 * removes an inherited value.
 */
export type PolicyLayer = Readonly<Record<string, unknown>>;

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

/** A loaded policy, with its imports merged in. */
export interface Config {
  readonly version: 1;
  /** The entry file, as given. */
  readonly path: string;
  /** Every `host` statement of the entry file and its imports. */
  readonly hosts: readonly string[];
  readonly groups: readonly GroupConfig[];
  /** In merge order. */
  readonly sources: readonly ConfigSource[];
}

/** The policy that applies to one project once its layers are combined. */
export interface ResolvedPolicy extends ResourceLists {
  readonly type?: string;
  readonly manage: boolean;
  /** Managed settings only, keyed by `section.name`. */
  readonly settings: ReadonlyMap<string, SettingValue>;
}
