---
title: Salida JSON y esquemas
description: El documento JSON de una ejecución y los esquemas publicados de la política, el informe y los planes guardados.
---

Con `--format json`, la salida estándar contiene un único documento JSON. Siempre
tiene `warnings`, una lista de `code` y `message` que está vacía cuando no hay nada
que advertir. Las advertencias y otras notas van además a la salida de error.
`init` no tiene `--format`.

```json
{
  "schemaVersion": 1,
  "kitsuformVersion": "1.3.0",
  "command": "plan",
  "host": "https://gitlab.com",
  "exitCode": 1,
  "warnings": [],
  "groups": [
    {
      "group": "my-company",
      "exitCode": 1,
      "result": {
        "changes": [
          {
            "id": "my-company/api#merge.method",
            "group": "my-company",
            "kind": "project",
            "path": "my-company/api",
            "targetId": 42,
            "key": "merge.method",
            "action": "update",
            "from": "merge",
            "to": "ff",
            "risk": "normal"
          }
        ],
        "blocked": [],
        "errors": [],
        "skipped": [],
        "scanned": 1,
        "excluded": 0,
        "ignoredBots": 0
      }
    }
  ]
}
```

- `host` es `null` cuando la ejecución no contacta con ninguna instancia, como en
  `config validate`, o se detiene antes de saber la dirección.
- `result` depende del comando: un plan, un apply (`outcomes` en lugar de `changes`
  y `blocked`), una auditoría (`findings` en lugar de `changes` y `blocked`) o una
  validación (`types` y `projects`).
- Un grupo que ha fallado tiene `error`, con `code` y `message`, en lugar de
  `result`. Un fallo de toda la ejecución tiene `error` en la raíz y ningún grupo.
- `kind` es `group` o `project`, y `path` su ruta completa.
- Un cambio tiene una `action`, que es `create`, `update` o `delete`, y un
  `risk`, que es `normal`, `sensitive` o `destructive`. Algunos tienen además una
  `note`, un texto para personas sobre lo que implica el cambio.
- Una diferencia bloqueada tiene el `id`, `group`, `kind`, `path` y `key` de un
  cambio, con `to`, lo que se pedía, un [`code`](codes.md) y un `reason`.
- Un resultado de `apply` tiene un `status`, que es `applied`, `failed` o
  `blocked`. Una entrada de `errors` tiene `kind`, `path`, `code` y `message`.
- Un cambio de un miembro, grupo compartido, label, webhook o clave de despliegue
  que existe, o de un miembro o grupo compartido nuevo, tiene `subjectId`, el id de
  ese usuario, grupo, label, webhook o clave.
- `scanned` cuenta los proyectos comparados o comprobados, e `ignoredBots` los
  miembros bot que se dejan como están.
- Un proyecto omitido tiene `path` y `reason`, que es `archived`,
  `pending-deletion` o `unmanaged`. Un hallazgo de una auditoría tiene
  `path`, `code`, que es la regla que incumple, y `message`.
- `inspect config` añade `policy`, con cada clave, valor, capa y lugar.
- `inspect instance` añade `instance`, con `version`, `edition`, `tier` y `token`.

Los campos `kind`, `path` y `targetId` sustituyeron a `project` y `projectId` en
0.3.0.

Desde 0.5.0, un plan guardado conserva además, en `identity`, los ids de los usuarios
y grupos y las huellas de las claves de despliegue que nombra una protección.

<a id="schemas"></a>
## Esquemas

| Esquema | Describe |
| --- | --- |
| [`config.schema.json`](https://github.com/hector-ae21/kitsuform/blob/v1.3.0/schema/config.schema.json) | El fichero de política. |
| [`output.schema.json`](https://github.com/hector-ae21/kitsuform/blob/v1.3.0/schema/output.schema.json) | El documento JSON de una ejecución. |
| [`plan.schema.json`](https://github.com/hector-ae21/kitsuform/blob/v1.3.0/schema/plan.schema.json) | Un plan guardado. Desde 0.2.0. |

Los tres están también en el paquete npm, bajo `schema/`.
