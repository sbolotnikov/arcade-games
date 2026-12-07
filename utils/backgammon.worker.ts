import { computerMoves, type Position, type Side } from './backgammon';

self.onmessage = ({ data }: MessageEvent<{ position: Position; side: Side; dice: number[] }>) => {
    self.postMessage(computerMoves(data.position, data.side, data.dice));
};
