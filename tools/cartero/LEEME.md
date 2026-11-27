# El cartero de ABIES

Es un script de Google Apps Script que vive en la **cuenta de Google de ABIES**. Recibe el formulario de alta de la web, que ya llega **cifrado** desde el navegador de quien lo rellena, y lo deja en el repositorio privado `datos-buzon` de GitHub. Después avisa por correo. No puede leer lo que pasa por él.

Hace falta porque el token de GitHub no puede ir en una página pública: cualquiera lo vería. El token lo guarda el cartero, y solo sirve para escribir en `datos-buzon`.

## Desplegarlo (una vez)

1. **Token de GitHub:** crea uno *fine-grained* en la cuenta de servicio de ABIES, con **Contents: Read and write** solo sobre `datos-buzon`. Ponle de nombre `ABIES-Cartero`.
2. En <https://script.google.com>, con la cuenta de ABIES: **Nuevo proyecto**. Llámalo «Cartero ABIES» y pega el contenido de `Codigo.gs`.
3. En **Configuración del proyecto › Propiedades del script**, añade:

   | Propiedad | Valor |
   |---|---|
   | `GITHUB_TOKEN` | el token del paso 1 |
   | `GITHUB_OWNER` | la organización de GitHub de ABIES |
   | `GITHUB_REPO` | `datos-buzon` |
   | `AVISAR` | los correos de Secretaría y Tesorería, separados por comas |
   | `INTRANET` | la dirección de la intranet |

4. Ejecuta `probar` desde el editor. La primera vez Google pide permisos: acceder a servicios externos y mandar correo. Tiene que salir la clave pública del buzón. Para eso, alguien de la Administración tiene que haber entrado antes en la intranet con el token de `buzon` puesto: es la intranet la que la publica.
5. **Implementar › Nueva implementación › Aplicación web**: *Ejecutar como*: yo (la cuenta de ABIES). *Quién tiene acceso*: **cualquier usuario**. Copia la URL que acaba en `/exec`.
6. Pon esa URL en `formulario/socio.js` (`CARTERO`) y publica.
7. En la web de ABIES, enlaza o incrusta el formulario: `https://acasadovadillo.github.io/<repositorio>/formulario/socio.html` (con un `<iframe>` o un botón «Hazte socio»).

Si cambias el código, publica una **versión nueva de la misma implementación** (Gestionar implementaciones › Editar). Así la URL no cambia.

## Qué hace contra el abuso

- **Trampa para robots:** un campo oculto que una persona no rellena.
- **Límites:** como mucho 7 MB por envío y 30 envíos por hora.
- Solo acepta sobres con la forma correcta y cerrados para la clave de ahora.
- Si algún día llega spam de verdad, se puede añadir Cloudflare Turnstile, que es gratis.

## Cuotas de Google (cuentas gratuitas)

Apps Script tiene límites diarios: unos 100 correos al día y 20.000 llamadas a otras webs al día. Son orientativos y conviene comprobarlos. Para las altas de una asociación sobran.
