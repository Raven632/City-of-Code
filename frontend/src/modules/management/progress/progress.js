// Progress monitoring: per-student level progress of a class.
// NOT CONNECTED YET — needs LOAD CLASS PROGRESS (see ../api/management.api.js).
import { t } from "../../../core/language/language.js";
import { renderHeader, renderNotConnectedSection } from "../ui.js";

export const progressSection = {
    id: "progress",
    navLabelKey: () => "progress",

    render() {
        return `
            ${renderHeader(t("progress"), t("progressDescription"))}
            ${renderNotConnectedSection(t("progress"), "LOAD CLASS PROGRESS")}
        `;
    }
};
