import { useState } from 'react';
import { Badge, Button, Field, Modal } from '../ui.jsx';
import { formatDate, stageProgress, stageStatusLabels, taskOverdue } from '../domain.js';
import './stage-board.css';

const COLUMNS = ['not_started', 'in_progress', 'completed', 'cancelled'];

// Quadro das etapas de uma ação (ata de 27/11): colunas por situação, etapa
// arrastável entre elas. Arrastar não funciona com teclado nem no toque, então
// cada cartão também tem um seletor "Mover para". Cancelar exige justificativa,
// como na lista.
export function StageBoard({ tasks, canUpdate, onMove, onEdit }) {
  const [dragging, setDragging] = useState(null);
  const [over, setOver] = useState(null);
  const [cancelling, setCancelling] = useState(null);
  const [justification, setJustification] = useState('');
  const [error, setError] = useState('');

  const request = (task, status) => {
    if (!canUpdate || status === task.status) return;
    if (status === 'cancelled') { setCancelling(task); setJustification(''); setError(''); return; }
    onMove(task, status);
  };
  const confirmCancel = (event) => {
    event.preventDefault();
    const note = justification.trim();
    if (!note) return setError('Informe uma justificativa.');
    onMove(cancelling, 'cancelled', note);
    setCancelling(null);
  };
  const drop = (event, status) => {
    event.preventDefault();
    const task = tasks.find((entry) => entry.id === (event.dataTransfer.getData('text/plain') || dragging));
    setDragging(null);
    setOver(null);
    if (task) request(task, status);
  };

  return <>
    <div className="stage-board" role="group" aria-label="Quadro das etapas">
      {COLUMNS.map((status) => {
        const list = tasks.filter((task) => task.status === status);
        return <section key={status} className={`board-column ${over === status ? 'over' : ''}`} aria-label={`${stageStatusLabels[status]}: ${list.length}`}
          onDragOver={(event) => { if (canUpdate) { event.preventDefault(); setOver(status); } }}
          onDragLeave={() => setOver((current) => current === status ? null : current)}
          onDrop={(event) => drop(event, status)}>
          <header><h4>{stageStatusLabels[status]}</h4><span>{list.length}</span></header>
          <div className="board-cards">
            {list.map((task) => {
              const progress = stageProgress(task);
              const overdue = taskOverdue(task);
              return <article key={task.id} className={`board-card ${overdue ? 'overdue' : ''} ${dragging === task.id ? 'dragging' : ''}`} draggable={canUpdate}
                onDragStart={(event) => { event.dataTransfer.setData('text/plain', task.id); event.dataTransfer.effectAllowed = 'move'; setDragging(task.id); }}
                onDragEnd={() => { setDragging(null); setOver(null); }}>
                <strong>{task.title}</strong>
                {task.partners && <small>Parceiros: {task.partners}</small>}
                {progress !== null && <div className="board-progress"><span className="board-progress-track" role="progressbar" aria-label={`Evolução de ${task.title}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}><span style={{ width: `${progress}%` }} /></span><small>{progress}%</small></div>}
                {task.deadline && <small>Prazo: {formatDate(task.deadline)} {overdue && <Badge tone="critical">Atrasada</Badge>}</small>}
                {task.notes && <small className="board-notes">Obs.: {task.notes}</small>}
                {canUpdate && <div className="board-card-actions">
                  <label className="sr-only" htmlFor={`mover-${task.id}`}>Mover “{task.title}” para</label>
                  <select id={`mover-${task.id}`} value={task.status} onChange={(event) => request(task, event.target.value)}>
                    {COLUMNS.map((option) => <option key={option} value={option}>{stageStatusLabels[option]}</option>)}
                  </select>
                  <Button variant="tertiary" icon="edit" onClick={() => onEdit(task)}>Editar<span className="sr-only"> {task.title}</span></Button>
                </div>}
              </article>;
            })}
            {!list.length && <p className="hint board-empty">Nenhuma etapa</p>}
          </div>
        </section>;
      })}
    </div>
    {cancelling && <Modal title="Cancelar etapa?" subtitle={cancelling.title} onClose={() => setCancelling(null)}>
      <form onSubmit={confirmCancel}>
        <div className="form-body">
          <Field label="Justificativa do cancelamento"><textarea rows="3" maxLength={400} value={justification} onChange={(event) => setJustification(event.target.value)} placeholder="Explique por que esta etapa será cancelada." data-initial-focus="true" /></Field>
          {error && <p role="alert" className="form-error">{error}</p>}
        </div>
        <div className="form-end"><Button type="button" onClick={() => setCancelling(null)}>Voltar</Button><Button type="submit" variant="primary">Confirmar cancelamento</Button></div>
      </form>
    </Modal>}
  </>;
}
