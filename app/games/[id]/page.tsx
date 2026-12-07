import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import SharedGame from '@/components/SharedGame';
import { ALL_GAMES, gamePath } from '@/data/gameCatalog';
import { GAME_DESCRIPTIONS } from '@/data/gameDescriptions';

type Props = { params: Promise<{ id: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
    return ALL_GAMES.map(({ id }) => ({ id }));
}

function getGame(id: string) {
    const game = ALL_GAMES.find(entry => entry.id === id);
    if (!game) notFound();
    return { game, info: GAME_DESCRIPTIONS[id] };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
    const { game, info } = getGame((await params).id);
    const title = info.title + ' | Arcade';
    const description = info.shortDescription;
    const origin = process.env.NEXTAUTH_URL ||
        (process.env.VERCEL_PROJECT_PRODUCTION_URL && 'https://' + process.env.VERCEL_PROJECT_PRODUCTION_URL) ||
        'https://arcade-games-rho.vercel.app';
    const images = [{ url: game.poster, alt: info.title + ' arcade poster' }];

    return {
        metadataBase: new URL(origin),
        title,
        description,
        openGraph: { title, description, type: 'website', url: gamePath(game.id), images },
        twitter: { card: 'summary_large_image', title, description, images },
    };
}

export default async function GamePage({ params }: Props) {
    const { game, info } = getGame((await params).id);
    return <SharedGame id={game.id} title={info.title} description={info.shortDescription}
        poster={game.poster} unifiedControls={game.unifiedControls} />;
}
