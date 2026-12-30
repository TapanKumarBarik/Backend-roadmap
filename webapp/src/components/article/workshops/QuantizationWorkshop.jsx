import ProjectWorkshop from './ProjectWorkshop.jsx';
import chapters from './quantizationChapters.json';

const config = {
  episode: 16,
  recording: 'q16',
  title: 'Quantization Explained — FP32, FP16, INT8 and INT4',
  format: 'Concept lesson',
  duration: '1:08:00',
  bundle: 'Quantization-Workshop.zip',
  lab: 'quantization-lab',
  hint: 'Try “clipping” or “failures”',
  sourceTitle: 'Python demo',
  sourceDescription: 'Check integer codes, ticket scores and cache sizes',
  sheetDescription: 'One page of formulas, bit layouts and memory estimates',
  assignmentDescription: 'Two experiments and 16 chapter exercises with solutions',
  bundleDescription: 'Offline simulator, guide, practice questions, Python demo and captions',
  reference: {
    href: 'https://arxiv.org/pdf/1712.05877',
    label: 'Integer-only inference',
    detail: 'Decode an integer using equation 1 in Jacob et al.'
  }
};

export default function QuantizationWorkshop() {
  return <ProjectWorkshop config={config} chapters={chapters} />;
}
