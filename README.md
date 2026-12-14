# FlowForge MVC

**Motor configurable de flujos de aprobación empresariales**

Proyecto académico de la asignatura **Ingeniería Web**, Universidad de Las Américas (UDLA).

## 1. Descripción

FlowForge permite **diseñar, publicar y ejecutar** procesos administrativos sin programar un procedimiento distinto para cada uno. El *core* del sistema es un **motor de ejecución** que interpreta como datos un grafo de **nodos** y **transiciones**. No usa reglas escritas en el código.

Caso de demostración: una **solicitud de compra**. Si el monto supera un umbral configurable (por ejemplo `monto > 1000`), la solicitud va a aprobación de **Gerencia**. En caso contrario va a **Supervisión**. La decisión lleva la solicitud a un estado final y todo queda registrado en el historial.

Los umbrales, rutas y roles son **datos** que el administrador configura desde la interfaz. Para cambiar el comportamiento del flujo no hace falta tocar el código del motor.

## 2. Tecnologías

| Tecnología | Uso |
|---|---|
| Node.js 24 | Entorno de ejecución |
| Sails.js 1.5.18 | Framework back-end MVC |
| Waterline ORM | Modelos, relaciones y persistencia |
| EJS + Bootstrap 5 | Vistas |
| bcrypt | Hash de contraseñas |
| sails-disk | Base de datos local de desarrollo (archivos en `.tmp/`) |
| PostgreSQL | Base de datos en producción |
| Redis | Sesiones en producción |
| Git / GitHub · Jira | Control de versiones y seguimiento del desarrollo |

## 3. Arquitectura MVC

- **Modelos (`api/models`)** definen las entidades y sus relaciones.
- **Controladores (`api/controllers`)** reciben la petición HTTP, validan los datos de entrada y llaman a los servicios.
- **Servicios (`api/services`)** contienen la lógica del core: validar el grafo y ejecutar el flujo. No dependen de las vistas ni de HTTP.
- **Policies (`api/policies`)** verifican la sesión y el rol en el servidor antes de cada acción.
- **Vistas (`views`)** presentan formularios, el diseñador, la bandeja de tareas y el historial.

```text
flowforge-mvc/
├── api/
│   ├── controllers/
│   │   ├── AuthController.js            login / logout y redirección por rol
│   │   ├── UsuarioController.js         administración de usuarios
│   │   ├── ProcesoController.js         procesos
│   │   ├── VersionProcesoController.js  versiones, diseñador y publicación
│   │   ├── NodoController.js            nodos del grafo
│   │   ├── TransicionController.js      transiciones y condiciones
│   │   ├── InstanciaController.js       crear solicitudes, listado y detalle
│   │   └── TareaController.js           bandeja del aprobador y decisiones
│   ├── models/
│   │   ├── Rol.js  Usuario.js
│   │   ├── Proceso.js  VersionProceso.js  Nodo.js  Transicion.js
│   │   └── InstanciaProceso.js  TareaAprobacion.js  HistorialEvento.js
│   ├── policies/
│   │   ├── estaAutenticado.js
│   │   └── esAdministrador.js
│   └── services/
│       ├── ValidadorFlujoService.js     reglas del grafo antes de publicar
│       └── MotorFlujoService.js         motor de ejecución (core)
├── config/
│   ├── bootstrap.js                     roles base y administrador inicial
│   ├── policies.js                      qué policy protege cada acción
│   ├── routes.js                        rutas
│   └── local.js                         configuración local (NO versionado)
└── views/
    ├── admin/                           procesos, versiones, diseñador, usuarios
    ├── auth/                            login
    ├── partials/                        menú de solicitantes y aprobadores
    ├── solicitudes/                     nueva, lista (Mis solicitudes), detalle
    └── tareas/                          bandeja del aprobador
```

## 4. Modelo de datos

