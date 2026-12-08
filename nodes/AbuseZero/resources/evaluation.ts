import type { INodeProperties } from 'n8n-workflow';
import { routes } from '../routes';
import { listRoute, routeTo } from './routing';
import { returnAllAndLimit, writeOptions } from './shared';

const show = (operation: string) => ({
	show: { resource: ['evaluation'], operation: [operation] },
});

export const evaluationOperations: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['evaluation'] } },
	options: [
		{
			name: 'Create',
			value: 'create',
			action: 'Create an evaluation',
			description:
				'Evaluate one benefit claim and get allow or deny. Each evaluation uses credits.',
			routing: routeTo(routes.evaluation.create),
		},
		{
			name: 'Get',
			value: 'get',
			action: 'Get an evaluation',
			description: 'Get one evaluation by its ID',
			routing: routeTo(routes.evaluation.get, 'evaluationId'),
		},
		{
			name: 'Get Many',
			value: 'getAll',
			action: 'Get many evaluations',
			description: 'List evaluations, newest first',
			routing: listRoute(routes.evaluation.getAll),
		},
	],
	default: 'create',
};

export const evaluationFields: INodeProperties[] = [
	// Create
	{
		displayName: 'Benefit',
		name: 'benefit',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. pro_trial',
		description: "The benefit's key",
		displayOptions: show('create'),
		routing: { send: { type: 'body', property: 'benefit' } },
	},
	{
		displayName: 'Claim ID',
		name: 'claimId',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. trial-42',
		description:
			'Your ID for this claim, 1 to 128 printable characters with no spaces. Use one claim ID for each award of the benefit.',
		displayOptions: show('create'),
		routing: { send: { type: 'body', property: 'claim_id' } },
	},
	{
		displayName: 'Email',
		name: 'email',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'name@email.com',
		description: 'The email address of the user making the claim',
		displayOptions: show('create'),
		routing: { send: { type: 'body', property: 'subject.email' } },
	},
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: show('create'),
		options: [
			{
				displayName: 'Device Token',
				name: 'device',
				type: 'string',
				default: '',
				description: 'The device token the AbuseZero browser SDK returned, sent unchanged',
				routing: { send: { type: 'body', property: 'identifiers.device_token' } },
			},
			{
				displayName: 'IP Address',
				name: 'ip',
				type: 'string',
				default: '',
				placeholder: 'e.g. 203.0.113.7',
				description: "The user's public IP address, not your server's",
				routing: { send: { type: 'body', property: 'context.ip' } },
			},
			{
				displayName: 'Session ID',
				name: 'sessionId',
				type: 'string',
				default: '',
				description: 'Your session ID for the user, 1 to 128 characters',
				routing: { send: { type: 'body', property: 'context.session_id' } },
			},
			{
				displayName: 'User Agent',
				name: 'userAgent',
				type: 'string',
				default: '',
				description: "The user's User-Agent, up to 512 characters",
				routing: { send: { type: 'body', property: 'context.user_agent' } },
			},
			{
				displayName: 'User ID',
				name: 'userId',
				type: 'string',
				default: '',
				description: 'Your stable ID for the user, 1 to 128 characters. Recommended.',
				routing: { send: { type: 'body', property: 'subject.external_id' } },
			},
		],
	},
	writeOptions('evaluation', 'create'),

	// Get
	{
		displayName: 'Evaluation ID',
		name: 'evaluationId',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. 73492810562018437529',
		displayOptions: show('get'),
	},

	// Get Many
	...returnAllAndLimit('evaluation', 'getAll'),
	{
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: show('getAll'),
		options: [
			{
				displayName: 'Benefit',
				name: 'benefit',
				type: 'string',
				default: '',
				placeholder: 'e.g. pro_trial',
				description: 'Only evaluations for this benefit key',
				routing: { send: { type: 'query', property: 'benefit' } },
			},
			{
				displayName: 'Days',
				name: 'days',
				type: 'number',
				typeOptions: { minValue: 1, maxValue: 90 },
				default: 7,
				description: 'How many days back to look, 1 to 90',
				routing: { send: { type: 'query', property: 'days' } },
			},
			{
				displayName: 'Result',
				name: 'result',
				type: 'options',
				options: [
					{ name: 'Allow', value: 'allow' },
					{ name: 'Deny', value: 'deny' },
				],
				default: 'deny',
				description: 'Only allow or only deny evaluations',
				routing: { send: { type: 'query', property: 'result' } },
			},
			{
				displayName: 'Search',
				name: 'query',
				type: 'string',
				default: '',
				description: 'Only evaluations with this claim ID, user ID or email address',
				routing: { send: { type: 'query', property: 'query' } },
			},
		],
	},
];
