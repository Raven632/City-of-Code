// Server logs — administrators only (see app/permissions.js).
// Data: GET /api/admin/logs (backend/audit.py writes logs/audit.log).
// Loaded by management.js when the section opens and on "refresh".
import "./logs.css";

import { getLanguage, t } from "../../../core/language/language.js";
import { escapeHTML } from "../../../core/utilities/html.js";
import { renderHeader } from "../ui.js";

// Events the backend writes (backend/api/*.py, backend/audit.py).
export const LOG_EVENTS = [
    "login_success", "login_failed", "login_blocked",
    "register_success", "register_failed", "register_blocked",
    "access_denied", "token_invalid", "token_user_missing",
    "class_created", "class_deleted", "student_deleted", "server_error"
];

function formatTime(iso) {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return String(iso ?? "");
    return date.toLocaleString(getLanguage() === "de" ? "de-DE" : "en-GB");
}

function formatDetails(details) {
    if (!details) return "";
    return Object.entries(details)
        .map(([key, value]) => `${key}: ${typeof value === "object" ? JSON.stringify(value) : value}`)
        .join(", ");
}

function renderRow(entry) {
    const who = entry.username
        ? `${entry.username} (${entry.role ?? "?"}, #${entry.user_id ?? "?"})`
        : "—";
    const label = t(`log_event_${entry.event}`);

    return `
        <tr class="log-row log-${escapeHTML(entry.level)}">
            <td>${escapeHTML(formatTime(entry.time))}</td>
            <td><span class="log-level">${escapeHTML(entry.level)}</span></td>
            <td title="${escapeHTML(entry.event)}">${escapeHTML(label.startsWith("log_event_") ? entry.event : label)}</td>
            <td>${escapeHTML(who)}</td>
            <td>${escapeHTML(entry.ip ?? "")}</td>
            <td class="log-details">${escapeHTML(formatDetails(entry.details))}</td>
        </tr>
    `;
}

export const logsSection = {
    id: "logs",
    navLabelKey: () => "serverLogs",

    render({ state }) {
        const { event, level } = state.logFilter;

        return `
            ${renderHeader(t("serverLogs"), t("serverLogsDescription"))}

            <section class="management-section">
                <div class="management-section-heading log-filters">
                    <select data-log-filter="event">
                        <option value="">${escapeHTML(t("log_all_events"))}</option>
                        ${LOG_EVENTS.map(name => `
                            <option value="${name}" ${name === event ? "selected" : ""}>
                                ${escapeHTML(t(`log_event_${name}`))}
                            </option>
                        `).join("")}
                    </select>

                    <select data-log-filter="level">
                        <option value="">${escapeHTML(t("log_all_levels"))}</option>
                        ${["info", "warning", "error"].map(name => `
                            <option value="${name}" ${name === level ? "selected" : ""}>${name}</option>
                        `).join("")}
                    </select>

                    <button type="button" class="management-secondary-button" data-action="refresh-logs">
                        ↻ ${escapeHTML(t("refresh"))}
                    </button>
                </div>

                ${state.logs.length ? `
                    <div class="management-table-wrapper">
                        <table class="management-table log-table">
                            <thead>
                                <tr>
                                    <th>${escapeHTML(t("log_time"))}</th>
                                    <th>${escapeHTML(t("log_level"))}</th>
                                    <th>${escapeHTML(t("log_event"))}</th>
                                    <th>${escapeHTML(t("log_user"))}</th>
                                    <th>IP</th>
                                    <th>${escapeHTML(t("log_details"))}</th>
                                </tr>
                            </thead>
                            <tbody>${state.logs.map(renderRow).join("")}</tbody>
                        </table>
                    </div>
                ` : `<p>${escapeHTML(t("noLogs"))}</p>`}
            </section>
        `;
    }
};
