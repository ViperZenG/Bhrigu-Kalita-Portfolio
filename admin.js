import {
    functionErrorMessage,
    isSupabaseConfigured,
    supabase
} from "./supabase-client.js";

const adminStatus = document.querySelector("#admin-status");
const adminContent = document.querySelector("#admin-content");
const adminAccessCard = document.querySelector("#admin-access-card");

function displayDate(value) {
    if (!value) return "—";
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

function addCell(row, value) {
    const cell = document.createElement("td");
    cell.textContent = value || "—";
    row.append(cell);
}

function renderAccounts(target, records) {
    const container = document.querySelector(target);
    container.replaceChildren();
    if (records.length === 0) {
        const row = document.createElement("tr");
        const cell = document.createElement("td");
        cell.colSpan = 4;
        cell.textContent = "No accounts yet.";
        row.append(cell);
        container.append(row);
        return;
    }

    records.forEach((record) => {
        const row = document.createElement("tr");
        addCell(row, record.full_name);
        addCell(row, record.email);
        addCell(row, displayDate(record.created_at));
        addCell(row, displayDate(record.last_login_at));
        container.append(row);
    });
}

function renderMessages(messages) {
    const container = document.querySelector("#message-list");
    container.replaceChildren();
    if (messages.length === 0) {
        const empty = document.createElement("p");
        empty.className = "admin-empty";
        empty.textContent = "No contact messages yet.";
        container.append(empty);
        return;
    }

    messages.forEach((message) => {
        const card = document.createElement("article");
        card.className = "admin-message";
        card.classList.toggle("is-read", Boolean(message.read_at));

        const heading = document.createElement("div");
        heading.className = "admin-message-heading";
        const sender = document.createElement("div");
        const name = document.createElement("h3");
        name.textContent = message.name;
        const email = document.createElement("a");
        email.href = `mailto:${message.email}`;
        email.textContent = message.email;
        sender.append(name, email);

        const labels = document.createElement("div");
        labels.className = "admin-message-labels";
        const delivery = document.createElement("span");
        delivery.className = `message-delivery is-${message.email_status}`;
        delivery.textContent = `EMAIL ${message.email_status}`;
        const read = document.createElement("span");
        read.className = "message-read";
        read.textContent = message.read_at ? "READ" : "UNREAD";
        labels.append(delivery, read);
        heading.append(sender, labels);

        const body = document.createElement("p");
        body.className = "admin-message-body";
        body.textContent = message.message;
        const footer = document.createElement("div");
        footer.className = "admin-message-footer";
        const date = document.createElement("time");
        date.textContent = displayDate(message.created_at);
        date.dateTime = message.created_at;
        const toggleRead = document.createElement("button");
        toggleRead.type = "button";
        toggleRead.className = "message-read-toggle";
        toggleRead.dataset.messageId = String(message.id);
        toggleRead.dataset.read = String(!message.read_at);
        toggleRead.textContent = message.read_at ? "Mark unread" : "Mark read";
        footer.append(date, toggleRead);
        card.append(heading, body, footer);
        container.append(card);
    });
}

async function loadDashboard() {
    try {
        const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
        if (sessionError) throw sessionError;
        if (!sessionData.session) {
            document.querySelector("#admin-access-title").textContent = "Sign in as an administrator";
            document.querySelector("#admin-access-copy").textContent =
                "Administrator accounts are provisioned privately; public registrations are standard user accounts.";
            adminAccessCard.hidden = false;
            adminStatus.textContent = "";
            return;
        }

        const { data, error } = await supabase.functions.invoke("admin-dashboard", {
            body: { action: "load" }
        });
        if (error) throw error;

        document.querySelector("#admin-welcome").textContent = `Signed in as ${data.admin.full_name}.`;
        document.querySelector("#message-count").textContent = `(${data.messages.length})`;
        document.querySelector("#user-count").textContent = `(${data.users.length})`;
        document.querySelector("#admin-count").textContent = `(${data.admins.length})`;
        renderMessages(data.messages);
        renderAccounts("#user-list", data.users);
        renderAccounts("#admin-list", data.admins);
        adminStatus.textContent = "";
        adminAccessCard.hidden = true;
        adminContent.hidden = false;
    } catch (error) {
        if (error.context?.status === 403 || error.context?.status === 401) {
            document.querySelector("#admin-access-title").textContent = "Administrator access required";
            document.querySelector("#admin-access-copy").textContent =
                "Only a provisioned administrator can view account lists and contact messages.";
            adminAccessCard.hidden = false;
            adminStatus.textContent = "";
            return;
        }
        adminStatus.textContent = await functionErrorMessage(
            error,
            "Admin dashboard could not be loaded."
        );
    }
}

document.querySelector("#message-list").addEventListener("click", async (event) => {
    const button = event.target.closest(".message-read-toggle");
    if (!button) return;

    button.disabled = true;
    try {
        const { error } = await supabase.functions.invoke("admin-dashboard", {
            body: {
                action: "mark-read",
                messageId: Number(button.dataset.messageId),
                read: button.dataset.read === "true"
            }
        });
        if (error) throw error;
        await loadDashboard();
    } catch (error) {
        adminStatus.textContent = await functionErrorMessage(
            error,
            "Message status could not be updated."
        );
        button.disabled = false;
    }
});

if (!isSupabaseConfigured() || !supabase) {
    adminStatus.textContent =
        "Supabase is not configured. Add your project URL and publishable/anon key in supabase-config.js.";
} else {
    loadDashboard();
}
