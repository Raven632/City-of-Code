// Every backend request the management dashboard (teachers + administrators) needs.
// Connected requests call apiRequest(); the others still reject with
// ApiNotConnectedError and send nothing. See API_INTEGRATION.md.
//
// The same requests serve both roles: the backend decides from its database
// whether the caller sees only their own classes (teacher) or everything (admin).
// Backend: backend/api/classes.py, backend/api/admin.py

import { apiRequest } from "../../../app/api-client.js";
import { notConnected } from "../../../core/configuration/api-placeholder.js";

// ============================================
// API REQUEST: LOAD CLASSES
// METHOD: GET
// ENDPOINT: /api/teacher/classes
// RESPONSE: [{ id, name, class_code, student_count, teacher (admin only) }]
// Teacher: own classes. Admin: all classes.
// ============================================
export function getClasses() {
    return apiRequest("/teacher/classes");
}

// ============================================
// API REQUEST: CREATE CLASS (teachers only)
// METHOD: POST
// ENDPOINT: /api/teacher/classes
// DATA: { name }
// RESPONSE 201: { id, name, class_code, student_count }
// ERRORS: 400 invalid_class_name, 409 class_exists (same name, e.g. double click)
// The teacher from the JWT becomes the class owner.
// ============================================
export function createClass({ name }) {
    return apiRequest("/teacher/classes", { method: "POST", body: { name } });
}

// ============================================
// API REQUEST: DELETE CLASS
// METHOD: DELETE
// ENDPOINT: /api/teacher/classes/<id>
// RESPONSE: { deleted, deleted_students }
// Deletes the class WITH all its students and their progress / buildings.
// 404 = not found or not your class (also: already deleted, e.g. double click).
// ============================================
export function deleteClass(classId) {
    return apiRequest(`/teacher/classes/${encodeURIComponent(classId)}`, { method: "DELETE" });
}

// ============================================
// API REQUEST: LOAD STUDENTS OF A CLASS
// METHOD: GET
// ENDPOINT: /api/teacher/classes/<id>/students
// RESPONSE: [{ id, name, progress (0-100), last_active_at }]
// 404 for classes of other teachers.
// ============================================
export function getStudents(classId) {
    return apiRequest(`/teacher/classes/${encodeURIComponent(classId)}/students`);
}

// ============================================
// API REQUEST: REMOVE STUDENT
// METHOD: DELETE
// ENDPOINT: /api/teacher/students/<id>
// Deletes the student account with progress and buildings.
// 404 = not found / not in your class / already deleted.
// ============================================
export function removeStudent(studentId) {
    return apiRequest(`/teacher/students/${encodeURIComponent(studentId)}`, { method: "DELETE" });
}

// ============================================
// API REQUEST: LOAD STUDENT DETAILS
// METHOD: GET
// ENDPOINT: TO BE DEFINED
// EXPECTED DATA:
// - student id (in the URL)
// EXPECTED RESPONSE:
// - profile (name, class, city_name, coin_balance)
// - level progress (LevelProgress)
// - buildings (BuildingInstance)
// - recent activity
// ============================================
// TODO: API integration will be implemented later.
export function getStudentDetails(studentId) {
    return notConnected("LOAD STUDENT DETAILS");
}

// ============================================
// API REQUEST: LOAD CLASS PROGRESS
// METHOD: GET
// ENDPOINT: TO BE DEFINED
// EXPECTED DATA:
// - class id
// EXPECTED RESPONSE: per student, per level progress (LevelProgress)
// ============================================
// TODO: API integration will be implemented later.
export function getClassProgress(classId) {
    return notConnected("LOAD CLASS PROGRESS");
}

// ============================================
// API REQUEST: LOAD ACTIVITY LOGS
// METHOD: GET
// ENDPOINT: TO BE DEFINED
// EXPECTED DATA (filters):
// - class id (optional), student id (optional), time range (optional)
// EXPECTED RESPONSE: list of { student, type, details, timestamp }
//
// NOTE: none of the current backend models stores activity logs.
// ============================================
// TODO: API integration will be implemented later.
export function getActivityLogs(filters) {
    return notConnected("LOAD ACTIVITY LOGS");
}

// ============================================
// API REQUEST: LOAD STATISTICS
// METHOD: GET
// ENDPOINT: TO BE DEFINED
// EXPECTED RESPONSE: aggregated numbers
// - classes, students, average progress, (admin:) teachers / accounts
// ============================================
// TODO: API integration will be implemented later.
export function getStatistics() {
    return notConnected("LOAD STATISTICS");
}

// ============================================
// API REQUEST: LOAD TEACHERS (administrator only)
// METHOD: GET
// ENDPOINT: /api/admin/teachers
// RESPONSE: [{ id, name, class_count, created_at, last_active_at }]
// ============================================
export function getTeachers() {
    return apiRequest("/admin/teachers");
}

// ============================================
// API REQUEST: LOAD SERVER LOGS (administrator only)
// METHOD: GET
// ENDPOINT: /api/admin/logs?limit=&event=&level=
// RESPONSE (newest first): [{ time, level, event, user_id?, username?, role?,
//                             ip?, method?, path?, details? }]
// ============================================
export function getServerLogs({ limit = 200, event = "", level = "" } = {}) {
    const query = new URLSearchParams({ limit: String(limit) });
    if (event) query.set("event", event);
    if (level) query.set("level", level);
    return apiRequest(`/admin/logs?${query}`);
}

// ============================================
// API REQUEST: DELETE ACCOUNT (administrator only)
// METHOD: DELETE
// ENDPOINT: TO BE DEFINED
// EXPECTED DATA:
// - account id (in the URL)
// ============================================
// TODO: API integration will be implemented later.
export function deleteAccount(accountId) {
    return notConnected("DELETE ACCOUNT");
}
