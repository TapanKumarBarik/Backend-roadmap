import { h } from '../dom.js';

export const SHEET = 'ml';

/** Interactive SLSA supply-chain verification & admission gate explorer. */
export function mount(body) {
  const state = { sbom: true, cosign: true, slsaProv: true, noCritCve: true };

  const mkToggle = (label, key) => h('button', {
    class: 'ui-btn ui-btn--sm',
    type: 'button',
    onClick: () => { state[key] = !state[key]; render(); }
  }, label);

  const bSbom = mkToggle('SBOM Attached', 'sbom');
  const bCosign = mkToggle('Cosign Signed', 'cosign');
  const bSlsa = mkToggle('SLSA Provenance', 'slsaProv');
  const bCve = mkToggle('0 Critical CVEs', 'noCritCve');

  const controls = h('div', { class: 'lec-controls' },
    h('div', { class: 'lec-field' }, h('span', {}, 'Artifact Attestations'), h('div', { class: 'lec-seg', role: 'group', 'aria-label': 'Supply chain attestations' }, bSbom, bCosign, bSlsa, bCve))
  );

  const cells = ['SLSA Track', 'Signature Check', 'CVE Gate', 'Cluster Admission'].map((n) => ({ span: h('span', {}, n), value: h('b') }));
  const grid = h('div', { class: 'mlfit__grid4' }, ...cells.map((c) => h('div', { class: 'mlfit__cell' }, c.span, c.value)));
  const status = h('p', { class: 'lec-step__caption', role: 'status', 'aria-atomic': 'true' });

  body.replaceChildren(controls, grid, status);

  function render() {
    bSbom.setAttribute('aria-pressed', String(state.sbom));
    bCosign.setAttribute('aria-pressed', String(state.cosign));
    bSlsa.setAttribute('aria-pressed', String(state.slsaProv));
    bCve.setAttribute('aria-pressed', String(state.noCritCve));

    const slsa = state.slsaProv && state.cosign ? 'SLSA Build L3' : state.slsaProv ? 'SLSA Build L2' : 'Unverified (L0)';
    const admit = state.cosign && state.slsaProv && state.noCritCve;

    cells[0].value.textContent = slsa;
    cells[1].value.textContent = state.cosign ? 'Verified (Rekor)' : 'Missing / Failed';
    cells[2].value.textContent = state.noCritCve ? 'Pass' : 'Blocked (CVE)';
    cells[3].value.textContent = admit ? 'ADMIT' : 'DENY (Policy)';
    status.textContent = admit
      ? `Image passes Kyverno/Sigstore admission (${slsa}${state.sbom ? ' + SBOM indexed' : ''}).`
      : 'Admission controller blocks deployment: unsigned image, missing provenance, or critical CVE.';
  }

  render();
}
