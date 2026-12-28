/**
 * The format of the policy file, as data. This is the only list of keys: the
 * loader, the JSON schema and the reference tables are all derived from it.
 */

import { WEBHOOK_EVENTS } from '../resources/webhooks/events.js';
import type { MemberLevel, Setting, SettingShape, Shape } from '../types/index.js';

const LEVEL_NAMES_LIST = ['no one', 'developers', 'maintainers', 'administrators'] as const;

/** The access levels of a feature. */
const LEVELS = ['disabled', 'private', 'enabled'] as const;

function flag(attribute: string, doc: string): SettingShape {
  return { kind: 'boolean', attribute, doc };
}

function text(attribute: string, doc: string): SettingShape {
  return { kind: 'text', attribute, doc };
}

function choice(attribute: string, doc: string, values: readonly string[]): SettingShape {
  return { kind: 'choice', attribute, doc, values };
}

function integer(attribute: string, doc: string, minimum: number, maximum: number): SettingShape {
  return { kind: 'integer', attribute, doc, minimum, maximum };
}

function feature(name: string, doc: string): SettingShape {
  return choice(`${name}_access_level`, doc, LEVELS);
}

/** The settings of a project, by section. */
export const SETTINGS: Readonly<Record<string, Readonly<Record<string, SettingShape>>>> = {
  general: {
    description: {
      kind: 'text',
      attribute: 'description',
      doc: 'Description of the project.',
      maxLength: 2000,
    },
    visibility: choice('visibility', 'Who can see the project.', ['private', 'internal', 'public']),
    topics: {
      kind: 'texts',
      attribute: 'topics',
      doc: 'Topics. Order and repeats that differ only in case are ignored.',
    },
    default_branch: {
      kind: 'text',
      attribute: 'default_branch',
      doc: 'Default branch.',
      minLength: 1,
    },
    lfs: flag('lfs_enabled', 'Git LFS.'),
    request_access: flag('request_access_enabled', 'Users can request access.'),
    service_desk: flag('service_desk_enabled', 'Service Desk.'),
    emails: flag('emails_enabled', 'Email notifications.'),
  },
  features: {
    issues: feature('issues', 'Issues.'),
    merge_requests: feature('merge_requests', 'Merge requests.'),
    forks: feature('forking', 'Forks.'),
    repository: feature('repository', 'Repository.'),
    wiki: feature('wiki', 'Wiki.'),
    snippets: feature('snippets', 'Snippets.'),
    ci_cd: feature('builds', 'CI/CD.'),
    container_registry: feature('container_registry', 'Container registry.'),
    analytics: feature('analytics', 'Analytics.'),
    releases: feature('releases', 'Releases.'),
    environments: feature('environments', 'Environments.'),
    feature_flags: feature('feature_flags', 'Feature flags.'),
    infrastructure: feature('infrastructure', 'Infrastructure.'),
    monitor: feature('monitor', 'Monitor.'),
    model_experiments: feature('model_experiments', 'Model experiments.'),
    model_registry: feature('model_registry', 'Model registry.'),
    security_and_compliance: feature('security_and_compliance', 'Security and compliance.'),
    pages: choice('pages_access_level', 'Pages.', [...LEVELS, 'public']),
  },
  merge: {
    method: choice('merge_method', 'Merge method.', ['merge', 'rebase_merge', 'ff']),
    squash: choice('squash_option', 'Squash commits when merging.', [
      'never',
      'always',
      'default_on',
      'default_off',
    ]),
    delete_source_branch: flag(
      'remove_source_branch_after_merge',
      'Delete the source branch by default.',
    ),
    pipelines_must_succeed: flag(
      'only_allow_merge_if_pipeline_succeeds',
      'Merge only if the pipeline succeeds.',
    ),
    skipped_pipelines_succeed: flag(
      'allow_merge_on_skipped_pipeline',
      'A skipped pipeline counts as successful.',
    ),
    threads_must_be_resolved: flag(
      'only_allow_merge_if_all_discussions_are_resolved',
      'Merge only if all threads are resolved.',
    ),
    resolve_outdated_threads: flag(
      'resolve_outdated_diff_discussions',
      'Resolve threads on lines that a push changed.',
    ),
    show_create_link: flag(
      'printing_merge_request_link_enabled',
      'Show the link to create a merge request after a push.',
    ),
    merge_commit_template: text('merge_commit_template', 'Template of merge commit messages.'),
    squash_commit_template: text('squash_commit_template', 'Template of squash commit messages.'),
    suggestion_commit_message: text(
      'suggestion_commit_message',
      'Commit message of applied suggestions.',
    ),
    merged_results_pipelines: flag('merge_pipelines_enabled', 'Merged results pipelines.'),
    merge_trains: flag('merge_trains_enabled', 'Merge trains.'),
  },
  ci: {
    config_path: text('ci_config_path', 'Path of the CI/CD configuration file.'),
    git_strategy: choice('build_git_strategy', 'How jobs get the code.', ['fetch', 'clone']),
    git_depth: integer('ci_default_git_depth', 'Depth of the clone; 0 is unlimited.', 0, 1000),
    timeout: integer('build_timeout', 'Job timeout in seconds.', 600, 2_592_000),
    public_jobs: flag('public_jobs', 'Job logs and artifacts are visible without membership.'),
    shared_runners: flag('shared_runners_enabled', 'Instance runners.'),
    group_runners: flag('group_runners_enabled', 'Group runners.'),
    auto_cancel_pending_pipelines: {
      ...flag('auto_cancel_pending_pipelines', 'Cancel redundant pending pipelines.'),
      encoding: { on: 'enabled', off: 'disabled' },
    },
    prevent_outdated_deployments: flag(
      'ci_forward_deployment_enabled',
      'Prevent outdated deployment jobs.',
    ),
    allow_rollback_deployments: flag(
      'ci_forward_deployment_rollback_allowed',
      'Allow job retries for rollbacks.',
    ),
    separated_caches: flag('ci_separated_caches', 'Separate caches for protected branches.'),
    keep_latest_artifact: flag('keep_latest_artifact', 'Keep the latest artifacts.'),
    auto_devops: flag('auto_devops_enabled', 'Auto DevOps.'),
  },
};