| Entidad | Qué representa |
|---|---|
| **Rol** | Tipo de usuario: Administrador, Solicitante, Aprobador, Supervisor, Gerente |
| **Usuario** | Credenciales (contraseña con bcrypt) y rol asignado |
| **Proceso** | Procedimiento de negocio, por ejemplo "Solicitud de compra" |
| **VersionProceso** | Configuración versionada de un proceso: `borrador` o `publicada` |
| **Nodo** | Paso del flujo: `inicio`, `condicion`, `aprobacion` o `fin`. Las aprobaciones guardan el rol responsable |
| **Transicion** | Conexión origen → destino con condición (`campo`, `operador`, `valor`), prioridad y ruta por defecto |
| **InstanciaProceso** | Una ejecución concreta: versión usada, solicitante, datos enviados, nodo actual, estado y resultado |
| **TareaAprobacion** | Decisión humana pendiente o resuelta, asignada a un rol |
| **HistorialEvento** | Bitácora: tipo de evento, nodo, actor, detalle y fecha |

Relaciones principales:

- Proceso 1—N VersionProceso.
- VersionProceso 1—N Nodo y Transicion.
- VersionProceso 1—N InstanciaProceso.
- InstanciaProceso 1—N TareaAprobacion y HistorialEvento.
- Rol 1—N Usuario.

### Diagramas

Versiones en imagen (PlantUML): [Diagrama entidad-relación](docs/diagramas/FlowForge_ER.png) · [Diagrama de clases MVC](docs/diagramas/FlowForge_Clases.png).

### Diagrama entidad-relación

Generado a partir de `api/models/` y verificado contra las tablas de PostgreSQL en producción. Todas las tablas tienen además `id` (PK autoincremental), `createdAt` y `updatedAt`, que Sails agrega por defecto.

```mermaid
erDiagram
    ROL ||--o{ USUARIO : "asigna"
    USUARIO ||--o{ PROCESO : "crea"
    PROCESO ||--|{ VERSIONPROCESO : "tiene"
    VERSIONPROCESO ||--o{ NODO : "contiene"
    VERSIONPROCESO ||--o{ TRANSICION : "contiene"
    NODO ||--o{ TRANSICION : "origen"
    NODO ||--o{ TRANSICION : "destino"
    VERSIONPROCESO ||--o{ INSTANCIAPROCESO : "se ejecuta en"
    USUARIO ||--o{ INSTANCIAPROCESO : "solicita"
    NODO |o--o{ INSTANCIAPROCESO : "nodo actual"
    INSTANCIAPROCESO ||--o{ TAREAAPROBACION : "genera"
    NODO ||--o{ TAREAAPROBACION : "en el paso"
    ROL ||--o{ TAREAAPROBACION : "rol asignado"
    USUARIO |o--o{ TAREAAPROBACION : "resuelve"
    INSTANCIAPROCESO ||--o{ HISTORIALEVENTO : "registra"
    NODO |o--o{ HISTORIALEVENTO : "ocurre en"
    USUARIO |o--o{ HISTORIALEVENTO : "actor"

    ROL {
        int id PK
        string nombre UK
        string descripcion
    }
    USUARIO {
        int id PK
        string nombre
        string email UK
        string passwordHash "bcrypt"
        int rol FK
    }
    PROCESO {
        int id PK
        string nombre
        string descripcion
        int creador FK
    }
    VERSIONPROCESO {
        int id PK
        int numero
        string estado "borrador | publicada"
        timestamp fechaPublicacion
        int proceso FK
    }
    NODO {
        int id PK
        string nombre
        string tipo "inicio | condicion | aprobacion | fin"
        json configJson "rolId, rolNombre"
        float posX
        float posY
        int version FK
    }
    TRANSICION {
        int id PK
        string nombre
        json condicionJson "campo, operador, valor"
        int prioridad
        boolean esDefault
        int version FK
        int origen FK
        int destino FK
    }
    INSTANCIAPROCESO {
        int id PK
        string estado "en_curso | finalizada | error"
        string resultado
        json datosJson
        timestamp finalizadoEn
        int version FK
        int solicitante FK
        int nodoActual FK
    }
    TAREAAPROBACION {
        int id PK
        string estado "pendiente | resuelta"
        string decision "aprobado | rechazado"
        string comentario
        timestamp resueltoEn
        int instancia FK
        int nodo FK
        int rolAsignado FK
        int resueltoPor FK
    }
    HISTORIALEVENTO {
        int id PK
        string tipoEvento
        json detalleJson
        int instancia FK
        int nodo FK
        int actor FK
    }
```

