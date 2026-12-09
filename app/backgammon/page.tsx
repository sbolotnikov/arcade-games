import { permanentRedirect } from 'next/navigation';
import SharedGame from '@/components/SharedGame';
import { GAME_DESCRIPTIONS } from '@/data/gameDescriptions';
import { gamePath } from '@/data/gameCatalog';

export default function BackgammonPage() {
    if (process.env.NEXT_PUBLIC_ARCADE_NATIVE_BUILD === '1') {
        const info = GAME_DESCRIPTIONS.backgammon;
        return <SharedGame id="backgammon" title={info.title} description={info.shortDescription}
            poster="/posters/backgammon.png" unifiedControls />;
    }
    permanentRedirect(gamePath('backgammon'));
}
