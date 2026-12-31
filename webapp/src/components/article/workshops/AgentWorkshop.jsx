import ProjectWorkshop from './ProjectWorkshop.jsx';
import chapters from './agentChapters.json';

const config = {
  episode: 13,
  recording: 'agent13',
  title: 'Build an AI Agent From Scratch in Python',
  duration: '1:45:05',
  bundle: 'Agent-Workshop.zip',
  lab: 'trip-agent-lab',
  sourceDescription: 'Final source, tests, FastAPI service and Dockerfile',
  reference: {
    href: 'https://arxiv.org/pdf/2210.03629#page=2',
    label: 'ReAct paper',
    detail: 'Figure 1, discussed in chapter 8'
  }
};

export default function AgentWorkshop({ replay }) {
  return <ProjectWorkshop replay={replay} config={config} chapters={chapters} />;
}
