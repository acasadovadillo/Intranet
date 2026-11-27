# Intranet ABIES

La intranet de la **Asociación de Biodiversidad e Investigación Española (ABIES)**: socios, admisiones y cuotas, tesorería, actividades, actas, obligaciones, documentos, informes y avisos. Cada persona ve **solo lo que le toca**, y GitHub solo guarda datos cifrados.

Está hecha a partir de **Agora**, la app de ABIES que vivía dentro de SweetSuite. Este repositorio conserva su historial. El plan completo y las decisiones están en [docs/00_Requisitos_y_propuesta_intranet.md](docs/00_Requisitos_y_propuesta_intranet.md).

## Cómo funciona

- **Sin servidor y gratis.** Es una página estática (GitHub Pages) que guarda los datos en repositorios privados de la organización de GitHub de ABIES.
- **Cuentas:** la junta directiva y los coordinadores de departamento. Cada persona tiene usuario y contraseña. **Nadie necesita una cuenta de GitHub.**
- **Compartimentos.** Los datos se parten en cinco trozos, y cada uno va a su repositorio, cifrado con su propia llave (AES-256-GCM):

  | Compartimento | Qué lleva | Repositorio |
  |---|---|---|
  | Común | Asociación, configuración, junta y avisos | `datos-comun` |
  | Socios | Socios, cuotas, remesas y solicitudes de alta | `datos-socios` |
  | Tesorería | Movimientos, facturas, anticipos, presupuestos y subvenciones | `datos-tesoreria` |
  | Actividades | Actividades con sus inscripciones | `datos-actividades` |
  | Gobierno | Actas, convocatorias, obligaciones y documentos | `datos-gobierno` |

- **Leer = tener la llave.** La llave de cada compartimento va envuelta para la clave pública de cada persona que puede leerlo (ECDH P-256). Sin llave no se lee, se tenga lo que se tenga. Lo hace cumplir el cifrado, no la app.
- **Escribir = tener el token.** Cada repositorio tiene un token *fine-grained* de la cuenta de servicio de ABIES. Los tokens van cifrados dentro de `accesos.json`, solo para quien puede escribir en cada repositorio. Sin token, GitHub no deja escribir.
- **Dentro de un compartimento**, qué sección edita cada papel lo hace cumplir la app ([src/js/logica/permisos.js](src/js/logica/permisos.js)). Por ejemplo, Tesorería cobra cuotas pero no edita las fichas de socios. Cada cambio queda firmado en el registro y en el historial de git.
- **Papeles.** Presidencia, Vicepresidencia, Secretaría, Tesorería, Vicetesorería, Vocalía y Coordinación de un departamento. Los papeles se suman. La matriz de permisos está en la §4 del documento de la propuesta.
- **Administración** (normalmente Presidencia): da de alta y de baja, cambia papeles y reparte llaves y tokens. Es la única que escribe en `datos-llaves/accesos.json`.

### Altas, bajas y recuperación

- **Alta:** en *Personas › Dar de alta* sale un **enlace** (caduca en 14 días) y un **PIN** de 6 cifras. Se mandan por canales distintos. Con los dos, la persona pone su contraseña y entra.
- **Otro dispositivo:** en *Ajustes › Mi cuenta › Otro dispositivo* sale un enlace para entrar con la misma contraseña.
- **Contraseña olvidada:** la Administración da un enlace nuevo. Los datos no se pierden.
- **Baja, o pérdida de un papel:** las llaves que tenía esa persona **rotan**. La llave nueva lleva dentro las de antes, y los datos se vuelven a cifrar solos. Los tokens que tenía quedan marcados para cambiarlos en GitHub.
- **Clave de recuperación de la asociación:** sale una sola vez, al crear la intranet. Abre todo si nadie de la Administración puede entrar. Guardadla fuera de la intranet.

### Lo que queda en cada dispositivo

El llavero de la persona (que no se abre sin su contraseña), el token de lectura cifrado, una copia de `accesos.json` y los datos que puede leer, cifrados en IndexedDB. Las llaves abiertas solo viven en memoria. La sesión se bloquea tras 15 minutos sin uso.

## Desarrollo

```bash
python3 tools/dev/servidor.py --reiniciar
```

Abre <http://localhost:4600>. Nada sale del ordenador: el servidor hace de GitHub (carpeta `dev-data/`, que git ignora) y respeta los permisos de cada token:

| Token | Qué puede |
|---|---|
| `dev` | leer y escribir en todo |
| `dev-lectura` | solo leer |
| `dev-<id>` (p. ej. `dev-socios`) | leer y escribir solo en ese repositorio |
| `malo` | nada (401) |

La primera vez: *Más opciones › Crear la intranet*. Los tokens de prueba ya vienen puestos. También está *Ver la demostración*, con datos inventados y un papel a elegir.

```bash
npm test   # llaves, compartimentos, administración, permisos, avisos y toda la lógica de Agora
```

## Antes de usarla de verdad

1. Crear la organización de GitHub de ABIES, con **dos propietarios**, y la cuenta de servicio.
2. Crear los repositorios privados `datos-llaves`, `datos-comun`, `datos-socios`, `datos-tesoreria`, `datos-actividades` y `datos-gobierno`, y los tokens.
3. Poner el nombre de la organización en [src/js/entorno.js](src/js/entorno.js) (`ORGANIZACION`) y publicar este repositorio con GitHub Pages.
4. Crear la intranet, guardar la clave de recuperación y **traer los datos de Agora** (*Ajustes › Seguridad › Traer una copia*, con la copia sin cifrar que descarga Presidencia en Agora).

## Pendiente (siguientes fases)

- **Fase 2:** el «cartero» (Google Apps Script). Pasa cada respuesta del formulario de socios al buzón cifrado y manda los avisos por correo. Después, las solicitudes con doble visto bueno de Secretaría y Tesorería.
- **Fase 3:** el buzón de facturas y traer el dinero que ahora está en Solvento.
- **Más adelante:** firmas criptográficas de cada cambio (hoy, la firma es el nombre en el registro y el historial de git) y actividades por departamento.

## Limitaciones

- **No es asesoramiento legal ni fiscal.** Lo que toca normativa (asociaciones, RGPD, contabilidad, IVA) es orientativo: verificad con una asesoría.
- Dentro de un compartimento, quién edita qué lo aplica la app, no el servidor.
- Si dos personas cambian el mismo registro a la vez, se queda el cambio más reciente.

## Licencia

**Software privativo de Alberto Casado Vadillo. Todos los derechos reservados.** ABIES lo usa con licencia. Los datos son de ABIES. Ver [LICENSE](LICENSE).
