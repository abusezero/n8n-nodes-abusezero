# AbuseZero n8n node

**Abuse prevention API for SaaS.** Prevent users from creating extra accounts to repeatedly claim your trials, free plans, credits, and other benefits.

This package adds the **AbuseZero** node, the **AbuseZero Trigger** and the **AbuseZero API** credential to n8n. The node calls the [AbuseZero REST API](https://docs.abusezero.com/docs/api-reference?utm_source=npm&utm_medium=package) from your workflows: evaluate a benefit claim before you grant it, report the outcome, manage allow and block list entries, look up an identifier and read the account status. The trigger starts a workflow when AbuseZero sends a webhook event, such as a denied evaluation or low credits.

- [Install](#install)
- [Credential](#credential)
- [Operations](#operations)
- [Results, retries and errors](#results-retries-and-errors)
- [Trigger](#trigger)
- [Example workflows](#example-workflows)
- [Supported n8n versions](#supported-n8n-versions)

## Install

The AbuseZero n8n node is an unverified community node, so install it on a self-hosted n8n. n8n Cloud doesn't install unverified community nodes. On n8n 3.x they're off by default, so an n8n admin first sets `N8N_UNVERIFIED_PACKAGES_ENABLED=true` and restarts n8n.

1. In n8n, open **Settings → Community nodes** and select **Install**.
2. Enter `@abusezero/n8n-nodes-abusezero`.
3. Confirm that you understand the risks of installing unverified code, then select **Install**.

The AbuseZero node and the AbuseZero Trigger then appear in the nodes panel. Only an n8n owner or admin can install community nodes. See n8n's guide to [installing community nodes](https://docs.n8n.io/integrations/community-nodes/installation/) for queue mode and installs from the command line.

## Credential

The AbuseZero API credential holds one AbuseZero server key. Use a restricted key with only the scopes your workflows need:

| Your workflows                                                                                    | Scopes                                              |
| ------------------------------------------------------------------------------------------------- | --------------------------------------------------- |
| Evaluate claims, report outcomes, look up identifiers, read the account status, read list entries | `operations:general`                                |
| Also add, update or remove allow and block list entries                                           | `operations:general` and `operations:configuration` |
| Also start workflows with the AbuseZero Trigger                                                   | `operations:general` and `operations:configuration` |

1. In the AbuseZero dashboard, open **Developers → API & Webhooks → API keys** and create a restricted key with those scopes.
2. In n8n, create an **AbuseZero API** credential and paste the key into **API Key**.
3. Save. n8n tests the key by reading its connection, which uses no credits.

The key is sent as `Authorization: Bearer <key>` to `https://api.abusezero.com`. Keep it in n8n's credentials only, never in a workflow's fields. See [secret and restricted keys](https://docs.abusezero.com/docs/keys-and-access?utm_source=npm&utm_medium=package#secret-and-restricted-keys) and [scopes](https://docs.abusezero.com/docs/api-reference/authentication?utm_source=npm&utm_medium=package#scopes).

## Operations

| Resource             | Operation  | AbuseZero REST API                  | Scope                      |
| -------------------- | ---------- | ----------------------------------- | -------------------------- |
| Evaluation           | Create     | `POST /v1/evaluations`              | `operations:general`       |
| Evaluation           | Get        | `GET /v1/evaluations/{id}`          | `operations:general`       |
| Evaluation           | Get Many   | `GET /v1/evaluations`               | `operations:general`       |
| Outcome              | Report     | `POST /v1/evaluations/{id}/outcome` | `operations:general`       |
| Allow and Block List | Add        | `POST /v1/access-lists`             | `operations:configuration` |
| Allow and Block List | Get        | `GET /v1/access-lists/{id}`         | `operations:general`       |
| Allow and Block List | Get Many   | `GET /v1/access-lists`              | `operations:general`       |
| Allow and Block List | Update     | `PATCH /v1/access-lists/{id}`       | `operations:configuration` |
| Allow and Block List | Remove     | `DELETE /v1/access-lists/{id}`      | `operations:configuration` |
| Identifier           | Look Up    | `POST /v1/identifiers/lookup`       | `operations:general`       |
| Account              | Get Status | `GET /v1/account-status`            | `operations:general`       |

Every operation returns the AbuseZero REST API's response as it is, with IDs as text. Get Many returns one item for each result.

### Evaluation

- **Create** evaluates one benefit claim and returns `allow` or `deny`. Each evaluation uses workspace credits. Send the **Benefit** key, your **Claim ID** and the user's **Email**. Add the **User ID**, **IP Address**, **User Agent**, **Session ID** and **Device Token** under **Additional Fields** when you have them. See [create an evaluation](https://docs.abusezero.com/docs/api-reference/evaluations?utm_source=npm&utm_medium=package#create-an-evaluation).
- **Get** returns one evaluation by its **Evaluation ID**.
- **Get Many** lists evaluations, newest first. Filter by **Benefit**, **Result**, **Search** (a claim ID, user ID or email address) and **Days** (1 to 90, 7 by default).

### Outcome

- **Report** records whether the user received the benefit: **Granted**, **Not Granted** or **Reversed**, for the evaluation's **Evaluation ID**. Add a **Reason** when you report Not Granted or Reversed, or Granted on a denied evaluation. See [report an outcome](https://docs.abusezero.com/docs/api-reference/outcomes?utm_source=npm&utm_medium=package#report-an-outcome).

### Allow and Block List

- **Add** lists one value on the **Allow List** or the **Block List**. Choose its **Type** (Email, Domain, IP Address, User ID or Device ID) and give a **Reason**. Under **Additional Fields**, **Benefit IDs** limits the entry to some benefits, and **Expires In Days** sets when it stops applying. The response's `status` is `created`, or `already_listed` when the value already has an entry.
- **Get** and **Remove** take an **Entry ID**.
- **Get Many** lists entries. The **Value** filter finds one exact value's entry.
- **Update** changes an entry's list, benefits, reason or expiry. **Never Expires** keeps the entry until it's removed.

See [allow and block lists](https://docs.abusezero.com/docs/api-reference/access-lists?utm_source=npm&utm_medium=package).

### Identifier

- **Look Up** finds what a 20-digit ID, an email address or an IP address names in your workspace. It changes nothing. See [lookup](https://docs.abusezero.com/docs/api-reference/lookup?utm_source=npm&utm_medium=package#look-up-a-value).

### Account

- **Get Status** returns the workspace's plan, credits, limits and auto-reload setting. `credits.state` is `ok`, `low` or `exhausted`. See [account status](https://docs.abusezero.com/docs/api-reference/account-status?utm_source=npm&utm_medium=package#read-account-status).

### As a tool for the AI Agent node

The AbuseZero node can be connected to n8n's AI Agent node as a tool. Each evaluation the agent creates uses credits, like any other evaluation.

## Results, retries and errors

**Grant a benefit only when `result` is `allow`.** An evaluation the workspace can't run returns `status: "skipped"` with a `reason` and no `result`. Give skipped evaluations their own branch, as the example workflows do. See [skipped evaluations](https://docs.abusezero.com/docs/api-reference/evaluations?utm_source=npm&utm_medium=package#skipped-evaluations).

**Writes are idempotent.** Create, Report, Add, Update and Remove send an `Idempotency-Key`. By default the node makes one for each item, and it stays the same when n8n retries the item, so a retry never evaluates or writes twice. A new execution sends a new key. To make a request safe to repeat across executions, set your own key in **Options → Idempotency Key**, for example one built from the claim ID. A skipped evaluation is final for its key, so evaluate the claim again with a new key once the workspace can run evaluations. See [idempotency](https://docs.abusezero.com/docs/api-reference?utm_source=npm&utm_medium=package#idempotency).

**Errors stop the item** with the AbuseZero REST API's own message, its error code and the request ID. Use the node's **Retry On Fail** setting for errors that can be retried, such as `RATE_LIMITED`. See [REST API errors](https://docs.abusezero.com/docs/api-reference/errors?utm_source=npm&utm_medium=package).

**Get Many** returns up to **Limit** results (1 to 100, 50 by default). **Return All** reads every page.

## Trigger

The **AbuseZero Trigger** starts a workflow each time AbuseZero sends one of the chosen webhook events. When you publish the workflow, the trigger adds a [webhook endpoint](https://docs.abusezero.com/docs/concepts/webhooks?utm_source=npm&utm_medium=package) for the workflow's n8n address to your AbuseZero workspace. When you unpublish it, the trigger deletes that endpoint.

- **Events** are the [event types](https://docs.abusezero.com/docs/api-reference/webhook-events?utm_source=npm&utm_medium=package#event-types) that start the workflow.
- **Options → Benefit IDs** limits events tied to a benefit, such as evaluations, outcomes and list entries, to these benefits. Leave it out for every benefit.
- **Options → Denied Evaluations Only** starts the workflow only for evaluations that returned `deny`. It applies to `evaluation.completed`.

A workflow made with 0.1.1 keeps both filters until it's published again. Before you publish it again, set them under **Options**.

Each event starts one execution, with the [event](https://docs.abusezero.com/docs/api-reference/webhook-events?utm_source=npm&utm_medium=package#the-event-object) as its item, including `id`, `type`, `created_at`, `test` and `data`.

**What the trigger needs:**

- **Scopes:** `operations:general` and `operations:configuration`.
- **A public HTTPS address.** AbuseZero sends webhooks only to public HTTPS addresses, so your n8n must be reachable at one. If n8n runs behind a proxy, set n8n's `WEBHOOK_URL` to its public address.
- **Room for an endpoint.** A workspace can have 10 webhook endpoints. Each published workflow with an AbuseZero Trigger uses one. Listening for a test event in a workflow that's already published briefly uses a second.

| Request              | When                                                      | AbuseZero REST API                     | Scope                      |
| -------------------- | --------------------------------------------------------- | -------------------------------------- | -------------------------- |
| Find its endpoint    | n8n starts, or the workflow is published                  | `GET /v1/webhook-endpoints`            | `operations:general`       |
| Add its endpoint     | The workflow is published, or you listen for a test event | `POST /v1/webhook-endpoints`           | `operations:configuration` |
| Ask for a test event | You listen for a test event                               | `POST /v1/webhook-endpoints/{id}/test` | `operations:general`       |
| Delete its endpoint  | The workflow is unpublished, or you stop listening        | `DELETE /v1/webhook-endpoints/{id}`    | `operations:configuration` |

**Listen for a test event.** In the trigger, select **Listen for test event**. The trigger adds an endpoint for n8n's test address and asks AbuseZero for a free test event of the first chosen type, so a sample arrives right away. A test event has `test: true`. A published workflow never starts on one.

**Every request is verified.** The trigger checks each request's [signature](https://docs.abusezero.com/docs/api-reference/webhook-events?utm_source=npm&utm_medium=package#signatures) with the endpoint's signing secret and refuses any request that doesn't verify, or whose timestamp is more than 5 minutes from n8n's clock. AbuseZero delivers each event at least once, so the trigger skips an event it already passed on.

**Emails.** Each time the trigger adds or deletes an endpoint, including while you listen for a test event, the workspace's owner and admins get a "Webhook endpoint added" or "Webhook endpoint deleted" email.

**When n8n restarts,** the trigger checks that its endpoint is still there. If AbuseZero can't be reached at that moment, the trigger keeps its endpoint rather than adding another, and notes it in n8n's log.

**If you rotate the signing secret** in the AbuseZero dashboard, the previous secret keeps signing for 24 hours. Before then, unpublish the workflow and publish it again: the trigger adds a new endpoint with a new secret. Do the same if AbuseZero disabled the endpoint after its deliveries failed for 3 days.

## Example workflows

The [`examples` folder](https://github.com/abusezero/n8n-nodes-abusezero/tree/main/examples) in this package's GitHub repository has four workflows. In n8n, open a new workflow, select **Import from File** and choose one. Then select your AbuseZero API credential in each AbuseZero node.

| File                                                  | What it does                                                                                                       |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| `evaluate-a-signup-before-granting-free-credits.json` | Evaluates a signup claim, splits the workflow into allow, deny and skipped, and reports the outcome after granting |
| `add-a-user-to-the-block-list.json`                   | Adds an email address to the block list with a reason                                                              |
| `alert-when-credits-run-low.json`                     | Reads the account status every day and branches when credits are low or used up                                    |
| `post-denied-evaluations-to-a-channel.json`           | Starts on every denied evaluation and writes a one-line message for your channel                                   |

## Supported n8n versions

n8n 2.46.1 and later, and n8n 3.x.

## Links

- [AbuseZero developer docs](https://docs.abusezero.com/docs?utm_source=npm&utm_medium=package)
- [AbuseZero REST API reference](https://docs.abusezero.com/docs/api-reference?utm_source=npm&utm_medium=package)
- [Evaluations](https://docs.abusezero.com/docs/api-reference/evaluations?utm_source=npm&utm_medium=package)
- [Webhook events](https://docs.abusezero.com/docs/api-reference/webhook-events?utm_source=npm&utm_medium=package)

## License

[MIT](LICENSE)
