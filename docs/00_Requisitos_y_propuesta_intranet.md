# Intranet ABIES — requisitos y propuesta

*Versión 2 · 27/11/2026. Sustituye a la primera (que proponía un servidor de pago). Para revisar con la junta antes de escribir código.*

**Lo decidido hasta ahora**

| | Decisión |
|---|---|
| Base | Se construye **a partir de Agora**, no de cero |
| Dónde vive | Fuera de SweetSuite. **El código es de Alberto** y se queda en su cuenta de GitHub (ABIES lo usa con licencia); **los datos son de ABIES** y van en una organización de GitHub de la asociación |
| Coste | **0 €**: GitHub y Google gratuitos, **sin servidor** |
| Quién tiene cuenta | **Junta directiva y coordinadores de departamento** (unas 10–15 personas). Ni voluntarios ni socios |
| Altas de socios | **Cambio del 27/11/2026 (reunión con Presidencia):** un **formulario propio en la web de ABIES** que cifra los datos en el navegador; el cartero (Apps Script) solo los deja en el buzón de GitHub. En la intranet dan el visto bueno **Secretaría y Tesorería**, como en el Excel de ahora. Ya no hace falta el formulario de Google |
| Contabilidad | **Vuelve de Solvento** a la intranet, como módulo de Tesorería |
| Avisos | **Dentro de la app y por correo** |

---

## 0. De dónde partimos

Ya existe **Agora**, en `DEVELOPER/Apps/SweetSuite/apps/agora/`. Hace socios, admisiones, cuotas y remesas SEPA; actividades con inscripciones; actas, convocatorias, obligaciones, documentos e informes. Guarda los datos cifrados en un repositorio privado de GitHub y mezcla los cambios de varias personas. La tesorería, las facturas y el IVA también los hace, aunque están ocultos desde que el dinero pasó a Solvento.

Lo que le falta para ser la intranet:

1. **Salir de SweetSuite**, con entrada propia y en el GitHub de ABIES.
2. **Permisos de lectura de verdad.** Hoy «todos ven todo»: lo hace cumplir la app, no el cifrado.
3. **Departamentos y coordinadores**, no solo cargos de la junta.
4. **Buzones**: que alguien deje algo (una factura, una solicitud de socio) sin poder ver lo de los demás.
5. **Avisos**, en la app y por correo.
6. **La entrada desde Google Forms.**

Datos sueltos que habrá que revisar al migrar: `Tesorería_ABIES_2025.xlsx`, `BDsocios_Completa`, `Finanzas_ABIES - Movimientos.csv`, las inscripciones de 2025, el Excel de materiales y el dinero de ABIES que hoy está en Solvento.

---

## 1. Una sola intranet, con los datos por compartimentos

- Una entrada, una cuenta por persona y un menú que solo enseña lo que cada uno puede usar.
- Los datos se separan por **compartimentos cifrados**, cada uno con su propia llave: Socios, Tesorería, Actividades, Gobierno, Investigación, Comunicación, Materiales y Común.
- Quien no tiene la llave de un compartimento **no puede leerlo**, aunque consiga el archivo.
- Es el mismo mecanismo que ya usa SweetSuite para que solo Tesorería abra el Solvento de ABIES («accesos»), aplicado a todas las áreas.

---

## 2. Qué hay que recopilar

### 2.1 Personas y estructura

- [ ] Quién tiene cuenta: los miembros de la junta y su cargo, y el coordinador de cada departamento.
- [ ] Los departamentos reales: Actividades y eventos, Investigación, Comunicación y redes, Materiales… ¿alguno más?
- [ ] Los cargos según los **estatutos vigentes**.
- [ ] Una persona puede tener varios papeles, por ejemplo Tesorería y coordinación de Actividades. Propuesta: se suman.

### 2.2 Cuestionario para cada coordinador y cargo

