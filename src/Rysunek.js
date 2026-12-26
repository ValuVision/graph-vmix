import { Component } from 'preact';
export class Rysunek extends Component {
  constructor(p) { super(p); this.state = {}; }
  render() { return this.widok(this.renderVals()); }
}
