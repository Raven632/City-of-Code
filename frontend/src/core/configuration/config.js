// Central frontend configuration. Only values the frontend itself owns live here.

// localStorage keys
export const STORAGE_KEYS = {
    route: "cityOfCode_route",
    session: "cityOfCode_session",
    language: "language",
    editorFontSize: "cityOfCode.editorFontSize",
    studentCityCache: "cityOfCode.studentCity.v1",
    // sessionStorage: why the last session ended (shown once on the login screen)
    authNotice: "cityOfCode_authNotice"
};

// Backend API. Same origin: in development Vite forwards /api to Flask on
// localhost:5000 (vite.config.js), on the server Nginx does the same.
export const API_BASE_URL = "/api";

// Where Pyodide (Python for the browser) is loaded from. Must end with "/".
// DEVELOPMENT: public CDN (jsDelivr). Before deploying (AP14) copy the files of
// this exact version into the project (e.g. public/pyodide/) and change this to
// "/pyodide/": no dependency on an external server and no student IP addresses
// sent to a third party (DSGVO).
export const PYODIDE_VERSION = "314.0.8";
export const PYODIDE_INDEX_URL = `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/`;