1. ¿Qué haces hoy, con qué herramienta (Excel, Drive, WhatsApp, Forms) y cada cuánto?
2. ¿Qué datos manejas? ¿Cuáles son delicados (DNI, IBAN, salud, menores, imágenes)?
3. ¿Quién te da esos datos y a quién se los pasas tú?
4. ¿Quién debe **ver**, quién **crear**, quién **editar** y quién **aprobar**?
5. ¿De qué quieres que te avise la intranet?
6. ¿Qué plantillas usas (informes, normas, autorizaciones, acreditaciones)?
7. ¿Qué es lo que más tiempo te quita o más se pierde hoy?

### 2.3 Documentos y normas que condicionan el diseño

- [ ] Estatutos: cargos, quién firma, quién admite socios, cómo se aprueba un gasto o una actividad.
- [ ] *Normas para el Planteamiento y Desarrollo de Actividades* y *Normativa y código ético de actividades*.
- [ ] El procedimiento de gastos y reembolsos y la *Declaración de gasto realizado por cuenta de la asociación*.
- [ ] Las plantillas *Informe de actividad* y *Checklist de fotos*.
- [ ] Los documentos de protección de datos que firma el equipo.
- [ ] **El Excel de socios de ahora**: qué comprueba exactamente Secretaría, qué comprueba Tesorería y qué columnas usan para el visto bueno.
- [ ] Límite de gasto: ¿a partir de qué importe hace falta aprobación previa, y de quién?

### 2.4 Lo práctico

- [ ] **Quién mantiene esto si tú no puedes.** Al menos dos propietarios de la organización de GitHub y de la cuenta de Google de ABIES.
- [ ] Qué cuenta de Google es dueña del formulario de socios y de su hoja. Tiene que ser de la asociación, no personal.
- [ ] Sin conexión: pasar lista y tomar datos en campo desde el móvil.

---

## 3. Módulos

| # | Módulo | Qué incluye | Compartimento |
|---|---|---|---|
| 1 | **Inicio y avisos** | Pendientes, avisos, próximas actividades | Común |
| 2 | **Directorio** | Quién es quién, cargo, departamento | Común |
| 3 | **Socios y cuotas** | Solicitudes con doble visto bueno, fichas, cuotas, SEPA, censo | Socios |
| 4 | **Actividades y eventos** | Propuesta, aprobación, calendario, inscritos, asistencia, informe y balance | Actividades |
| 5 | **Gastos y facturas** | Subir una factura o un ticket, pedir un reembolso, ver cómo va lo tuyo | Buzón de Tesorería |
| 6 | **Tesorería** | Validar y pagar, movimientos, IVA, presupuestos, proyectos y subvenciones | Tesorería |
| 7 | **Gobierno** | Actas, convocatorias, acuerdos, obligaciones, documentos legales | Gobierno |
| 8 | **Investigación** | Proyectos, colaboradores, datos de campo | Investigación |
| 9 | **Comunicación** | Calendario de publicaciones, peticiones de cartelería, marca | Comunicación |
| 10 | **Materiales** | Inventario, préstamos y devoluciones | Materiales |
| 11 | **Administración** | Altas y bajas de personas, papeles, llaves | Presidencia |

- **Fotos y vídeos** se quedan en Drive; la intranet los enlaza.
- **Contraseñas de redes sociales:** fuera de la intranet, en un gestor de contraseñas (p. ej. Bitwarden, que tiene plan gratuito para organizaciones).

---

## 4. Papeles y permisos

Principio: **cada uno ve lo que necesita y edita lo suyo.**

**V** ver · **C** crear · **E** editar · **A** aprobar o dar el visto bueno · **área** solo lo de su departamento · — nada

