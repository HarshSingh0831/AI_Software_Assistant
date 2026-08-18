# Evidence-fusion privacy

Static parsing is local and requires workspace-parsing consent. Secret paths, dependencies, generated files, caches, environments, build output and VCS data remain excluded. Content and debugger/test values pass through the same redaction policy.

Runtime inspection never starts debugging. It observes an already user-started debug adapter only when runtime consent is enabled and clears runtime evidence when the session stops. Tracing timing additionally requires tracing consent.

Test execution requires test consent, adapter selection and a separate modal approval showing the exact executable, arguments and working directory. It uses no shell, has cancellation and a two-minute timeout.

External documentation requires separate consent and cannot accept arbitrary URLs. Database metadata requires explicit approval and accepts schemas—not records or credentials.
