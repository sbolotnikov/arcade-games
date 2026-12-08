# LocalLink protocol

## Pairing

Protocol 1 uses an ordered, reliable WebRTC data channel named locallink. The host gathers local ICE candidates and exports its final SDP. The guest imports it and returns its final answer. The host checks type, UUID and expiry before applying the answer. Both sides use an empty ICE-server list.

A handoff is LL1.session.sha256.gzip-base64url. The compressed JSON carries protocol version, pair UUID, expiry, role and SDP. Easy scan limits QR payloads to 260 characters per frame for larger squares. Fewer frames retains the 700-character compact format. Multi-frame payloads use LLF1 with a UUID, one-based index and total. The scanner deduplicates frames and accepts any ordering. It rejects conflicts and validates the full payload after joining. The paste and file paths use the same parser. Pairing expires after ten minutes. Clock skew can prevent exchange.

After the channel opens, peers exchange HELLO with profile and random nonce. Both prove control of their device key by signing the protocol version, pair UUID, hash of the complete ordered offer and answer, both profiles and both nonces. Both display Connected only after signature verification and HELLO_ACK. The compared code is a short display of the SDP transcript hash. It is supplementary and needs an independent comparison to help detect replacement.

## Envelope

Every message carries protocol version, random message UUID, connection UUID, session UUID, sender UUID, strictly increasing sequence, timestamp and typed payload. The connection/session values are the same during a pairing. Relevant gameplay messages carry the separate match UUID. The sender is bound to the authenticated profile, and each payload is schema checked. Old or duplicate envelopes do not mutate state. New sequence gaps terminate the session. Frames, envelopes, rate and queue depth have explicit bounds.

## Match negotiation and commit

The host offers a match UUID with game, ruleset, engine version, assigned host color, controls for the casual clock, chat preference, and whether takebacks are enabled. The guest verifies configuration, sees the choices, and accepts or declines. The host explicitly starts an accepted invitation. Both verify the initial SHA-256 state hash.

Moves use integer board coordinates and optional source and promotion fields. The host and guest both resolve them against the existing engine's legal list before applying them. A transaction has a move UUID, sequential position, actor UUID, previous hash, move, resulting hash and optional clock balances. The host writes the committed record before sending MOVE_COMMIT. The guest independently applies and hashes it, saves it, then sends MOVE_ACK. The host waits for confirmation before another move. Chess keeps SAN history in addition to FEN. Each mandatory Checkers jump is a transaction, with the forced source, captured pieces and same active side preserved until the path ends.

Clocks support untimed play, five-minute countdown, and ten minutes with five-second Fischer increment. The host uses monotonic time, assigns the increment only when a turn ends, and publishes balance updates. Confirmed disconnect pauses the game; browser suspension can delay detection.

When enabled, a takeback requires agreement on the current hash. It restores the position before the last active move, including its matching clock checkpoint. It appends a hash-verified event to the journal, and recovery replays it in sequence.

## Recovery

On a mismatch the guest pauses and asks for history. A saved match can also be offered following a fresh pairing by the original host. The authenticated IDs and keys must match the saved header. The guest requests bounded batches of committed actions, independently replays from the initial state, compares each known history entry and checks the final hash before persisting. The host resumes only after the final acknowledgement. A peer whose locally known history is ahead or conflicts cannot silently be rolled back. No bare board snapshot is accepted.

## Backgammon and Tile Rummy

The host generates Backgammon dice and includes the faces in the committed action. Both clients validate dice bounds, phase and checker movement. Tile Rummy includes a shuffled deal and opening minimum in match configuration. Both peers validate tile ownership, the opening minimum and the complete table before committing a turn. The UI shows only each player's own rack. For replay and independent rule validation, both apps hold the deal, so a modified client can inspect hidden tiles.
