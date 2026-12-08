/**
 * The event types a webhook endpoint can subscribe to, in the order the AbuseZero REST API lists them, each with what
 * it means. `webhook.test` isn't here: AbuseZero sends it only when a test event is requested.
 */
export const webhookEvents = [
	{ type: 'evaluation.completed', description: 'An evaluation returned allow or deny.' },
	{
		type: 'evaluation.skipped',
		description: "An evaluation didn't run, for example because the workspace is out of credits.",
	},
	{
		type: 'outcome.updated',
		description:
			"An evaluation's outcome changed: reported, corrected, imported or past its due time.",
	},
	{ type: 'access_list_entry.created', description: 'An allow or block list entry was added.' },
	{ type: 'access_list_entry.updated', description: 'An allow or block list entry was changed.' },
	{ type: 'access_list_entry.deleted', description: 'An allow or block list entry was deleted.' },
	{ type: 'import.completed', description: 'An import finished.' },
	{ type: 'export.completed', description: 'An export is ready to download.' },
	{ type: 'data_deletion.completed', description: "A user's data deletion finished." },
	{ type: 'credits.low', description: 'The workspace is running low on credits.' },
	{
		type: 'credits.exhausted',
		description:
			'The workspace ran out of credits. New evaluations are skipped until credits are added.',
	},
	{ type: 'payment.received', description: 'A payment went through.' },
	{ type: 'payment.failed', description: "A payment didn't go through." },
	{
		type: 'plan.changed',
		description: 'The workspace moved to another plan or billing period.',
	},
	{ type: 'workspace.suspended', description: 'The workspace was suspended.' },
	{ type: 'api_key.created', description: 'A secret or restricted key was created.' },
	{ type: 'api_key.expiring', description: 'A secret or restricted key expires soon.' },
	{
		type: 'member.joined',
		description: 'Someone accepted an invitation and joined the workspace.',
	},
	{
		type: 'ownership_transfer.updated',
		description: 'An ownership transfer started, moved to its next step, finished or ended.',
	},
	{
		type: 'webhook.daily_limit_reached',
		description: "The workspace reached today's webhook delivery limit.",
	},
] as const;

export type WebhookEventType = (typeof webhookEvents)[number]['type'];
