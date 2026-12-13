// Statistics: aggregated numbers (classes, students, progress; admin: accounts).
// NOT CONNECTED YET — needs LOAD STATISTICS (see ../api/management.api.js).
import { t } from "../../../core/language/language.js";
import { renderHeader, renderNotConnectedSection } from "../ui.js";

export const statisticsSection = {
    id: "statistics",
    navLabelKey: () => "statistics",

    render() {
        return `
            ${renderHeader(t("statistics"), t("statisticsDescription"))}
            ${renderNotConnectedSection(t("statistics"), "LOAD STATISTICS")}
        `;
    }
};
