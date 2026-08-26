# Branching and repository governance

## Roles

- Repository administrator and required human approver: Kohith.
- Agent identity: contributor limited to creating branches, pushing commits, and opening or updating pull requests.
- The agent identity must not administer repositories, bypass policies, complete its own protected pull requests, change permissions, or access production secrets.

## Branch model

- `main`: protected, releasable, no direct pushes.
- `feature/<work-item-id>-<slug>`: normal product work.
- `fix/<work-item-id>-<slug>`: defects.
- `docs/<work-item-id>-<slug>`: documentation-only changes.
- `release/<version>`: optional stabilization branch only when coordinated release servicing requires it.
- `hotfix/<work-item-id>-<slug>`: exceptional production remediation with explicit approval.

Branches are short-lived and deleted after merge. Use squash merge for normal changes so each work item has one auditable commit on `main`. Use merge commits only for coordinated release branches.

## Required `main` policies

1. Pull request required.
2. At least one human approval from Kohith or a designated owner.
3. Requestor cannot approve their own changes; the agent cannot complete its own pull request.
4. Successful build, unit tests, secret scanning, dependency scanning, and static analysis.
5. Linked Azure DevOps work item required.
6. All reviewer comments resolved.
7. Reset approvals when new changes are pushed.
8. Block force pushes and branch deletion.
9. Limit merge types to squash unless a release branch requires otherwise.
10. Apply path-based required reviewers for security, identity, policy, deployment, and production configuration.

Repository creation and policy/permission changes are privileged structural operations. They must be executed using an approved administrator identity and recorded in Azure DevOps audit history.
