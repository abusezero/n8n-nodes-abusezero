import type {
	IAuthenticateGeneric,
	Icon,
	ICredentialTestRequest,
	ICredentialType,
	INodeProperties,
} from 'n8n-workflow';
import { baseUrl, credentialTestRoute } from '../nodes/AbuseZero/routes';

export class AbuseZeroApi implements ICredentialType {
	name = 'abuseZeroApi';

	displayName = 'AbuseZero API';

	icon: Icon = { light: 'file:../icons/abusezero.svg', dark: 'file:../icons/abusezero.dark.svg' };

	documentationUrl =
		'https://docs.abusezero.com/docs/keys-and-access?utm_source=n8n&utm_medium=package#secret-and-restricted-keys';

	properties: INodeProperties[] = [
		{
			displayName: 'API Key',
			name: 'apiKey',
			type: 'string',
			typeOptions: { password: true },
			required: true,
			default: '',
			description:
				'A secret key or a restricted key from Developers → API & Webhooks → API keys in the AbuseZero dashboard',
		},
	];

	authenticate: IAuthenticateGeneric = {
		type: 'generic',
		properties: {
			headers: {
				Authorization: '=Bearer {{$credentials.apiKey}}',
			},
		},
	};

	test: ICredentialTestRequest = {
		request: {
			baseURL: baseUrl,
			url: credentialTestRoute.path,
			method: credentialTestRoute.method,
		},
	};
}
