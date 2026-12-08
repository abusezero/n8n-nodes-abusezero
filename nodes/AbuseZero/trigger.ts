import { randomUUID } from 'crypto';
import type {
	IDataObject,
	IHookFunctions,
	IHttpRequestOptions,
	IN8nHttpFullResponse,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeOperationError } from 'n8n-workflow';
import { credentialType, errorDetails, isErrorEnvelope, splitIds } from './hooks';
import { baseUrl, triggerRoutes, type Route } from './routes';
import { signingKey } from './signature';

/** What the trigger keeps in the node's static data for each address it registered an endpoint for. */
export interface RegisteredEndpoint {
	/** The webhook endpoint's ID. */
	id: string;
	/** The endpoint's signing secret, from the response that added it. */
	secret: string;
	/** Whether n8n registered the address while listening for a test event. */
	test: boolean;
	/** The IDs of the latest events passed on to the workflow, newest last. */
	received: string[];
}

/** How many event IDs each endpoint remembers, to drop an event that arrives again. */
export const rememberedEvents = 100;

/** How long each request to the AbuseZero REST API may take, in milliseconds. */
export const requestTimeout = 15000;

/** The node's registered endpoints, keyed by the exact webhook address each was registered for. */
export function registeredEndpoints(staticData: IDataObject): Record<string, RegisteredEndpoint> {
	const current = staticData.endpoints;
	if (typeof current !== 'object' || current === null || Array.isArray(current))
		staticData.endpoints = {};
	return staticData.endpoints as unknown as Record<string, RegisteredEndpoint>;
}

/** The address n8n gives this trigger: the test address while listening for a test event, otherwise the production one. */
export function webhookAddress(context: IHookFunctions): string {
	const address = context.getNodeWebhookUrl('default');
	if (!address)
		throw new NodeOperationError(
			context.getNode(),
			'This n8n has no webhook address for the trigger',
		);
	return address;
}

/** Two addresses are the same endpoint when they're equal once parsed, as AbuseZero stores them. */
export function sameAddress(first: string, second: string): boolean {
	return normalized(first) === normalized(second);
}

function normalized(address: string): string {
	if (!URL.canParse(address)) return address;
	return new URL(address).href;
}

export interface EndpointSettings {
	events: string[];
	benefit_ids: string[];
	denied_only: boolean;
}

/** The endpoint settings the node's fields describe. */
export function endpointSettings(context: IHookFunctions): EndpointSettings {
	const chosen = context.getNodeParameter('events', []);
	const events = Array.isArray(chosen) ? chosen.map(String).filter((event) => event !== '') : [];
	if (events.length === 0)
		throw new NodeOperationError(context.getNode(), "Choose at least one event in 'Events'");
	const options = context.getNodeParameter('options', {});
	const chosenOptions = typeof options === 'object' && options !== null ? (options as IDataObject) : {};
	const benefitIds = splitIds(chosenOptions.benefitIds);
	const deniedOnly = events.includes('evaluation.completed') && chosenOptions.deniedOnly === true;
	return { events, benefit_ids: benefitIds, denied_only: deniedOnly };
}

/** A request's reply, or what kept it from arriving. */
export type Reply =
	| { reached: true; statusCode: number; body: unknown; headers: IDataObject }
	| { reached: false; error: unknown };

/** Sends one request to the AbuseZero REST API with the trigger's credential. A reply of any status is returned. */
async function send(
	context: IHookFunctions,
	route: Route,
	options: { id?: string; body?: IDataObject; qs?: IDataObject; idempotencyKey?: string } = {},
): Promise<Reply> {
	const request: IHttpRequestOptions = {
		method: route.method,
		baseURL: baseUrl,
		url: route.path.replace('{id}', encodeURIComponent(options.id ?? '')),
		headers: {
			Accept: 'application/json',
			...(options.idempotencyKey === undefined
				? {}
				: { 'Idempotency-Key': options.idempotencyKey }),
		},
		json: true,
		returnFullResponse: true,
		ignoreHttpStatusErrors: true,
		timeout: requestTimeout,
	};
	if (options.body !== undefined) request.body = options.body;
	if (options.qs !== undefined) request.qs = options.qs;
	try {
		const response = (await context.helpers.httpRequestWithAuthentication.call(
			context,
			credentialType,
			request,
		)) as IN8nHttpFullResponse;
		return {
			reached: true,
			statusCode: response.statusCode,
			body: response.body,
			headers: (response.headers ?? {}) as IDataObject,
		};
	} catch (error) {
		return { reached: false, error };
	}
}

