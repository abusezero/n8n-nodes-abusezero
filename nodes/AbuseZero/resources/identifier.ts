import type { INodeProperties } from 'n8n-workflow';
import { routes } from '../routes';
import { routeTo } from './routing';

export const identifierOperations: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['identifier'] } },
	options: [
		{
			name: 'Look Up',
			value: 'lookUp',
			action: 'Look up an identifier',
			description:
				'Find what an ID, an email address or an IP address names in the workspace. It changes nothing.',
			routing: routeTo(routes.identifier.lookUp),
		},
	],
	default: 'lookUp',
};

export const identifierFields: INodeProperties[] = [
	{
		displayName: 'Value',
		name: 'value',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. name@email.com',
		description: 'A 20-digit ID, an email address or an IP address',
		displayOptions: { show: { resource: ['identifier'], operation: ['lookUp'] } },
		routing: { send: { type: 'body', property: 'value' } },
	},
];
