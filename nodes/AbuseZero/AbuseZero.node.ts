import { NodeConnectionTypes, type INodeType, type INodeTypeDescription } from 'n8n-workflow';
import { accessListFields, accessListOperations } from './resources/accessList';
import { accountOperations } from './resources/account';
import { evaluationFields, evaluationOperations } from './resources/evaluation';
import { identifierFields, identifierOperations } from './resources/identifier';
import { outcomeFields, outcomeOperations } from './resources/outcome';
import { baseUrl } from './routes';

export class AbuseZero implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'AbuseZero',
		name: 'abuseZero',
		icon: { light: 'file:../../icons/abusezero.svg', dark: 'file:../../icons/abusezero.dark.svg' },
		group: ['transform'],
		version: 1,
		// Under the node on the canvas: the chosen operation's action, the same words as in each resource's operations.
		subtitle:
			'={{ ({"account:getStatus":"Get the account status","accessList:add":"Add a list entry","accessList:get":"Get a list entry","accessList:getAll":"Get many list entries","accessList:remove":"Remove a list entry","accessList:update":"Update a list entry","evaluation:create":"Create an evaluation","evaluation:get":"Get an evaluation","evaluation:getAll":"Get many evaluations","identifier:lookUp":"Look up an identifier","outcome:report":"Report an outcome"})[$parameter["resource"] + ":" + $parameter["operation"]] || "" }}',
		description: 'Abuse prevention API for SaaS',
		defaults: { name: 'AbuseZero' },
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'abuseZeroApi', required: true }],
		requestDefaults: {
			baseURL: baseUrl,
			headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
			ignoreHttpStatusErrors: true,
		},
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{ name: 'Account', value: 'account' },
					{ name: 'Allow and Block List', value: 'accessList' },
					{ name: 'Evaluation', value: 'evaluation' },
					{ name: 'Identifier', value: 'identifier' },
					{ name: 'Outcome', value: 'outcome' },
				],
				default: 'evaluation',
			},
			accountOperations,
			accessListOperations,
			evaluationOperations,
			identifierOperations,
			outcomeOperations,
			...accessListFields,
			...evaluationFields,
			...identifierFields,
			...outcomeFields,
		],
	};
}
