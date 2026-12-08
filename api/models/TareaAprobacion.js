module.exports = {
    attributes: {
        estado: {
            type: 'string',
            isIn: ['pendiente', 'resuelta'],
            defaultsTo: 'pendiente'
        },

        decision: {
            type: 'string',
            isIn: ['aprobado', 'rechazado'],
            allowNull: true
        },

        comentario: {
            type: 'string',
            allowNull: true,
            maxLength: 500
        },

        resueltoEn: {
            type: 'ref',
            columnType: 'timestamp'
        },

        instancia: {
            model: 'instanciaproceso',
            required: true
        },

        nodo: {
            model: 'nodo',
            required: true
        },

        rolAsignado: {
            model: 'rol',
            required: true
        },

        resueltoPor: {
            model: 'usuario'
        }
    }
};