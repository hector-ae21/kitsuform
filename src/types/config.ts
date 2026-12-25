/** A value a policy may ask for. */
export type SettingValue = string | number | boolean | readonly string[];

/** The settings one layer writes: section, then key. `null` removes an inherited value. */
export type PolicyLayer = Readonly<Record<string, Readonly<Record<string, SettingValue | null>>>>;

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

/** A loaded policy, with its imports merged in. */
export interface Config {
  readonly version: 1;
  /** The entry file, as given. */
  readonly path: string;
  /** Every `host` statement of the entry file and its imports. */
  readonly hosts: readonly string[];
  readonly groups: readonly GroupConfig[];
}

/** The policy that applies to one project once its layers are combined. */
export interface ResolvedPolicy {
  readonly type?: string;
  readonly manage: boolean;
  /** Managed settings only, keyed by `section.name`. */
  readonly settings: ReadonlyMap<string, SettingValue>;
}
