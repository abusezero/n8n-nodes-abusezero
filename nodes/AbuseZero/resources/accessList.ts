import type { INodeProperties } from 'n8n-workflow';
import { routes } from '../routes';
import { listRoute, routeTo } from './routing';
import { returnAllAndLimit, writeOptions } from './shared';

const show = (...operation: string[]) => ({ show: { resource: ['accessList'], operation } });

const listField = {
	displayName: 'List',
	name: 'kind',
	type: 'options',
	options: [
		{ name: 'Allow List', value: 'allow' },
		{ name: 'Block List', value: 'block' },
	],
	default: 'block',
	description: 'Whether a match allows or denies the claim',
	routing: { send: { type: 'body', property: 'kind' } },
} satisfies INodeProperties;

const benefitIdsField = {
	displayName: 'Benefit IDs',
	name: 'benefitIds',
	type: 'string',
	default: '',
	placeholder: 'e.g. 82497955303157040896, 82497955303157040897',
	description:
		'Comma-separated IDs of the benefits the entry applies to. Leave it empty to apply the entry to every benefit, including benefits created later.',
	routing: { send: { type: 'body', property: 'benefit_ids' } },
} satisfies INodeProperties;

const expiresInDaysField = {
	displayName: 'Expires In Days',
	name: 'expiresInDays',
	type: 'number',
	typeOptions: { minValue: 1, maxValue: 3650 },
	default: 30,
	description: 'Whole days from now until the entry stops applying, 1 to 3,650',
	routing: { send: { type: 'body', property: 'expires_in_days' } },
} satisfies INodeProperties;

const entryIdField = (operation: string, description: string): INodeProperties => ({
	displayName: 'Entry ID',
	name: 'entryId',
	type: 'string',
	required: true,
	default: '',
	placeholder: 'e.g. 82942322247869375311',
	description,
	displayOptions: show(operation),
});

export const accessListOperations: INodeProperties = {
	displayName: 'Operation',
	name: 'operation',
	type: 'options',
	noDataExpression: true,
	displayOptions: { show: { resource: ['accessList'] } },
	options: [
		{
			name: 'Add',
			value: 'add',
			action: 'Add a list entry',
			description: 'Add a value to the allow list or the block list',
			routing: routeTo(routes.accessList.add),
		},
		{
			name: 'Get',
			value: 'get',
			action: 'Get a list entry',
			description: 'Get one allow or block list entry by its ID',
			routing: routeTo(routes.accessList.get, 'entryId'),
		},
		{
			name: 'Get Many',
			value: 'getAll',
			action: 'Get many list entries',
			description: 'List allow and block list entries',
			routing: listRoute(routes.accessList.getAll),
		},
		{
			name: 'Remove',
			value: 'remove',
			action: 'Remove a list entry',
			description: 'Remove an entry from its list',
			routing: routeTo(routes.accessList.remove, 'entryId'),
		},
		{
			name: 'Update',
			value: 'update',
			action: 'Update a list entry',
			description: "Change an entry's list, benefits, reason or expiry",
			routing: routeTo(routes.accessList.update, 'entryId'),
		},
	],
	default: 'add',
};

export const accessListFields: INodeProperties[] = [
	// Add
	{ ...listField, required: true, displayOptions: show('add') },
	{
		displayName: 'Type',
		name: 'type',
		type: 'options',
		required: true,
		options: [
			{ name: 'Device ID', value: 'device_id', description: 'Claims from this device ID' },
			{ name: 'Domain', value: 'domain', description: 'Every email address at this domain' },
			{ name: 'Email', value: 'email', description: 'Claims with this email address' },
			{ name: 'IP Address', value: 'ip', description: 'Claims from this IP address' },
			{ name: 'User ID', value: 'user', description: 'Claims for this user ID' },
		],
		default: 'email',
		description: 'What the entry matches',
		displayOptions: show('add'),
		routing: { send: { type: 'body', property: 'type' } },
	},
	{
		displayName: 'Value',
		name: 'value',
		type: 'string',
		required: true,
		default: '',
		placeholder: 'e.g. example.com',
		description:
			'The value to list, 1 to 254 characters, such as an email address, a domain or an IP address',
		displayOptions: show('add'),
		routing: { send: { type: 'body', property: 'value' } },
	},
	{
		displayName: 'Reason',
		name: 'reason',
		type: 'string',
		required: true,
		default: '',
		description: "Why you're adding the entry, 3 to 500 characters",
		displayOptions: show('add'),
		routing: { send: { type: 'body', property: 'reason' } },
	},
	{
		displayName: 'Additional Fields',
		name: 'additionalFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: show('add'),
		options: [benefitIdsField, expiresInDaysField],
	},
	writeOptions('accessList', 'add'),

	// Get, Update and Remove
	entryIdField('get', 'The entry ID'),
	entryIdField('update', 'The entry to change'),
	entryIdField('remove', 'The entry to remove'),

	// Get Many
	...returnAllAndLimit('accessList', 'getAll'),
	{
		displayName: 'Filters',
		name: 'filters',
		type: 'collection',
		placeholder: 'Add Filter',
		default: {},
		displayOptions: show('getAll'),
		options: [
			{
				displayName: 'Value',
				name: 'value',
				type: 'string',
				default: '',
				placeholder: 'e.g. example.com',
				description:
					"An exact email address, domain, IP address, user ID or device ID. Returns its entry if it's listed.",
				routing: { send: { type: 'query', property: 'value' } },
			},
		],
	},

	// Update
	{
		displayName: 'Update Fields',
		name: 'updateFields',
		type: 'collection',
		placeholder: 'Add Field',
		default: {},
		displayOptions: show('update'),
		options: [
			benefitIdsField,
			expiresInDaysField,
			{ ...listField, description: 'Moves the entry to the other list' },
			{
				displayName: 'Never Expires',
				name: 'neverExpires',
				type: 'boolean',
				default: true,
				description: 'Whether the entry applies until it is removed',
				routing: {
					send: { type: 'body', property: 'expires_at', value: '={{ $value ? null : undefined }}' },
				},
			},
			{
				displayName: 'Reason',
				name: 'reason',
				type: 'string',
				default: '',
				description: 'Why the entry exists, 3 to 500 characters',
				routing: { send: { type: 'body', property: 'reason' } },
			},
		],
	},
	writeOptions('accessList', 'update', 'remove'),
];
