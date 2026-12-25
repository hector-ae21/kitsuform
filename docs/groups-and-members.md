# Groups, members and sharing

A declared group can say what the group itself, and any subgroup, should be: its settings,
its direct members and the groups it is shared with. Projects take members and shares from
`defaults`, their type and their entry.

```yaml
version: 1
groups:
  my-company:
    settings:
      visibility: private
      two_factor:
        required: true
      default_branch_protection:
        push: no one
        merge: maintainers
    members:
      ana: owner
      luis: { level: developer, expires: 2027-03-01 }
    shared_with:
      security/reviewers: reporter
    subgroups:
      platform:
        members:
          marta: maintainer
    defaults:
      members:
        ci-reader: reporter
```

A subgroup is named by its path below the group, such as `platform` or `platform/tools`. A
declared subgroup that does not exist is an error. What you do not declare is not managed.

`--project` and `--type` are about projects only: with either of them, no group or subgroup is
compared or changed.

## Group settings

The [policy file](configuration.md#group-settings) lists every key. All but the visibility are
written in one request.

- **Visibility.** Nothing can be wider than the group it is in. A group is widened only after
  its settings, members and shares, and only when none of them is blocked or failed; groups go
  from the top down, so what is inside waits for it. A narrower visibility is applied from the
  bottom up: first projects, then subgroups, then the group. A group that would stay narrower than something inside it, or wider than the group
  above, is `conflict.visibility`. What waits for another change that was not made is
  `blocked.prerequisite`.
- **Protection of new projects.** GitLab replaces `default_branch_protection` as a whole, so
  Kitsuform sends all four parts and takes the ones you did not declare from GitLab. A rule
  that names users or several levels cannot be sent back: `conflict.access-levels`.
- **Subgroups.** `prevent_outside_sharing` exists only on a top-level group
  (`unavailable.setting` elsewhere). `lock_sharing` and `shared_runners` also change every
  subgroup, and the plan says so.

## Members

`members` maps a username to a level (`guest`, `planner`, `reporter`, `developer`,
`maintainer` or `owner`), or to a level and the day it expires. A level without `expires`
means that the access does not expire. A date that has passed is an error.

Only **direct** members are managed. `members_mode` says what happens to those you do not name:

- `additive`, the default: nothing.
- `exact`: their direct access is removed. It applies only where a `members` map is written,
  and an empty one (`members: {}`) is allowed when written out.

What Kitsuform never does:

- Change or remove the user the token acts as (`conflict.self`). In `exact` mode, add it to
  `members` to stop the message.
- Leave a group without a direct owner who is a person with an active account, or bring forward
  the last day such an owner has; no date counts as the latest (`conflict.last-owner`). This is
  judged over all the changes together: two removals that would do it together are both blocked.
  A new owner whose account is not active does not count.
- Touch bot users. The plan says how many were ignored. When GitLab does not say whether a user
  is a bot and the username has the form of one, it is left alone and reported as
  `unknown.user`.

A user whose account is not active, such as a blocked one, can be declared; the plan notes that
the access has no effect meanwhile.

A level below what someone already has through a group above is `conflict.inherited`: GitLab
does not allow it. A username GitLab does not know is `unknown.user`.

### What removing a member does

Only the direct access to that group or project is removed. Direct access the person has to
subgroups or projects below stays, and the plan lists it. Access through a group above or a
shared group is not affected either.

Removals are `destructive`: `apply` needs `--allow-destructive`, or the path of the group
typed. They happen only when every other change of the members succeeded.

## Sharing

`shared_with` maps the full path of a group to a level, with the same forms as `members`, and
`shared_with_mode` works like `members_mode`.

GitLab cannot edit a share, so a change removes it and shares again: the access of that group is
interrupted for a moment, and the change is `destructive`. Before removing it, Kitsuform reads
the group to be invited again, and the top-level group; when either cannot be read, the share is
left as it is. If a later step fails, it tries to put the former share back, and the outcome
says what GitLab holds then: the new access, the former one, another, none, or that it could
not be read and must be checked.

The user of the token may get its access through a shared group. A share of a group that user
belongs to is not changed or removed (`conflict.self`), unless the user is itself, or from a
group above, an owner of the group (a maintainer of the project). This also applies to an
instance administrator, which Kitsuform does not tell apart: give the user that role or change
the share by hand.

GitLab does not list a share with a group the token cannot see. `exact` mode therefore does not
remove such a share, and does not know it is there.

A group or project cannot be shared with its own group or one above it (`conflict.own-group`).
A project cannot be shared at all while its group has `lock_sharing`
(`conflict.sharing-locked`); GitLab still lets a group be shared then. A top-level group with
`prevent_outside_sharing` lets only groups of its own hierarchy be invited, which is also
`conflict.sharing-locked`. A group the token cannot see is `unknown.group`, and so is a path
for which GitLab answers with another group, as it does for a path made only of digits.

## Sensitive changes

A wider visibility, access requests turned on, two-factor turned off or given longer, project or
subgroup creation opened to a lower role, a lock on sharing turned off, a looser protection of
new branches, any higher level or later expiry of a member, a new share, and any level of
`owner` are marked `sensitive`. A change of an existing share is `destructive`.

## Starting from what you have

```bash
kitsuform init --group my-company --out kitsuform.yml
kitsuform plan
```

`init` writes a policy that asks for what GitLab holds now, so the plan is empty. See
[commands](commands.md#init).
