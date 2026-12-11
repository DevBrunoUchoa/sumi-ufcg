import assert from 'node:assert/strict';
import test from 'node:test';
import { PERMISSIONS, can as sessionCan } from '../src/auth/permissions.js';
import { canWithAxisLock, isAxisLocked, lockedAxes } from '../src/planning/axis-lock.js';

const plans = [{ id: 'p1', axes: [{ id: 'a1', locked: true }, { id: 'a2', locked: false }, { id: 'a3' }] }];
const gestor = { grants: [
  { permission: PERMISSIONS.UPDATE_STAGE, scope: { type: 'axis', planId: 'p1', axisId: 'a1' } },
  { permission: PERMISSIONS.UPDATE_STAGE, scope: { type: 'axis', planId: 'p1', axisId: 'a2' } },
  { permission: PERMISSIONS.VIEW_INTERNAL_PLAN, scope: { type: 'axis', planId: 'p1', axisId: 'a1' } },
] };
const admin = { grants: [PERMISSIONS.MANAGE_MODEL, PERMISSIONS.UPDATE_STAGE].map((permission) => ({ permission, scope: { type: 'global' } })) };
const wrap = (session) => canWithAxisLock((permission, resource) => sessionCan(session, permission, resource), plans);

test('identifica eixos travados', () => {
  assert.equal(isAxisLocked(plans, { planId: 'p1', axisId: 'a1' }), true);
  assert.equal(isAxisLocked(plans, { planId: 'p1', axisId: 'a3' }), false);
  assert.equal(isAxisLocked(plans, { planId: 'p1' }), false);
  assert.deepEqual(lockedAxes(plans[0]).map((axis) => axis.id), ['a1']);
});

test('nega escrita no eixo travado ao Gestor, mas mantém leitura e outros eixos', () => {
  const can = wrap(gestor);
  assert.equal(can(PERMISSIONS.UPDATE_STAGE, { planId: 'p1', axisId: 'a1' }), false);
  assert.equal(can(PERMISSIONS.VIEW_INTERNAL_PLAN, { planId: 'p1', axisId: 'a1' }), true);
  assert.equal(can(PERMISSIONS.UPDATE_STAGE, { planId: 'p1', axisId: 'a2' }), true);
});

test('o Administrador Estratégico continua escrevendo no eixo travado', () => {
  assert.equal(wrap(admin)(PERMISSIONS.UPDATE_STAGE, { planId: 'p1', axisId: 'a1' }), true);
});
