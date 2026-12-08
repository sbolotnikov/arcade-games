export type Seat = 0 | 1;
export type Tile = { id: number; number: number; color: number };
export type Match = {
    racks: [Tile[], Tile[]];
    pile: Tile[];
    table: Tile[][];
    opened: [boolean, boolean];
    turn: Seat;
    passes: number;
};

export const colors = ['Ruby', 'Azure', 'Jade', 'Amber'];
export const points = (tiles: Tile[]) => tiles.reduce((sum, tile) => sum + tile.number, 0);
export const inOrder = (a: Tile, b: Tile) => a.color - b.color || a.number - b.number;
export const other = (seat: Seat): Seat => seat === 0 ? 1 : 0;

export function newMatch(deal?: readonly number[]): Match {
    const tiles = Array.from({ length: 104 }, (_, id) => ({
        id, color: Math.floor(id / 13) % 4, number: id % 13 + 1,
    }));
    if (deal) tiles.splice(0, tiles.length, ...deal.map(id => tiles[id]));
    for (let i = deal ? 0 : tiles.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [tiles[i], tiles[j]] = [tiles[j], tiles[i]];
    }
    return {
        racks: [tiles.splice(0, 14).sort(inOrder), tiles.splice(0, 14).sort(inOrder)],
        pile: tiles, table: [], opened: [false, false], turn: 0, passes: 0,
    };
}

export function validMeld(tiles: Tile[]) {
    if (tiles.length < 3) return false;
    const sorted = [...tiles].sort(inOrder);
    return (tiles.every(tile => tile.number === tiles[0].number) && new Set(tiles.map(tile => tile.color)).size === tiles.length)
        || sorted.every((tile, index) => tile.color === sorted[0].color && tile.number === sorted[0].number + index);
}

export function playMelds(match: Match, melds: Tile[][], replacement?: { index: number; tiles: Tile[] }): Match {
    const removed = new Set(melds.flat().concat(replacement?.tiles ?? []).map(tile => tile.id));
    const racks: Match['racks'] = [...match.racks];
    racks[match.turn] = racks[match.turn].filter(tile => !removed.has(tile.id));
    const opened: Match['opened'] = [...match.opened];
    opened[match.turn] = true;
    const table = match.table.map((meld, index) => replacement?.index === index
        ? [...meld, ...replacement.tiles].sort(inOrder) : meld);
    return { ...match, racks, opened, table: [...table, ...melds], turn: other(match.turn), passes: 0 };
}

export function draw(match: Match): Match {
    const racks: Match['racks'] = [...match.racks];
    if (match.pile.length) {
        racks[match.turn] = [...racks[match.turn], match.pile[0]].sort(inOrder);
    }
    return {
        ...match, racks, pile: match.pile.slice(1), turn: other(match.turn),
        passes: match.pile.length ? 0 : match.passes + 1,
    };
}

export function commitTable(match: Match, groups: number[][], minimum: number): Match {
    const rack = match.racks[match.turn];
    const oldTiles = match.table.flat();
    const tiles = new Map([...oldTiles, ...rack].map(tile => [tile.id, tile]));
    const ids = groups.flat();
    const used = new Set(ids);
    if (used.size !== ids.length || ids.some(id => !tiles.has(id)) || oldTiles.some(tile => !used.has(tile.id))) {
        throw new Error('Every table tile must appear once. Use only your own rack tiles.');
    }
    const table = groups.map(group => group.map(id => tiles.get(id)!));
    if (!table.every(validMeld)) throw new Error('Repair incomplete groups or reset the draft.');
    const played = rack.filter(tile => used.has(tile.id));
    if (!played.length) throw new Error('Play at least one tile from your rack.');
    const opened = match.opened[match.turn];
    if (!opened && minimum > 0) {
        if (points(played) < minimum) throw new Error(`Your opening melds need at least ${minimum} points.`);
        if (match.table.some((group, index) => group.length !== groups[index]?.length ||
            group.some((tile, position) => groups[index][position] !== tile.id))) {
            throw new Error('Open with tiles from your rack before rearranging the table.');
        }
    }
    const racks: Match['racks'] = [...match.racks];
    racks[match.turn] = rack.filter(tile => !used.has(tile.id));
    const nextOpened: Match['opened'] = [...match.opened];
    nextOpened[match.turn] = true;
    return { ...match, table, racks, opened: nextOpened, turn: other(match.turn), passes: 0 };
}