### Diagrama de clases (MVC)

Controladores que atienden las rutas, servicios del core y modelos que usan.

```mermaid
classDiagram
    direction LR

    class ProcesoController {
        +index()
        +crear()
        +editar()
        +eliminar()
    }
    class VersionProcesoController {
        +index()
        +crear()
        +disenar()
        +publicar()
    }
    class NodoController {
        +index()
        +crear()
        +eliminar()
    }
    class TransicionController {
        +index()
        +crear()
        +eliminar()
    }
    class InstanciaController {
        +nueva()
        +crear()
        +lista()
        +detalle()
    }
    class TareaController {
        +bandeja()
        +decidir()
    }
    class UsuarioController {
        +index()
        +crear()
    }
    class AuthController {
        +login()
        +ingresar()
        +salir()
    }

    class MotorFlujoService {
        <<service>>
        +iniciarInstancia(versionId, solicitanteId, datos)
        +avanzar(instanciaId)
        +moverA(instancia, transicion)
        +crearTarea(instancia, nodo)
        +resolverTarea(tareaId, usuario, decision, comentario)
        +finalizar(instancia, nodoFin)
        +marcarError(instancia, nodo, mensaje)
        +evaluarCondicion(condicion, datos)
        +elegirTransicion(salidas, datos)
    }
    class ValidadorFlujoService {
        <<service>>
        +validarVersion(versionId) valido, errores
    }

    class Proceso {
        +nombre
        +descripcion
    }
    class VersionProceso {
        +numero
        +estado
        +fechaPublicacion
    }
    class Nodo {
        +nombre
        +tipo
        +configJson
    }
    class Transicion {
        +condicionJson
        +prioridad
        +esDefault
    }
    class InstanciaProceso {
        +estado
        +resultado
        +datosJson
    }
    class TareaAprobacion {
        +estado
        +decision
        +comentario
    }
    class HistorialEvento {
        +tipoEvento
        +detalleJson
    }
    class Usuario {
        +nombre
        +email
        +passwordHash
    }
    class Rol {
        +nombre
    }

    Rol "1" --> "*" Usuario
    Usuario "1" --> "*" Proceso : creador
    Proceso "1" *-- "1..*" VersionProceso
    VersionProceso "1" *-- "*" Nodo
    VersionProceso "1" *-- "*" Transicion
    Transicion --> Nodo : origen / destino
    InstanciaProceso --> VersionProceso
    InstanciaProceso "1" *-- "*" TareaAprobacion
    InstanciaProceso "1" *-- "*" HistorialEvento
    TareaAprobacion --> Rol : rolAsignado

    VersionProcesoController ..> ValidadorFlujoService : publicar
    InstanciaController ..> MotorFlujoService : iniciar y avanzar
    TareaController ..> MotorFlujoService : resolverTarea
    MotorFlujoService ..> InstanciaProceso
    MotorFlujoService ..> TareaAprobacion
    MotorFlujoService ..> HistorialEvento
    ValidadorFlujoService ..> Nodo
    ValidadorFlujoService ..> Transicion
    ProcesoController ..> Proceso
    NodoController ..> Nodo
    TransicionController ..> Transicion
    UsuarioController ..> Usuario
    AuthController ..> Usuario
```

## 5. Cómo funciona el motor (core)

1. **Diseño.** El administrador crea un proceso y una versión en borrador. Luego agrega nodos y transiciones en el diseñador.
2. **Validación y publicación.** `ValidadorFlujoService` revisa el grafo antes de publicar. Debe haber exactamente un Inicio y al menos un Fin, las transiciones deben apuntar a nodos existentes de la misma versión y no puede haber ciclos. Una versión publicada ya no se modifica.
3. **Inicio.** El solicitante elige un proceso publicado y llena los campos que usan sus condiciones. `MotorFlujoService.iniciarInstancia` crea la instancia en el nodo Inicio.
4. **Avance.** `MotorFlujoService.avanzar` recorre el grafo:
   - En un nodo **Condición** evalúa las transiciones por prioridad y toma la primera cuya regla se cumple. Si ninguna se cumple, usa la ruta por defecto.
   - En un nodo **Aprobación** crea una `TareaAprobacion` para el rol configurado y se detiene.
   - En un nodo **Fin** cierra la instancia y guarda el resultado.
   - Si no existe una ruta aplicable, marca la instancia en **error controlado**, sin avanzar de forma inconsistente.