| Módulo | Presidencia | Secretaría | Tesorería | Otros cargos de junta | Coordinación de departamento |
|---|---|---|---|---|---|
| Inicio y directorio | V C E | V C E | V C | V C | V C |
| Socios: solicitudes | V | V **A** (datos) | V **A** (pago) | — | — |
| Socios: fichas y datos personales | V | V C E | V E (cuotas, IBAN) | — | — (solo nombres de sus inscritos) |
| Actividades | V A | V | V (balances) | V | V C E (área) |
| Gastos y facturas | V A (más de X €) | — | V E A, pagar | C, V (lo propio) | C, V (área) |
| Tesorería y presupuestos | V | — | V C E | — | V (presupuesto de su área) |
| Gobierno | V C E A | V C E | V | V | V (acuerdos publicados) |
| Investigación, Comunicación, Materiales | V | V | — | V | V C E (área) |
| Administración | V C E | — | — | — | — |

Vicepresidencia y Vicetesorería tienen lo mismo que el cargo al que sustituyen, salvo que se decida otra cosa.

A confirmar con la junta: el umbral de gasto, si los coordinadores aprueban sus propias actividades y qué parte de las fichas de socios ve Presidencia.

---

## 5. Flujos

### 5.1 Alta de socio: del formulario de Google al doble visto bueno

```
Persona interesada
  └─► rellena el FORMULARIO DE GOOGLE (como ahora: datos, justificante de la transferencia)
        └─► la respuesta cae en la HOJA de respuestas
              └─► EL CARTERO (Apps Script en la cuenta de Google de ABIES), al momento:
                    1. lee la fila nueva y el justificante
                    2. los CIFRA con la llave pública de Socios (desde aquí, solo la intranet lo abre)
                    3. lo deja en el BUZÓN DE SOCIOS (repositorio privado de GitHub)
                    4. marca la fila como «pasada a la intranet»
                    5. CORREO a Secretaría y Tesorería: «Nueva solicitud de socio. Revísala en la intranet»
                       (sin datos personales)

Intranet (al entrar Secretaría o Tesorería)
  └─► recoge el buzón: la solicitud aparece en Socios › Solicitudes, PENDIENTE
        ├─ Secretaría ✓  datos completos y correctos, protección de datos aceptada, no estaba ya
        │              ✗  con motivo («falta el DNI»…)
        └─ Tesorería  ✓  el pago ha llegado al banco y coincide con el justificante → apunta la cuota pagada
                       ✗  con motivo («no ha llegado la transferencia»)

  Con los DOS ✓ (en cualquier orden) ──► ALTA: número de socio siguiente, fecha de alta, primera cuota pagada
                                         └─► aviso a las dos y, si se quiere, correo de bienvenida
  Con un ✗                           ──► queda «a revisar», con el motivo; se puede corregir y reabrir
```

Cómo encaja con Agora: Agora ya tiene **Socios › Admisiones**, con solicitud, admitir, no admitir, reabrir y aviso si ya era socio. Solo hay que cambiar el «admitir» de un solo paso por **dos vistos buenos independientes**, cada uno firmado por quien lo da, y añadir el buzón.

Campos que trae el formulario de ahora: nombre y apellidos, DNI, fecha de nacimiento, procedencia, correo, teléfono, grupos de organismos favoritos, qué espera de la asociación, justificante de la transferencia y si quiere recibir novedades. Falta una casilla explícita de **protección de datos**, que la BD de socios sí tiene: conviene añadirla al formulario.

El mismo cartero sirve más adelante para las **inscripciones a actividades** que también se hacen con Google Forms: cada formulario deja las respuestas, cifradas, en el buzón de Actividades.

### 5.2 Una factura o un ticket

```
Junta o coordinador ──► «Subir gasto»: foto o PDF, importe, fecha, proveedor,
                        actividad o proyecto, quién pagó (yo / la asociación / anticipo)
                    ──► se cifra para Tesorería y va a su buzón (el resto no la ve)
                    ──► AVISO y CORREO a Tesorería
Tesorería           ──► ¿a nombre de ABIES (NIF G75546523)? ¿IVA? ¿justificable?
                        ├─ Aceptada ─► si es un reembolso, paga ─► aviso a quien la subió
                        ├─ A corregir, con motivo ─► aviso
                        └─ Rechazada, con motivo ─► aviso
                    ──► contabilizada: movimiento, IVA y centro de coste de la actividad
```

### 5.3 Una actividad