/** Every setting, in the order of the reference. */
export const ALL_SETTINGS: readonly Setting[] = Object.entries(SETTINGS).flatMap(
  ([section, fields]) =>
    Object.entries(fields).map(([name, shape]) => ({
      key: `${section}.${name}`,
      section,
      name,
      shape,
    })),
);

/** The levels of a member or of a shared group, with the number GitLab gives each. */
export const MEMBER_LEVELS: Readonly<Record<MemberLevel, number>> = {
  guest: 10,
  planner: 15,
  reporter: 20,
  developer: 30,
  maintainer: 40,
  owner: 50,
};

const VISIBILITIES = ['private', 'internal', 'public'];

/** The settings of a group. An entry without `attribute` holds settings of its own. */
export const GROUP_SETTINGS: Readonly<
  Record<string, SettingShape | Readonly<Record<string, SettingShape>>>
> = {
  description: {
    kind: 'text',
    attribute: 'description',
    doc: 'Description of the group.',
    maxLength: 500,
  },
  visibility: choice('visibility', 'Who can see the group.', VISIBILITIES),
  request_access: flag('request_access_enabled', 'Users can request access.'),
  project_creation: {
    ...choice('project_creation_level', 'Who can create projects.', [
      'no one',
      'owner',
      'maintainer',
      'developer',
      'administrator',
    ]),
    stored: { 'no one': 'noone' },
  },
  subgroup_creation: choice('subgroup_creation_level', 'Who can create subgroups.', [
    'owner',
    'maintainer',
  ]),
  two_factor: {
    required: flag('require_two_factor_authentication', 'Members must use two-factor.'),
    grace_period: integer(
      'two_factor_grace_period',
      'Hours before two-factor is enforced.',
      0,
      100_000,
    ),
  },
  lfs: flag('lfs_enabled', 'Git LFS.'),
  emails: flag('emails_enabled', 'Email notifications.'),
  mentions: {
    ...flag('mentions_disabled', 'The group can be mentioned.'),
    encoding: { on: false, off: true },
  },
  lock_sharing: flag('share_with_group_lock', 'Projects cannot be shared with other groups.'),
  prevent_outside_sharing: flag(
    'prevent_sharing_groups_outside_hierarchy',
    'Only groups of the hierarchy can be invited. Top-level groups only.',
  ),
  shared_runners: choice('shared_runners_setting', 'Instance runners.', [
    'enabled',
    'disabled_and_overridable',
    'disabled_and_unoverridable',
  ]),
  default_branch: {
    kind: 'text',
    attribute: 'default_branch',
    doc: 'Default branch of new projects.',
  },
  default_branch_protection: {
    push: choice('protection_push', 'Who may push to it in new projects.', LEVEL_NAMES_LIST),
    merge: choice('protection_merge', 'Who may merge into it.', LEVEL_NAMES_LIST),
    allow_force_push: flag('protection_force_push', 'Force push.'),
    developers_can_initial_push: flag(
      'protection_initial_push',
      'Developers may make the first push.',
    ),
  },
};