5. **Decisión.** Un usuario con el rol asignado aprueba o rechaza desde su bandeja. `resolverTarea` cierra la tarea **una sola vez** (una segunda decisión responde 409) y sale por la transición que coincide con la decisión. Después continúa avanzando.
6. **Trazabilidad.** Cada paso genera un `HistorialEvento`, que se ve como línea de tiempo en el detalle de la solicitud.

Las condiciones se evalúan con operadores fijos (`>`, `>=`, `<`, `<=`, `==`, `!=`). Nunca se ejecuta código enviado por el usuario.

## 6. Roles y pantallas

| Rol | Al iniciar sesión va a | Puede |
|---|---|---|
| Administrador | `/admin/procesos` | Gestionar usuarios, procesos, versiones, nodos y transiciones, publicar y ver todas las solicitudes |
| Supervisor / Gerente / Aprobador | `/tareas` | Aprobar o rechazar las tareas de su rol y crear solicitudes |
| Solicitante | `/solicitudes` | Crear solicitudes y ver el estado e historial de las suyas |

### Rutas principales

| Método | Ruta | Descripción | Acceso |
|---|---|---|---|
| GET / POST | `/login` | Inicio de sesión | Público |
| POST | `/logout` | Cerrar sesión | Con sesión |
| GET / POST | `/admin/usuarios` | Usuarios | Administrador |
| GET / POST | `/admin/procesos` | Procesos | Administrador |
| POST | `/admin/procesos/:id/editar` | Editar proceso sin versiones publicadas | Administrador |
| POST | `/admin/procesos/:id/eliminar` | Eliminar proceso y sus borradores | Administrador |
| GET / POST | `/admin/versiones` | Versiones | Administrador |
| GET | `/admin/versiones/:id/disenar` | Diseñador de nodos y transiciones | Administrador |
| POST | `/admin/versiones/:id/publicar` | Validar y publicar | Administrador |
| GET | `/solicitudes/nueva` | Formulario de nueva solicitud | Con sesión |
| POST | `/solicitudes` | Crear instancia y ejecutar el motor | Con sesión |
| GET | `/solicitudes` | Mis solicitudes (el administrador ve todas) | Con sesión |
| GET | `/solicitudes/:id` | Estado e historial | Dueño o Administrador |
| GET | `/tareas` | Bandeja de tareas del rol | Con sesión |
| POST | `/tareas/:id/decidir` | Aprobar / rechazar | Usuario del rol asignado, distinto del solicitante |

## 7. Seguridad y validaciones

- Contraseñas almacenadas solo como hash bcrypt. La sesión se regenera al iniciar sesión.
- Token CSRF en todos los formularios y peticiones `fetch`.
- Autorización en el servidor mediante policies y comprobaciones en los servicios. Ocultar botones no se considera seguridad.
- Errores del cliente con 4xx (400, 403, 404, 409) y errores internos con 500 sin exponer detalles.

Reglas de integridad que se comprueban en el back-end:

1. Los identificadores de entidades relacionadas deben existir.
2. No puede haber números de versión duplicados dentro de un proceso.
3. Solo se modifica la estructura de versiones en estado **borrador**.
4. No puede haber más de un nodo Inicio por versión.
5. No puede haber transiciones entre nodos de distintas versiones, transiciones de un nodo a sí mismo ni transiciones duplicadas.
6. No puede haber transiciones que salgan de un Fin o que entren a un Inicio.
7. Antes de publicar, `ValidadorFlujoService` exige:
   - Exactamente un Inicio con una única salida, y al menos un Fin.
   - Transiciones hacia nodos existentes.
   - Cada Condición con al menos dos salidas, todas con condición salvo la ruta por defecto.
   - Cada Aprobación con rol asignado y salidas `decision == aprobado` y `decision == rechazado`.
   - Grafo sin ciclos y con todos los nodos alcanzables desde el Inicio.
