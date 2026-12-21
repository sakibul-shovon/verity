# Verity privacy notice

Effective date: 22 December 2026. Maintainer: Sakibul Hassan Shovon.

## Data processed and stored

Verity reads the Confluence spaces and Jira projects enabled by an installation administrator. It
processes page text, Jira summaries and descriptions, source identifiers, versions and lifecycle
metadata. Jira comments are not indexed. Enable only containers that you authorize the app to process.

Derived claims, evidence quotes, source metadata, the search index and extraction cache are stored in
installation-scoped Forge storage. Atlassian account identifiers are stored for administrator and
owner authorization, attestations, personal dismissals and receipts. Indexed source text may itself
contain personal data. Verity therefore declares that it stores personal data.

## Processing and access

The distributed app uses Atlassian-hosted functions, SQL, key-value storage, queues and the Forge LLM
API. Its manifest declares no external network egress or web trigger. Source text is submitted to the
Forge LLM API for extraction; Atlassian's platform terms and data handling apply. The separate local
evaluation runner uses synthetic datasets and is not part of the distributed app.

Ingestion reads enabled sources as the app. Before returning evidence or building query-time model
context, Verity checks the requesting user's access to the sources. Administrator and owner actions
are authorized server-side. A receipt records evidence and does not prove the evidence is true.

## Retention and contact

Index records and app state persist for app operation. Verity does not promise a fixed automatic
retention period or a self-service erasure interface. Disabling a container stops further indexing;
it is not an immediate erasure request. Uninstallation and recovery follow Atlassian Forge's storage
lifecycle. Contact the maintainer for an app-data removal request.

Support and private data requests: [sakibulhassan.shovon@gmail.com](mailto:sakibulhassan.shovon@gmail.com).
Do not post passwords, API tokens or private source text in public repository issues.
