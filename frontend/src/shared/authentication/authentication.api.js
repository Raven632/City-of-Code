// Authentication requests. Backend: backend/api/auth.py
import { apiRequest } from "../../app/api-client.js";

// ============================================
// API REQUEST: LOGIN
// METHOD: POST
// ENDPOINT: /api/auth/login
// DATA: { name, password }
// RESPONSE 200: { access_token, role, user: { id, username, role, class? } }
// ERRORS: 400 missing_fields, 401 invalid_credentials,
//         429 too_many_attempts (+ retry_after seconds)
// ============================================
export function login({ name, password }) {
    return apiRequest("/auth/login", { method: "POST", body: { name, password }, auth: false });
}

// ============================================
// API REQUEST: REGISTER
// METHOD: POST
// ENDPOINT: /api/auth/register
// DATA: { name, password, role: "student"|"teacher",
//         class_code (student), access_key (teacher) }
// RESPONSE 201: { id, username, role, access_token, user }
// ERRORS: 400 invalid_username / invalid_password / invalid_role,
//         404 class_code_invalid, 403 teacher_key_invalid / teacher_registration_disabled,
//         409 username_taken, 429 too_many_attempts
// Admin accounts cannot be registered (created by backend/seed.py).
// ============================================
export function register({ name, password, role, class_code, access_key }) {
    return apiRequest("/auth/register", {
        method: "POST",
        body: { name, password, role, class_code, access_key },
        auth: false
    });
}

// ============================================
// API REQUEST: CURRENT USER
// METHOD: GET
// ENDPOINT: /api/auth/me
// RESPONSE: { id, username, role, class?, class_id, city_name, coin_balance,
//             created_at, last_active_at, managed_classes?, total_students? }
// ============================================
export function loadCurrentUser() {
    return apiRequest("/auth/me");
}
