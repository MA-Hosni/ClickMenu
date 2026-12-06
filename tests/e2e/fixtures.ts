import { test as base, expect } from "@playwright/test";
import { assertNoBrowserDiagnostics, isExpectedNavigationCancellation, redactTableTokenReferences, type BrowserDiagnostics } from "./helpers";

export const test = base.extend<{ diagnostics: BrowserDiagnostics }>({
  diagnostics: [async ({ page, baseURL }, provide) => {
    const diagnostics: BrowserDiagnostics = {
      pageErrors: [],
      consoleErrors: [],
      failedRequests: [],
      serverErrors: [],
      hydrationErrors: [],
    } as unknown as BrowserDiagnostics;
    Object.defineProperties(diagnostics, {
      expectedNavigationAborts: { value: [], writable: true },
      httpErrors: { value: [], writable: true },
      expectedHttpResponses: { value: [], writable: true },
    });
    type RequestContext = { observedAt: number; frame: import("@playwright/test").Frame; frameWasMain: boolean; frameUrl: string };
    type NavigationAttempt = {
      frame: import("@playwright/test").Frame;
      fromUrl: string;
      startedAt: number;
      navigationRequestObserved: boolean;
      committed: boolean;
      finalUrl?: string;
    };
    const requestContexts = new WeakMap<import("@playwright/test").Request, RequestContext>();
    const navigationAttempts: NavigationAttempt[] = [];
    const unclassifiedAborts: Array<{ request: import("@playwright/test").Request; context?: RequestContext; observedAt: number }> = [];
    let activeNavigation: NavigationAttempt | undefined;
    const originalGoto = page.goto.bind(page);
    page.goto = async (url, options) => {
      const attempt: NavigationAttempt = {
        frame: page.mainFrame(),
        fromUrl: page.url(),
        startedAt: performance.now(),
        navigationRequestObserved: false,
        committed: false,
      };
      navigationAttempts.push(attempt);
      const previousNavigation = activeNavigation;
      activeNavigation = attempt;
      try {
        const response = await originalGoto(url, options);
        attempt.finalUrl = page.url();
        attempt.committed = response !== null && attempt.navigationRequestObserved;
        return response;
      } finally {
        activeNavigation = previousNavigation;
      }
    };
    page.on("request", (request) => {
      let frame: import("@playwright/test").Frame | undefined;
      try { frame = request.frame(); } catch { /* Requests without a page frame cannot be classified as page teardown. */ }
      const observedAt = performance.now();
      if (frame) requestContexts.set(request, {
        observedAt,
        frame,
        frameWasMain: frame === page.mainFrame(),
        frameUrl: frame.url(),
      });
      if (activeNavigation && request.isNavigationRequest() && frame === activeNavigation.frame) activeNavigation.navigationRequestObserved = true;
    });
    page.on("pageerror", (error) => diagnostics.pageErrors.push(redactTableTokenReferences(error.message)));
    page.on("console", (message) => {
      if (message.type() !== "error") return;
      const value = redactTableTokenReferences(message.text());
      const location = message.location().url;
      const sourcePath = location ? redactTableTokenReferences(new URL(location).pathname) : "";
      diagnostics.consoleErrors.push(`${value}${sourcePath ? ` ${sourcePath}` : ""}`);
      if (/hydration|did not match|server html|server-rendered html|hydrating/iu.test(value)) {
        diagnostics.hydrationErrors.push(value);
      }
    });
    page.on("requestfailed", (request) => {
      const error = request.failure()?.errorText ?? "request failed";
      const failedObservedAt = performance.now();
      const requestContext = requestContexts.get(request);
      if (error === "net::ERR_ABORTED") {
        unclassifiedAborts.push({ request, context: requestContext, observedAt: failedObservedAt });
        return;
      }
      diagnostics.failedRequests.push(`${request.method()} ${redactTableTokenReferences(request.url())} (${request.resourceType()}, timing start ${request.timing().startTime.toFixed(1)}ms, observed ${requestContext?.observedAt.toFixed(1) ?? "unknown"}ms, frame ${redactTableTokenReferences(requestContext?.frameUrl ?? "unavailable")}): ${error}`);
    });
    page.on("response", (response) => {
      if (response.status() >= 400) {
        diagnostics.httpErrors.push(`${response.status()} ${redactTableTokenReferences(new URL(response.url()).pathname)}`);
      }
      if (response.status() >= 500) {
        diagnostics.serverErrors.push(`${response.status()} ${redactTableTokenReferences(new URL(response.url()).pathname)}`);
      }
    });

    await provide(diagnostics);

    for (const { request, context, observedAt } of unclassifiedAborts) {
      const url = new URL(request.url());
      const attempt = context && navigationAttempts.find((candidate) => candidate.committed
        && candidate.frame === context.frame
        && candidate.fromUrl === context.frameUrl
        && candidate.startedAt <= observedAt
        && candidate.navigationRequestObserved);
      if (context && isExpectedNavigationCancellation({
        errorText: request.failure()?.errorText ?? "request failed",
        requestOrigin: url.origin,
        pageOrigin: baseURL ? new URL(baseURL).origin : "",
        requestBelongsToMainFrame: context.frameWasMain,
          navigationWasExplicitlyStarted: Boolean(attempt && attempt.startedAt <= observedAt),
        navigationRequestObserved: Boolean(attempt?.navigationRequestObserved),
          navigationCommittedFromRequestDocument: Boolean(attempt?.committed && attempt.fromUrl === context.frameUrl),
        navigationIsMainFrame: Boolean(attempt && attempt.frame === page.mainFrame()),
      })) {
        diagnostics.expectedNavigationAborts.push(`${request.method()} ${redactTableTokenReferences(`${url.origin}${url.pathname}${url.search}`)} (${request.resourceType()}, timing start ${request.timing().startTime.toFixed(1)}ms, request observed ${context.observedAt.toFixed(1)}ms): net::ERR_ABORTED; committed explicit page.goto navigation from ${redactTableTokenReferences(attempt?.fromUrl ?? "")} to ${redactTableTokenReferences(attempt?.finalUrl ?? "")} before the failure event at ${observedAt.toFixed(1)}ms`);
      } else {
        diagnostics.failedRequests.push(`${request.method()} ${redactTableTokenReferences(request.url())} (${request.resourceType()}, timing start ${request.timing().startTime.toFixed(1)}ms, request observed ${context?.observedAt.toFixed(1) ?? "unknown"}ms, frame ${redactTableTokenReferences(context?.frameUrl ?? "unavailable")}): net::ERR_ABORTED; no matching explicit committed navigation`);
      }
    }
    if (diagnostics.expectedNavigationAborts.length) {
      process.stdout.write(`[browser] Confirmed request cancellations during explicit navigation: ${diagnostics.expectedNavigationAborts.join(" | ")}\n`);
    }

    assertNoBrowserDiagnostics(diagnostics);
  }, { auto: true }],
});

export { expect };
