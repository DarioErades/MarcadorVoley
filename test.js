const assert = require('assert');
const { aplicar, estadoInicial, setsGanados, sincronizar, partidoValido } = require('./server');

const reglas = { puntosSet: 25, puntosTie: 15, mejorDe: 3 };
const hist = [];
let e = estadoInicial();
const punto = (eq, n = 1) => { for (let i = 0; i < n; i++) e = aplicar(e, { tipo: 'punto', equipo: eq }, reglas, hist); };

// 24-24, hay que ganar por 2
punto(0, 24); punto(1, 24); punto(0);
assert.deepStrictEqual(e.puntos, [25, 24]);
punto(0);
assert.deepStrictEqual(e.sets, [[26, 24]]);
assert.deepStrictEqual(e.puntos, [0, 0]);
assert.strictEqual(e.evento.tipo, 'set');

// deshacer recupera el set
e = aplicar(e, { tipo: 'deshacer' }, reglas, hist);
assert.deepStrictEqual(e.puntos, [25, 24]);
punto(0);

// set 2 para B, tie-break a 15
punto(1, 25);
punto(0, 14); punto(1, 13);
assert.strictEqual(e.sets.length, 2);
punto(0);
assert.ok(e.terminado);
assert.strictEqual(e.evento.tipo, 'partido');
assert.deepStrictEqual(setsGanados(e.sets), [2, 1]);
punto(1);
assert.deepStrictEqual(e.puntos, [0, 0], 'no suma con el partido terminado');

// tiempos muertos sin límite (se muestran sobre 2, pero se pueden pedir más)
e = estadoInicial();
for (let i = 0; i < 4; i++) e = aplicar(e, { tipo: 'tiempo', equipo: 1 }, reglas, hist);
assert.deepStrictEqual(e.tiempos, [0, 4]);
console.log('ok');

// Pantalla de descanso: tiempo muerto 40s, fin de set 2 min, el punto la quita
{
  const h = [];
  let d = estadoInicial();
  d = aplicar(d, { tipo: 'tiempo', equipo: 0 }, reglas, h, {});
  assert.strictEqual(d.descanso.tipo, 'tiempo');
  assert.ok(Math.abs(d.descanso.cuenta - Date.now() - 40000) < 1000);
  assert.strictEqual(d.descanso.fin - d.descanso.cuenta, 8000, 'tiempo muerto: 8 s extra en 0:00');
  d = aplicar(d, { tipo: 'punto', equipo: 1 }, reglas, h, {});
  assert.strictEqual(d.descanso, null);
  for (let i = 0; i < 25; i++) d = aplicar(d, { tipo: 'punto', equipo: 0 }, reglas, h, { durSet: 60 });
  assert.strictEqual(d.descanso.tipo, 'set');
  assert.ok(Math.abs(d.descanso.fin - Date.now() - 60000) < 1000);
  assert.strictEqual(d.descanso.fin, d.descanso.cuenta, 'fin de set: sin extra');
  d = aplicar(d, { tipo: 'finDescanso' }, reglas, h, {});
  assert.strictEqual(d.descanso, null);
  d = aplicar(d, { tipo: 'tiempo', equipo: 1 }, reglas, h, { activo: false });
  assert.strictEqual(d.descanso, null, 'desactivado en la config');
  console.log('descanso ok');
}

// Ajustar el tiempo que queda del descanso
{
  const h = [];
  let d = aplicar(estadoInicial(), { tipo: 'tiempo', equipo: 0 }, reglas, h, {});
  const fin = d.descanso.fin;
  d = aplicar(d, { tipo: 'ajustarDescanso', segundos: 30 }, reglas, h, {});
  assert.strictEqual(d.descanso.fin, fin + 30000);
  d = aplicar(d, { tipo: 'ajustarDescanso', segundos: -600 }, reglas, h, {});
  assert.ok(d.descanso.fin > Date.now(), 'nunca por debajo de ahora');
  d = aplicar(d, { tipo: 'descanso' }, reglas, h, {});
  assert.strictEqual(d.descanso.fin, null);
  d = aplicar(d, { tipo: 'ajustarDescanso', segundos: 60 }, reglas, h, {});
  assert.ok(Math.abs(d.descanso.fin - Date.now() - 60000) < 1000, 'manual: empieza a contar');
  console.log('ajustar ok');
}

