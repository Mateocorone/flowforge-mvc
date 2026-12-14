/**
 * Route Mappings
 * (sails.config.routes)
 *
 * Your routes tell Sails what to do each time it receives a request.
 *
 * For more information on configuring custom routes, check out:
 * https://sailsjs.com/anatomy/config/routes-js
 */

module.exports.routes = {

  /***************************************************************************
  *                                                                          *
  * Make the view located at `views/homepage.ejs` your home page.            *
  *                                                                          *
  * (Alternatively, remove this and add an `index.html` file in your         *
  * `assets` directory)                                                      *
  *                                                                          *
  ***************************************************************************/
  'GET /admin/usuarios': 'UsuarioController.index',
  'POST /admin/usuarios': 'UsuarioController.crear',

  'GET /admin/procesos': 'ProcesoController.index',
  'POST /admin/procesos': 'ProcesoController.crear',
  'POST /admin/procesos/:id/editar': 'ProcesoController.editar',
  'POST /admin/procesos/:id/eliminar': 'ProcesoController.eliminar',

  'GET /admin/versiones': 'VersionProcesoController.index',
  'POST /admin/versiones': 'VersionProcesoController.crear',
  'POST /admin/versiones/:id/publicar': 'VersionProcesoController.publicar',
  'GET /admin/versiones/:id/disenar': 'VersionProcesoController.disenar',

  'GET /admin/nodos': 'NodoController.index',
  'POST /admin/nodos': 'NodoController.crear',

  'GET /admin/transiciones': 'TransicionController.index',
  'POST /admin/transiciones': 'TransicionController.crear',
  'POST /admin/nodos/:id/eliminar': 'NodoController.eliminar',
  'POST /admin/transiciones/:id/eliminar': 'TransicionController.eliminar',
  
  'POST /solicitudes': 'InstanciaController.crear',
  'GET /solicitudes/nueva': 'InstanciaController.nueva',
  'GET /solicitudes': 'InstanciaController.lista',
  'GET /solicitudes/:id': 'InstanciaController.detalle',

  'GET /tareas': 'TareaController.bandeja',
  'POST /tareas/:id/decidir': 'TareaController.decidir',

  'GET /login': 'AuthController.login',
  'POST /login': 'AuthController.ingresar',
  'POST /logout': 'AuthController.salir',


  'GET /csrfToken': {
  action: 'security/grant-csrf-token'
  },

  'GET /': 'AuthController.login',

  /***************************************************************************
  *                                                                          *
  * More custom routes here...                                               *
  * (See https://sailsjs.com/config/routes for examples.)                    *
  *                                                                          *
  * If a request to a URL doesn't match any of the routes in this file, it   *
  * is matched against "shadow routes" (e.g. blueprint routes).  If it does  *
  * not match any of those, it is matched against static assets.             *
  *                                                                          *
  ***************************************************************************/


};