```
Propuesta del coordinador (presupuesto y material) ──► aviso a la junta ──► aprobada / a corregir
  ──► publicada ──► aviso a Comunicación
  ──► inscripciones (Google Forms ──► cartero ──► buzón de Actividades)
  ──► el día: lista de asistencia en el móvil, sin conexión
  ──► cierre: informe, fotos (enlace a Drive), gastos al buzón, balance ──► cuenta para la memoria anual
```

### 5.4 Otros

- **Préstamo de material:** pedir, entregar (con firma de responsabilidad), devolver; aviso si vence.
- **Obligaciones** (fiscales, seguro, dominio, subvenciones): aviso al responsable con antelación.

---

## 6. Avisos

| Cuando… | Avisa a… |
|---|---|
| Llega una solicitud de socio | Secretaría y Tesorería |
| Una solicitud tiene los dos vistos buenos, o un rechazo | Secretaría y Tesorería |
| Alguien sube un gasto | Tesorería |
| Tesorería acepta, devuelve, rechaza o paga | Quien lo subió |
| Se propone o se aprueba una actividad | La junta / el organizador y Comunicación |
| Un préstamo de material vence | Quien lo tiene y el responsable |
| Se acerca un plazo | Su responsable |

- **En la app:** campana y lista de pendientes al entrar.
- **Por correo:** desde la cuenta de Google de ABIES. Solo dice qué ha pasado y enlaza a la intranet; **nunca lleva datos personales ni adjuntos**.

---

## 7. Arquitectura (sin servidor, 0 €)

### 7.1 Piezas

```
GitHub · cuenta de Alberto (el código es suyo)
 └─ intranet                 PÚBLICO: solo código (lo que hoy es Agora) → GitHub Pages, se instala en el móvil

GitHub · organización ABIES (los datos son de la asociación)
 ├─ datos-comun              PRIVADO: directorio, papeles, llaveros, avisos
 ├─ datos-socios             PRIVADO, cifrado
 ├─ datos-tesoreria          PRIVADO, cifrado
 ├─ datos-actividades        PRIVADO, cifrado
 ├─ datos-gobierno           PRIVADO, cifrado
 ├─ datos-areas              PRIVADO, cifrado (Investigación, Comunicación, Materiales)
 └─ buzon                    PRIVADO: lo que llega cifrado de fuera (solicitudes de socio, inscripciones, facturas)

Google · cuenta de ABIES
 ├─ Formulario de socios + su hoja de respuestas      (como ahora)
 └─ EL CARTERO (Apps Script, gratis)
      ├─ al enviarse el formulario: cifra la respuesta y el justificante y los deja en el buzón
      └─ cada 5 minutos: lee la cola de avisos, manda los correos
                         y borra de la hoja (y de Drive) lo de las solicitudes ya resueltas

Drive                         fotos y vídeos, enlazados
```

### 7.2 Quién lee y quién escribe

- **Leer = tener la llave.**
  - Cada compartimento se cifra con su llave (AES-256-GCM, como Agora).
  - Esa llave va envuelta para la clave pública de cada persona con acceso (ECDH P-256, como los «accesos» de SweetSuite).
  - Sin llave no se lee, se tenga lo que se tenga.
- **Escribir = tener el token del repositorio.**
  - Cada repositorio de datos tiene un token *fine-grained* de una cuenta de servicio de ABIES.
  - Los tokens van **cifrados dentro del llavero** de cada persona, solo los de los repositorios donde puede escribir. Nadie tiene que crearse una cuenta de GitHub ni pegar tokens.
- **Dentro de un compartimento** (un coordinador solo edita lo de su área):
  - Lo hace cumplir la app.
  - Cada cambio va **firmado** con la clave de quien lo hace. Al mezclar, se descartan los cambios firmados por alguien sin permiso.
  - El historial de git permite deshacer cualquier destrozo.
- **Buzones** (sobre cerrado): se cifran con la llave pública del compartimento de destino. Quien deja algo, sea el cartero o un coordinador con una factura, puede escribir pero no leer.

