import type { Board, Cover, Motif } from '../types';
import { art } from './art';

export const COVERS: { seed: string; motif: Motif }[] = [
  { seed: 'sw1', motif: 'orbit' }, { seed: 'sw2', motif: 'peaks' }, { seed: 'sw3', motif: 'waves' }, { seed: 'sw4', motif: 'rings' },
  { seed: 'sw5', motif: 'stripes' }, { seed: 'sw6', motif: 'bars' }, { seed: 'sw7', motif: 'grid' }, { seed: 'sw8', motif: 'lens' },
];

export const coverSrc = (c: Cover | Board['cover'], w = 400, h = 300) =>
  c.img || art(c.seed ?? 'sw1', c.motif ?? 'orbit', w, h);
