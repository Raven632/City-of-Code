// Frontend permissions control VISIBILITY and NAVIGATION only.
// The backend stays authoritative for every data request and action.

const PUBLIC = null;

// Which roles may open each route (null = public).
const ROUTE_ROLES = {
    start: PUBLIC,
    registration: PUBLIC,
    student: ["student"],
    management: ["teacher", "admin"]
};

// Which roles see each section of the management dashboard.
const MANAGEMENT_SECTIONS = {
    overview: ["teacher", "admin"],
    classes: ["teacher", "admin"],
    students: ["teacher", "admin"],
    progress: ["teacher", "admin"],
    activity: ["teacher", "admin"],
    statistics: ["teacher", "admin"],
    teachers: ["admin"],
    logs: ["admin"]
};

export function canAccessRoute(route, role) {
    if (!(route in ROUTE_ROLES)) return false;
    const allowed = ROUTE_ROLES[route];
    return allowed === PUBLIC || allowed.includes(role);
}

export function canSeeSection(section, role) {
    return MANAGEMENT_SECTIONS[section]?.includes(role) ?? false;
}

// Where a signed-in user lands after login.
export function homeRouteFor(role) {
    if (role === "student") return "student";
    if (role === "teacher" || role === "admin") return "management";
    return "start";
}
