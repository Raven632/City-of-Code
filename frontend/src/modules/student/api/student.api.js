// Every backend request the student environment will need.
// Connected: LOAD STUDENT PROFILE, LOAD BUILDINGS, PLACE OR MOVE BUILDING,
// SOLVE LEVEL. All others still reject with
// ApiNotConnectedError and send nothing. See API_INTEGRATION.md.
//
// Related backend models (unchanged): User, Level, LevelUnlock, LevelProgress,
// BuildingType, BuildingInstance.

import { apiRequest } from "../../../app/api-client.js";
import { notConnected } from "../../../core/configuration/api-placeholder.js";

// ============================================
// API REQUEST: LOAD STUDENT PROFILE (city info bar)
// METHOD: GET
// ENDPOINT: /api/student/city  (backend/api/student.py)
// RESPONSE: { name, level, progress, residents, coins, completedMissions, totalMissions }
// Account data (username, class) comes from GET /api/auth/me (topbar).
// ============================================
export function loadStudentProfile() {
    return apiRequest("/student/city");
}

// ============================================
// API REQUEST: LOAD LEVEL PROGRESS
// METHOD: GET
// ENDPOINT: TO BE DEFINED
// EXPECTED DATA: list of levels with unlock state and progress
// (LevelProgress / LevelUnlock)
// ============================================
// TODO: API integration will be implemented later.
export function loadLevelProgress() {
    return notConnected("LOAD LEVEL PROGRESS");
}

// ============================================
// API REQUEST: LOAD BUILDINGS
// METHOD: GET
// ENDPOINT: /api/student/buildings  (backend/api/student.py)
// RESPONSE: { buildings: [BuildingInstance], building_types: [BuildingType] }
// tile_x = tile_y = null: unlocked, but not placed yet.
// ============================================
export function loadBuildings() {
    return apiRequest("/student/buildings");
}

// ============================================
// API REQUEST: PLACE OR MOVE BUILDING
// METHOD: PATCH
// ENDPOINT: /api/student/buildings/<id>
// BODY: { tile_x, tile_y }
// RESPONSE: { building, level_completed, coins }
// ============================================
export function placeBuilding(id, { tile_x, tile_y }) {
    return apiRequest(`/student/buildings/${id}`, { method: "PATCH", body: { tile_x, tile_y } });
}

// ============================================
// API REQUEST: REMOVE BUILDING
// METHOD: DELETE
// ENDPOINT: TO BE DEFINED
// EXPECTED DATA:
// - building_instance_id
//
// USER IDENTIFICATION:
// Obtained from JWT on the backend.
// ============================================
// TODO: API integration will be implemented later.
export function removeBuilding({ building_instance_id }) {
    return notConnected("REMOVE BUILDING");
}

// ============================================
// API REQUEST: SOLVE LEVEL
// METHOD: POST
// ENDPOINT: /api/student/levels/<number>/solve
// BODY: { city_name } (level 2 only)
// RESPONSE: { level, level_completed, buildings: [unlocked by this level] }
// The student's code is not sent: it is checked in the browser (validators.py).
// ============================================
export function solveLevel(number, cityName) {
    return apiRequest(`/student/levels/${number}/solve`, {
        method: "POST",
        body: cityName ? { city_name: cityName } : {}
    });
}

// ============================================
// API REQUEST: LOG STUDENT ACTIVITY
// METHOD: POST
// ENDPOINT: TO BE DEFINED
// EXPECTED DATA:
// - activity type (e.g. code_run, task_submitted, building_placed)
// - optional details
//
// NOTE: none of the current backend models stores activity logs.
//
// USER IDENTIFICATION:
// Obtained from JWT on the backend.
// ============================================
// TODO: API integration will be implemented later.
export function logActivity({ type, details }) {
    return notConnected("LOG STUDENT ACTIVITY");
}
