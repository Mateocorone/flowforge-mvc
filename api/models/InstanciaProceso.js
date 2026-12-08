module.exports = {

    attributes: {
        estado: {
            type: 'string',
            isIn: ['en_curso', 'finalizada', 'error'],
            defaultsTo: 'en_curso'
        },

        resultado: {
            type: 'string',
            allowNull: true
        },

        datosJson: {
            type: 'json',
            defaultsTo: {}
        },

        finalizadoEn: {
            type: 'ref',
            columnType: 'timestamp'
        },

        version: {
            model: 'versionproceso',
            required: true
        },

        solicitante: {
            model: 'usuario',
            required: true
        },

        nodoActual: {
            model: 'nodo'
        },

         // Relaciones al revés (no crean columnas)
        tareas: {
            collection: 'tareaaprobacion',
            via: 'instancia'
        },

        eventos: {
            collection: 'historialevento',
            via: 'instancia'
        }
    }

};