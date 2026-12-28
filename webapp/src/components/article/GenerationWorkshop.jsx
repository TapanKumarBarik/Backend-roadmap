import { experiments } from '../../lib/curriculum/generationWorkshop.js';
import VideoWorkshop from './VideoWorkshop.jsx';

export default function GenerationWorkshop({ replay }) {
  return <VideoWorkshop experiments={experiments} replay={replay} label="Text generation workshop" resources={<>
      <a href="/notes/genai/how-llms-generate-text.pdf" target="_blank" rel="noopener noreferrer">Revision PDF ↗</a>
      <a href="/downloads/genai/sampler.py" download>Python code ↓</a>
      <a href="/downloads/genai/generation-workshop.zip" download>Offline labs ↓</a>
      <a href="https://arxiv.org/pdf/1904.09751#page=4" target="_blank" rel="noopener noreferrer">Nucleus sampling paper ↗</a>
    </>}>
      <a href="/genai/14-inference-and-serving-vllm/03-the-kv-cache/">← KV cache</a>
      <a href="/genai/01-tokens-and-language-modeling/00-what-is-a-token/">Next concept · Tokenization →</a>
  </VideoWorkshop>;
}