8. Una tarea resuelta no se puede volver a resolver, y solo la resuelve el rol asignado.
9. Un solicitante no puede ver solicitudes de otros usuarios.

## 8. Instalación y ejecución local

### Requisitos

- Node.js **24** (ver `engines` en `package.json`) y npm.
- Git.
- No se necesita instalar una base de datos para desarrollo: se usa `sails-disk`.

### Pasos

```bash
git clone https://github.com/Mateocorone/flowforge-mvc.git
cd flowforge-mvc
npm install
```

Crear el archivo **`config/local.js`**. No está en el repositorio porque contiene credenciales:

```js
module.exports = {
  custom: {
    adminEmail: 'admin@flowforge.com',   // administrador inicial
    adminPassword: 'CambiaEstaClave123*'
  },
  models: {
    migrate: 'alter'                     // solo desarrollo
  }
};
```

Iniciar el servidor:

```bash
npx sails lift
```

Abrir **http://localhost:1337/login**.

Al arrancar, `config/bootstrap.js` crea los roles base (Administrador, Solicitante, Aprobador, Supervisor, Gerente) y el administrador inicial si todavía no existen. Se puede reiniciar sin duplicar datos.

Los datos locales se guardan en `.tmp/localDiskDb/`. Para empezar desde cero, detener el servidor y borrar esa carpeta.

> En Windows, usar `npx sails lift`. El script `npm start` está pensado para el servidor de producción (Linux).

## 9. Guion de demostración (flujo de compras)

1. Entrar como **Administrador**. En Usuarios, crear un solicitante, un supervisor y un gerente.
2. En Procesos, crear "Solicitud de compra" y su versión 1 en borrador.
3. En el diseñador de la versión, crear los nodos:
   - Inicio.
   - Condición "¿Monto alto?".
   - Aprobación "Aprobación supervisión" (rol Supervisor).
   - Aprobación "Aprobación gerencia" (rol Gerente).
   - Fin "Aprobada".
   - Fin "Rechazada".
4. Crear las transiciones:
   - Inicio → Condición.
   - Condición → Gerencia con `monto > 1000`.
   - Condición → Supervisión como ruta por defecto.
   - Desde cada Aprobación: `decision == aprobado` → Fin "Aprobada" y `decision == rechazado` → Fin "Rechazada".
5. Intentar publicar una versión incompleta y verificar que el servidor la rechaza con el motivo. Después publicar la versión válida.
6. Entrar como **solicitante** y crear una solicitud con `monto = 1500`. Queda en "Aprobación gerencia".
7. Entrar como **gerente**. En Mis tareas, aprobar con un comentario.
8. Volver como solicitante, abrir **Mis solicitudes → Ver historial** y revisar la línea de tiempo con actor, fecha, decisión y comentario.
9. Repetir con `monto = 500` (va a Supervisión) y con un rechazo.
10. Intentar decidir de nuevo una tarea resuelta: el servidor responde **409**.

## 10. Casos de prueba

Los casos están automatizados en `test/flujo.test.js` (Node `node:test`). Levantan Sails con una base en memoria, así que no tocan los datos locales ni producción:

```bash
npm run custom-tests
```

| Caso | Acción | Resultado esperado | Resultado |
|---|---|---|---|
| CP-01 | Usuario anónimo entra a `/admin/*` | Redirección a login | ✅ Automatizado |
| CP-02 | Usuario sin rol Administrador accede a una acción de administración | 403 | ✅ Automatizado |
| CP-03 | Registro con email inválido | Error de validación, no se guarda | ✅ Automatizado |
| CP-04 | Publicar un flujo sin Inicio o sin Fin | Publicación rechazada con motivo (422) | ✅ Automatizado |
| CP-05 | Transición hacia un nodo inexistente | Publicación rechazada | ✅ Automatizado |
| CP-06 | Compra de USD 1500 con umbral de 1000 | Tarea para Gerente | ✅ Automatizado |
| CP-07 | Compra de USD 500 con umbral de 1000 | Tarea para Supervisor | ✅ Automatizado |
| CP-08 | Aprobador válido aprueba | La instancia avanza y queda en el historial | ✅ Automatizado |
| CP-09 | Repetir la decisión sobre una tarea resuelta | 409, sin duplicar la transición | ✅ Automatizado |
| CP-10 | Publicar una nueva versión con instancias en curso | Cada instancia conserva su versión original | ✅ Automatizado |
| CP-11 | Rechazar una solicitud | Fin "Rechazada" y evento registrado | ✅ Automatizado |
| CP-12 | Condición sin ruta aplicable ni ruta por defecto | Instancia en estado de error controlado | ✅ Automatizado |
| CP-13 | El solicitante intenta decidir su propia solicitud | 403, la tarea sigue pendiente | ✅ Automatizado |

