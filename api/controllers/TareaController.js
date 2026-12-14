module.exports = {

  // Bandeja: tareas pendientes del rol del usuario conectado
  bandeja: async function (req, res) {
    try {
      // 1. Solo las tareas pendientes de MI rol
      const todas = await TareaAprobacion.find({
        rolAsignado: req.usuario.rol,
        estado: 'pendiente'
      })
        .populate('instancia')
        .populate('nodo')
        .sort('createdAt ASC');
      // Sin las tareas de mis propias solicitudes (no me apruebo a mí mismo)
      const tareas = todas.filter(t =>
        String(t.instancia.solicitante) !== String(req.usuario.id));

      // 2. Nombres de los solicitantes, en una sola consulta
      const ids = tareas.map(t => t.instancia.solicitante);
      const usuarios = await Usuario.find({ id: ids });
      const nombres = {};
      usuarios.forEach(u => { nombres[u.id] = u.nombre; });

      const rol = await Rol.findOne({ id: req.usuario.rol });

      return res.view('tareas/bandeja', {
        layout: false,
        tareas,
        nombres,
        rol,
        _csrf: req.csrfToken()
      });

    } catch (error) {
      sails.log.error('Error al cargar la bandeja:', error);
      return res.serverError();
    }
  },

    // El aprobador decide una tarea de su rol
  decidir: async function (req, res) {
    try {
      const instancia = await MotorFlujoService.resolverTarea(
        req.param('id'),
        req.usuario,
        req.body.decision,
        req.body.comentario
      );

      const nodo = await Nodo.findOne({ id: instancia.nodoActual });

      return res.json({
        mensaje: 'Decisión registrada',
        instanciaId: instancia.id,
        estado: instancia.estado,
        nodoActual: nodo ? nodo.nombre : null,
        resultado: instancia.resultado
      });

    } catch (error) {
      // Errores controlados del motor: 400, 403, 404, 409
      if (error.status) {
        return res.status(error.status).json({ error: error.message });
      }
      sails.log.error('Error al decidir tarea:', error);
      return res.status(500).json({ error: 'No se pudo registrar la decisión' });
    }
  }

};