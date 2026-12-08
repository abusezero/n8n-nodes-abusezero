import { createHash } from 'crypto';
import type {
	DeclarativeRestApiSettings,
	IDataObject,
	IExecutePaginationFunctions,
	IExecuteSingleFunctions,
	IHttpRequestOptions,
	IN8nHttpFullResponse,
	INodeExecutionData,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError } from 'n8n-workflow';

/** The credential type every request is sent with. */
export const credentialType = 'abuseZeroApi';

export interface ApiErrorEnvelope {
	error: { code: string; message: string; field?: string };
	request_id?: string;
}

/** Whether a response body is the AbuseZero REST API's error object. */
export function isErrorEnvelope(body: unknown): body is ApiErrorEnvelope {
	if (typeof body !== 'object' || body === null) return false;
	const error = (body as { error?: unknown }).error;
	if (typeof error !== 'object' || error === null) return false;
	const { code, message } = error as { code?: unknown; message?: unknown };
	return typeof code === 'string' && typeof message === 'string';
}

/** The error's code, field and request ID, as shown under its message. */
export function errorDetails(body: ApiErrorEnvelope): string {
	const details = [`Code: ${body.error.code}`];
	if (body.error.field) details.push(`Field: ${body.error.field}`);
	if (body.request_id) details.push(`Request ID: ${body.request_id}`);
	return details.join(' · ');
}

/**
 * Removes optional values that were left empty, so the request carries only the fields that were set.
 * Arrays, `false`, `0` and `null` are kept: an empty benefit list and a `null` expiry mean something.
 */
export function compact(value: unknown): unknown {
	if (Array.isArray(value)) return value;
	if (typeof value !== 'object' || value === null) return value;
	const result: IDataObject = {};
	for (const [key, entry] of Object.entries(value as IDataObject)) {
		const kept = compact(entry);
		if (kept === undefined || kept === '') continue;
		if (
			typeof kept === 'object' &&
			kept !== null &&
			!Array.isArray(kept) &&
			Object.keys(kept).length === 0
		)
			continue;
		result[key] = kept as IDataObject[string];
	}
	return result;
}

export interface IdempotencyKeyParts {
	executionId: string;
	nodeId: string;
	runIndex: number;
	itemIndex: number;
	method: string;
	url: string;
	body: unknown;
}

/**
 * The idempotency key for one write: the same for every attempt n8n makes at the same item of the same run,
 * and different for any other item, run, execution or request.
 */
export function idempotencyKey(parts: IdempotencyKeyParts): string {
	const digest = createHash('sha256')
		.update(
			JSON.stringify([
				parts.executionId,
				parts.nodeId,
				parts.runIndex,
				parts.itemIndex,
				parts.method,
				parts.url,
				parts.body,
			]),
		)
		.digest('hex');
	return `n8n-${digest}`;
}

/** Splits a comma-separated list of IDs, keeping each ID as text. */
export function splitIds(value: unknown): string[] {
	if (Array.isArray(value)) return value.map((id) => String(id).trim()).filter((id) => id !== '');
	if (typeof value !== 'string') return [];
	return value
		.split(',')
		.map((id) => id.trim())
		.filter((id) => id !== '');
}

/** Pre-send step for every write: sends only the fields that were set, and an `Idempotency-Key`. */
export async function prepareWrite(
	this: IExecuteSingleFunctions,
	requestOptions: IHttpRequestOptions,
): Promise<IHttpRequestOptions> {
	const fields = { ...((requestOptions.body ?? {}) as IDataObject) };
	if (fields.benefit_ids !== undefined) fields.benefit_ids = splitIds(fields.benefit_ids);
	const body = compact(fields) as IDataObject;
	requestOptions.body = body;

	const ownKey = String(this.getNodeParameter('options.idempotencyKey', '') ?? '').trim();
	const itemIndex = this.getItemIndex();
	const key =
		ownKey ||
		idempotencyKey({
			executionId: String(this.getExecutionId() ?? ''),
			nodeId: this.getNode().id ?? this.getNode().name,
			runIndex: Number(this.getWorkflowDataProxy(itemIndex).$runIndex ?? 0),
			itemIndex,
			method: String(requestOptions.method ?? ''),
			url: String(requestOptions.url ?? ''),
			body,
		});
	requestOptions.headers = { ...requestOptions.headers, 'Idempotency-Key': key };
	return requestOptions;
}

/**
 * Turns an error response into an n8n error. The API's message is shown as it is, with its code and request ID.
 */
export function apiError(
	context: IExecuteSingleFunctions,
	response: IN8nHttpFullResponse,
): NodeApiError {
	const body = response.body;
	const itemIndex = context.getItemIndex();
	if (isErrorEnvelope(body)) {
		return new NodeApiError(context.getNode(), body as unknown as JsonObject, {
			message: body.error.message,
			description: errorDetails(body),
			httpCode: String(response.statusCode),
			itemIndex,
		});
	}
	const requestId = response.headers?.['x-request-id'];
	return new NodeApiError(
		context.getNode(),
		{
			statusCode: response.statusCode,
			...(typeof requestId === 'string' ? { request_id: requestId } : {}),
		},
		{ httpCode: String(response.statusCode), itemIndex },
	);
}

/** Post-receive step for every operation: an error response stops the item with the API's own error. */
export async function throwOnError(
	this: IExecuteSingleFunctions,
	items: INodeExecutionData[],
	response: IN8nHttpFullResponse,
): Promise<INodeExecutionData[]> {
	if (response.statusCode >= 400) throw apiError(this, response);
	return items;
}

interface ListPage {
	data?: IDataObject[];
	next_cursor?: string | null;
}

/**
 * Pagination for Get Many. Without Return All it reads one page of up to Limit results. With Return All it reads
 * every page, sending each `next_cursor` back unchanged until there is none.
 */
export async function paginate(
	this: IExecutePaginationFunctions,
	requestData: DeclarativeRestApiSettings.ResultOptions,
): Promise<INodeExecutionData[]> {
	const returnAll = this.getNodeParameter('returnAll', false) === true;
	const limit = returnAll ? 100 : Number(this.getNodeParameter('limit', 50));
	const items: INodeExecutionData[] = [];
	let cursor: string | undefined;
	do {
		const qs: IDataObject = { ...(requestData.options.qs ?? {}), limit };
		if (cursor !== undefined) qs.cursor = cursor;
		const response = (await this.helpers.httpRequestWithAuthentication.call(this, credentialType, {
			...(requestData.options as IHttpRequestOptions),
			qs,
			returnFullResponse: true,
		})) as IN8nHttpFullResponse;
		if (response.statusCode >= 400) throw apiError(this, response);
		const page = (response.body ?? {}) as ListPage;
		for (const json of page.data ?? []) items.push({ json });
		cursor =
			returnAll && typeof page.next_cursor === 'string' && page.next_cursor !== ''
				? page.next_cursor
				: undefined;
	} while (cursor !== undefined);
	return items;
}
