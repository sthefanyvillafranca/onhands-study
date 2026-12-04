export function createSession(cards) {
  return {
    queue: cards.map(c => c.id),
    known: [],
    reviews: 0,
    revealed: false,
    total: cards.length
  };
}
export function revealCard(session) {
  return session.queue.length ? {
    ...session,
    revealed: true
  } : session;
}
export function gradeCard(session, grade) {
  if (!session.revealed || !session.queue.length || !['known', 'review'].includes(grade)) return session;
  const [id, ...queue] = session.queue, known = [...session.known];
  let reviews = session.reviews;
  if (grade === 'known') known.push(id);
  else {
    queue.splice(Math.min(3, queue.length), 0, id);
    reviews++;
  }
  return {
    queue,
    known,
    reviews,
    revealed: false,
    total: session.total
  };
}
export function isValidSession(value, cards) {
  if (!value || !Array.isArray(value.queue) || !Array.isArray(value.known) || typeof value.revealed !== 'boolean')
    return false;
  const ids = new Set(cards.map(c => c.id)),
    all = [...value.queue, ...value.known];
  return value.total === cards.length && all.length === ids.size && new Set(all).size === ids.size && all.every(id =>
    ids.has(id)) && Number.isInteger(value.reviews) && value.reviews >= 0;
}
