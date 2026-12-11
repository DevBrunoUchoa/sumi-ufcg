import React, { useEffect, useState } from 'react';
import { Button, DatePicker, Field, FormEnd, Icon, Input, Modal, Select, Textarea } from './ui.jsx';
import { controlFactor, createPlan, deliveryStatusLabels, historyEntry, normalize, periods, residualRisk, riskLevel, riskLevelFromScore, riskLevelLabel, riskScore, uid } from './domain.js';
import { listarUsuarios } from './admin-client.js';
import { useUsuariosDoSistema } from './usuarios-client.js';
import { axisColorFor } from './axis-colors.js';
import { AxisIcon } from './AxisIcon.jsx';
import { documentedOdsForObjective, odsForObjective, ODS_GOALS } from './planning/ods.js';
import './planning/ods.css';

// Linha de base vem da planilha de importação (coluna "linha de base");
// os outros quatro não têm coluna correspondente lá — foram adicionados só
// no SUMI pra detalhar melhor a ficha do indicador, e geraram dúvida de quem
// cadastra pela primeira vez sem ver essa diferença na própria tela.
const METRIC_FIELD_HELP = {
  metric: 'Nome que identifica o indicador. Vem da planilha de importação quando preenchido lá; pode editar depois.',
  unit: 'Unidade de medida do valor do indicador (ex.: %, número, m³). Não existe na planilha — preencha o que fizer sentido para esse indicador.',
  direction: 'Indica se um valor mais alto ("quanto maior, melhor") ou mais baixo ("quanto menor, melhor") é o resultado desejado. Não existe na planilha.',
  baseline: 'Valor de partida do indicador, antes do período de acompanhamento. Vem da planilha de importação quando preenchido lá.',
  reference: 'Anotação livre e opcional sobre a origem do indicador (ex.: "PDI 2026-2030"). Não existe na planilha — pode deixar em branco.',
  formula: 'Como o indicador é calculado ou apurado, em texto livre. Não existe na planilha — pode deixar em branco se não tiver essa informação.',
};

export function PlanForm({ templates, initialTemplate, onClose, onSave }) {
  const [templateId, setTemplateId] = useState(initialTemplate ?? templates[0]?.id ?? '');
  const [error, setError] = useState('');
  const template = templates.find((t) => t.id === templateId);
  if (!template) return null;
  function submit(event) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    try { onSave(createPlan(template, { name: fields.name, shortName: fields.shortName, start: Number(fields.start), end: Number(fields.end) })); }
    catch (e) { setError(e.message); }
  }
  return <Modal title="Novo planejamento" subtitle="Comece com um modelo e preencha o seu plano." onClose={onClose}>
    <form onSubmit={submit}>
      <div className="form-body">
        <Field label="Modelo"><Select value={templateId} onChange={(e) => setTemplateId(e.target.value)} options={[{ value: '', label: 'Selecione' }, ...templates.map((t) => ({ value: t.id, label: `${t.type} · ${t.name}` }))]} /></Field>
        <div className="structure-preview">{[template.labels.axis, template.labels.objective, template.labels.item, 'Ação', 'Etapa'].map((name, i) => <React.Fragment key={i}>{i > 0 && <Icon name="chevron" size={12} />}<span>{name}</span></React.Fragment>)}</div>
        <Field label="Nome do planejamento"><Input data-initial-focus="true" name="name" required maxLength={120} placeholder="Ex.: Planejamento do Centro de Tecnologia" /></Field>
        <div className="form-grid three"><Field label="Sigla"><Input name="shortName" maxLength={12} required placeholder="Ex.: PCT" /></Field><Field label="Ano inicial"><Input name="start" type="number" min="2020" max="2100" defaultValue="2026" required /></Field><Field label="Ano final"><Input name="end" type="number" min="2020" max="2100" defaultValue="2030" required /></Field></div>
        <p className="hint">O planejamento será criado sem conteúdo. Os campos do modelo estarão disponíveis em cada {template.labels.item.toLowerCase()}.</p>
      </div><FormEnd onClose={onClose} submit="Criar planejamento" error={error} />
    </form>
  </Modal>;
}

export function TemplateForm({ template, onClose, onSave }) {
  const [fields, setFields] = useState(structuredClone(template.fields));
  const [error, setError] = useState('');
  const updateField = (id, key, value) => setFields(fields.map((f) => f.id === id ? { ...f, [key]: value } : f));
  function submit(event) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    const labels = { axis: values.axis.trim(), objective: values.objective.trim(), item: values.item.trim() };
    if (Object.values(labels).some((v) => !v)) return setError('Preencha os nomes dos níveis.');
    const prepared = fields.map((f) => ({ ...f, label: f.label.trim(), options: f.type === 'select' ? [...new Set(f.options.split(',').map((v) => v.trim()).filter(Boolean))].join(', ') : '' }));
    const names = prepared.map((f) => normalize(f.label));
    if (names.some((name) => !name) || new Set(names).size !== names.length) return setError('Use nomes preenchidos e diferentes para os campos adicionais.');
    if (prepared.some((f) => f.type === 'select' && f.options.split(',').filter((v) => v.trim()).length < 2)) return setError('Informe pelo menos duas opções diferentes para cada campo de seleção.');
    onSave({ ...template, labels, fields: prepared, version: template.version + 1 });
  }
  return <Modal title={`Personalizar modelo ${template.type}`} subtitle="As alterações valem para novos planejamentos." onClose={onClose} wide>
    <form onSubmit={submit}><div className="form-body">
      <h3>Nomes apresentados na navegação</h3><div className="form-grid three">
        <Field label="Primeiro nível"><Input name="axis" required defaultValue={template.labels.axis} maxLength={32} /></Field>
        <Field label="Segundo nível"><Input name="objective" required defaultValue={template.labels.objective} maxLength={32} /></Field>
        <Field label="Item acompanhado"><Input name="item" required defaultValue={template.labels.item} maxLength={32} /></Field>
      </div>
      <div className="section-heading"><h3>Campos adicionais</h3><Button icon="plus" onClick={() => setFields([...fields, { id: uid(), label: '', type: 'text', options: '' }])}>Adicionar campo</Button></div>
      {!fields.length && <p className="hint">Os campos de identificação, responsáveis e indicadores já fazem parte do modelo.</p>}
      {fields.map((f, i) => <div className="custom-field" key={f.id}>
        <div className="form-grid"><Field label={`Nome do campo ${i + 1}`}><Input value={f.label} onChange={(e) => updateField(f.id, 'label', e.target.value)} maxLength={50} required /></Field><Field label={`Tipo do campo ${i + 1}`}><Select value={f.type} onChange={(e) => updateField(f.id, 'type', e.target.value)} options={[{ value: '', label: 'Selecione' }, { value: 'text', label: 'Texto' }, { value: 'number', label: 'Número' }, { value: 'date', label: 'Data' }, { value: 'select', label: 'Seleção' }]} /></Field></div>
        {f.type === 'select' && <Field label={`Opções do campo ${i + 1}`} help="Separe as opções por vírgulas."><Input value={f.options} onChange={(e) => updateField(f.id, 'options', e.target.value)} placeholder="Campina Grande, Cajazeiras, Patos" required /></Field>}
        <Button onClick={() => setFields(fields.filter((field) => field.id !== f.id))}>Remover campo {i + 1}</Button>
      </div>)}
    </div><FormEnd onClose={onClose} submit="Salvar modelo" error={error} /></form>
  </Modal>;
}

