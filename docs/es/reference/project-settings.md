---
title: Ajustes de proyecto
description: Todas las claves de las secciones general, features, merge y ci de un proyecto.
---

Estas claves van en `defaults`, en un tipo o en una entrada de proyecto. Todas están
disponibles desde 0.1.0. `apply` las escribe desde 0.2.0.

Un token Guest, Reporter o Developer no recibe los ajustes bajo `ci`, así que se
informan como bloqueados. En Community Edition no están disponibles
`merge.merged_results_pipelines` ni `merge.merge_trains`.

## general

| Clave | Atributo de GitLab | Valores | Significado |
| --- | --- | --- | --- |
| `description` | `description` | texto, máximo 2000 caracteres | Descripción del proyecto. |
| `visibility` | `visibility` | `private`, `internal`, `public` | Quién puede ver el proyecto. |
| `topics` | `topics` | lista de textos | Topics. Se ignoran el orden y las repeticiones que solo difieren en mayúsculas. |
| `default_branch` | `default_branch` | texto | Rama por defecto. |
| `lfs` | `lfs_enabled` | `true`, `false` | Git LFS. |
| `request_access` | `request_access_enabled` | `true`, `false` | Los usuarios pueden solicitar acceso. |
| `service_desk` | `service_desk_enabled` | `true`, `false` | Service Desk. |
| `emails` | `emails_enabled` | `true`, `false` | Notificaciones por correo. |

## features

| Clave | Atributo de GitLab | Valores | Significado |
| --- | --- | --- | --- |
| `issues` | `issues_access_level` | `disabled`, `private`, `enabled` | Incidencias. |
| `merge_requests` | `merge_requests_access_level` | `disabled`, `private`, `enabled` | Merge requests. |
| `forks` | `forking_access_level` | `disabled`, `private`, `enabled` | Forks. |
| `repository` | `repository_access_level` | `disabled`, `private`, `enabled` | Repositorio. |
| `wiki` | `wiki_access_level` | `disabled`, `private`, `enabled` | Wiki. |
| `snippets` | `snippets_access_level` | `disabled`, `private`, `enabled` | Snippets. |
| `ci_cd` | `builds_access_level` | `disabled`, `private`, `enabled` | CI/CD. |
| `container_registry` | `container_registry_access_level` | `disabled`, `private`, `enabled` | Registro de contenedores. |
| `analytics` | `analytics_access_level` | `disabled`, `private`, `enabled` | Analíticas. |
| `releases` | `releases_access_level` | `disabled`, `private`, `enabled` | Releases. |
| `environments` | `environments_access_level` | `disabled`, `private`, `enabled` | Entornos. |
| `feature_flags` | `feature_flags_access_level` | `disabled`, `private`, `enabled` | Feature flags. |
| `infrastructure` | `infrastructure_access_level` | `disabled`, `private`, `enabled` | Infraestructura. |
| `monitor` | `monitor_access_level` | `disabled`, `private`, `enabled` | Monitorización. |
| `model_experiments` | `model_experiments_access_level` | `disabled`, `private`, `enabled` | Experimentos de modelos. |
| `model_registry` | `model_registry_access_level` | `disabled`, `private`, `enabled` | Registro de modelos. |
| `security_and_compliance` | `security_and_compliance_access_level` | `disabled`, `private`, `enabled` | Seguridad y cumplimiento. |
| `pages` | `pages_access_level` | `disabled`, `private`, `enabled`, `public` | Pages. |

## merge

| Clave | Atributo de GitLab | Valores | Significado |
| --- | --- | --- | --- |
| `method` | `merge_method` | `merge`, `rebase_merge`, `ff` | Método de merge. |
| `squash` | `squash_option` | `never`, `always`, `default_on`, `default_off` | Squash de commits al hacer merge. |
| `delete_source_branch` | `remove_source_branch_after_merge` | `true`, `false` | Borrar la rama de origen por defecto. |
| `pipelines_must_succeed` | `only_allow_merge_if_pipeline_succeeds` | `true`, `false` | Solo hacer merge si la pipeline tiene éxito. |
| `skipped_pipelines_succeed` | `allow_merge_on_skipped_pipeline` | `true`, `false` | Una pipeline omitida cuenta como correcta. |
| `threads_must_be_resolved` | `only_allow_merge_if_all_discussions_are_resolved` | `true`, `false` | Solo hacer merge si todos los hilos están resueltos. |
| `resolve_outdated_threads` | `resolve_outdated_diff_discussions` | `true`, `false` | Resolver los hilos de las líneas que un push cambia. |
| `show_create_link` | `printing_merge_request_link_enabled` | `true`, `false` | Mostrar el enlace para crear una merge request tras un push. |
| `merge_commit_template` | `merge_commit_template` | texto | Plantilla del mensaje de los commits de merge. |
| `squash_commit_template` | `squash_commit_template` | texto | Plantilla del mensaje de los commits de squash. |
| `suggestion_commit_message` | `suggestion_commit_message` | texto | Mensaje de commit de las sugerencias aplicadas. |
| `merged_results_pipelines` | `merge_pipelines_enabled` | `true`, `false` | Pipelines de resultados combinados. |
| `merge_trains` | `merge_trains_enabled` | `true`, `false` | Merge trains. |

## ci

| Clave | Atributo de GitLab | Valores | Significado |
| --- | --- | --- | --- |
| `config_path` | `ci_config_path` | texto | Ruta del fichero de configuración de CI/CD. |
| `git_strategy` | `build_git_strategy` | `fetch`, `clone` | Cómo obtienen el código los jobs. |
| `git_depth` | `ci_default_git_depth` | de 0 a 1000 | Profundidad del clon; 0 es sin límite. |
| `timeout` | `build_timeout` | de 600 a 2592000 | Tiempo máximo de un job en segundos. |
| `public_jobs` | `public_jobs` | `true`, `false` | Los logs y artefactos de los jobs se ven sin ser miembro. |
| `shared_runners` | `shared_runners_enabled` | `true`, `false` | Runners de instancia. |
| `group_runners` | `group_runners_enabled` | `true`, `false` | Runners de grupo. |
| `auto_cancel_pending_pipelines` | `auto_cancel_pending_pipelines` | `true`, `false` | Cancelar las pipelines pendientes redundantes. |
| `prevent_outdated_deployments` | `ci_forward_deployment_enabled` | `true`, `false` | Impedir los jobs de despliegue obsoletos. |
| `allow_rollback_deployments` | `ci_forward_deployment_rollback_allowed` | `true`, `false` | Permitir reintentar jobs para hacer rollback. |
| `separated_caches` | `ci_separated_caches` | `true`, `false` | Cachés separadas para las ramas protegidas. |
| `keep_latest_artifact` | `keep_latest_artifact` | `true`, `false` | Conservar los últimos artefactos. |
| `auto_devops` | `auto_devops_enabled` | `true`, `false` | Auto DevOps. |
