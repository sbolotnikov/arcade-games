import type { RenjuBoard, RenjuStone, RenjuRuleMode } from '../types';

export const BOARD_SIZE = 15;

export const createInitialBoard = (): RenjuBoard => {
    return Array.from({ length: BOARD_SIZE }, () => Array(BOARD_SIZE).fill(null));
};

// 4 Directions for 5-in-a-row scanning: Horizontal, Vertical, Diagonal (\), Anti-Diagonal (/)
export const DIRECTIONS = [
    { dr: 0, dc: 1, name: 'horizontal' },
    { dr: 1, dc: 0, name: 'vertical' },
    { dr: 1, dc: 1, name: 'diagonal' },
    { dr: 1, dc: -1, name: 'antidiagonal' }
] as const;

// Check line from a position in a given direction
export const getConsecutiveCount = (
    b: RenjuBoard, 
    r: number, 
    c: number, 
    dr: number, 
    dc: number, 
    player: RenjuStone
): { count: number; line: { row: number; col: number }[] } => {
    const line = [{ row: r, col: c }];
    let count = 1;

    // Forward
    let currR = r + dr;
    let currC = c + dc;
    while (currR >= 0 && currR < BOARD_SIZE && currC >= 0 && currC < BOARD_SIZE && b[currR][currC] === player) {
        line.push({ row: currR, col: currC });
        count++;
        currR += dr;
        currC += dc;
    }

    // Backward
    currR = r - dr;
    currC = c - dc;
    while (currR >= 0 && currR < BOARD_SIZE && currC >= 0 && currC < BOARD_SIZE && b[currR][currC] === player) {
        line.unshift({ row: currR, col: currC });
        count++;
        currR -= dr;
        currC -= dc;
    }

    return { count, line };
};

// Check if placement at (r, c) creates a win
export const checkWinAt = (b: RenjuBoard, r: number, c: number, player: RenjuStone, mode: RenjuRuleMode) => {
    for (const { dr, dc } of DIRECTIONS) {
        const { count, line } = getConsecutiveCount(b, r, c, dr, dc, player);

        if (mode === 'renju' && player === 'B') {
            // In Renju, Black must win with exactly 5. Overline (6+) is a foul for Black!
            if (count === 5) {
                return { isWin: true, line };
            }
        } else {
            // Freestyle or White: 5 or more in a row wins!
            if (count >= 5) {
                return { isWin: true, line };
            }
        }
    }
    return { isWin: false, line: [] };
};

// Renju Forbidden Move / Foul Detection for Black (Overline, 4-4 Double Four, 3-3 Double Three)
export const checkRenjuFoul = (b: RenjuBoard, r: number, c: number): { isFoul: boolean; reason: string | null } => {
    // Temporarily place Black stone
    const temp = b.map(row => [...row]);
    temp[r][c] = 'B';

    let fourCount = 0;
    let threeCount = 0;

    for (const { dr, dc } of DIRECTIONS) {
        const { count } = getConsecutiveCount(temp, r, c, dr, dc, 'B');

        // 1. Overline foul: 6 or more stones for Black
        if (count > 5) {
            return { isFoul: true, reason: 'Overline (6+ stones in a row) is forbidden for Black in Renju' };
        }

        // Check for Open Four or Closed Four
        if (count === 4) {
            fourCount++;
        }

        // Check for Open Three (3 stones with both ends open that can freely become an open 4)
        if (count === 3) {
            // Find boundaries of this 3-stone segment
            let fR = r + dr;
            let fC = c + dc;
            while (fR >= 0 && fR < BOARD_SIZE && fC >= 0 && fC < BOARD_SIZE && temp[fR][fC] === 'B') {
                fR += dr;
                fC += dc;
            }
            let bR = r - dr;
            let bC = c - dc;
            while (bR >= 0 && bR < BOARD_SIZE && bC >= 0 && bC < BOARD_SIZE && temp[bR][bC] === 'B') {
                bR -= dr;
                bC -= dc;
            }

            // Both ends must be empty
            const frontOpen = fR >= 0 && fR < BOARD_SIZE && fC >= 0 && fC < BOARD_SIZE && temp[fR][fC] === null;
            const backOpen = bR >= 0 && bR < BOARD_SIZE && bC >= 0 && bC < BOARD_SIZE && temp[bR][bC] === null;

            if (frontOpen && backOpen) {
                threeCount++;
            }
        }
    }

    // 2. Double Four (4-4): 2 or more separate fours created simultaneously
    if (fourCount >= 2) {
        return { isFoul: true, reason: 'Double-Four (4-4 fork) is forbidden for Black in Renju rules' };
    }

    // 3. Double Three (3-3): 2 or more open threes created simultaneously
    if (threeCount >= 2) {
        return { isFoul: true, reason: 'Double-Three (3-3 fork) is forbidden for Black in Renju rules' };
    }

    return { isFoul: false, reason: null };
};