function ExtraFields({ fields, item }) {
  return fields.map((f) => <Field key={f.id} label={f.label}>{f.type === 'select' ? <Select name={`extra-${f.id}`} defaultValue={item?.extras?.[f.id] || ''} options={[{ value: '', label: 'Selecione' }, ...f.options.split(',').map((o) => o.trim())]} /> : <Input name={`extra-${f.id}`} type={f.type} step={f.type === 'number' ? 'any' : undefined} maxLength={f.type === 'text' ? 200 : undefined} defaultValue={item?.extras?.[f.id] ?? ''} />}</Field>);
}

// allowedAxisIds: ao criar, os eixos onde a sessão pode adicionar (o Gestor do
// Eixo só no seu, pela ata); ausente, todos (administrador).
export function ItemForm({ plan, item, initialAxisId, initialObjectiveId, allowedAxisIds, actor, onClose, onSave }) {
  const [error, setError] = useState('');
  const [measurementMode, setMeasurementMode] = useState(item?.metric.measurementMode || 'manual');
  const [valueType, setValueType] = useState(item?.metric.valueType || 'number');
  const [periodicity, setPeriodicity] = useState(item?.metric.periodicity || plan.template.defaultPeriodicity || 'annual');
  const axesOptions = item || !allowedAxisIds ? plan.axes : plan.axes.filter((axis) => allowedAxisIds.includes(axis.id));
  const defaultAxisId = item?.axisId || (axesOptions.some((axis) => axis.id === initialAxisId) ? initialAxisId : axesOptions[0]?.id) || '';
  const [axisId, setAxisId] = useState(defaultAxisId);
  const [objectiveId, setObjectiveId] = useState(item?.objectiveId || plan.objectives.find((objective) => objective.axisId === defaultAxisId && objective.id === initialObjectiveId)?.id || plan.objectives.find((objective) => objective.axisId === defaultAxisId)?.id || '');
  const label = plan.template.labels;
  function submit(event) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    if (['title', 'owner', 'axisId', 'objectiveId', 'code'].some((key) => !String(values[key] || '').trim())) return setError('Preencha os campos obrigatórios com conteúdo.');
    if (plan.items.some((i) => i.id !== item?.id && normalize(i.code) === normalize(values.code.trim()))) return setError('Este código já existe neste planejamento.');
    const extras = Object.fromEntries(plan.template.fields.map((f) => [f.id, values[`extra-${f.id}`] || '']));
    const details = { title: values.title.trim(), owner: values.owner.trim(), axisId: values.axisId, objectiveId: values.objectiveId, code: values.code.trim(), description: values.description.trim(), partners: values.partners.trim(), estimatedBudget: values.estimatedBudget === '' ? 0 : Number(values.estimatedBudget), extras };
    if (!values.metric?.trim()) return setError('Informe o nome do indicador.');
    if (item) {
      const metric = {
        ...item.metric,
        name: values.metric.trim(),
        reference: values.reference.trim(),
        formula: values.formula.trim(),
        ...(item.metric.measurementMode === 'manual' ? {
          unit: values.unit.trim(),
          baseline: values.baseline === '' ? null : Number(values.baseline),
          direction: values.direction,
        } : {}),
      };
      if (item.metric.measurementMode === 'manual' && !metric.unit) return setError('Informe a unidade do indicador.');
      return onSave({ ...item, ...details, metric, history: [...item.history, historyEntry('Informações do item atualizadas.', actor)] });
    }
    if (measurementMode === 'manual' && !values.unit?.trim()) return setError('Informe a unidade do indicador.');
    const periodKeys = periodicity === 'final' ? [plan.end] : Array.from({ length: plan.end - plan.start + 1 }, (_, index) => plan.start + index);
    const metricTargets = Object.fromEntries(periodKeys.map((period) => [period, null]));
    const targetPeriod = Number(values.targetPeriod);
    metricTargets[targetPeriod] = measurementMode === 'delivery' ? values.target : values.target === '' ? null : Number(values.target);
    const metric = {
      name: values.metric.trim(), measurementMode, valueType: measurementMode === 'delivery' ? 'status' : measurementMode === 'stages' ? 'percentage' : valueType,
      unit: measurementMode === 'delivery' ? '' : measurementMode === 'stages' ? '%' : values.unit.trim(), periodicity,
      baseline: measurementMode === 'manual' && values.baseline !== '' ? Number(values.baseline) : measurementMode === 'delivery' ? 'not_started' : 0,
      reference: 'Referência institucional', direction: values.direction || 'up', targets: metricTargets,
      completedValue: measurementMode === 'delivery' ? 'completed' : undefined,
      formula: measurementMode === 'stages' ? 'Etapas concluídas ÷ total de etapas × 100' : measurementMode === 'delivery' ? 'Situação da entrega validada pela área responsável' : 'Resultado informado no período',
    };
    onSave({ ...details, id: uid(), reviewStatus: 'draft', reviewNote: '', metric, actions: [], measurements: [], history: [historyEntry('Item criado no planejamento.', actor)], risks: [], source: 'Cadastro institucional' });
  }
  const objectives = plan.objectives.filter((objective) => objective.axisId === axisId);
  const changeAxis = (nextAxisId) => {
    setAxisId(nextAxisId);
    setObjectiveId(plan.objectives.find((objective) => objective.axisId === nextAxisId)?.id || '');
  };
  const targetPeriods = periodicity === 'final' ? [plan.end] : Array.from({ length: plan.end - plan.start + 1 }, (_, index) => plan.start + index);
  return <Modal title={item ? 'Editar informações' : `Adicionar ${label.item.toLowerCase()}`} onClose={onClose} wide>
    <form onSubmit={submit}><div className="form-body">
      <div className="form-grid"><Field label={label.axis}><Select name="axisId" required value={axisId} onChange={(event) => changeAxis(event.target.value)} options={[{ value: '', label: 'Selecione' }, ...axesOptions.map((axis) => ({ value: axis.id, label: `${axis.code} · ${axis.name}` }))]} /></Field><Field label={label.objective}><Select name="objectiveId" required value={objectiveId} onChange={(event) => setObjectiveId(event.target.value)} options={[{ value: '', label: 'Selecione' }, ...objectives.map((objective) => ({ value: objective.id, label: `${objective.code} · ${objective.title}` }))]} /></Field></div>
      <div className="form-grid code-title"><Field label="Código"><Input name="code" required maxLength={24} defaultValue={item?.code || ''} placeholder="Ex.: 1.1.1" /></Field><Field label="Título"><Input name="title" required maxLength={180} defaultValue={item?.title || ''} /></Field></div>
      <Field label="Descrição"><Textarea name="description" rows="2" maxLength={2000} defaultValue={item?.description || ''} /></Field>
      <div className="form-grid three"><Field label="Unidade responsável"><Input name="owner" required maxLength={80} defaultValue={item?.owner || ''} placeholder="Ex.: SEPLAN" /></Field><Field label="Parceiros"><Input name="partners" maxLength={150} defaultValue={item?.partners || ''} /></Field><Field label="Orçamento estimado (R$)"><Input name="estimatedBudget" type="number" step="0.01" min="0" defaultValue={item?.estimatedBudget ?? ''} placeholder="0,00" /></Field></div>
      <ExtraFields fields={plan.template.fields} item={item} />
      {item && <><div className="section-divider" /><h3>Configuração do indicador</h3><div className="structure-preview"><span>{item.metric.measurementMode === 'manual' ? 'Valor informado' : item.metric.measurementMode === 'delivery' ? 'Entrega acompanhada' : 'Calculado pelas etapas'}</span><Icon name="chevron" size={12} /><span>{item.metric.periodicity === 'annual' ? 'Metas anuais' : 'Meta do ciclo'}</span></div><Field label="Nome do indicador" tooltip={METRIC_FIELD_HELP.metric}><Input name="metric" required maxLength={160} defaultValue={item.metric.name} /></Field>{item.metric.measurementMode === 'manual' && <div className="form-grid three"><Field label="Unidade" tooltip={METRIC_FIELD_HELP.unit}><Input name="unit" required maxLength={24} defaultValue={item.metric.unit} /></Field><Field label="Melhor resultado" tooltip={METRIC_FIELD_HELP.direction}><Select name="direction" defaultValue={item.metric.direction} options={[{ value: '', label: 'Selecione' }, { value: 'up', label: 'Quanto maior, melhor' }, { value: 'down', label: 'Quanto menor, melhor' }]} /></Field><Field label="Linha de base" tooltip={METRIC_FIELD_HELP.baseline}><Input name="baseline" type="number" step="any" defaultValue={item.metric.baseline ?? ''} /></Field></div>}<Field label="Referência" tooltip={METRIC_FIELD_HELP.reference}><Input name="reference" maxLength={240} defaultValue={item.metric.reference || ''} /></Field><Field label="Fórmula ou critério" tooltip={METRIC_FIELD_HELP.formula}><Textarea name="formula" rows="2" maxLength={500} defaultValue={item.metric.formula || ''} /></Field></>}
      {!item && <><div className="section-divider" /><h3>Forma de acompanhamento</h3><Field label="Como este indicador será acompanhado?"><Select name="measurementMode" value={measurementMode} onChange={(event) => setMeasurementMode(event.target.value)} options={[{ value: '', label: 'Selecione' }, { value: 'manual', label: 'Informando um valor' }, { value: 'delivery', label: 'Acompanhando uma entrega' }, { value: 'stages', label: 'Calculando pelas etapas' }]} /></Field><Field label="Nome do indicador" tooltip={METRIC_FIELD_HELP.metric}><Input name="metric" required maxLength={160} placeholder="Ex.: Número de relatórios entregues" /></Field>
        <Field label="Periodicidade"><Select name="periodicity" value={periodicity} onChange={(event) => setPeriodicity(event.target.value)} options={[{ value: '', label: 'Selecione' }, { value: 'annual', label: 'Metas anuais' }, { value: 'final', label: 'Meta para todo o ciclo' }]} /></Field>
        {measurementMode === 'manual' && <div className="form-grid three"><Field label="Formato do valor"><Select value={valueType} onChange={(event) => setValueType(event.target.value)} options={[{ value: '', label: 'Selecione' }, { value: 'number', label: 'Número' }, { value: 'percentage', label: 'Percentual' }]} /></Field><Field label="Unidade" tooltip={METRIC_FIELD_HELP.unit}><Input name="unit" required maxLength={24} placeholder={valueType === 'percentage' ? '%' : 'relatórios, m³…'} defaultValue={valueType === 'percentage' ? '%' : ''} /></Field><Field label="Melhor resultado" tooltip={METRIC_FIELD_HELP.direction}><Select name="direction" options={[{ value: '', label: 'Selecione' }, { value: 'up', label: 'Quanto maior, melhor' }, { value: 'down', label: 'Quanto menor, melhor' }]} /></Field><Field label="Linha de base" tooltip={METRIC_FIELD_HELP.baseline}><Input name="baseline" type="number" step="any" /></Field></div>}
        <div className="form-grid"><Field label={periodicity === 'final' ? 'Período da meta' : 'Ano da meta'}><Select name="targetPeriod" defaultValue={targetPeriods[0]} options={[{ value: '', label: 'Selecione' }, ...targetPeriods.map((period) => ({ value: period, label: periodicity === 'final' ? `${plan.start}–${plan.end}` : period }))]} /></Field>{measurementMode === 'delivery' ? <Field label="Situação esperada"><Select name="target" defaultValue="completed" options={[{ value: '', label: 'Selecione' }, ...Object.entries(deliveryStatusLabels).map(([value, text]) => ({ value, label: text }))]} /></Field> : <Field label={measurementMode === 'stages' ? 'Meta de conclusão (%)' : 'Valor esperado'}><Input name="target" type="number" step="any" min="0" max={measurementMode === 'stages' || valueType === 'percentage' ? 100 : undefined} /></Field>}</div></>}
    </div><FormEnd onClose={onClose} submit={item ? 'Salvar alterações' : 'Adicionar ao plano'} error={error} /></form>
  </Modal>;
}

