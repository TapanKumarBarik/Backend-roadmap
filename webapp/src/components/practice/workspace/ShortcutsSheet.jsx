import { WS } from '../../../config/codeWorkspace.js';
import { Dialog } from '../../ui/Dialog.jsx';

/** The keys of the coding workspace, as a dialog (opened with ? or from the toolbar). Its own chunk: it is only fetched when asked for. */
export default function ShortcutsSheet({ open, onClose }) {
  return (
    <Dialog open={open} onClose={onClose} title={WS.shortcuts.title} description={WS.shortcuts.lead} size="md">
      <table className="cw-keys">
        <tbody>
          {WS.shortcuts.items.map((item) => (
            <tr key={item.what}>
              <th scope="row">
                {item.keys.map((k, i) => (
                  <span key={k}>{i > 0 && <span className="cw-keys__then"> then </span>}<kbd>{k}</kbd></span>
                ))}
              </th>
              <td>{item.what}{item.where && <span className="cw-keys__where"> ({item.where})</span>}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="cp-note">{WS.shortcuts.doubleClick}</p>
    </Dialog>
  );
}
