module.exports = {
    
    evaluarCondicion: evaluarCondicion,
    elegirTransicion: elegirTransicion,

    iniciarInstancia: async function (versionId, solicitanteId, datos) {
        
        const version = await VersionProceso.findOne({ id: versionId });
        if (!version) {
            throw crearError(404, 'La version no existe');
        }
        if (version.estado !== 'publicada') {
            throw crearError(409, 'Solo se puede inicar versiones publicadas');
        }

        const inicio = await Nodo.findOne({ version: versionId, tipo: 'inicio'});
        if(!inicio) {
            throw crearError(422, 'La version no tiene nodo de inicio');
        }

        const instancia = await InstanciaProceso.create({
            version: versionId,
            solicitante: solicitanteId,
            datosJson: datos || {},
            nodoActual: inicio.id
        }).fetch();

        await HistorialEvento.create({
            tipoEvento: 'instancia_iniciada',
            instancia: instancia.id,
            nodo: inicio.id,
            actor: solicitanteId,
            detalleJson: {datos: instancia.datosJson}
        });

        return instancia;
    },

        // Mueve la instancia por una transición y lo registra
    moverA: async function (instancia, transicion) {
        await InstanciaProceso.updateOne({ id: instancia.id, estado: 'en_curso' })
            .set({ nodoActual: transicion.destino });

        await HistorialEvento.create({
            tipoEvento: 'transicion',
            instancia: instancia.id,
            nodo: transicion.destino,
            detalleJson: {
                transicion: transicion.nombre,
                desde: transicion.origen,
                hacia: transicion.destino
            }
        });
    },

        // Avanza la instancia hasta que llegue a una Aprobación, a un Fin o a un error
    avanzar: async function (instanciaId) {
        const motor = module.exports;
        const MAX_PASOS = 50;   // protección extra contra bucles

        for (let paso = 0; paso < MAX_PASOS; paso++) {

            // 1. Leer siempre el estado fresco desde la base
            const instancia = await InstanciaProceso.findOne({ id: instanciaId });
            if (!instancia || instancia.estado !== 'en_curso') {
                return instancia;
            }

            const nodo = await Nodo.findOne({ id: instancia.nodoActual });
            if (!nodo) {
                await motor.marcarError(instancia, { id: instancia.nodoActual }, 'El nodo actual no existe');
                return InstanciaProceso.findOne({ id: instanciaId });
            }

            // 2. Fin: cerrar la instancia
            if (nodo.tipo === 'fin') {
                await motor.finalizar(instancia, nodo);
                return InstanciaProceso.findOne({ id: instanciaId });
            }

            // 3. Aprobación: detenerse; decide una persona (KAN-29)
            if (nodo.tipo === 'aprobacion') {
                await motor.crearTarea(instancia, nodo);
                return instancia;
            }

            // 4. Inicio o Condición: elegir la siguiente transición
            const salidas = await Transicion.find({ origen: nodo.id });
            let siguiente = null;

            if (nodo.tipo === 'inicio') {
                siguiente = salidas[0] || null;
            } else if (nodo.tipo === 'condicion') {
                siguiente = elegirTransicion(salidas, instancia.datosJson);
            }

            // 5. Sin ruta aplicable: error controlado (CP-12)
            if (!siguiente) {
                await motor.marcarError(
                    instancia,
                    nodo,
                    'No hay ninguna ruta aplicable desde "' + nodo.nombre + '"'
                );
                return InstanciaProceso.findOne({ id: instanciaId });
            }

            // 6. Moverse y repetir el ciclo desde el nuevo nodo
            await motor.moverA(instancia, siguiente);
        }

        // Si llega aquí, superó el máximo de pasos
        const instancia = await InstanciaProceso.findOne({ id: instanciaId });
        await motor.marcarError(instancia, { id: instancia.nodoActual }, 'Se superó el máximo de pasos permitido');
        return InstanciaProceso.findOne({ id: instanciaId });
    },

        // Crea la tarea de aprobación para el rol del nodo (solo una vez)
    crearTarea: async function (instancia, nodo) {

        // Si ya hay una tarea pendiente para esta instancia y este nodo, no duplicar
        const existente = await TareaAprobacion.findOne({
            instancia: instancia.id,
            nodo: nodo.id,
            estado: 'pendiente'
        });
        if (existente) {
            return existente;
        }

        const tarea = await TareaAprobacion.create({
            instancia: instancia.id,
            nodo: nodo.id,
            rolAsignado: nodo.configJson.rolId
        }).fetch();

        await HistorialEvento.create({
            tipoEvento: 'tarea_creada',
            instancia: instancia.id,
            nodo: nodo.id,
            detalleJson: {
                tareaId: tarea.id,
                rol: nodo.configJson.rolNombre
            }
        });

        return tarea;
    },

        // Un aprobador decide una tarea; la instancia continúa su camino
    resolverTarea: async function (tareaId, usuario, decision, comentario) {
        const motor = module.exports;

        // 1. Solo dos decisiones posibles
        if (decision !== 'aprobado' && decision !== 'rechazado') {
            throw crearError(400, 'La decisión debe ser aprobado o rechazado');
        }

        const tarea = await TareaAprobacion.findOne({ id: tareaId });
        if (!tarea) {
            throw crearError(404, 'La tarea no existe');
        }

        // 2. Solo un usuario con el rol asignado puede decidir
        if (String(tarea.rolAsignado) !== String(usuario.rol)) {
            throw crearError(403, 'Esta tarea no corresponde a tu rol');
        }

        // 2.1 Separación de funciones: nadie decide su propia solicitud
        const instanciaTarea = await InstanciaProceso.findOne({ id: tarea.instancia });
        if (instanciaTarea && String(instanciaTarea.solicitante) === String(usuario.id)) {
            throw crearError(403, 'No puedes aprobar ni rechazar tu propia solicitud');
        }
        // 3. Cerrar la tarea UNA sola vez (el filtro 'pendiente' evita la doble decisión)
        const cerrada = await TareaAprobacion.updateOne({ id: tarea.id, estado: 'pendiente' })
            .set({
                estado: 'resuelta',
                decision: decision,
                comentario: comentario ? String(comentario).slice(0, 500) : null,
                resueltoPor: usuario.id,
                resueltoEn: new Date()
            });

        if (!cerrada) {
            throw crearError(409, 'La tarea ya fue resuelta');
        }

        await HistorialEvento.create({
            tipoEvento: 'tarea_resuelta',
            instancia: tarea.instancia,
            nodo: tarea.nodo,
            actor: usuario.id,
            detalleJson: { decision: decision, comentario: cerrada.comentario }
        });

        // 4. Salir de la Aprobación por la transición que coincide con la decisión
        const instancia = await InstanciaProceso.findOne({ id: tarea.instancia });
        const salidas = await Transicion.find({ origen: tarea.nodo });
        const siguiente = elegirTransicion(salidas, { decision: decision });

        if (!siguiente) {
            await motor.marcarError(instancia, { id: tarea.nodo },
                'No hay salida para la decisión "' + decision + '"');
        } else {
            await motor.moverA(instancia, siguiente);
        }

        // 5. Seguir avanzando hasta otra Aprobación, un Fin o un error
        return motor.avanzar(instancia.id);
    },

    // Cierra la instancia al llegar a un nodo Fin
    finalizar: async function (instancia, nodoFin) {
        await InstanciaProceso.updateOne({ id: instancia.id, estado: 'en_curso' })
            .set({
                estado: 'finalizada',
                resultado: nodoFin.nombre,
                finalizadoEn: new Date()
            });

        await HistorialEvento.create({
            tipoEvento: 'instancia_finalizada',
            instancia: instancia.id,
            nodo: nodoFin.id,
            detalleJson: { resultado: nodoFin.nombre }
        });
    },

    // Detiene la instancia con un error controlado (no revienta el servidor)
    marcarError: async function (instancia, nodo, mensaje) {
        await InstanciaProceso.updateOne({ id: instancia.id, estado: 'en_curso' })
            .set({ estado: 'error', resultado: mensaje });

        await HistorialEvento.create({
            tipoEvento: 'error',
            instancia: instancia.id,
            nodo: nodo.id,
            detalleJson: { mensaje: mensaje }
        });
    }

};

