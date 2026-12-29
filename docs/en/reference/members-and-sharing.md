---
title: Members and sharing
description: Keys of members and shared_with, what exact mode removes and what Kitsuform never does.
---

*Available since 0.3.0.*

`members` and `shared_with` go on a group, a subgroup and, through `defaults`,
`types` and `projects`, on projects. The maps of the layers are merged name by
name, and `null` as a value removes a name.

| Key | Values | Meaning |
| --- | --- | --- |
| `members.<username>` | a level, or `{ level, expires }` | A direct member. |
| `shared_with.<group path>` | a level, or `{ level, expires }` | A group it is shared with. |
| `level` | `guest`, `planner`, `reporter`, `developer`, `maintainer`, `owner` | The access level. |
| `expires` | a date, `YYYY-MM-DD` | The day the access expires. Without it, it does not. A date that has passed is an error. |
| `members_mode`, `shared_with_mode` | `additive`, `exact` | `exact` also removes direct access that is not listed. Default `additive`. |

The modes are keys of a group, next to its maps.

## Members

Only **direct** members are managed. `additive` leaves those you do not name.
`exact` removes their direct access; it applies only where a `members` map is
written, and an empty one (`members: {}`) is allowed when written out.

What Kitsuform never does:

- Change or remove the user the token acts as (`conflict.self`). In `exact` mode,
  add it to `members` to stop the message.
- Leave a group without a direct owner who is a person with an active account, or
  bring forward the last day such an owner has; no date counts as the latest
  (`conflict.last-owner`). This is judged over all the changes together: two
  removals that would do it together are both blocked. A new owner whose account
  is not active does not count.
- Touch bot users. The plan says how many were ignored. When GitLab does not say
  whether a user is a bot and the username has the form of one, it is left alone
  and reported as `unknown.user`.

A user whose account is not active, such as a blocked one, can be declared; the plan notes that the access
has no effect meanwhile.

A level below what someone already has through a group above is
`conflict.inherited`: GitLab does not allow it. A username GitLab does not know is `unknown.user`.

Removing a member removes only the direct access to that group or project. Direct
access to subgroups or projects below stays, and the plan lists it. Removals are
`destructive`, and happen only when every other change of the members succeeded.

## Sharing

GitLab cannot edit a share, so a change removes it and shares again: the access of
that group is interrupted for a moment, and the change is `destructive`. Before
removing it, Kitsuform reads the group to be invited and the top-level group; when
either cannot be read, the share is left as it is. If a later step fails, it tries
to put the former share back, and the outcome says what GitLab holds then: the
new access, the former one, another, none, or that it could not be read and must
be checked.

- A share of a group that the user of the token belongs to is not changed or
  removed (`conflict.self`), unless the user is itself, or from a group above, an
  owner of the group (a maintainer of the project). This also applies to an
  instance administrator, which Kitsuform does not tell apart: give the user that
  role or change the share by hand.
- GitLab does not list a share with a group the token cannot see, so `exact` mode
  does not remove it, and does not know it is there.
- A group or project cannot be shared with its own group or one above it
  (`conflict.own-group`).
- A project cannot be shared while its group has `lock_sharing`
  (`conflict.sharing-locked`); GitLab still lets a group be shared then. A
  top-level group with `prevent_outside_sharing` lets only groups of its own
  hierarchy be invited, which is also `conflict.sharing-locked`.
- A group the token cannot see is `unknown.group`, and so is a path for which
  GitLab answers with another group, as it does for a path made only of digits.

Any higher level or later expiry of a member, a new share and any level of `owner`
are marked `sensitive`.
