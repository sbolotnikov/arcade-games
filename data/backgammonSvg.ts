const pips = [
    [[16, 16]],
    [[9, 9], [23, 23]],
    [[9, 9], [16, 16], [23, 23]],
    [[9, 9], [23, 9], [9, 23], [23, 23]],
    [[9, 9], [23, 9], [16, 16], [9, 23], [23, 23]],
    [[9, 8], [23, 8], [9, 16], [23, 16], [9, 24], [23, 24]],
];

function checker(edge: string, top: string, bottom: string, center: string, id: string): string {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48">
        <defs><linearGradient id="${id}" x2=".32" y2="1"><stop stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient></defs>
        <circle cx="24" cy="25" r="22" fill="${edge}"/>
        <circle cx="24" cy="23" r="21" fill="url(#${id})" stroke="${top}" stroke-width="1"/>
        <circle cx="24" cy="23" r="15" fill="${center}" fill-opacity=".35" stroke="${edge}" stroke-opacity=".55"/>
        <circle cx="24" cy="23" r="12.5" fill="none" stroke="${top}" stroke-opacity=".48"/>
    </svg>`;
}

function die(number: number): string {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">
        <rect x="1" y="2" width="30" height="29" rx="7" fill="#9f7450"/>
        <rect x="1.5" y="1" width="29" height="27" rx="6" fill="#ffebc9" stroke="#fff6e0"/>
        ${pips[number - 1].map(([x, y]) => `<circle cx="${x}" cy="${y - 1}" r="2.15" fill="#513128"/>`).join('')}
    </svg>`;
}

const points = Array.from({ length: 12 }, (_, index) => {
    const x = index * 50 + (index >= 6 ? 36 : 0);
    const colors = ['#b56850', '#3d6f65'];
    return `<path d="M${x + 2} 0h46l-23 165Z" fill="${colors[index % 2]}" stroke="#513d32" stroke-opacity=".23"/>
        <path d="M${x + 2} 420h46l-23-165Z" fill="${colors[1 - index % 2]}" stroke="#513d32" stroke-opacity=".23"/>`;
});

const board = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 636 420" preserveAspectRatio="none">
    <defs><linearGradient id="felt" x2="0" y2="1"><stop stop-color="#ddbd8b"/><stop offset=".5" stop-color="#f1d7a7"/><stop offset="1" stop-color="#d2ac78"/></linearGradient></defs>
    <path d="M0 0h636v420H0z" fill="url(#felt)"/>
    ${points.join('')}
    <path d="M300 0h36v420h-36z" fill="#69392d"/>
    <path d="M303 0v420m30-420v420" stroke="#ab7451"/>
    <path d="M306 210h24" stroke="#dca16c" stroke-width="2"/>
</svg>`;
export const backgammonSvg = {
    board,
    ivory: checker('#886047', '#fff7dd', '#cda16c', '#fff0ca', 'bg-ivory'),
    garnet: checker('#3d171b', '#e89882', '#772d39', '#632833', 'bg-garnet'),
    die1: die(1),
    die2: die(2),
    die3: die(3),
    die4: die(4),
    die5: die(5),
    die6: die(6),
};

export const diceSvg = [backgammonSvg.die1, backgammonSvg.die2, backgammonSvg.die3,
    backgammonSvg.die4, backgammonSvg.die5, backgammonSvg.die6];

