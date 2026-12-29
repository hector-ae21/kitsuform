---
title: Mantén tus grupos y proyectos de GitLab como diga un fichero YAML
description: Gobernanza con plan y apply para GitLab. Revisa cada diferencia, aplica exactamente lo revisado y vuelve a leerlo.
nav: Inicio
hero:
  eyebrow: Gobernanza declarativa de GitLab · Kitsuform 1.x
  title: Ve cada diferencia
  highlight: antes de que cambie nada
  lead: Kitsuform lee los grupos y proyectos de GitLab, los compara con un fichero YAML y muestra lo que difiere. Solo cambia lo que apruebas, y vuelve a leer lo que ha escrito.
actions:
  - label: Primeros pasos
    page: getting-started/index
    primary: true
  - label: Ver ejemplos
    page: examples/index
    primary: false
facts:
  - value: MIT
    label: Licencia de código abierto
  - value: Node.js 24+
    label: Se ejecuta desde npm
  - value: GitLab 18.0+
    label: Versión más antigua admitida
  - value: 1.x
    label: Línea documentada, con su contrato estable
---

kitsuform plan

```text
my-company
  my-company/api
    features.wiki: "enabled" -> "disabled"
    merge.method: "merge" -> "ff"
  my-company/web
    general.visibility: "private" -> "internal"  [sensitive]
  3 changes, 0 blocked, 0 not read, 0 skipped, 0 excluded; 2 projects compared.
```

Kitsuform 1.x tiene un [contrato estable](releases/compatibility.md).

<a id="three-steps"></a>
## Tres pasos

<a id="write-what-you-manage"></a>
### Escribe lo que gestionas

*01 · Declara*

Un ajuste que el fichero no escribe no se gestiona. Kitsuform no lo mira.

<a id="read-the-differences"></a>
### Lee las diferencias

*02 · Planifica*

`plan` enumera cada cambio, lo que no se puede cambiar y lo que no se pudo leer.

<a id="confirm-and-verify"></a>
### Confirma y verifica

*03 · Aplica*

`apply` muestra el plan, pregunta, escribe y vuelve a leer cada valor.

<a id="the-smallest-policy"></a>
## La política más pequeña

```yaml title="kitsuform.yml"
version: 1
groups:
  my-company:
    defaults:
      features:
        wiki: disabled
```

Esto gestiona un ajuste en todos los proyectos del grupo `my-company` y de sus
subgrupos. Sustituye el nombre por la ruta completa de tu grupo. Después ejecuta:

```console
kitsuform plan
```

`plan` solo lee.

[Sigue los primeros pasos](getting-started/index.md)

<a id="safety"></a>
## Seguridad

<a id="a-complete-preview"></a>
### Una vista previa completa

Se enumeran todas las diferencias, incluido lo que no se puede cambiar y lo que no
se pudo leer.

<a id="exactly-what-was-reviewed"></a>
### Exactamente lo revisado

Lo que cambió en GitLab después de mostrar el plan no se escribe. Los cambios
destructivos necesitan una confirmación más.

<a id="a-typo-is-an-error"></a>
### Una errata es un error

Una clave, un valor, un tipo o un proyecto desconocidos detienen la ejecución.

Solo `apply` cambia algo en GitLab, y antes pregunta. Consulta el
[resumen de seguridad](security/index.md).

<a id="find-your-way"></a>
## Encuentra lo que buscas

<!-- cards two -->

- **[Guías](guides/index.md)**

  <a id="guides"></a>
  Adopta un grupo, gestiona secretos y ejecuta en CI.

  [Abrir las guías](guides/index.md)

- **[Referencia](reference/index.md)**

  <a id="reference"></a>
  Todos los comandos, claves, códigos de salida y códigos de diagnóstico.

  [Abrir la referencia](reference/index.md)

- **[Arquitectura](architecture/index.md)**

  <a id="architecture"></a>
  Requisitos, estructura, comportamiento, confianza y entrega, con diagramas.

  [Abrir la arquitectura](architecture/index.md)

- **[Versiones](releases/index.md)**

  <a id="releases"></a>
  Qué aporta cada versión y qué se mantiene en 1.x.

  [Abrir las versiones](releases/index.md)

<!-- /cards -->

<a id="github-or-gitlab"></a>
## ¿GitHub o GitLab?

¿Cuál necesitas? Kitsuform y Octoform son dos herramientas distintas con el mismo
enfoque, y sus ficheros de política no son intercambiables.

<!-- cards two -->

- **[GitLab](getting-started/index.md)**

  <a id="gitlab"></a>
  Kitsuform, documentado aquí.

  [Empezar con Kitsuform](getting-started/index.md)

- **[GitHub](https://docs.harrechea.dev/octoform/)**

  <a id="github"></a>
  Octoform tiene su propio sitio.

  [Abrir la documentación de Octoform](https://docs.harrechea.dev/octoform/)

<!-- /cards -->