const isSetting = (entry: unknown): entry is SettingShape =>
  typeof (entry as SettingShape).attribute === 'string';

/** Every setting of a group, in the order of the reference. */
export const ALL_GROUP_SETTINGS: readonly Setting[] = Object.entries(GROUP_SETTINGS).flatMap(
  ([name, entry]) =>
    (isSetting(entry)
      ? [[name, entry] as const]
      : Object.entries(entry).map(([part, shape]) => [`${name}.${part}`, shape] as const)
    ).map(([path, shape]) => ({
      key: `settings.${path}`,
      section: 'settings',
      name: path,
      shape,
    })),
);

/** Who may do something to a protected branch or tag. */
export const LEVEL_NAMES = LEVEL_NAMES_LIST;

/** The roles that can be given access to an environment. */
const ENVIRONMENT_LEVELS = ['developers', 'maintainers', 'administrators'] as const;

function access(doc: string): Shape {
  return { kind: 'access', levels: LEVEL_NAMES, single: true, doc };
}

/** The settings of a project that are maps of their own, outside its attributes. */
export const PROJECT_MAPS: Readonly<Record<string, Readonly<Record<string, SettingShape>>>> = {
  push_rules: {
    deny_delete_tag: flag('deny_delete_tag', 'Tags cannot be deleted by a push.'),
    member_check: flag('member_check', 'Commit authors must be users of GitLab.'),
    prevent_secrets: flag('prevent_secrets', 'Refuse files that are likely to hold secrets.'),
    commit_message: text('commit_message_regex', 'Expression commit messages must match.'),
    commit_message_not: text(
      'commit_message_negative_regex',
      'Expression commit messages must not match.',
    ),
    branch_name: text('branch_name_regex', 'Expression branch names must match.'),
    author_email: text('author_email_regex', 'Expression author emails must match.'),
    file_name_not: text('file_name_regex', 'Expression file names must not match.'),
    max_file_size: integer('max_file_size', 'Largest file in MB; 0 is no limit.', 0, 2_147_483_647),
    committer_check: flag('commit_committer_check', 'Committers use a verified email.'),
    committer_name_check: flag(
      'commit_committer_name_check',
      'The author name matches the GitLab account.',
    ),
    reject_unsigned_commits: flag('reject_unsigned_commits', 'Refuse unsigned commits.'),
    reject_non_dco_commits: flag('reject_non_dco_commits', 'Refuse commits without a sign-off.'),
  },
  approvals: {
    reset_on_push: flag('reset_approvals_on_push', 'A push removes the approvals.'),
    author_approval: flag('merge_requests_author_approval', 'Authors may approve.'),
    committer_approval: {
      ...flag('merge_requests_disable_committers_approval', 'Committers may approve.'),
      encoding: { on: false, off: true },
    },
    overrides_per_merge_request: {
      ...flag(
        'disable_overriding_approvers_per_merge_request',
        'Approvers can be changed in each merge request.',
      ),
      encoding: { on: false, off: true },
    },
    require_reauthentication: flag(
      'require_reauthentication_to_approve',
      'Approving asks to sign in again.',
    ),
    reset_code_owners: flag(
      'selective_code_owner_removals',
      'A push removes the approvals of the code owners of what changed. Needs reset_on_push off.',
    ),
  },
};

