// Activity logs of students.
// NOT CONNECTED YET — needs LOAD ACTIVITY LOGS (see ../api/management.api.js).
// Note: the current backend models have no table for activity logs.
import { t } from "../../../core/language/language.js";
import { renderHeader, renderNotConnectedSection } from "../ui.js";

export const activitySection = {
    id: "activity",
    navLabelKey: () => "activityLogs",

    render() {
        return `
            ${renderHeader(t("activityLogs"), t("activityLogsDescription"))}
            ${renderNotConnectedSection(t("activityLogs"), "LOAD ACTIVITY LOGS")}
        `;
    }
};
