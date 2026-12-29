---
title: Actualizar de 0.x a 1.0
description: Cada cambio incompatible de Kitsuform 1.0 con su antes y después, y la comprobación de seguridad de las variables de grupo con ámbito.
---

Una política escrita para `0.5` sigue funcionando, salvo `project_creation: noone`.

```console
npm install --global @hector21/kitsuform@1.3.1
kitsuform --version
kitsuform config validate
```

Un plan guardado solo lo aplica la versión que lo escribió, así que genera planes
nuevos. GitLab 18.0 es la versión más antigua admitida; consulta la
[compatibilidad](compatibility.md).

<a id="check-the-scoped-variables-of-your-groups"></a>
## Comprueba las variables con ámbito de tus grupos

> [!CAUTION]
> **Seguridad: variables de grupo con ámbito creadas por 0.4.0 y 0.5.0**
>
> En GitLab Enterprise Edition sin licencia Premium, lo que incluye el nivel
> Free, `0.4.0` y `0.5.0` creaban una variable de CI/CD de grupo que tenía un
> ámbito de entorno, y GitLab la guardaba para todos los entornos (`*`). La
> ejecución la informaba como fallida, y la variable se quedaba.

Te afecta si ejecutaste `apply` con `0.4.0` o `0.5.0` en una instancia así y tu
política da un `environment` a una variable de grupo.

1. **Mira.** En cada grupo afectado, abre **Settings > CI/CD > Variables** y busca
   esa clave con el entorno `All (default)`.
2. **Elimínala**, salvo que todos los entornos deban tenerla.
3. **Rota** el valor si pudieron ejecutarse jobs que no debían verlo.

`1.0.0` bloquea la creación antes de escribir cuando la instancia declara no tener
licencia o rechaza los webhooks del grupo. Consulta
[cómo crea estas variables la 1.0](../guides/secrets.md#cicd-variables).

<a id="policy-file"></a>
## Fichero de política

### `project_creation`

Ahora admite `no one`, igual que las protecciones.

<!-- tabs -->

#### 0.x

```yaml
settings:
  project_creation: noone
```

#### 1.0

```yaml
settings:
  project_creation: no one
```

<!-- /tabs -->

<a id="scripts-that-read-the-output"></a>
## Scripts que leen la salida

<a id="the-declined-outcome"></a>
### El resultado declinado

El código de resultado `declined` es ahora `blocked.declined`.

<!-- tabs -->

#### 0.x

```json
{ "status": "blocked", "code": "declined" }
```

#### 1.0

```json
{ "status": "blocked", "code": "blocked.declined" }
```

<!-- /tabs -->

<a id="renamed-fields"></a>
### Campos renombrados

Estos cambiaron en la salida JSON y en la biblioteca.

| Dónde | 0.x | 1.0 |
| --- | --- | --- |
| Un resultado | `ignored` | `ignoredBots` |
| Un proyecto omitido | `project` | `path` |
| Un hallazgo de una auditoría | `project` | `path` |
| Un hallazgo de una auditoría | `rule` | `code` |

<a id="library"></a>
## Biblioteca

| Qué | 0.x | 1.0 |
| --- | --- | --- |
| `loadConfig` | Admitía más que la ruta. | Solo admite la ruta. |
| `RunOptions`, `Connection` | Tenían `now` y `secrets`. | Ninguno de los dos, sin sustituto. Define `env` para elegir qué lee una ejecución. |
| `Config` | Todos los miembros eran públicos. | Solo `version`, `path`, `hosts` y `sources`, y solo `loadConfig` los crea. Usa `inspect config` para saber qué pide la política a un proyecto. |
| Tipos de la raíz del paquete | Incluían tipos internos, como los de adaptadores, de escritura y de la forma del fichero. | Solo los que usan sus funciones y documentos, sin sustituto. |

<a id="also-new"></a>
## Además, novedades

- `warnings` en el [documento JSON](../reference/json-output.md), y las
  advertencias de la salida de error empiezan por `Warning [code]:`.
- Una instancia anterior a 18.0 da la advertencia `instance.unsupported-version`.
- Se [bloquea más antes de escribir](compatibility.md) en instancias antiguas y sin
  licencia.
- El componente de CI/CD pasa una
  [autoridad certificadora privada](../guides/private-certificate-authority.md) a
  `npm install`. Si copiaste el job, vuelve a copiarlo.
