import { experiments } from '../../lib/curriculum/kvWorkshop.js';
import VideoWorkshop from './VideoWorkshop.jsx';

export default function KvWorkshop({ replay }) {
  return <VideoWorkshop experiments={experiments} replay={replay} label="KV cache workshop" resources={<>
      <a href="/notes/genai/kv-cache.pdf" target="_blank" rel="noopener noreferrer">Revision PDF ↗</a>
      <a href="/downloads/genai/kv-demo.py" download>Python code ↓</a>
      <a href="/downloads/genai/kv-workshop.zip" download>Offline labs ↓</a>
      <a href="https://arxiv.org/pdf/2305.13245#page=2" target="_blank" rel="noopener noreferrer">GQA paper ↗</a>
      <a href="https://arxiv.org/pdf/2309.06180" target="_blank" rel="noopener noreferrer">PagedAttention ↗</a>
    </>}>
      <a href="/genai/00-genai-foundations/06-the-transformer-moment/">← Attention Is All You Need</a>
      <a href="/genai/00-genai-foundations/08-how-llms-actually-generate-text/">Next concept · How LLMs generate text →</a>
  </VideoWorkshop>;
}
