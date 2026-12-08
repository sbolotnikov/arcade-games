export default function ChessPawn({ white }: { white: boolean }) {
    return (
        <svg aria-hidden="true" viewBox="0 0 40 40" className="pointer-events-none block aspect-square w-[72%] max-w-12">
            <path
                d="M20 4a7 7 0 0 1 4.4 12.4l1.5 9.1 4.5 4v5.5H9.6v-5.5l4.5-4 1.5-9.1A7 7 0 0 1 20 4Z"
                fill={white ? '#fff8e5' : '#101827'}
                stroke={white ? '#263245' : '#a6b3bf'}
                strokeWidth="1.7"
                strokeLinejoin="round"
            />
        </svg>
    );
}
