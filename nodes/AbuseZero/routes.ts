/**
 * The AbuseZero REST API request behind each operation of the AbuseZero node, and the requests the AbuseZero Trigger sends.
 * `operationId` is the operation's ID in the AbuseZero OpenAPI reference, and `scope` is the scope its key needs.
 * Writes send an `Idempotency-Key` header.
 */
export type RouteMethod = 'GET' | 'POST' | 'PATCH' | 'DELETE';

export type RouteScope = 'operations:general' | 'operations:configuration';

export interface Route {
	operationId: string;
	method: RouteMethod;
	path: string;
	scope: RouteScope;
	write: boolean;
}

export const routes = {
	evaluation: {
		create: {
			operationId: 'evaluations.create',
			method: 'POST',
			path: '/v1/evaluations',
			scope: 'operations:general',
			write: true,
		},
		get: {
			operationId: 'evaluations.get',
			method: 'GET',
			path: '/v1/evaluations/{id}',
			scope: 'operations:general',
			write: false,
		},
		getAll: {
			operationId: 'evaluations.list',
			method: 'GET',
			path: '/v1/evaluations',
			scope: 'operations:general',
			write: false,
		},
	},
	outcome: {
		report: {
			operationId: 'outcomes.report',
			method: 'POST',
			path: '/v1/evaluations/{id}/outcome',
			scope: 'operations:general',
			write: true,
		},
	},
	accessList: {
		add: {
			operationId: 'access-lists.create',
			method: 'POST',
			path: '/v1/access-lists',
			scope: 'operations:configuration',
			write: true,
		},
		get: {
			operationId: 'access-lists.get',
			method: 'GET',
			path: '/v1/access-lists/{id}',
			scope: 'operations:general',
			write: false,
		},
		getAll: {
			operationId: 'access-lists.list',
			method: 'GET',
			path: '/v1/access-lists',
			scope: 'operations:general',
			write: false,
		},
		update: {
			operationId: 'access-lists.update',
			method: 'PATCH',
			path: '/v1/access-lists/{id}',
			scope: 'operations:configuration',
			write: true,
		},
		remove: {
			operationId: 'access-lists.delete',
			method: 'DELETE',
			path: '/v1/access-lists/{id}',
			scope: 'operations:configuration',
			write: true,
		},
	},
	identifier: {
		lookUp: {
			operationId: 'identifiers.lookup',
			method: 'POST',
			path: '/v1/identifiers/lookup',
			scope: 'operations:general',
			write: false,
		},
	},
	account: {
		getStatus: {
			operationId: 'account_status.get',
			method: 'GET',
			path: '/v1/account-status',
			scope: 'operations:general',
			write: false,
		},
	},
} as const satisfies Record<string, Record<string, Route>>;

/**
 * The requests the AbuseZero Trigger sends. It lists the workspace's webhook endpoints to find its own, adds an endpoint
 * when a workflow is published or listens for a test event, sends that endpoint a free test event while listening, and
 * deletes it again.
 */
export const triggerRoutes = {
	list: {
		operationId: 'webhook-endpoints.list',
		method: 'GET',
		path: '/v1/webhook-endpoints',
		scope: 'operations:general',
		write: false,
	},
	create: {
		operationId: 'webhook-endpoints.create',
		method: 'POST',
		path: '/v1/webhook-endpoints',
		scope: 'operations:configuration',
		write: true,
	},
	test: {
		operationId: 'webhook-endpoints.test',
		method: 'POST',
		path: '/v1/webhook-endpoints/{id}/test',
		scope: 'operations:general',
		write: true,
	},
	delete: {
		operationId: 'webhook-endpoints.delete',
		method: 'DELETE',
		path: '/v1/webhook-endpoints/{id}',
		scope: 'operations:configuration',
		write: true,
	},
} as const satisfies Record<string, Route>;

/** The request the credential test sends. It reads the connection and uses no credits. */
export const credentialTestRoute = {
	operationId: 'me.get',
	method: 'GET',
	path: '/v1/me',
	scope: 'operations:general',
	write: false,
} as const satisfies Route;

export const baseUrl = 'https://api.abusezero.com';
