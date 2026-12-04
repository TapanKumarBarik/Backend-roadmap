// Pure step extraction for Mermaid sequence diagrams and flowcharts.
// Supports optional `%% step: <caption text>` comments directly above a message or edge;
// without a comment, falls back to the arrow's own label or endpoints.

const SEQ_HEADER = /^\s*sequenceDiagram\b/;
const FLOW_HEADER = /^\s*(?:flowchart|graph)\s+(?:TB|TD|BT|RL|LR)\b/;
const STEP_COMMENT = /^\s*%%\s*step:\s*(.+)$/i;

const SEQ_MESSAGE = /^\s*([^\s:;-]+(?:\s+[^\s:;-]+)*?)\s*(?:-->>|->>|-->|->|--x|-x|--\)|-\))\s*[+-]?\s*([^\s:]+)\s*:\s*(.*)$/;
const FLOW_EDGE = /^\s*([A-Za-z0-9_.-]+)(?:\s*(?:\[[^\]]*\]|\([^)]*\)|\{[^}]*\}|\[\/[^/]*\/\]|\(\([^)]*\)\)|\[\[[^\]]*\]\]))?\s*(?:--?>|-\.->|==+>|---|\.-)\s*(?:\|([^|]+)\|)?\s*([A-Za-z0-9_.-]+)/;

function cleanCaption(raw) {
  return String(raw || '')
    .replace(/#59;/g, ';')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/^["']|["']$/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Extract ordered steps from a Mermaid sequence diagram or flowchart source.
 * Returns `{ kind: 'sequence' | 'flowchart', steps: Array<{ caption, from, to, label }> }`
 * or `null` if the diagram is another type or has fewer than 2 steps.
 */
export function extractDiagramSteps(source) {
  if (!source || typeof source !== 'string') return null;
  const lines = source.replace(/\r\n/g, '\n').split('\n');
  let kind = null;
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('%%')) continue;
    if (SEQ_HEADER.test(trimmed)) kind = 'sequence';
    else if (FLOW_HEADER.test(trimmed)) kind = 'flowchart';
    break;
  }
  if (!kind) return null;

  const steps = [];
  let pendingCaption = null;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    const comment = line.match(STEP_COMMENT);
    if (comment) {
      pendingCaption = cleanCaption(comment[1]);
      continue;
    }
    if (line.startsWith('%%')) continue;

    if (kind === 'sequence') {
      const m = line.match(SEQ_MESSAGE);
      if (m) {
        const from = cleanCaption(m[1]);
        const to = cleanCaption(m[2]);
        const label = cleanCaption(m[3]);
        const caption = pendingCaption || (label ? `${from} → ${to}: ${label}` : `${from} → ${to}`);
        steps.push({ caption, from, to, label });
        pendingCaption = null;
      }
    } else if (kind === 'flowchart') {
      if (/^(?:subgraph|end|classDef|class|style|linkStyle|click)\b/i.test(line)) {
        pendingCaption = null;
        continue;
      }
      const m = line.match(FLOW_EDGE);
      if (m) {
        const from = cleanCaption(m[1]);
        const label = cleanCaption(m[2] || '');
        const to = cleanCaption(m[3]);
        const caption = pendingCaption || (label ? `${from} → ${to}: ${label}` : `${from} → ${to}`);
        steps.push({ caption, from, to, label });
        pendingCaption = null;
      }
    }
  }

  return steps.length >= 2 ? { kind, steps } : null;
}
