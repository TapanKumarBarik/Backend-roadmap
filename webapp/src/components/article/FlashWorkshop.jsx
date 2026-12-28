import { experiments } from '../../lib/curriculum/flashWorkshop.js';
import VideoWorkshop from './VideoWorkshop.jsx';

export default function FlashWorkshop({ replay }) {
  return <VideoWorkshop experiments={experiments} replay={replay} label="FlashAttention workshop" resources={<>
      <a href="/notes/genai/flashattention.pdf" target="_blank" rel="noopener noreferrer">Revision PDF ↗</a>
      <a href="/downloads/genai/flashattention.py" download>Python code ↓</a>
      <a href="/downloads/genai/flashattention-workshop.zip" download>Offline labs ↓</a>
      <a href="https://arxiv.org/pdf/2205.14135#page=5" target="_blank" rel="noopener noreferrer">Algorithm 1 ↗</a>
      <a href="https://arxiv.org/pdf/2307.08691#page=8" target="_blank" rel="noopener noreferrer">FlashAttention-2 ↗</a>
    </>}>
      <a href="/genai/01-tokens-and-language-modeling/00-what-is-a-token/">← Tokenization and embeddings</a>
      <a href="/genai/14-inference-and-serving-vllm/07-pagedattention/">Next concept · PagedAttention →</a>
  </VideoWorkshop>;
}
