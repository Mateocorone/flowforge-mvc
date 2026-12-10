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