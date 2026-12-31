// Shared by the API and static pages. Answers and model solutions stay on the server.
const WITHHELD = new Set(['solution', 'explanation']);

/** @param {string} slug @param {{questions: any[], [key: string]: any}} quiz */
export function publicQuiz(slug, quiz) {
  return {
    slug, title: quiz.title, topic: quiz.topic, difficulty: quiz.difficulty, description: quiz.description, module: quiz.module || null,
    questions: quiz.questions.map((q) => ({ id: q.id, type: q.type, text: q.text, options: q.options, choose: q.type === 'multiple' ? 'any' : 'one' }))
  };
}

/** @param {string} slug @param {Record<string, any>} problem @param {Record<string, string>} sqlData */
export function publicProblem(slug, problem, sqlData = {}) {
  const data = problem.language === 'sql' ? { data: sqlData[problem.dataset] } : {};
  return { slug, language: problem.language || 'python', ...Object.fromEntries(Object.entries(problem).filter(([field]) => !WITHHELD.has(field))), ...data };
}
