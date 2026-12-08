import type { INodeProperties } from 'n8n-workflow';
import { routes } from '../routes';
import { routeTo } from './routing';

export const accountOperations: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['account'] } },
	options: [
		{
			name: 'Get Status',
			value: 'getStatus',
			action: 'Get the account status',
			description: "Get the workspace's plan, credits, limits and auto-reload setting",
			routing: routeTo(routes.account.getStatus),
		},
	],
	default: 'getStatus',
};
