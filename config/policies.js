/**
 * Policy Mappings
 * (sails.config.policies)
 *
 * Policies are simple functions which run **before** your actions.
 *
 * For more information on configuring policies, check out:
 * https://sailsjs.com/docs/concepts/policies
 */

module.exports.policies = {

  '*': true,

  // Administración de usuarios
  'usuario/index': 'esAdministrador',
  'usuario/crear': 'esAdministrador',

  // Administración de procesos
  'proceso/index': 'esAdministrador',
  'proceso/crear': 'esAdministrador',
  'proceso/editar': 'esAdministrador',
  'proceso/eliminar': 'esAdministrador',

  // Administración de versiones
  'versionproceso/index': 'esAdministrador',
  'versionproceso/crear': 'esAdministrador',
  'versionproceso/publicar': 'esAdministrador',
  'versionproceso/disenar': 'esAdministrador',

  // Administración de nodos
  'nodo/index': 'esAdministrador',
  'nodo/crear': 'esAdministrador',
  'nodo/eliminar': 'esAdministrador',
  'transicion/eliminar': 'esAdministrador',
  
  // Administración de transiciones
  'transicion/index': 'esAdministrador',
  'transicion/crear': 'esAdministrador',

  // Solicitudes (cualquier usuario con sesión)
  'instancia/crear': 'estaAutenticado',
  'instancia/nueva': 'estaAutenticado',
  'instancia/lista': 'estaAutenticado',
  'instancia/detalle': 'estaAutenticado',

  // Tareas (cualquier usuario con sesión)
  'tarea/bandeja': 'estaAutenticado',
  'tarea/decidir': 'estaAutenticado',
};