const NAME: Shape = { kind: 'text', format: 'name', doc: 'Name; `*` is a wildcard.' };
const STATE: Shape = {
  kind: 'choice',
  values: ['present', 'absent'],
  doc: '`absent` removes it. Default `present`.',
};

/** The lists of a policy layer, by family of resources. */
export const LISTS = {
  protected_branches: {
    kind: 'list',
    doc: 'Protected branches.',
    needs: [],
    fields: {
      name: NAME,
      push: access('Who may push. Needed to protect a new branch.'),
      merge: access('Who may merge. Needed to protect a new branch.'),
      allow_force_push: {
        kind: 'boolean',
        doc: 'Force push. A new protection defaults to `false`.',
      },
      deploy_keys: { kind: 'texts', doc: 'Titles of the deploy keys that may push.' },
      state: STATE,
    },
  },
  protected_tags: {
    kind: 'list',
    doc: 'Protected tags.',
    needs: ['create'],
    fields: { name: NAME, create: access('Who may create a matching tag.'), state: STATE },
  },
  labels: {
    kind: 'list',
    doc: 'Labels of the project.',
    needs: ['color'],
    fields: {
      name: { kind: 'text', format: 'label', doc: 'Name, without commas.' },
      color: { kind: 'text', format: 'color', doc: '`#RGB`, `#RRGGBB` or a CSS color name.' },
      description: { kind: 'text', maxLength: 255, doc: 'Description.' },
      renamed_from: {
        kind: 'text',
        format: 'label',
        doc: 'The former name, to rename that label instead of creating one.',
      },
      state: STATE,
    },
  },
  variables: {
    kind: 'list',
    doc: 'CI/CD variables.',
    needs: [],
    entries: 'variable',
    fields: {
      key: {
        kind: 'text',
        format: 'variable_key',
        doc: 'Name of letters, digits and `_`.',
      },
      environment: {
        kind: 'text',
        format: 'name',
        maxLength: 255,
        doc: 'Environment scope. Default `*`.',
      },
      value_from: {
        kind: 'text',
        format: 'env',
        doc: 'Environment variable that holds the value where Kitsuform runs.',
      },
      allow_empty: {
        kind: 'boolean',
        doc: 'Write an empty value when that variable is missing or empty.',
      },
      masked: { kind: 'boolean', doc: 'Hide the value in job logs.' },
      hidden: { kind: 'boolean', doc: 'Never show the value again. Only at creation.' },
      protected: { kind: 'boolean', doc: 'Only for protected branches and tags.' },
      raw: { kind: 'boolean', doc: 'Do not expand `$` in the value.' },
      type: { kind: 'choice', values: ['env_var', 'file'], doc: 'How jobs receive it.' },
      description: { kind: 'text', maxLength: 255, doc: 'Description.' },
      state: STATE,
    },
  },
  webhooks: {
    kind: 'list',
    doc: 'Webhooks.',
    needs: [],
    entries: 'webhook',
    fields: {
      url: {
        kind: 'text',
        format: 'url',
        doc: 'The exact address, which identifies the webhook. An entry has exactly one of `url` and `url_from`.',
      },
      url_from: {
        kind: 'text',
        format: 'env',
        doc: 'Environment variable that holds the address, for one that is itself a secret. An entry has exactly one of `url` and `url_from`.',
      },
      events: {
        kind: 'texts',
        values: Object.keys(WEBHOOK_EVENTS),
        doc: 'The events that send it. A new webhook defaults to `push`.',
      },
      branch_filter: { kind: 'text', doc: 'Branches whose push events are sent.' },
      ssl_verification: { kind: 'boolean', doc: 'Verify the certificate of the receiver.' },
      token_from: {
        kind: 'text',
        format: 'env',
        doc: 'Environment variable that holds the secret token.',
      },
      state: STATE,
    },
  },
  deploy_keys: {
    kind: 'list',
    doc: 'Deploy keys of the project.',
    needs: ['title'],
    entries: 'deploy_key',
    fields: {
      key: { kind: 'text', format: 'ssh_key', doc: 'The public key.' },
      title: { kind: 'text', format: 'name', maxLength: 255, doc: 'Title, needed to add it.' },
      can_push: {
        kind: 'boolean',
        doc: 'Write access to the repository. A new key defaults to `false`.',
      },
      state: STATE,
    },
  },
  approval_rules: {
    kind: 'list',
    doc: 'Merge request approval rules.',
    needs: [],
    entries: 'approval_rule',
    fields: {
      name: { kind: 'text', format: 'name', maxLength: 1024, doc: 'Name of the rule.' },
      required: { kind: 'integer', minimum: 0, maximum: 100, doc: 'Approvals needed.' },
      users: { kind: 'texts', format: 'username', doc: 'Usernames of members who may approve.' },
      groups: { kind: 'texts', format: 'path', doc: 'Full paths of groups who may approve.' },
      branches: {
        kind: 'branches',
        doc: 'Protected branches it applies to; an empty list is every branch.',
      },
      any: {
        kind: 'boolean',
        doc: 'The one rule any eligible user can fulfil; it takes no users or groups.',
      },
      state: STATE,
    },
  },
  protected_environments: {
    kind: 'list',
    doc: 'Protected environments.',
    needs: [],
    fields: {
      name: { kind: 'text', format: 'name', maxLength: 255, doc: 'Name of the environment.' },
      deploy: {
        kind: 'access',
        levels: ENVIRONMENT_LEVELS,
        doc: 'Who may deploy. Needed to protect a new environment.',
      },
      approvals: {
        kind: 'access',
        levels: ENVIRONMENT_LEVELS,
        counted: true,
        empty: true,
        doc: 'Who approves a deployment, and how many approvals of each.',
      },
      state: STATE,
    },
  },
} as const satisfies Readonly<Record<string, Shape>>;

