import { clearSession } from "../../app/auth.js";
import { router } from "../../app/router.js";

// JWT is stateless: signing out = forgetting the token in this browser.
export function signOut() {
    clearSession();
    router.show("registration");
}
