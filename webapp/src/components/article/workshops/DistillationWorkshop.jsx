import ProjectWorkshop from './ProjectWorkshop.jsx';
import chapters from './distillationChapters.json';

const config = {
  episode: 17,
  recording: 'kd17',
  title: 'Knowledge Distillation Explained',
  format: 'Concept lesson',
  duration: '1:08:00',
  bundle: 'Distillation-Workshop.zip',
  lab: 'distillation-lab',
  hint: 'Try “temperature” or “escalation”',
  sourceTitle: 'Python demo',
  sourceDescription: 'Calculate the loss and verify each student update',
  sheetDescription: 'Scores, KL divergence, gradient and cost formulas',
  assignmentDescription: 'Two experiments and 16 chapter exercises with solutions',
  bundleDescription: 'Offline simulator, illustrated guide, Python example, practice questions and captions',
  reference: {
    href: 'https://arxiv.org/pdf/1503.02531',
    label: 'Distilling the Knowledge in a Neural Network',
    detail: 'Follow the two temperature settings in section 2'
  }
};

export default function DistillationWorkshop() {
  return <ProjectWorkshop config={config} chapters={chapters} />;
}
