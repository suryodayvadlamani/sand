/**
 * What error reports may collect: nothing personal. Sentry's own defaults include request
 * bodies, cookies, local variables and AI inputs, which here would mean people's interview
 * answers. List every field: one left out falls back to being collected.
 */
export const ERROR_REPORT_COLLECTION = {
  userInfo: false,
  cookies: false,
  httpHeaders: false,
  httpBodies: [],
  urlQueryParams: false,
  graphQL: { document: false, variables: false },
  databaseQueryData: false,
  stackFrameVariables: false,
  genAI: { inputs: false, outputs: false },
};
