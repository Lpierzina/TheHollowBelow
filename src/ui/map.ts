import type { NavEvent } from '../input/actions.ts';
import { make } from './dom.ts';
import type { UI, View } from './ui.ts';
export class MapView implements View { el = make('v map'); private readonly ui: UI; constructor(ui: UI) { this.ui = ui; } open(): View { this.el.innerHTML = this.ui.foot([['back', 'Close']]); return this; } nav(_n: NavEvent): boolean { return false; } }
