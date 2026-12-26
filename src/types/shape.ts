/** The rules a text can be asked to meet. */
export type TextFormat =
  'name' | 'label' | 'color' | 'variable_key' | 'env' | 'url' | 'ssh_key' | 'username' | 'path';

/** One key or value of the policy file, described as data. */
export type Shape = ValueShape & {
  /** One sentence for the reference tables and the JSON schema. */
  readonly doc?: string;
  /** Whether `null` is accepted, which removes the value an earlier layer set. */
  readonly nullable?: boolean;
};

/** What a value of the policy file may be. */
export type ValueShape =
  | { readonly kind: 'const'; readonly value: number }
  | {
      readonly kind: 'text';
      readonly minLength?: number;
      readonly maxLength?: number;
      /** A further rule the text must meet. */
      readonly format?: TextFormat;
    }
  | { readonly kind: 'boolean' }
  | { readonly kind: 'integer'; readonly minimum: number; readonly maximum: number }
  | { readonly kind: 'choice'; readonly values: readonly string[] }
  /** A list of texts, only those of `values` when it is given. */
  | {
      readonly kind: 'texts';
      readonly values?: readonly string[];
      /** A further rule each text must meet. */
      readonly format?: TextFormat;
    }
  /** A list of roles, users and groups, and with `single` also one role alone. */
  | {
      readonly kind: 'access';
      readonly levels: readonly string[];
      readonly single?: boolean;
      /** Whether each entry says how many approvals it needs. */
      readonly counted?: boolean;
      readonly empty?: boolean;
    }
  /** `all protected`, or a list of branch names. */
  | { readonly kind: 'branches' }
  /** Access given to a user or a group: a level, or a level with an expiry date. */
  | { readonly kind: 'grant'; readonly levels: readonly string[] }
  | {
      /** A list of named entries, such as protected branches. */
      readonly kind: 'list';
      readonly fields: Readonly<Record<string, Shape>>;
      /** Keys every entry needs, unless it is `state: absent`. */
      readonly needs: readonly string[];
      /** What identifies an entry, when it is not its `name`. */
      readonly entries?: 'variable' | 'webhook' | 'deploy_key' | 'approval_rule';
    }
  | { readonly kind: 'object'; readonly fields: Readonly<Record<string, Shape>> }
  | {
      readonly kind: 'map';
      readonly values: Shape;
      /** Whether keys that differ only in case name the same entry. */
      readonly foldsCase: boolean;
      /** What the keys are, when not every text is one. */
      readonly names?: 'username' | 'path';
    };

/** A setting of a project, and the GitLab attribute that holds it. */
export type SettingShape = Shape & {
  readonly attribute: string;
  readonly doc: string;
  /** What GitLab stores for `true` and `false`, when it is not those. */
  readonly encoding?: { readonly on: string | boolean; readonly off: string | boolean };
  /** What GitLab stores for a word of a choice, when it is another one. */
  readonly stored?: Readonly<Record<string, string>>;
};

/** A setting with its place in the file. */
export interface Setting {
  /** `section.name`, as it appears in changes and their ids. The name may have dots. */
  readonly key: string;
  readonly section: string;
  readonly name: string;
  readonly shape: SettingShape;
}
