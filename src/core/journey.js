import { groupsOf } from './checklists.js';
import { tableContents } from './tables.js';

// El recorrido se deriva del trabajo guardado. No tiene puntos, fechas ni progreso propios.
export function tableJourney(table, state) {
  const stages = (table.lists ?? []).flatMap(list => groupsOf(list).map(group => ({
    id: JSON.stringify(['list', list.id, group.name]),
    kind: 'list',
    source: list.id,
    title: group.name || list.name,
    context: group.name ? list.name : 'Lista de esta mesa',
    done: group.done,
    total: group.items.length,
    next: group.items.find(item => !item.done)?.text ?? null
  })));
  const { goals } = tableContents(table, state);
  for (const goal of goals) {
    // Sellar una postal es su último paso. Una postal cumplida ya alcanzó su destino,
    // incluso si se selló sin marcar antes todas sus paradas.
    const total = goal.steps.length + 1;
    stages.push({
      id: JSON.stringify(['goal', goal.id]),
      kind: 'goal',
      source: goal.id,
      title: goal.title,
      context: 'Meta de Hope',
      done: goal.achieved ? total : goal.steps.filter(step => step.done).length,
      total,
      next: goal.achieved ? null : goal.steps.find(step => !step.done)?.text ?? 'Marcar la postal como cumplida'
    });
  }
  const done = stages.reduce((sum, stage) => sum + stage.done, 0);
  const total = stages.reduce((sum, stage) => sum + stage.total, 0);
  const firstPending = stages.findIndex(stage => stage.done < stage.total);
  const complete = total > 0 && firstPending === -1;
  const current = firstPending === -1 ? null : stages[firstPending];
  // Avanzar fuera de orden sí cuenta, pero no hace cruzar una etapa que sigue pendiente.
  const position = complete ? stages.length : current ? firstPending + current.done / current.total : 0;
  return {
    stages,
    done,
    total,
    percent: total ? Math.floor(done / total * 100) : 0,
    completed: stages.filter(stage => stage.done === stage.total).length,
    current,
    currentIndex: firstPending,
    position,
    complete
  };
}
