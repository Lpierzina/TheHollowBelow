/** Everything the simulation wants shown or heard. The presentation layer drains this queue each frame. */
export type SimEvent =
  | { t: 'sfx'; id: string; x?: number; y?: number; z?: number; vol?: number; pitch?: number }
  | { t: 'fx'; id: string; x: number; y: number; z: number; dx?: number; dy?: number; dz?: number; s?: number; kind?: string }
  | { t: 'shake'; amt: number; x?: number; y?: number; z?: number }
  | { t: 'hitstop'; time: number }
  | { t: 'toast'; text: string; icon?: string; sub?: string }
  | { t: 'bark'; who: string; text: string }
  | { t: 'hint'; id: string }
  | { t: 'quest'; step: string; title: string }
  | { t: 'doc'; id: string }
  | { t: 'shop'; id: 'smith' | 'merchant' }
  | { t: 'region'; id: string; name: string }
  | { t: 'cinematic'; id: string; time: number }
  | { t: 'fade'; time: number; text?: string }
  | { t: 'switch'; to: 'human' | 'companion' }
  | { t: 'saved'; auto: boolean }
  | { t: 'achievement'; id: string }
  | { t: 'complete' }
  | { t: 'rumble'; strong: number; weak: number; time: number }
  | { t: 'gameover' };
