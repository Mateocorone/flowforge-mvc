/**
 * Pruebas automatizadas de FlowForge: casos CP-01 a CP-12 (y CP-13).
 *
 * Levanta Sails con una base en memoria (sails-disk inMemoryOnly), así que
 * no toca .tmp/localDiskDb ni la base de producción.
 *
 * Ejecutar:  npm run custom-tests     (o: node --test test/)
 */
const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcrypt');
const Sails = require('sails').constructor;

const PUERTO = 1397;
const BASE = 'http://127.0.0.1:' + PUERTO;
const CLAVE = 'Clave12345*';
const app = new Sails();
const u = {};     // usuarios de prueba
const r = {};     // roles

// ---------- Cliente HTTP con su propia sesión ----------
function cliente() {
  let cookie = '';
  const llamar = async function (metodo, ruta, cuerpo) {
    const csrf = metodo === 'GET' ? null : (await llamar('GET', '/csrfToken')).json._csrf;
    const res = await fetch(BASE + ruta, {
      method: metodo,
      redirect: 'manual',
      headers: Object.assign(
        { 'Content-Type': 'application/json', cookie: cookie },
        csrf ? { 'X-CSRF-Token': csrf } : {}
      ),
      body: cuerpo ? JSON.stringify(cuerpo) : undefined
    });
    const sc = res.headers.get('set-cookie');
    if (sc) { cookie = sc.split(';')[0]; }
    const texto = await res.text();
    let json = null;
    try { json = JSON.parse(texto); } catch (unusedErr) { /* vista HTML */ }
    return { status: res.status, json: json, location: res.headers.get('location') };
  };
  return {
    get: function (ruta) { return llamar('GET', ruta); },
    post: function (ruta, cuerpo) { return llamar('POST', ruta, cuerpo); },
    login: async function (email) {
      const res = await llamar('POST', '/login', { email: email, password: CLAVE });
      assert.equal(res.status, 200, 'login de ' + email);
    }
  };
}

// ---------- Flujo de compras de la demo, creado como datos ----------
async function crearFlujoCompras(opciones) {
  const o = opciones || {};
  const proceso = await Proceso.create({ nombre: 'Compras', creador: u.admin.id }).fetch();
  const version = await VersionProceso.create({ proceso: proceso.id, numero: 1 }).fetch();
  const nodo = function (nombre, tipo, configJson) {
    return Nodo.create({ version: version.id, nombre: nombre, tipo: tipo, configJson: configJson || {} }).fetch();
  };
  const inicio = await nodo('Inicio', 'inicio');
  const cond = await nodo('¿Monto alto?', 'condicion');
  const sup = await nodo('Aprobación supervisión', 'aprobacion', { rolId: r.Supervisor.id, rolNombre: 'Supervisor' });
  const ger = await nodo('Aprobación gerencia', 'aprobacion', { rolId: r.Gerente.id, rolNombre: 'Gerente' });
  const ok = o.sinFin ? null : await nodo('Aprobada', 'fin');
  const no = o.sinFin ? null : await nodo('Rechazada', 'fin');
  const t = function (nombre, origen, destino, extra) {
    return Transicion.create(Object.assign(
      { version: version.id, nombre: nombre, origen: origen, destino: destino }, extra || {})).fetch();
  };
  const decision = function (valor) {
    return { condicionJson: { campo: 'decision', operador: '==', valor: valor } };
  };
  await t('Iniciar', inicio.id, cond.id);
  await t('Monto > 1000', cond.id, ger.id, { condicionJson: { campo: 'monto', operador: '>', valor: 1000 }, prioridad: 1 });
  if (!o.sinDefault) { await t('Por defecto', cond.id, sup.id, { esDefault: true }); }
  if (!o.sinFin) {
    await t('Sup aprueba', sup.id, ok.id, decision('aprobado'));
    await t('Sup rechaza', sup.id, no.id, decision('rechazado'));
    await t('Ger aprueba', ger.id, ok.id, decision('aprobado'));
    await t('Ger rechaza', ger.id, no.id, decision('rechazado'));
  }
  return { proceso, version, inicio, cond, sup, ger, ok, no };
}

async function publicar(versionId) {
  await VersionProceso.updateOne({ id: versionId }).set({ estado: 'publicada', fechaPublicacion: new Date() });
}

async function solicitar(versionId, solicitanteId, datos) {
  const instancia = await MotorFlujoService.iniciarInstancia(versionId, solicitanteId, datos);
  return MotorFlujoService.avanzar(instancia.id);
}

