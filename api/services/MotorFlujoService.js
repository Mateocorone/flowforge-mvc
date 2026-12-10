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