Resultado de la última ejecución: **13 pruebas, 13 aprobadas, 0 fallidas**.

Además, el flujo de compras se verificó en producción con tres solicitudes reales (USD 1500 aprobada por Gerencia, USD 500 aprobada y USD 500 rechazada por Supervisión).

## 11. Despliegue en producción

En producción (`NODE_ENV=production`) se usan las siguientes variables de entorno, configuradas en el servicio de hosting (Render) y nunca en el repositorio:

| Variable | Uso |
|---|---|
| `DATABASE_URL` | Conexión PostgreSQL (`sails-postgresql`) |
| `REDIS_URL` | Almacén de sesiones |
| `SESSION_SECRET` | Firma de la cookie de sesión |

- **URL pública:** https://flowforge-mvc.onrender.com

## 12. Commits principales

Historial completo: https://github.com/Mateocorone/flowforge-mvc/commits/main

| Ticket | Commit | Cambio |
|---|---|---|
| KAN-25 | [`7570737`](https://github.com/Mateocorone/flowforge-mvc/commit/7570737) | Servicio validador de flujo |
| KAN-26 | [`f59e2a3`](https://github.com/Mateocorone/flowforge-mvc/commit/f59e2a3) | Publicar versiones de proceso |
| KAN-27 | [`ebb8163`](https://github.com/Mateocorone/flowforge-mvc/commit/ebb8163) | Servicio MotorFlujos con iniciarInstancia |
| KAN-28 | [`70de68e`](https://github.com/Mateocorone/flowforge-mvc/commit/70de68e) | Evaluación de condiciones y elección de ruta |
| KAN-28 | [`bf7a889`](https://github.com/Mateocorone/flowforge-mvc/commit/bf7a889) | Ciclo avanzar() del motor de flujos |
| KAN-29 | [`ba88c1e`](https://github.com/Mateocorone/flowforge-mvc/commit/ba88c1e) | El motor crea la tarea de aprobación para el rol |
| KAN-30 | [`2c6a458`](https://github.com/Mateocorone/flowforge-mvc/commit/2c6a458) | Resolver tarea de aprobación (aprobar/rechazar) |
| KAN-31 | [`9fbaa8e`](https://github.com/Mateocorone/flowforge-mvc/commit/9fbaa8e) | Detalle de solicitud con línea de tiempo del historial |
| KAN-23 | [`d6e20a8`](https://github.com/Mateocorone/flowforge-mvc/commit/d6e20a8) | Editar y eliminar procesos; versión 1 automática |
| KAN-36 | [`e4fedfe`](https://github.com/Mateocorone/flowforge-mvc/commit/e4fedfe) | Botón Diseñar en la lista de versiones |
| KAN-37 | [`6740772`](https://github.com/Mateocorone/flowforge-mvc/commit/6740772) | Rol visible en el menú y bloqueo de autoaprobación |
| KAN-38 | [`8fc0161`](https://github.com/Mateocorone/flowforge-mvc/commit/8fc0161) | Avisos en pantalla en lugar de alert() |
| KAN-38 | [`c756c19`](https://github.com/Mateocorone/flowforge-mvc/commit/c756c19) | Ventana de confirmación propia |

## 13. Contexto académico

**Universidad:** Universidad de Las Américas (UDLA)
**Asignatura:** Ingeniería Web
**Proyecto:** FlowForge MVC, core de automatización de procesos
**Autor:** Mateo Coronel
**Seguimiento:** cada commit referencia su historia de Jira (`KAN-xx`).