const GRANT: Shape = {
  kind: 'grant',
  levels: Object.keys(MEMBER_LEVELS),
  nullable: true,
};

const MODE: Shape = {
  kind: 'choice',
  values: ['additive', 'exact'],
  doc: '`exact` also removes direct access that is not listed. Default `additive`.',
};

/** Members and shared groups, which groups and projects both take. */
export const ACCESS_FIELDS: Readonly<Record<string, Shape>> = {
  members: {
    kind: 'map',
    values: GRANT,
    foldsCase: true,
    names: 'username',
    nullable: true,
    doc: 'Direct members, by username.',
  },
  members_mode: MODE,
  shared_with: {
    kind: 'map',
    values: GRANT,
    foldsCase: true,
    names: 'path',
    nullable: true,
    doc: 'Groups it is shared with, by full path.',
  },
  shared_with_mode: MODE,
};

const GROUP_POLICY_FIELDS: Readonly<Record<string, Shape>> = {
  settings: {
    kind: 'object',
    doc: 'The group itself.',
    fields: Object.fromEntries(
      Object.entries(GROUP_SETTINGS).map(([name, entry]): [string, Shape] => [
        name,
        isSetting(entry) ? entry : { kind: 'object', fields: entry },
      ]),
    ),
  },
  ...ACCESS_FIELDS,
  variables: LISTS.variables,
  webhooks: LISTS.webhooks,
};

