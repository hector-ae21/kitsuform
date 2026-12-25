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
      readonly format?: 'name' | 'label' | 'color';
    }
  | { readonly kind: 'boolean' }
  | { readonly kind: 'integer'; readonly minimum: number; readonly maximum: number }
  | { readonly kind: 'choice'; readonly values: readonly string[] }
  | { readonly kind: 'texts' }
  | {
      /** A list of named entries, such as protected branches. */
      readonly kind: 'list';
      readonly fields: Readonly<Record<string, Shape>>;
      /** Keys every entry needs, unless it is `state: absent`. */
      readonly needs: readonly string[];
    }
  | { readonly kind: 'object'; readonly fields: Readonly<Record<string, Shape>> }
  | {
      readonly kind: 'map';
      readonly values: Shape;
      /** Whether keys that differ only in case name the same entry. */
      readonly foldsCase: boolean;
    };

/** A setting of a project, and the GitLab attribute that holds it. */
export type SettingShape = Shape & {
  readonly attribute: string;
  readonly doc: string;
  /** What GitLab stores for `true` and `false`, when it is not a boolean. */
  readonly encoding?: { readonly on: string; readonly off: string };
};

/** A setting with its place in the file. */
export interface Setting {
  /** `section.name`, as it appears in changes and their ids. */
  readonly key: string;
  readonly section: string;
  readonly name: string;
  readonly shape: SettingShape;
}