function apiCode(reply: Reply): string | undefined {
	return reply.reached && isErrorEnvelope(reply.body) ? reply.body.error.code : undefined;
}

/** Whether a reply says AbuseZero is busy or briefly unavailable, rather than refusing the request. */
function unavailable(reply: Reply): boolean {
	return !reply.reached || reply.statusCode === 429 || reply.statusCode >= 500;
}

/** Plain words for the refusals a trigger meets while registering. The API's own message, code and request ID stay. */
function plainWords(code: string, address: string | undefined) {
	if (code === 'WEBHOOK_ENDPOINT_LIMIT')
		return {
			message: 'Your AbuseZero workspace has no room for another webhook endpoint',
			description:
				"A workspace can have 10 webhook endpoints. While you listen for a test event in a published workflow, its AbuseZero Trigger uses 2. Delete an endpoint you don't need in Developers → API & Webhooks → Webhooks in the AbuseZero dashboard, then try again.",
		};
	if (code === 'WEBHOOK_URL_INVALID')
		return {
			message: 'AbuseZero sends webhooks only to public HTTPS addresses',
			description: `This n8n's webhook address is ${address ?? 'not public'}. Make n8n reachable at a public HTTPS address. If it runs behind a proxy, set n8n's WEBHOOK_URL to that address. Then try again.`,
		};
	return undefined;
}

/** Turns a reply that didn't succeed into an n8n error that keeps the API's own message, code and request ID. */
export function replyError(
	context: IHookFunctions,
	reply: Reply,
	address?: string,
): NodeApiError | NodeOperationError {
	if (!reply.reached) {
		if (reply.error instanceof NodeApiError || reply.error instanceof NodeOperationError)
			return reply.error;
		const message = reply.error instanceof Error ? reply.error.message : String(reply.error);
		return new NodeApiError(context.getNode(), { message } as JsonObject, {
			message: "AbuseZero couldn't be reached",
			description: message,
		});
	}
	const body = reply.body;
	if (isErrorEnvelope(body)) {
		const plain = plainWords(body.error.code, address);
		return new NodeApiError(context.getNode(), body as unknown as JsonObject, {
			message: plain?.message ?? body.error.message,
			description: plain
				? `${plain.description} AbuseZero's response: ${body.error.message} ${errorDetails(body)}`
				: errorDetails(body),
			httpCode: String(reply.statusCode),
		});
	}
	const requestId = reply.headers['x-request-id'];
	return new NodeApiError(
		context.getNode(),
		{
			statusCode: reply.statusCode,
			...(typeof requestId === 'string' ? { request_id: requestId } : {}),
		},
		{ httpCode: String(reply.statusCode) },
	);
}

export interface ListedEndpoint {
	id: string;
	url: string;
}

export type EndpointList =
	| { reached: true; endpoints: ListedEndpoint[] }
	| { reached: false; reply: Reply; reason: string };

/**
 * Lists the workspace's webhook endpoints, usually in one request. When AbuseZero is busy or can't be reached, the list
 * says so instead. Any other refusal, such as a key without `operations:general`, stops with the API's error.
 */
