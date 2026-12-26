import type { TargetKind } from '../../types/index.js';

/**
 * The first version of GitLab that has an event, for those that a supported
 * version may lack. An older one ignores the attribute and answers success.
 */
export const EVENT_SINCE: Readonly<Record<string, Readonly<Record<TargetKind, string>>>> = {
  milestones: { project: '18.2.0', group: '18.3.0' },
};

/** The events a webhook can be sent for, with the attribute GitLab holds each in. */
export const WEBHOOK_EVENTS: Readonly<Record<string, string>> = {
  push: 'push_events',
  tag_push: 'tag_push_events',
  merge_requests: 'merge_requests_events',
  issues: 'issues_events',
  confidential_issues: 'confidential_issues_events',
  notes: 'note_events',
  confidential_notes: 'confidential_note_events',
  pipelines: 'pipeline_events',
  jobs: 'job_events',
  wiki_pages: 'wiki_page_events',
  deployments: 'deployment_events',
  feature_flags: 'feature_flag_events',
  releases: 'releases_events',
  milestones: 'milestone_events',
  emoji: 'emoji_events',
  access_tokens: 'resource_access_token_events',
};
