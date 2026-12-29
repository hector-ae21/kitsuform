---
title: Arquitectura
description: Recorre las vistas de requisitos, estructura del software, comportamiento, confianza, entrega y verificación de Kitsuform 1.x.
nav: Introducción a la arquitectura
---

Estas vistas explican cómo Kitsuform `1.x` convierte una política YAML en un plan
revisado, y un plan confirmado en cambios de GitLab que se vuelven a leer.
Describen la versión `1.0.0` y se escribieron a partir de su código y sus pruebas.

Cada diagrama se dibuja a partir de un código PlantUML versionado. El sitio sirve
ficheros SVG estáticos y no envía nada a un servicio externo de diagramas.

<a id="where-to-start"></a>
## Por dónde empezar

| Si quieres | Lee |
| --- | --- |
| Decidir si Kitsuform encaja | [Visión](requirements/vision.md) y después [riesgos y límites](verification/risks-and-limits.md) |
| Saber qué promete un comando | [Especificaciones de casos de uso](requirements/use-cases/index.md) |
| Revisar su seguridad | [Confianza y flujo de datos](trust/trust-and-data-flow.md), [secretos](behavior/secrets.md) y los [requisitos de seguridad](requirements/supplementary-specification.md#security) |
| Cambiar el código o usar la biblioteca | [Componentes en ejecución](software/runtime-components.md), [realizaciones de casos de uso](software/use-case-realizations.md) y las [decisiones](decisions/index.md) |
| Comprobar una afirmación | [Matriz de trazabilidad](verification/traceability-matrix.md) |

<a id="requirements"></a>
## Requisitos

| Página | Propósito |
| --- | --- |
| [Resumen de requisitos](requirements/index.md) | Enumerar las páginas de requisitos y un orden para leerlas. |
| [Visión](requirements/vision.md) | Exponer el problema, las funciones, lo que queda fuera y las restricciones. |
| [Partes interesadas](requirements/stakeholders.md) | Relacionar a cada persona interesada con el requisito que le responde. |
| [Glosario](requirements/glossary.md) | Definir cada término una sola vez. |
| [Contexto del operador](requirements/operator-context.md) | Situar cada caso de uso en un único modelo de estados. |
| [Contexto del sistema](requirements/system-context.md) | Mostrar quién usa Kitsuform y con qué habla. |
| [Actores y casos de uso](requirements/actors-and-use-cases.md) | Definir cada rol y los objetivos que tiene. |
| [Especificaciones de casos de uso](requirements/use-cases/index.md) | Especificar cada caso de uso como una conversación. |
| [Especificación complementaria](requirements/supplementary-specification.md) | Enumerar las reglas que se cumplen en todos los casos de uso, con su evidencia. |

<a id="software-structure"></a>
## Estructura del software

| Página | Propósito |
| --- | --- |
| [Vista de contenedores](software/container-view.md) | Localizar el proceso, sus entradas, sus salidas y GitLab. |
| [Componentes en ejecución](software/runtime-components.md) | Explicar de qué se encarga cada carpeta del código. |
| [Modelo de dominio](software/domain-model.md) | Definir la política, el objetivo, el cambio y el resultado. |
| [Vista de despliegue](software/deployment-view.md) | Situar el proceso, los ficheros y las credenciales en las máquinas. |
| [Realizaciones de casos de uso](software/use-case-realizations.md) | Mostrar qué módulos llevan a cabo los principales casos de uso. |

<a id="behavior"></a>
## Comportamiento

| Página | Propósito |
| --- | --- |
| [Carga de la configuración](behavior/configuration-loading.md) | Seguir una política desde sus ficheros hasta un valor comprobado. |
| [Resolución de la política](behavior/policy-resolution.md) | Combinar los valores por defecto, los tipos y los proyectos. |
| [Selección de proyectos y grupos](behavior/target-selection.md) | Decidir de qué grupos y proyectos trata una ejecución. |
| [Planificar y aplicar](behavior/plan-and-apply.md) | Seguir un cambio desde la comparación hasta el resultado. |
| [Secretos](behavior/secrets.md) | Seguir un valor desde el entorno hasta GitLab. |
| [Detección de instancia, edición y plan](behavior/instance-detection.md) | Explicar qué concluye Kitsuform de lo que GitLab dice de sí mismo. |
| [Modelos de estados](behavior/state-models.md) | Seguir un cambio y un plan guardado por sus estados. |

<a id="trust-and-delivery"></a>
## Confianza y entrega

| Página | Propósito |
| --- | --- |
| [Confianza y flujo de datos](trust/trust-and-data-flow.md) | Decir en qué se confía y qué cruza cada frontera. |
| [Ejecución en CI](delivery/running-in-ci.md) | Separar el plan de una merge request de la aplicación. |
| [Proceso de publicación](delivery/release-pipeline.md) | Seguir una versión desde una pull request hasta npm. |

<a id="decisions-and-verification"></a>
## Decisiones y verificación

| Página | Propósito |
| --- | --- |
| [Decisiones de arquitectura](decisions/index.md) | Registrar qué se decidió, qué se deriva de ello y la evidencia. |
| [Matriz de trazabilidad](verification/traceability-matrix.md) | Conectar cada caso de uso y requisito con el código y las pruebas. |
| [Riesgos y límites](verification/risks-and-limits.md) | Nombrar lo que aún puede sorprender a un operador cuidadoso. |

<a id="properties-that-hold-everywhere"></a>
## Propiedades que se cumplen en todas partes

- Solo `apply` cambia GitLab. Los demás comandos envían únicamente peticiones `GET`.
- Lo que la política no declara no se gestiona.
- Cada diferencia es un cambio o una diferencia bloqueada con un motivo.
- Un cambio queda `applied` solo cuando se ve que GitLab lo tiene. La única
  excepción es lo que GitLab nunca muestra: un valor oculto y el token de un webhook.
- El token y los valores de los secretos se eliminan de todas las salidas.
