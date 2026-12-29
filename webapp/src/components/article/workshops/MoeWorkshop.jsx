import ProjectWorkshop from './ProjectWorkshop.jsx';
import chapters from './moeChapters.json';

const config = {
  episode: 15,
  recording: 'moe15',
  title: 'Mixture of Experts Explained',
  format: 'Concept lesson',
  duration: '1:30:00',
  bundle: 'MoE-Workshop.zip',
  lab: 'moe-routing-lab',
  hint: 'Try “overflow” or “softmax”',
  sourceTitle: 'Python demo',
  sourceDescription: 'One small router calculation with built-in tests',
  sheetDescription: 'Routing, capacity, memory and latency formulas',
  assignmentDescription: 'Two experiments and 18 chapter exercises with solutions',
  bundleDescription: 'Offline simulator, worked examples, Python demo, captions and illustrated guide',
  reference: {
    href: 'https://arxiv.org/pdf/2412.19437',
    label: 'DeepSeek-V3 technical report',
    detail: 'Follow the selection and mixing rules in section 2.1.2'
  }
};

export default function MoeWorkshop() {
  return <ProjectWorkshop config={config} chapters={chapters} />;
}
