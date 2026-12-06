import { useEffect, useMemo, useRef, useState } from 'react';
import { usePageTitle } from '../../hooks/usePageTitle.js';
import { useLoader } from '../../hooks/useLoader.js';
import { COMPONENT_TYPES, EDGE_KINDS, evaluateRubric } from '../../lib/practice/whiteboardReviewer.js';
import { MAX_INSTANCES, SIM_KINDS, stressTest } from '../../lib/practice/designSim.js';
import { fetchMyWhiteboard, fetchSharedWhiteboard, fetchWhiteboardProblems, saveMyWhiteboard } from '../../lib/practice/whiteboardApi.js';
import { readJson, writeJson } from '../../lib/storage.js';
import { DIFFICULTY } from '../../config/practice.js';
import { Button } from '../ui/Button.jsx';
import { Card } from '../ui/Card.jsx';
import Loading from '../common/Loading.jsx';
import StressPanel, { StressStrip, fmtRate } from './StressPanel.jsx';
import '../../styles/stress.css';

const NODE_W = 118;
const NODE_H = 52;
const DEFAULT_LOAD = { rps: 5000, readRatio: 0.8 };
const REDUCED = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)').matches : false;
const instancesOf = (n) => (Number.isFinite(Number(n.replicas)) ? Math.max(1, Math.min(MAX_INSTANCES, Math.round(Number(n.replicas)))) : 1);
const PRETTY = (n) => n.toLocaleString('en-US');
const LOCAL_KEY = 'docs.whiteboard.';

const DEFAULT_MODEL = {
  nodes: [
    { id: 'n1', kind: 'client', label: 'Client', x: 36, y: 150 },
    { id: 'n2', kind: 'service', label: 'Service', x: 260, y: 150 },
    { id: 'n3', kind: 'db', label: 'Database', x: 480, y: 150 }
  ],
  edges: [
    { id: 'e1', from: 'n1', to: 'n2', kind: 'write' },
    { id: 'e2', from: 'n2', to: 'n3', kind: 'write' }
  ]
};

