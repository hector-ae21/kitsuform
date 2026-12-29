---
title: Install Kitsuform
description: Install Kitsuform from npm, with Homebrew or Scoop, as an executable or as a container image.
---

You need GitLab 18.0 or newer. See
[compatibility](../releases/compatibility.md). Choose one way to install.

<!-- tabs -->

#### npm

You need Node.js 24 or newer.

```console
npm install --global @hector21/kitsuform@1.3.1
kitsuform --version
```

To update, run the same command with the newer version.

#### Homebrew

*Available since 1.2.0.* For macOS and Linux. It does not need Node.js. On Linux it
installs the executable, with the [requirements](#linux-executables) below.

```console
brew install hector-ae21/tap/kitsuform
kitsuform --version
```

To update:

```console
brew update
brew upgrade hector-ae21/tap/kitsuform
```

#### Scoop

*Available since 1.2.0.* For Windows. It does not need Node.js.

```console
scoop bucket add hector-ae21 https://github.com/hector-ae21/scoop-bucket
scoop install hector-ae21/kitsuform
kitsuform --version
```

To update:

```console
scoop update
scoop update kitsuform
```

#### Executable

*Available since 1.2.0.* It does not need Node.js. Each
[release](https://github.com/hector-ae21/kitsuform/releases) has one archive for
every system (`linux`, `macos`, `windows`) and processor (`x64`, `arm64`), and a
`SHA256SUMS` file. Download the archive of your machine and `SHA256SUMS` into the
same folder, check the archive and unpack it. Change the file name to the system
and processor that you downloaded.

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

On Linux and macOS the check prints `OK` for the archive; on Windows it prints
`True`. Do not use an archive that does not pass it. Then put `kitsuform` in a
folder of your `PATH`.

The Windows and macOS executables have no paid signature, so the system may show a
warning. They ignore `NODE_OPTIONS`; `NODE_EXTRA_CA_CERTS` works as with the npm
package.

To update, download and check the new archive, and replace the file.

#### Container image

*Available since 1.2.0.* The image is for `linux/amd64` and `linux/arm64`. It is
published as `ghcr.io/hector-ae21/kitsuform`, and as `hectorarrechea/kitsuform` on
Docker Hub. Run it in the folder of your policy:

```console
docker run --rm -v "$PWD:/work" -e KITSUFORM_TOKEN ghcr.io/hector-ae21/kitsuform:1.3.1 plan
```

The image runs as user 1000. To let `init --out` or `plan --out` write a file in
your folder on Linux, add `--user`:

```console
docker run --rm --user "$(id -u):$(id -g)" -v "$PWD:/work" -e KITSUFORM_TOKEN ghcr.io/hector-ae21/kitsuform:1.3.1 plan --out plan.json
```

In GitLab CI/CD the job needs an empty entry point. See
[run in GitLab CI/CD](../guides/run-in-ci.md#apply-with-the-container-image).

To update, change the tag to the newer version.

<!-- /tabs -->

`kitsuform --help` lists the [commands](../reference/commands.md) and their
options.

## Linux executables

The Linux executables, also the one that Homebrew installs, need glibc 2.28 or
newer and `libstdc++` (GCC 5.1 or newer), as Debian 10, Ubuntu 20.04 and later
have. On Alpine, use the container image. The executables of 1.2.0 also needed
`libatomic`, which many systems do not have: update to 1.2.1.

## The instance address

For gitlab.com nothing else is needed. For another instance add `--host`, or set
`KITSUFORM_HOST`.

```console
kitsuform inspect instance --host https://gitlab.example.com
```

In a GitLab CI job the address is taken from `CI_SERVER_URL`. The address must
use `https`; `http` is accepted only for `localhost`, `127.0.0.1` and `[::1]`.

If your instance uses a certificate of a private authority, see
[private certificate authority](../guides/private-certificate-authority.md).

Next, [create a token](token.md).
