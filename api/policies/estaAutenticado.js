module.exports = async function (req, res, proceed) {
    if(!req.session || !req.session.usuarioId) {
        if (req.method === 'GET') {
            return res.redirect('/login');
        }
        return res.status(401).json({ error: 'Debes iniciar sesion'});
    }
    try {
        const usuario = await Usuario.findOne({ id: req.session.usuarioId });

        if (!usuario) {
            return res.status(401).json({ error: 'Sesion no valida'});
        }

        req.usuario = usuario;
        return proceed();
    } catch (error) {
        sails.log.error('Error de autenticacion:', error);
        return res.status(500).json({ error: 'No se pudo verificar la sesion'});
    }
};