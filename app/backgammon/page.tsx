import { permanentRedirect } from 'next/navigation';
import { gamePath } from '@/data/gameCatalog';

export default function BackgammonPage() {
    permanentRedirect(gamePath('backgammon'));
}
