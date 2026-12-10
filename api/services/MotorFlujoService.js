module.exports = {
    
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