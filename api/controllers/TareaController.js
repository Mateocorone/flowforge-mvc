module.exports = {

  // Bandeja: tareas pendientes del rol del usuario conectado
  bandeja: async function (req, res) {
    try {
      // 1. Solo las tareas pendientes de MI rol
      const tareas = await TareaAprobacion.find({
        rolAsignado: req.usuario.rol,
        estado: 'pendiente'
      })
        .populate('instancia')
        .populate('nodo')
        .sort('createdAt ASC');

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
  }

};