// ---------- Arranque y cierre ----------
before(async () => {
  await new Promise(((resolver, rechazar) => {
    app.lift({
      port: PUERTO,
      log: { level: 'error' },
      hooks: { grunt: false },
      datastores: { default: { adapter: 'sails-disk', inMemoryOnly: true } },
      models: { migrate: 'drop' },
      custom: { adminEmail: 'admin@test.com', adminPassword: CLAVE }
    }, (err) => { return err ? rechazar(err) : resolver(); });
  }));
  (await Rol.find()).forEach((rol) => { r[rol.nombre] = rol; });
  u.admin = await Usuario.findOne({ email: 'admin@test.com' });
  const hash = await bcrypt.hash(CLAVE, 4);
  for (const [clave, rol] of [['solicitante', 'Solicitante'], ['supervisor', 'Supervisor'], ['supervisor2', 'Supervisor'], ['gerente', 'Gerente']]) {
    u[clave] = await Usuario.create({ nombre: clave, email: clave + '@test.com', passwordHash: hash, rol: r[rol].id }).fetch();
  }
});

after(() => {
  return new Promise(((resolver) => { app.lower(resolver); }));
});

// ---------- Seguridad (RF-01) ----------
test('CP-01 Usuario anónimo que entra a /admin es redirigido al login', async () => {
  const res = await cliente().get('/admin/procesos');
  assert.equal(res.status, 302);
  assert.match(res.location, /\/login/);
});

test('CP-02 Usuario sin rol Administrador recibe 403 en administración', async () => {
  const c = cliente();
  await c.login('solicitante@test.com');
  const res = await c.post('/admin/usuarios', { nombre: 'X', email: 'x@test.com', password: CLAVE, rol: r.Solicitante.id });
  assert.equal(res.status, 403);
  assert.equal(await Usuario.count({ email: 'x@test.com' }), 0);
});

test('CP-03 Registro con email inválido: 400 y no se guarda', async () => {
  const c = cliente();
  await c.login('admin@test.com');
  const res = await c.post('/admin/usuarios', { nombre: 'Mal', email: 'no-es-correo', password: CLAVE, rol: r.Solicitante.id });
  assert.equal(res.status, 400);
  assert.match(res.json.error, /correo/i);
  assert.equal(await Usuario.count({ nombre: 'Mal' }), 0);
});

// ---------- Validación y publicación (RF-04) ----------
test('CP-04 Publicar un flujo sin Fin es rechazado con el motivo', async () => {
  const f = await crearFlujoCompras({ sinFin: true });
  const c = cliente();
  await c.login('admin@test.com');
  const res = await c.post('/admin/versiones/' + f.version.id + '/publicar');
  assert.equal(res.status, 422);
  assert.ok(res.json.detalles.includes('Debe existir al menos un nodo Fin'));
  assert.equal((await VersionProceso.findOne({ id: f.version.id })).estado, 'borrador');
});

test('CP-05 Transición hacia un nodo inexistente impide publicar', async () => {
  const f = await crearFlujoCompras();
  await Transicion.create({ version: f.version.id, nombre: 'Rota', origen: f.inicio.id, destino: 99999 });
  const resultado = await ValidadorFlujoService.validarVersion(f.version.id);
  assert.equal(resultado.valido, false);
  assert.ok(resultado.errores.some((e) => { return e.includes('nodo inexistente'); }));
});

// ---------- Motor (RF-05, RF-06, RF-07) ----------
test('CP-06 Compra de USD 1500 genera tarea para Gerente', async () => {
  const f = await crearFlujoCompras();
  await publicar(f.version.id);
  const inst = await solicitar(f.version.id, u.solicitante.id, { monto: 1500 });
  assert.equal(inst.nodoActual, f.ger.id);
  const tarea = await TareaAprobacion.findOne({ instancia: inst.id });
  assert.equal(tarea.rolAsignado, r.Gerente.id);
  assert.equal(tarea.estado, 'pendiente');
});

test('CP-07 Compra de USD 500 genera tarea para Supervisor', async () => {
  const f = await crearFlujoCompras();
  await publicar(f.version.id);
  const inst = await solicitar(f.version.id, u.solicitante.id, { monto: 500 });
  assert.equal(inst.nodoActual, f.sup.id);
  const tarea = await TareaAprobacion.findOne({ instancia: inst.id });
  assert.equal(tarea.rolAsignado, r.Supervisor.id);
});

