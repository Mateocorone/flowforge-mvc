/**
 * VersionProcesoController
 *
 * @description :: Server-side actions for handling incoming requests.
 * @help        :: See https://sailsjs.com/docs/concepts/actions
 */

module.exports = {

  // Mostrar versiones y procesos disponibles
  index: async function (req, res) {
    try {
      const versiones = await VersionProceso.find()
        .populate('proceso')
        .sort('createdAt DESC');

      const procesos = await Proceso.find()
        .sort('nombre ASC');

      return res.view('admin/versiones', {
        layout: false,
        versiones,
        procesos,
        _csrf: req.csrfToken()
      });

    } catch (error) {
      sails.log.error(error);
      return res.serverError();
    }
  },

    // Pantalla única para diseñar una versión: nodos + transiciones
  disenar: async function (req, res) {
    try {
      // 1. La versión viene en la URL
      const version = await VersionProceso.findOne({ id: req.param('id') })
        .populate('proceso');

      if (!version) {
        return res.notFound();
      }

      // 2. Solo lo de esta versión
      const nodos = await Nodo.find({ version: version.id }).sort('id ASC');

      const transiciones = await Transicion.find({ version: version.id })
        .populate('origen')
        .populate('destino')
        .sort('id ASC');

      const roles = await Rol.find().sort('nombre ASC');

      // 3. Campos ya usados en condiciones, para sugerirlos en el combo
      const campos = [...new Set(
        transiciones
          .map(t => t.condicionJson && t.condicionJson.campo)
          .filter(c => c && c !== 'decision')
      )];

      return res.view('admin/disenador', {
        layout: false,
        version,
        nodos,
        transiciones,
        roles,
        campos,
        _csrf: req.csrfToken()
      });

    } catch (error) {
      sails.log.error('Error al cargar diseñador:', error);
      return res.serverError();
    }
  },

  // Crear una versión en estado borrador
  crear: async function (req, res) {
    try {
      const { numero, proceso } = req.body;

      const numeroVersion = Number(numero);

      // Validación en el Back-End
      if (
        !Number.isSafeInteger(numeroVersion) ||
        numeroVersion < 1 ||
        !proceso
      ) {
        return res.badRequest({
          error: 'Número de versión o proceso inválido'
        });
      }

      // Comprobar que el proceso existe
      const procesoExistente = await Proceso.findOne({
        id: proceso
      });

      if (!procesoExistente) {
        return res.badRequest({
          error: 'El proceso seleccionado no existe'
        });
      }

      // Evitar duplicar el número dentro del mismo proceso
      const duplicada = await VersionProceso.findOne({
        proceso: procesoExistente.id,
        numero: numeroVersion
      });

      if (duplicada) {
        return res.status(409).json({
          error: 'Esta versión ya existe para el proceso'
        });
      }

      const version = await VersionProceso.create({
        numero: numeroVersion,
        proceso: procesoExistente.id,
        estado: 'borrador'
      }).fetch();

      return res.status(201).json({
        mensaje: 'Versión creada correctamente',
        version
      });

    } catch (error) {
      sails.log.error('Error creando versión:', error);

      return res.serverError({
        error: 'No se pudo crear la versión'
      });
    }
  },

   // Validar y publicar una versión
  publicar: async function (req, res) {
    try {
      // 1. Buscar la versión que viene en la URL
      const version = await VersionProceso.findOne({ id: req.param('id') });

      if (!version) {
        return res.status(404).json({ error: 'La versión no existe' });
      }

      // 2. Solo se publica una versión en borrador
      if (version.estado !== 'borrador') {
        return res.status(409).json({ error: 'La versión ya está publicada' });
      }

      // 3. Validar el grafo con el servicio
      const resultado = await ValidadorFlujoService.validarVersion(version.id);

      if (!resultado.valido) {
        return res.status(422).json({
          error: 'La versión no cumple las reglas del flujo',
          detalles: resultado.errores
        });
      }

      // 4. Publicar solo si sigue en borrador
      const actualizadas = await VersionProceso.update({
        id: version.id,
        estado: 'borrador'
      }).set({
        estado: 'publicada',
        fechaPublicacion: new Date()
      }).fetch();

      if (actualizadas.length === 0) {
        return res.status(409).json({ error: 'La versión ya fue publicada' });
      }

      return res.json({
        mensaje: 'Versión publicada correctamente',
        version: actualizadas[0]
      });

    } catch (error) {
      sails.log.error('Error al publicar versión:', error);
      return res.status(500).json({ error: 'No se pudo publicar la versión' });
    }
  }

};

