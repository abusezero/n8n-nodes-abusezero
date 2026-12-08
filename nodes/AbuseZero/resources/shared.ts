import type { INodeProperties } from 'n8n-workflow';

/** The Options field every write has: an idempotency key of your own instead of the one the node makes. */
export function writeOptions(resource: string, ...operations: string[]): INodeProperties {
	return {
		displayName: 'Options',
		name: 'options',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: { show: { resource: [resource], operation: operations } },
		options: [
			{
				displayName: 'Idempotency Key',
				name: 'idempotencyKey',
				type: 'string',
				default: '',
				placeholder: 'e.g. trial-42',
				description:
					'Your own key for this request, 1 to 128 printable characters with no spaces. A request sent again with the same key and the same fields returns the first response. By default, the node makes a key for each item that stays the same when n8n retries the item.',
			},
		],
	};
}

/** Return All and Limit for a Get Many operation. */
export function returnAllAndLimit(resource: string, operation: string): INodeProperties[] {
	return [
		{
			displayName: 'Return All',
			name: 'returnAll',
			type: 'boolean',
			default: false,
			description: 'Whether to return all results or only up to a given limit',
			displayOptions: { show: { resource: [resource], operation: [operation] } },
		},
		{
			displayName: 'Limit',
			name: 'limit',
			type: 'number',
			typeOptions: { minValue: 1, maxValue: 100 },
			default: 50,
			description: 'Max number of results to return',
			displayOptions: {
				show: { resource: [resource], operation: [operation], returnAll: [false] },
			},
		},
	];
}
