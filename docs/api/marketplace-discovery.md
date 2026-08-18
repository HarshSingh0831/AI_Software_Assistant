# Live Marketplace discovery

`POST /api/v1/marketplace/search` queries Microsoft's live Visual Studio
Marketplace catalog. An empty query browses the catalog by popularity; `page` and
`page_size` provide access to the complete paginated result set.

Results include the verified extension identifier and publisher, latest version,
update date, rating and rating count, installs, downloads, pricing metadata,
declared VS Code engine, compatibility guidance, categories, tags, feature and
changelog links, and language/project recommendation reasons.

Trust results are advisory. Publisher/domain verification and Marketplace
validation come from live Marketplace metadata. Permission warnings explain that
extensions can execute with the user's VS Code permissions and flag extension
packs, dependencies, or unverified publishers. Aether requires a separate modal
confirmation before invoking VS Code's normal installation workflow.

The Marketplace remains the source of truth for third-party features,
documentation, changelogs, ratings, prices, and compatibility. Aether links to
those live pages and never fabricates missing metadata.
