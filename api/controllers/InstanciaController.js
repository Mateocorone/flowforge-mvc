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

            return res.status(201).json({
                mensaje: 'Solicitud creada',
                instanciaId: instancia.id
            });
            
        }catch (error) {

            if (error.status) {
                return res.status(error.status).json({ error: error.message});
            }
            sails.log.error('Error al crear solicitud:', error);
                return res.status(500).json({ error: 'No se pudo crear la solicitud'});
        }
    }
};