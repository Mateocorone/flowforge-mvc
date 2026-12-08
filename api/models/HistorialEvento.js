/**
 * HistorialEvento.js
 * Bitácora de lo que ocurre en cada instancia.
 */

module.exports = {

  attributes: {

    tipoEvento: {
      type: 'string',
      required: true,
      isIn: [
        'instancia_iniciada',   // el solicitante envió la solicitud
        'transicion',           // el motor pasó de un nodo a otro
        'tarea_creada',         // se generó una aprobación pendiente
        'tarea_resuelta',       // alguien aprobó o rechazó
        'instancia_finalizada', // llegó a un nodo Fin
        'error'                 // el motor no pudo continuar
      ]
    },

    // Datos extra del evento (ej. { "decision": "aprobado", "comentario": "OK" })
    detalleJson: {
      type: 'json',
      defaultsTo: {}
    },

    // Relaciones
    instancia: {
      model: 'instanciaproceso',
      required: true
    },

    // Nodo donde ocurrió el evento
    nodo: {
      model: 'nodo'
    },

    // Quién lo provocó; vacío si fue el motor automáticamente
    actor: {
      model: 'usuario'
    }

  }

};