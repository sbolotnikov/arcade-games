export interface GameInfo {
    id: string;
    title: string;
    genre: string;
    shortDescription: string;
    gameplay: string;
    features: string[];
    controls: {
        keyboard: string;
        touch: string;
    };
    tips: string;
    powerUps?: {
        name: string;
        icon: string;
        description: string;
        rarity: string;
    }[];
}

export const GAME_DESCRIPTIONS: Record<string, GameInfo> = {
    supermario: {
        id: 'supermario',
        title: 'Super Mario',
        genre: 'Action Platformer Runner',
        shortDescription: 'Sprint across the Mushroom Kingdom! Leap over pipes and piranha plants, double-jump onto high brick platforms, and bump [?] question blocks for awesome super powers or surprise duds.',
        gameplay: 'Run continuously through classic side-scrolling stages with dynamic parallax clouds, rolling green hills, and retro brickwork. Clear green pipes and dodge chomping Piranha Plants that rise out of them. Tap jump again while in mid-air to execute an acrobatic Double Jump for extra altitude. Jump on high brick and question mark platforms to bypass ground dangers. Bump [?] question blocks from below to unleash game-changing Super Powers (or risk finding an empty dud)!',
        features: [
            'Mystery [?] Question Blocks: Grants Super Mushrooms, Starman Invincibility, Lucky Coins, or Dud',
            'Super Mario State: Mario grows bigger and gains a protective shield against 1 hit',
            'Starman Invincible Power: Rainbow invincibility to smash through pipes & plants for bonus points',
            'Mid-Air Double Jump: Acrobatic spin jump for clearing tall pipes and high ledges',
            'Piranha Plant Timing: Time leaps while plants retreat down into pipe rims'
        ],
        controls: {
            keyboard: 'SPACE or UP ARROW to Jump. Press again in air for Double Jump. P or ESC to Pause.',
            touch: 'Tap the on-screen JUMP button. Double-tap in air for Double Jump.'
        },
        tips: 'Take the high route! Running across elevated [?] and brick platforms keeps you completely above piranha pipes.',
        powerUps: [
            {
                name: 'Super Mushroom',
                icon: '🍄',
                description: 'Transforms you into Super Mario! Protects you with an extra hit shield—if you hit a pipe or plant, you survive and flash with invulnerability.',
                rarity: 'Common (35%)'
            },
            {
                name: 'Starman Power',
                icon: '⭐',
                description: 'Grants temporary rainbow invincibility! Blast straight through pipes and piranha plants, shattering them for +300 bonus points each.',
                rarity: 'Epic (25%)'
            },
            {
                name: 'Lucky Coin Stash',
                icon: '🪙',
                description: 'A jackpot fountain of spinning golden coins erupts from the block, awarding an instant +250 points to your score.',
                rarity: 'Uncommon (25%)'
            },
            {
                name: 'Empty / Dud Block',
                icon: '💨',
                description: 'Sometimes luck is not on your side—a puff of smoke appears and no powers are awarded!',
                rarity: 'Chance (15%)'
            }
        ]
    },
    tetris: {
        id: 'tetris',
        title: 'Tetris',
        genre: 'Falling Block Puzzle',
        shortDescription: 'The legendary puzzle masterpiece. Rotate and manipulate falling geometric tetrominoes to create complete horizontal lines.',
        gameplay: 'Seven distinct tetromino shapes fall from the top of the matrix into the playing field. Move and rotate the pieces so they fit together neatly. Whenever a horizontal row of 12 blocks is completely filled with no gaps, it clears, dropping the blocks above down and awarding points. Clearing multiple rows at once yields massive bonus multipliers (especially the coveted 4-line Tetris). As your score rises, the gravity accelerates!',
        features: [
            '7 Classic Tetromino shapes with authentic color coding',
            'Next Piece preview queue to plan your next moves',
            'Instant Hard Drop with Spacebar for rapid locking',
            'Multi-line clear multipliers and progressive speed levels'
        ],
        controls: {
            keyboard: 'LEFT/RIGHT to move, UP to rotate, DOWN for soft drop, SPACE for instant hard drop, P/ESC to pause.',
            touch: 'Use on-screen direction and rotation buttons, plus hard-drop trigger.'
        },
        tips: 'Keep your matrix flat and preserve the far column for long I-bars to score devastating 4-line Tetrises!'
    },
    snake: {
        id: 'snake',
        title: 'Snake',
        genre: 'Retro Arcade Classic',
        shortDescription: 'Navigate a hungry serpentine avatar around the grid, devouring apples to grow longer while avoiding walls and your own tail.',
        gameplay: 'Steer the snake in four cardinal directions across a checkered grid arena. Guide the head toward randomly appearing red apples. Each apple devoured increases your score, adds an additional segment to your body length, and slightly increases your movement speed. As the snake grows progressively longer, navigating the enclosed arena becomes a tense puzzle of spatial foresight.',
        features: [
            'Growing snake body with smooth directional turns',
            'Progressive speed acceleration with each apple eaten',
            'High-score tracking and instant turn controls',
            'Clean retro grid with collision detection'
        ],
        controls: {
            keyboard: 'ARROW KEYS (Up, Down, Left, Right) to change direction. P/ESC to pause.',
            touch: 'Tap directional arrow pad buttons to turn.'
        },
        tips: 'Follow the outer perimeter walls and coil into tight S-curves to maximize grid space as you grow longer.'
    },
    doodlejump: {
        id: 'doodlejump',
        title: 'Doodle Jump',
        genre: 'Vertical Endless Jumper',
        shortDescription: 'Guide the bouncy Doodler on an endless skyward ascent across floating platforms, springboards, and hazards.',
        gameplay: 'Your character bounces automatically upon landing on platforms. Tilt or steer left and right to line up consecutive landings and ascend as high as possible into outer space. Utilize springboards and trampolines for massive vertical velocity boosts. Watch out for moving blue platforms, fragile brown platforms that crumble upon contact, and treacherous gaps.',
        features: [
            'Endless vertical scrolling with dynamic camera follow',
            'Springboards, moving ledges, and crumbling platform types',
            'Screen wrap: exiting left side wraps around to the right',
            'Atmospheric space height gradient and high-altitude scoring'
        ],
        controls: {
            keyboard: 'LEFT/RIGHT ARROWS to steer horizontally. SPACE to shoot. Hold UP ARROW to boost jump. P/ESC to pause.',
            touch: 'Hold on-screen Left/Right buttons to move. Tap SHOOT to fire and hold BOOST to jump higher.'
        },
        tips: 'Wrap through the left and right screen borders to quickly reach high platforms on the opposite side!'
    },
    digger: {
        id: 'digger',
        title: 'Digger',
        genre: 'Underground Mining Action',
        shortDescription: 'Excavate subterranean caverns, gather gleaming emeralds and gold sacks, and crush chasing monsters.',
        gameplay: 'Pilot the excavation vehicle through layers of soil to unearth buried treasures. Collect emeralds for points and push heavy bags of gold off ledges so they fall and break open into coins. Monsters known as Nobbins and transforming Hobbins pursue you through the carved tunnels. Outsmart them by tunneling beneath gold bags to drop rocks onto their heads, or pick up cherries to turn the tables and eliminate them!',
        features: [
            'Dynamic soil digging and tunnel carving mechanics',
            'Heavy gold bag physics that crush enemies underneath',
            'Enemy pathfinding AI with Nobbin and Hobbin behaviors',
            'Bonus cherry frenzy mode'
        ],
        controls: {
            keyboard: 'ARROW KEYS to dig and move in all 4 directions. P/ESC to pause.',
            touch: 'On-screen virtual D-pad for excavation movement.'
        },
        tips: 'Dig vertical tunnels underneath gold bags when monsters are chasing you to drop the bag right onto them!'
    },
    xonix: {
        id: 'xonix',
        title: 'Xonix',
        genre: 'Territory Conquest',
        shortDescription: 'Draw lines into the danger zone to enclose and claim territory while dodging bouncing sea balls and landmines.',
        gameplay: 'You control a tracer moving safely along the perimeter of the playfield. Venture out into the open sea to draw new borders; if you successfully connect back to land without your line or yourself being hit by the bouncing balls, the enclosed area is captured and filled! Your objective is to conquer at least 80% of the arena to complete the stage. Bouncing sea balls inside the water and landmines patrolling the border will destroy you on contact.',
        features: [
            'Polygon flood-fill area calculation algorithm',
            'Bouncing kinetic physics for sea balls',
            '80% territory capture threshold requirement',
            'Progressive levels with more aggressive hazards'
        ],
        controls: {
            keyboard: 'ARROW KEYS to guide your tracer across land and water. P/ESC to pause.',
            touch: 'On-screen D-pad to change tracer direction.'
        },
        tips: 'Carve out small, incremental rectangular bite-sized claims rather than trying to cut the entire board in half at once.'
    },
    spaceinvaders: {
        id: 'spaceinvaders',
        title: 'Space Invaders',
        genre: 'Fixed Space Shooter',
        shortDescription: 'Defend planet Earth from descending armadas of alien invaders in the foundational arcade shooter.',
        gameplay: 'Control a mobile laser cannon along the bottom of the screen. Alien invaders march back and forth in formation, slowly shifting downward toward Earth and accelerating as their numbers dwindle. Shoot through alien ranks while taking tactical cover behind four defensive bunkers that degrade as they absorb laser fire. Keep an eye on the top of the screen for the elusive red Mystery UFO that flies across for huge bonus scores!',
        features: [
            'Relentless multi-tier alien fleet marching formations',
            'Destructible bunker defenses that absorb incoming enemy projectiles',
            'High-speed Mystery Flying Saucers for big bonus points',
            'Sound effects and escalating tempo as invaders drop closer'
        ],
        controls: {
            keyboard: 'LEFT/RIGHT ARROWS to maneuver laser cannon. SPACE to fire missile. P/ESC to pause.',
            touch: 'On-screen Left/Right buttons and FIRE button.'
        },
        tips: 'Target the outer columns of the alien formation first to reduce the width of their lateral marching sweep!'
    },
    poleposition: {
        id: 'poleposition',
        title: 'Pole Position',
        genre: 'Retro Formula 1 Racing',
        shortDescription: 'Rev your engine, shift into high gear, and race against the clock on the challenging Fuji Speedway circuit.',
        gameplay: 'Experience pioneering pseudo-3D road racing! Steer your high-performance Formula 1 racecar through twisting asphalt courses, sweeping turns, and chicanes. Overtake competitor vehicles and navigate road hazards like roadside billboards, water puddles, and track edges. Shift between Low gear (for high-torque starting acceleration) and High gear (for maximum top speed) to beat the lap timer!',
        features: [
            'Pseudo-3D perspective road projection with scaling turns',
            'Manual Low/High transmission gear shifting',
            'Dynamic rival racer traffic and collision spinouts',
            'Qualifying lap countdown timer'
        ],
        controls: {
            keyboard: 'LEFT/RIGHT to steer, UP/DOWN for High/Low gear shift and acceleration. P/ESC to pause.',
            touch: 'On-screen steering and gear buttons.'
        },
        tips: 'Stay in Low gear until reaching 100 mph, then shift to High gear. Let off the accelerator slightly before sharp turns to avoid skidding!'
    },
    arkanoid: {
        id: 'arkanoid',
        title: 'Arkanoid',
        genre: 'Brick Breaker',
        shortDescription: 'Maneuver the Vaus energy paddle to bounce an energy sphere and destroy colorful alien block formations.',
        gameplay: 'Rebound the energetic sphere into matrices of destructible bricks. Different colored bricks require different numbers of hits or score different points. Shattered bricks occasionally release floating power-up capsules (such as Laser cannons, Paddle expanders, Slow ball, and Multi-balls). Catch these capsules with your paddle while maintaining ball trajectory. If the ball slips past your paddle into the abyss, you lose a life.',
        features: [
            'Dynamic deflection angles based on where the ball hits the paddle',
            'Special power-up capsules: Lasers, Expander, Multi-Ball, and Catch',
            'Multi-hit armored bricks and silver indestructible barriers',
            'Smooth 60 FPS physics and particle explosions'
        ],
        controls: {
            keyboard: 'LEFT/RIGHT to glide paddle, SPACE to launch ball or fire lasers. P/ESC to pause.',
            touch: 'On-screen Left/Right paddle buttons and Launch/Fire button.'
        },
        tips: 'Hit the ball with the outer edges of the paddle to deflect it at sharp angles into the rear of the brick formations!'
    },
    columns: {
        id: 'columns',
        title: 'Columns',
        genre: 'Match-3 Gem Puzzle',
        shortDescription: 'Align vertical falling triplets of brilliant ancient jewels into horizontal, vertical, or diagonal matches.',
        gameplay: 'Triplets of three colored jewels descend from the top of the playfield into a vertical well. While the column falls, you can cycle the order of the three gems to position the desired colors. Your goal is to connect three or more identical jewels in a row horizontally, vertically, or diagonally. Once matched, the gems disintegrate, allowing the gems above to drop and potentially trigger cascading combo chains for exponential bonus points!',
        features: [
            'Triplet jewel cycling and rapid positioning',
            'Horizontal, vertical, and diagonal 3+ match detection',
            'Cascading drop physics with chain-reaction combo multipliers',
            'Ascending jewel drop speeds as difficulty escalates'
        ],
        controls: {
            keyboard: 'LEFT/RIGHT to move, UP or SPACE to cycle gem order, DOWN to drop quickly. P/ESC to pause.',
            touch: 'On-screen movement, cycle, and drop buttons.'
        },
        tips: 'Always look for diagonal match setups—they frequently trigger double and triple chain reactions!'
    },
    tapper: {
        id: 'tapper',
        title: 'Tapper',
        genre: 'High-Speed Time Management',
        shortDescription: 'Serve cold root beers down four bustling bar counters to thirsty patrons before they reach the tap!',
        gameplay: 'You are the busiest bartender in town! Thirsty patrons march forward down four parallel bar rails demanding drinks. Run between the bars, pull the tap to pour foaming mugs of brew, and slide them sliding down the counters. Once a patron catches a drink, they slide backward happily. However, they will eventually slide their empty mug back down the bar—you must catch every returning empty mug before it crashes off the end of the counter!',
        features: [
            'Four simultaneous bar lanes with multi-patron queuing',
            'Beer pouring, sliding physics, and empty mug return mechanics',
            'Tip collection on bar counters for bonus points',
            'Fast-paced arcade reflex challenge'
        ],
        controls: {
            keyboard: 'UP/DOWN to switch bar counters, SPACE to pour & slide drink, LEFT to sprint and catch returning mugs. P/ESC to pause.',
            touch: 'On-screen lane switch, pour, and catch buttons.'
        },
        tips: 'Never send more drinks than there are customers on a bar! An untouched drink that flies off the end of the bar will smash and cost you a life.'
    },
    othello: {
        id: 'othello',
        title: 'Othello (Reversi)',
        genre: 'Strategic Puzzle & Board Game',
        shortDescription: 'Outmaneuver the adaptive AI on an 8x8 tournament board. Flank and flip discs while training the neural learning brain!',
        gameplay: 'Place your discs to outflank and trap one or more of your opponent’s pieces along horizontal, vertical, or diagonal lines. All flanked discs flip to your color! The game features an active reinforcement learning AI brain whose 8x8 evaluation matrix evolves based on player matches and fast self-play simulations.',
        features: [
            'Reinforcement Learning AI: Neural evaluation matrix that improves through experience',
            'Interactive AI Brain Heatmap: Inspect learned square values and run accelerated self-play training',
            'Realistic 3D Disc Flip Animations with tournament baize felt board',
            'Multiple Difficulty Modes: Adaptive Learner, Grandmaster Minimax, and Rookie',
            'Automatic move validation, pass turn detection, and high-score margin tracking'
        ],
        controls: {
            keyboard: 'Click or Tap any highlighted board cell to place your piece. P or ESC to pause.',
            touch: 'Tap on any highlighted legal move dot on the 8x8 board.'
        },
        tips: 'Corners are permanent! Once you secure a corner, it can never be flipped. Beware of X-squares adjacent to corners until you can claim the corner itself.'
    },
    renju: {
        id: 'renju',
        title: 'Renju (5 in a Row)',
        genre: 'Ancient Strategy & Tactical Board Game',
        shortDescription: 'Master the timeless 5-in-a-row duel against an Adaptive AI on a 15x15 Goban. Toggle between Freestyle Gomoku and Renju Master rules!',
        gameplay: 'Take turns placing stones on the 15x15 grid intersections. Align five consecutive stones horizontally, vertically, or diagonally to win. Features an Adaptive AI engine that dynamically profiles your offensive aggression and directional habits (horizontal, vertical, or diagonal forks), tuning its pattern weights and tactical lookahead in real-time.',
        features: [
            'Adaptive Master AI: Dynamically detects VCF/VCT forks, open-fours, and open-threes while evolving its threat evaluation',
            'Rule Mode Selector: Switch between classic Freestyle Gomoku and Renju Tournament Master rules (with 3-3, 4-4, and overline foul detection)',
            'Interactive AI Brain Heatmap: Inspect the real-time 15x15 threat matrix and directional bias indicators',
            'Accelerated Self-Play Training: Run rapid AI simulations to evolve tactical weights and strategic depth',
            'Authentic Goban Wooden Board: 15x15 intersection grid with 5 star points (hoshi) and 3D clam & slate stones',
            'Undo move support, coordinate notation (A-O, 1-15), and glowing winning alignment line'
        ],
        controls: {
            keyboard: 'Click on any empty board intersection to place your stone. Z to Undo move, P or ESC to pause.',
            touch: 'Tap on any empty intersection on the 15x15 wooden board.'
        },
        tips: 'An Open Four (four stones with both ends unblocked) is unstoppable! Focus on creating Double Threes (3-3 forks) or 4-3 forks so your opponent cannot block both threats in a single turn.'
    },
    '1942': {
        id: '1942',
        title: '1942',
        genre: 'Vertical Scrolling Arcade Shooter',
        shortDescription: 'Capcom’s 1984 arcade classic! Pilot a Lockheed P-38 Lightning over the Pacific, dogfight waves of enemy aircraft, and execute 360° aerial loops to dodge fire!',
        gameplay: 'Fly over the Pacific Ocean as the screen constantly scrolls downward. Control your World War II fighter plane viewed from above, shooting waves of incoming enemy planes including agile Zero fighters, red looping squadrons, and armored twin-engine bombers. When trapped under dense bullet barrages, execute the legendary 360° Loop maneuver to achieve temporary total invulnerability. Wipe out entire red formations to drop glowing POW power-ups, attach dual Wingmen escort fighters for triple firepower, and take down the massive multi-engine flying fortress flagship!',
        features: [
            'Iconic Lockheed P-38 Lightning with dual engines, spinning propellers, and authentic banking animations',
            'Special 360° Aerial Loop Maneuver (Loop-the-Loop) granting complete invulnerability during the flip',
            'Wingmen Escort Fighters: Attach two sidekick planes to your wings for triple forward firepower',
            'POW Power-Ups: Quad Rapid Machine Guns, Multi-Way Spread, Extra Loops, and screen-clearing Mega Crash',
            'Synchronized Red Plane Formations: 100% destruction awards +1,000 pts and releases a guaranteed POW bonus',
            'Giant Stage Boss: The massive multi-turreted "Daihiryu" super flying fortress with destructible components',
            'Carrier Takeoff & Landing sequences with stage debriefing and shooting down accuracy statistics',
            'Authentic 1984 Capcom Arcade Sound Synthesizer with machine gun blasts, loop whooshes, and victory fanfares',
            'CRT Scanlines toggle and retro arcade cabinet bezel mode'
        ],
        controls: {
            keyboard: 'WASD or ARROW KEYS to fly in 8 directions. SPACE, Z, or J to fire machine guns. K, X, or C for Loop-the-Loop maneuver. P or ESC to pause.',
            touch: 'Virtual 8-way D-Pad to steer, FIRE button for machine guns, and LOOP button for 360° aerial evasion.'
        },
        tips: 'Save your aerial loops for emergency bullet swarms and boss bullet walls! Always prioritize shooting down 100% of the red plane formations to earn valuable POW power-ups and escort wingmen.',
        powerUps: [
            {
                name: 'Quad Rapid Machine Guns',
                icon: '⚡',
                description: 'Upgrades your dual nose guns to high-velocity quad tracers with increased rate of fire.',
                rarity: 'Common (35%)'
            },
            {
                name: 'Wingmen Escort Planes',
                icon: '✈️',
                description: 'Attaches two agile escort fighters to both flanks of your P-38, tripling your firepower and shielding you from a hit.',
                rarity: 'Rare (25%)'
            },
            {
                name: 'Mega Crash (Screen Bomb)',
                icon: '💣',
                description: 'Triggers a thunderous screen detonation that annihilates all enemy bullets and heavily damages all hostile planes.',
                rarity: 'Uncommon (20%)'
            },
            {
                name: 'Extra Loop (R)',
                icon: '🔄',
                description: 'Restores an additional aerial loop-the-loop maneuver to your reserve counter.',
                rarity: 'Uncommon (20%)'
            }
        ]
    },
    game1942: {
        id: 'game1942',
        title: '1942',
        genre: 'Vertical Scrolling Arcade Shooter',
        shortDescription: 'Capcom’s 1984 arcade classic! Pilot a Lockheed P-38 Lightning over the Pacific, dogfight waves of enemy aircraft, and execute 360° aerial loops to dodge fire!',
        gameplay: 'Fly over the Pacific Ocean as the screen constantly scrolls downward. Control your World War II fighter plane viewed from above, shooting waves of incoming enemy planes including agile Zero fighters, red looping squadrons, and armored twin-engine bombers. When trapped under dense bullet barrages, execute the legendary 360° Loop maneuver to achieve temporary total invulnerability. Wipe out entire red formations to drop glowing POW power-ups, attach dual Wingmen escort fighters for triple firepower, and take down the massive multi-engine flying fortress flagship!',
        features: [
            'Iconic Lockheed P-38 Lightning with dual engines, spinning propellers, and authentic banking animations',
            'Special 360° Aerial Loop Maneuver (Loop-the-Loop) granting complete invulnerability during the flip',
            'Wingmen Escort Fighters: Attach two sidekick planes to your wings for triple forward firepower',
            'POW Power-Ups: Quad Rapid Machine Guns, Multi-Way Spread, Extra Loops, and screen-clearing Mega Crash',
            'Synchronized Red Plane Formations: 100% destruction awards +1,000 pts and releases a guaranteed POW bonus',
            'Giant Stage Boss: The massive multi-turreted "Daihiryu" super flying fortress with destructible components',
            'Carrier Takeoff & Landing sequences with stage debriefing and shooting down accuracy statistics',
            'Authentic 1984 Capcom Arcade Sound Synthesizer with machine gun blasts, loop whooshes, and victory fanfares',
            'CRT Scanlines toggle and retro arcade cabinet bezel mode'
        ],
        controls: {
            keyboard: 'WASD or ARROW KEYS to fly in 8 directions. SPACE, Z, or J to fire machine guns. K, X, or C for Loop-the-Loop maneuver. P or ESC to pause.',
            touch: 'Virtual 8-way D-Pad to steer, FIRE button for machine guns, and LOOP button for 360° aerial evasion.'
        },
        tips: 'Save your aerial loops for emergency bullet swarms and boss bullet walls! Always prioritize shooting down 100% of the red plane formations to earn valuable POW power-ups and escort wingmen.',
        powerUps: [
            {
                name: 'Quad Rapid Machine Guns',
                icon: '⚡',
                description: 'Upgrades your dual nose guns to high-velocity quad tracers with increased rate of fire.',
                rarity: 'Common (35%)'
            },
            {
                name: 'Wingmen Escort Planes',
                icon: '✈️',
                description: 'Attaches two agile escort fighters to both flanks of your P-38, tripling your firepower and shielding you from a hit.',
                rarity: 'Rare (25%)'
            },
            {
                name: 'Mega Crash (Screen Bomb)',
                icon: '💣',
                description: 'Triggers a thunderous screen detonation that annihilates all enemy bullets and heavily damages all hostile planes.',
                rarity: 'Uncommon (20%)'
            },
            {
                name: 'Extra Loop (R)',
                icon: '🔄',
                description: 'Restores an additional aerial loop-the-loop maneuver to your reserve counter.',
                rarity: 'Uncommon (20%)'
            }
        ]
    },
    bejeweled: {
        id: 'bejeweled',
        title: 'Bejeweled & Level Editor',
        genre: 'Match-3 Gem Puzzle',
        shortDescription: 'The ultimate gem-swapping phenomenon! Create explosive Flame Gems, screen-clearing Star Lasers, and prismatic Hypercubes, with a fully interactive Board & Level Editor!',
        gameplay: 'Swap adjacent shimmering gemstones horizontally or vertically to match three or more of the same color. Matching 4 gems creates a fiery Flame Gem that detonates a 3x3 blast when matched. Forming a T or L-shape creates an astronomical Star Gem that unleashes penetrating laser beams across its full row and column. Aligning 5 gems in a row creates the legendary Hypercube—swap it with any gemstone to disintegrate every jewel of that color across the board! Toggle the built-in Level Editor anytime to paint custom jewel setups, place stone obstacles, test cascading chain reactions, and save/export your puzzle designs.',
        features: [
            'Dazzling Gemstone Graphics: 7 faceted jewels with specular reflections, glints, and refractive glow',
            'Flame Gems: 4-in-a-row synthesis causes thunderous 3x3 explosive area detonations',
            'Star Gems: T & L-shape synthesis unleashes dual-axis horizontal and vertical laser beams',
            'Prismatic Hypercubes: 5-in-a-row creates the cosmic rainbow cube that wipes all matching colors',
            'Integrated Level & Board Editor: Paint gems, place stone blockers, edit board sizes, load presets, and save/export custom puzzles',
            'Escalating Cascade Combos: Chain reactions trigger rising musical pentatonic scales and multiplier bonuses',
            'Smart Hint System: Automatically identifies and highlights valid strategic moves'
        ],
        controls: {
            keyboard: 'Click or Drag adjacent gems to swap. Arrow Keys or WASD to navigate cursor, SPACE/ENTER to select and swap. H for Hint, E for Board Editor, P/ESC to Pause, R to Restart.',
            touch: 'Tap to select and swap adjacent gems, or use the on-screen D-Pad and SWAP button. Dedicated HINT and EDIT buttons.'
        },
        tips: 'Look for 4-in-a-row and T-shapes to generate Flame and Star gems early. Saving a Hypercube to combine with another special gem or abundant color will trigger massive cascading multipliers!',
        powerUps: [
            {
                name: 'Flame Gem',
                icon: '🔥',
                description: 'Synthesized by matching 4 gems in a line. When matched, triggers a 3x3 radius explosion wiping surrounding gems.',
                rarity: 'Match 4'
            },
            {
                name: 'Star Gem',
                icon: '⭐',
                description: 'Synthesized by creating an intersecting T-shape or L-shape. When matched, fires laser beams wiping its entire row and column.',
                rarity: 'Match T or L'
            },
            {
                name: 'Hypercube',
                icon: '🌈',
                description: 'Synthesized by matching 5 gems in a straight line. Swap with any gem to disintegrate all gems of that color on the board.',
                rarity: 'Match 5'
            },
            {
                name: 'Cascade Multiplier',
                icon: '⚡',
                description: 'Falling gems that automatically trigger consecutive matches escalate the score multiplier (x2, x3, x4...) with rising musical chimes.',
                rarity: 'Chain Reaction'
            }
        ]
    },
    'tile-rummy': {
        id: 'tile-rummy',
        title: 'Tile Rummy',
        genre: 'Tile Strategy',
        shortDescription: 'Build runs and sets to empty your rack before a friend or the computer.',
        gameplay: 'Meet the opening minimum you selected. Then extend or rearrange table groups, leaving every group valid when you finish. Draw to end your turn if you cannot play.',
        features: ['Private rack handoffs for two local players', 'Computer opponent'],
        controls: {
            keyboard: 'Click tiles or select them with Tab and Enter.',
            touch: 'Tap tiles, then stage and play the meld.',
        },
        tips: 'Stage multiple melds to reach your opening minimum.',
    },
    backgammon: {
        id: 'backgammon',
        title: 'Backgammon',
        genre: 'Board Strategy',
        shortDescription: 'Race to bear off all 15 checkers against a friend or the computer.',
        gameplay: 'Roll the dice, build blocking points, and hit exposed checkers. Re-enter from the bar before moving other checkers. Once all your checkers reach your home board, start bearing them off.',
        features: ['Local two-player and solo play', 'Computer evaluates complete turns and possible replies', 'Legal move highlights and live pip counts'],
        controls: { keyboard: 'Use Tab to focus a checker or control. Press Enter or Space to select it.', touch: 'Tap a movable checker, then a highlighted point or Bear off.' },
        tips: 'Build adjacent points to block your opponent. Protect exposed checkers while you still have contact.',
    },
    chess: {
        id: 'chess',
        title: 'Chess',
        genre: 'Board Strategy',
        shortDescription: 'Play for checkmate against a friend or the computer.',
        gameplay: 'White moves first. Select a piece to see its legal moves. Checkmate wins the game.',
        features: ['Local two-player and computer modes', 'Castling, en passant, and pawn promotion'],
        controls: {
            keyboard: 'Click a piece and its destination, or use Tab and Enter.',
            touch: 'Tap a piece and then a highlighted destination.',
        },
        tips: 'Develop your pieces and keep your king safe.',
    },
    'russian-checkers': {
        id: 'russian-checkers',
        title: 'Russian Checkers',
        genre: 'Board Strategy',
        shortDescription: 'Play Russian draughts with backward captures, flying kings, and promotion during capture chains.',
        gameplay: 'White moves first. Captures are mandatory in both diagonal directions. Kings can move and capture along an entire diagonal. If a capture reaches the far rank, continue the chain as a king.',
        features: ['Local two-player and computer modes', 'Side selection and undo'],
        controls: {
            keyboard: 'Click a checker and a highlighted destination, or use Tab and Enter.',
            touch: 'Tap a checker and a highlighted destination.',
        },
        tips: 'Look at each legal landing square before choosing where a flying king stops.',
    },
    checkers: {
        id: 'checkers',
        title: 'Checkers',
        genre: 'Board Strategy',
        shortDescription: 'Play American checkers against a friend or the computer.',
        gameplay: 'Black moves first. Jumps are mandatory, and the same piece must continue jumping when possible. Reach the far edge to crown a king. You win when the opponent has no legal move.',
        features: ['Local two-player and computer modes', 'Mandatory captures, multiple jumps, and kings'],
        controls: {
            keyboard: 'Click a checker and its destination, or use Tab and Enter.',
            touch: 'Tap a checker and then a highlighted destination.',
        },
        tips: 'Look for moves that set up a chain of captures.',
    },
    dots: {
        id: 'dots',
        title: 'Dots',
        genre: 'Turn-Based Strategy & Encirclement',
        shortDescription: 'The classic graph-paper strategy game! Surround and capture enemy dots with continuous closed loops (bases).',
        gameplay: 'Players take turns placing one dot of their color on an empty grid intersection. Dots of the same color connect vertically, horizontally, or diagonally across one grid space. Closing a continuous loop around enemy dots creates a base with shaded territory. Each captured enemy dot inside earns +1 point. Empty bases without enemy dots are not allowed! If your opponent surrounds your base with another loop, your boundary dots are captured and the enemy dots you previously captured inside are freed.',
        features: [
            'Classic school notebook styling: graph paper, red margins, and ballpoint pen sounds',
            'Precise geometric capture detection with support for re-encirclement',
            'Tactical AI with three difficulty levels: Beginner, Intermediate, and Grandmaster',
            'Cross Start with four dots in the center for tactical action from the first move',
            'Play against AI or challenge a friend on the same screen (1v1 hotseat)',
            'Move hints, undo (Ctrl+Z), and switchable themes (Notebook / Blueprint)'
        ],
        controls: {
            keyboard: 'Click a grid intersection to place a dot. Space to pass. Ctrl+Z to undo. H for a hint. P or Esc to pause.',
            touch: 'Tap a grid intersection to place a dot. Use the Pass, Hint, and Undo buttons on the toolbar.'
        },
        tips: 'Build continuous diagonal barriers to divide enemy territory. Watch for three enemy dots surrounding one of yours, and occupy the fourth spot yourself to prevent the loop from closing!'
    }
};

