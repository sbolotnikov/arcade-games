interface GameMeta {
    id: string;
    category: 'action' | 'puzzle' | 'arcade';
    badgeEmoji: string;
    poster: string;
    unifiedControls?: boolean;
}

export const ALL_GAMES: GameMeta[] = [
    { id: 'tile-rummy', unifiedControls: true, poster: '/posters/tile-rummy.jpg', category: 'puzzle', badgeEmoji: '??' },
    { id: 'backgammon', unifiedControls: true, poster: '/posters/backgammon.png', category: 'puzzle', badgeEmoji: '🎲' },
    { id: 'chess', unifiedControls: true, poster: '/posters/chess.webp', category: 'puzzle', badgeEmoji: '?' },
    { id: 'checkers', unifiedControls: true, poster: '/posters/checkers.webp', category: 'puzzle', badgeEmoji: '?' },
    { id: 'russian-checkers', unifiedControls: true, poster: '/posters/russian-checkers.webp', category: 'puzzle', badgeEmoji: '' },
    { id: 'dots', poster: '/posters/dots.png', category: 'puzzle', badgeEmoji: '🔵' },
    { id: 'bejeweled', poster: '/posters/bejeweled.jpg', category: 'puzzle', badgeEmoji: '💎' },
    { id: '1942', poster: '/posters/game1942.jpg', category: 'action', badgeEmoji: '✈️' },
    { id: 'supermario', poster: '/posters/supermario.jpg', category: 'action', badgeEmoji: '🍄' },
    { id: 'renju', poster: '/posters/renju.jpg', category: 'puzzle', badgeEmoji: '⭐' },
    { id: 'othello', poster: '/posters/othello.jpg', category: 'puzzle', badgeEmoji: '⚪' },
    { id: 'tetris', poster: '/posters/tetris.jpg', category: 'puzzle', badgeEmoji: '🟦' },
    { id: 'columns', poster: '/posters/columns.jpg', category: 'puzzle', badgeEmoji: '🔷' },
    { id: 'snake', poster: '/posters/snake.jpg', category: 'arcade', badgeEmoji: '🐍' },
    { id: 'doodlejump', poster: '/posters/doodlejump.jpg', category: 'action', badgeEmoji: '🟢' },
    { id: 'digger', poster: '/posters/digger.jpg', category: 'action', badgeEmoji: '⛏️' },
    { id: 'xonix', poster: '/posters/xonix.jpg', category: 'puzzle', badgeEmoji: '📐' },
    { id: 'spaceinvaders', poster: '/posters/spaceinvaders.jpg', category: 'action', badgeEmoji: '👾' },
    { id: 'poleposition', poster: '/posters/poleposition.jpg', category: 'action', badgeEmoji: '🏎️' },
    { id: 'arkanoid', poster: '/posters/arkanoid.jpg', category: 'arcade', badgeEmoji: '🧱' },
    { id: 'tapper', poster: '/posters/tapper.jpg', category: 'arcade', badgeEmoji: '🍺' }
];

export function gamePath(id: string): string {
    return '/games/' + id;
}
