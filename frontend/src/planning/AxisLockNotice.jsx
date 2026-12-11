import { Icon } from '../ui.jsx';
import { lockedAxes } from './axis-lock.js';

// Aviso da trava de alterações (período de adequação). Com `axis`, avisa só
// daquele eixo; sem ele, lista todos os eixos travados do plano.
export function AxisLockNotice({ plan, axis, canUnlock }) {
  const locked = axis ? lockedAxes({ axes: [axis] }) : lockedAxes(plan);
  if (!locked.length) return null;
  const names = locked.map((entry) => `Eixo ${entry.code}`).join(', ');
  return <p className="axis-lock-notice" role="status"><Icon name="lock" size={16} /><span><strong>{locked.length === 1 ? `${names} bloqueado` : `Eixos bloqueados: ${names}`}</strong> para alterações durante o período de adequação. {canUnlock ? 'Como Administrador Estratégico, você pode editar e desbloquear em Estrutura.' : 'Somente o Administrador Estratégico pode desbloquear.'}</span></p>;
}