function crearError(status, mensaje) {
    const error = new Error(mensaje);
    error.status = status;
    return error;   
}

function evaluarCondicion(condicion, datos) {
    if(!condicion || !condicion.campo) {
        return false;
    }

    const actual = (datos || {})[condicion.campo];
    if (actual === undefined || actual === null || actual === '') {
        return false;
    }

    let a = actual;
    let b = condicion.valor;

    const ambosNumeros = b !== '' && b !== null && b !== undefined &&
        !isNaN(Number(a)) && !isNaN(Number(b));

    if (ambosNumeros) {
        a = Number(a);
        b = Number(b);
    } else {
        a = String(a).trim();
        b = String(b).trim();
    }

    switch (condicion.operador) {
        case '>':  return a > b;
        case '>=': return a >= b;
        case '<':  return a < b;
        case '<=': return a <= b;
        case '==': return a === b;
        case '!=': return a !== b;
        default:   return false;
    }
}

function elegirTransicion(salidas, datos) {
    const conRegla = salidas
        .filter(t => !t.esDefault)
        .sort((x, y) => (x.prioridad - y.prioridad) || (x.id - y.id));

    for (const t of conRegla) {
        if (evaluarCondicion(t.condicionJson, datos)) {
            return t;
        }
    }

    return salidas.find(t => t.esDefault) || null;
}