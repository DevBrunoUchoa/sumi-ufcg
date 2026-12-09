import { useCallback, useEffect, useRef, useState } from 'react';
import { Icon } from '../ui.jsx';
import { listarNotificacoes, marcarNotificacoesLidas } from '../notificacoes-client.js';

const REFRESH_MS = 60000;
const formatWhen = (iso) => new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

// A SEPLAN só ficava sabendo de uma etapa cancelada ao puxar um relatório.
// O sino mostra o aviso assim que o cancelamento é salvo; atualiza sozinho
// a cada minuto e ao abrir. Falha de rede deixa o sino como está, sem erro
// na tela: é um aviso de conveniência, não parte do fluxo de trabalho.
export function Notifications() {
  const [state, setState] = useState({ itens: [], naoLidas: 0 });
  const menu = useRef(null);

  const load = useCallback(() => listarNotificacoes().then(setState).catch(() => {}), []);
  useEffect(() => {
    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => clearInterval(timer);
  }, [load]);
  useEffect(() => {
    const close = (event) => { if (menu.current?.open && !menu.current.contains(event.target)) menu.current.open = false; };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const markAll = () => marcarNotificacoesLidas().then(load).catch(() => {});
  const open = (item) => {
    if (menu.current) menu.current.open = false;
    if (!item.lida) marcarNotificacoesLidas([item.id]).then(load).catch(() => {});
  };
  const href = (item) => item.planoId && item.itemId ? `#/plano/${encodeURIComponent(item.planoId)}?item=${encodeURIComponent(item.itemId)}&view=${item.acaoId ? 'acao' : 'indicadores'}${item.acaoId ? `&action=${encodeURIComponent(item.acaoId)}` : ''}` : undefined;
  const label = state.naoLidas ? `Notificações: ${state.naoLidas} não lida${state.naoLidas === 1 ? '' : 's'}` : 'Notificações';

  return <details className="sumi-notifications" ref={menu} onToggle={(event) => { if (event.currentTarget.open) load(); }}>
    <summary className="br-button small" aria-label={label}><Icon name="bell" /><span className="notification-label">Avisos</span>{state.naoLidas > 0 && <span className="notification-count" aria-hidden="true">{state.naoLidas > 99 ? '99+' : state.naoLidas}</span>}</summary>
    <div className="sumi-notifications-panel">
      <div className="notifications-heading"><strong>Avisos</strong>{state.naoLidas > 0 && <button type="button" className="text-button" onClick={markAll}>Marcar todos como lidos</button>}</div>
      {!state.itens.length && <p className="hint">Nenhum aviso por enquanto. Cancelamentos de etapa aparecem aqui.</p>}
      <ul>{state.itens.map((item) => <li key={item.id} className={item.lida ? '' : 'unread'}>
        <p>{item.texto}</p>
        <small>{item.autor && `${item.autor} · `}{formatWhen(item.criadaEm)}</small>
        {href(item) && <a href={href(item)} onClick={() => open(item)}>Abrir<span className="sr-only"> a ação</span></a>}
      </li>)}</ul>
    </div>
  </details>;
}
