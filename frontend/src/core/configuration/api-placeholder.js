// Helpers for API integration points that are documented but NOT implemented yet.
//
// Every request the frontend will need is described in API_INTEGRATION.md.
// Until a request is implemented, its function calls `notConnected(...)`,
// which rejects with ApiNotConnectedError. Nothing is sent to the network and
// no success is simulated — the UI shows a clear "backend not connected" state.

export class ApiNotConnectedError extends Error {
    constructor(requestName) {
        super(`API request "${requestName}" is not connected to the backend yet.`);
        this.name = "ApiNotConnectedError";
        this.requestName = requestName;
    }
}

export function notConnected(requestName) {
    return Promise.reject(new ApiNotConnectedError(requestName));
}

export function isNotConnected(error) {
    return error instanceof ApiNotConnectedError;
}
