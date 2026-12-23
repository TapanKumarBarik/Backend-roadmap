import { WS } from '../../../config/codeWorkspace.js';
import { COUNTDOWNS, clock, isRunning, isUp, shown } from '../../../lib/practice/workspace/timer.js';
import { cx } from '../../../lib/cx.js';
import { Button } from '../../ui/Button.jsx';
import { ClockIcon } from '../../common/icons.jsx';
import Popover from './Popover.jsx';

/**
 * The timer in the toolbar: a clock button that shows the time once there is one, and a panel to pick a stopwatch or a countdown, start, pause and reset.
 * It is off until chosen, shows no alarm and no message while it runs, and does nothing when a countdown ends beyond saying so once the panel is open.
 */
export default function TimerControl({ state }) {
  const { timer, now, choose, start, pause, reset, off } = state;
  const active = timer.mode !== 'off';
  const text = active ? clock(shown(timer, now)) : '';
  const up = isUp(timer, now);
  return (
    <Popover label={WS.timer.label} icon={<ClockIcon aria-hidden="true" />} text={text || undefined} className={cx('cw-timer', active && 'is-active', up && 'is-up')} panelClassName="cw-set">
      <h3 className="cw-set__title">{WS.timer.open}</h3>
      <p className="cp-note">{WS.timer.lead}</p>
      <div className="cw-set__row" role="group" aria-label={WS.timer.label}>
        <span className="cw-seg cw-seg--wrap">
          <button type="button" className={cx('cw-seg__b', !active && 'is-on')} aria-pressed={!active} onClick={off}>{WS.timer.off}</button>
          <button type="button" className={cx('cw-seg__b', timer.mode === 'stopwatch' && 'is-on')} aria-pressed={timer.mode === 'stopwatch'} onClick={() => choose('stopwatch')}>{WS.timer.stopwatch}</button>
          {COUNTDOWNS.map((m) => (
            <button key={m} type="button" className={cx('cw-seg__b', timer.mode === 'countdown' && timer.limitMs === m * 60000 && 'is-on')} aria-pressed={timer.mode === 'countdown' && timer.limitMs === m * 60000} onClick={() => choose('countdown', m)}>{m} min</button>
          ))}
        </span>
      </div>
      {active && (
        <>
          <p className="cw-timer__big" role="timer" aria-live="off">{clock(shown(timer, now))}</p>
          {up && <p className="cp-note">{WS.timer.up}</p>}
          <div className="cw-set__foot">
            {isRunning(timer) ? <Button size="sm" onClick={pause}>{WS.timer.pause}</Button> : <Button size="sm" variant="primary" onClick={start}>{WS.timer.start}</Button>}
            <Button size="sm" variant="ghost" onClick={reset}>{WS.timer.reset}</Button>
          </div>
        </>
      )}
    </Popover>
  );
}
