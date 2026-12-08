import { createHmac, timingSafeEqual } from 'crypto';

/** The headers AbuseZero signs every webhook request with. */
export const signatureHeaders = {
	id: 'abusezero-webhook-id',
	timestamp: 'abusezero-webhook-timestamp',
	signature: 'abusezero-webhook-signature',
} as const;

/** How far a request's timestamp may be from this clock, in seconds. AbuseZero signs every attempt again. */
export const signatureToleranceSeconds = 300;

const secretPrefix = 'whsk_';
const signaturePrefix = 'v1,';

export interface SignedRequest {
	/** The request's headers, with lowercase names. */
	headers: Record<string, string | string[] | undefined>;
	/** The request body exactly as it arrived. */
	body: Buffer | undefined;
	/** Now, in milliseconds since the Unix epoch. */
	now: number;
}

export type SignatureResult =
	| { verified: true; eventId: string; secret: string; event: Record<string, unknown> }
	| { verified: false; reason: string };

function header(headers: SignedRequest['headers'], name: string): string | undefined {
	const value = headers[name];
	return typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined;
}

/**
 * The signing key: the secret without `whsk_`, decoded from base64. A secret that doesn't start with `whsk_`, or doesn't
 * decode to exactly 32 bytes, has no key.
 */
export function signingKey(secret: string): Buffer | undefined {
	const value = secret.trim();
	if (!value.startsWith(secretPrefix)) return undefined;
	const encoded = value.slice(secretPrefix.length);
	if (!/^[A-Za-z0-9+/]+={0,2}$/.test(encoded) || encoded.length % 4 !== 0) return undefined;
	const key = Buffer.from(encoded, 'base64');
	return key.length === 32 ? key : undefined;
}

function sameText(first: string, second: string): boolean {
	const a = Buffer.from(first, 'utf8');
	const b = Buffer.from(second, 'utf8');
	return a.length === b.length && timingSafeEqual(a, b);
}

/** The body as a JSON object, or nothing when it isn't one. */
function parsedEvent(body: Buffer): Record<string, unknown> | undefined {
	let event: unknown;
	try {
		event = JSON.parse(body.toString('utf8'));
	} catch {
		return undefined;
	}
	return typeof event === 'object' && event !== null && !Array.isArray(event)
		? (event as Record<string, unknown>)
		: undefined;
}

/**
 * Checks a webhook request against the endpoint's signing secrets, in the order AbuseZero's developer docs give:
 * the three headers are present, the timestamp is within 5 minutes of now, one of the `v1,` signatures equals the
 * base64 HMAC-SHA256 of `{id}.{timestamp}.{raw body}` keyed with a secret (compared in constant time), and the body's
 * `id` equals `abusezero-webhook-id`. Anything else is never verified.
 */
export function verifySignature(
	request: SignedRequest,
	secrets: readonly string[],
): SignatureResult {
	const eventId = header(request.headers, signatureHeaders.id);
	const timestamp = header(request.headers, signatureHeaders.timestamp);
	const signatures = header(request.headers, signatureHeaders.signature);
	if (eventId === undefined || timestamp === undefined || signatures === undefined)
		return { verified: false, reason: 'missing signature headers' };
	if (request.body === undefined) return { verified: false, reason: 'missing body' };
	if (!/^\d{1,12}$/.test(timestamp)) return { verified: false, reason: 'unreadable timestamp' };
	const age = Math.abs(request.now / 1000 - Number(timestamp));
	if (age > signatureToleranceSeconds)
		return { verified: false, reason: 'timestamp too far from now' };

	const offered = signatures
		.split(' ')
		.filter((value) => value.startsWith(signaturePrefix))
		.map((value) => value.slice(signaturePrefix.length));
	for (const secret of secrets) {
		const key = signingKey(secret);
		if (key === undefined) continue;
		const expected = createHmac('sha256', key)
			.update(`${eventId}.${timestamp}.`)
			.update(request.body)
			.digest('base64');
		if (!offered.some((value) => sameText(expected, value))) continue;
		const event = parsedEvent(request.body);
		if (event === undefined || event.id !== eventId)
			return { verified: false, reason: "body doesn't match its headers" };
		return { verified: true, eventId, secret, event };
	}
	return { verified: false, reason: 'no matching signature' };
}