/** The sections and lists of a project layer. Settings and lists accept `null`. */
const POLICY_FIELDS: Readonly<Record<string, Shape>> = Object.fromEntries([
  ...Object.entries(ACCESS_FIELDS),
  ...Object.entries({ ...SETTINGS, ...PROJECT_MAPS }).map(([section, fields]): [string, Shape] => [
    section,
    {
      kind: 'object',
      doc: `The ${section.replaceAll('_', ' ')} settings.`,
      fields: Object.fromEntries(
        Object.entries(fields).map(([name, shape]) => [name, { ...shape, nullable: true }]),
      ),
    },
  ]),
  ...Object.entries(LISTS).map(([name, shape]): [string, Shape] => [
    name,
    { ...shape, nullable: true },
  ]),
]);

const POLICY: Shape = { kind: 'object', fields: POLICY_FIELDS };

/** The keys of `audit`. */
export const AUDIT_FIELDS: Readonly<Record<string, Shape>> = {
  require_description: { kind: 'boolean', doc: 'Report projects without a description.' },
  require_topics: { kind: 'boolean', doc: 'Report projects without topics.' },
  require_type: { kind: 'boolean', doc: 'Report projects that the file gives no type.' },
  max_topics: {
    kind: 'integer',
    minimum: 0,
    maximum: 1000,
    doc: 'Report projects with more topics than this.',
  },
};

/** The keys of a project entry, besides the settings. */
export const PROJECT_FIELDS: Readonly<Record<string, Shape>> = {
  type: { kind: 'text', minLength: 1, doc: 'Name of one of the types of the group.' },
  manage: { kind: 'boolean', doc: '`false` leaves the project alone. Default `true`.' },
};

/** The keys of a group. */
export const GROUP_FIELDS: Readonly<Record<string, Shape>> = {
  ...GROUP_POLICY_FIELDS,
  subgroups: {
    kind: 'map',
    values: { kind: 'object', fields: GROUP_POLICY_FIELDS },
    foldsCase: true,
    names: 'path',
    doc: 'Subgroups, by path below the group.',
  },
  audit: { kind: 'object', fields: AUDIT_FIELDS, doc: 'Checks that `audit` runs.' },
  exclude: {
    kind: 'texts',
    doc: 'Project paths below the group to leave out. `*` matches within a segment, `**` across.',
  },
  defaults: { ...POLICY, doc: 'Settings of every project of the group.' },
  types: { kind: 'map', values: POLICY, foldsCase: false, doc: 'Named sets of settings.' },
  projects: {
    kind: 'map',
    values: { kind: 'object', fields: { ...PROJECT_FIELDS, ...POLICY_FIELDS } },
    foldsCase: true,
    doc: 'Single projects, by path below the group.',
  },
};

/** The keys at the top of a file. */
export const FILE_FIELDS: Readonly<Record<string, Shape>> = {
  version: { kind: 'const', value: 1, doc: 'Version of the format. Required in every file.' },
  host: {
    kind: 'text',
    minLength: 1,
    doc: 'The instance this policy is for. It is checked, never used as the address.',
  },
  imports: { kind: 'texts', doc: 'Files merged before this one, relative to this file.' },
  groups: {
    kind: 'map',
    values: { kind: 'object', fields: GROUP_FIELDS },
    foldsCase: true,
    doc: 'Groups, by full path. Subgroups are included.',
  },
};

/** A whole file. */
export const FILE_SHAPE: Shape = { kind: 'object', fields: FILE_FIELDS };