export async function listEndpoints(context: IHookFunctions): Promise<EndpointList> {
	const endpoints: ListedEndpoint[] = [];
	let cursor: string | undefined;
	for (let page = 0; page < 10; page++) {
		const reply = await send(context, triggerRoutes.list, {
			qs: { limit: 100, ...(cursor === undefined ? {} : { cursor }) },
		});
		if (unavailable(reply)) {
			const reason = reply.reached
				? `HTTP ${reply.statusCode}`
				: reply.error instanceof Error
					? reply.error.message
					: String(reply.error);
			return { reached: false, reply, reason };
		}
		if (!reply.reached || reply.statusCode >= 400) throw replyError(context, reply);
		const page_ = (reply.body ?? {}) as { data?: unknown; next_cursor?: unknown };
		for (const item of Array.isArray(page_.data) ? page_.data : []) {
			const { id, url } = (item ?? {}) as { id?: unknown; url?: unknown };
			if (typeof id === 'string' && typeof url === 'string') endpoints.push({ id, url });
		}
		cursor =
			typeof page_.next_cursor === 'string' && page_.next_cursor !== ''
				? page_.next_cursor
				: undefined;
		if (cursor === undefined) break;
	}
	return { reached: true, endpoints };
}

/** Adds an endpoint for the address with a new idempotency key. Its reply carries the signing secret, once. */
export async function createEndpoint(
	context: IHookFunctions,
	address: string,
	settings: EndpointSettings,
): Promise<Reply> {
	return await send(context, triggerRoutes.create, {
		body: { url: address, ...settings },
		idempotencyKey: `n8n-${randomUUID()}`,
	});
}

/** Whether AbuseZero refused an endpoint because the same idempotency key already added one. */
export function secretAlreadyShown(reply: Reply): boolean {
	return reply.reached && reply.statusCode === 409 && apiCode(reply) === 'SECRET_ALREADY_SHOWN';
}

/** Deletes an endpoint. One that's already gone counts as deleted. */
export async function deleteEndpoint(context: IHookFunctions, id: string): Promise<void> {
	const reply = await send(context, triggerRoutes.delete, {
		id,
		idempotencyKey: `n8n-delete-${id}`,
	});
	if (reply.reached && reply.statusCode === 404 && apiCode(reply) === 'WEBHOOK_ENDPOINT_NOT_FOUND')
		return;
	if (!reply.reached || reply.statusCode >= 400) throw replyError(context, reply);
}

/** Deletes every endpoint at exactly this address. The node holds no signing secret for any of them. */
export async function deleteEndpointsAt(
	context: IHookFunctions,
	address: string,
	endpoints: ListedEndpoint[],
): Promise<void> {
	for (const endpoint of endpoints) {
		if (sameAddress(endpoint.url, address)) await deleteEndpoint(context, endpoint.id);
	}
}

/**
 * Asks AbuseZero to send the new endpoint a free test event of the first chosen type, so a sample arrives while n8n
 * listens. A test event that can't be sent leaves the endpoint in place and is noted in n8n's log. It never rejects.
 */
export async function requestTestEvent(
	context: IHookFunctions,
	id: string,
	type: string,
): Promise<void> {
	const reply = await send(context, triggerRoutes.test, {
		id,
		body: { type },
		idempotencyKey: `n8n-test-${id}`,
	});
	if (reply.reached && reply.statusCode < 400) return;
	const reason = replyError(context, reply).message;
	context.logger.warn(
		`AbuseZero Trigger: no test event was sent to webhook endpoint ${id}: ${reason}`,
	);
}

/** Whether n8n is registering the trigger to listen for a test event, rather than for a published workflow. */
function listeningForTest(context: IHookFunctions): boolean {
	return context.getMode() === 'manual';
}

/**
 * n8n's `checkExists`. With no endpoint recorded for this address, it answers no without a request. Otherwise it lists
 * the workspace's endpoints once and answers yes only when the recorded endpoint is there at exactly this address.
 * When AbuseZero is busy or can't be reached, it answers yes and keeps the record, so n8n never adds a second endpoint
 * for an address that already has one. The failure is written to n8n's log.
 */
