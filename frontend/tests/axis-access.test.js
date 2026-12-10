import assert from 'node:assert/strict';
import test from 'node:test';
import { axisAccessByUser } from '../src/planning/axis-access.js';

const plans = [
  { id: 'p1', shortName: 'PDI', start: 2026, end: 2030, axes: [
    { id: 'a1', code: '8', name: 'Governança', managerIds: ['u1'], reviewerIds: ['u2'] },
    { id: 'a2', code: '3', name: 'Extensão', managerIds: [], reviewerIds: ['u2'] },
  ] },
  { id: 'p2', shortName: 'PLS', start: 2025, end: 2030, axes: [{ id: 'b1', code: '', name: 'Papel', managerIds: ['u1'], reviewerIds: [] }] },
];

test('lista, por usuário, os eixos onde ele é gestor ou responsável', () => {
  const access = axisAccessByUser(plans);
  assert.deepEqual(access.get('u1').map((e) => [e.plan, e.axis, e.role]), [['PDI 2026–2030', 'Eixo 8', 'manager'], ['PLS 2025–2030', 'Papel', 'manager']]);
  assert.deepEqual(access.get('u2').map((e) => [e.axis, e.role]), [['Eixo 8', 'reviewer'], ['Eixo 3', 'reviewer']]);
  assert.equal(access.get('sem-eixo'), undefined);
  assert.equal(axisAccessByUser(undefined).size, 0);
});
