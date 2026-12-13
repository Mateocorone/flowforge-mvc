module.exports = {

    crear: async function (req, res) {
        try {
         
            const {versionId, _csrf, ...campos } = req.body;
            if (!versionId) {
                return res.status(400).json({ error: 'Debes elegir un proceso' });
            }

            const datos = {};
            Object.keys(campos).forEach(clave => {
                const valor = campos[clave];
                const numero = Number(valor);
                datos[clave] = (valor !== '' && !isNaN(numero)) ? numero : valor;
            });

                 const instancia = await MotorFlujoService.iniciarInstancia(
                    versionId,
                    req.usuario.id,
                    datos
                );

                // El motor la hace avanzar hasta donde pueda (Aprobación, Fin o error)
                const actual = await MotorFlujoService.avanzar(instancia.id);
                const nodo = await Nodo.findOne({ id: actual.nodoActual });

                return res.status(201).json({
                    mensaje: 'Solicitud creada',
                    instanciaId: actual.id,
                    estado: actual.estado,
                    nodoActual: nodo ? nodo.nombre : null,
                    resultado: actual.resultado
                });
            
        }catch (error) {

            if (error.status) {
                return res.status(error.status).json({ error: error.message});
            }
            sails.log.error('Error al crear solicitud:', error);
                return res.status(500).json({ error: 'No se pudo crear la solicitud'});
        }
    },

    nueva: async function (req, res) {
        try {

            const versiones = await VersionProceso.find({ estado: 'publicada'})
                .populate('proceso')
                .sort('createdAt DESC');
            
                const ids = versiones.map(v => v.id);
                const transiciones =await Transicion.find({ version: ids });

                versiones.forEach( v => {
                    const campos = new Set();

                    transiciones
                        .filter(t => String(t.version) === String(v.id))
                        .forEach(t => {
                            const c = t.condicionJson;

                            if (c && c.campo && c.campo !== 'decision'){
                                campos.add(c.campo);
                            }
                        });
                    v.campos = Array.from(campos);
                });

                return res.view('solicitudes/nueva', {
                    layout: false,
                    versiones,
                    _csrf: req.csrfToken()
                });

        } catch (error) {
            sails.log.error('Error al cargar nueva solicitud:', error);
            return res.serverError();
        }
    },

    lista: async function (req, res) {
        try{
            const rol = await Rol.findOne({ id: req.usuario.rol });
            const esAdmin = !!rol && rol.nombre === 'Administrador';

            const filtro = esAdmin ? {} : { solicitante: req.usuario.id };

            const instancias = await InstanciaProceso.find(filtro)
                .populate('version')
                .populate('nodoActual')
                .sort('createdAt DESC');

            const procesoIds = instancias.map( i => i.version.proceso);
            const procesos = await Proceso.find ({ id:procesoIds });
            const nombreProceso = {};
            procesos.forEach(p => { nombreProceso[p.id] = p.nombre;});

            const usuarioIds = instancias.map( i => i.solicitante);
            const usuarios = await Usuario.find ({ id:usuarioIds });
            const nombreUsuario = {};
            usuarios.forEach(u => { nombreUsuario[u.id] = u.nombre;});

            return res.view('solicitudes/lista', {
                layout: false,
                instancias,
                nombreProceso,
                nombreUsuario,
                esAdmin,
                _csrf: req.csrfToken()
            });
        } catch (error) {
            sails.log.error('Error al cargar lista de solicitudes:', error);
            return res.serverError();
        }
    },

    detalle: async function (req, res) {
        try {
            const id = Number(req.param('id'));
            if (!Number.isInteger(id)) {
                return res.notFound();
            }

            const instancia = await InstanciaProceso.findOne({ id: id})
                .populate('version')
                .populate('nodoActual');

            if (!instancia) {
                return res.notFound();
            }

            const rol = await Rol.findOne({ id: req.usuario.rol});
            const esAdmin = !!rol && rol.nombre === 'Administrador';
            const esDueno = String(instancia.solicitante) === String(req.usuario.id);

            if (!esAdmin && !esDueno) {
                return res.forbidden();
            }

            const proceso = await Proceso.findOne({ id: instancia.version.proceso });
            const solicitante = await Usuario.findOne({ id: instancia.solicitante });

            const eventos = await HistorialEvento.find({ instancia: instancia.id })
                .populate('nodo')
                .populate('actor')
                .sort([{ createdAt: 'ASC'}, { id: 'ASC' }]);

            return res.view('solicitudes/detalle', {
                layout: false,
                instancia,
                proceso,
                solicitante,
                eventos,
                esAdmin,
                _csrf: req.csrfToken()
            });

        } catch (error) {
            sails.log.error('Error al cargar detalle de solicitud:', error);
            return res.serverError();
        }
    }
};