---
title: Instalar Kitsuform
description: Instala Kitsuform desde npm, con Homebrew o Scoop, como ejecutable o como imagen de contenedor.
---

Necesitas GitLab 18.0 o posterior. Consulta la
[compatibilidad](../releases/compatibility.md). Elige una forma de instalarlo.

<!-- tabs -->

#### npm

Necesitas Node.js 24 o posterior.

```console
npm install --global @hector21/kitsuform@1.3.1
kitsuform --version
```

Para actualizar, ejecuta el mismo comando con la versión nueva.

#### Homebrew

*Disponible desde 1.2.0.* Para macOS y Linux. No necesita Node.js. En Linux instala
el ejecutable, con los [requisitos](#linux-executables) de más abajo.

```console
brew install hector-ae21/tap/kitsuform
kitsuform --version
```

Para actualizar:

```console
brew update
brew upgrade hector-ae21/tap/kitsuform
```

#### Scoop

*Disponible desde 1.2.0.* Para Windows. No necesita Node.js.

```console
scoop bucket add hector-ae21 https://github.com/hector-ae21/scoop-bucket
scoop install hector-ae21/kitsuform
kitsuform --version
```

Para actualizar:

```console
scoop update
scoop update kitsuform
```

#### Ejecutable

*Disponible desde 1.2.0.* No necesita Node.js. Cada
[release](https://github.com/hector-ae21/kitsuform/releases) tiene un archivo para
cada sistema (`linux`, `macos`, `windows`) y procesador (`x64`, `arm64`), y un
fichero `SHA256SUMS`. Descarga el archivo de tu máquina y `SHA256SUMS` en la misma
carpeta, comprueba el archivo y descomprímelo. Cambia el nombre del archivo por el
del sistema y el procesador que hayas descargado.

<!-- tabs -->

#### Linux

```console
sha256sum --check --ignore-missing SHA256SUMS
tar -xzf kitsuform-1.3.1-linux-x64.tar.gz
./kitsuform --version
```

#### macOS

```console
shasum -a 256 --check --ignore-missing SHA256SUMS
tar -xzf kitsuform-1.3.1-macos-arm64.tar.gz
./kitsuform --version
```

#### Windows

```powershell
$file = 'kitsuform-1.3.1-windows-x64.zip'
$expected = (Select-String -Path SHA256SUMS -SimpleMatch $file).Line.Split(' ')[0]
(Get-FileHash $file -Algorithm SHA256).Hash -eq $expected
Expand-Archive $file -DestinationPath kitsuform
.\kitsuform\kitsuform.exe --version
```

<!-- /tabs -->

En Linux y macOS la comprobación muestra `OK` para el archivo; en Windows muestra
`True`. No uses un archivo que no la supere. Después pon `kitsuform` en una carpeta
de tu `PATH`.

Los ejecutables de Windows y macOS no tienen firma de pago, así que el sistema puede
mostrar un aviso. Ignoran `NODE_OPTIONS`; `NODE_EXTRA_CA_CERTS` funciona como con el
paquete de npm.

Para actualizar, descarga y comprueba el archivo nuevo y sustituye el fichero.

#### Imagen de contenedor

*Disponible desde 1.2.0.* La imagen es para `linux/amd64` y `linux/arm64`. Se publica
como `ghcr.io/hector-ae21/kitsuform`, y como `hectorarrechea/kitsuform` en Docker
Hub. Ejecútala en la carpeta de tu política:

```console
docker run --rm -v "$PWD:/work" -e KITSUFORM_TOKEN ghcr.io/hector-ae21/kitsuform:1.3.1 plan
```

La imagen se ejecuta como el usuario 1000. Para que `init --out` o `plan --out`
puedan escribir un fichero en tu carpeta en Linux, añade `--user`:

```console
docker run --rm --user "$(id -u):$(id -g)" -v "$PWD:/work" -e KITSUFORM_TOKEN ghcr.io/hector-ae21/kitsuform:1.3.1 plan --out plan.json
```

En GitLab CI/CD el job necesita un punto de entrada vacío. Consulta
[ejecutar en GitLab CI/CD](../guides/run-in-ci.md#apply-with-the-container-image).

Para actualizar, cambia la etiqueta por la versión nueva.

<!-- /tabs -->

`kitsuform --help` muestra los [comandos](../reference/commands.md) y sus
opciones.

<a id="linux-executables"></a>
## Ejecutables de Linux

Los ejecutables de Linux, también el que instala Homebrew, necesitan glibc 2.28 o
posterior y `libstdc++` (GCC 5.1 o posterior), como los tienen Debian 10, Ubuntu
20.04 y posteriores. En Alpine, usa la imagen de contenedor. Los ejecutables de
1.2.0 necesitaban además `libatomic`, que muchos sistemas no tienen: actualiza a
1.2.1.

<a id="the-instance-address"></a>
## La dirección de la instancia

Para gitlab.com no hace falta nada más. Para otra instancia, añade `--host` o
define `KITSUFORM_HOST`.

```console
kitsuform inspect instance --host https://gitlab.example.com
```

En un job de GitLab CI la dirección se toma de `CI_SERVER_URL`. La dirección
debe usar `https`; `http` solo se admite para `localhost`, `127.0.0.1` y `[::1]`.

Si tu instancia usa un certificado de una autoridad privada, consulta
[autoridad certificadora privada](../guides/private-certificate-authority.md).

A continuación, [crea un token](token.md).
