import { Gunzip, gzipSync } from 'fflate';
import { z } from 'zod';
import { digest, identifier, VERSION } from './protocol';

export const expiry = 10 * 60_000;
const maxSdp = 28_000;
const maxEncoded = 32_000;
const easyChunkSize = 260;
const compactChunkSize = 700;
const maxFrames = Math.ceil(maxEncoded / easyChunkSize);
const encoder = new TextEncoder();
const signalSchema = z.strictObject({
    version: z.literal(VERSION),
    session: identifier,
    expires: z.number().int(),
    type: z.enum(['offer', 'answer']),
    sdp: z.string().min(1).max(maxSdp),
});
export type Signal = z.infer<typeof signalSchema>;

export function base64(bytes: Uint8Array) {
    return btoa(Array.from(bytes, byte => String.fromCharCode(byte)).join(''))
        .replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

export function unbase64(value: string) {
    if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new Error('The pairing data contains invalid characters.');
    return Uint8Array.from(atob(value.replaceAll('-', '+').replaceAll('_', '/')), char => char.charCodeAt(0));
}

export async function sha256(text: string) {
    const sum = await crypto.subtle.digest('SHA-256', encoder.encode(text));
    return Array.from(new Uint8Array(sum), byte => byte.toString(16).padStart(2, '0')).join('');
}

async function transform(bytes: Uint8Array<ArrayBuffer>, decompress: boolean) {
    if (!decompress && typeof CompressionStream === 'undefined') return gzipSync(bytes);
    if (decompress && typeof DecompressionStream === 'undefined') {
        const decoded = new Uint8Array(maxSdp * 2);
        let size = 0;
        const unzip = new Gunzip(chunk => {
            if (size + chunk.length > decoded.length) throw new Error('Pairing data exceeds the size limit.');
            decoded.set(chunk, size);
            size += chunk.length;
        });
        // Feed small chunks to keep the amount expanded per callback bounded.
        for (let start = 0; start < bytes.length; start += 128) {
            unzip.push(bytes.subarray(start, start + 128), start + 128 >= bytes.length);
        }
        return decoded.subarray(0, size);
    }
    const stream = new Blob([bytes]).stream().pipeThrough(decompress
        ? new DecompressionStream('gzip') : new CompressionStream('gzip'));
    const reader = stream.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.length;
        if (size > (decompress ? maxSdp * 2 : maxEncoded)) {
            await reader.cancel();
            throw new Error('Pairing data exceeds the size limit.');
        }
        chunks.push(value);
    }
    const result = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
        result.set(chunk, offset);
        offset += chunk.length;
    }
    return result;
}

export async function encodeSignal(signal: Signal) {
    const raw = JSON.stringify(signalSchema.parse(signal));
    const compressed = base64(await transform(encoder.encode(raw), false));
    const value = `LL1.${signal.session}.${await sha256(compressed)}.${compressed}`;
    if (value.length > maxEncoded) throw new Error('Pairing data is too large.');
    return value;
}

export async function decodeSignal(value: string): Promise<Signal> {
    const input = value.trim();
    if (input.length > maxEncoded) throw new Error('Pairing data is too large.');
    const [prefix, session, hash, compressed, ...extra] = input.split('.');
    if (prefix !== 'LL1' || extra.length || !identifier.safeParse(session).success ||
        !digest.safeParse(hash).success || !compressed || await sha256(compressed) !== hash) {
        throw new Error('Pairing data is incomplete, damaged, or from an incompatible version.');
    }
    const signal = signalSchema.parse(JSON.parse(new TextDecoder('utf-8', { fatal: true })
        .decode(await transform(unbase64(compressed), true))));
    if (signal.session !== session) throw new Error('Pairing session does not match.');
    if (signal.expires <= Date.now() || signal.expires > Date.now() + expiry * 2) {
        throw new Error('This pairing has expired. Ask the host to create a new offer and check both clocks.');
    }
    return signal;
}

export function qrFrames(value: string, mode: 'easy' | 'compact' = 'easy') {
    const chunkSize = mode === 'easy' ? easyChunkSize : compactChunkSize;
    if (value.length <= chunkSize) return [value];
    const session = value.split('.')[1];
    const count = Math.ceil(value.length / chunkSize);
    return Array.from({ length: count }, (_, index) =>
        `LLF1.${session}.${index + 1}.${count}.${value.slice(index * chunkSize, (index + 1) * chunkSize)}`);
}

export class FrameCollector {
    private session = '';
    private total = 0;
    private frameSize = 0;
    private parts = new Map<number, string>();

    add(frame: string) {
        if (frame.startsWith('LL1.') && frame.length <= compactChunkSize) return { value: frame, count: 1, total: 1, missing: undefined };
        const match = /^LLF1\.([0-9a-f-]{36})\.(\d{1,3})\.(\d{1,3})\.([.A-Za-z0-9_-]{1,700})$/.exec(frame);
        if (!match || !identifier.safeParse(match[1]).success) return null;
        const [, session, indexText, totalText, chunk] = match;
        const index = Number(indexText);
        const total = Number(totalText);
        if (total < 2 || total > maxFrames || index < 1 || index > total) return null;
        if (index < total && chunk.length !== easyChunkSize && chunk.length !== compactChunkSize) return null;
        const frameSize = this.frameSize || (index < total ? chunk.length : 0);
        const lastSize = index === total ? chunk.length : this.parts.get(total)?.length;
        if (frameSize && ((index < total && chunk.length !== frameSize) ||
            (lastSize !== undefined && (lastSize > frameSize || (total - 1) * frameSize + lastSize > maxEncoded)) ||
            (total - 1) * frameSize >= maxEncoded)) return null;
        if (this.session && (this.session !== session || this.total !== total)) return null;
        this.session = session;
        this.total = total;
        this.frameSize = frameSize;
        if (this.parts.has(index) && this.parts.get(index) !== chunk) throw new Error('Conflicting QR frame. Restart scanning.');
        this.parts.set(index, chunk);
        let missing = 1;
        while (missing <= total && this.parts.has(missing)) missing++;
        return {
            missing: missing <= total ? missing : undefined,
            count: this.parts.size,
            total,
            value: this.parts.size === total
                ? Array.from({ length: total }, (_, part) => this.parts.get(part + 1)).join('') : undefined,
        };
    }
}
