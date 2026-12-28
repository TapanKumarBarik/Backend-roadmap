import { experiments } from '../../lib/curriculum/tokenWorkshop.js';
import VideoWorkshop from './VideoWorkshop.jsx';

export default function TokenWorkshop({ replay }) {
  return <VideoWorkshop experiments={experiments} replay={replay} label="Tokenization and embeddings workshop" resources={<>
      <a href="/notes/genai/tokenization-and-embeddings.pdf" target="_blank" rel="noopener noreferrer">Revision PDF ↗</a>
      <a href="/downloads/genai/workshop.py" download>Python code ↓</a>
      <a href="/downloads/genai/tokenization-workshop.zip" download>Offline labs ↓</a>
      <a href="https://arxiv.org/pdf/1508.07909#page=4" target="_blank" rel="noopener noreferrer">BPE paper ↗</a>
      <a href="https://arxiv.org/pdf/1908.10084#page=3" target="_blank" rel="noopener noreferrer">Sentence-BERT ↗</a>
    </>}>
      <a href="/genai/00-genai-foundations/08-how-llms-actually-generate-text/">← How LLMs generate text</a>
      <a href="/genai/05-gpus-and-genai-hardware/08-flashattention-and-memory-efficient-kernels/">Next concept · FlashAttention →</a>
  </VideoWorkshop>;
}
