# Intranet ABIES

La **base de datos de socios** de la Asociación de Biodiversidad e Investigación Española (ABIES), dentro de GitHub y cifrada. Incluye:

- **Altas** desde un formulario en la web de ABIES. Los datos se cifran en el navegador de quien los rellena y llegan solos a la intranet.
- **Doble visto bueno**: Secretaría revisa los datos y Tesorería confirma el pago. Con los dos, la persona es socia y su primera cuota queda pagada.
- **Bajas** y fichas de los socios, y el libro de registro.
- **Renovaciones de las cuotas**: emitir las del año, cobrar, remesas SEPA para las domiciliadas e impagados.
- Cada persona de la junta entra **con su cuenta** y ve solo lo que le toca.

Está hecha a partir de **Agora**, la app de ABIES que vivía dentro de SweetSuite, y conserva su historial.

## Cómo funciona

- **Sin servidor y gratis.** Es una página estática (GitHub Pages) que guarda los datos en repositorios privados de GitHub.
- **Cuentas:** cada persona de la junta tiene usuario y contraseña. Nadie necesita una cuenta de GitHub.
- **Repositorios de datos**, todos privados:

  | Repositorio | Qué lleva |
  |---|---|
  | `datos-llaves` | `accesos.json`: quién tiene qué llave y qué token. Solo lo escribe la Administración |
  | `datos-comun` | Los datos de la asociación, los tipos de socio y los avisos (cifrados), y el llavero de cada persona |
  | `datos-socios` | Los socios, sus cuotas, las solicitudes de alta y los justificantes (cifrados) |
  | `datos-buzon` | Lo que llega del formulario de la web, en sobres cerrados |

- **Leer = tener la llave.** Común y socios se cifran cada uno con su llave (AES-256-GCM). La llave va envuelta para la clave pública de cada persona que puede leerlo (ECDH P-256). Sin llave no se lee, lo hace cumplir el cifrado.
- **Escribir = tener el token.** Los tokens de GitHub van cifrados dentro de `accesos.json`, cada uno solo para quien puede escribir en ese repositorio.

### Papeles

| Papel | Qué hace |
|---|---|
| **Secretaría** | Lleva los socios: fichas, bajas y el visto bueno de los datos en las altas |
| **Tesorería** | Lleva las cuotas: cobros, renovaciones, remesas y el visto bueno del pago en las altas |
| **Presidencia** | Ve los socios y edita los datos de la asociación |
| **Vocalía** | Ve los socios |

Los papeles se suman: con Secretaría y Tesorería a la vez, una persona puede dar los dos vistos buenos. La **Administración** (normalmente Presidencia) da de alta y de baja a quien entra en la intranet y reparte las llaves y los tokens.

### Hacerse socio desde la web

1. El formulario **[formulario/socio.html](formulario/socio.html)** se enlaza o se incrusta en la web de ABIES. Pide los datos, el justificante de la transferencia y, si se quiere, el IBAN para domiciliar las renovaciones. Si la persona es menor, pide también los datos de su tutor.
2. Todo se **cifra en el navegador** con la clave pública del buzón de socios. Desde ese momento solo la intranet puede leerlo.
3. El **cartero** ([tools/cartero/](tools/cartero/LEEME.md)), un script gratuito de Google en la cuenta de ABIES, deja el sobre en `datos-buzon` y manda un correo que solo dice «Nueva solicitud de socio».
4. Cuando entra Secretaría o Tesorería, la intranet **recoge el buzón**: la solicitud aparece en *Socios › Admisiones*, con su justificante y un aviso.
5. **Doble visto bueno**, en cualquier orden: Secretaría elige el tipo de socio y da el *Visto bueno*; Tesorería marca *Pago recibido*. Con los dos, la persona queda dada de alta, con su número, su ficha, la domiciliación con su referencia de mandato y la **primera cuota pagada**.
6. Cuando la solicitud se ha resuelto y está guardada en GitHub, el sobre se borra del buzón.

### Altas en la intranet, bajas y recuperación

- **Dar de alta a alguien de la junta:** en *Personas › Dar de alta* salen un **enlace** (caduca en 14 días) y un **PIN** de 6 cifras. Mándalos por canales distintos.
- **Otro dispositivo:** en *Ajustes › Mi cuenta › Otro dispositivo* sale un enlace para entrar con la misma contraseña.
- **Contraseña olvidada:** la Administración da un enlace nuevo. Los datos no se pierden.
- **Baja de alguien de la junta:** las llaves que tenía **rotan** y los datos se vuelven a cifrar solos. Los tokens que tenía quedan marcados para cambiarlos en GitHub.
- **Clave de recuperación de la asociación:** sale una sola vez, al crear la intranet. Abre todo si nadie de la Administración puede entrar.

## Puesta en marcha

1. Crear los repositorios privados `datos-llaves`, `datos-comun`, `datos-socios` y `datos-buzon`. El dueño se pone en `ORGANIZACION`, en [src/js/entorno.js](src/js/entorno.js).
2. Crear un **token fine-grained** con *Contents: Read and write* sobre esos cuatro repositorios.
3. Abrir la intranet › *Más opciones › Crear la intranet*, con tus papeles y el token. Guardar la clave de recuperación.
4. En *Cuotas › Tipos de socio*, el importe de la cuota. En *Asociación*, el NIF, el IBAN y el identificador de acreedor SEPA.
5. Traer los socios de Agora: *Ajustes › Seguridad › Traer una copia*, con la copia sin cifrar que descarga Presidencia en Agora.
6. Desplegar el cartero ([tools/cartero/LEEME.md](tools/cartero/LEEME.md)) con su propio token, que solo pueda escribir en `datos-buzon`. Poner su dirección en [formulario/socio.js](formulario/socio.js) (`CARTERO`, y si se quiere `CUOTA` y `CORREO`) y enlazar el formulario desde la web de ABIES.

Cuando entren más personas, conviene un token por repositorio. Se cambian en *Personas › Tokens*.

## Desarrollo

```bash
python3 tools/dev/servidor.py --reiniciar
```

Abre <http://localhost:4600>. El servidor hace de GitHub (carpeta `dev-data/`, que git ignora) y de cartero (`/__dev/cartero`). Los tokens de prueba son `dev` (todo), `dev-lectura` (solo leer) y `dev-<repo>` (solo ese repositorio). El formulario está en <http://localhost:4600/formulario/socio.html>.

```bash
npm test
```

## Limitaciones

- **No es asesoramiento legal ni fiscal.** El texto de protección de datos del formulario y lo que toca a la normativa es orientativo: verificadlo con una asesoría. Antes de cobrar remesas, confirmad con el banco qué necesita para el mandato SEPA.
- Dentro de los socios, qué edita cada papel lo aplica la app, no el servidor.
- Si dos personas cambian el mismo registro a la vez, se queda el cambio más reciente.

## Licencia

**Software privativo de Alberto Casado Vadillo. Todos los derechos reservados.** ABIES lo usa con licencia. Los datos son de ABIES. Ver [LICENSE](LICENSE).