export async function confirmEndpoint(context: IHookFunctions): Promise<boolean> {
	const address = webhookAddress(context);
	const endpoints = registeredEndpoints(context.getWorkflowStaticData('node'));
	const recorded = endpoints[address];
	if (recorded === undefined) return false;
	const listed = await listEndpoints(context);
	if (!listed.reached) {
		context.logger.warn(
			`AbuseZero Trigger: AbuseZero couldn't be reached to confirm webhook endpoint ${recorded.id} (${listed.reason}). It's kept as it is.`,
		);
		return true;
	}
	if (
		listed.endpoints.some(
			(endpoint) => endpoint.id === recorded.id && sameAddress(endpoint.url, address),
		)
	)
		return true;
	delete endpoints[address];
	return false;
}

/**
 * n8n's `create`. Adds an endpoint for exactly this address and records its ID and signing secret. Before that, it
 * deletes the endpoints the node recorded for the same kind of address (test or published), which n8n may have given
 * another address since, and any endpoint at exactly this address that the node holds no secret for. While n8n listens
 * for a test event, it asks AbuseZero for one.
 */
export async function registerEndpoint(context: IHookFunctions): Promise<boolean> {
	const address = webhookAddress(context);
	const settings = endpointSettings(context);
	const test = listeningForTest(context);
	const endpoints = registeredEndpoints(context.getWorkflowStaticData('node'));

	for (const [other, recorded] of Object.entries(endpoints)) {
		if (recorded.test !== test) continue;
		await deleteEndpoint(context, recorded.id);
		delete endpoints[other];
	}
	const listed = await listEndpoints(context);
	if (!listed.reached) throw replyError(context, listed.reply);
	await deleteEndpointsAt(context, address, listed.endpoints);

	let reply = await createEndpoint(context, address, settings);
	if (secretAlreadyShown(reply)) {
		const again = await listEndpoints(context);
		if (!again.reached) throw replyError(context, again.reply);
		await deleteEndpointsAt(context, address, again.endpoints);
		reply = await createEndpoint(context, address, settings);
	}
	if (!reply.reached || reply.statusCode >= 400) throw replyError(context, reply, address);

	const created = (reply.body ?? {}) as { id?: unknown; secret?: unknown };
	if (typeof created.id !== 'string')
		throw new NodeOperationError(
			context.getNode(),
			"AbuseZero's response has no webhook endpoint ID",
		);
	if (typeof created.secret !== 'string' || signingKey(created.secret) === undefined) {
		await deleteEndpoint(context, created.id);
		throw new NodeOperationError(
			context.getNode(),
			"AbuseZero's response has no signing secret for the webhook endpoint",
			{ description: 'The endpoint was deleted again. Try again in a moment.' },
		);
	}
	endpoints[address] = { id: created.id, secret: created.secret, test, received: [] };

	// Sent without waiting, so n8n finishes setting up the listener before the test event can arrive.
	if (test) void requestTestEvent(context, created.id, settings.events[0]);
	return true;
}

/** n8n's `delete`. Deletes only the endpoint the node recorded for this address, then forgets it. */
export async function removeEndpoint(context: IHookFunctions): Promise<boolean> {
	const address = webhookAddress(context);
	const endpoints = registeredEndpoints(context.getWorkflowStaticData('node'));
	const recorded = endpoints[address];
	if (recorded === undefined) return true;
	await deleteEndpoint(context, recorded.id);
	delete endpoints[address];
	return true;
}

/**
 * Records an event's ID for an endpoint. Returns false when the endpoint already passed the event on, so a retry or a
 * resend of the same event doesn't start the workflow twice.
 */
export function acceptEvent(endpoint: RegisteredEndpoint, eventId: string): boolean {
	if (!Array.isArray(endpoint.received)) endpoint.received = [];
	if (endpoint.received.includes(eventId)) return false;
	endpoint.received.push(eventId);
	if (endpoint.received.length > rememberedEvents)
		endpoint.received.splice(0, endpoint.received.length - rememberedEvents);
	return true;
}
