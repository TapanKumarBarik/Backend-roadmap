import { experiments } from '../../lib/curriculum/pagedWorkshop.js';
import VideoWorkshop from './VideoWorkshop.jsx';

const colors = { live: '#71edd4', warn: '#ffc586', busy: '#a9caff', empty: '#354d69' };
function BlockGrid({ grid }) {
  const columns = Math.max(...grid.map(([, cells]) => cells.length));
  return <div style={{ font: '600 12px/1.5 var(--mono, monospace)' }}>
    {grid.map(([label, cells]) => <div key={label} style={{
      display: 'grid', gridTemplateColumns: '60px repeat(' + columns + ', minmax(0, 1fr))',
      alignItems: 'center', gap: 3, marginBlock: 4
    }}>
      <span>{label}</span>
      {cells.map(([text, state], i) => <span key={i} style={{
        background: colors[state], color: state === 'empty' ? '#c8d4e5' : '#10223a',
        textAlign: 'center', paddingBlock: 5, borderRadius: 3
      }}>{text}</span>)}
    </div>)}
  </div>;
}

export default function PagedWorkshop({ replay }) {
  return <VideoWorkshop experiments={experiments} replay={replay} Grid={BlockGrid} label="PagedAttention and vLLM workshop" resources={<>
      <a href="/notes/genai/pagedattention.pdf" target="_blank" rel="noopener noreferrer">Revision PDF ↗</a>
      <a href="/downloads/genai/pagedattention.py" download>Python code ↓</a>
      <a href="/downloads/genai/pagedattention-workshop.zip" download>Offline labs ↓</a>
      <a href="https://arxiv.org/pdf/2309.06180#page=6" target="_blank" rel="noopener noreferrer">Original paper ↗</a>
      <a href="https://docs.vllm.ai/en/stable/design/prefix_caching/" target="_blank" rel="noopener noreferrer">vLLM guide ↗</a>
    </>}>
      <a href="/genai/05-gpus-and-genai-hardware/08-flashattention-and-memory-efficient-kernels/">← FlashAttention</a>
      <a href="/genai/09-retrieval-augmented-generation/00-why-rag-exists/">Next concept · RAG →</a>
  </VideoWorkshop>;
}
