import { Chess } from 'chess.js';
import { chooseChessMove } from './chessAi';

self.onmessage = ({ data }: MessageEvent<string[]>) => {
    const game = new Chess();
    data.forEach(move => game.move(move));
    self.postMessage(chooseChessMove(game));
};
