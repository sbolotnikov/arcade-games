import { useNativeGameplay } from '@/features/platform/NativeRuntime';
import TetrisGame from '@/components/games/TetrisGame';
import SnakeGame from '@/components/games/SnakeGame';
import DoodleJumpGame from '@/components/games/DoodleJumpGame';
import DiggerGame from '@/components/games/DiggerGame';
import XonixGame from '@/components/games/XonixGame';
import SpaceInvadersGame from '@/components/games/SpaceInvadersGame';
import PolePositionGame from '@/components/games/PolePositionGame';
import ArkanoidGame from '@/components/games/ArkanoidGame';
import ColumnsGame from '@/components/games/ColumnsGame';
import TapperGame from '@/components/games/TapperGame';
import SuperMarioGame from '@/components/games/SuperMarioGame';
import { OthelloGame } from '@/components/games/OthelloGame';
import { RenjuGame } from '@/components/games/RenjuGame';
import Game1942 from '@/components/games/Game1942';
import { BejeweledGame } from '@/components/games/BejeweledGame';
import { TileRummyGame } from '@/components/games/TileRummyGame';
import { BackgammonGame } from '@/components/games/BackgammonGame';
import { StrategyBoardGame } from '@/components/games/StrategyBoardGame';
import { DotsGame } from '@/components/games/DotsGame';

export type ArcadeControls = 'keyboard' | 'on-screen';

interface ArcadeGameProps {
    id: string;
    playerName: string;
    controlType: ArcadeControls;
    onBack: () => void;
}

export default function ArcadeGame({ id, ...props }: ArcadeGameProps) {
    useNativeGameplay(true);
    switch (id) {
        case 'tetris':
            return <TetrisGame {...props} />;
        case 'snake':
            return <SnakeGame {...props} />;
        case 'doodlejump':
            return <DoodleJumpGame {...props} />;
        case 'digger':
            return <DiggerGame {...props} />;
        case 'xonix':
            return <XonixGame {...props} />;
        case 'spaceinvaders':
            return <SpaceInvadersGame {...props} />;
        case 'poleposition':
            return <PolePositionGame {...props} />;
        case 'arkanoid':
            return <ArkanoidGame {...props} />;
        case 'columns':
            return <ColumnsGame {...props} />;
        case 'tapper':
            return <TapperGame {...props} />;
        case 'supermario':
            return <SuperMarioGame {...props} />;
        case 'othello':
            return <OthelloGame {...props} />;
        case 'renju':
            return <RenjuGame {...props} />;
        case '1942':
        case 'game1942':
            return <Game1942 {...props} />;
        case 'bejeweled':
            return <BejeweledGame {...props} />;
        case 'tile-rummy':
            return <TileRummyGame onExit={props.onBack} />;
        case 'backgammon':
            return <BackgammonGame onExit={props.onBack} />;
        case 'chess':
        case 'checkers':
        case 'russian-checkers':
            return <StrategyBoardGame key={id} game={id} onExit={props.onBack} />;
        case 'dots':
            return <DotsGame {...props} />;
        default:
            return null;
    }
}