// Secuencia de puntos (para "Últimos puntos")
{
  const h = [];
  let d = estadoInicial();
  for (const eq of [0, 0, 1, 0, 1, 1]) d = aplicar(d, { tipo: 'punto', equipo: eq }, reglas, h, {});
  assert.deepStrictEqual(d.jugadas, [0, 0, 1, 0, 1, 1]);
  d = aplicar(d, { tipo: 'restar', equipo: 0 }, reglas, h, {});
  assert.deepStrictEqual(d.jugadas, [0, 0, 1, 1, 1], 'restar quita el último punto de ese equipo');
  for (let i = 0; i < 23; i++) d = aplicar(d, { tipo: 'punto', equipo: 0 }, reglas, h, {});
  assert.strictEqual(d.jugadasSets.length, 1);
  assert.strictEqual(d.jugadasSets[0].length, 28);
  assert.deepStrictEqual(d.jugadas, []);
  console.log('jugadas ok');
}

// Marcador llevado por la app de estadísticas: manda el partido entero cada vez
{
  const h = [];
  let d = estadoInicial();
  const manda = (puntos, sets = [], mas = {}) => (d = sincronizar(d, { puntos, sets, saque: 0, tiempos: [0, 0], ...mas }, reglas, h, {}));

  manda([1, 0]); manda([1, 1], [], { saque: 1 });
  assert.deepStrictEqual(d.jugadas, [0, 1]);
  assert.strictEqual(manda([1, 1], [], { saque: 1 }), d, 'repetir el mismo envío no cambia nada');

  // tiempo muerto: sale el descanso, se quita con el punto y no vuelve al repetir
  manda([1, 1], [], { tiempos: [0, 1], tiempoEnCurso: 1 });
  assert.strictEqual(d.descanso.tipo, 'tiempo');
  assert.strictEqual(d.evento.equipo, 1);
  manda([1, 1], [], { tiempos: [0, 0] });
  assert.strictEqual(d.descanso, null, 'tiempo deshecho');
  manda([2, 1], [], { tiempos: [0, 1], tiempoEnCurso: null });
  assert.strictEqual(d.descanso, null, 'tiempo que ya pasó (se recuperó la conexión tarde)');
  manda([2, 1], [], { tiempos: undefined });
  assert.deepStrictEqual(d.tiempos, [0, 1], 'sin tiempos en el envío se respetan los del marcador');

  // el set se cierra con el último punto y la confirmación posterior de la app no repite el aviso
  manda([24, 20], [], { tiempos: [2, 1] });
  manda([25, 20], [], { tiempos: [2, 1] });
  assert.deepStrictEqual([d.sets, d.puntos, d.tiempos], [[[25, 20]], [0, 0], [0, 0]]);
  assert.strictEqual(d.descanso.tipo, 'set');
  assert.strictEqual(d.jugadasSets[0].length, 45);
  const { evento, descanso } = d;
  manda([0, 0], [[25, 20]], { saque: 1 });
  assert.deepStrictEqual([d.evento, d.descanso], [evento, descanso]);

  // deshacer el último punto reabre el set
  manda([24, 20], [], { tiempos: [2, 1] });
  assert.deepStrictEqual([d.sets, d.puntos, d.tiempos, d.descanso], [[], [24, 20], [2, 1], null]);
  assert.strictEqual(d.jugadas.length, 44);
  assert.deepStrictEqual(d.jugadasSets, []);

  // vincular a mitad de partido no lanza la pantalla de fin de set
  d = estadoInicial();
  manda([10, 8], [[25, 20]]);
  assert.strictEqual(d.descanso, null);
  manda([0, 0], [[25, 20], [25, 10]]);
  assert.ok(d.terminado);
  assert.strictEqual(d.evento.tipo, 'partido');
  assert.strictEqual(d.descanso.tipo, 'final');
  manda([24, 10], [[25, 20]]);
  assert.ok(!d.terminado, 'se puede deshacer el final');

  const bueno = { puntos: [3, 2], sets: [[25, 20]] };
  assert.ok(partidoValido(bueno));
  for (const malo of [null, {}, { puntos: [1, 2] }, { ...bueno, puntos: ['3', 2] }, { ...bueno, puntos: [-1, 0] }, { ...bueno, sets: [[25, 25]] },
    { ...bueno, saque: 2 }, { ...bueno, tiempos: [1] }, { ...bueno, reglas: { mejorDe: 4 } }]) assert.ok(!partidoValido(malo), JSON.stringify(malo));
  console.log('sincronizar ok');
}
