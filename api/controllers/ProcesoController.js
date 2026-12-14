/**
 * ProcesoController
 *
 * @description :: Server-side actions for handling incoming requests.
 * @help        :: See https://sailsjs.com/docs/concepts/actions
 */

module.exports = {
  
  // Mostrar administración de procesos
  index: async function (req, res) {
    try {
      const procesos = await Proceso.find()
        .populate('creador')
        .populate('versiones')
        .sort('id ASC');

      const usuarios = await Usuario.find()
        .sort('nombre ASC');

      return res.view('admin/procesos', {
        layout: false,
        procesos,
        usuarios,
        _csrf: req.csrfToken()
      });

    } catch (error) {
      sails.log.error(error);
      return res.serverError();
    }
  },

  // Registrar un nuevo proceso
  crear: async function (req, res) {
    try {
      const { nombre, descripcion, creador } = req.body;

      // Validar datos obligatorios en Back-End
      if (
        typeof nombre !== 'string' ||
        !nombre.trim() ||
        nombre.trim().length > 100 ||
        !creador
      ) {
        return res.badRequest({
          error: 'Nombre y creador válidos son obligatorios'
        });
      }

      // Verificar que el usuario seleccionado exista
      const usuario = await Usuario.findOne({
        id: creador
      });

      if (!usuario) {
        return res.badRequest({
          error: 'El usuario seleccionado no existe'
        });
      }

      const proceso = await Proceso.create({
        nombre: nombre.trim(),
        descripcion:
          typeof descripcion === 'string'
            ? descripcion.trim()
            : '',
        creador: usuario.id
      }).fetch();

      // Todo proceso nace con su versión 1 en borrador, lista para diseñar
      const version = await VersionProceso.create({
        proceso: proceso.id,
        numero: 1,
        estado: 'borrador'
      }).fetch();

      return res.status(201).json({
        mensaje: 'Proceso registrado con su versión 1 en borrador',
        proceso,
        versionId: version.id
      });

    } catch (error) {
      sails.log.error('Error al crear proceso:', error);

      return res.serverError({
        error: 'No se pudo crear el proceso'
      });
    }
  },

  // Editar nombre y descripción (solo si no tiene versiones publicadas)
  editar: async function (req, res) {
    try {
      const proceso = await buscarProceso(req.param('id'));
      if (!proceso) {
        return res.status(404).json({ error: 'El proceso no existe' });
      }

      const { nombre, descripcion } = req.body;
      if (typeof nombre !== 'string' || !nombre.trim() || nombre.trim().length > 100) {
        return res.badRequest({
          error: 'El nombre del proceso es obligatorio (máximo 100 caracteres)'
        });
      }

      if (await tieneVersionPublicada(proceso.id)) {
        return res.status(409).json({
          error: 'No se puede editar: el proceso tiene versiones publicadas'
        });
      }

      const actualizado = await Proceso.updateOne({ id: proceso.id }).set({
        nombre: nombre.trim(),
        descripcion: typeof descripcion === 'string' ? descripcion.trim() : ''
      });

      return res.json({
        mensaje: 'Proceso actualizado correctamente',
        proceso: actualizado
      });
    } catch (error) {
      sails.log.error('Error al editar proceso:', error);
      return res.status(500).json({ error: 'No se pudo editar el proceso' });
    }
  },

  // Eliminar el proceso con sus versiones en borrador, nodos y transiciones
  eliminar: async function (req, res) {
    try {
      const proceso = await buscarProceso(req.param('id'));
      if (!proceso) {
        return res.status(404).json({ error: 'El proceso no existe' });
      }

      // Una versión publicada puede tener solicitudes e historial: no se borra
      if (await tieneVersionPublicada(proceso.id)) {
        return res.status(409).json({
          error: 'No se puede eliminar: el proceso tiene versiones publicadas'
        });
      }

      const versiones = await VersionProceso.find({ proceso: proceso.id });
      const ids = versiones.map(v => v.id);
      if (ids.length) {
        await Transicion.destroy({ version: ids });
        await Nodo.destroy({ version: ids });
        await VersionProceso.destroy({ id: ids });
      }
      await Proceso.destroyOne({ id: proceso.id });

      return res.json({ mensaje: 'Proceso "' + proceso.nombre + '" eliminado' });
    } catch (error) {
      sails.log.error('Error al eliminar proceso:', error);
      return res.status(500).json({ error: 'No se pudo eliminar el proceso' });
    }
  }
};

// Busca un proceso por id; devuelve null si el id no es válido
async function buscarProceso(id) {
  const numero = Number(id);
  if (!Number.isSafeInteger(numero) || numero < 1) {
    return null;
  }
  return Proceso.findOne({ id: numero });
}

async function tieneVersionPublicada(procesoId) {
  const publicada = await VersionProceso.findOne({ proceso: procesoId, estado: 'publicada' });
  return !!publicada;
}