// ---------- Aprobaciones e historial (RF-08, RF-09) ----------
test('CP-08 Aprobador válido aprueba: la instancia avanza y queda en el historial', async () => {
  const f = await crearFlujoCompras();
  await publicar(f.version.id);
  const inst = await solicitar(f.version.id, u.solicitante.id, { monto: 1500 });
  const tarea = await TareaAprobacion.findOne({ instancia: inst.id });
  const fin = await MotorFlujoService.resolverTarea(tarea.id, u.gerente, 'aprobado', 'OK');
  assert.equal(fin.estado, 'finalizada');
  assert.equal(fin.resultado, 'Aprobada');
  const evento = await HistorialEvento.findOne({ instancia: inst.id, tipoEvento: 'tarea_resuelta' });
  assert.equal(evento.actor, u.gerente.id);
  assert.equal(evento.detalleJson.decision, 'aprobado');
});

test('CP-09 Repetir la decisión sobre una tarea resuelta: 409 sin duplicar la transición', async () => {
  const f = await crearFlujoCompras();
  await publicar(f.version.id);
  const inst = await solicitar(f.version.id, u.solicitante.id, { monto: 500 });
  const tarea = await TareaAprobacion.findOne({ instancia: inst.id });
  await MotorFlujoService.resolverTarea(tarea.id, u.supervisor, 'aprobado');
  const antes = await HistorialEvento.count({ instancia: inst.id });

  const c = cliente();
  await c.login('supervisor2@test.com');
  const res = await c.post('/tareas/' + tarea.id + '/decidir', { decision: 'rechazado' });
  assert.equal(res.status, 409);
  assert.equal(await HistorialEvento.count({ instancia: inst.id }), antes);
  assert.equal((await InstanciaProceso.findOne({ id: inst.id })).resultado, 'Aprobada');
});

test('CP-10 Publicar una versión nueva no cambia las instancias en curso', async () => {
  const f = await crearFlujoCompras();
  await publicar(f.version.id);
  const inst = await solicitar(f.version.id, u.solicitante.id, { monto: 1500 });

  const v2 = await VersionProceso.create({ proceso: f.proceso.id, numero: 2 }).fetch();
  await publicar(v2.id);

  const tarea = await TareaAprobacion.findOne({ instancia: inst.id });
  const fin = await MotorFlujoService.resolverTarea(tarea.id, u.gerente, 'aprobado');
  assert.equal(fin.version, f.version.id);
  assert.equal(fin.nodoActual, f.ok.id);
});

test('CP-11 Rechazar una solicitud termina en "Rechazada" con su evento', async () => {
  const f = await crearFlujoCompras();
  await publicar(f.version.id);
  const inst = await solicitar(f.version.id, u.solicitante.id, { monto: 1500 });
  const tarea = await TareaAprobacion.findOne({ instancia: inst.id });
  const fin = await MotorFlujoService.resolverTarea(tarea.id, u.gerente, 'rechazado', 'Sin presupuesto');
  assert.equal(fin.estado, 'finalizada');
  assert.equal(fin.resultado, 'Rechazada');
  assert.equal(await HistorialEvento.count({ instancia: inst.id, tipoEvento: 'instancia_finalizada' }), 1);
});

test('CP-12 Condición sin ruta aplicable ni default: error controlado', async () => {
  const f = await crearFlujoCompras({ sinDefault: true });
  await publicar(f.version.id);
  const inst = await solicitar(f.version.id, u.solicitante.id, { monto: 500 });
  assert.equal(inst.estado, 'error');
  assert.match(inst.resultado, /No hay ninguna ruta aplicable/);
  assert.equal(await TareaAprobacion.count({ instancia: inst.id }), 0);
});

// ---------- Separación de funciones (KAN-37) ----------
test('CP-13 Nadie puede aprobar su propia solicitud (403)', async () => {
  const f = await crearFlujoCompras();
  await publicar(f.version.id);
  const inst = await solicitar(f.version.id, u.supervisor.id, { monto: 500 });
  const tarea = await TareaAprobacion.findOne({ instancia: inst.id });
  await assert.rejects(
    MotorFlujoService.resolverTarea(tarea.id, u.supervisor, 'aprobado'),
    (e) => { return e.status === 403; }
  );
  assert.equal((await TareaAprobacion.findOne({ id: tarea.id })).estado, 'pendiente');
});