// O que cada perfil recebe neste eixo ao marcar o usuário — espelha
// PERMISSOES_GESTOR_EIXO e PERMISSOES_RESPONSAVEL_EIXO em
// backend/src/modules/auth/auth.permissions.ts (Plano de Negócio, seção 1.1).
const PERMISSOES_DO_PERFIL = {
  gestor: ['Adicionar iniciativas e ações (sem alterar as que já existem)', 'Atribuir responsáveis às ações', 'Cadastrar e atualizar etapas', 'Registrar resultados', 'Gerenciar os riscos das etapas', 'Anexar documentos e comentar no histórico', 'Enviar para validação'],
  responsavel: ['Acompanhar as iniciativas, os riscos e o histórico do eixo', 'Validar ou solicitar correção dos itens enviados', 'Anexar documentos e comentar no histórico'],
};

export function StructureForm({ plan, onClose, onSave }) {
  const [axes, setAxes] = useState(structuredClone(plan.axes));
  const [objectives, setObjectives] = useState(structuredClone(plan.objectives));
  const [error, setError] = useState('');
  const [usuarios, setUsuarios] = useState([]);
  const [usuariosCarregados, setUsuariosCarregados] = useState(false);
  const [editingAxes, setEditingAxes] = useState(() => new Set());
  useEffect(() => {
    listarUsuarios().then((users) => {
      setUsuarios(users);
      setUsuariosCarregados(true);
    }).catch(() => {
      setUsuarios([]);
      setUsuariosCarregados(false);
    });
  }, []);
  const updateAxis = (id, field, value) => setAxes((current) => current.map((axis) => {
    if (axis.id !== id) return axis;
    const color = field === 'code' ? axisColorFor(plan.type, value) : null;
    return { ...axis, [field]: value, ...(color ? { color } : {}) };
  }));
  const toggleAxisUser = (id, field, userId) => setAxes((current) => current.map((axis) => axis.id !== id ? axis : { ...axis, [field]: (axis[field] || []).includes(userId) ? axis[field].filter((candidate) => candidate !== userId) : [...(axis[field] || []), userId] }));
  const updateObjective = (id, field, value) => setObjectives((current) => current.map((objective) => objective.id === id ? { ...objective, [field]: value } : objective));
  const toggleObjectiveOds = (id, number) => setObjectives((current) => current.map((objective) => {
    if (objective.id !== id) return objective;
    const current_ = odsForObjective({ ...plan, axes }, objective).map((icon) => icon.id);
    return { ...objective, ods: current_.includes(number) ? current_.filter((n) => n !== number) : [...current_, number].sort((a, b) => a - b) };
  }));
  // Abre os eixos com pendência, para que o campo a corrigir fique visível.
  const reject = (message, axisIds) => {
    setEditingAxes((current) => new Set([...current, ...axisIds]));
    setError(message);
  };
  const repeated = (list, key) => {
    const keys = list.map(key);
    return list.filter((_, index) => keys.indexOf(keys[index]) !== keys.lastIndexOf(keys[index]));
  };
  function submit(event) {
    event.preventDefault();
    const incompleteAxes = axes.filter((axis) => !axis.code.trim() || !axis.name.trim() || !axis.ownerUnit.trim());
    if (incompleteAxes.length) return reject('Preencha código, nome e unidade responsável de todos os eixos.', incompleteAxes.map((axis) => axis.id));
    const incompleteObjectives = objectives.filter((objective) => !objective.code.trim() || !objective.title.trim());
    if (incompleteObjectives.length) return reject('Preencha código e título de todos os objetivos.', incompleteObjectives.map((objective) => objective.axisId));
    const repeatedAxes = repeated(axes, (axis) => normalize(axis.code));
    if (repeatedAxes.length) return reject('Os códigos dos eixos não podem se repetir.', repeatedAxes.map((axis) => axis.id));
    const repeatedObjectives = repeated(objectives, (objective) => `${objective.axisId}:${normalize(objective.code)}`);
    if (repeatedObjectives.length) return reject('Os códigos dos objetivos não podem se repetir no mesmo eixo.', repeatedObjectives.map((objective) => objective.axisId));
    // Permissões avulsas por usuário não são mais concedidas pela tela: salvar
    // a estrutura limpa as que ainda existirem, para não sobrar acesso invisível.
    const idsValidos = new Set(usuarios.map((usuario) => usuario.id));
    onSave({
      axes: axes.map((axis) => ({
        ...axis,
        ...(usuariosCarregados ? {
          managerIds: (axis.managerIds || []).filter((id) => idsValidos.has(id)),
          reviewerIds: (axis.reviewerIds || []).filter((id) => idsValidos.has(id)),
        } : {}),
        customGrants: [],
      })),
      objectives,
    });
  }
  const removeAxis = (id) => {
    if (plan.items.some((item) => item.axisId === id)) return setError('Não é possível remover um eixo que possui itens cadastrados.');
    setAxes((current) => current.filter((axis) => axis.id !== id));
    setObjectives((current) => current.filter((objective) => objective.axisId !== id));
    setEditingAxes((current) => { const next = new Set(current); next.delete(id); return next; });
  };
  const removeObjective = (id) => {
    if (plan.items.some((item) => item.objectiveId === id)) return setError('Não é possível remover um objetivo que possui itens cadastrados.');
    setObjectives((current) => current.filter((objective) => objective.id !== id));
  };
  const addAxis = () => {
    const axis = { id: uid(), code: '', name: '', color: '#2f78a5', ownerUnit: '', managerIds: [], reviewerIds: [], customGrants: [], locked: false };
    setAxes((current) => [...current, axis]);
    setEditingAxes((current) => new Set(current).add(axis.id));
  };
  const setAllLocked = (locked) => setAxes((current) => current.map((axis) => ({ ...axis, locked })));
  const addObjective = (axisId) => setObjectives((current) => [...current, { id: uid(), axisId, code: '', title: '' }]);
  const toggleEditing = (id) => setEditingAxes((current) => {
    const next = new Set(current);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const idsDeUsuariosVisiveis = new Set(usuarios.map((usuario) => usuario.id));
  const idsSelecionados = (ids) => usuariosCarregados ? ids.filter((id) => idsDeUsuariosVisiveis.has(id)) : ids;
  return <Modal title="Estrutura do planejamento" subtitle={plan.name} onClose={onClose} wide><form onSubmit={submit}><div className="form-body">
    <div className="section-heading"><div><h3>Eixos</h3><p className="hint">Organize os objetivos dentro de cada eixo para facilitar o acompanhamento.</p></div><div className="axis-lock-bulk">{axes.length > 0 && (axes.every((axis) => axis.locked) ? <Button variant="tertiary" icon="lock" onClick={() => setAllLocked(false)}>Desbloquear todos os eixos</Button> : <Button variant="tertiary" icon="lock" onClick={() => setAllLocked(true)}>Bloquear todos os eixos</Button>)}<Button icon="plus" onClick={addAxis}>Adicionar eixo</Button></div></div>
    {!axes.length && <p className="hint">Nenhum eixo cadastrado. Adicione o primeiro eixo para começar.</p>}
    <div className="structure-list axis-list">{axes.map((axis) => {
      const axisObjectives = objectives.filter((objective) => objective.axisId === axis.id);
      const editing = editingAxes.has(axis.id);
      return <section className={`axis-structure ${editing ? 'is-editing' : ''}`} key={axis.id} aria-labelledby={`axis-title-${axis.id}`}>
        <div className="axis-summary">
          <div className="axis-summary-head">
            <AxisIcon planType={plan.type} axis={axis} />
            <h4 id={`axis-title-${axis.id}`}>
              {axis.code ? `Eixo ${axis.code}` : 'Novo eixo'}{axis.name && ` · ${axis.name}`}
            </h4>
            <span className="axis-objective-count">
              {axisObjectives.length} {axisObjectives.length === 1 ? 'objetivo' : 'objetivos'}
            </span>
          </div>
          <div className="axis-summary-foot">
            <p className="axis-meta">
              {axis.ownerUnit ? `Unidade responsável: ${axis.ownerUnit}` : 'Unidade responsável não definida'}
              {axis.managerIds?.length ? ` · ${axis.managerIds.length} gestor(es)` : ''}
              {axis.locked && <span className="axis-lock-badge"> · Bloqueado para alterações</span>}
            </p>
            <div className="axis-actions">
              <Button variant="tertiary" icon="edit" aria-label={`${editing ? 'Concluir edição do eixo' : 'Editar eixo'} ${axis.code || 'novo'}`} onClick={() => toggleEditing(axis.id)}>
                {editing ? 'Concluir edição' : 'Editar eixo'}
              </Button>
              <Button variant="tertiary" icon="close" className="danger" aria-label={`Excluir eixo ${axis.code || 'novo'}`} onClick={() => removeAxis(axis.id)}>
                Excluir eixo
              </Button>
            </div>
          </div>
        </div>
        {editing && <div className="axis-editor">
          <div className="form-grid axis-fields"><Field label="Código do eixo"><Input aria-label="Código do eixo" value={axis.code} onChange={(event) => updateAxis(axis.id, 'code', event.target.value)} placeholder="1" /></Field><Field label="Nome do eixo"><Input aria-label="Nome do eixo" value={axis.name} onChange={(event) => updateAxis(axis.id, 'name', event.target.value)} placeholder="Nome do eixo" /></Field><Field label="Unidade responsável"><Input aria-label="Unidade responsável pelo eixo" value={axis.ownerUnit} onChange={(event) => updateAxis(axis.id, 'ownerUnit', event.target.value)} placeholder="Unidade responsável" /></Field><Field label="Cor"><Input aria-label={`Cor do eixo ${axis.code || 'novo'}`} type="color" value={axis.color} onChange={(event) => updateAxis(axis.id, 'color', event.target.value)} /></Field></div>
          <div className="axis-lock-toggle"><label><input type="checkbox" checked={Boolean(axis.locked)} onChange={(event) => updateAxis(axis.id, 'locked', event.target.checked)} /> Bloquear alterações neste eixo (período de adequação)</label><p className="hint">Enquanto marcado, Gestores e Responsáveis só consultam o eixo. Somente o Administrador Estratégico pode desbloquear.</p></div>
          <div className="axis-user-pickers"><AxisUserPicker label="Gestor do eixo" permissions={PERMISSOES_DO_PERFIL.gestor} usuarios={usuarios} selectedIds={idsSelecionados(axis.managerIds || [])} onToggle={(userId) => toggleAxisUser(axis.id, 'managerIds', userId)} /><AxisUserPicker label="Responsável pelo eixo" permissions={PERMISSOES_DO_PERFIL.responsavel} usuarios={usuarios} selectedIds={idsSelecionados(axis.reviewerIds || [])} onToggle={(userId) => toggleAxisUser(axis.id, 'reviewerIds', userId)} /></div>
          <div className="axis-objectives-heading"><div><h5>Objetivos do eixo</h5></div><Button icon="plus" aria-label={`Adicionar objetivo ao eixo ${axis.code || 'novo'}`} onClick={() => addObjective(axis.id)}>Adicionar objetivo</Button></div>
          {!axisObjectives.length && <p className="hint">Nenhum objetivo cadastrado neste eixo.</p>}
          <div className="structure-list objective-list">{axisObjectives.map((objective) => <div className="objective-structure" key={objective.id}><div className="form-grid code-title"><Field label="Código"><Input aria-label="Código do objetivo" value={objective.code} onChange={(event) => updateObjective(objective.id, 'code', event.target.value)} placeholder={`${axis.code || '1'}.1`} /></Field><Field label="Objetivo"><Input aria-label="Nome do objetivo" value={objective.title} onChange={(event) => updateObjective(objective.id, 'title', event.target.value)} placeholder="Descrição do objetivo" /></Field></div><button type="button" className="text-button danger" onClick={() => removeObjective(objective.id)}>Remover objetivo</button><OdsPicker objective={objective} selected={odsForObjective({ ...plan, axes }, objective).map((icon) => icon.id)} documented={documentedOdsForObjective({ ...plan, axes }, objective)} onToggle={(number) => toggleObjectiveOds(objective.id, number)} onApplyDocumented={() => updateObjective(objective.id, 'ods', documentedOdsForObjective({ ...plan, axes }, objective).map((icon) => icon.id))} /></div>)}</div>
        </div>}
      </section>;
    })}</div>
  </div><FormEnd onClose={onClose} submit="Salvar estrutura" error={error} /></form></Modal>;
}

function AxisUserPicker({ label, permissions, usuarios, selectedIds, onToggle }) {
  return <details className="axis-user-picker">
    <summary>{label} {selectedIds.length > 0 && <span className="picker-count">({selectedIds.length})</span>}</summary>
    <p className="hint">Quem for marcado recebe, neste eixo, as permissões de {label.toLowerCase()}:</p>
    <ul className="axis-profile-permissions">{permissions.map((permission) => <li key={permission}>{permission}</li>)}</ul>
    {!usuarios.length ? <p className="hint">Nenhum usuário disponível.</p> : <ul>{usuarios.map((usuario) => <li key={usuario.id}><label><input type="checkbox" checked={selectedIds.includes(usuario.id)} onChange={() => onToggle(usuario.id)} /> {usuario.nome} <small>{usuario.email}</small></label></li>)}</ul>}
  </details>;
}

// ODS (Objetivos de Desenvolvimento Sustentável, Agenda 2030) vinculados a
// este objetivo do PDI — ver frontend/src/planning/ods.js.
function OdsPicker({ objective, selected, documented, onToggle, onApplyDocumented }) {
  return <details className="axis-user-picker ods-picker">
    <summary>ODS vinculadas ao objetivo {objective.code || 'novo'} <span className="picker-count">({selected.length})</span></summary>
    <fieldset><legend className="sr-only">Selecionar ODS do objetivo {objective.code || 'novo'}</legend>
      <p className="hint">Selecione as ODS atendidas por este objetivo.</p>
      <ul className="ods-checklist">{ODS_GOALS.map((goal) => <li key={goal.id}><label><input type="checkbox" checked={selected.includes(goal.id)} onChange={() => onToggle(goal.id)} /> <img src={goal.path} alt="" width="32" height="32" /> <span>ODS {goal.id} · {goal.title}</span></label></li>)}</ul>
      {documented.length > 0 && <Button variant="tertiary" onClick={onApplyDocumented}>Aplicar vínculos documentados no PDI</Button>}
    </fieldset>
  </details>;
}

export function ActionForm({ plan, item, canAssign, onClose, onSave }) {
  const [error, setError] = useState('');
  const [responsibleIds, setResponsibleIds] = useState([]);
  function submit(event) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    if (!values.title.trim() || !values.owner.trim()) return setError('Informe a ação e a unidade responsável.');
    if (!/^\d+$/.test(values.codeSuffix.trim())) return setError('Informe o último número do código da ação.');
    const code = `${item.code}.${values.codeSuffix.trim()}`;
    if (item.actions.some((action) => normalize(action.code) === normalize(code))) return setError('Este código já existe nesta iniciativa.');
    onSave({ id: uid(), code, title: values.title.trim(), owner: values.owner.trim(), responsibleIds: canAssign ? responsibleIds : [], deadline: values.deadline, tasks: [] });
  }
  return <Modal title="Adicionar ação" subtitle={`${plan.template.labels.item} ${item.code}`} onClose={onClose}><form onSubmit={submit}><div className="form-body"><Field label="Código da ação" help={`O código da ${plan.template.labels.item.toLowerCase()} já está preenchido; informe apenas o último número.`}><div className="code-input"><span>{item.code}.</span><Input name="codeSuffix" required inputMode="numeric" pattern="[0-9]+" maxLength={6} aria-label="Último número do código" /></div></Field><Field label="Nome da ação"><Input name="title" required maxLength={180} data-initial-focus="true" /></Field><Field label="Unidade responsável"><Input name="owner" required defaultValue={item.owner} maxLength={80} /></Field><Field label="Prazo"><Input name="deadline" type="date" min={`${plan.start}-01-01`} max={`${plan.end}-12-31`} required /></Field>{canAssign && <ResponsaveisPicker selectedIds={responsibleIds} onChange={setResponsibleIds} />}</div><FormEnd onClose={onClose} submit="Adicionar ação" error={error} /></form></Modal>;
}

// Responsáveis pela ação, escolhidos entre os usuários cadastrados pelo
// Administrador (ata). É registro de quem responde pela ação: não dá acesso
// ao sistema — as permissões continuam vindo de Gestor/Responsável do eixo.
function ResponsaveisPicker({ selectedIds, onChange }) {
  const usuarios = useUsuariosDoSistema();
  const toggle = (id) => onChange(selectedIds.includes(id) ? selectedIds.filter((current) => current !== id) : [...selectedIds, id]);
  return <fieldset className="responsaveis-picker">
    <legend>Responsáveis pela ação <span className="picker-count">({selectedIds.length})</span></legend>
    <p className="hint">Pessoas cadastradas no SUMI que respondem por esta ação. Marcar alguém aqui não dá acesso ao sistema.</p>
    {!usuarios.length ? <p className="hint">Nenhum usuário disponível.</p> : <ul>{usuarios.map((usuario) => <li key={usuario.id}><label><input type="checkbox" checked={selectedIds.includes(usuario.id)} onChange={() => toggle(usuario.id)} /> {usuario.nome}</label></li>)}</ul>}
  </fieldset>;
}

export function ActionResponsiblesForm({ action, onClose, onSave }) {
  const [responsibleIds, setResponsibleIds] = useState(action.responsibleIds || []);
  const usuarios = useUsuariosDoSistema();
  function submit(event) {
    event.preventDefault();
    const nomes = new Map(usuarios.map((usuario) => [usuario.id, usuario.nome]));
    onSave(responsibleIds, responsibleIds.map((id) => nomes.get(id)).filter(Boolean));
  }
  return <Modal title="Responsáveis pela ação" subtitle={`Ação ${action.code} · ${action.title}`} onClose={onClose}>
    <form onSubmit={submit}>
      <div className="form-body"><ResponsaveisPicker selectedIds={responsibleIds} onChange={setResponsibleIds} /></div>
      <FormEnd onClose={onClose} submit="Salvar responsáveis" />
    </form>
  </Modal>;
}

export function StageForm({ plan, stage, onClose, onSave }) {
  const [deadline, setDeadline] = useState(stage?.deadline || '');
  const [error, setError] = useState('');

  function submit(event) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    if (!values.title.trim()) return setError('Informe o nome da etapa.');
    const progress = values.progress === '' ? 0 : Number(values.progress);
    if (!Number.isFinite(progress) || progress < 0 || progress > 100) return setError('A evolução deve ficar entre 0 e 100%.');
    onSave({ title: values.title.trim(), partners: values.partners.trim(), deadline: values.deadline || '', progress: Math.round(progress), notes: values.notes.trim() });
  }

  return <Modal title={stage ? 'Editar etapa' : 'Adicionar etapa'} onClose={onClose}>
    <form onSubmit={submit}>
      <div className="form-body">
        <Field label="Nome da etapa"><Input name="title" required maxLength={180} data-initial-focus="true" defaultValue={stage?.title || ''} placeholder="Descreva a etapa…" /></Field>
        <Field label="Parceiros"><Input name="partners" maxLength={150} defaultValue={stage?.partners || ''} placeholder="Parceiros (opcional)" /></Field>
        <Field label="Prazo (opcional)"><DatePicker name="deadline" min={`${plan.start}-01-01`} max={`${plan.end}-12-31`} placeholder="Sem prazo definido" aria-label="Prazo da etapa (opcional)" value={deadline} onChange={setDeadline} /></Field>
        <Field label="Evolução da etapa (%)" help="De 0 a 100. Com 100% a etapa passa a concluída; a execução da ação e da iniciativa soma esse andamento."><Input name="progress" type="number" min="0" max="100" step="1" defaultValue={stage?.status === 'completed' ? 100 : stage?.progress ?? 0} /></Field>
        <Field label="Observações"><Textarea name="notes" rows="3" maxLength={1000} defaultValue={stage?.notes || ''} placeholder="Contexto do andamento, pendências, próximos passos…" /></Field>
      </div>
      <FormEnd onClose={onClose} submit={stage ? 'Salvar alterações' : 'Adicionar'} error={error} />
    </form>
  </Modal>;
}

