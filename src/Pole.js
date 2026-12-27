// Pole zatwierdzane klawiszem Enter albo wyjściem. Panel odświeża się w tle, więc niedokończony wpis trzymamy tutaj.
import { h, Component } from 'preact';

export class Pole extends Component {
  render({ onZatwierdz, value, ...p }, { pisze = null }) {
    return h('input', { ...p, value: pisze ?? value, onInput: (e) => this.setState({ pisze: e.target.value }), onChange: (e) => { onZatwierdz(e); this.setState({ pisze: null }); }, onBlur: () => this.setState({ pisze: null }) });
  }
}
