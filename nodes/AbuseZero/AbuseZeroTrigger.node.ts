import type {
	IDataObject,
	IHookFunctions,
	INodeType,
	INodeTypeDescription,
	IWebhookFunctions,
	IWebhookResponseData,
} from 'n8n-workflow';
import { NodeConnectionTypes } from 'n8n-workflow';
import { webhookEvents } from './events';
import { verifySignature } from './signature';
import {
	acceptEvent,
	confirmEndpoint,
	registerEndpoint,
	removeEndpoint,
	registeredEndpoints,
} from './trigger';

export class AbuseZeroTrigger implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'AbuseZero Trigger',
		name: 'abuseZeroTrigger',
		icon: { light: 'file:../../icons/abusezero.svg', dark: 'file:../../icons/abusezero.dark.svg' },
		group: ['trigger'],
		version: 1,
		// Under the node on the canvas: the event it starts on, or how many.
		subtitle:
			'={{ ($parameter["events"] || []).length === 1 ? $parameter["events"][0] : ($parameter["events"] || []).length + " events" }}',
		description: 'Start a workflow when AbuseZero sends a webhook event',
		eventTriggerDescription: 'Waiting for AbuseZero to send an event',
		defaults: { name: 'AbuseZero Trigger' },
		inputs: [],
		outputs: [NodeConnectionTypes.Main],
		credentials: [{ name: 'abuseZeroApi', required: true }],
		webhooks: [
			{
				name: 'default',
				httpMethod: 'POST',
				responseMode: 'onReceived',
				path: 'webhook',
			},
		],
		properties: [
			{
				displayName: 'Events',
				name: 'events',
				type: 'multiOptions',
				required: true,
				options: [...webhookEvents]
					.sort((first, second) => first.type.localeCompare(second.type))
					.map((event) => ({
						name: event.type,
						value: event.type,
						description: event.description,
					})),
				default: ['evaluation.completed'],
				description: 'The events that start the workflow',
			},
			{
				displayName: 'Options',
				name: 'options',
				type: 'collection',
				placeholder: 'Add Option',
				default: {},
				options: [
					{
						displayName: 'Benefit IDs',
						name: 'benefitIds',
						type: 'string',
						default: '',
						placeholder: 'e.g. 82497955303157040896, 82497955303157040897',
						description:
							'Comma-separated benefit IDs. Limits events tied to a benefit, such as evaluations, outcomes and list entries, to these benefits. Leave it empty for every benefit, including benefits created later.',
					},
					{
						displayName: 'Denied Evaluations Only',
						name: 'deniedOnly',
						type: 'boolean',
						default: false,
						description:
							'Whether only evaluations that returned deny start the workflow. Applies to evaluation.completed.',
					},
				],
			},
		],
	};

	webhookMethods = {
		default: {
			async checkExists(this: IHookFunctions): Promise<boolean> {
				return await confirmEndpoint(this);
			},
			async create(this: IHookFunctions): Promise<boolean> {
				return await registerEndpoint(this);
			},
			async delete(this: IHookFunctions): Promise<boolean> {
				return await removeEndpoint(this);
			},
		},
	};

	async webhook(this: IWebhookFunctions): Promise<IWebhookResponseData> {
		const request = this.getRequestObject();
		const response = this.getResponseObject();
		if (request.rawBody === undefined) await request.readRawBody();

		// A test listener checks against the endpoint added for the test address, a published workflow against its own.
		const test = this.getMode() === 'manual';
		const endpoints = Object.values(registeredEndpoints(this.getWorkflowStaticData('node'))).filter(
			(endpoint) => endpoint.test === test,
		);
		const result = verifySignature(
			{ headers: request.headers, body: request.rawBody, now: Date.now() },
			endpoints.map((endpoint) => endpoint.secret),
		);
		if (!result.verified) {
			this.logger.warn(`AbuseZero Trigger: refused a webhook request: ${result.reason}`);
			response.status(401).send("The webhook signature couldn't be verified.");
			return { noWebhookResponse: true };
		}

		const endpoint = endpoints.find((candidate) => candidate.secret === result.secret);
		if (endpoint === undefined || !acceptEvent(endpoint, result.eventId)) return {};
		// A test event never starts a published workflow. While listening for a test event, it does.
		if (!test && result.event.test === true) return {};
		return { workflowData: [this.helpers.returnJsonArray(result.event as IDataObject)] };
	}
}
