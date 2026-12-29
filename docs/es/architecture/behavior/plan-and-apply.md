---
title: Planificar y aplicar
description: Cómo una diferencia se convierte en un cambio, en qué orden se escriben los cambios y cómo se comprueba cada uno antes y después.
nav: Plan y apply
---

![Diagrama de secuencia de apply, que carga la política, abre una sesión, planifica con GET, pregunta y después lee, escribe y vuelve a leer cada familia](../../../_assets/diagrams/plan-apply-sequence.svg)

[Abrir el código PlantUML](../../../_assets/diagrams/sources/plan-apply-sequence.puml)

`plan` es la misma secuencia hasta el punto en que se muestra el plan. `apply`
nunca usa el plan de un `plan` anterior, salvo que se le dé como fichero.

<a id="classifying-a-difference"></a>
## Clasificación de una diferencia

| Situación | Resultado |
| --- | --- |
| GitLab tiene lo que se pide | Nada |
| Difiere y se puede cambiar | Un cambio, con su acción y su riesgo |
| No se puede cambiar con seguridad | Bloqueado, con un código `conflict.*` |
| Un nombre no existe | Bloqueado, con un código `unknown.*` |
| GitLab no lo ofrece o no lo devolvió | Bloqueado, con `unavailable.setting` o `gitlab.unreadable` |
| Falta una variable de entorno | Bloqueado, con `missing.value` |

Los [códigos](../../reference/codes.md) se enumeran con sus soluciones.

<a id="order-of-the-writes"></a>
## Orden de las escrituras

![Diagrama de actividad: grupos escritos de arriba abajo, proyectos uno tras otro por familia y, al final, la visibilidad más restringida de los grupos](../../../_assets/diagrams/change-order.svg)

[Abrir el código PlantUML](../../../_assets/diagrams/sources/change-order.puml)

Tres reglas explican el orden:

- Lo que da acceso o lo restringe espera a lo que protege. Una visibilidad más
  amplia va al final, y solo cuando todo lo demás de ese objetivo se aplicó.
- En una lista, las altas y actualizaciones van antes que las bajas. Una baja solo
  se hace cuando el resto de su familia se aplicó.
- Lo que nombra algo va después de lo que lo crea, como una regla de rama que
  nombra una clave de despliegue.

Un cambio que espera a otro que no se aplicó queda `blocked.prerequisite`.

<a id="one-family"></a>
## Una familia

![Diagrama de actividad que comprueba los requisitos previos, lee y planifica de nuevo la familia, envía la escritura, vuelve a leer y decide el resultado](../../../_assets/diagrams/family-write.svg)

[Abrir el código PlantUML](../../../_assets/diagrams/sources/family-write.puml)

| Paso | Si sale mal |
| --- | --- |
| Sus requisitos previos se aplicaron | `blocked.prerequisite` |
| La ruta del objetivo es la misma | `conflict.changed` |
| Un nuevo plan de la familia da el mismo cambio | `conflict.changed` para ese cambio; los demás continúan |
| GitLab acepta la escritura | `failed`, con el código de la petición |
| La relectura muestra el cambio | `failed`, con `verify.mismatch` o `verify.unreadable` |

Tras un error de red o del servidor, nadie sabe si la escritura ocurrió. La
relectura lo decide. La escritura no se envía otra vez: solo una respuesta 429, que
dice que no se hizo nada, va seguida de otro intento.

<a id="branch-and-tag-rules"></a>
## Reglas de rama y de etiqueta de Git

Una rama protegida se cambia sin sustituirla, así que nunca queda sin protección.
Con un rol en cada lado, el cambio pasa por GraphQL. Con listas de roles, usuarios
y grupos, pasa por REST, entrada a entrada.

GitLab no permite editar una etiqueta de Git protegida. La regla se sustituye bajo
una regla temporal que bloquea las mismas etiquetas:

![Diagrama de secuencia que crea una regla temporal, elimina la antigua, crea la nueva y elimina la temporal, con una relectura después de cada paso](../../../_assets/diagrams/tag-replacement.svg)

[Abrir el código PlantUML](../../../_assets/diagrams/sources/tag-replacement.puml)

Una ejecución que se detiene a mitad deja las etiquetas bloqueadas, o la regla
antigua o la nueva en su sitio. El siguiente plan muestra la regla temporal, y la
siguiente aplicación la elimina. Consulta
[ADR-014](../decisions/adr-014-replace-tag-rules-under-a-lock.md).

<a id="applying-a-saved-plan"></a>
## Aplicar un plan guardado

![Diagrama de actividad que comprueba el esquema, la versión, la política, la caducidad, la instancia y el usuario, y después compara un plan nuevo](../../../_assets/diagrams/saved-plan-verification.svg)

[Abrir el código PlantUML](../../../_assets/diagrams/sources/saved-plan-verification.puml)

La comparación abarca cada cambio y cada diferencia bloqueada, en una forma
canónica. También abarca los ids de los usuarios y grupos que nombran las
protecciones, las reglas de aprobación y los entornos, de modo que se advierte un
nombre que ahora pertenece a otro.

<a id="evidence"></a>
## Evidencia

- [`src/plan/build.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/plan/build.ts), [`src/apply/execute.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/apply/execute.ts), [`src/apply/group.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/apply/group.ts), [`src/plan/saved.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/plan/saved.ts)
- [`apply.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/apply.test.ts): "a first apply makes every change, and the second plan is empty"
- [`apply.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/apply.test.ts): "a success GitLab did not carry out is a failure, for every kind of write"
- [`safety.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/safety.test.ts): "what changed while the question was open is not written"
- [`bridge.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/bridge.test.ts): "stopping after any request of the bridge leaves it guarded and recoverable"
- [`saved-plan.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/saved-plan.test.ts): "a saved plan is refused as a whole when anything differs"