export function RiskForm({ plan, item, action, stage, risk, onClose, onSave }) {
  const [probability, setProbability] = useState(risk?.probability || 3);
  const [impact, setImpact] = useState(risk?.impact || 3);
  const [maturity, setMaturity] = useState(risk?.maturity || 'Fraco');
  const [error, setError] = useState('');
  const [deadline, setDeadline] = useState(risk?.deadline || '');
  const [startDeadline, setStartDeadline] = useState(risk?.prazoInicio || '');
  const [realStartDate, setRealStartDate] = useState(risk?.dataInicioReal || '');
  const [realEndDate, setRealEndDate] = useState(risk?.dataConclusaoReal || '');
  const [nextReviewDate, setNextReviewDate] = useState(risk?.dataProximaRevisao || '');
  const level = riskLevel(probability, impact);
  const score = riskScore(probability, impact);
  const residual = residualRisk(probability, impact, maturity);
  const field = (name) => risk?.[name] || '';
  const stageIndex = Math.max(0, action.tasks.findIndex((task) => task.title === (stage?.title || risk?.stage))) + 1;
  const generatedRiskId = `R-${action.code}.${String(stageIndex).padStart(2, '0')}`;
  const axis = plan.axes.find((candidate) => candidate.id === item.axisId);
  const objective = plan.objectives.find((candidate) => candidate.id === item.objectiveId);
  const axisLabel = axis ? `${axis.code} · ${axis.name}` : item.axisId;
  const objectiveLabel = objective ? `${objective.code} · ${objective.title}` : item.objectiveId;
  function submit(event) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    const required = ['title', 'cause', 'consequence', 'controls', 'treatment', 'treatmentOwner'];
    if (required.some((name) => !values[name].trim())) return setError('Preencha os campos principais do risco.');
    const selectedDeadline = event.currentTarget.querySelector('br-datetime-picker')?.serializedValue || deadline;
    if (!selectedDeadline) return setError('Informe o prazo de conclusão do risco.');
    onSave({
      ...(risk || {}),
      id: risk?.id || uid(),
      eixo: item.axisId,
      objetivo: item.objectiveId,
      refIniciativa: item.code,
      iniciativa: item.title,
      refAcao: action.code,
      acao: action.title,
      idRisco: values.idRisco.trim() || generatedRiskId,
      actionId: action.id,
      stage: stage?.title || values.stage.trim(),
      title: values.title.trim(),
      strategicRisk: values.strategicRisk.trim(),
      cause: values.cause.trim(),
      consequence: values.consequence.trim(),
      category: values.category,
      probability,
      impact,
      controls: values.controls.trim(),
      controlType: values.controlType,
      maturity,
      response: values.response,
      treatment: values.treatment.trim(),
      treatmentOwner: values.treatmentOwner.trim(),
      prazoInicio: values.prazoInicio,
      deadline: selectedDeadline,
      custoPrevisto: values.custoPrevisto === '' ? null : Number(values.custoPrevisto),
      execution: Number(values.execution || 0),
      etapaConcluida: values.etapaConcluida,
      dataInicioReal: values.dataInicioReal,
      dataConclusaoReal: values.dataConclusaoReal,
      situation: values.situation,
      justificativa: values.justificativa.trim(),
      review: values.review,
      dataProximaRevisao: values.dataProximaRevisao,
      mudancaProcesso: values.mudancaProcesso,
      novosRiscos: values.novosRiscos,
      acoesCorretivas: values.acoesCorretivas.trim(),
      licoesAprendidas: values.licoesAprendidas.trim(),
      status: values.status,
    });
  }
  return <Modal title={risk ? 'Editar risco' : 'Adicionar risco'} onClose={onClose} wide><form onSubmit={submit}><div className="form-body">
    <h3>1. Identificação da ação</h3><div className="risk-identification">
      <div><span>Eixo</span><strong>{axisLabel}</strong></div>
      <div><span>Objetivo</span><strong>{objectiveLabel}</strong></div>
      <div><span>Iniciativa</span><strong>{item.code} · {item.title}</strong></div>
      <div><span>Ação estratégica</span><strong>{action.code} · {action.title}</strong></div>
      <div><span>Etapa (tarefa)</span><strong>{stage?.title || risk?.stage || 'Ação sem etapa específica'}</strong></div>
    </div>
    <h3>2. Identificação do risco</h3><Field label="Risco Estratégico (da iniciativa)"><Textarea name="strategicRisk" rows="2" maxLength={240} defaultValue={field('strategicRisk')} /></Field><div className="form-grid"><Field label="ID Risco (etapa)"><Input name="idRisco" defaultValue={field('idRisco') || generatedRiskId} readOnly /></Field><Field label="Risco do Processo (da etapa)"><Textarea name="title" rows="2" required maxLength={240} defaultValue={field('title')} /></Field></div><div className="form-grid"><Field label="Causa do Risco"><Textarea name="cause" rows="2" required maxLength={300} defaultValue={field('cause')} /></Field><Field label="Efeito / Consequência"><Textarea name="consequence" rows="2" required maxLength={300} defaultValue={field('consequence')} /></Field></div><Field label="Categoria do Risco"><Select name="category" defaultValue={field('category') || 'Operacional'} options={[{ value: '', label: 'Selecione' }, 'Operacional', 'Imagem/Reputação', 'Político-legal', 'Financeiro/Orçamentário', 'Ambiental', 'Estratégico', 'Conformidade']} /></Field>
    <h3>3. Avaliação do risco inerente</h3><div className="risk-evaluation"><div className="form-grid"><Field label="Probabilidade (P) 1 a 5"><Select value={probability} onChange={(event) => setProbability(Number(event.target.value))} options={[{ value: '', label: 'Selecione' }, 1, 2, 3, 4, 5]} /></Field><Field label="Impacto (I) 1 a 5"><Select value={impact} onChange={(event) => setImpact(Number(event.target.value))} options={[{ value: '', label: 'Selecione' }, 1, 2, 3, 4, 5]} /></Field></div>
    <div className={`risk-calculation-value risk-inherent ${level}`}><span>Risco inerente (RI)</span><strong>{score}</strong><b>Nível: {riskLevelLabel(level)}</b><small>P × I = {probability} × {impact}</small></div></div>
    <h3>4. Controles e risco residual</h3><Field label="Controles Existentes"><Textarea name="controls" rows="2" required maxLength={300} defaultValue={field('controls')} /></Field>
    <div className="risk-evaluation"><div className="form-grid"><Field label="Tipo de Controle"><Select name="controlType" defaultValue={field('controlType') || 'Preventivo'} options={[{ value: '', label: 'Selecione' }, 'Preventivo', 'Detectivo', 'Corretivo']} /></Field><Field label="Maturidade e Fator de Controle"><Select value={maturity} onChange={(event) => setMaturity(event.target.value)} options={[{ value: '', label: 'Selecione' }, ...[['Inexistente', '1,0'], ['Fraco', '0,8'], ['Mediano', '0,6'], ['Satisfatório', '0,4'], ['Forte', '0,2']].map(([name, factor]) => ({ value: name, label: `${name} · FC ${factor}` }))]} /></Field></div>
    <div className={`risk-calculation-value risk-residual ${riskLevelFromScore(residual)}`}><span>Risco residual (RR)</span><strong>{residual.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}</strong><b>Nível: {riskLevelLabel(riskLevelFromScore(residual))}</b><small>RI × FC = {score} × {controlFactor(maturity)}</small></div></div>
    <h3>5. Resposta e tratamento</h3>
      <div className="form-grid">
        <Field label="Resposta ao risco"><Select name="response" defaultValue={field('response') || 'Mitigar'} options={[{ value: '', label: 'Selecione' }, 'Aceitar', 'Mitigar', 'Compartilhar', 'Evitar']} /></Field>
        <Field label="Responsável pelo tratamento"><Input name="treatmentOwner" required maxLength={100} defaultValue={field('treatmentOwner') || item.owner} /></Field>
      </div>
      <Field label="Plano de tratamento"><Textarea name="treatment" rows="2" required maxLength={400} defaultValue={field('treatment')} placeholder="Controles propostos para reduzir o risco" /></Field>
    <div className="form-grid three"><Field label="Prazo Início"><DatePicker name="prazoInicio" placeholder="Selecione a data" aria-label="Prazo de início" value={startDeadline} onChange={setStartDeadline} /></Field><Field label="Prazo Conclusão"><DatePicker name="deadline" required placeholder="Selecione o prazo" aria-label="Prazo de conclusão" value={deadline} onChange={setDeadline} /></Field><Field label="Custo Previsto"><Input name="custoPrevisto" type="number" min="0" step="0.01" defaultValue={field('custoPrevisto') ?? ''} /></Field></div>
    <h3>6. Monitoramento da execução</h3><div className="form-grid three">
      <Field label="% Execução"><Input name="execution" type="number" min="0" max="100" defaultValue={risk?.execution ?? 0} /></Field>
      <Field label="Etapa Concluída?"><Select name="etapaConcluida" defaultValue={field('etapaConcluida')} options={[{ value: '', label: 'Selecione' }, 'Sim', 'Não', 'Parcial']} /></Field>
      <Field label="Situação"><Select name="situation" defaultValue={field('situation') || 'Não iniciado'} options={[{ value: '', label: 'Selecione' }, 'Não iniciado', 'Em andamento', 'Atrasado', 'Concluído no prazo', 'Concluído fora do prazo', 'Cancelado']} /></Field>
    </div><div className="form-grid three"><Field label="Data de Início Real"><DatePicker name="dataInicioReal" placeholder="Selecione a data" aria-label="Data de início real" value={realStartDate} onChange={setRealStartDate} /></Field><Field label="Data de Conclusão Real"><DatePicker name="dataConclusaoReal" placeholder="Selecione a data" aria-label="Data de conclusão real" value={realEndDate} onChange={setRealEndDate} /></Field><Field label="Justificativa / Observações"><Input name="justificativa" defaultValue={field('justificativa')} maxLength={500} /></Field></div>
    <h3>7. Revisão do risco</h3><div className="form-grid three">
      <Field label="Status do Risco"><Select name="status" defaultValue={field('status') || 'Ativo'} options={[{ value: '', label: 'Selecione' }, 'Ativo', 'Materializado', 'Mitigado', 'Encerrado']} /></Field>
      <Field label="Frequência de Revisão"><Select name="review" defaultValue={field('review') || 'Trimestral'} options={[{ value: '', label: 'Selecione' }, 'Por evento', 'Mensal', 'Trimestal', 'Semestral', 'Anual', 'Aleatório']} /></Field>
      <Field label="Data da Próxima Revisão"><DatePicker name="dataProximaRevisao" placeholder="Selecione a data" aria-label="Data da próxima revisão" value={nextReviewDate} onChange={setNextReviewDate} /></Field>
    </div><div className="form-grid"><Field label="Houve mudança no processo?"><Select name="mudancaProcesso" defaultValue={field('mudancaProcesso')} options={[{ value: '', label: 'Selecione' }, 'Sim', 'Não']} /></Field><Field label="Novos riscos identificados?"><Select name="novosRiscos" defaultValue={field('novosRiscos')} options={[{ value: '', label: 'Selecione' }, 'Sim', 'Não']} /></Field></div><div className="form-grid"><Field label="Ações Corretivas"><Textarea name="acoesCorretivas" rows="2" defaultValue={field('acoesCorretivas')} /></Field><Field label="Lições Aprendidas"><Textarea name="licoesAprendidas" rows="2" defaultValue={field('licoesAprendidas')} /></Field></div>
  </div><FormEnd onClose={onClose} submit={risk ? 'Salvar alterações' : 'Adicionar risco'} error={error} /></form></Modal>;
}

