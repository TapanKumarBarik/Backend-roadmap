import { WS } from '../../../config/codeWorkspace.js';
import { EDITOR_THEMES, LIMITS, TAB_SIZES, stepFont } from '../../../lib/practice/workspace/prefs.js';
import { cx } from '../../../lib/cx.js';
import { Button } from '../../ui/Button.jsx';
import { GearIcon } from '../../common/icons.jsx';
import Popover from './Popover.jsx';

/** One choice out of a few, as buttons that say which is pressed. */
function Choice({ label, options, value, onPick }) {
  return (
    <div className="cw-set__row" role="group" aria-label={label}>
      <span className="cw-set__k">{label}</span>
      <span className="cw-seg">
        {options.map((o) => (
          <button key={String(o.id)} type="button" className={cx('cw-seg__b', value === o.id && 'is-on')} aria-pressed={value === o.id} onClick={() => onPick(o.id)}>{o.label}</button>
        ))}
      </span>
    </div>
  );
}

/** The editor's size, tab, wrapping and colours, and the layout reset, in one small panel (kept on this device). */
export default function EditorSettings({ prefs, change, reset }) {
  return (
    <Popover label={WS.settings.open} icon={<GearIcon aria-hidden="true" />} panelClassName="cw-set">
      <h3 className="cw-set__title">{WS.settings.title}</h3>
      <div className="cw-set__row" role="group" aria-label={WS.settings.font}>
        <span className="cw-set__k">{WS.settings.font}</span>
        <span className="cw-seg">
          <button type="button" className="cw-seg__b" aria-label={WS.settings.smaller} disabled={prefs.fontSize <= LIMITS.fontSize.min} onClick={() => change({ fontSize: stepFont(prefs.fontSize, -1) })}>A−</button>
          <output className="cw-seg__v" aria-live="polite">{WS.settings.size(prefs.fontSize)}</output>
          <button type="button" className="cw-seg__b" aria-label={WS.settings.larger} disabled={prefs.fontSize >= LIMITS.fontSize.max} onClick={() => change({ fontSize: stepFont(prefs.fontSize, 1) })}>A+</button>
        </span>
      </div>
      <Choice
        label={WS.settings.tab}
        value={prefs.tabSize}
        options={[{ id: null, label: 'Auto' }, ...TAB_SIZES.map((n) => ({ id: n, label: String(n) }))]}
        onPick={(tabSize) => change({ tabSize })}
      />
      <Choice
        label={WS.settings.wrap}
        value={prefs.wrap}
        options={[{ id: null, label: 'Auto' }, { id: false, label: 'Off' }, { id: true, label: 'On' }]}
        onPick={(wrap) => change({ wrap })}
      />
      <Choice
        label={WS.settings.theme}
        value={prefs.editorTheme}
        options={EDITOR_THEMES.map((id) => ({ id, label: WS.settings.themes[id] }))}
        onPick={(editorTheme) => change({ editorTheme })}
      />
      <div className="cw-set__foot">
        <Button size="sm" variant="ghost" onClick={reset}>{WS.settings.reset}</Button>
        <span className="cp-note">{WS.settings.saved}</span>
      </div>
    </Popover>
  );
}
