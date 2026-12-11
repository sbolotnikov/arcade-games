export default function ChessPawn({ white }: { white: boolean }) {
    const finish = white
        ? { body: '#fff8e5', outline: '#303023', bevel: '#dfcca5', highlight: '#ffffff' }
        : { body: '#101827', outline: '#a6b3bf', bevel: '#303a49', highlight: '#586778' };

    return (
        <svg aria-hidden="true" viewBox="0 0 48 48" className="pointer-events-none block aspect-square w-[78%] max-w-12">
            <path
                d="M24 4a8.5 8.5 0 0 1 5.5 15h1.7a2 2 0 0 1 0 4h-2.6c.7 4.8 2.8 8.5 6.8 11.5h1.2a2.4 2.4 0 0 1 2.4 2.4v1.2a3 3 0 0 1 2 2.9v2H7v-2a3 3 0 0 1 2-2.9v-1.2a2.4 2.4 0 0 1 2.4-2.4h1.2c4-3 6.1-6.7 6.8-11.5h-2.6a2 2 0 0 1 0-4h1.7A8.5 8.5 0 0 1 24 4Z"
                fill={finish.body}
                stroke={finish.outline}
                strokeWidth="1.8"
                strokeLinejoin="round"
            />
            <path d="M25 24.5h2.3c1.1 4 2.9 7 5.6 9.4H19.4c3.5-2.9 5.1-5.8 5.6-9.4ZM9 39h30v2.7H9Z" fill={finish.bevel} />
            <path d="M19.4 12.7a4.8 4.8 0 0 1 4.8-4.9M17 21h14M13 36.2h22" fill="none"
                stroke={finish.highlight} strokeWidth="1.65" strokeLinecap="round" />
        </svg>
    );
}
