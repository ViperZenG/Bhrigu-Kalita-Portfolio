import {
    functionErrorMessage,
    isSupabaseConfigured,
    supabase
} from "./supabase-client.js";

const menuToggle = document.querySelector(".menu-toggle");
const navLinks = document.querySelector(".nav-links");
const themeToggle = document.querySelector(".theme-toggle");
const projectDialog = document.querySelector("#project-dialog");
const formStatus = document.querySelector("#form-status");
const visitCount = document.querySelector("#visit-count");

const projectDetails = {
    "book-my-chef": {
        category: "WEB DEVELOPMENT · 2024",
        title: "Book My Chef",
        description: "A platform where users can book renowned chefs and enjoy a culinary experience at home. I built and owned the project using HTML, CSS, JavaScript, PHP, and MySQL."
    },
    "fraud-detection": {
        category: "AI & MACHINE LEARNING · 2025–26",
        title: "Fraud Detection Platform",
        description: "A real-time fraud detection platform where users can create accounts, upload datasets, and analyze transaction records with trained machine-learning models. It uses a Random Forest model to estimate fraud risk and reports metrics such as F1 score and ROC-AUC. The project uses React, NumPy, scikit-learn, Grafana, and MongoDB, with DevOps workflows and tunneling for development."
    }
};

if (menuToggle && navLinks) {
    menuToggle.addEventListener("click", () => {
        const isOpen = menuToggle.getAttribute("aria-expanded") === "true";
        menuToggle.setAttribute("aria-expanded", String(!isOpen));
        menuToggle.setAttribute("aria-label", isOpen ? "Open navigation" : "Close navigation");
        navLinks.classList.toggle("is-open", !isOpen);
    });

    navLinks.querySelectorAll("a").forEach((link) => {
        link.addEventListener("click", () => {
            menuToggle.setAttribute("aria-expanded", "false");
            menuToggle.setAttribute("aria-label", "Open navigation");
            navLinks.classList.remove("is-open");
        });
    });
}

if (themeToggle) {
    let storedTheme = null;
    try {
        storedTheme = localStorage.getItem("portfolio-theme");
    } catch (error) {
        storedTheme = null;
    }

    if (storedTheme === "light" || storedTheme === "dark") {
        document.documentElement.dataset.theme = storedTheme;
    }

    themeToggle.setAttribute(
        "aria-label",
        document.documentElement.dataset.theme === "dark" ? "Switch to light theme" : "Switch to dark theme"
    );
    themeToggle.querySelector(".theme-icon").textContent =
        document.documentElement.dataset.theme === "dark" ? "☀︎" : "☾︎";

    themeToggle.addEventListener("click", () => {
        const isDark = document.documentElement.dataset.theme === "dark";
        document.documentElement.dataset.theme = isDark ? "light" : "dark";
        try {
            localStorage.setItem("portfolio-theme", document.documentElement.dataset.theme);
        } catch (error) {
            // Theme switching still works when browser storage is unavailable.
        }
        themeToggle.setAttribute("aria-label", isDark ? "Switch to dark theme" : "Switch to light theme");
        themeToggle.querySelector(".theme-icon").textContent = isDark ? "☾︎" : "☀︎";
    });
}

document.querySelectorAll(".filter-button").forEach((button) => {
    button.addEventListener("click", () => {
        const filter = button.dataset.filter;
        document.querySelectorAll(".filter-button").forEach((filterButton) => {
            const isActive = filterButton === button;
            filterButton.classList.toggle("is-active", isActive);
            filterButton.setAttribute("aria-pressed", String(isActive));
        });

        document.querySelectorAll(".project-card").forEach((card) => {
            card.hidden = filter !== "all" && card.dataset.category !== filter;
        });
    });
});

document.querySelectorAll("[data-project]").forEach((button) => {
    button.addEventListener("click", () => {
        const project = projectDetails[button.dataset.project];
        if (!project || !projectDialog) return;

        document.querySelector("#dialog-kicker").textContent = project.category;
        document.querySelector("#dialog-title").textContent = project.title;
        document.querySelector("#dialog-description").textContent = project.description;
        projectDialog.showModal();
    });
});

if (projectDialog) {
    projectDialog.querySelector(".dialog-close").addEventListener("click", () => projectDialog.close());
    projectDialog.addEventListener("click", (event) => {
        if (event.target === projectDialog) projectDialog.close();
    });
    document.querySelector("#dialog-contact").addEventListener("click", () => projectDialog.close());
}

const contactForm = document.querySelector("#contact-form");
if (contactForm && formStatus) {
    contactForm.addEventListener("submit", (event) => {
        event.preventDefault();

        if (!isSupabaseConfigured() || !supabase) {
            formStatus.textContent =
                "Contact service is not configured. The email link below is available meanwhile.";
            return;
        }

        const formData = new FormData(contactForm);
        const name = String(formData.get("name")).trim();
        const email = String(formData.get("email")).trim();
        const message = String(formData.get("message")).trim();
        const submitButton = contactForm.querySelector('button[type="submit"]');
        submitButton.disabled = true;
        formStatus.textContent = "Sending your message...";

        supabase.functions.invoke("contact", {
            body: {
                name,
                email,
                message,
                website: contactForm.elements.website.value
            }
        })
            .then(({ data, error }) => {
                if (error) throw error;
                if (!data?.ok) throw new Error(data?.error || "Your message could not be sent.");
                contactForm.reset();
                formStatus.textContent = data.message;
            })
            .catch(async (error) => {
                formStatus.textContent = await functionErrorMessage(
                    error,
                    "Unable to reach the contact service. Please use the email link below."
                );
            })
            .finally(() => {
                submitButton.disabled = false;
            });
    });
}

document.querySelector("#current-year").textContent = new Date().getFullYear();

if (visitCount && isSupabaseConfigured() && supabase) {
    supabase.functions.invoke("visit", { body: {} })
        .then(({ data, error }) => {
            if (error) throw error;
            visitCount.textContent = `VISITS: ${Number(data.total).toLocaleString()}`;
        })
        .catch(() => {
            visitCount.textContent = "VISITS: UNAVAILABLE";
        });
}
