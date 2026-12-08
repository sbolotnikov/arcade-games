import { type Profile, profileSchema } from './protocol';
import { base64, unbase64 } from './signaling';

const keyName = 'arcade_locallink_identity_v1';
type Identity = { profile: Profile; privateKey: CryptoKey };
const curve = { name: 'ECDSA', namedCurve: 'P-256' };
const algorithm = { name: 'ECDSA', hash: 'SHA-256' };
let cachedIdentity: Promise<Identity> | undefined;

export function getIdentity(): Promise<Identity> {
    cachedIdentity ??= loadIdentity().catch(error => {
        cachedIdentity = undefined;
        throw error;
    });
    return cachedIdentity;
}

async function loadIdentity(): Promise<Identity> {
    const name = (localStorage.getItem('arcade_player') || 'Guest').trim().slice(0, 24) || 'Guest';
    const raw = localStorage.getItem(keyName);
    if (raw) {
        const { profile, secret } = JSON.parse(raw);
        const privateKey = await crypto.subtle.importKey('jwk', secret, curve, false, ['sign']);
        return { profile: { ...profileSchema.parse(profile), name }, privateKey };
    }
    const { publicKey, privateKey } = await crypto.subtle.generateKey(curve, true, ['sign', 'verify']);
    const key = base64(new Uint8Array(await crypto.subtle.exportKey('raw', publicKey)));
    const profile = { id: crypto.randomUUID(), name, key };
    const secret = await crypto.subtle.exportKey('jwk', privateKey);
    localStorage.setItem(keyName, JSON.stringify({ profile, secret }));
    return { profile, privateKey };
}

export async function sign(identity: Identity, transcript: string) {
    return base64(new Uint8Array(await crypto.subtle.sign(algorithm, identity.privateKey, new TextEncoder().encode(transcript))));
}

export async function verify(profile: Profile, proof: string, transcript: string) {
    const key = await crypto.subtle.importKey('raw', unbase64(profile.key), curve, false, ['verify']);
    return crypto.subtle.verify(algorithm, key, unbase64(proof), new TextEncoder().encode(transcript));
}

const trustKey = 'arcade_locallink_trusted_v1';
export function trustedPeers(): Profile[] {
    try {
        const parsed = profileSchema.array().safeParse(JSON.parse(localStorage.getItem(trustKey) ?? '[]'));
        return parsed.success ? parsed.data : [];
    } catch {
        return [];
    }
}
export function setTrust(peer: Profile, remember: boolean) {
    const peers = trustedPeers().filter(item => item.id !== peer.id);
    if (remember) peers.unshift(peer);
    localStorage.setItem(trustKey, JSON.stringify(peers.slice(0, 30)));
}
