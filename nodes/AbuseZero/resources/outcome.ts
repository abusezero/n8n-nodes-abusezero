import type { INodeProperties } from 'n8n-workflow';
import { routes } from '../routes';
import { routeTo } from './routing';
import { writeOptions } from './shared';

const show = (operation: string) => ({ show: { resource: ['outcome'], operation: [operation] } });

export const outcomeOperations: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['outcome'] } },
	options: [
		{
			name: 'Report',
			value: 'report',
			action: 'Report an outcome',
			description: 'Report whether the user received the benefit an evaluation decided',
			routing: routeTo(routes.outcome.report, 'evaluationId'),
		},
	],
	default: 'report',
};

export const outcomeFields: INodeProperties[] = [
	{
		displayName: 'Evaluation ID',
		name: 'evaluationId',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. 73492810562018437529',
		description: 'The evaluation the outcome belongs to',
		displayOptions: show('report'),
	},
	{
		displayName: 'Outcome',
		name: 'outcome',
		type: 'options',
		required: true,
		options: [
			{ name: 'Granted', value: 'granted', description: 'The user received the benefit' },
			{
				name: 'Not Granted',
				value: 'not_granted',
				description: "The user didn't receive the benefit",
			},
			{ name: 'Reversed', value: 'reversed', description: 'A granted benefit was taken back' },
		],
		default: 'granted',
		displayOptions: show('report'),
		routing: { send: { type: 'body', property: 'outcome' } },
	},
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: show('report'),
		options: [
			{
				displayName: 'External Outcome ID',
				name: 'externalOutcomeId',
				type: 'string',
				default: '',
				placeholder: 'e.g. order-1042',
				description: 'Your own ID for the grant, such as a subscription or order ID',
				routing: { send: { type: 'body', property: 'external_outcome_id' } },
			},
			{
				displayName: 'Reason',
				name: 'reason',
				type: 'string',
				default: '',
				description:
					'Why the outcome changed, 3 to 500 characters. Required for Not Granted and Reversed when the outcome changes, and for Granted on a denied evaluation.',
				routing: { send: { type: 'body', property: 'reason' } },
			},
		],
	},
	writeOptions('outcome', 'report'),
];