### 7.3 Entrada

- **Usuario y contraseña personales.** La contraseña abre el llavero, que guarda la clave privada de la persona y sus tokens. Cada llavero lleva una clave maestra aleatoria envuelta con la contraseña (PBKDF2), como en SweetSuite.
- **Primer uso en un dispositivo:** Presidencia da a cada persona, al darla de alta, un **enlace de alta**. Lleva lo justo para descargar su llavero y caduca. Después, en ese dispositivo, basta la contraseña.
- **Clave de recuperación de la asociación**, guardada fuera (en papel o en el gestor de contraseñas):
  - Si alguien olvida su contraseña, otra persona con acceso le vuelve a envolver las llaves.
  - Si se pierden todas, se recupera todo con esta clave.
- **Baja de alguien:**
  1. Se le quita del directorio.
  2. Se rotan las llaves y los tokens de sus compartimentos.
  3. Lo guardado a partir de entonces ya no lo puede leer.

### 7.4 El cartero (Google Apps Script)

- Vive en la cuenta de Google de ABIES, junto al formulario. Es gratis y no hay que mantener ningún servidor.
- **Formulario → buzón:**
  - Se dispara al enviarse una respuesta.
  - Cifra la respuesta y el justificante con la llave **pública** de Socios.
  - Sube el resultado al repositorio `buzon` con un token que **solo puede escribir en `buzon`**.
  - Si alguien se hiciera con la cuenta de Google, no podría leer nada de la intranet, solo dejar cosas en el buzón.
- **Avisos → correo:**
  - Cada 5 minutos lee la cola de avisos de `datos-comun`. La cola lleva solo destinatario y texto corto, sin datos personales.
  - Manda los correos con Gmail.
  - La cuota gratuita de envío de Apps Script (del orden de 100 destinatarios al día; a comprobar) sobra para 15 personas.
- **Limpieza al resolver una solicitud:**
  - Cuando una solicitud recibe los dos vistos buenos o un rechazo, la intranet deja en la cola de avisos una marca «solicitud resuelta», con solo su identificador.
  - En su siguiente vuelta, el cartero borra de esa fila los datos personales y borra el justificante de Drive. En la fila quedan la marca temporal, el identificador y «resuelta el …», para que se vea que existió.
  - Mientras la solicitud está pendiente, la fila sigue intacta. Si algo falla al pasarla a la intranet, no se pierde nada.
- **Cifrado dentro de Apps Script:** Apps Script no tiene las funciones de cifrado del navegador. Se usa una librería pequeña y auditada, de JavaScript puro (TweetNaCl), solo para cerrar los sobres. La intranet usa la misma para abrirlos.

### 7.5 Qué se reutiliza de Agora

| De Agora | En la intranet |
|---|---|
| `logica/` (socios, admisiones, cuotas, SEPA, actividades, actas, convocatorias, obligaciones, facturas, IVA, tesorería, extracto, informes), con sus pruebas | **Tal cual** |
| `modulos/` y `nucleo/` (interfaz, estética, xlsx, .ics, gráficas) | Tal cual; el menú se filtra por permisos |
| `datos/` (repositorio, GitHub, mezcla registro a registro, adjuntos cifrados) | Se amplía: **un documento por compartimento** en vez de uno solo |
| Cifrado (`cripto.js`) y llavero de SweetSuite | Se reutilizan; se añaden los sobres |
| Módulos de dinero ocultos desde el paso a Solvento | **Vuelven**, solo para Tesorería |
| `permisos.js` (por cargo) | Pasa a papeles y departamentos, y deja de ser «todos ven todo» |
| `admisiones.js` | Admitir en un paso se cambia por **dos vistos buenos** |

### 7.6 Límites de este camino (y cómo se cubren)