export function MeasurementForm({ plan, item, year, onClose, onSave }) {
  const [error, setError] = useState('');
  function submit(event) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    if (!values.note.trim()) return setError('Descreva o resultado registrado.');
    if (values.evidence) {
      try { if (!['https:', 'http:'].includes(new URL(values.evidence).protocol)) throw new Error(); }
      catch { return setError('Use um endereço de evidência iniciado por https:// ou http://.'); }
    }
    onSave({ id: uid(), year: Number(values.year), value: item.metric.valueType === 'status' ? values.value : Number(values.value), note: values.note.trim(), evidence: values.evidence.trim(), at: new Date().toISOString() });
  }
  return <Modal title="Registrar resultado" subtitle={item.metric.name} onClose={onClose}><form onSubmit={submit}><div className="form-body">
    <div className="form-grid"><Field label={item.metric.periodicity === 'final' ? 'Período do resultado' : 'Ano do resultado'}><Select name="year" defaultValue={year} options={[{ value: '', label: 'Selecione' }, ...periods(plan, item).map((period) => ({ value: period, label: item.metric.periodicity === 'final' ? `${plan.start}–${plan.end}` : period }))]} /></Field>{item.metric.valueType === 'status' ? <Field label="Situação da entrega"><Select data-initial-focus="true" name="value" defaultValue="in_progress" required options={[{ value: '', label: 'Selecione' }, ...Object.entries(deliveryStatusLabels).map(([value, text]) => ({ value, label: text }))]} /></Field> : <Field label={`Valor${item.metric.unit ? ` (${item.metric.unit})` : ''}`}><Input data-initial-focus="true" name="value" type="number" min="0" max={item.metric.valueType === 'percentage' ? 100 : undefined} step="any" required /></Field>}</div>
    <Field label="Justificativa / observação"><Textarea name="note" rows="3" required maxLength={2000} placeholder="Descreva o resultado e o contexto da medição." /></Field>
    <Field label="Link da evidência (opcional)"><Input name="evidence" type="url" maxLength={2000} placeholder="https://…" /></Field>
    <p className="hint">Um novo registro atualiza o resultado do período e preserva os registros anteriores.</p>
  </div><FormEnd onClose={onClose} submit="Salvar resultado" error={error} /></form></Modal>;
}

