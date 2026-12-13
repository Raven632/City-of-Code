// Data the shared topbar needs: the signed-in user's account profile.
import { loadCurrentUser } from "../authentication/authentication.api.js";

// Immediately available profile: what the session knows (details follow from the server).
export function getSessionProfile(session) {
    if (!session) return null;
    return {
        username: session.user?.username ?? "…",
        role: session.role,
        class_name: session.user?.class?.name,
        isLoading: true
    };
}

// ============================================
// API REQUEST: LOAD ACCOUNT PROFILE (current user) -> GET /api/auth/me
// ============================================
export async function loadAccountProfile() {
    const user = await loadCurrentUser();
    return {
        username: user.username,
        role: user.role,
        city_name: user.city_name,
        class_name: user.class?.name,
        coin_balance: user.coin_balance,
        managed_classes: user.managed_classes,
        total_students: user.total_students,
        created_at: user.created_at,
        last_active_at: user.last_active_at
    };
}