export default function WhiteboardView({ slug, user, onLogin, onBack, onOpenFile }) {
  usePageTitle('System Design Whiteboard');
  const isShare = slug && slug.startsWith('share/');
  const shareId = isShare ? slug.slice(6) : null;

  const { data } = useLoader(fetchWhiteboardProblems, []);
  const problems = useMemo(() => (data && data.problems) || [], [data]);
  const [problemId, setProblemId] = useState('wb-url-shortener');
  const problem = useMemo(() => problems.find((p) => p.id === problemId) || problems[0] || null, [problems, problemId]);

  const [model, setModel] = useState(DEFAULT_MODEL);
  const [selectedId, setSelectedId] = useState(null);
  const [connectingFrom, setConnectingFrom] = useState(null);
  const [edgeKind, setEdgeKind] = useState('read');
  const [review, setReview] = useState(null);
  const [shared, setShared] = useState(false);
  const [shareUrl, setShareUrl] = useState('');
  const [saveMsg, setSaveMsg] = useState('');
  const [saving, setSaving] = useState(false);
  const [stress, setStress] = useState(false);
  const [scenarioId, setScenarioId] = useState('normal');
  const [playing, setPlaying] = useState(false);

  const svgRef = useRef(null);
  const dragRef = useRef(null);

  // The stress test is cheap, so it re-runs on every change of the design: move a slider and the scores move with it.
  const load = (problem && problem.load) || DEFAULT_LOAD;
  const test = useMemo(() => (stress ? stressTest(model, load) : null), [stress, model, load.rps, load.readRatio]); // eslint-disable-line react-hooks/exhaustive-deps

  // "Play the scenarios": move to the next scenario every few seconds, so the design can be watched going through them. Picking one by hand stops it.
  const playIds = test ? test.runs.filter((r) => !r.skipped).map((r) => r.scenario.id).join(',') : '';
  useEffect(() => {
    if (!playing || !playIds) return undefined;
    const ids = playIds.split(',');
    const t = setInterval(() => setScenarioId((cur) => ids[(Math.max(0, ids.indexOf(cur)) + 1) % ids.length]), 3500);
    return () => clearInterval(t);
  }, [playing, playIds]);
  const pickScenario = (id) => { setPlaying(false); setScenarioId(id); };

  useEffect(() => {
    if (slug && !isShare && problems.some((p) => p.id === slug)) setProblemId(slug);
  }, [slug, isShare, problems]);

  useEffect(() => {
    if (!problem && !shareId) return;
    let cancelled = false;
    setReview(null);
    setSaveMsg('');
    if (shareId) {
      fetchSharedWhiteboard(shareId).then(
        ({ design }) => {
          if (cancelled || !design) return;
          setProblemId(design.problemId);
          setModel(design.model || DEFAULT_MODEL);
          setShared(true);
        },
        () => { if (!cancelled) setSaveMsg('Shared design not found.'); }
      );
      return () => { cancelled = true; };
    }
    if (user && problem) {
      fetchMyWhiteboard(problem.id).then(({ design }) => {
        if (cancelled) return;
        if (design && design.model) {
          setModel(design.model);
          setShared(design.shared);
          setShareUrl(design.shared ? `${window.location.origin}/#__practice/whiteboard/share/${design.id}` : '');
        } else {
          setModel(readJson(`${LOCAL_KEY}${problem.id}`, DEFAULT_MODEL));
          setShared(false);
          setShareUrl('');
        }
      });
    } else if (problem) {
      setModel(readJson(`${LOCAL_KEY}${problem.id}`, DEFAULT_MODEL));
      setShared(false);
      setShareUrl('');
    }
    return () => { cancelled = true; };
  }, [problem, shareId, user]);

  if (!data || !problem) return <div id="empty" className="pr-screen"><Loading /></div>;

  const addComponent = (type) => {
    const idx = model.nodes.length;
    const id = `n${Date.now().toString(36)}${idx}`;
    const x = 60 + ((idx * 47) % 440);
    const y = 50 + ((idx * 39) % 240);
    setModel((m) => ({ ...m, nodes: [...m.nodes, { id, kind: type.kind, label: type.label, x, y, replicas: 1 }] }));
    setSelectedId(id);
  };

  const removeSelected = () => {
    if (!selectedId) return;
    setModel((m) => ({
      nodes: m.nodes.filter((n) => n.id !== selectedId),
      edges: m.edges.filter((e) => e.from !== selectedId && e.to !== selectedId && e.id !== selectedId)
    }));
    setSelectedId(null);
  };

  const handleNodeClick = (node) => {
    if (connectingFrom) {
      if (connectingFrom !== node.id) {
        const edgeId = `e${Date.now().toString(36)}`;
        setModel((m) => ({ ...m, edges: [...m.edges, { id: edgeId, from: connectingFrom, to: node.id, kind: edgeKind }] }));
      }
      setConnectingFrom(null);
      return;
    }
    setSelectedId(node.id);
  };

  const startDrag = (e, node) => {
    if (connectingFrom) return;
    e.stopPropagation();
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const scaleX = 720 / rect.width;
    const scaleY = 360 / rect.height;
    dragRef.current = {
      id: node.id,
      offsetX: (e.clientX - rect.left) * scaleX - node.x,
      offsetY: (e.clientY - rect.top) * scaleY - node.y,
      scaleX,
      scaleY,
      rect
    };
  };

  const onPointerMove = (e) => {
    const d = dragRef.current;
    if (!d) return;
    const x = Math.max(8, Math.min(720 - NODE_W - 8, Math.round((e.clientX - d.rect.left) * d.scaleX - d.offsetX)));
    const y = Math.max(8, Math.min(360 - NODE_H - 8, Math.round((e.clientY - d.rect.top) * d.scaleY - d.offsetY)));
    setModel((m) => ({ ...m, nodes: m.nodes.map((n) => (n.id === d.id ? { ...n, x, y } : n)) }));
  };

  const stopDrag = () => { dragRef.current = null; };

  const setInstances = (id, next) => {
    setModel((m) => ({ ...m, nodes: m.nodes.map((n) => (n.id === id ? { ...n, replicas: Math.max(1, Math.min(MAX_INSTANCES, next)) } : n)) }));
  };
  const setEdgeKindOf = (id, kind) => setModel((m) => ({ ...m, edges: m.edges.map((e) => (e.id === id ? { ...e, kind } : e)) }));

  const runCheck = () => {
    setReview(evaluateRubric(model, problem.rubric));
  };

  const handleSave = async (nextShared = shared) => {
    writeJson(`${LOCAL_KEY}${problem.id}`, model);
    if (!user) {
      setSaveMsg('Saved in this browser. Sign in to sync and share.');
      return;
    }
    setSaving(true);
    setSaveMsg('');
    try {
      const { design } = await saveMyWhiteboard(problem.id, { title: problem.title, model, shared: nextShared });
      setShared(design.shared);
      setShareUrl(design.shared ? `${window.location.origin}/#__practice/whiteboard/share/${design.id}` : '');
      setSaveMsg(design.shared ? 'Saved and shared.' : 'Saved to your account.');
    } catch (err) {
      setSaveMsg(err && err.message ? err.message : 'Could not save design.');
    } finally {
      setSaving(false);
    }
  };

  const nodeById = new Map(model.nodes.map((n) => [n.id, n]));
  const selectedNode = model.nodes.find((n) => n.id === selectedId) || null;
  const selectedEdge = model.edges.find((e) => e.id === selectedId) || null;
  const activeRun = test && test.runs.find((r) => !r.skipped && r.scenario.id === scenarioId);
  const sim = test ? (activeRun ? activeRun.sim : test.base) : null;
  const flows = new Map(sim ? sim.edgeList.map((e) => [e.id, e]) : []);

  return (
    <div id="empty" className="pr-screen">
      <button type="button" className="back-link" onClick={onBack}>&larr; Practice</button>
      <h2>System Design Whiteboard</h2>
      <p className="home-sub">Place components, connect them, say how many instances each one has, then press Stress test: your design runs under peak traffic, a launch-day spike and failures, and you watch where it gives out.</p>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-2)', alignItems: 'center', margin: 'var(--space-3) 0' }}>
        <label htmlFor="wb-problem-select" style={{ fontWeight: 600 }}>Problem:</label>
        <select
          id="wb-problem-select"
          className="ui-input"
          value={problem.id}
          onChange={(e) => setProblemId(e.target.value)}
          disabled={Boolean(shareId)}
        >
          {problems.map((p) => (
            <option key={p.id} value={p.id}>{p.title} ({DIFFICULTY[p.difficulty] || p.difficulty})</option>
          ))}
        </select>
        <Button size="sm" variant="primary" aria-pressed={stress} onClick={() => { setStress(!stress); setScenarioId('normal'); setPlaying(false); }}>{stress ? 'Hide stress test' : 'Stress test'}</Button>
        <Button size="sm" variant="secondary" onClick={runCheck}>Check design</Button>
        <Button size="sm" variant="secondary" loading={saving} onClick={() => handleSave(shared)}>Save</Button>
        {user ? (
          <Button size="sm" variant="ghost" onClick={() => handleSave(!shared)}>{shared ? 'Unshare' : 'Share link'}</Button>
        ) : (
          <button type="button" className="signin-link" onClick={onLogin}>Sign in to save &amp; share</button>
        )}
      </div>

      <Card style={{ padding: 'var(--space-3) var(--space-4)', marginBottom: 'var(--space-3)' }}>
        <p style={{ margin: 0 }}>{problem.prompt}</p>
        {saveMsg && <p className="pr-note" style={{ margin: '6px 0 0' }} role="status">{saveMsg}</p>}
        {shareUrl && <p className="pr-note" style={{ margin: '4px 0 0' }}>Share URL: <code>{shareUrl}</code></p>}
      </Card>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', marginBottom: 'var(--space-3)', alignItems: 'center' }}>
        {COMPONENT_TYPES.map((t) => (
          <Button key={t.kind} size="sm" variant="ghost" onClick={() => addComponent(t)}>+ {t.short}</Button>
        ))}
        <span style={{ marginLeft: 'auto', display: 'inline-flex', gap: '6px', alignItems: 'center' }}>
          <select className="ui-input" aria-label="Edge label" value={edgeKind} onChange={(e) => setEdgeKind(e.target.value)}>
            {EDGE_KINDS.map((k) => <option key={k.kind} value={k.kind}>{k.label}</option>)}
          </select>
          <Button size="sm" variant={connectingFrom ? 'primary' : 'secondary'} onClick={() => setConnectingFrom(connectingFrom ? null : (selectedId || (model.nodes[0] && model.nodes[0].id) || null))}>
            {connectingFrom ? 'Click target box…' : 'Connect'}
          </Button>
          <Button size="sm" variant="ghost" disabled={!selectedId} onClick={removeSelected}>Delete</Button>
          <Button size="sm" variant="ghost" onClick={() => { setModel(DEFAULT_MODEL); setReview(null); }}>Reset</Button>
        </span>
      </div>

      {test && <StressStrip test={test} scenarioId={scenarioId} onPick={pickScenario} playing={playing} onPlay={() => setPlaying(!playing)} />}

      <div className="wb-inspector" aria-live="polite">
        {selectedNode && (
          <>
            <strong>{selectedNode.label}</strong>
            <span className="wb-inspector__kind">{(SIM_KINDS[selectedNode.kind] || {}).label || selectedNode.kind}</span>
            <span className="wb-stepper" role="group" aria-label={`Instances of ${selectedNode.label}`}>
              <button type="button" aria-label="One fewer instance" disabled={instancesOf(selectedNode) <= 1} onClick={() => setInstances(selectedNode.id, instancesOf(selectedNode) - 1)}>&minus;</button>
              <output>{instancesOf(selectedNode)} {instancesOf(selectedNode) === 1 ? 'instance' : 'instances'}</output>
              <button type="button" aria-label="One more instance" disabled={instancesOf(selectedNode) >= MAX_INSTANCES} onClick={() => setInstances(selectedNode.id, instancesOf(selectedNode) + 1)}>+</button>
            </span>
            {SIM_KINDS[selectedNode.kind] && selectedNode.kind !== 'client' && (
              <small>Each handles about {SIM_KINDS[selectedNode.kind].r === SIM_KINDS[selectedNode.kind].w ? `${PRETTY(SIM_KINDS[selectedNode.kind].w)} requests a second` : `${PRETTY(SIM_KINDS[selectedNode.kind].r)} reads or ${PRETTY(SIM_KINDS[selectedNode.kind].w)} writes a second`}.</small>
            )}
          </>
        )}
        {selectedEdge && (
          <>
            <strong>Arrow</strong>
            <label className="wb-inspector__kind">Carries
              <select className="ui-input" value={selectedEdge.kind} onChange={(e) => setEdgeKindOf(selectedEdge.id, e.target.value)}>
                {EDGE_KINDS.map((k) => <option key={k.kind} value={k.kind}>{k.label}</option>)}
              </select>
            </label>
            <small>read: only reads. write: only writes. sync: both. async: a background copy of the writes (a queue, a replica catching up).</small>
          </>
        )}
        {!selectedNode && !selectedEdge && <small>Click a box to give it more instances, or an arrow to change what it carries.</small>}
      </div>

      <svg
        ref={svgRef}
        viewBox="0 0 720 360"
        onPointerMove={onPointerMove}
        onPointerUp={stopDrag}
        onPointerLeave={stopDrag}
        style={{ width: '100%', maxWidth: '880px', height: 'auto', border: '1px solid var(--border)', borderRadius: 'var(--r-lg)', background: 'var(--bg-sunken)', touchAction: 'none', display: 'block' }}
        role="img"
        aria-label="System design architecture whiteboard"
      >
        <defs>
          <marker id="wb-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
            <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--fg-muted)" />
          </marker>
        </defs>

        {model.edges.map((edge) => {
          const a = nodeById.get(edge.from);
          const b = nodeById.get(edge.to);
          if (!a || !b) return null;
          const x1 = a.x + NODE_W / 2;
          const y1 = a.y + NODE_H / 2;
          const x2 = b.x + NODE_W / 2;
          const y2 = b.y + NODE_H / 2;
          const mx = (x1 + x2) / 2;
          const my = (y1 + y2) / 2;
          const ef = flows.get(edge.id);
          const user = ef ? ef.r + ef.w : 0;
          const rate = user || (ef ? ef.bg : 0);
          const target = sim && sim.nodes.get(edge.to);
          const bad = Boolean(target && (target.status === 'over' || target.status === 'down'));
          const width = sim ? 1.4 + Math.min(4.5, Math.log10(1 + rate / 150) * 2.4) : (selectedId === edge.id ? 2.4 : 1.6);
          const label = sim && rate > 0 ? `${edge.kind} · ${fmtRate(rate)}/s` : edge.kind;
          const dots = !REDUCED && sim && rate > 1 ? Math.max(1, Math.min(6, 1 + Math.floor(Math.log2(Math.max(1, rate) / 100)))) : 0;
          const pid = `wb-path-${edge.id}`;
          const lw = 14 + label.length * 5.4;
          return (
            <g key={edge.id} onClick={() => setSelectedId(edge.id)} style={{ cursor: 'pointer' }}>
              <path
                id={pid}
                d={`M${x1} ${y1} L${x2} ${y2}`}
                fill="none"
                stroke={selectedId === edge.id ? 'var(--accent)' : bad ? 'var(--danger)' : 'var(--border-strong)'}
                strokeWidth={width}
                strokeDasharray={edge.kind === 'async' ? '5 4' : undefined}
                markerEnd="url(#wb-arrow)"
              />
              {Array.from({ length: dots }, (_, i) => (
                <circle key={i} r="3.4" className={`wb-dot${bad ? ' is-bad' : user ? '' : ' is-bg'}`}>
                  <animateMotion dur="2.4s" begin={`${-(2.4 * i) / dots}s`} repeatCount="indefinite"><mpath href={`#${pid}`} /></animateMotion>
                </circle>
              ))}
              <rect x={mx - lw / 2} y={my - 9} width={lw} height="16" rx="4" fill="var(--bg-raised)" stroke="var(--border-subtle)" />
              <text x={mx} y={my + 3} textAnchor="middle" fontSize="10" fill="var(--fg-muted)">{label}</text>
            </g>
          );
        })}

        {sim && sim.edgeList.filter((e) => e.virtual && e.r > 1).map((e) => {
          const a = nodeById.get(e.from);
          const b = nodeById.get(e.to);
          if (!a || !b) return null;
          const x1 = a.x + NODE_W / 2; const y1 = a.y + NODE_H / 2; const x2 = b.x + NODE_W / 2; const y2 = b.y + NODE_H / 2;
          return (
            <g key={e.id} pointerEvents="none">
              <line x1={x1} y1={y1} x2={x2} y2={y2} className="wb-miss" />
              <text x={(x1 + x2) / 2} y={(y1 + y2) / 2 - 6} textAnchor="middle" fontSize="10" fill="var(--fg-muted)">misses {fmtRate(e.r)}/s</text>
            </g>
          );
        })}

        {model.nodes.map((node) => {
          const isSel = selectedId === node.id || connectingFrom === node.id;
          const ns = sim && sim.nodes.get(node.id);
          const status = ns ? ns.status : null;
          const inst = instancesOf(node);
          const util = ns && Number.isFinite(ns.util) ? ns.util : null;
          return (
            <g
              key={node.id}
              transform={`translate(${node.x}, ${node.y})`}
              onPointerDown={(e) => startDrag(e, node)}
              onClick={() => handleNodeClick(node)}
              style={{ cursor: connectingFrom ? 'crosshair' : 'grab' }}
            >
              <rect
                width={NODE_W}
                height={NODE_H}
                rx="8"
                className={`wb-node${status ? ` is-${status}` : ''}${isSel ? ' is-sel' : ''}`}
              />
              <text x={8} y={16} fontSize="10" fontWeight="700" fill="var(--accent)">
                {node.kind.toUpperCase()}
                {(inst > 1 || sim) && node.kind !== 'client' && <tspan fill="var(--fg-muted)"> &times;{inst}</tspan>}
              </text>
              <text x={NODE_W / 2} y={33} textAnchor="middle" fontSize="12" fill="var(--fg)">
                {node.label}
              </text>
              {ns && node.kind !== 'client' && (
                <>
                  <text x={NODE_W - 8} y={16} textAnchor="end" fontSize="10" fontWeight="700" className={`wb-util is-${status}`}>
                    {status === 'down' ? 'DOWN' : status === 'idle' ? 'idle' : `${Math.round((util || 0) * 100)}%`}
                  </text>
                  <rect x={8} y={NODE_H - 13} width={NODE_W - 16} height="5" className="wb-track" />
                  <rect x={8} y={NODE_H - 13} width={Math.max(0, Math.min(1, util || 0)) * (NODE_W - 16)} height="5" className={`wb-fill is-${status}`} />
                </>
              )}
              {status === 'down' && <path d={`M10 8 L${NODE_W - 10} ${NODE_H - 8} M${NODE_W - 10} 8 L10 ${NODE_H - 8}`} className="wb-cross" />}
            </g>
          );
        })}
      </svg>

      {test && (
        <StressPanel model={model} test={test} problem={problem} scenarioId={scenarioId} onPick={pickScenario} onOpenFile={onOpenFile} />
      )}

      {review && (
        <section className="me-section" style={{ marginTop: 'var(--space-5)' }} aria-label="Architecture review">
          <h3>Design Review ({review.present.length}/{review.findings.length} checks passed)</h3>
          <ul className="me-list">
            {review.findings.map((f) => (
              <li key={f.id}>
                <span className="pr-badge" style={{
                  background: f.status === 'pass' ? 'var(--signal-bg)' : undefined,
                  color: f.status === 'risky' ? 'var(--danger)' : undefined
                }}>
                  {f.status === 'pass' ? 'Present' : f.status === 'risky' ? 'Risky' : 'Missing'}
                </span>
                <span><strong>{f.label}:</strong> {f.detail}</span>
                {f.lesson && (
                  <small>
                    <button type="button" className="link" onClick={() => onOpenFile(f.lesson)}>Read lesson &rarr;</button>
                  </small>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
