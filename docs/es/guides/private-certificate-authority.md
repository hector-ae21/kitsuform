---
title: Autoridad certificadora privada
description: Haz que Kitsuform confíe en una instancia de GitLab cuyo certificado viene de una autoridad privada.
---

Kitsuform se ejecuta sobre Node.js. Cuando el certificado de tu instancia viene de
una autoridad privada, define la variable de Node.js `NODE_EXTRA_CA_CERTS` con un
fichero que contenga el certificado de esa autoridad en formato PEM. Node.js lo lee
al arrancar y confía en él además de en sus autoridades incorporadas.

<!-- tabs -->

#### macOS and Linux

```bash
export NODE_EXTRA_CA_CERTS=/path/to/company-ca.pem
kitsuform inspect instance --host https://gitlab.example.com
```

#### PowerShell

```powershell
$env:NODE_EXTRA_CA_CERTS = 'C:\path\to\company-ca.pem'
kitsuform inspect instance --host https://gitlab.example.com
```

<!-- /tabs -->

Sin ella, la ejecución se detiene con `gitlab.unavailable` y el código de salida 5.

Define la variable en el entorno antes de que arranque Kitsuform. No se puede
definir en el fichero de política.

<a id="in-gitlab-cicd"></a>
## En GitLab CI/CD

Una instancia o un registro de paquetes con su propia autoridad certificadora
necesitan `NODE_EXTRA_CA_CERTS`, la ruta de un fichero PEM que el job pueda leer.
GitLab entrega el de la instancia en `CI_SERVER_TLS_CA_FILE` cuando el runner está
configurado con él:

```yaml
kitsuform-plan:
  variables:
    NODE_EXTRA_CA_CERTS: $CI_SERVER_TLS_CA_FILE
```

Define la misma variable en los jobs de apply. El
[componente de plan](run-in-ci.md#plan-in-merge-requests) la pasa, junto con el
`cafile` de npm, a su paso de instalación.

No desactives la verificación de certificados. Por esta conexión viaja un token.