export function TargetsForm({ plan, item, onClose, onSave }) {
  function submit(event) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    onSave(Object.fromEntries(periods(plan, item).map((period) => [period, values[period] === '' ? null : item.metric.valueType === 'status' ? values[period] : Number(values[period])] )));
  }
  return <Modal title={item.metric.periodicity === 'final' ? 'Editar meta do ciclo' : 'Editar metas anuais'} subtitle={`${item.metric.name}${item.metric.unit ? ` · ${item.metric.unit}` : ''}`} onClose={onClose}><form onSubmit={submit}><div className="form-body">
    <p className="hint">Campo vazio significa sem meta definida; zero é preservado como um valor válido.</p>
    <div className="form-grid three">{periods(plan, item).map((period) => <Field key={period} label={item.metric.periodicity === 'final' ? `Ciclo ${plan.start}–${plan.end}` : `Meta de ${period}`}>{item.metric.valueType === 'status' ? <Select name={period} defaultValue={item.metric.targets[period] ?? ''} options={[{ value: '', label: 'Sem meta definida' }, ...Object.entries(deliveryStatusLabels).map(([value, text]) => ({ value, label: text }))]} /> : <Input name={period} type="number" min="0" max={item.metric.valueType === 'percentage' ? 100 : undefined} step="any" defaultValue={item.metric.targets[period] ?? ''} />}</Field>)}</div>
  </div><FormEnd onClose={onClose} submit="Salvar metas" /></form></Modal>;
}

export function ReviewForm({ item, decision, onClose, onSave }) {
  const [error, setError] = useState('');
  function submit(event) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget));
    if (decision === 'changes_requested' && !values.note.trim()) return setError('Informe o que precisa ser corrigido.');
    onSave({ status: decision, note: values.note.trim() });
  }
  const returning = decision === 'changes_requested';
  return <Modal title={returning ? 'Solicitar correção' : 'Validar informações'} subtitle={item.title} onClose={onClose}><form onSubmit={submit}><div className="form-body">
    <Field label={returning ? 'Correções necessárias' : 'Observação da validação'}><Textarea name="note" rows="4" required={returning} maxLength={400} placeholder={returning ? 'Descreva objetivamente o que precisa ser ajustado.' : 'Registre uma observação, se necessário.'} /></Field>
  </div><FormEnd onClose={onClose} submit={returning ? 'Devolver para correção' : 'Confirmar validação'} error={error} /></form></Modal>;
}