| Límite | Cómo queda |
|---|---|
| Sin servidor no hay formularios públicos propios | Google Forms y el cartero |
| Los permisos dentro de un compartimento los aplica la app | Firmas, historial de git y pocas personas, todas de confianza |
| Los avisos tardan hasta 5 minutos en llegar por correo | En la app se ven en cuanto se sincroniza |
| Los datos personales también pasan por la hoja de Google | Solo mientras la solicitud está pendiente: el cartero los borra al resolverse (§7.4) |
| Cuota de GitHub Actions | No se usa: las pruebas corren en el repositorio público, donde son gratis |
| Si un día queréis cuentas para socios o voluntarios | Agora ya separa la capa de datos: se cambiaría solo esa parte |

---

## 8. Seguridad y protección de datos

*Orientativo: verificar con asesoría.*

- **Mínimo privilegio**, con llaves por compartimento. El **registro de cambios** va firmado.
- **Compromiso de confidencialidad** para cada persona con cuenta (ya firmáis uno parecido).
- **Registro de actividades de tratamiento** de la asociación, y la cláusula informativa en el formulario de socios (falta la casilla de protección de datos).
- **Encargados del tratamiento:** Google (formulario y hoja, con datos en claro) y GitHub (solo datos cifrados que no puede leer).
- **Conservación:** cuánto se guardan las solicitudes rechazadas, los justificantes, las facturas y los datos de los socios dados de baja.
- Bloqueo automático, y sin datos en claro en el dispositivo, como SweetSuite.

---

## 9. Decisiones (cerradas el 27/11/2026)

1. **El código sigue siendo de Alberto.** La asociación lo usa con una **licencia de uso** por escrito; los datos son de ABIES. Consecuencia: el repositorio del **código** se queda en la cuenta de GitHub de Alberto, y los **datos** (repositorios privados, cuenta de servicio y tokens) van en la organización de ABIES (§7.1). Siguen haciendo falta **dos propietarios** de la organización de ABIES, para que los datos no dependan de una sola persona. El texto de la licencia conviene revisarlo con asesoría.
2. **El formulario, su hoja y el cartero están en la cuenta de Google de ABIES.**
3. **El cartero borra los datos personales de la fila** cuando la solicitud se admite o se rechaza (§7.4). La intranet pasa a ser el registro de socios.
4. **El justificante se copia cifrado a la intranet.** Al resolverse la solicitud, el cartero también borra el archivo original de Drive.
5. **Los dos vistos buenos, sin orden:** Secretaría (datos completos y correctos, protección de datos aceptada, no era socio ya) y Tesorería (el pago ha llegado y coincide con el justificante), en cualquier orden.
6. **Fotos, vídeos y documentos pesados se quedan en Drive**; la intranet los enlaza.

Pendiente: quiénes son los dos propietarios de la organización de ABIES y el texto de la licencia de uso.

---

## 10. Fases

| Fase | Qué | Termina cuando |
|---|---|---|
| 0 | **Preparar:** recopilar §2, la licencia de uso, crear la organización de GitHub de ABIES (con dos propietarios) y la cuenta de servicio | La junta valida la matriz de permisos |
| 1 ✅ | **Base:** Agora sale de SweetSuite a su propio repositorio, con entrada propia, personas, papeles y departamentos, compartimentos y llaves, tokens en el llavero y avisos en la app | Cada persona entra y solo ve su menú |
| 2 ✅ | **Altas de socios:** formulario de la web (cifra en el navegador) → cartero → buzón → correo; solicitudes con doble visto bueno; alta con la primera cuota pagada. Falta la migración de la BD de socios (con la copia de Agora) | Una solicitud de prueba llega sola y, con los dos vistos buenos, sale el socio con su número |
| 3 | **Gastos y Tesorería:** buzón de facturas, reembolsos y el dinero traído de Solvento | Un coordinador sube un ticket y a Tesorería le llega el correo; los saldos cuadran con Solvento |
| 4 | **Actividades completas**, con inscripciones por Google Forms a través del cartero | Una actividad real pasa por todo el flujo |
| 5 | **Gobierno, Materiales, Comunicación e Investigación** | Cada coordinador lleva su área aquí |
