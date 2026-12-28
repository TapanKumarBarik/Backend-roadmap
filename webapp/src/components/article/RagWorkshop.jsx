import { experiments } from '../../lib/curriculum/ragWorkshop.js';
import VideoWorkshop from './VideoWorkshop.jsx';

export default function RagWorkshop({ replay }) {
  return <VideoWorkshop experiments={experiments} replay={replay} label="RAG from scratch workshop" resources={<>
      <a href="/notes/genai/rag-from-scratch.pdf" target="_blank" rel="noopener noreferrer">Revision PDF ↗</a>
      <a href="/downloads/genai/rag.py" download>Python code ↓</a>
      <a href="/downloads/genai/rag-workshop.zip" download>Offline labs ↓</a>
      <a href="https://arxiv.org/pdf/2005.11401#page=2" target="_blank" rel="noopener noreferrer">RAG paper ↗</a>
      <a href="https://arxiv.org/pdf/2307.03172" target="_blank" rel="noopener noreferrer">Lost in the Middle ↗</a>
    </>}>
      <a href="/genai/14-inference-and-serving-vllm/07-pagedattention/">← PagedAttention and vLLM</a>
      <a href="/genai/08-embeddings-and-vector-databases/14-hnsw-explained/">Next concept · HNSW →</a>
  </VideoWorkshop>;
}
