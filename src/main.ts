import { Game } from './app/game.ts';
const canvas = document.getElementById('view') as HTMLCanvasElement, ui = document.getElementById('ui') as HTMLElement;
void new Game(canvas).boot(ui);
