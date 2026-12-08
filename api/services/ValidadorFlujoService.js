module.exports = {

    validarVersion: async function (versionId) {
        const errores = [];

        const nodos = await Nodo.find({ version: versionId });
        const transiciones = await Transicion.find({version: versionId});

        const inicios = nodos.filter(n => n.tipo === 'inicio');
        const fines = nodos.filter(n => n.tipo === 'fin');

        //regla 1:exactamente un inicio
        if (inicios.length !== 1) {
            errores.push('Debe existir exactamente un nodo Inicio');
        }

        //regla 2: al menos un fin
        if (fines.length < 1) {
            errores.push('Debe existir al menos un nodo Fin');
        }

        //indice de busqueda de nodos por Id
        const nodosPorId = {}
        nodos.forEach(n => {
            nodosPorId[String(n.id)] = n;
        });

        //regla 3: cada transicion deben apuntar a un nodo de esa version

        transiciones.forEach(t=>{
            if (!nodosPorId[String(t.origen)] || !nodosPorId[String(t.destino)]) {
                errores.push('La transicion "' + t.nombre + '" apunta a un nodo inexistente');
            }
        });

        //lista de salidad de cada nodo
        const salidas = {};
        nodos.forEach(n=> {
            salidas[String(n.id)] = [];
        });
        transiciones.forEach(t => {
            if (salidas[String(t.origen)]) {
                salidas[String(t.origen)].push(t);
            }
        });
        
        //regla 4: revisar el nodo segun su tipo

        nodos.forEach(n => {
            const s = salidas[String(n.id)];

            // El Inicio tiene una sola salida
            if (n.tipo === 'inicio' && s.length !== 1) {
                errores.push('El Inicio "' + n.nombre + '" debe tener exactamente una salida');
            }

            // La Condición necesita al menos 2 caminos
            if (n.tipo === 'condicion') {
                if (s.length < 2) {
                    errores.push('La Condición "' + n.nombre + '" necesita al menos dos salidas');
                }

                // Las salidas que no son default deben tener regla
                s.filter(t => !t.esDefault).forEach(t => {
                    if (!t.condicionJson || !t.condicionJson.campo) {
                        errores.push('La salida "' + t.nombre + '" de "' + n.nombre + '" no tiene condición');
                    }
                });
            }

            // La Aprobación necesita rol y salidas aprobado / rechazado
            if (n.tipo === 'aprobacion') {
                if (!n.configJson || !n.configJson.rolId) {
                    errores.push('La Aprobación "' + n.nombre + '" no tiene rol asignado');
                }

                const tieneDecision = valor => s.some(t =>
                    t.condicionJson &&
                    t.condicionJson.campo === 'decision' &&
                    t.condicionJson.operador === '==' &&
                    t.condicionJson.valor === valor
                );

                if (!tieneDecision('aprobado')) {
                    errores.push('La Aprobación "' + n.nombre + '" necesita una salida decision == aprobado');
                }
                if (!tieneDecision('rechazado')) {
                    errores.push('La Aprobación "' + n.nombre + '" necesita una salida decision == rechazado');
                }
            }
        });

                    // Regla 5: sin ciclos y todos los nodos alcanzables desde el Inicio
        if (inicios.length === 1) {
            const estado = {};   // 1 = visitando, 2 = terminado
            let hayCiclo = false;

            const visitar = function (id) {
                if (estado[id] === 1) {
                    hayCiclo = true;   // volvimos a un nodo del camino actual
                    return;
                }
                if (estado[id] === 2) {
                    return;            // ya revisado antes, no repetir
                }

                estado[id] = 1;
                (salidas[id] || []).forEach(t => visitar(String(t.destino)));
                estado[id] = 2;
            };

            visitar(String(inicios[0].id));

            if (hayCiclo) {
                errores.push('El flujo tiene un ciclo; esta versión solo admite flujos sin bucles');
            }

            nodos.forEach(n => {
                if (!estado[String(n.id)]) {
                    errores.push('El nodo "' + n.nombre + '" no es alcanzable desde el Inicio');
                }
            });
        }


        return {valido: errores.length === 0, errores};
    }
};