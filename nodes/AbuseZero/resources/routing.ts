import type { INodePropertyRouting } from 'n8n-workflow';
import { paginate, prepareWrite, throwOnError } from '../hooks';
import type { Route } from '../routes';

/** The request address. The ID from the named field is sent as one encoded path segment. */
export function requestUrl(route: Route, idParameter?: string): string {
	if (idParameter === undefined) return route.path;
	return `=${route.path.replace('{id}', `{{ toPathSegment($parameter.${idParameter}) }}`)}`;
}

/** Routing for one request: writes send an idempotency key, and an error response stops the item. */
export function routeTo(route: Route, idParameter?: string): INodePropertyRouting {
	return {
		request: { method: route.method, url: requestUrl(route, idParameter) },
		...(route.write ? { send: { preSend: [prepareWrite] } } : {}),
		output: { postReceive: [throwOnError] },
	};
}

/** Routing for Get Many: Return All reads every page, and otherwise one page of up to Limit results is read. */
export function listRoute(route: Route): INodePropertyRouting {
	return {
		request: { method: route.method, url: requestUrl(route) },
		send: { paginate: true },
		operations: { pagination: paginate },
	};
}
