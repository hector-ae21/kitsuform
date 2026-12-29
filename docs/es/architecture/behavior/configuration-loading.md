---
title: Carga de la configuración
description: Cómo lee Kitsuform una política y sus importaciones, las comprueba contra una misma estructura y las combina en un solo valor.
---

Todo comando que recibe una política la carga de este modo, antes de buscar un
token o de contactar con GitLab.

![Diagrama de actividad que lee cada fichero, busca un token, lo analiza y comprueba, carga sus importaciones, los combina y comprueba las referencias](../../../_assets/diagrams/configuration-loading.svg)

[Abrir el código PlantUML](../../../_assets/diagrams/sources/configuration-loading.puml)

<a id="limits"></a>
## Límites

| Límite | Valor |
| --- | --- |
| Tamaño de un fichero | 1 MB |
| Ficheros leídos en una carga | 100 |
| Dónde puede estar una importación | En el directorio del fichero de entrada o por debajo, también cuando se sigue un enlace |
| Documentos en un fichero | Uno |

Una importación que lleva de vuelta a un fichero que se está cargando se rechaza
como ciclo. Ficheros distintos pueden importar el mismo fichero dos veces.

<a id="the-token-comes-first"></a>
## El token va primero

Antes de analizar el texto en bruto, se buscan en él los prefijos conocidos de los
tokens de GitLab. Una coincidencia indica la línea y nunca el texto, y el fichero
no se sigue leyendo. La búsqueda no encuentra un secreto de otra clase. Para esos,
[`value_from`, `url_from` y `token_from`](secrets.md) reciben el nombre de una variable en
lugar de un valor.

<a id="all-the-problems-at-once"></a>
## Todos los problemas a la vez

Los problemas se recogen en todos los ficheros, cada uno con su fichero y su línea
cuando la tiene. Para una clave desconocida se sugiere la clave conocida más
parecida. Las referencias entre claves, como el tipo de un proyecto, solo se
comprueban cuando los ficheros no tienen ningún otro problema, porque necesitan el
valor combinado.

<a id="merging"></a>
## Combinación

Los ficheros se combinan en el orden en que se importan, y el fichero que importa
queda encima. Los mapas se combinan clave a clave. Una lista o un `null` sustituye
lo que hubiera. La dirección de `host` no se combina: cada fichero que dé una tiene
que coincidir con la dirección de la ejecución.

<a id="evidence"></a>
## Evidencia

- [`src/config/load.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/config/load.ts), [`src/config/validate.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/config/validate.ts), [`src/config/credential-scan.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/src/config/credential-scan.ts)
- [`config.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/config.test.ts): "an unknown key names its line and the closest key"
- [`config.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/config.test.ts): "imports merge first to last, with the importing file on top"
- [`config.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/config.test.ts): "imports cannot cycle, leave the directory or be missing"
- [`config.test.ts`](https://github.com/hector-ae21/kitsuform/blob/v1.x/test/config.test.ts): "anything shaped like a token is refused and not repeated"
