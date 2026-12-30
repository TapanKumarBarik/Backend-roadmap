import ProjectWorkshop from './ProjectWorkshop.jsx';
import chapters from './pruningChapters.json';

const config = {
  episode: 18,
  recording: 'pr18',
  title: 'Pruning and Sparsity Explained',
  format: 'Concept lesson',
  duration: '1:08:00',
  bundle: 'Pruning-Workshop.zip',
  lab: 'pruning-lab',
  hint: 'Try “retries” or “kernel”',
  sourceTitle: 'Python demo',
  sourceDescription: 'Compare six masks and verify the sparse matrix',
  sheetDescription: 'Ranking, storage, speedup and recall formulas',
  assignmentDescription: 'Two experiments and 16 chapter exercises with solutions',
  bundleDescription: 'Offline simulator, illustrated guide, Python example, practice questions and captions',
  reference: {
    href: 'https://arxiv.org/pdf/2306.11695',
    label: 'Wanda · A Simple and Effective Pruning Approach for Large Language Models',
    detail: 'Trace the weight and activation terms in the ranking rule'
  }
};

export default function PruningWorkshop() {
  return <ProjectWorkshop config={config} chapters={chapters} />;
}
